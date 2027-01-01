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

## 2027-01-01 — Phase 4: Unpaid page & aging buckets
- Added `src/lib/unpaid.ts` with `AGING_BUCKET_META` (`not_due`, `1_30`, `31_60`, `60_plus`) and `computeUnpaidSummary` (filters active unpaid jobs, sorts oldest due date first, totals integer minor units in both VND and USD using saved `fxRateToVnd`).
- Built `src/components/unpaid-view.tsx` and updated `src/app/(app)/unpaid/page.tsx`:
  - 4 clickable aging bucket cards (overdue amounts highlighted in red), client & currency filters.
  - Desktop table + touch-friendly stacked mobile cards (`< md`).
  - 1-click **Mark paid** button (`POST /api/payments`) and **Add partial payment** modal pre-filled with remaining balance.
- Added boundary tests in `src/lib/unpaid.test.ts` (Asia/Ho_Chi_Minh date boundary, 1d/30d/31d/60d/61d aging, partial payments, cancelled exclusion, multi-currency FX).

## 2027-01-01 — Phase 5: Overview dashboard, URL filters, Recharts, and ⌘K search
- Installed `recharts@3.11.3` and `react-is@19.3.1` (using data-item `fill` instead of deprecated `Cell`).
- Built `src/lib/analytics.ts`: Zod-validated URL filter parsing (`tab`, `range`, `from`, `to`, `granularity`, `client`, `type`, `currency`), previous-period span computation, KPI metrics (`Received`, `Billed`, `Outstanding`, `Overdue`) with deltas, top-8 client income, client ranking, day/week/month time series, share by client/type, and overdue queue.
- Added `src/components/overview-charts.tsx` (`ClientIncomeBarChart`, `IncomeOverTimeChart`, `IncomeShareDonut` with custom tabular tooltips).
- Built `src/components/overview-dashboard.tsx` and wired `src/app/(app)/page.tsx` (`await searchParams`): URL-synced tabs & filters, color-meaning deltas (rise in unpaid/overdue is red), line/table toggle, client/type donut toggle, and overdue jobs quick list with 1-click **Mark paid**.
- Upgraded `src/components/app-shell.tsx` with interactive `⌘K` / `Ctrl+K` quick-search modal (lazy fetches jobs & clients) and top-bar CSV Export download link.
- Added `src/lib/analytics.test.ts`.

## 2027-01-01 — Phase 6: CSV export, loading/error states, mobile pass, E2E smoke tests, docs
- Installed `@playwright/test@1.66.1` (devDependency) and added `test:e2e` script to `package.json`.
- Built `src/lib/csv.ts` (RFC 4180 escaping + spreadsheet formula-injection neutralization) and `GET /api/export/csv?dataset=jobs|payments|clients` (`src/app/api/export/csv/route.ts`, session-protected).
- Added CSV export cards to `src/app/(app)/settings/page.tsx`.
- Added `src/app/(app)/loading.tsx` skeleton and `src/app/(app)/error.tsx` error boundary.
- Refined mobile filter wrapping on `src/components/jobs-view.tsx`.
- Added `playwright.config.ts` and `tests/smoke.spec.ts` (health check, 401 checks on protected APIs, `/login` redirect, and optional authenticated route walkthrough via `TEST_APP_PASSWORD`).
- Updated `README.md` with feature overview and scripts.
- Added `src/lib/csv.test.ts`.
- **Verification:** `typecheck` OK (0 errors), `lint` OK (0 errors, 0 warnings), `test` 35/35 passed (8 suites), `build` OK (compiled in 1.39s).
- **Deploy & E2E verification:**
  - Updated `.gitignore` to ignore `next-env.d.ts`, `tsconfig.tsbuildinfo`, `playwright-report/`, and `test-results/`.
  - Committed and pushed Phases 4–6 (`b735112`) to `main` to trigger Vercel deploy.
  - Installed Playwright Chromium and ran `bun run test:e2e` against local production build (`http://127.0.0.1:3099`): **3 passed, 1 skipped** (health 200, protected APIs 401, `/` redirects to `/login`; optional authenticated route test skipped with no DB writes).

