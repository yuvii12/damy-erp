-- Damy ERP :: Migration 002
-- Master data: customers, vendors, categories, brands, units, products, warehouses, inventory, stock movements

CREATE TABLE customers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_code   VARCHAR(30) NOT NULL,
  name            VARCHAR(200) NOT NULL,
  company_name    VARCHAR(200),
  contact_person  VARCHAR(150),
  email           CITEXT,
  phone           VARCHAR(30),
  address         TEXT,
  tax_id          VARCHAR(60),
  credit_limit    NUMERIC(16,2) NOT NULL DEFAULT 0,
  payment_terms_days INTEGER NOT NULL DEFAULT 0, -- net-30 etc
  currency        VARCHAR(10) NOT NULL DEFAULT 'INR',
  status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, customer_code)
);
CREATE INDEX idx_customers_org ON customers(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_customers_name ON customers USING gin (to_tsvector('simple', name || ' ' || coalesce(company_name,'')));

CREATE TABLE vendors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_code     VARCHAR(30) NOT NULL,
  company_name    VARCHAR(200) NOT NULL,
  contact_person  VARCHAR(150),
  email           CITEXT,
  phone           VARCHAR(30),
  address         TEXT,
  tax_id          VARCHAR(60),
  payment_terms_days INTEGER NOT NULL DEFAULT 0,
  bank_name       VARCHAR(150),
  bank_account_no VARCHAR(60),
  bank_ifsc       VARCHAR(30),
  status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, vendor_code)
);
CREATE INDEX idx_vendors_org ON vendors(organization_id) WHERE deleted_at IS NULL;

CREATE TABLE categories (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(120) NOT NULL,
  parent_id       UUID REFERENCES categories(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, name)
);

CREATE TABLE brands (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(120) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, name)
);

CREATE TABLE units (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(60) NOT NULL,   -- e.g. Piece, Kg, Litre, Box
  short_code      VARCHAR(10) NOT NULL,   -- e.g. pcs, kg
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, short_code)
);

CREATE TABLE tax_rates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(60) NOT NULL,     -- e.g. GST 18%
  rate_percent    NUMERIC(5,2) NOT NULL,    -- 18.00
  components      JSONB,                    -- e.g. {"cgst":9,"sgst":9} or {"igst":18}
  is_inclusive    BOOLEAN NOT NULL DEFAULT FALSE,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, name)
);

CREATE TABLE warehouses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id       UUID REFERENCES branches(id) ON DELETE SET NULL,
  name            VARCHAR(150) NOT NULL,
  code            VARCHAR(30) NOT NULL,
  address         TEXT,
  manager_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, code)
);

CREATE TABLE products (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sku             VARCHAR(60) NOT NULL,
  name            VARCHAR(200) NOT NULL,
  description     TEXT,
  category_id     UUID REFERENCES categories(id) ON DELETE SET NULL,
  brand_id        UUID REFERENCES brands(id) ON DELETE SET NULL,
  unit_id         UUID NOT NULL REFERENCES units(id),
  tax_rate_id     UUID REFERENCES tax_rates(id) ON DELETE SET NULL,
  cost_price      NUMERIC(16,2) NOT NULL DEFAULT 0,
  selling_price   NUMERIC(16,2) NOT NULL DEFAULT 0,
  min_stock_level NUMERIC(16,3) NOT NULL DEFAULT 0,
  barcode         VARCHAR(80),
  image_url       TEXT,
  track_inventory BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
  status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, sku)
);
CREATE INDEX idx_products_org ON products(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_name ON products USING gin (to_tsvector('simple', name || ' ' || sku));

-- Current stock per product per warehouse (denormalized cache, always derived transactionally from stock_movements)
CREATE TABLE inventory (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id    UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  quantity        NUMERIC(16,3) NOT NULL DEFAULT 0,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id, warehouse_id)
);
CREATE INDEX idx_inventory_org ON inventory(organization_id);

-- Immutable stock ledger. Every stock change is a row here; `inventory.quantity` is a maintained cache.
CREATE TABLE stock_movements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  warehouse_id    UUID NOT NULL REFERENCES warehouses(id),
  movement_type   VARCHAR(30) NOT NULL CHECK (movement_type IN
                    ('purchase_receipt','sale','sales_return','purchase_return','adjustment_in','adjustment_out',
                     'transfer_in','transfer_out','production_in','production_out','opening_stock')),
  quantity        NUMERIC(16,3) NOT NULL, -- positive number; direction implied by movement_type
  direction       SMALLINT NOT NULL CHECK (direction IN (1,-1)),
  reference_type  VARCHAR(40),  -- 'sales_order','purchase_order','stock_transfer','adjustment', etc
  reference_id    UUID,
  unit_cost       NUMERIC(16,2),
  notes           TEXT,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_stock_movements_org ON stock_movements(organization_id);
CREATE INDEX idx_stock_movements_product ON stock_movements(product_id, warehouse_id);
CREATE INDEX idx_stock_movements_ref ON stock_movements(reference_type, reference_id);

CREATE TABLE stock_transfers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  transfer_number VARCHAR(40) NOT NULL,
  from_warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  to_warehouse_id   UUID NOT NULL REFERENCES warehouses(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','completed','cancelled')),
  notes           TEXT,
  requested_by    UUID REFERENCES users(id),
  approved_by     UUID REFERENCES users(id),
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, transfer_number)
);

CREATE TABLE stock_transfer_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_transfer_id UUID NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES products(id),
  quantity        NUMERIC(16,3) NOT NULL CHECK (quantity > 0)
);

CREATE TRIGGER trg_customers_updated BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_vendors_updated BEFORE UPDATE ON vendors FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_warehouses_updated BEFORE UPDATE ON warehouses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_stock_transfers_updated BEFORE UPDATE ON stock_transfers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
