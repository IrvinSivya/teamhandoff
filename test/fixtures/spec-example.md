yo, got auth working with magic links. swapped prisma for drizzle bc prisma
kept breaking on the edge runtime. can you do the settings page next? the
form component is half done in src/components/SettingsForm.tsx. don't
rename the schema fields, the mobile app reads them

## Now
- Auth: magic link login works locally and on preview deploys
- SettingsForm: layout done, no validation, not wired to API
- Known broken: `npm test` fails 2 stale snapshot tests in Header (safe to update)

## Next for you
- [ ] Wire SettingsForm to PATCH /api/settings
- [ ] Add zod validation (schema already in src/lib/schemas.ts)
- [ ] Don't touch src/db/schema.ts column names (mobile depends on them)

## Decisions in force
- 2026-12-01 | Drizzle instead of Prisma | Prisma client fails on edge runtime | a1b2c3d
- 2026-11-28 | Magic links only, no passwords | scope cut for demo day | 9f8e7d6

## History
- 2026-12-01 a1b2c3d | auth done, swapped ORM, started settings form
- 2026-11-30 77aa12c | db schema v2, seeded demo data
- 2026-11-29 3c4d5e6 | REVERSED: "use Clerk for auth" -> magic links (Clerk free tier limit)
- 2026-W47 | 4 handoffs: landing page, deploy pipeline, first schema
- 2026-10 | 9 handoffs: project setup, design system, hackathon MVP

<!-- teamhandoff v1 | author: irvin <irvin@example.com> | https://github.com/IrvinSivya/teamhandoff -->