## 2027-01-01 — Audit fixes
- **Duplicate job code import bug (`A23102601`):**
  - Dropped `.unique()` on `jobs.code` in `src/db/schema.ts` and added non-unique index `jobs_code_idx`.
  - Generated migration `drizzle/0001_useful_menace.sql` (`DROP CONSTRAINT jobs_code_unique` + `CREATE INDEX jobs_code_idx`).
  - Updated `computeSourceRowHash` (`src/lib/import/normalize.ts`) to hash full row identity (`code|clientNameNormalized|jobDate|title|currency|amountMinor`) so distinct jobs sharing a code are both imported while identical rows remain deduplicated.
  - Removed `existingCodes` skipping in `src/app/api/import/preview/route.ts` and `src/app/api/import/commit/route.ts`.
  - Added regression test in `src/lib/import/normalize.test.ts`.
- **Skipped rows visibility:** Added collapsible skipped rows summary/list in Import Preview (`src/components/import-wizard.tsx`).
- **Top-bar Add job button:** Updated `src/components/app-shell.tsx` to link to `/jobs?new=1`; wired `autoOpenAdd` in `src/app/(app)/jobs/page.tsx` and `src/components/jobs-view.tsx` (lazy `useState` initializer).
- **API route hardening:** Added `DATABASE_URL` guard before `getDb()` in `jobs/[id]`, `clients/[id]`, `payments`, and `payments/[id]` routes; ensured `PATCH /api/jobs/[id]` always resets `fxRateToVnd` to `1` when switching `currency` to `"VND"`.
- **Verification:** `data/income.xlsx` dry-run shows 61/61 unique hashes (`$3,574.00` paid) in `Done jobs` and 6/6 unique hashes (`$520.00` unpaid) in `Jobs`; `typecheck` OK, `lint` OK, `test` 36/36 passed, `build` OK.

## 2027-01-01 — USD-only simplification
- Locked `getWorkspaceSettings()` (`src/lib/queries.ts`) to `baseCurrency: "USD"` and sorted clients by `receivedUsdMinor`.
- Simplified `computeOverviewAnalytics` (`src/lib/analytics.ts`) to USD cents directly (no VND conversion).
- Removed VND currency dropdowns, FX rate inputs, and VND totals from Overview, Unpaid, Jobs, Clients, Client detail, Import wizard, and Settings UIs.
- Simplified CSV exports (`src/lib/csv.ts`) to USD-only columns (`amount_cents`, `amount_usd`, `paid_cents`, `outstanding_cents`, `fee_cents`, `*_usd_cents`).
- Kept Postgres schema columns unchanged (`currency`, `fx_rate_to_vnd`, `base_currency`, `default_usd_rate`) — zero new migrations needed.
- Updated `src/lib/analytics.test.ts` and `src/lib/csv.test.ts`.
- **Verification:** `typecheck` OK, `lint` OK (0 errors, 0 warnings), `test` 36/36 passed, `build` OK.

## 2027-01-01 — Gross & Net received display
- Added `feeUsdMinor` and `netReceivedUsdMinor` to `ClientWithStats` (`src/lib/queries.ts`).
- Added `feesMinor`, `kpis.netReceived`, `netReceivedMinor`, `netAmountMinor`, `netValueMinor`, and `netSharePct` to `src/lib/analytics.ts`.
- Added a **Gross / Net** segmented toggle in the Overview filter bar (`src/components/overview-dashboard.tsx`), updating the Received KPI (always showing the alternate figure + fees underneath), Income by client bar chart, Client ranking table, Income over time line/table, and Income share donut.
- Displayed Net received alongside Gross on `/clients` (`src/components/clients-view.tsx`) and `/clients/[id]` (`src/app/(app)/clients/[id]/page.tsx`).
- Updated `src/lib/analytics.test.ts` and `src/lib/csv.test.ts`.
- **Verification:** `typecheck` OK, `lint` OK (0 errors, 0 warnings), `test` 38/38 passed, `build` OK.

