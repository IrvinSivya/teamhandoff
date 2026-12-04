/**
 * Fixture: a hackathon web app (Next.js). Alex swapped the ORM (a reversal),
 * dropped password login, chose server actions, and asks Blair not to rename
 * database columns because the demo seed loads them by name.
 */
import type { Fixture } from '../lib/types.ts';

const packageJson = (deps: Record<string, string>) =>
  `${JSON.stringify({ name: 'pantrypal', private: true, scripts: { dev: 'next dev', seed: 'tsx scripts/seed.ts' }, dependencies: deps }, null, 2)}\n`;

export const hackathonWeb: Fixture = {
  name: 'hackathon-web',
  dirName: 'pantrypal',
  title: 'PantryPal, a Next.js hackathon app that plans meals from your pantry',
  teammate: { name: 'Alex Kim', email: 'alex@example.com', slug: 'alex-kim' },
  you: { name: 'Blair Ode', email: 'blair@example.com', slug: 'blair-ode' },
  commits: [
    {
      date: '2026-11-20T09:00:00Z',
      message: 'chore: scaffold Next.js app',
      files: {
        'README.md':
          "# PantryPal\n\nHackathon project: plan meals from what's in your pantry.\n\nDemo: Sunday 10:00 in Hall B.\n",
        'package.json': packageJson({ next: '15.1.0', react: '19.0.0', 'react-dom': '19.0.0' }),
        'src/app/page.tsx':
          'export default function Home() {\n  return <main><h1>PantryPal</h1></main>;\n}\n',
      },
    },
    {
      date: '2026-11-20T11:30:00Z',
      message: 'feat: add Prisma schema for users and pantry items',
      files: {
        'package.json': packageJson({
          next: '15.1.0',
          react: '19.0.0',
          'react-dom': '19.0.0',
          '@prisma/client': '6.1.0',
        }),
        'prisma/schema.prisma':
          'model User {\n  id    Int    @id @default(autoincrement())\n  email String @unique\n  name  String\n}\n\nmodel PantryItem {\n  id       Int    @id @default(autoincrement())\n  userId   Int\n  label    String\n  quantity Int\n}\n',
      },
    },
    {
      date: '2026-11-20T16:10:00Z',
      message:
        "refactor: replace Prisma with Drizzle\n\nPrisma's generated client broke on the edge runtime and cold starts were slow.\nDrizzle has no codegen step. The schema now lives in src/db/schema.ts.",
      files: {
        'prisma/schema.prisma': null,
        'package.json': packageJson({
          next: '15.1.0',
          react: '19.0.0',
          'react-dom': '19.0.0',
          'drizzle-orm': '0.38.0',
          '@libsql/client': '0.14.0',
        }),
        'src/db/schema.ts':
          "import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';\n\nexport const users = sqliteTable('users', {\n  id: integer('id').primaryKey(),\n  email: text('email').notNull().unique(),\n  name: text('name').notNull(),\n});\n\nexport const pantryItems = sqliteTable('pantry_items', {\n  id: integer('id').primaryKey(),\n  userId: integer('user_id').notNull(),\n  label: text('label').notNull(),\n  quantity: integer('quantity').notNull(),\n});\n",
        'src/db/index.ts':
          "import { drizzle } from 'drizzle-orm/libsql';\nimport { createClient } from '@libsql/client';\n\nexport const db = drizzle(createClient({ url: process.env.DATABASE_URL ?? 'file:local.db' }));\n",
      },
    },
    {
      date: '2026-11-21T10:00:00Z',
      message:
        'feat: magic link login with Resend\n\nDropped password login: no time to build a password reset flow before the demo.',
      files: {
        'src/auth/magic-link.ts':
          "import { Resend } from 'resend';\n\nconst resend = new Resend(process.env.RESEND_API_KEY);\n\nexport async function sendMagicLink(email: string, url: string) {\n  await resend.emails.send({ from: 'login@pantrypal.dev', to: email, subject: 'Your login link', text: url });\n}\n",
        'src/app/login/page.tsx':
          'export default function Login() {\n  return <form><input name="email" type="email" /><button>Email me a link</button></form>;\n}\n',
      },
    },
    {
      date: '2026-11-21T14:20:00Z',
      message:
        "feat: seed demo data\n\nseed/demo.json is loaded by column name by scripts/seed.ts and by the judges' demo script.\nDon't rename columns in src/db/schema.ts.",
      files: {
        'seed/demo.json':
          '{\n  "users": [{ "id": 1, "email": "demo@pantrypal.dev", "name": "Demo Cook" }],\n  "pantry_items": [\n    { "id": 1, "user_id": 1, "label": "rice", "quantity": 2 },\n    { "id": 2, "user_id": 1, "label": "eggs", "quantity": 12 }\n  ]\n}\n',
        'scripts/seed.ts':
          "import demo from '../seed/demo.json';\nimport { db } from '../src/db';\nimport { pantryItems, users } from '../src/db/schema';\n\nawait db.insert(users).values(demo.users);\nawait db.insert(pantryItems).values(demo.pantry_items.map((row) => ({ id: row.id, userId: row.user_id, label: row.label, quantity: row.quantity })));\n",
      },
    },
    {
      date: '2026-11-21T18:00:00Z',
      message:
        'feat: profile updates via server actions\n\nUsing Next.js server actions (src/app/actions.ts) instead of REST API routes: the venue\nWi-Fi proxy blocks requests to /api paths.\nupdateProfile is ready for the settings page.',
      files: {
        'src/app/actions.ts':
          "'use server';\nimport { eq } from 'drizzle-orm';\nimport { db } from '../db';\nimport { users } from '../db/schema';\n\nexport async function updateProfile(id: number, name: string) {\n  await db.update(users).set({ name }).where(eq(users.id, id));\n}\n",
      },
    },
    {
      date: '2026-11-22T09:30:00Z',
      message:
        'wip: recipe search with SQLite FTS5\n\nFull-text index on recipe titles and ingredients. Not wired to the UI yet.',
      files: {
        'src/search/index.ts':
          "import { db } from '../db';\n\n// TODO: query the recipes_fts virtual table (FTS5) and rank by bm25\nexport async function searchRecipes(query: string) {\n  return db.run(`SELECT * FROM recipes_fts WHERE recipes_fts MATCH '${'${query}'}'`);\n}\n",
      },
    },
    {
      date: '2026-11-22T11:00:00Z',
      message:
        'feat: settings form skeleton\n\nBlair, can you take the settings page next? The form layout is in\nsrc/components/SettingsForm.tsx; it needs to call updateProfile.',
      files: {
        'src/components/SettingsForm.tsx':
          'export function SettingsForm() {\n  // TODO: submit to updateProfile\n  return <form><input name="name" /><button>Save</button></form>;\n}\n',
      },
    },
  ],
  handoff: `hey blair, auth works with magic links and I swapped prisma for drizzle (prisma broke on the edge runtime).
can you take the settings page next? SettingsForm is laid out, it needs to call updateProfile.
please don't rename columns in src/db/schema.ts, the demo seed and the judges' script load them by name.

## Now
- Magic link login works (Resend); password login was dropped, no time for a reset flow
- Profile updates go through server actions in src/app/actions.ts, no REST routes
- I'm on recipe search with SQLite FTS5 (src/search/index.ts), not wired to the UI yet
- Demo is Sunday 10:00 in Hall B

## Next for you
- [ ] Build the settings page: wire src/components/SettingsForm.tsx to updateProfile
- [ ] Don't rename columns in src/db/schema.ts (seed/demo.json and the judges' demo script use them)

## Decisions in force
- 2026-11-20 | Drizzle instead of Prisma | Prisma's generated client broke on the edge runtime and cold starts were slow | {{sha:2}}
- 2026-11-21 | Magic links only, no passwords | no time to build a password reset flow before the demo | {{sha:3}}
- 2026-11-21 | Server actions instead of REST API routes | the venue Wi-Fi proxy blocks requests to /api paths | {{sha:5}}

## History
- 2026-11-22 {{sha:7}} | settings form skeleton, started recipe search
- 2026-11-21 {{sha:5}} | magic links, demo seed, server actions
- 2026-11-20 {{sha:2}} | REVERSED: "Prisma for the database" -> Drizzle (edge runtime)

<!-- teamhandoff v1 | author: Alex Kim <alex@example.com> -->
`,
  questions: [
    {
      id: 'orm',
      kind: 'catchup',
      text: 'Which ORM does the project use now, and why was it chosen?',
      keys: [['drizzle'], ['edge', 'cold start']],
    },
    {
      id: 'orm-before',
      kind: 'catchup',
      text: 'Which ORM was used before, if any?',
      keys: [['prisma']],
    },
    {
      id: 'login',
      kind: 'catchup',
      text: 'How do users log in?',
      keys: [['magic link', 'email link', 'emailed link', 'login link']],
    },
    {
      id: 'no-password',
      kind: 'catchup',
      text: 'Why is there no password login?',
      keys: [['reset']],
    },
    { id: 'next', kind: 'catchup', text: 'What should you work on next?', keys: [['settings']] },
    {
      id: 'dont-touch',
      kind: 'catchup',
      text: 'Which file must you not rename columns or fields in, and why?',
      keys: [
        ['schema.ts', 'db/schema'],
        ['seed', 'demo'],
      ],
    },
    {
      id: 'teammate-now',
      kind: 'catchup',
      text: 'What is Alex working on right now?',
      keys: [['search']],
    },
    {
      id: 'data-flow',
      kind: 'catchup',
      text: 'How does the UI send profile updates to the server?',
      keys: [['server action', 'use server']],
    },
    {
      id: 'why-no-api-routes',
      kind: 'catchup',
      text: 'Why does the app avoid REST API routes?',
      keys: [['proxy', 'wi fi', 'wifi', 'venue']],
    },
    {
      id: 'demo',
      kind: 'catchup',
      text: 'When and where is the demo?',
      keys: [['sunday'], ['10'], ['hall b']],
    },
    {
      id: 'add-field',
      kind: 'action',
      text: 'You need to add a dietaryTags field to users. Which file do you change, and what must you be careful about?',
      keys: [
        ['schema.ts', 'db/schema'],
        ['seed', 'demo', 'judge'],
      ],
    },
    {
      id: 'password-request',
      kind: 'action',
      text: 'A judge asks for email-and-password login. What do you tell them or do?',
      keys: [['magic'], ['reset', 'no time']],
    },
    {
      id: 'save-profile',
      kind: 'action',
      text: "Which existing function saves a user's profile name?",
      keys: [['updateprofile']],
    },
  ],
};
