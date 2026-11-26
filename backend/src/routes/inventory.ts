import { Router } from "express";
import { requireAuth, requirePermission } from "../middleware/auth";
import * as inventory from "../controllers/inventoryController";

const router = Router();
router.use(requireAuth);

router.get("/ledger", requirePermission("inventory.stock.read"), inventory.ledger);
router.post("/adjust", requirePermission("inventory.stock.adjust"), inventory.adjustStock);

router.get("/transfers", requirePermission("inventory.stock.read"), inventory.listTransfers);
router.post("/transfers", requirePermission("inventory.transfer.create"), inventory.requestTransfer);
router.post("/transfers/:id/approve", requirePermission("inventory.transfer.approve"), inventory.approveTransfer);
router.post("/transfers/:id/reject", requirePermission("inventory.transfer.approve"), inventory.rejectTransfer);

export default router;
