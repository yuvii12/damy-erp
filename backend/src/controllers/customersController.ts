import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { customerSchema } from "../validators/masterData";
import { writeAudit } from "../services/audit";

const SORT_COLUMNS = ["name", "created_at", "credit_limit", "customer_code"];

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: SORT_COLUMNS, defaultSort: "created_at" });
    const status = req.query.status as string | undefined;

    const conditions = ["organization_id = $1", "deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) {
      values.push(`%${params.search}%`);
      conditions.push(`(name ILIKE $${values.length} OR company_name ILIKE $${values.length} OR email ILIKE $${values.length} OR customer_code ILIKE $${values.length})`);
    }
    if (status) {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    }
    const where = conditions.join(" AND ");

    const totalRes = await pool.query(`SELECT COUNT(*) FROM customers WHERE ${where}`, values);
    const total = parseInt(totalRes.rows[0].count, 10);

    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT c.*, 
              COALESCE((SELECT SUM(i.balance_due) FROM invoices i WHERE i.customer_id = c.id AND i.deleted_at IS NULL AND i.status NOT IN ('cancelled','draft')), 0) AS outstanding_balance
       FROM customers c WHERE ${where} ORDER BY ${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );

    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, total));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(`SELECT * FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [req.params.id, organizationId]);
    if (r.rowCount === 0) throw Errors.notFound("Customer not found");
    return ok(res, r.rows[0]);
  } catch (err) { next(err); }
}

/** Customer 360 view: contact info, invoices, payments, outstanding balance, activity */
export async function statement(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const customerRes = await pool.query(`SELECT * FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [req.params.id, organizationId]);
    if (customerRes.rowCount === 0) throw Errors.notFound("Customer not found");

    const invoicesRes = await pool.query(
      `SELECT id, invoice_number, invoice_date, due_date, total, amount_paid, balance_due, status FROM invoices
       WHERE customer_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY invoice_date DESC`,
      [req.params.id, organizationId]
    );
    const paymentsRes = await pool.query(
      `SELECT id, payment_number, amount, payment_date, method, reference_number FROM payments
       WHERE customer_id = $1 AND organization_id = $2 ORDER BY payment_date DESC`,
      [req.params.id, organizationId]
    );
    const outstanding = invoicesRes.rows.reduce((s, i) => s + Number(i.balance_due), 0);
    const totalSales = invoicesRes.rows.reduce((s, i) => s + Number(i.total), 0);

    return ok(res, {
      customer: customerRes.rows[0],
      invoices: invoicesRes.rows,
      payments: paymentsRes.rows,
      summary: { totalSales, outstandingBalance: outstanding, invoiceCount: invoicesRes.rowCount },
    });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = customerSchema.parse(req.body);

    const result = await withTransaction(async (client) => {
      const codeRes = await client.query(`SELECT COUNT(*) FROM customers WHERE organization_id = $1`, [organizationId]);
      const code = `CUST-${String(parseInt(codeRes.rows[0].count, 10) + 1).padStart(5, "0")}`;
      const r = await client.query(
        `INSERT INTO customers (organization_id, customer_code, name, company_name, contact_person, email, phone, address, tax_id, credit_limit, payment_terms_days, currency, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [organizationId, code, body.name, body.companyName || null, body.contactPerson || null, body.email || null, body.phone || null,
         body.address || null, body.taxId || null, body.creditLimit, body.paymentTermsDays, body.currency, body.status, body.notes || null, userId]
      );
      await writeAudit({ organizationId, userId, action: "customer.create", module: "sales", entity: "customer", entityId: r.rows[0].id, newValue: r.rows[0] }, client);
      return r.rows[0];
    });

    return ok(res, result, "Customer created", 201);
  } catch (err) { next(err); }
}

export async function update(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = customerSchema.partial().parse(req.body);

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Customer not found");
      const existing = existingRes.rows[0];

      const merged = { ...existing, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) };
      const r = await client.query(
        `UPDATE customers SET name=$1, company_name=$2, contact_person=$3, email=$4, phone=$5, address=$6, tax_id=$7,
           credit_limit=$8, payment_terms_days=$9, currency=$10, status=$11, notes=$12
         WHERE id = $13 RETURNING *`,
        [merged.name, merged.company_name, merged.contact_person, merged.email, merged.phone, merged.address, merged.tax_id,
         merged.credit_limit, merged.payment_terms_days, merged.currency, merged.status, merged.notes, req.params.id]
      );
      await writeAudit({ organizationId, userId, action: "customer.update", module: "sales", entity: "customer", entityId: String(req.params.id), oldValue: existing, newValue: r.rows[0] }, client);
      return r.rows[0];
    });

    return ok(res, result, "Customer updated");
  } catch (err) { next(err); }
}

/** Soft-deletes a customer, unless it has transaction history (business rule: preserve financial trail). */
export async function remove(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM customers WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Customer not found");

      const txnRes = await client.query(`SELECT COUNT(*) FROM invoices WHERE customer_id = $1`, [req.params.id]);
      if (parseInt(txnRes.rows[0].count, 10) > 0) {
        throw Errors.businessRule("Cannot delete a customer with existing invoices. Mark them inactive instead.");
      }
      await client.query(`UPDATE customers SET deleted_at = now() WHERE id = $1`, [req.params.id]);
      await writeAudit({ organizationId, userId, action: "customer.delete", module: "sales", entity: "customer", entityId: String(req.params.id), oldValue: existingRes.rows[0] }, client);
    });
    return ok(res, null, "Customer deleted");
  } catch (err) { next(err); }
}
