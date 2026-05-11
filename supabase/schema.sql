-- Wandere — initial schema
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run).
-- Idempotent: safe to re-run, drops nothing.

-- Required for gen_random_uuid(). Supabase ships this enabled by default,
-- but enabling explicitly is harmless and protects against fresh projects.
create extension if not exists pgcrypto;

-- =============================================================
-- Tables
-- =============================================================

create table if not exists routes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,

  -- Metadata
  title          text not null,
  description    text not null default '',
  report         text not null default '',  -- post-hike trip report
  tour_type      text,                       -- swisstopo:tour_type passthrough
  hiked_on       date,                       -- when actually walked (optional)
  source_filename text,

  -- Stats (extracted from swisstopo:waypoint_stage_before)
  distance_m   double precision,
  duration_s   double precision,
  ascent_m     double precision,
  descent_m    double precision,

  -- Bounding box for cheap region queries without PostGIS
  bbox_min_lon double precision,
  bbox_min_lat double precision,
  bbox_max_lon double precision,
  bbox_max_lat double precision,

  -- Sharing
  visibility text not null default 'private'
    check (visibility in ('private','unlisted','public')),

  -- Geometry
  gpx_raw text,         -- original GPX XML for lossless re-export
  geojson jsonb,        -- track + waypoints for fast map rendering

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists routes_owner_id_idx     on routes (owner_id);
create index if not exists routes_visibility_idx   on routes (visibility);
create index if not exists routes_created_at_idx   on routes (created_at desc);

-- Per-route user flags (favourite + done). Currently stored as columns on
-- the route itself, since a route belongs to one user. If we later let
-- people favourite/check-off other people's public routes, migrate these
-- into a `user_route_flags` (user_id, route_id, is_favorite, done_at) table.
alter table routes
  add column if not exists is_favorite boolean not null default false,
  add column if not exists done_at     timestamptz;

create index if not exists routes_favorite_idx on routes (owner_id, is_favorite)
  where is_favorite;
create index if not exists routes_done_idx     on routes (owner_id, done_at)
  where done_at is not null;

create table if not exists tags (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists route_tags (
  route_id uuid not null references routes(id) on delete cascade,
  tag_id   uuid not null references tags(id)   on delete cascade,
  primary key (route_id, tag_id)
);

create table if not exists share_links (
  id         uuid primary key default gen_random_uuid(),
  route_id   uuid not null references routes(id) on delete cascade,
  token      text not null unique,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists share_links_token_idx on share_links (token);

-- =============================================================
-- updated_at trigger
-- =============================================================

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists routes_set_updated_at on routes;
create trigger routes_set_updated_at
  before update on routes
  for each row execute function set_updated_at();

-- =============================================================
-- Row Level Security
-- =============================================================

alter table routes       enable row level security;
alter table tags         enable row level security;
alter table route_tags   enable row level security;
alter table share_links  enable row level security;

-- Drop-and-recreate so re-running this script picks up policy changes.
drop policy if exists routes_select_own       on routes;
drop policy if exists routes_select_public    on routes;
drop policy if exists routes_insert_own       on routes;
drop policy if exists routes_update_own       on routes;
drop policy if exists routes_delete_own       on routes;

create policy routes_select_own    on routes
  for select using (owner_id = auth.uid());

create policy routes_select_public on routes
  for select using (visibility = 'public');

create policy routes_insert_own    on routes
  for insert with check (owner_id = auth.uid());

create policy routes_update_own    on routes
  for update using (owner_id = auth.uid())
              with check (owner_id = auth.uid());

create policy routes_delete_own    on routes
  for delete using (owner_id = auth.uid());

-- Tags: readable by everyone, creatable by any signed-in user
drop policy if exists tags_select_all          on tags;
drop policy if exists tags_insert_authenticated on tags;
create policy tags_select_all on tags
  for select using (true);
create policy tags_insert_authenticated on tags
  for insert with check (auth.uid() is not null);

-- route_tags: tied to the underlying route's permissions
drop policy if exists route_tags_select on route_tags;
drop policy if exists route_tags_modify on route_tags;
create policy route_tags_select on route_tags
  for select using (
    exists (
      select 1 from routes r
      where r.id = route_id
        and (r.owner_id = auth.uid() or r.visibility = 'public')
    )
  );
create policy route_tags_modify on route_tags
  for all using (
    exists (
      select 1 from routes r
      where r.id = route_id and r.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from routes r
      where r.id = route_id and r.owner_id = auth.uid()
    )
  );

-- share_links: only owner manages; resolution by token is via a future RPC
drop policy if exists share_links_owner on share_links;
create policy share_links_owner on share_links
  for all using (
    exists (
      select 1 from routes r
      where r.id = route_id and r.owner_id = auth.uid()
    )
  );
