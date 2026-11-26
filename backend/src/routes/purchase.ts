import { Router } from "express";
import { requireAuth, requirePermission } from "../middleware/auth";
import * as purchaseOrders from "../controllers/purchaseOrdersController";
import * as purchaseInvoices from "../controllers/purchaseInvoicesController";
import * as payments from "../controllers/paymentsController";
import * as expenses from "../controllers/expensesController";

const router = Router();
router.use(requireAuth);

router.get("/orders", requirePermission("purchase.order.read"), purchaseOrders.list);
router.get("/orders/:id", requirePermission("purchase.order.read"), purchaseOrders.getOne);
router.post("/orders", requirePermission("purchase.order.create"), purchaseOrders.create);
router.post("/orders/:id/status", requirePermission("purchase.order.update"), purchaseOrders.updateStatus);
router.post("/goods-receipts", requirePermission("purchase.receipt.create"), purchaseOrders.createGoodsReceipt);

router.get("/invoices", requirePermission("purchase.invoice.read"), purchaseInvoices.list);
router.get("/invoices/:id", requirePermission("purchase.invoice.read"), purchaseInvoices.getOne);
router.post("/invoices", requirePermission("purchase.invoice.create"), purchaseInvoices.create);

router.post("/payments", requirePermission("purchase.payment.create"), payments.create);

router.get("/expenses", requirePermission("purchase.expense.read"), expenses.list);
router.post("/expenses", requirePermission("purchase.expense.create"), expenses.create);
router.post("/expenses/:id/status", requirePermission("purchase.expense.approve"), expenses.updateStatus);

export default router;
