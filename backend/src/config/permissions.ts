/**
 * Central catalogue of action-based permissions, grouped by module.
 * code format: <module>.<entity>.<action>
 */
export const PERMISSIONS: { code: string; module: string; description: string }[] = [
  // Organization / settings
  { code: "org.settings.read", module: "settings", description: "View organization settings" },
  { code: "org.settings.update", module: "settings", description: "Update organization settings" },
  { code: "org.users.create", module: "settings", description: "Create users" },
  { code: "org.users.read", module: "settings", description: "View users" },
  { code: "org.users.update", module: "settings", description: "Update users" },
  { code: "org.users.delete", module: "settings", description: "Deactivate users" },
  { code: "org.roles.manage", module: "settings", description: "Manage roles & permissions" },

  // Customers
  { code: "sales.customer.create", module: "sales", description: "Create customers" },
  { code: "sales.customer.read", module: "sales", description: "View customers" },
  { code: "sales.customer.update", module: "sales", description: "Update customers" },
  { code: "sales.customer.delete", module: "sales", description: "Delete customers" },

  // Quotations / sales orders / invoices / payments
  { code: "sales.quotation.create", module: "sales", description: "Create quotations" },
  { code: "sales.quotation.read", module: "sales", description: "View quotations" },
  { code: "sales.quotation.update", module: "sales", description: "Update quotations" },
  { code: "sales.quotation.delete", module: "sales", description: "Delete quotations" },
  { code: "sales.order.create", module: "sales", description: "Create sales orders" },
  { code: "sales.order.read", module: "sales", description: "View sales orders" },
  { code: "sales.order.update", module: "sales", description: "Update sales orders" },
  { code: "sales.invoice.create", module: "sales", description: "Create invoices" },
  { code: "sales.invoice.read", module: "sales", description: "View invoices" },
  { code: "sales.invoice.update", module: "sales", description: "Update invoices" },
  { code: "sales.invoice.delete", module: "sales", description: "Cancel invoices" },
  { code: "sales.payment.create", module: "sales", description: "Record customer payments" },
  { code: "sales.payment.read", module: "sales", description: "View payments" },

  // Purchase
  { code: "purchase.vendor.create", module: "purchase", description: "Create vendors" },
  { code: "purchase.vendor.read", module: "purchase", description: "View vendors" },
  { code: "purchase.vendor.update", module: "purchase", description: "Update vendors" },
  { code: "purchase.vendor.delete", module: "purchase", description: "Delete vendors" },
  { code: "purchase.order.create", module: "purchase", description: "Create purchase orders" },
  { code: "purchase.order.read", module: "purchase", description: "View purchase orders" },
  { code: "purchase.order.update", module: "purchase", description: "Update purchase orders" },
  { code: "purchase.receipt.create", module: "purchase", description: "Record goods receipts" },
  { code: "purchase.invoice.create", module: "purchase", description: "Create purchase invoices" },
  { code: "purchase.invoice.read", module: "purchase", description: "View purchase invoices" },
  { code: "purchase.payment.create", module: "purchase", description: "Pay vendors" },
  { code: "purchase.expense.create", module: "purchase", description: "Submit expenses" },
  { code: "purchase.expense.read", module: "purchase", description: "View expenses" },
  { code: "purchase.expense.approve", module: "purchase", description: "Approve expenses" },

  // Inventory
  { code: "inventory.product.create", module: "inventory", description: "Create products" },
  { code: "inventory.product.read", module: "inventory", description: "View products" },
  { code: "inventory.product.update", module: "inventory", description: "Update products" },
  { code: "inventory.product.delete", module: "inventory", description: "Delete products" },
  { code: "inventory.warehouse.manage", module: "inventory", description: "Manage warehouses" },
  { code: "inventory.stock.read", module: "inventory", description: "View stock & ledger" },
  { code: "inventory.stock.adjust", module: "inventory", description: "Adjust stock" },
  { code: "inventory.transfer.create", module: "inventory", description: "Create stock transfers" },
  { code: "inventory.transfer.approve", module: "inventory", description: "Approve stock transfers" },

  // Accounting
  { code: "accounting.account.manage", module: "accounting", description: "Manage chart of accounts" },
  { code: "accounting.journal.read", module: "accounting", description: "View journal / ledger" },
  { code: "accounting.journal.create", module: "accounting", description: "Create manual journal entries" },
  { code: "accounting.reports.read", module: "accounting", description: "View financial reports" },

  // Dashboard / reports
  { code: "dashboard.read", module: "dashboard", description: "View dashboard" },
  { code: "reports.read", module: "reports", description: "View reports" },

  // Audit
  { code: "audit.read", module: "audit", description: "View audit logs" },
];

export const ALL_PERMISSION_CODES = PERMISSIONS.map((p) => p.code);

/** Default role slugs -> permission codes they should hold out of the box. */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[] | "*"> = {
  super_admin: "*",
  org_admin: "*",
  manager: [
    "dashboard.read", "reports.read",
    "sales.customer.read", "sales.quotation.read", "sales.order.read", "sales.invoice.read", "sales.payment.read",
    "purchase.vendor.read", "purchase.order.read", "purchase.invoice.read", "purchase.expense.read", "purchase.expense.approve",
    "inventory.product.read", "inventory.stock.read", "inventory.transfer.approve",
    "accounting.reports.read", "accounting.journal.read",
    "audit.read",
  ],
  accountant: [
    "dashboard.read", "reports.read",
    "sales.invoice.read", "sales.payment.read", "sales.payment.create",
    "purchase.invoice.read", "purchase.payment.create", "purchase.expense.read", "purchase.expense.approve",
    "accounting.account.manage", "accounting.journal.read", "accounting.journal.create", "accounting.reports.read",
  ],
  sales_manager: [
    "dashboard.read", "reports.read",
    "sales.customer.create", "sales.customer.read", "sales.customer.update", "sales.customer.delete",
    "sales.quotation.create", "sales.quotation.read", "sales.quotation.update", "sales.quotation.delete",
    "sales.order.create", "sales.order.read", "sales.order.update",
    "sales.invoice.create", "sales.invoice.read", "sales.invoice.update", "sales.invoice.delete",
    "sales.payment.create", "sales.payment.read",
    "inventory.product.read", "inventory.stock.read",
  ],
  sales_executive: [
    "dashboard.read",
    "sales.customer.create", "sales.customer.read", "sales.customer.update",
    "sales.quotation.create", "sales.quotation.read", "sales.quotation.update",
    "sales.order.create", "sales.order.read",
    "sales.invoice.create", "sales.invoice.read",
    "sales.payment.read",
    "inventory.product.read", "inventory.stock.read",
  ],
  purchase_manager: [
    "dashboard.read", "reports.read",
    "purchase.vendor.create", "purchase.vendor.read", "purchase.vendor.update", "purchase.vendor.delete",
    "purchase.order.create", "purchase.order.read", "purchase.order.update",
    "purchase.receipt.create", "purchase.invoice.create", "purchase.invoice.read",
    "purchase.payment.create", "purchase.expense.read",
    "inventory.product.read", "inventory.stock.read",
  ],
  inventory_manager: [
    "dashboard.read",
    "inventory.product.create", "inventory.product.read", "inventory.product.update", "inventory.product.delete",
    "inventory.warehouse.manage", "inventory.stock.read", "inventory.stock.adjust",
    "inventory.transfer.create", "inventory.transfer.approve",
  ],
  employee: ["dashboard.read"],
};
