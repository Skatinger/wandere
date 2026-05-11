# Wandere

Personal route library for outdoor planning, built around Swisstopo GPX
exports. PoC stage: upload a GPX shared from the Swisstopo Android app, save
it to your account, view it on a Swisstopo basemap, edit metadata, toggle
visibility, and download the original GPX back.

## Setup

### 1. Create a Supabase project

1. Sign up / sign in at [supabase.com](https://supabase.com).
2. New Project → choose a name (e.g. `wandere`), pick the **Frankfurt (eu-central)**
   region, set a strong DB password (you won't need it for the app, but save
   it anyway).
3. Wait ~2 minutes for the project to provision.

### 2. Run the schema

In the Supabase Dashboard → **SQL Editor** → **New query** → paste the entire
contents of `supabase/schema.sql` → **Run**. You should see "Success".

### 3. (Optional) Disable email confirmation for faster dev

By default, Supabase requires users to confirm their email before signing in.
For local development, you can turn this off:

Dashboard → **Authentication** → **Providers** → **Email** → uncheck
**"Confirm email"** → Save.

### 4. Wire up env vars

1. Copy `.env.local.example` to `.env.local`.
2. Dashboard → **Project Settings** → **API**.
3. Copy **Project URL** into `NEXT_PUBLIC_SUPABASE_URL`.
4. Copy the **anon / public** key into `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
5. Save.

### 5. Run

```bash
npm install
npm run dev
# open http://localhost:3000 — you'll be redirected to /auth
```

Create an account on `/auth` (sign up tab), then drop your sample GPX on
`/upload`. After saving, you land on the route detail page where you can edit
the title, description, write a trip report, toggle visibility, and download
the GPX back to share to Swisstopo.

## What's here

| File / folder                         | What it does                                            |
| ------------------------------------- | ------------------------------------------------------- |
| `supabase/schema.sql`                 | Tables, RLS policies, triggers. Run once.               |
| `middleware.ts`                       | Redirects unauthenticated users to `/auth`.             |
| `src/lib/gpx.ts`                      | Swisstopo GPX 1.1 parser with `swisstopo:*` extensions. |
| `src/lib/routes.ts`                   | CRUD against the `routes` table.                        |
| `src/lib/supabase/`                   | Browser + server clients via `@supabase/ssr`.           |
| `src/components/RouteMap.tsx`         | MapLibre map with Swisstopo WMTS tiles.                 |
| `src/components/GpxUpload.tsx`        | Drag-and-drop GPX intake (client-side parsing).         |
| `src/components/TopNav.tsx`           | Top navigation + sign-out.                              |
| `src/app/auth/`                       | Email + password sign in / sign up.                     |
| `src/app/page.tsx`                    | List of your saved routes.                              |
| `src/app/upload/page.tsx`             | Upload + preview + save.                                |
| `src/app/routes/[id]/page.tsx`        | Route detail: edit, visibility toggle, download, delete.|

## Verifying the parser without the UI

```bash
npm install --no-save @xmldom/xmldom
npx tsx scripts/verify-parser.ts path/to/route.gpx
```

## What's next

- Tags + tag-filtered search
- Photos on routes (Supabase Storage + EXIF GPS auto-locate)
- Public discovery: list of all `public` routes, anonymous read-only viewing
- Magic-link auth (nicer for friends-and-family signup)
- AI search via embeddings (`pgvector`) over title/description/report
- Mobile share-target so Swisstopo can share directly into Wandere as a PWA
