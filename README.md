# AP Fin — Freelance Income Dashboard

Private, single-user Next.js dashboard for tracking freelance income, unpaid/overdue jobs, and top clients.

## Setup (Local & Vercel)

1. Create a private GitHub repository and push this code.
2. Import the repository into **Vercel**.
3. Add **Neon Postgres** from the Vercel Marketplace and connect it to the project (use a separate Neon branch for preview/dev).
4. Generate your password hash and session secret:
   ```bash
   node scripts/hash-password.mjs "your-strong-password"
   ```
5. Add `APP_PASSWORD_HASH` and `SESSION_SECRET` to Vercel Environment Variables (Production & Preview).
6. Pull env vars for local development:
   ```bash
   vercel env pull .env.local
   ```
   Or copy `.env.example` to `.env.local` and fill in the values.
7. Run database migrations:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
8. Start the dev server:
   ```bash
   npm run dev
   ```

## Features

- **Overview (`/`)**: URL-synced tabs (`Income`, `Unpaid`, `Clients`) and filters (date range preset or custom range, day/week/month granularity, client, job type, currency). KPIs with previous-period deltas, Recharts visualizations (Income by client bar chart, Income over time line/table toggle, Income share donut by client or type), client ranking table, and overdue jobs quick list.
- **Unpaid (`/unpaid`)**: Oldest-first outstanding queue with clickable aging buckets (`Not due yet`, `1–30`, `31–60`, `60+` days late), 1-click **Mark paid**, partial payment modal, and mobile stacked cards.
- **Jobs (`/jobs`) & Clients (`/clients`, `/clients/[id]`)**: Full CRUD with derived payment status, partial/full payment recording, and saved record-level FX rates.
- **Import (`/import`)**: 4-step Excel `.xlsx` import wizard with English/Vietnamese header auto-suggest, PayPal sheet matching, duplicate prevention, and batch undo.
- **Export (`/api/export/csv`)**: Session-protected UTF-8 CSV exports for `jobs`, `payments`, and `clients` (accessible from the top bar and `/settings`), with integer minor units and formula-injection escaping.
- **Quick search (`⌘K` / `Ctrl+K`)**: Global command modal for jumping to pages, clients, and jobs.

## Scripts

- `bun run dev` — start Next.js dev server
- `bun run build` — production build
- `bun run lint` — run ESLint
- `bun run typecheck` — run TypeScript strict check
- `bun run test` — run Vitest unit tests
- `bun run test:e2e` — run Playwright smoke tests (set `PLAYWRIGHT_BASE_URL` and optionally `TEST_APP_PASSWORD`)
- `bun run db:generate` — generate Drizzle SQL migrations
- `bun run db:migrate` — apply migrations using `DATABASE_URL_UNPOOLED`
- `bun run hash-password` — generate `APP_PASSWORD_HASH` and `SESSION_SECRET`
