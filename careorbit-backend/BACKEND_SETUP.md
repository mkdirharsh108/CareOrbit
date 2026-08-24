# CareOrbit backend

This adds a full backend to the existing Next.js frontend: Prisma + SQLite
for storage, JWT cookie sessions for auth, and one API route per feature
shown on the dashboard (appointments, medications, care plan, care score,
providers, and the "Medi" companion).

## 1. Copy files into the repo

Copy this folder's contents into the root of `CareOrbit/`, merging:

```
CareOrbit/
├─ app/
│  ├─ api/            ← new
│  └─ ...existing pages...
├─ lib/
│  ├─ db.ts            ← new
│  ├─ auth.ts           ← new
│  ├─ session.ts         ← new
│  └─ care-score.ts       ← new
├─ prisma/
│  ├─ schema.prisma        ← new
│  └─ seed.ts                ← new
└─ .env.example
```

(`components.json` already points `@/lib` at `lib/`, so no path changes
are needed.)

## 2. Install dependencies

```bash
pnpm add @prisma/client bcryptjs jose
pnpm add -D prisma tsx
```

Add these scripts to `package.json`:

```json
"scripts": {
  "postinstall": "prisma generate",
  "db:push": "prisma db push",
  "db:seed": "tsx prisma/seed.ts",
  "db:studio": "prisma studio"
}
```

## 3. Configure environment

```bash
cp .env.example .env
openssl rand -base64 32   # paste the output as AUTH_SECRET
```

## 4. Create and seed the database

```bash
pnpm db:push
pnpm db:seed
```

This creates a demo account: **jordan@careorbit.dev / password123** —
matching the "Jordan Davis" data already shown in the deployed UI.

## 5. Run it

```bash
pnpm dev
```

## API reference

All routes are under `/api`. Authenticated routes read the
`careorbit_session` httpOnly cookie set by login/register — no headers
needed from the frontend as long as `fetch` calls use `credentials: "include"`
(same-origin calls in Next.js do this automatically).

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | – | Create account, starts session |
| POST | `/api/auth/login` | – | Log in, starts session |
| POST | `/api/auth/logout` | – | Clear session |
| GET | `/api/auth/me` | – | Current user or `null` |
| GET | `/api/dashboard` | ✓ | Everything the homepage needs, in one call |
| GET/POST | `/api/appointments` | ✓ | List / create appointments |
| GET/PATCH/DELETE | `/api/appointments/:id` | ✓ | Read / update / cancel one |
| GET/POST | `/api/medications` | ✓ | List today's meds + status / add a med |
| PATCH/DELETE | `/api/medications/:id` | ✓ | Update / deactivate a med |
| POST | `/api/medications/:id/log` | ✓ | Mark a dose taken (or not) for a day |
| GET/POST | `/api/care-plan` | ✓ | List / add care plan steps |
| PATCH/DELETE | `/api/care-plan/:id` | ✓ | Update / remove a step |
| GET | `/api/care-score` | ✓ | Computed 0–100 score + label |
| GET | `/api/providers?specialty=&q=` | – | Search the care team directory |
| GET | `/api/providers/:id` | – | One provider |
| GET | `/api/companion/insight` | ✓ | Medi's latest summary + flagged item |
| POST | `/api/companion/summarize` | ✓ | Turn visit notes into a summary (uses Claude if `ANTHROPIC_API_KEY` is set, else a local fallback) |

## Design notes

- **Cancel/deactivate, don't delete** appointments and medications, so
  history stays intact for the care score and companion insights.
- **Care score** = 40% care-plan completion + 60% medication adherence
  over the trailing 7 days (`lib/care-score.ts`) — swap the weighting or
  add signals (e.g. lab results) there.
- **SQLite by default** so `pnpm db:push && pnpm db:seed` works with zero
  external setup. For production, change `datasource db { provider }` in
  `schema.prisma` to `postgresql` and point `DATABASE_URL` at a hosted
  Postgres instance (Vercel Postgres, Neon, Supabase all work) — the
  models and every route stay the same.
- **Auth** is intentionally minimal (bcrypt + JWT cookie) rather than
  pulling in NextAuth, so it's easy to read and swap out. Session cookie
  is httpOnly + `sameSite: lax` and 7 days by default.
