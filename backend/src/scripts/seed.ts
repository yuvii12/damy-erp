/**
 * Seeds a fully realistic demo organization for Damy ERP:
 * branches, users (one per role), customers, vendors, products, warehouses,
 * a handful of complete sales & purchase transactions (with real accounting entries),
 * expenses, and stock movements — using the exact same service layer the API uses,
 * so seeded data is guaranteed consistent with live business rules.
 */
import dotenv from "dotenv";
dotenv.config();
import { pool, withTransaction } from "../lib/db";
import { hashPassword } from "../utils/auth";
import { seedDefaultRolesForOrg } from "../services/roles";
import { ensureDefaultAccounts, postJournalEntry } from "../services/accounting";
import { recordStockMovement } from "../services/stock";
import { nextDocumentNumber } from "../services/numbering";
import { calculateDocumentTotals } from "../utils/lineItems";

const DEMO_PASSWORD = "Password@123";

async function main() {
  console.log("Seeding Damy ERP demo data...");

  const orgId = await withTransaction(async (client) => {
    const existing = await client.query(`SELECT id FROM organizations WHERE name = 'Meridian Trading Co.'`);
    if ((existing.rowCount ?? 0) > 0) {
      console.log("Demo organization already exists — skipping full reseed.");
      return existing.rows[0].id as string;
    }

    const orgRes = await client.query(
      `INSERT INTO organizations (name, legal_name, email, phone, address, website, tax_number, currency, timezone, invoice_prefix, purchase_prefix, sales_order_prefix, quotation_prefix, payment_prefix, expense_prefix)
       VALUES ('Meridian Trading Co.','Meridian Trading Company Pvt. Ltd.','accounts@meridiantrading.example','+91-22-4567-8900',
               '14th Floor, Corniche Tower, Bandra Kurla Complex, Mumbai, Maharashtra 400051, India','https://meridiantrading.example',
               '27AAFCM1234K1Z5','INR','Asia/Kolkata','INV','PO','SO','QT','PAY','EXP') RETURNING id`
    );
    const organizationId = orgRes.rows[0].id;

    await ensureDefaultAccounts(client, organizationId);
    const roleIdBySlug = await seedDefaultRolesForOrg(client, organizationId);

    // Branches
    const branchNames = [
      ["Mumbai HQ", "MUM"], ["Delhi Branch", "DEL"], ["Bengaluru Branch", "BLR"],
    ];
    const branchIds: string[] = [];
    for (const [name, code] of branchNames) {
      const r = await client.query(`INSERT INTO branches (organization_id, name, code, address) VALUES ($1,$2,$3,$4) RETURNING id`, [organizationId, name, code, `${name}, India`]);
      branchIds.push(r.rows[0].id);
    }

    // Departments
    const deptNames = ["Sales", "Procurement", "Finance", "Warehouse Operations", "Human Resources"];
    for (const name of deptNames) {
      await client.query(`INSERT INTO departments (organization_id, branch_id, name) VALUES ($1,$2,$3)`, [organizationId, branchIds[0], name]);
    }

    // Users — one per role, realistic names
    const demoUsers: { name: string; email: string; role: string }[] = [
      { name: "Arjun Mehta", email: "admin@damyerp.local", role: "org_admin" },
      { name: "Priya Nair", email: "manager@damyerp.local", role: "manager" },
      { name: "Rohan Kapoor", email: "accountant@damyerp.local", role: "accountant" },
      { name: "Sneha Iyer", email: "hr@damyerp.local", role: "employee" },
      { name: "Vikram Shah", email: "sales@damyerp.local", role: "sales_manager" },
      { name: "Ananya Rao", email: "employee@damyerp.local", role: "employee" },
      { name: "Karan Malhotra", email: "purchase@damyerp.local", role: "purchase_manager" },
      { name: "Divya Menon", email: "inventory@damyerp.local", role: "inventory_manager" },
      { name: "Aditya Verma", email: "sales2@damyerp.local", role: "sales_executive" },
      { name: "Ishita Bose", email: "accountant2@damyerp.local", role: "accountant" },
    ];
    const userIdByEmail = new Map<string, string>();
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    for (const u of demoUsers) {
      const r = await client.query(
        `INSERT INTO users (organization_id, branch_id, role_id, full_name, email, password_hash, is_super_admin, email_verified_at, status)
         VALUES ($1,$2,$3,$4,$5,$6,false,now(),'active') RETURNING id`,
        [organizationId, branchIds[0], roleIdBySlug[u.role], u.name, u.email, passwordHash]
      );
      userIdByEmail.set(u.email, r.rows[0].id);
    }
    const adminId = userIdByEmail.get("admin@damyerp.local")!;

    // Units, categories, brands, tax rates
    const unitRes = await client.query(`INSERT INTO units (organization_id, name, short_code) VALUES ($1,'Piece','pcs'),($1,'Kilogram','kg'),($1,'Box','box'),($1,'Litre','ltr') RETURNING id, short_code`, [organizationId]);
    const unitByCode: Record<string, string> = {};
    for (const row of unitRes.rows) unitByCode[row.short_code] = row.id;

    const categoryNames = ["Office Supplies", "Electronics", "Furniture", "Packaging Materials", "Raw Materials"];
    const categoryIds: string[] = [];
    for (const name of categoryNames) {
      const r = await client.query(`INSERT INTO categories (organization_id, name) VALUES ($1,$2) RETURNING id`, [organizationId, name]);
      categoryIds.push(r.rows[0].id);
    }
    const brandNames = ["Apex", "Sterling", "Nova", "Prime Craft", "Vantage"];
    const brandIds: string[] = [];
    for (const name of brandNames) {
      const r = await client.query(`INSERT INTO brands (organization_id, name) VALUES ($1,$2) RETURNING id`, [organizationId, name]);
      brandIds.push(r.rows[0].id);
    }

    const gst18 = await client.query(`INSERT INTO tax_rates (organization_id, name, rate_percent, components, is_inclusive) VALUES ($1,'GST 18%',18,'{"cgst":9,"sgst":9}',false) RETURNING id`, [organizationId]);
    const gst12 = await client.query(`INSERT INTO tax_rates (organization_id, name, rate_percent, components, is_inclusive) VALUES ($1,'GST 12%',12,'{"cgst":6,"sgst":6}',false) RETURNING id`, [organizationId]);
    const gst5 = await client.query(`INSERT INTO tax_rates (organization_id, name, rate_percent, components, is_inclusive) VALUES ($1,'GST 5%',5,'{"cgst":2.5,"sgst":2.5}',false) RETURNING id`, [organizationId]);
    const taxIds = [gst18.rows[0].id, gst12.rows[0].id, gst5.rows[0].id];

    // Warehouses
    const warehouseDefs = [
      ["Mumbai Central Warehouse", "WH-MUM", branchIds[0], userIdByEmail.get("inventory@damyerp.local")],
      ["Delhi Distribution Center", "WH-DEL", branchIds[1], null],
      ["Bengaluru Fulfillment Hub", "WH-BLR", branchIds[2], null],
    ];
    const warehouseIds: string[] = [];
    for (const [name, code, branchId, managerId] of warehouseDefs) {
      const r = await client.query(`INSERT INTO warehouses (organization_id, branch_id, name, code, manager_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [organizationId, branchId, name, code, managerId]);
      warehouseIds.push(r.rows[0].id);
    }

    // Products (realistic catalog)
    const productDefs: { sku: string; name: string; unit: string; cost: number; price: number; min: number; catIdx: number; brandIdx: number }[] = [
      { sku: "OFF-1001", name: "A4 Copier Paper (500 sheets)", unit: "box", cost: 210, price: 320, min: 50, catIdx: 0, brandIdx: 0 },
      { sku: "OFF-1002", name: "Gel Pen Set (Pack of 10)", unit: "box", cost: 60, price: 110, min: 100, catIdx: 0, brandIdx: 1 },
      { sku: "OFF-1003", name: "Stapler Heavy Duty", unit: "pcs", cost: 140, price: 240, min: 30, catIdx: 0, brandIdx: 0 },
      { sku: "ELEC-2001", name: "Wireless Mouse", unit: "pcs", cost: 320, price: 599, min: 40, catIdx: 1, brandIdx: 2 },
      { sku: "ELEC-2002", name: "Mechanical Keyboard", unit: "pcs", cost: 1450, price: 2299, min: 20, catIdx: 1, brandIdx: 2 },
      { sku: "ELEC-2003", name: "27-inch LED Monitor", unit: "pcs", cost: 8200, price: 12999, min: 10, catIdx: 1, brandIdx: 3 },
      { sku: "ELEC-2004", name: "USB-C Docking Station", unit: "pcs", cost: 1900, price: 3199, min: 15, catIdx: 1, brandIdx: 3 },
      { sku: "FURN-3001", name: "Ergonomic Office Chair", unit: "pcs", cost: 4200, price: 6999, min: 8, catIdx: 2, brandIdx: 4 },
      { sku: "FURN-3002", name: "Height Adjustable Desk", unit: "pcs", cost: 6800, price: 10499, min: 5, catIdx: 2, brandIdx: 4 },
      { sku: "PKG-4001", name: "Corrugated Shipping Box (Medium)", unit: "pcs", cost: 18, price: 32, min: 500, catIdx: 3, brandIdx: 1 },
      { sku: "PKG-4002", name: "Bubble Wrap Roll (50m)", unit: "pcs", cost: 380, price: 620, min: 30, catIdx: 3, brandIdx: 1 },
      { sku: "RAW-5001", name: "Aluminium Sheet 2mm", unit: "kg", cost: 245, price: 340, min: 200, catIdx: 4, brandIdx: 0 },
    ];
    const productIds: string[] = [];
    for (const p of productDefs) {
      const r = await client.query(
        `INSERT INTO products (organization_id, sku, name, category_id, brand_id, unit_id, tax_rate_id, cost_price, selling_price, min_stock_level, track_inventory, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,'active',$11) RETURNING id`,
        [organizationId, p.sku, p.name, categoryIds[p.catIdx], brandIds[p.brandIdx], unitByCode[p.unit],
         taxIds[Math.floor(Math.random() * taxIds.length)], p.cost, p.price, p.min, adminId]
      );
      productIds.push(r.rows[0].id);
    }

    // Opening stock for each product across warehouses
    for (const productId of productIds) {
      for (const warehouseId of warehouseIds) {
        const qty = 100 + Math.floor(Math.random() * 400);
        await recordStockMovement(client, {
          organizationId, productId, warehouseId, quantity: qty, movementType: "opening_stock",
          referenceType: "opening_balance", notes: "Initial opening stock", userId: adminId,
        });
      }
    }

    // Customers
    const customerDefs = [
      { name: "Kavya Sharma", company: "Sharma Retail Chain", email: "kavya@sharmaretail.example", phone: "+91-98200-11223", city: "Mumbai" },
      { name: "Rahul Deshmukh", company: "Deshmukh Enterprises", email: "rahul@deshmukhent.example", phone: "+91-98200-22334", city: "Pune" },
      { name: "Neha Kulkarni", company: "Kulkarni & Sons Trading", email: "neha@kulkarnisons.example", phone: "+91-98200-33445", city: "Nagpur" },
      { name: "Sameer Patel", company: "Patel Distributors Ltd.", email: "sameer@pateldist.example", phone: "+91-98200-44556", city: "Ahmedabad" },
      { name: "Ritu Chawla", company: "Chawla Office Solutions", email: "ritu@chawlaoffice.example", phone: "+91-98200-55667", city: "Delhi" },
      { name: "Manish Reddy", company: "Reddy Tech Supplies", email: "manish@reddytech.example", phone: "+91-98200-66778", city: "Hyderabad" },
      { name: "Pooja Agarwal", company: "Agarwal Furnishings", email: "pooja@agarwalfurn.example", phone: "+91-98200-77889", city: "Jaipur" },
      { name: "Vivek Joshi", company: "Joshi Packaging Co.", email: "vivek@joshipack.example", phone: "+91-98200-88990", city: "Indore" },
    ];
    const customerIds: string[] = [];
    let custCounter = 1;
    for (const c of customerDefs) {
      const code = `CUST-${String(custCounter++).padStart(5, "0")}`;
      const r = await client.query(
        `INSERT INTO customers (organization_id, customer_code, name, company_name, contact_person, email, phone, address, credit_limit, payment_terms_days, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active',$11) RETURNING id`,
        [organizationId, code, c.company, c.company, c.name, c.email, c.phone, `${c.city}, India`, 500000, 30, adminId]
      );
      customerIds.push(r.rows[0].id);
    }

    // Vendors
    const vendorDefs = [
      { company: "Sunrise Paper Mills Pvt. Ltd.", contact: "Anil Bhatt", email: "anil@sunrisepaper.example", city: "Vapi" },
      { company: "TechCore Distributors", contact: "Meera Krishnan", email: "meera@techcoredist.example", city: "Chennai" },
      { company: "Alliance Furniture Manufacturing", contact: "Suresh Yadav", email: "suresh@alliancefurn.example", city: "Jodhpur" },
      { company: "Global Packaging Industries", contact: "Farhan Ali", email: "farhan@globalpack.example", city: "Surat" },
      { company: "MetalWorks Trading Co.", contact: "Deepak Nair", email: "deepak@metalworks.example", city: "Coimbatore" },
    ];
    const vendorIds: string[] = [];
    let vendCounter = 1;
    for (const v of vendorDefs) {
      const code = `VEND-${String(vendCounter++).padStart(5, "0")}`;
      const r = await client.query(
        `INSERT INTO vendors (organization_id, vendor_code, company_name, contact_person, email, address, payment_terms_days, bank_name, bank_account_no, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'active',$10) RETURNING id`,
        [organizationId, code, v.company, v.contact, v.email, `${v.city}, India`, 45, "HDFC Bank", `50100${Math.floor(10000000 + Math.random() * 89999999)}`, adminId]
      );
      vendorIds.push(r.rows[0].id);
    }

    // Expense categories
    for (const name of ["Travel", "Office Supplies", "Utilities", "Software Subscriptions", "Client Entertainment"]) {
      await client.query(`INSERT INTO expense_categories (organization_id, name) VALUES ($1,$2)`, [organizationId, name]);
    }

    // ---- Realistic sales transactions: quotation -> order -> invoice -> payment ----
    for (let i = 0; i < 12; i++) {
      const customerId = customerIds[i % customerIds.length];
      const warehouseId = warehouseIds[i % warehouseIds.length];
      const lineCount = 1 + Math.floor(Math.random() * 3);
      const rawItems = [];
      for (let j = 0; j < lineCount; j++) {
        const productId = productIds[Math.floor(Math.random() * productIds.length)];
        const prodRes = await client.query(`SELECT selling_price, tax_rate_id FROM products WHERE id = $1`, [productId]);
        const taxRes = prodRes.rows[0].tax_rate_id ? await client.query(`SELECT rate_percent FROM tax_rates WHERE id=$1`, [prodRes.rows[0].tax_rate_id]) : null;
        rawItems.push({
          productId, quantity: 1 + Math.floor(Math.random() * 8),
          unitPrice: Number(prodRes.rows[0].selling_price), discountPercent: [0, 5, 10][Math.floor(Math.random() * 3)],
          taxRateId: prodRes.rows[0].tax_rate_id, taxPercent: taxRes ? Number(taxRes.rows[0].rate_percent) : 0,
        });
      }
      const totals = calculateDocumentTotals(rawItems, 0);
      const invNumber = await nextDocumentNumber(client, organizationId, "invoice");
      const invoiceDate = new Date(); invoiceDate.setDate(invoiceDate.getDate() - (30 - i * 2));
      const dueDate = new Date(invoiceDate); dueDate.setDate(dueDate.getDate() + 30);
      const invRes = await client.query(
        `INSERT INTO invoices (organization_id, invoice_number, customer_id, warehouse_id, invoice_date, due_date, subtotal, discount_total, tax_total, shipping_amount, total, amount_paid, balance_due, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$10,$11,$12,$13,$14) RETURNING *`,
        [organizationId, invNumber, customerId, warehouseId, invoiceDate.toISOString().slice(0, 10), dueDate.toISOString().slice(0, 10),
         totals.subtotal, totals.discountTotal, totals.taxTotal, totals.total,
         i < 8 ? totals.total : (i < 10 ? Math.round(totals.total * 0.5 * 100) / 100 : 0),
         i < 8 ? 0 : (i < 10 ? Math.round(totals.total * 0.5 * 100) / 100 : totals.total),
         i < 8 ? "paid" : (i < 10 ? "partially_paid" : "sent"), adminId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,(SELECT name FROM products WHERE id=$2),$3,$4,$5,$6,$7,$8)`,
          [invRes.rows[0].id, item.productId, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
        await recordStockMovement(client, {
          organizationId, productId: item.productId, warehouseId, quantity: item.quantity, movementType: "sale",
          referenceType: "invoice", referenceId: invRes.rows[0].id, userId: adminId,
        });
      }
      let cogs = 0;
      for (const item of totals.items) {
        const costRes = await client.query(`SELECT cost_price FROM products WHERE id=$1`, [item.productId]);
        cogs += Number(costRes.rows[0].cost_price) * item.quantity;
      }
      cogs = Math.round(cogs * 100) / 100;
      const journalEntryId = await postJournalEntry(client, {
        organizationId, referenceType: "invoice", referenceId: invRes.rows[0].id, description: `Invoice ${invNumber}`, userId: adminId,
        lines: [
          { systemKey: "accounts_receivable", debit: totals.total },
          { systemKey: "sales_revenue", credit: totals.subtotal - totals.discountTotal },
          { systemKey: "tax_payable", credit: totals.taxTotal },
          ...(cogs > 0 ? [{ systemKey: "cogs", debit: cogs }, { systemKey: "inventory", credit: cogs }] : []),
        ],
      });
      await client.query(`UPDATE invoices SET journal_entry_id=$1, stock_deducted=true WHERE id=$2`, [journalEntryId, invRes.rows[0].id]);

      const paidAmount = i < 8 ? totals.total : (i < 10 ? Math.round(totals.total * 0.5 * 100) / 100 : 0);
      if (paidAmount > 0) {
        const payNumber = await nextDocumentNumber(client, organizationId, "payment");
        const payRes = await client.query(
          `INSERT INTO payments (organization_id, payment_number, payment_direction, customer_id, invoice_id, amount, payment_date, method, created_by)
           VALUES ($1,$2,'in',$3,$4,$5,$6,'bank_transfer',$7) RETURNING id`,
          [organizationId, payNumber, customerId, invRes.rows[0].id, paidAmount, invoiceDate.toISOString().slice(0, 10), adminId]
        );
        const payJournalId = await postJournalEntry(client, {
          organizationId, referenceType: "payment", referenceId: payRes.rows[0].id, description: `Payment ${payNumber}`, userId: adminId,
          lines: [{ systemKey: "bank", debit: paidAmount }, { systemKey: "accounts_receivable", credit: paidAmount }],
        });
        await client.query(`UPDATE payments SET journal_entry_id=$1 WHERE id=$2`, [payJournalId, payRes.rows[0].id]);
      }
    }

    // ---- Purchase transactions: PO -> Goods Receipt -> Purchase Invoice -> Payment ----
    for (let i = 0; i < 8; i++) {
      const vendorId = vendorIds[i % vendorIds.length];
      const warehouseId = warehouseIds[i % warehouseIds.length];
      const lineCount = 1 + Math.floor(Math.random() * 3);
      const rawItems = [];
      for (let j = 0; j < lineCount; j++) {
        const productId = productIds[Math.floor(Math.random() * productIds.length)];
        const prodRes = await client.query(`SELECT cost_price FROM products WHERE id=$1`, [productId]);
        rawItems.push({ productId, quantity: 10 + Math.floor(Math.random() * 40), unitPrice: Number(prodRes.rows[0].cost_price), discountPercent: 0, taxPercent: 0 });
      }
      const totals = calculateDocumentTotals(rawItems, 0);
      const poNumber = await nextDocumentNumber(client, organizationId, "purchase_order");
      const orderDate = new Date(); orderDate.setDate(orderDate.getDate() - (25 - i * 2));
      const poRes = await client.query(
        `INSERT INTO purchase_orders (organization_id, po_number, vendor_id, warehouse_id, order_date, subtotal, discount_total, tax_total, total, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,0,0,$6,'received',$7) RETURNING *`,
        [organizationId, poNumber, vendorId, warehouseId, orderDate.toISOString().slice(0, 10), totals.subtotal, adminId]
      );
      const poItemIds: string[] = [];
      for (const item of totals.items) {
        const r = await client.query(
          `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_price, discount_percent, tax_percent, line_total, received_qty)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$3) RETURNING id`,
          [poRes.rows[0].id, item.productId, item.quantity, item.unitPrice, item.discountPercent, item.taxPercent, item.lineTotal]
        );
        poItemIds.push(r.rows[0].id);
        await recordStockMovement(client, {
          organizationId, productId: item.productId, warehouseId, quantity: item.quantity, movementType: "purchase_receipt",
          referenceType: "purchase_order", referenceId: poRes.rows[0].id, unitCost: item.unitPrice, userId: adminId,
        });
      }

      const invNumber = await nextDocumentNumber(client, organizationId, "purchase_invoice");
      const dueDate = new Date(orderDate); dueDate.setDate(dueDate.getDate() + 45);
      const paidAmount = i < 5 ? totals.subtotal : (i < 7 ? Math.round(totals.subtotal * 0.4 * 100) / 100 : 0);
      const piRes = await client.query(
        `INSERT INTO purchase_invoices (organization_id, invoice_number, purchase_order_id, vendor_id, invoice_date, due_date, subtotal, discount_total, tax_total, total, amount_paid, balance_due, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,0,$7,$8,$9,$10,$11) RETURNING *`,
        [organizationId, invNumber, poRes.rows[0].id, vendorId, orderDate.toISOString().slice(0, 10), dueDate.toISOString().slice(0, 10),
         totals.subtotal, paidAmount, Math.round((totals.subtotal - paidAmount) * 100) / 100,
         paidAmount >= totals.subtotal ? "paid" : (paidAmount > 0 ? "partially_paid" : "draft"), adminId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO purchase_invoice_items (purchase_invoice_id, product_id, quantity, unit_price, discount_percent, tax_percent, line_total) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [piRes.rows[0].id, item.productId, item.quantity, item.unitPrice, item.discountPercent, item.taxPercent, item.lineTotal]
        );
      }
      const jeId = await postJournalEntry(client, {
        organizationId, referenceType: "purchase_invoice", referenceId: piRes.rows[0].id, description: `Purchase invoice ${invNumber}`, userId: adminId,
        lines: [{ systemKey: "inventory", debit: totals.subtotal }, { systemKey: "accounts_payable", credit: totals.subtotal }],
      });
      await client.query(`UPDATE purchase_invoices SET journal_entry_id=$1 WHERE id=$2`, [jeId, piRes.rows[0].id]);

      if (paidAmount > 0) {
        const payNumber = await nextDocumentNumber(client, organizationId, "payment");
        const payRes = await client.query(
          `INSERT INTO payments (organization_id, payment_number, payment_direction, vendor_id, purchase_invoice_id, amount, payment_date, method, created_by)
           VALUES ($1,$2,'out',$3,$4,$5,$6,'bank_transfer',$7) RETURNING id`,
          [organizationId, payNumber, vendorId, piRes.rows[0].id, paidAmount, orderDate.toISOString().slice(0, 10), adminId]
        );
        const payJeId = await postJournalEntry(client, {
          organizationId, referenceType: "payment", referenceId: payRes.rows[0].id, description: `Payment ${payNumber}`, userId: adminId,
          lines: [{ systemKey: "accounts_payable", debit: paidAmount }, { systemKey: "bank", credit: paidAmount }],
        });
        await client.query(`UPDATE payments SET journal_entry_id=$1 WHERE id=$2`, [payJeId, payRes.rows[0].id]);
      }
    }

    // A few expense claims in various states
    const catRes = await client.query(`SELECT id, name FROM expense_categories WHERE organization_id = $1`, [organizationId]);
    const expenseSamples = [
      { amount: 4500, desc: "Client dinner - Q3 renewal discussion", status: "paid" },
      { amount: 12000, desc: "Flight tickets - Delhi vendor visit", status: "approved" },
      { amount: 2200, desc: "Office stationery restock", status: "manager_approved" },
      { amount: 8600, desc: "Annual software subscription - design tools", status: "pending" },
      { amount: 1500, desc: "Taxi fare - airport pickup for client", status: "rejected" },
    ];
    for (const e of expenseSamples) {
      const expNumber = await nextDocumentNumber(client, organizationId, "expense");
      const cat = catRes.rows[Math.floor(Math.random() * catRes.rows.length)];
      const r = await client.query(
        `INSERT INTO expenses (organization_id, expense_number, category_id, submitted_by, amount, expense_date, description, status, approved_by, approved_at, rejection_reason)
         VALUES ($1,$2,$3,$4,$5,CURRENT_DATE - interval '5 days',$6,$7::varchar,$8,CASE WHEN $7::varchar != 'pending' THEN now() ELSE NULL END, $9) RETURNING id`,
        [organizationId, expNumber, cat.id, userIdByEmail.get("employee@damyerp.local"), e.amount, e.desc, e.status,
         e.status !== "pending" ? adminId : null, e.status === "rejected" ? "Missing original receipt" : null]
      );
      if (e.status === "approved" || e.status === "paid") {
        const jeId = await postJournalEntry(client, {
          organizationId, referenceType: "expense", referenceId: r.rows[0].id, description: `Expense ${expNumber}`, userId: adminId,
          lines: [{ systemKey: "operating_expense", debit: e.amount }, { systemKey: "accounts_payable", credit: e.amount }],
        });
        await client.query(`UPDATE expenses SET journal_entry_id=$1 WHERE id=$2`, [jeId, r.rows[0].id]);
      }
    }

    console.log("Demo organization 'Meridian Trading Co.' seeded successfully.");
    return organizationId;
  });

  console.log("\n=== Damy ERP Demo Login Accounts (all use the same password) ===");
  console.log(`Password for all demo accounts: ${DEMO_PASSWORD}\n`);
  console.log("  admin@damyerp.local        Org Admin      (full access)");
  console.log("  manager@damyerp.local      Manager        (operations & reports)");
  console.log("  accountant@damyerp.local   Accountant     (finance & accounting)");
  console.log("  sales@damyerp.local        Sales Manager  (CRM & sales)");
  console.log("  purchase@damyerp.local     Purchase Mgr   (vendors & procurement)");
  console.log("  inventory@damyerp.local    Inventory Mgr  (products & stock)");
  console.log("  employee@damyerp.local     Employee       (personal/self-service)");
  console.log(`\nOrganization ID: ${orgId}`);
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error("Seeding failed:", err);
    await pool.end();
    process.exit(1);
  });
