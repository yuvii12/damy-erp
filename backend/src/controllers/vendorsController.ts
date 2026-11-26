import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { vendorSchema } from "../validators/masterData";
import { writeAudit } from "../services/audit";

const SORT_COLUMNS = ["company_name", "created_at", "vendor_code"];

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: SORT_COLUMNS, defaultSort: "created_at" });
    const status = req.query.status as string | undefined;

    const conditions = ["organization_id = $1", "deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) {
      values.push(`%${params.search}%`);
      conditions.push(`(company_name ILIKE $${values.length} OR email ILIKE $${values.length} OR vendor_code ILIKE $${values.length})`);
    }
    if (status) { values.push(status); conditions.push(`status = $${values.length}`); }
    const where = conditions.join(" AND ");

    const totalRes = await pool.query(`SELECT COUNT(*) FROM vendors WHERE ${where}`, values);
    const total = parseInt(totalRes.rows[0].count, 10);

    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT v.*, 
              COALESCE((SELECT SUM(pi.balance_due) FROM purchase_invoices pi WHERE pi.vendor_id = v.id AND pi.deleted_at IS NULL AND pi.status NOT IN ('cancelled','draft')), 0) AS outstanding_balance
       FROM vendors v WHERE ${where} ORDER BY ${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, total));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(`SELECT * FROM vendors WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [req.params.id, organizationId]);
    if (r.rowCount === 0) throw Errors.notFound("Vendor not found");
    return ok(res, r.rows[0]);
  } catch (err) { next(err); }
}

export async function statement(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const vendorRes = await pool.query(`SELECT * FROM vendors WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [req.params.id, organizationId]);
    if (vendorRes.rowCount === 0) throw Errors.notFound("Vendor not found");

    const invoicesRes = await pool.query(
      `SELECT id, invoice_number, invoice_date, due_date, total, amount_paid, balance_due, status FROM purchase_invoices
       WHERE vendor_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY invoice_date DESC`,
      [req.params.id, organizationId]
    );
    const paymentsRes = await pool.query(
      `SELECT id, payment_number, amount, payment_date, method, reference_number FROM payments
       WHERE vendor_id = $1 AND organization_id = $2 ORDER BY payment_date DESC`,
      [req.params.id, organizationId]
    );
    const outstanding = invoicesRes.rows.reduce((s, i) => s + Number(i.balance_due), 0);
    const totalPurchases = invoicesRes.rows.reduce((s, i) => s + Number(i.total), 0);

    return ok(res, {
      vendor: vendorRes.rows[0], invoices: invoicesRes.rows, payments: paymentsRes.rows,
      summary: { totalPurchases, outstandingBalance: outstanding, invoiceCount: invoicesRes.rowCount },
    });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = vendorSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const codeRes = await client.query(`SELECT COUNT(*) FROM vendors WHERE organization_id = $1`, [organizationId]);
      const code = `VEND-${String(parseInt(codeRes.rows[0].count, 10) + 1).padStart(5, "0")}`;
      const r = await client.query(
        `INSERT INTO vendors (organization_id, vendor_code, company_name, contact_person, email, phone, address, tax_id, payment_terms_days, bank_name, bank_account_no, bank_ifsc, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [organizationId, code, body.companyName, body.contactPerson || null, body.email || null, body.phone || null, body.address || null,
         body.taxId || null, body.paymentTermsDays, body.bankName || null, body.bankAccountNo || null, body.bankIfsc || null, body.status, body.notes || null, userId]
      );
      await writeAudit({ organizationId, userId, action: "vendor.create", module: "purchase", entity: "vendor", entityId: r.rows[0].id, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "Vendor created", 201);
  } catch (err) { next(err); }
}

export async function update(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = vendorSchema.partial().parse(req.body);
    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM vendors WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Vendor not found");
      const existing = existingRes.rows[0];
      const merged = { ...existing, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) };
      const r = await client.query(
        `UPDATE vendors SET company_name=$1, contact_person=$2, email=$3, phone=$4, address=$5, tax_id=$6, payment_terms_days=$7,
           bank_name=$8, bank_account_no=$9, bank_ifsc=$10, status=$11, notes=$12 WHERE id = $13 RETURNING *`,
        [merged.company_name, merged.contact_person, merged.email, merged.phone, merged.address, merged.tax_id, merged.payment_terms_days,
         merged.bank_name, merged.bank_account_no, merged.bank_ifsc, merged.status, merged.notes, req.params.id]
      );
      await writeAudit({ organizationId, userId, action: "vendor.update", module: "purchase", entity: "vendor", entityId: String(req.params.id), oldValue: existing, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "Vendor updated");
  } catch (err) { next(err); }
}

export async function remove(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM vendors WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Vendor not found");
      const txnRes = await client.query(`SELECT COUNT(*) FROM purchase_invoices WHERE vendor_id = $1`, [req.params.id]);
      if (parseInt(txnRes.rows[0].count, 10) > 0) {
        throw Errors.businessRule("Cannot delete a vendor with existing purchase invoices. Mark them inactive instead.");
      }
      await client.query(`UPDATE vendors SET deleted_at = now() WHERE id = $1`, [req.params.id]);
      await writeAudit({ organizationId, userId, action: "vendor.delete", module: "purchase", entity: "vendor", entityId: String(req.params.id), oldValue: existingRes.rows[0] }, client);
    });
    return ok(res, null, "Vendor deleted");
  } catch (err) { next(err); }
}
