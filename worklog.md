# Worklog — AP Fin

Chronological progress log for `ap-fin` following `PLAN.md`.

---

## 2027-01-01 — Phase 0: Inspect Excel & propose mapping
- Downloaded shared Google Sheet to `data/income.xlsx` (gitignored under `data/`).
- Inspected all 11 sheets (`Jobs`, `Done jobs`, `Paypal`, `Expenses`, `Dashboard`, `Dash clients` [hidden], `Category`, `Clients`, `Revs`, `Trang tính9`, `Dash data` [hidden]).
- Verified totals against `Dash data`: `Done jobs` paid `$3,574.00`, `Jobs` unpaid `$520.00`, total billed `$4,094.00`, `Paypal` net received `$3,491.28` (after `$82.72` fees).
- Flagged client casing/near-duplicates, PayPal transaction IDs in `INVOICE`, duplicate payout code row, and `Expenses` out-of-scope question.
- Proposed column mapping and schema additions (`code`, `social_url`, `source`, `fee_amount`, `reference`, updated `JOB_TYPES`).
- **Status:** Approved.

## 2027-01-01 — Phase 1: Scaffold, Drizzle schema, migrations, auth, app shell
- Installed dependencies using **Bun** (`bun@1.5.0`): `next@16.5.3`, `react@19.3.1`, `tailwindcss@4.3.5`, `drizzle-orm@0.44.7`, `drizzle-kit@0.31.11`, `@neondatabase/serverless@1.2.2`, `zod@3.25.76`, `lucide-react`, `vitest@3.2.7`, `typescript@5.9.3`, `eslint@9.39.5`.
- Created strict TypeScript config, Tailwind v4 design tokens (`#FFFFFF`, `#F5F5F4`, `#E7E5E4`, `#171717`, `#737373`, `#1F1F1F`, `#22C55E`, `#EF4444`, Geist font), ESLint config, Vitest config, Drizzle config, `.env.example`, `README.md`, and `scripts/hash-password.mjs`.
- Defined Drizzle schema (`src/db/schema.ts`): `clients`, `import_batches`, `jobs`, `payments`, `settings` with integer minor units for money and lazy `getDb()` pool (`src/db/index.ts`).
- Generated initial SQL migration: `drizzle/0000_conscious_hellfire_club.sql`.
- Implemented single-user auth: `scrypt` + `timingSafeEqual` password verification, HMAC-SHA256 signed HTTP-only cookie, in-memory login rate limiter, Next.js 16 `src/proxy.ts` route guard, `/api/auth/login`, `/api/auth/logout`, `/api/health`, and `/login` UI.
- Built domain helpers and tests: `money.ts`, `dates.ts` (`Asia/Ho_Chi_Minh`), `status.ts` (derived payment status & aging buckets), `colors.ts`.
- Built responsive app shell (`Sidebar` + mobile drawer + `TopBar`) and placeholder pages for `/`, `/unpaid`, `/jobs`, `/clients`, `/import`, `/settings`.
- **Verification:** `db:generate` OK, `typecheck` OK, `lint` OK, `test` 14/14 passed, `build` OK.

## 2027-01-01 — Phase 2: Excel import wizard (Pre-stage ready)
- Installed `exceljs@4.4.0`.
- Built import library:
  - `src/lib/import/types.ts` (Zod schemas, field labels, required fields).
  - `src/lib/import/normalize.ts` (English/Vietnamese header auto-suggest, `dd/mm/yyyy` / ISO / Excel serial date parser, blank/subtotal row skipping, case-insensitive client matching, near-duplicate flagging, deterministic `source_row_hash`, per-currency totals).
  - `src/lib/import/excel.ts` (stateless `.xlsx` buffer parser + optional `Paypal` sheet date/fee lookup).
- Built session-protected API routes:
  - `POST /api/import/parse`
  - `POST /api/import/preview`
  - `POST /api/import/commit` (single Drizzle transaction, duplicate-safe)
  - `GET /api/import/batches`
  - `POST /api/import/undo` (warns if records were edited after import)
- Built 4-step wizard UI (`src/components/import-wizard.tsx`) on `/import` with recent batch undo history.
- Added unit tests (`src/lib/import/normalize.test.ts`) using fake fixtures.
- **Verification:** `typecheck` OK, `lint` OK, `test` 19/19 passed, `build` OK (compiled in 778ms).
- **Status:** Pre-stage ready for Vercel deployment + Neon Postgres setup.

## 2027-01-01 — Phase 3: Jobs, clients, payments CRUD
- Added Zod validation schemas (`src/lib/validation.ts`) and shared query helpers (`src/lib/queries.ts`) with derived payment status, overdue state, and avg days to pay.
- Built session-protected REST API routes:
  - `GET/POST /api/jobs`, `GET/PATCH/DELETE /api/jobs/[id]`
  - `POST /api/payments`, `DELETE /api/payments/[id]`
  - `GET/POST /api/clients`, `GET/PATCH/DELETE /api/clients/[id]`
  - `GET/PATCH /api/settings`
- Updated `src/app/(app)/layout.tsx` to load live `unpaidCount` badge and `workspaceName` from settings.
- Built `/jobs` (`src/components/jobs-view.tsx`): search, filter, sort, Add/Edit/Delete job modals, and Record Payment modal (partial/full payments, optional fee, existing payments list & delete).
- Built `/clients` (`src/components/clients-view.tsx`) and `/clients/[id]` (`src/components/client-detail-actions.tsx`): totals, unpaid balance, avg days to pay, edit/delete client, and job history table.
- Wired `/settings` (`src/components/settings-form.tsx`) for workspace name, base currency, payment terms days, and default USD→VND exchange rate.
- Fixed Vitest + Zod v3.25.76 interop by setting `server.deps.inline: ["zod"]` in `vitest.config.ts`.
- Added unit tests (`src/lib/validation.test.ts`).
- **Verification:** `typecheck` OK, `lint` OK, `test` 22/22 passed, `build` OK.

---

## Next steps
- Proceed to **Phase 4: Unpaid page** (aging buckets, oldest-first queue, one-click Mark paid & partial payment).
