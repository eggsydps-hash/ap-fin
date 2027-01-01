# Freelance Income Dashboard: build plan

## 0. How to use this plan (agent: read first)
- Build phase by phase. Stop after each phase, show what works, and wait for approval.
- Inputs in the repo:
  - `docs/design-reference.png`: the visual reference.
  - `data/income.xlsx`: the initial data. It is private and must be gitignored.
- **Before writing the schema**, read every sheet of the Excel file and report: sheet names, headers, row counts, date formats, currencies, how paid/unpaid is marked, merged cells, subtotal rows and blank rows. Propose a column mapping and any schema changes, then wait for approval.
- If a file is missing, ask for it. Do not invent columns.

## 1. Goal
A private, single-user web app that answers:
1. How much have I earned (this month, this year, over time)?
2. Who owes me money, how much, and how late?
3. Which clients bring in the most?

**Out of scope for v1:** invoicing/PDFs, tax, multiple users, bank sync, emailing clients.

## 2. Stack
| Area | Choice |
|---|---|
| Framework | Next.js, latest stable (16.x or newer), App Router, TypeScript strict |
| UI | Tailwind CSS, shadcn/ui, lucide-react, TanStack Table |
| Charts | Recharts |
| Database | Neon Postgres via the Vercel Marketplace integration |
| ORM | Drizzle ORM + drizzle-kit |
| Validation | Zod |
| Excel | ExcelJS |
| Tests | Vitest (money, status, import), Playwright (smoke) |
| Hosting | Vercel |

Connections: the app uses `DATABASE_URL` (pooled). Migrations use `DATABASE_URL_UNPOOLED` (direct). Use a driver that supports transactions (`drizzle-orm/neon-serverless`) so an import is all-or-nothing.

## 3. Data model (adjust after reading the Excel file)
**clients**: id, name (unique, case-insensitive), color, contact, notes, created_at

**jobs**: id, client_id, title, type (real estate edit / custom video / AI image / logo / other), amount (bigint, minor units), currency (VND or USD), fx_rate_to_vnd, job_date, delivered_date, due_date, work_status (in_progress / delivered / cancelled), notes, import_batch_id, source_row_hash, created_at, updated_at

**payments**: id, job_id, amount (minor units, same currency as job), paid_at, fx_rate_to_vnd, method, note

**import_batches**: id, filename, imported_at, rows_total, rows_imported, rows_skipped

**settings**: base_currency (default VND), default_payment_terms_days (default 14), default_usd_rate

### Rules
- Never store money as floating point. VND has 0 decimals and USD has 2.
- Payment status is **derived**, never stored: `unpaid`, `partial`, `paid`. `overdue` means not fully paid and `due_date` is before today.
- "Today" and month boundaries use `Asia/Ho_Chi_Minh`.
- Income = payments received, by `paid_at`. Billed = job amounts, by `job_date`. Label which one each chart shows.
- Outstanding = job amount minus sum of payments. Cancelled jobs are excluded.
- VND totals use the rate saved on each record, so old months don't change when rates move.

## 4. Pages
| Route | Content |
|---|---|
| `/login` | Password form |
| `/` | Overview dashboard |
| `/unpaid` | Outstanding jobs, oldest first, aging buckets (not due, 1–30, 31–60, 60+ days late), "Mark paid" and "Add partial payment" |
| `/jobs` | Table with search, sort, filter, add/edit/delete |
| `/clients`, `/clients/[id]` | Totals, unpaid balance, average days to pay, job history |
| `/import` | Excel upload wizard |
| `/settings` | Currency, payment terms, exchange rate, export CSV |

### Overview layout (mapped from the reference)
- **Sidebar:** workspace name, then Overview, Unpaid (with count badge), Jobs, Clients, Import, Settings.
- **Top bar:** search (⌘K), "Add job" button, Export button.
- **Tabs:** Income, Unpaid, Clients.
- **Filter bar:** date range, granularity (day/week/month), client, job type, currency. Filters live in the URL.
- **KPI row:** Received, Billed, Outstanding, Overdue, each with change vs previous period.

