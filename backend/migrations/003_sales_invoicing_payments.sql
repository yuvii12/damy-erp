-- Damy ERP :: Migration 003
-- Sales workflow: Quotation -> Sales Order -> Invoice -> Payment

CREATE TABLE quotations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  quotation_number VARCHAR(40) NOT NULL,
  customer_id     UUID NOT NULL REFERENCES customers(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired','cancelled')),
  quotation_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until     DATE,
  subtotal        NUMERIC(16,2) NOT NULL DEFAULT 0,
  discount_total  NUMERIC(16,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(16,2) NOT NULL DEFAULT 0,
  shipping_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
  total           NUMERIC(16,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  terms           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, quotation_number)
);

CREATE TABLE quotation_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id    UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  description     VARCHAR(255),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(16,2) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate_id     UUID REFERENCES tax_rates(id),
  tax_percent     NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total      NUMERIC(16,2) NOT NULL DEFAULT 0
);

CREATE TABLE sales_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  order_number    VARCHAR(40) NOT NULL,
  quotation_id    UUID REFERENCES quotations(id),
  customer_id     UUID NOT NULL REFERENCES customers(id),
  warehouse_id    UUID NOT NULL REFERENCES warehouses(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','confirmed','delivered','invoiced','cancelled')),
  order_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  delivery_date   DATE,
  payment_terms_days INTEGER NOT NULL DEFAULT 0,
  subtotal        NUMERIC(16,2) NOT NULL DEFAULT 0,
  discount_total  NUMERIC(16,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(16,2) NOT NULL DEFAULT 0,
  shipping_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
  total           NUMERIC(16,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, order_number)
);

CREATE TABLE sales_order_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id  UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  description     VARCHAR(255),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(16,2) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate_id     UUID REFERENCES tax_rates(id),
  tax_percent     NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total      NUMERIC(16,2) NOT NULL DEFAULT 0,
  delivered_qty   NUMERIC(16,3) NOT NULL DEFAULT 0
);

CREATE TABLE invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_number  VARCHAR(40) NOT NULL,
  sales_order_id  UUID REFERENCES sales_orders(id),
  customer_id     UUID NOT NULL REFERENCES customers(id),
  warehouse_id    UUID REFERENCES warehouses(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','partially_paid','paid','overdue','cancelled')),
  invoice_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date        DATE NOT NULL,
  subtotal        NUMERIC(16,2) NOT NULL DEFAULT 0,
  discount_total  NUMERIC(16,2) NOT NULL DEFAULT 0,
  tax_total       NUMERIC(16,2) NOT NULL DEFAULT 0,
  shipping_amount NUMERIC(16,2) NOT NULL DEFAULT 0,
  total           NUMERIC(16,2) NOT NULL DEFAULT 0,
  amount_paid     NUMERIC(16,2) NOT NULL DEFAULT 0,
  balance_due     NUMERIC(16,2) NOT NULL DEFAULT 0,
  notes           TEXT,
  terms           TEXT,
  stock_deducted  BOOLEAN NOT NULL DEFAULT FALSE, -- guards against double stock deduction
  journal_entry_id UUID, -- FK added in accounting migration
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, invoice_number)
);
CREATE INDEX idx_invoices_org ON invoices(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_invoices_customer ON invoices(customer_id);
CREATE INDEX idx_invoices_status ON invoices(status);

CREATE TABLE invoice_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id      UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  description     VARCHAR(255),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(16,2) NOT NULL,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_rate_id     UUID REFERENCES tax_rates(id),
  tax_percent     NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total      NUMERIC(16,2) NOT NULL DEFAULT 0
);

CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payment_number  VARCHAR(40) NOT NULL,
  payment_direction VARCHAR(10) NOT NULL CHECK (payment_direction IN ('in','out')), -- in=from customer, out=to vendor
  customer_id     UUID REFERENCES customers(id),
  vendor_id       UUID REFERENCES vendors(id),
  invoice_id      UUID REFERENCES invoices(id),
  purchase_invoice_id UUID, -- FK added in purchase migration
  amount          NUMERIC(16,2) NOT NULL CHECK (amount > 0),
  payment_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  method          VARCHAR(20) NOT NULL CHECK (method IN ('cash','bank_transfer','card','upi','cheque','other')),
  reference_number VARCHAR(100),
  notes           TEXT,
  attachment_url  TEXT,
  journal_entry_id UUID,
  status          VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','cancelled')),
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, payment_number),
  CHECK ( (payment_direction = 'in' AND customer_id IS NOT NULL) OR (payment_direction = 'out' AND vendor_id IS NOT NULL) )
);
CREATE INDEX idx_payments_org ON payments(organization_id);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);

CREATE TRIGGER trg_quotations_updated BEFORE UPDATE ON quotations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sales_orders_updated BEFORE UPDATE ON sales_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_invoices_updated BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
