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
