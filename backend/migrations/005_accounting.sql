-- Damy ERP :: Migration 005
-- Double-entry accounting: chart of accounts, journal entries, journal entry lines

CREATE TABLE accounts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code            VARCHAR(20) NOT NULL,
  name            VARCHAR(150) NOT NULL,
  account_type    VARCHAR(20) NOT NULL CHECK (account_type IN ('asset','liability','equity','revenue','expense')),
  parent_id       UUID REFERENCES accounts(id) ON DELETE SET NULL,
  is_system       BOOLEAN NOT NULL DEFAULT FALSE, -- protected default account used by automated postings
  system_key      VARCHAR(40), -- e.g. 'accounts_receivable', 'accounts_payable', 'cash', 'sales_revenue', 'tax_payable', 'cogs', 'inventory'
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, code),
  UNIQUE(organization_id, system_key)
);

CREATE TABLE journal_entries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  entry_number    VARCHAR(40) NOT NULL,
  entry_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_type  VARCHAR(40), -- 'invoice','payment','purchase_invoice','expense','manual','reversal'
  reference_id    UUID,
  description     TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','reversed')),
  reversed_by_entry_id UUID REFERENCES journal_entries(id),
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, entry_number)
);
CREATE INDEX idx_journal_entries_org ON journal_entries(organization_id);
CREATE INDEX idx_journal_entries_ref ON journal_entries(reference_type, reference_id);

CREATE TABLE journal_entry_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id      UUID NOT NULL REFERENCES accounts(id),
  debit           NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit          NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  description     TEXT,
  CHECK ( (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0) )
);
CREATE INDEX idx_journal_entry_items_account ON journal_entry_items(account_id);
CREATE INDEX idx_journal_entry_items_entry ON journal_entry_items(journal_entry_id);

-- wire up FKs now that journal_entries exists
ALTER TABLE invoices ADD CONSTRAINT fk_invoices_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id);
ALTER TABLE purchase_invoices ADD CONSTRAINT fk_purchase_invoices_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id);
ALTER TABLE payments ADD CONSTRAINT fk_payments_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id);
ALTER TABLE expenses ADD CONSTRAINT fk_expenses_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id);

CREATE TRIGGER trg_accounts_updated BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- A DB-level safety net: a journal entry's debits must equal its credits.
-- Enforced at the application layer transactionally; this view helps audits/tests catch drift.
CREATE VIEW journal_entry_balance_check AS
SELECT journal_entry_id,
       SUM(debit) AS total_debit,
       SUM(credit) AS total_credit,
       SUM(debit) - SUM(credit) AS diff
FROM journal_entry_items
GROUP BY journal_entry_id;
