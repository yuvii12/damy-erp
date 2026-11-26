import { Router } from "express";
import { requireAuth, requirePermission } from "../middleware/auth";
import * as accounting from "../controllers/accountingController";
import * as dashboard from "../controllers/dashboardController";
import * as system from "../controllers/systemController";
import * as users from "../controllers/usersController";

export const accountingRouter = Router();
accountingRouter.use(requireAuth);
accountingRouter.get("/accounts", requirePermission("accounting.journal.read"), accounting.listAccounts);
accountingRouter.post("/accounts", requirePermission("accounting.account.manage"), accounting.createAccount);
accountingRouter.get("/general-ledger", requirePermission("accounting.journal.read"), accounting.generalLedger);
accountingRouter.get("/reports/trial-balance", requirePermission("accounting.reports.read"), accounting.trialBalance);
accountingRouter.get("/reports/profit-and-loss", requirePermission("accounting.reports.read"), accounting.profitAndLoss);
accountingRouter.get("/reports/balance-sheet", requirePermission("accounting.reports.read"), accounting.balanceSheet);
accountingRouter.get("/reports/receivables-aging", requirePermission("accounting.reports.read"), accounting.receivablesAging);
accountingRouter.get("/reports/payables-aging", requirePermission("accounting.reports.read"), accounting.payablesAging);
accountingRouter.post("/journal-entries", requirePermission("accounting.journal.create"), accounting.createManualJournalEntry);

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get("/summary", requirePermission("dashboard.read"), dashboard.summary);
dashboardRouter.get("/sales-trend", requirePermission("dashboard.read"), dashboard.salesTrend);
dashboardRouter.get("/sales-by-category", requirePermission("dashboard.read"), dashboard.salesByCategory);
dashboardRouter.get("/top-products", requirePermission("dashboard.read"), dashboard.topProducts);
dashboardRouter.get("/recent-activity", requirePermission("dashboard.read"), dashboard.recentActivity);

export const systemRouter = Router();
systemRouter.use(requireAuth);
systemRouter.get("/audit-logs", requirePermission("audit.read"), system.listAuditLogs);
systemRouter.get("/notifications", system.listNotifications);
systemRouter.post("/notifications/:id/read", system.markNotificationRead);
systemRouter.post("/notifications/read-all", system.markAllNotificationsRead);
systemRouter.get("/search", system.globalSearch);

export const usersRouter = Router();
usersRouter.use(requireAuth);
usersRouter.get("/users", requirePermission("org.users.read"), users.listUsers);
usersRouter.post("/users", requirePermission("org.users.create"), users.createUser);
usersRouter.put("/users/:id", requirePermission("org.users.update"), users.updateUser);
usersRouter.delete("/users/:id", requirePermission("org.users.delete"), users.deactivateUser);
usersRouter.get("/roles", requirePermission("org.roles.manage"), users.listRoles);
usersRouter.get("/roles/:roleId/permissions", requirePermission("org.roles.manage"), users.getRolePermissions);
usersRouter.get("/organization", requirePermission("org.settings.read"), users.getOrgSettings);
usersRouter.put("/organization", requirePermission("org.settings.update"), users.updateOrgSettings);
