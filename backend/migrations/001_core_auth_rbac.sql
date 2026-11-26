-- Damy ERP :: Migration 001
-- Core: extensions, organizations, branches, departments, users, roles, permissions, audit logs, sessions

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "citext";   -- case-insensitive emails

-- =========================================================
-- ORGANIZATIONS (tenants)
-- =========================================================
CREATE TABLE organizations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              VARCHAR(200) NOT NULL,
  legal_name        VARCHAR(200),
  logo_url          TEXT,
  address           TEXT,
  phone             VARCHAR(30),
  email             CITEXT,
  website           VARCHAR(200),
  tax_number        VARCHAR(60),          -- GST/VAT/Tax ID
  currency          VARCHAR(10) NOT NULL DEFAULT 'INR',
  timezone          VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  fiscal_year_start SMALLINT NOT NULL DEFAULT 4, -- month 1-12
  invoice_prefix    VARCHAR(20) NOT NULL DEFAULT 'INV',
  purchase_prefix   VARCHAR(20) NOT NULL DEFAULT 'PO',
  sales_order_prefix VARCHAR(20) NOT NULL DEFAULT 'SO',
  quotation_prefix  VARCHAR(20) NOT NULL DEFAULT 'QT',
  payment_prefix    VARCHAR(20) NOT NULL DEFAULT 'PAY',
  expense_prefix    VARCHAR(20) NOT NULL DEFAULT 'EXP',
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

CREATE TABLE branches (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            VARCHAR(150) NOT NULL,
  code            VARCHAR(30),
  address         TEXT,
  phone           VARCHAR(30),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ,
  UNIQUE(organization_id, code)
);

CREATE TABLE departments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id       UUID REFERENCES branches(id) ON DELETE SET NULL,
  name            VARCHAR(150) NOT NULL,
  description     TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

-- =========================================================
-- RBAC: roles & permissions
-- =========================================================
CREATE TABLE roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE, -- NULL = system default role template
  name            VARCHAR(100) NOT NULL,
  slug            VARCHAR(100) NOT NULL,
  description     TEXT,
  is_system       BOOLEAN NOT NULL DEFAULT FALSE, -- built-in role, cannot be deleted
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, slug)
);

CREATE TABLE permissions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(100) NOT NULL UNIQUE, -- e.g. sales.invoice.create
  module      VARCHAR(60) NOT NULL,
  description TEXT
);

CREATE TABLE role_permissions (
  role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- =========================================================
-- USERS
-- =========================================================
CREATE TABLE users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id            UUID REFERENCES branches(id) ON DELETE SET NULL,
  department_id        UUID REFERENCES departments(id) ON DELETE SET NULL,
  role_id              UUID NOT NULL REFERENCES roles(id),
  full_name            VARCHAR(150) NOT NULL,
  email                CITEXT NOT NULL,
  phone                VARCHAR(30),
  avatar_url           TEXT,
  password_hash        TEXT NOT NULL,
  is_super_admin       BOOLEAN NOT NULL DEFAULT FALSE,
  status                VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','disabled')),
  email_verified_at    TIMESTAMPTZ,
  failed_login_count   INTEGER NOT NULL DEFAULT 0,
  locked_until          TIMESTAMPTZ,
  last_login_at        TIMESTAMPTZ,
  last_login_ip        VARCHAR(60),
  password_reset_token  VARCHAR(255),
  password_reset_expires TIMESTAMPTZ,
  email_verify_token    VARCHAR(255),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at           TIMESTAMPTZ,
  UNIQUE(organization_id, email)
);

CREATE INDEX idx_users_org ON users(organization_id);
CREATE INDEX idx_users_email ON users(email);

CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  user_agent  TEXT,
  ip_address  VARCHAR(60),
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE login_activity (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  email_attempted CITEXT,
  success     BOOLEAN NOT NULL,
  reason      VARCHAR(100),
  ip_address  VARCHAR(60),
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_activity_user ON login_activity(user_id);

-- =========================================================
-- AUDIT LOGS (immutable)
-- =========================================================
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  action          VARCHAR(100) NOT NULL,   -- e.g. "invoice.create"
  module          VARCHAR(60) NOT NULL,
  entity          VARCHAR(60) NOT NULL,
  entity_id       UUID,
  old_value       JSONB,
  new_value       JSONB,
  ip_address      VARCHAR(60),
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_org ON audit_logs(organization_id);
CREATE INDEX idx_audit_entity ON audit_logs(entity, entity_id);

-- =========================================================
-- NOTIFICATIONS
-- =========================================================
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            VARCHAR(60) NOT NULL,
  title           VARCHAR(200) NOT NULL,
  message         TEXT,
  link            TEXT,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read);

-- =========================================================
-- DOCUMENT NUMBER SEQUENCES (per org, per doc type, per fiscal year)
-- =========================================================
CREATE TABLE document_sequences (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  doc_type        VARCHAR(30) NOT NULL, -- invoice, sales_order, purchase_order, quotation, payment, expense
  fiscal_year     VARCHAR(9) NOT NULL,  -- e.g. '2026'
  last_number     INTEGER NOT NULL DEFAULT 0,
  UNIQUE(organization_id, doc_type, fiscal_year)
);

-- generic updated_at trigger function, reused by all future tables
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_organizations_updated BEFORE UPDATE ON organizations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_branches_updated BEFORE UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_departments_updated BEFORE UPDATE ON departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_roles_updated BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
