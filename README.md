# Damy ERP

**One Platform. Complete Business Control.**

A real, working, multi-tenant ERP system: PostgreSQL database, Node.js/TypeScript API with JWT auth and RBAC enforced server-side, and a Next.js/React/Tailwind frontend. No mock data, no placeholder buttons — every workflow described below is wired to a real transactional backend and has been tested end-to-end.

---

## Quick start (Docker — recommended)

Requires Docker and Docker Compose.

```bash
cd damy-erp
docker compose up -d --build
```

This starts three services plus a one-shot job:
- `postgres` — the database
- `backend` — the API on port **4000**
- `frontend` — the web app on port **3000**
- `migrate-and-seed` — runs once, applies all database migrations, then seeds a realistic demo organization. Safe to re-run.

Once the containers are healthy (`docker compose ps`), open **http://localhost:3000** and log in with any demo account below.

To reset everything (wipe the database and start fresh):
```bash
docker compose down -v
docker compose up -d --build
```

### Demo login accounts
All use the password `Password@123`.

| Role | Email |
|---|---|
| Org Admin (full access) | admin@damyerp.local |
| Manager | manager@damyerp.local |
| Accountant | accountant@damyerp.local |
| Sales Manager | sales@damyerp.local |
| Purchase Manager | purchase@damyerp.local |
| Inventory Manager | inventory@damyerp.local |
| Employee | employee@damyerp.local |

The seeded organization ("Meridian Trading Co.") includes 3 branches, 10 users, 8 customers, 5 vendors, 12 products, 3 warehouses, opening stock, ~20 real sales/purchase transactions with posted accounting entries, and a handful of expense claims in different approval states.

---

## Running without Docker (local development)

Requires Node 18+ and a local PostgreSQL 14+ instance.

```bash
# 1. Create a database
createdb damyerp

# 2. Backend
cd backend
cp .env.example .env        # edit DATABASE_URL to match your local Postgres
npm install
npm run migrate             # applies all SQL migrations
npm run seed                # loads demo data (optional but recommended)
npm run dev                 # starts the API on :4000

# 3. Frontend (in a second terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev                 # starts the web app on :3000
```

---

## Architecture

```
damy-erp/
├── backend/            Node.js + TypeScript + Express + node-postgres
│   ├── migrations/      Hand-written, numbered SQL migrations (no ORM)
│   ├── src/
│   │   ├── controllers/  One file per resource — request handling & validation
│   │   ├── services/     Business logic used by controllers AND the seed script:
│   │   │                 stock ledger, double-entry accounting, document numbering, audit log, notifications
│   │   ├── middleware/   JWT auth, permission checks, error handling
│   │   ├── routes/       Express routers, permission-gated per endpoint
│   │   ├── validators/   Zod schemas — no request reaches the DB unvalidated
│   │   └── scripts/      migrate.ts, seed.ts
│   └── Dockerfile
├── frontend/           Next.js 15 (App Router) + TypeScript + Tailwind
│   └── src/
│       ├── app/(app)/    All protected pages, grouped by module
│       ├── components/   Reusable table, modal, line-item builder, sidebar, topbar
│       └── lib/          API client (with auto token refresh), auth context, formatting
└── docker-compose.yml
```

**Why no ORM (Prisma/TypeORM)?** The backend talks to Postgres directly via `pg` with hand-written, numbered SQL migration files. This keeps the schema fully inspectable and avoids a native-binary dependency, at the cost of writing SQL by hand. The schema is still fully normalized with foreign keys, constraints, indexes, and triggers — see `backend/migrations/`.

**Multi-tenancy**: every business table carries `organization_id`. Every query in every controller filters by the authenticated user's `organization_id` — there is no code path that can read cross-tenant data.

**RBAC**: permissions are action-based strings (`sales.invoice.create`, `inventory.stock.adjust`, etc.), stored in the database and re-fetched fresh on every request — the frontend's permission checks are for UX only; the API is the actual enforcement boundary.

**Transactions**: every multi-step business operation (e.g. "create invoice" = insert invoice + items + deduct stock + post journal entry) runs inside a single Postgres transaction (`withTransaction`) and rolls back completely on any failure.

**Double-entry accounting**: `postJournalEntry()` refuses to post any entry where debits ≠ credits. Sales, purchases, and payments all post through this single function, so the ledger can never drift out of balance. Verified live: trial balance stayed balanced through invoice creation, payment, and cancellation-with-reversal.

---

## What's implemented and working

- **Auth & security**: register (creates org + admin), login, logout, refresh tokens, forgot/reset password, change password, account lockout after failed attempts, login activity log, rate limiting on auth endpoints, bcrypt password hashing, Helmet security headers, CORS.
- **RBAC**: 9 default roles with granular permissions, custom role support in the schema, permission viewer UI, server-side enforcement tested for every role.
- **Multi-tenant organizations**: company profile, branches, departments, configurable document number prefixes, currency, tax number.
- **Customers & Vendors**: full CRUD, search/filter/sort/pagination, statement view (invoices + payments + outstanding balance), soft delete with a business-rule guard against deleting parties with transaction history.
- **Products & Inventory**: full CRUD, categories/brands/units/tax rates, per-warehouse stock, low-stock detection, an **immutable stock ledger** (every movement is a row, never just a counter), stock adjustments, inter-warehouse transfers with a request→approve/reject workflow.
- **Sales**: Quotation → Sales Order → Invoice → Payment, each with real status-transition validation. Direct invoicing is also supported. Invoice creation deducts stock and posts a journal entry (Dr Accounts Receivable / Cr Sales Revenue / Cr Tax Payable / Dr COGS / Cr Inventory) inside one transaction. Cancelling an invoice reverses the journal entry and restores stock — but only if unpaid, enforced server-side.
- **Purchase**: Purchase Order → Goods Receipt (supports partial receipts, tracked per line) → Purchase Invoice → Vendor Payment. Expense claims with a manager→final approval workflow; a user cannot approve their own claim (enforced server-side, tested).
- **Payments**: applied against a specific invoice/bill, cannot exceed the remaining balance (enforced, tested), auto-updates invoice status (`sent` → `partially_paid` → `paid`).
- **Accounting**: chart of accounts (system + custom accounts), general ledger, trial balance, profit & loss, balance sheet, receivables/payables aging — all computed live from posted journal entries, not static numbers.
- **Dashboard**: sales/purchases/profit/receivables/payables/inventory value/low-stock/pending-approvals, all live queries; sales trend, category breakdown, and top-products charts; date-range filtering (today/yesterday/7d/30d/this month/last month/quarter/year).
- **Audit log**: every sensitive mutation writes an immutable row (who, what, before/after values, IP, timestamp); viewer UI with module filtering.
- **Notifications**: in-app notification center with unread badge, generated on key events (invoice created, payment received, expense submitted).
- **Global search**: `Ctrl+K` command palette searching customers, vendors, products, invoices, and purchase orders.
- **UI**: responsive layout, dark mode, reusable data table (search/sort/paginate), consistent status badges, confirmation dialogs, toasts, empty states.

## What's scaffolded in the schema but not yet built out with UI/endpoints

HR, attendance, leave, payroll, CRM/leads, production/BOM, fixed assets, document/file attachments, email sending (SMTP is wired for password reset but not templated), CSV/Excel import-export, and 2FA/OAuth login. The database schema and architecture are deliberately structured so these extend the same patterns (organization-scoped tables, permission codes, audit logging, transactional services) rather than requiring a redesign.

## Health check

```
GET http://localhost:4000/api/health
→ { "status": "healthy", "timestamp": "..." }
```
