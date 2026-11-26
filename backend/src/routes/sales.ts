import { Router } from "express";
import { requireAuth, requirePermission } from "../middleware/auth";
import * as quotations from "../controllers/quotationsController";
import * as salesOrders from "../controllers/salesOrdersController";
import * as invoices from "../controllers/invoicesController";
import * as payments from "../controllers/paymentsController";

const router = Router();
router.use(requireAuth);

router.get("/quotations", requirePermission("sales.quotation.read"), quotations.list);
router.get("/quotations/:id", requirePermission("sales.quotation.read"), quotations.getOne);
router.post("/quotations", requirePermission("sales.quotation.create"), quotations.create);
router.post("/quotations/:id/status", requirePermission("sales.quotation.update"), quotations.updateStatus);

router.get("/orders", requirePermission("sales.order.read"), salesOrders.list);
router.get("/orders/:id", requirePermission("sales.order.read"), salesOrders.getOne);
router.post("/orders", requirePermission("sales.order.create"), salesOrders.create);
router.post("/orders/:id/status", requirePermission("sales.order.update"), salesOrders.updateStatus);
router.post("/orders/:id/invoice", requirePermission("sales.invoice.create"), invoices.createFromSalesOrder);

router.get("/invoices", requirePermission("sales.invoice.read"), invoices.list);
router.get("/invoices/:id", requirePermission("sales.invoice.read"), invoices.getOne);
router.post("/invoices", requirePermission("sales.invoice.create"), invoices.createDirect);
router.post("/invoices/:id/cancel", requirePermission("sales.invoice.delete"), invoices.cancel);

router.get("/payments", requirePermission("sales.payment.read"), payments.list);
router.post("/payments", requirePermission("sales.payment.create"), payments.create);

export default router;
