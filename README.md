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

## Scripts

- `npm run dev` — start Next.js dev server
- `npm run build` — production build
- `npm run lint` — run ESLint
- `npm run typecheck` — run TypeScript strict check
- `npm test` — run Vitest unit tests
- `npm run db:generate` — generate Drizzle SQL migrations
- `npm run db:migrate` — apply migrations using `DATABASE_URL_UNPOOLED`
- `npm run hash-password` — generate `APP_PASSWORD_HASH` and `SESSION_SECRET`