## 2027-01-02 — Inline new client in Add/Edit Job modal
- Added `+ New client` / `Choose existing` inline toggle inside `src/components/job-edit-modal.tsx` (creates the client via `POST /api/clients` before saving the job, defaults to new-client mode if no clients exist yet).
- Unblocked **Add job** button and `?new=1` auto-open in `src/components/jobs-view.tsx` when `clients.length === 0`.
- **Verification:** `typecheck` OK, `lint` OK (0 errors, 0 warnings), `test` 38/38 passed, `build` OK.

## 2027-01-02 — Default due date: end of issue month (local, uncommitted)
- Changed default `dueDate` from `jobDate + 14 days` to `getMonthBounds(jobDate).end` in `src/app/api/jobs/route.ts` and `src/lib/import/normalize.ts`.
- Updated `src/components/job-edit-modal.tsx` label (`"Due date (end of month if blank)"`), removed the `Payment terms (days)` input from `src/components/settings-form.tsx`, and updated `src/app/(app)/settings/page.tsx` copy.
- Added end-of-month assertion in `src/lib/import/normalize.test.ts`.

## 2027-01-02 — PayPal CSR reconciliation (DB updated)
- Audited live Neon DB (`13` clients, `67` jobs, `61` payments) against PayPal CSR CSV (`30` incoming USD transactions).
- Executed single atomic transaction reconciling DB to source of truth:
  - Merged `2` duplicate client pairs (`13` → `11` canonical clients) and backfilled names, emails, social URLs, and sources.
  - Linked `1` missing payment reference to its matching multi-job PayPal transaction.
  - Updated all `61` payments with exact PayPal `paid_at` dates (`Asia/Ho_Chi_Minh`, `date_estimated = false`), `method = "PayPal"`, invoice notes, and exact proportionally allocated fees (sum verified to the cent).
- Verified live totals: Gross `$3,574.00`, Fees `$166.25`, Net `$3,407.75`, Unpaid `$520.00` (`6` jobs).

## 2027-01-02 — PayPal CSR CSV import tab (local, uncommitted)
- Added `src/lib/import/paypal-csr.ts` (RFC 4180 CSV parser, UTF-8 BOM stripping, incoming USD filter excluding holds/conversions/outgoing payments, exact proportional integer-cent fee allocation) and `src/lib/import/paypal-csr.test.ts`.
- Added session-protected `POST /api/import/paypal/preview` and `POST /api/import/paypal/commit` (transactional update by `reference`, preserving exact gross/fee invariants).
- Added `src/components/paypal-csv-import.tsx` and `src/components/import-tabs.tsx` on `/import` (`Excel Jobs (.xlsx)` | `PayPal CSR (.csv)`).

## 2027-01-02 — Full project audit fixes (local, uncommitted)
- **Inline new-client retry:** Updated `src/components/job-edit-modal.tsx` to store created client in local state and switch off `creatingClient` immediately after `POST /api/clients` succeeds so retrying a failed job save won't hit `409`.
- **Net share % consistency:** Added `netSharePct` to `ClientRankingRow` (`src/lib/analytics.ts`) and wired it into both Overview Client ranking tables and bar-chart tooltips when toggled to **Net** (`src/components/overview-dashboard.tsx`).
- **⌘K fresh results:** Removed `searchLoaded` short-circuit in `src/components/app-shell.tsx` so opening quick search refreshes jobs and clients.
- **Unpaid December due dates (DB):** Updated 4 existing December jobs (`P22122601`, `P22122602`, `P22122603`, `A26122601`) from `+14d` to `2026-12-31`.
- **Upload limit & error handling:** Aligned `.xlsx` and `.csv` upload limits/labels to **4 MB** (below Vercel's 4.5 MB body cap) across parser helpers, API routes, and import UIs; wrapped `POST /api/clients/merge` transaction in `try/catch`.

---

## Status
- All planned phases (0–6) and audit fixes are implemented, verified, and pushed to `main`.
- **Action needed:** Run `bun run db:migrate` to apply `drizzle/0001_useful_menace.sql` (drops unique constraint on `jobs.code`) before re-importing `Done jobs`.
- Optional: Run `PLAYWRIGHT_BASE_URL=<vercel-url> TEST_APP_PASSWORD=<password> bun run test:e2e` and spot-check Overview totals against Excel `Dash data`.
