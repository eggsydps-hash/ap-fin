# Workspace rules

- Follow `PLAN.md`. Work one phase at a time and wait for approval between phases.
- Check the installed package versions and read their docs before using an API.
- TypeScript strict. Server Components by default.
- Money is integer minor units. Never use floats.
- Validate all external input with Zod.
- Check the session in every server action and route handler.
- Never commit `.env*`, `data/` or real client data.
- Ask before deleting data, resetting the database or running destructive migrations.
- Before saying a phase is done, run lint, type check, tests and build.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