| Reference widget | Becomes |
|---|---|
| Bar chart by brand | Income by client (top 8) |
| Ranked brand table | Client ranking: received, share %, unpaid, avg days to pay |
| Avg Position line chart | Income over time, with line/table toggle |
| Share of Voice donut | Income share by client or job type |
| (new, full width) | Overdue jobs list with "Mark paid" |

## 5. Design system
Match the reference's layout and density. Do not copy its logos, brand name or watermark.

- Light theme. Page `#FFFFFF`, sidebar `#F5F5F4`, borders `#E7E5E4`.
- Text `#171717`, muted `#737373`. Primary button `#1F1F1F` with white text.
- Positive `#22C55E`, negative `#EF4444`.
- Chart series: `#000000`, `#FFA8E2`, `#4490E2`, `#0057FF`, `#606060`, `#EF4639`, `#DCDCDC`, `#009FC1`. A client keeps the same color everywhere.
- Font: Geist or Inter, 14px base, tabular numbers for money.
- Sidebar 232px. Cards: 1px border, 16px radius, no heavy shadow.
- Card anatomy: header (icon, title, info tooltip, muted subtitle, view toggle), body (large metric + delta, chart), gray footer (data range, "See details").
- Active nav item has a light gray pill. Active tab has a black underline.
- Green/red follows meaning: a rise in unpaid money is red.
- Responsive: two columns become one below 1024px, and the sidebar becomes a drawer on mobile. The unpaid list must be usable on a phone.
- Include empty, loading and error states.

## 6. Security
- The app holds private financial data, so nothing is public.
- Single password: store a hash in `APP_PASSWORD_HASH`, issue a signed HTTP-only, secure cookie (`SESSION_SECRET`), and rate-limit login.
- Protect routes in `proxy.ts` **and** check the session inside every server action and route handler.
- Validate all input with Zod. Limit upload type and size.
- Never commit `.env*`, `data/` or any real client data. Test fixtures are fake.

## 7. Excel import
1. Upload `.xlsx`, then pick a sheet.
2. Map columns to fields (auto-suggest, including Vietnamese headers).
3. Preview with per-row errors. Handle dd/mm/yyyy, Excel serial dates, `1.500.000` style numbers, and `$`/`đ` symbols.
4. Skip blank and subtotal rows, and list what was skipped.
5. Match client names ignoring case and extra spaces, and flag near-duplicates.
6. A row marked paid creates a payment. If there is no payment date, ask which date to use and flag it.
7. Commit in one transaction. Re-importing the same file creates no duplicates.
8. Allow undo of the last import batch, with a warning if those records were edited.

After the first import, the database is the source of truth.

## 8. Phases
| # | Build | Done when |
|---|---|---|
| 0 | Inspect Excel, propose mapping | I approve it |
| 1 | Scaffold, Neon, Drizzle schema, migrations, auth, app shell | Login works on a Vercel preview |
| 2 | Import wizard | Totals in the app equal totals in Excel, per currency; a second import adds nothing |
| 3 | Jobs, clients, payments CRUD | I can add a job and record a partial payment |
| 4 | Unpaid page | Aging and overdue are correct in tests, including date boundaries |
| 5 | Overview dashboard and filters | Every number matches a SQL check; layout matches the reference |
| 6 | CSV export, mobile pass, tests, production deploy | Build, lint and tests pass |

## 9. Manual setup (the owner does this)
1. Create a GitHub repo (private).
2. Import it into Vercel.
3. Add Neon from the Vercel Marketplace and connect it to the project. Use a separate Neon branch for preview/dev.
4. Add `APP_PASSWORD_HASH` and `SESSION_SECRET` in Vercel.
5. Run `vercel env pull .env.local` for local development.

Agent: provide a script that generates the password hash, plus a `.env.example` and a README.
