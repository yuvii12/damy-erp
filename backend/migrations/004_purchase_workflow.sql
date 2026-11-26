-- Damy ERP :: Migration 004
-- Purchase workflow: Purchase Order -> Goods Receipt -> Purchase Invoice -> Vendor Payment

CREATE TABLE purchase_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  po_number       VARCHAR(40) NOT NULL,
  vendor_id       UUID NOT NULL REFERENCES vendors(id),
  warehouse_id    UUID NOT NULL REFERENCES warehouses(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','partially_received','received','invoiced','cancelled')),
  order_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date   DATE,
  payment_terms_days INTEGER NOT NULL DEFAULT 0,
  subtotal        NUMERIC(16,2) NOT NULL DEFAULT 0,
  discount_total  NUMERIC(16,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(16,2) NOT NULL DEFAULT 0,
  total           NUMERIC(16,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, po_number)
);

CREATE TABLE purchase_order_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(16,2) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate_id     UUID REFERENCES tax_rates(id),
  tax_percent     NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total      NUMERIC(16,2) NOT NULL DEFAULT 0,
  received_qty    NUMERIC(16,3) NOT NULL DEFAULT 0
);

CREATE TABLE goods_receipts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  grn_number      VARCHAR(40) NOT NULL,
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id),
  warehouse_id    UUID NOT NULL REFERENCES warehouses(id),
  receipt_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, grn_number)
);

CREATE TABLE goods_receipt_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goods_receipt_id UUID NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  purchase_order_item_id UUID NOT NULL REFERENCES purchase_order_items(id),
  product_id      UUID NOT NULL REFERENCES products(id),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0)
);

CREATE TABLE purchase_invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_number  VARCHAR(40) NOT NULL,
  purchase_order_id UUID REFERENCES purchase_orders(id),
  vendor_id       UUID NOT NULL REFERENCES vendors(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','partially_paid','paid','overdue','cancelled')),
  invoice_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date        DATE NOT NULL,
  subtotal        NUMERIC(16,2) NOT NULL DEFAULT 0,
  discount_total  NUMERIC(16,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(16,2) NOT NULL DEFAULT 0,
  total           NUMERIC(16,2) NOT NULL DEFAULT 0,
  amount_paid     NUMERIC(16,2) NOT NULL DEFAULT 0,
  balance_due     NUMERIC(16,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  journal_entry_id UUID,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, invoice_number)
);
CREATE INDEX idx_purchase_invoices_org ON purchase_invoices(organization_id) WHERE deleted_at IS NULL;

CREATE TABLE purchase_invoice_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_invoice_id UUID NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(16,2) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate_id     UUID REFERENCES tax_rates(id),
  tax_percent     NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total      NUMERIC(16,2) NOT NULL DEFAULT 0
);

-- Now that purchase_invoices exists, wire the FK from payments
ALTER TABLE payments ADD CONSTRAINT fk_payments_purchase_invoice
  FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id);

-- Expenses (simple claim workflow)
CREATE TABLE expense_categories (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(120) NOT NULL,
  UNIQUE(organization_id, name)
);

CREATE TABLE expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  expense_number  VARCHAR(40) NOT NULL,
  category_id     UUID REFERENCES expense_categories(id),
  submitted_by    UUID NOT NULL REFERENCES users(id),
  amount          NUMERIC(16,2) NOT NULL CHECK (amount > 0),
  expense_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  description     TEXT,
  receipt_url     TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','manager_approved','approved','rejected','paid')),
  approved_by     UUID REFERENCES users(id),
  approved_at     TIMESTAMPTZ,
  rejection_reason TEXT,
  journal_entry_id UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, expense_number)
);
CREATE INDEX idx_expenses_org ON expenses(organization_id);

CREATE TRIGGER trg_purchase_orders_updated BEFORE UPDATE ON purchase_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_purchase_invoices_updated BEFORE UPDATE ON purchase_invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_expenses_updated BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
