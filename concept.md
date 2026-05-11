# Wandere — Concept Document (v0)

**Working title:** Wandere
**Author:** Alex
**Date:** 2026-05-10
**Status:** Draft for self-review

---

## 1. Problem & Vision

Today, routes saved in the Swisstopo Android app are trapped on the device.
There is no way to enrich them with photos, trip reports, tags, or comments,
and no way to search across them ("a 4–5h hike near Bern, snow-free in April,
suitable for kids"). Existing platforms (Komoot, AllTrails, Outdooractive) are
discovery-first: they push *their* curated routes at you. Wandere is the
opposite — it's your **personal route library**, with the option to share
publicly later.

**One-sentence pitch:** A personal, searchable library for the outdoor routes
you already plan in Swisstopo, with photos, trip reports, tags, and AI-assisted
recommendation — usable on mobile, shareable with friends, optionally public.

## 2. What this is — and isn't

| Is                                       | Isn't                                       |
| ---------------------------------------- | ------------------------------------------- |
| Personal route library                   | Discovery platform with editorial content   |
| Mobile-friendly PWA                      | Native iOS/Android app (yet)                |
| Multi-user with public/private routes    | Public-only social network                  |
| GPX-in/GPX-out around Swisstopo          | Replacement for Swisstopo's drawing tool    |
| AI search over *your* library            | General-purpose hiking chatbot              |

## 3. Scope

### MVP (v0) — what we build first

User stories, prioritized:

1. As a user, I can **sign up** and have a private space.
2. I can **upload a GPX** (shared from Swisstopo via the share sheet) and see
   the track on a map with Swisstopo tiles as the base layer.
3. I can give the route a **title, description, tags, season hints, duration,
   how-to-get-there, photos**, and a longer **trip report** (separate from
   description — written after the hike).
4. I can mark a route as **private** (default) or **public**.
5. I can **search and filter** my library by tag, season, duration, region,
   and full-text.
6. I can **download a route as GPX** and tap "Open in Swisstopo" — for now
   this means a deep link that opens `map.geo.admin.ch` with the GPX/KML
   loaded; from there the user shares to their mobile Swisstopo app.
7. I can **share a single route by link** (read-only), even if my account is
   otherwise private.

Done = I personally use it instead of the Swisstopo app's saved-routes view.

### v1 — once v0 is in daily use

- AI search ("show me 3–4h hikes near Lucerne, suitable for late April")
- AI chat over the library (RAG with `pgvector` over titles, descriptions,
  reports, tags)
- Comments from other registered users on public routes
- Friend system / private sharing groups
- Basic offline map caching for active route
- Improved photo handling (EXIF GPS → auto-locate photo on track)

### v2 — if it grows

- Public discovery feed
- Following users
- Paid tier (see §8)
- Native iOS app via Capacitor (reusing the PWA codebase)

### Explicitly out of scope (for now)

- In-app route drawing / editing (Swisstopo does this well, no need to
  duplicate)
- Live GPS tracking during the hike
- Social network features beyond friend-sharing

## 4. Tech stack

Optimized for: solo developer, fast iteration, cheap to host while small,
no premature lock-in.

| Layer       | Choice                                | Why                                                                                  |
| ----------- | ------------------------------------- | ------------------------------------------------------------------------------------ |
| Frontend    | Next.js 15 (App Router) + TypeScript  | One framework for SSR, API routes, and PWA. Great DX, Vercel-native.                 |
| Styling     | Tailwind CSS + shadcn/ui              | Fast UI without bikeshedding.                                                        |
| PWA         | `next-pwa` or hand-rolled SW + manifest | Add-to-homescreen, basic offline shell. Native feel without an app store.            |
| Map         | MapLibre GL JS                        | Open-source, no Mapbox token, works with Swisstopo WMTS.                             |
| Base tiles  | Swisstopo WMTS (`pixelkarte-farbe`, `swissimage`) | Free for non-commercial; **see §7 for commercial caveat**.                  |
| GPX parsing | `@tmcw/togeojson` or `gpxparser`      | Parse client-side on upload, store both raw GPX and simplified GeoJSON.              |
| Backend     | Supabase (Postgres + Auth + Storage + RLS) | Fastest path to multi-user with public/private rows. Postgres = future-proof.   |
| Search      | Postgres FTS (`tsvector`) → pgvector later | Start simple, add embeddings when AI features land.                              |
| AI          | Anthropic API (Claude Haiku for search ranking, Sonnet for chat) | Good price/quality. Embeddings via Voyage or OpenAI.            |
| Photos      | Supabase Storage + image transform    | Resize on upload, store original + thumbnails.                                       |
| Hosting     | Vercel (frontend) + Supabase (managed DB) | $0 to start, scales linearly with users.                                          |
| Analytics   | Plausible or PostHog                  | Self-hostable, GDPR-friendly.                                                        |

## 5. Data model (sketch)

```
users (id, email, display_name, created_at)         -- via Supabase Auth

routes
  id, owner_id (FK users)
  title, description, report (long-form trip report)
  duration_minutes, distance_m, ascent_m, descent_m
  season_tags (array: spring/summer/autumn/winter)
  difficulty (T1–T6 hiking scale, or null)
  region (text), getting_there (text)
  visibility ('private' | 'unlisted' | 'public')
  created_at, updated_at, hiked_on (date)

route_geometries
  route_id (FK), gpx_raw (text), geojson (jsonb), bbox (geometry)
  -- store both: gpx_raw for round-trip export, geojson for rendering

tags (id, name unique)
route_tags (route_id, tag_id)

photos
  id, route_id, storage_path, exif_lat, exif_lng, taken_at, caption

comments       -- v1
  id, route_id, author_id, body, created_at

share_links
  id, route_id, token (unique), expires_at
```

RLS policies:
- `routes`: owner can read/write; public rows readable by anyone; unlisted
  readable only via valid `share_link.token`.
- `photos`/`comments`: inherit visibility from their `route`.

## 6. Critical flows

### 6.1 Import from Swisstopo
1. User opens Swisstopo Android app → opens saved route → Share → "Wandere"
   (PWAs can register as share targets via the Web Share Target API).
2. App receives the GPX file, parses it client-side, shows a preview on the
   map, and prompts the user to fill in metadata before saving.

### 6.2 Export back to Swisstopo
1. User taps "Open in Swisstopo".
2. App generates a GPX (or KML) blob and uploads it to a temporary public URL
   (signed Supabase Storage URL, short TTL).
3. App opens `https://map.geo.admin.ch/?layers=KML||<signed-url>` in a new
   tab. From there the user shares to the Swisstopo mobile app via system
   share sheet.

> **Verify in week 1:** Confirm the Swisstopo Web Share Target import works
> from the mobile Android app, and confirm the `KML||<url>` deep-link
> parameter still loads remote files. If GPX isn't supported as remote layer,
> convert to KML on export.

### 6.3 AI search (v1)
- On route save, generate embeddings for title + description + report + tags
  and store in `pgvector`.
- On query, embed the query, do hybrid search (FTS + vector), rerank top-N
  with Haiku, return ranked list with brief AI-written justifications.

## 7. Licensing & legal — read before going commercial

- **Swisstopo tiles**: Free for private and limited commercial use under the
  current terms (`opendata.swiss` / `geo.admin.ch` terms). High-volume or
  paid-product use requires a separate agreement with swisstopo. **Verify
  current terms before charging users.**
- **User-generated content**: ToS + content policy, basic moderation tooling
  for v2.
- **Data protection**: Swiss FADP + GDPR if EU users. Supabase region in EU
  (Frankfurt) is fine; document a privacy policy.
- **GPX/KML attribution**: keep the original creator metadata in exported
  files.

## 8. Monetization (deferred decision)

Not for v0 or v1. When the time comes, the obvious options are:

- **Freemium**: free up to N routes, paid for unlimited + AI features + offline
  maps. Pricing reference: Komoot ~CHF 4–5/month for region packs.
- **Family/group plans** for the sharing-with-friends use case.
- **B2B**: white-label for hiking clubs, mountain schools, tourism boards.

Whichever path: the licensing question (§7) gates this entirely.

## 9. Open questions

1. **Swisstopo Web Share Target on Android** — does the share sheet actually
   surface a PWA reliably across browser/OS combinations? Test on day one.
2. **GPX → remote-load deep link** — confirm exact URL syntax for current
   `map.geo.admin.ch`.
3. **Track simplification threshold** — at what point do GPX files get too
   heavy to render? Probably ~5k points; use Douglas-Peucker if needed.
4. **Photo EXIF privacy** — strip GPS metadata from photos on public routes?
   Default yes, opt-in to keep.
5. **Naming** — "Wandere" is fine as a working title. Brand decision later.

## 10. Roadmap (concrete first steps)

### Week 1 — Validate assumptions before writing real code

- [ ] Save a route in Swisstopo Android app, share it, inspect the GPX. Does
      it have all the metadata you assumed (timestamps, name, etc.)?
- [ ] Confirm `map.geo.admin.ch` accepts a remote GPX/KML URL via query param.
- [ ] Sign up for Supabase, create the project (EU region).

### Week 2 — Bootstrap

- [ ] `create-next-app` + Tailwind + shadcn/ui + MapLibre.
- [ ] Wire Swisstopo WMTS as base layer.
- [ ] Implement GPX upload (drag-drop on desktop, file picker on mobile);
      render the track on the map.
- [ ] Save to Supabase with the data model above; basic auth.
- [ ] Web Share Target manifest entry; test the share-from-Swisstopo flow.

### Week 3–4 — MVP feature complete

- [ ] Tags, photos, trip report, season/duration/region fields.
- [ ] List view with FTS search and tag filter.
- [ ] Public/private toggle + share-link generation.
- [ ] GPX export + "Open in Swisstopo" link.
- [ ] PWA install prompt + offline shell.

### Week 5 — Live with it

- [ ] Migrate your existing Swisstopo routes one by one.
- [ ] Use it for two weekends of planning. Note every friction point. Fix the
      top three before adding any v1 feature.

---

## Decision log

- **2026-05-10** — PWA over native. One codebase, no app store, fast.
- **2026-05-10** — Multi-user from v0 (auth + public/private), but social
  features (comments, follows) deferred to v1.
- **2026-05-10** — GPX import via share sheet is enough; in-app drawing is
  out of scope until at least v2.
- **2026-05-10** — Supabase as backend. Re-evaluate at ~1k paying users.
