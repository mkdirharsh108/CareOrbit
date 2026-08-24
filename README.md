# CareOrbit

# CareOrbit Backend — API Reference

Backend for the [CareOrbit](https://careorbit.vercel.app) patient care
dashboard. Built as Next.js App Router route handlers (lives inside the
same repo as the frontend, under `app/api/`), with Prisma + SQLite for
storage and JWT cookie sessions for auth.

---

## Table of contents

- [Setup](#setup)
- [Auth model](#auth-model)
- [Data model](#data-model)
- [Error format](#error-format)
- [Endpoints](#endpoints)
  - [Auth](#auth)
  - [Dashboard](#dashboard)
  - [Appointments](#appointments)
  - [Medications](#medications)
  - [Care plan](#care-plan)
  - [Care score](#care-score)
  - [Providers](#providers)
  - [Companion (Medi)](#companion-medi)
- [Care score formula](#care-score-formula)
- [Design decisions](#design-decisions)

---

## Setup

```bash
pnpm add @prisma/client bcryptjs jose
pnpm add -D prisma tsx
```

Add to `package.json`:

```json
"scripts": {
  "postinstall": "prisma generate",
  "db:push": "prisma db push",
  "db:seed": "tsx prisma/seed.ts",
  "db:studio": "prisma studio"
}
```

Environment (`.env`, copy from `.env.example` — never commit this file):

```bash
DATABASE_URL="file:./dev.db"
AUTH_SECRET="<openssl rand -base64 32>"
ANTHROPIC_API_KEY=""   # optional, enables real AI visit summaries
```

Then:

```bash
pnpm db:push
pnpm db:seed     # creates demo account: jordan@careorbit.dev / password123
pnpm dev
```

---

## Auth model

Session-based, via an **httpOnly cookie** (`careorbit_session`) containing
a signed JWT (`{ sub: userId }`, HS256, 7-day expiry).

- Set by `POST /api/auth/register` and `POST /api/auth/login`.
- Cleared by `POST /api/auth/logout`.
- Every protected route calls `requireUser()` (`lib/session.ts`), which
  reads the cookie, verifies the JWT, and loads the user — or returns
  `401 { "error": "Not authenticated" }`.
- No `Authorization` header needed. Frontend `fetch` calls from the same
  origin send the cookie automatically; if calling from a separate client,
  pass `credentials: "include"`.

Passwords are hashed with **bcrypt** (`lib/auth.ts`), never stored in
plaintext, never returned in any response.

---

## Data model

| Model | Key fields | Notes |
|---|---|---|
| `User` | `name`, `email` (unique), `passwordHash`, `initials` | |
| `Appointment` | `title`, `providerName`, `providerSpecialty`, `date`, `startTime`, `endTime`, `type` (`video`/`in_person`), `location`, `status` (`confirmed`/`pending`/`cancelled`/`completed`) | |
| `Medication` | `name`, `dose`, `schedule` (`morning`/`afternoon`/`evening`/`custom`), `timeLabel`, `active` | Has many `MedicationLog` |
| `MedicationLog` | `date` (day only), `taken`, `takenAt` | One row per medication per day, unique on `(medicationId, date)` |
| `CarePlanStep` | `title`, `status` (`completed`/`up_next`/`pending`), `date`, `order` | |
| `Provider` | `name`, `specialty`, `rating`, `location`, `bio` | Not user-scoped — shared directory |
| `VisitSummary` | `appointmentId`, `summary`, `flaggedItem` | Produced by the companion endpoints |

Cancelling an appointment or removing a medication **doesn't delete the
row** — it sets `status: "cancelled"` / `active: false`, so history stays
intact for the care score and companion insights.

---

## Error format

All errors are JSON: `{ "error": "human-readable message" }`.

| Status | Meaning |
|---|---|
| `400` | Missing/invalid fields in the request body |
| `401` | No valid session cookie |
| `404` | Resource doesn't exist, or exists but belongs to another user |
| `409` | Conflict (e.g. registering an email that's already taken) |

---

## Endpoints

### Auth

#### `POST /api/auth/register`
Create an account and start a session.

**Body**
```json
{ "name": "Jordan Davis", "email": "jordan@careorbit.dev", "password": "at least 8 chars" }
```
**201**
```json
{ "user": { "id": "...", "name": "Jordan Davis", "email": "jordan@careorbit.dev", "initials": "JD", "createdAt": "..." } }
```
Errors: `400` missing fields / password too short, `409` email taken.

---

#### `POST /api/auth/login`
**Body**
```json
{ "email": "jordan@careorbit.dev", "password": "password123" }
```
**200** — same `user` shape as register. Sets the session cookie.
Errors: `401` invalid credentials.

---

#### `POST /api/auth/logout`
No body. **200** `{ "ok": true }`. Clears the session cookie.

---

#### `GET /api/auth/me`
**200** `{ "user": {...} }` or `{ "user": null }` if not logged in.
(Never 401s — safe to call unconditionally to check auth state.)

---

### Dashboard

#### `GET /api/dashboard` 🔒
One call for everything the homepage renders.

**200**
```json
{
  "user": { "id": "...", "name": "Jordan Davis", "initials": "JD", "...": "..." },
  "nextAppointment": { "id": "...", "title": "Annual wellness visit", "providerName": "Dr. Maya Chen", "date": "...", "startTime": "10:30 AM", "endTime": "11:15 AM", "status": "confirmed", "...": "..." },
  "careScore": { "score": 82, "label": "Looking good", "planProgress": 0.5, "adherence": 0.86 },
  "medications": {
    "takenCount": 1,
    "totalCount": 3,
    "items": [
      { "id": "...", "name": "Lisinopril", "dose": "10mg", "timeLabel": "Morning", "taken": false },
      { "id": "...", "name": "Vitamin D", "dose": "2000 IU", "timeLabel": "With lunch", "taken": false },
      { "id": "...", "name": "Metformin", "dose": "500mg", "timeLabel": "Evening", "taken": true }
    ]
  },
  "carePlan": [
    { "id": "...", "title": "Initial consultation", "status": "completed", "order": 1, "...": "..." }
  ],
  "companion": { "summary": "...", "flaggedItem": "..." }
}
```

---

### Appointments

#### `GET /api/appointments` 🔒
Query: `?upcoming=true` — restrict to future, non-cancelled appointments.
**200** `{ "appointments": [...] }`, sorted by date ascending.

#### `POST /api/appointments` 🔒
**Body**
```json
{
  "title": "Annual wellness visit",
  "providerName": "Dr. Maya Chen",
  "providerSpecialty": "Primary Care",
  "date": "2026-10-24",
  "startTime": "10:30 AM",
  "endTime": "11:15 AM",
  "type": "video",
  "location": null
}
```
Required: `title`, `providerName`, `date`, `startTime`, `endTime`.
`type` defaults to `"video"`. Status is always created as `"confirmed"`.
**201** `{ "appointment": {...} }`.

#### `GET /api/appointments/:id` 🔒
**200** `{ "appointment": {...} }`. **404** if missing or not yours.

#### `PATCH /api/appointments/:id` 🔒
**Body** — any subset of the create fields, plus `status`.
**200** `{ "appointment": {...} }` (updated).

#### `DELETE /api/appointments/:id` 🔒
Soft-cancels (sets `status: "cancelled"`) rather than deleting.
**200** `{ "appointment": {...} }`.

---

### Medications

#### `GET /api/medications` 🔒
Query: `?date=2026-10-24` (defaults to today). Returns active
medications with whether that day's dose is logged as taken.
**200**
```json
{
  "medications": [
    { "id": "...", "name": "Lisinopril", "dose": "10mg", "schedule": "morning", "timeLabel": "Morning", "taken": false, "takenAt": null }
  ],
  "date": "2026-08-25T00:00:00.000Z"
}
```

#### `POST /api/medications` 🔒
**Body**
```json
{ "name": "Lisinopril", "dose": "10mg", "schedule": "morning", "timeLabel": "Morning" }
```
Required: `name`, `dose`, `schedule`. **201** `{ "medication": {...} }`.

#### `PATCH /api/medications/:id` 🔒
**Body** — any subset of `name`, `dose`, `schedule`, `timeLabel`, `active`.
**200** `{ "medication": {...} }`.

#### `DELETE /api/medications/:id` 🔒
Soft-deactivates (`active: false`) — logs are preserved.
**200** `{ "medication": {...} }`.

#### `POST /api/medications/:id/log` 🔒
Marks a dose taken/untaken for a given day. Upserts, so re-calling
toggles cleanly rather than creating duplicate rows.
**Body** (all optional)
```json
{ "date": "2026-08-25", "taken": true }
```
Defaults: `date` = today, `taken` = `true`.
**200** `{ "log": { "id": "...", "medicationId": "...", "date": "...", "taken": true, "takenAt": "..." } }`.

---

### Care plan

#### `GET /api/care-plan` 🔒
**200** `{ "steps": [...] }`, sorted by `order` ascending.

#### `POST /api/care-plan` 🔒
**Body**
```json
{ "title": "Follow-up bloodwork", "date": "2026-11-01", "status": "pending" }
```
Required: `title`. `status` defaults to `"pending"`. New steps are
appended (`order` = last order + 1). **201** `{ "step": {...} }`.

#### `PATCH /api/care-plan/:id` 🔒
**Body** — any subset of `title`, `status`, `date`, `order`.
**200** `{ "step": {...} }`.

#### `DELETE /api/care-plan/:id` 🔒
Hard delete (care plan steps have no downstream history to preserve).
**200** `{ "ok": true }`.

---

### Care score

#### `GET /api/care-score` 🔒
Computed on read, not stored.
**200**
```json
{ "score": 82, "label": "Looking good", "planProgress": 0.5, "adherence": 0.86 }
```
See [Care score formula](#care-score-formula) below.

---

### Providers

Public — no auth required, since browsing the care team directory
shouldn't need a login.

#### `GET /api/providers`
Query: `?specialty=Cardiology&q=chen` (both optional, combinable).
**200** `{ "providers": [{ "id": "...", "name": "Dr. Maya Chen", "specialty": "Primary Care", "rating": 4.9, "location": "Downtown Clinic", "bio": null }] }`, sorted by rating descending.

#### `GET /api/providers/:id`
**200** `{ "provider": {...} }`. **404** if not found.

---

### Companion (Medi)

#### `GET /api/companion/insight` 🔒
Returns the latest visit summary plus a **freshly computed** flagged
item — derived from real data each time it's called (missed doses in
the last 7 days take priority; otherwise an appointment landing within
3 days; otherwise falls back to the stored summary's flagged item).
**200**
```json
{ "summary": "Blood pressure and weight were stable...", "flaggedItem": "Lisinopril refill runs out in 5 days..." }
```

#### `POST /api/companion/summarize` 🔒
Turns raw visit notes into a short summary + one flagged item, and
stores it as a new `VisitSummary`.

**Body**
```json
{ "appointmentId": "optional-id", "notes": "Free-text clinical notes..." }
```
Required: `notes`.

Behavior:
- If `ANTHROPIC_API_KEY` is set → calls Claude (`claude-sonnet-4-6`) with
  a system prompt asking for strict JSON output.
- If not set, or the API call fails → falls back to a local extractive
  summarizer (first 1–2 sentences + a regex-matched "worth watching"
  sentence), so the endpoint always works with zero external setup.

**201** `{ "visitSummary": { "id": "...", "summary": "...", "flaggedItem": "...", "createdAt": "..." } }`.

---

## Care score formula

`lib/care-score.ts`, recomputed on every request (not cached):

```
score = round(
  (carePlanCompletionRatio * 0.4 + medicationAdherenceRatio * 0.6) * 100
)
```

- **Care plan completion** = completed steps ÷ total steps (1.0 if no steps exist).
- **Medication adherence** = doses logged as taken ÷ doses expected, over
  the trailing 7 days, across all active medications (1.0 if no active
  medications).

Labels: `90+` Excellent · `75+` Looking good · `50+` On track · `25+`
Needs attention · below Getting started.

Adjust the weighting or add signals (lab results, appointment
attendance) directly in `computeCareScore()`.

---

## Design decisions

- **Soft-delete over hard-delete** for appointments and medications —
  keeps history intact for the care score and companion insights.
- **SQLite by default** so `pnpm db:push && pnpm db:seed` works with zero
  external setup. For production, change `datasource db { provider }` in
  `prisma/schema.prisma` to `postgresql` and point `DATABASE_URL` at a
  hosted instance (Vercel Postgres, Neon, Supabase) — models and routes
  don't change.
- **Minimal hand-rolled auth** (bcrypt + JWT cookie) instead of NextAuth,
  so the whole flow is readable in `lib/auth.ts` + `lib/session.ts` and
  easy to swap out later.
- **Providers are public** — browsing the care team directory doesn't
  require a login; everything else does.
