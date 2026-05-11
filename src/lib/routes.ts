"use client";

import type { ParsedRoute } from "./gpx";
import { createClient } from "./supabase/client";
import type { RouteRow, Visibility } from "./supabase/types";

/**
 * CRUD helpers for the routes table. Browser-only (uses anon key + RLS).
 * All visibility checks are enforced by Postgres policies, so a malicious
 * client can't read other people's private routes by guessing IDs.
 */

const ROUTE_FIELDS =
  "id, owner_id, title, description, report, tour_type, best_months, difficulty, tags, hiked_on, source_filename, distance_m, duration_s, ascent_m, descent_m, bbox_min_lon, bbox_min_lat, bbox_max_lon, bbox_max_lat, visibility, gpx_raw, geojson, is_favorite, done_at, created_at, updated_at";

function normalizeMonths(months: number[] | null | undefined): number[] {
  if (!months) return [];
  const s = new Set<number>();
  for (const m of months) {
    if (!Number.isInteger(m) || m < 1 || m > 12) continue;
    s.add(m);
  }
  return Array.from(s).sort((a, b) => a - b);
}

function normalizeTags(tags: string[] | null | undefined): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/\s+/g, " ");
    if (!t) continue;
    const key = t.toLocaleLowerCase("de-CH");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

export interface SaveRouteInput {
  parsed: ParsedRoute;
  filename: string;
  rawXml: string;
}

/** Build a compact GeoJSON FeatureCollection from a ParsedRoute. */
export function routeToGeoJson(parsed: ParsedRoute) {
  return {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: { kind: "track" },
        geometry: {
          type: "LineString" as const,
          coordinates: parsed.trackPoints.map((p) => [p.lon, p.lat]),
        },
      },
      ...parsed.waypoints.map((w, i) => ({
        type: "Feature" as const,
        properties: {
          kind: "waypoint",
          index: i,
          name: w.name,
          metersIntoTour: w.metersIntoTour,
          ele: w.ele,
          isControlPoint: w.isControlPoint,
        },
        geometry: { type: "Point" as const, coordinates: [w.lon, w.lat] },
      })),
    ],
  };
}

export async function saveRoute({
  parsed,
  filename,
  rawXml,
}: SaveRouteInput): Promise<RouteRow> {
  const supabase = createClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user) throw new Error("Nicht angemeldet");

  const bbox = parsed.bbox;
  const insert = {
    owner_id: user.id,
    title: parsed.title || filename.replace(/\.gpx$/i, ""),
    description: parsed.description || "",
    report: "",
    tour_type: parsed.tourType,
    best_months: normalizeMonths(parsed.bestSeasonMonths),
    difficulty: parsed.difficulty,
    tags: normalizeTags(parsed.tags),
    hiked_on: null,
    source_filename: filename,
    distance_m: parsed.stats.distanceM || null,
    duration_s: parsed.stats.durationS || null,
    ascent_m: parsed.stats.ascentM || null,
    descent_m: parsed.stats.descentM || null,
    bbox_min_lon: bbox?.[0] ?? null,
    bbox_min_lat: bbox?.[1] ?? null,
    bbox_max_lon: bbox?.[2] ?? null,
    bbox_max_lat: bbox?.[3] ?? null,
    visibility: "private" as Visibility,
    gpx_raw: rawXml,
    geojson: routeToGeoJson(parsed),
    is_favorite: false,
    done_at: null,
  };

  const { data, error } = await supabase
    .from("routes")
    .insert(insert)
    .select(ROUTE_FIELDS)
    .single();
  if (error) throw error;
  return data as RouteRow;
}

/**
 * Build a Postgres `or` clause for searching across title, description and
 * report. Used by both list functions for consistency.
 *
 * Note: PostgREST splits `or(...)` on commas, so any literal comma in `q`
 * would corrupt the filter. We strip them; substrings still match because
 * each term is wrapped in `%`.
 */
function buildSearchOr(q: string): string {
  const safe = q.trim().replace(/,/g, " ").replace(/\*/g, "");
  if (!safe) return "";
  // ilike is case-insensitive; `%X%` matches anywhere in the field.
  const pattern = `%${safe}%`;
  return `title.ilike.${pattern},description.ilike.${pattern},report.ilike.${pattern}`;
}

export interface ListMyOpts {
  query?: string;
  favoritesOnly?: boolean;
  doneStatus?: "any" | "open" | "done";
  bestMonth?: number | null;
  difficulty?: string;
  tags?: string[];
}

export async function listMyRoutes(
  opts: ListMyOpts | string = {},
): Promise<RouteRow[]> {
  // Backwards-compat: a bare string is treated as the query.
  const o: ListMyOpts = typeof opts === "string" ? { query: opts } : opts;

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let q = supabase
    .from("routes")
    .select(ROUTE_FIELDS)
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (o.favoritesOnly) q = q.eq("is_favorite", true);
  if (o.doneStatus === "open") q = q.is("done_at", null);
  if (o.doneStatus === "done") q = q.not("done_at", "is", null);
  if (o.bestMonth != null) q = q.contains("best_months", [o.bestMonth]);
  if (o.difficulty?.trim()) q = q.ilike("difficulty", `%${o.difficulty.trim()}%`);
  if (o.tags && o.tags.length > 0) q = q.overlaps("tags", normalizeTags(o.tags));

  const orClause = buildSearchOr(o.query ?? "");
  if (orClause) q = q.or(orClause);

  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RouteRow[];
}

/**
 * List public routes from anyone. RLS enforces that only `visibility=public`
 * rows are returned to non-owners.
 *
 * `scope` controls inclusion of the current user's own non-public routes:
 *   - "public_only" (default) — strictly public routes
 *   - "mine_only"             — only my own routes (any visibility)
 */
export async function listPublicRoutes(
  query?: string,
  scope: "public_only" | "mine_only" = "public_only",
  filters: Pick<ListMyOpts, "bestMonth" | "difficulty" | "tags"> = {},
): Promise<RouteRow[]> {
  const supabase = createClient();

  let q = supabase
    .from("routes")
    .select(ROUTE_FIELDS)
    .order("created_at", { ascending: false });

  if (scope === "mine_only") {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];
    q = q.eq("owner_id", user.id);
  } else {
    q = q.eq("visibility", "public");
  }

  const orClause = buildSearchOr(query ?? "");
  if (orClause) q = q.or(orClause);
  if (filters.bestMonth != null) q = q.contains("best_months", [filters.bestMonth]);
  if (filters.difficulty?.trim()) q = q.ilike("difficulty", `%${filters.difficulty.trim()}%`);
  if (filters.tags && filters.tags.length > 0) q = q.overlaps("tags", normalizeTags(filters.tags));

  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as RouteRow[];
}

export async function getRoute(id: string): Promise<RouteRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("routes")
    .select(ROUTE_FIELDS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as RouteRow | null;
}

export async function updateRoute(
  id: string,
  patch: Partial<
    Pick<
      RouteRow,
      | "title"
      | "description"
      | "report"
      | "visibility"
      | "best_months"
      | "difficulty"
      | "tags"
      | "hiked_on"
      | "is_favorite"
      | "done_at"
    >
  >,
): Promise<RouteRow> {
  const supabase = createClient();
  const normalizedPatch = { ...patch };
  if ("best_months" in normalizedPatch) {
    normalizedPatch.best_months = normalizeMonths(normalizedPatch.best_months);
  }
  if ("tags" in normalizedPatch) {
    normalizedPatch.tags = normalizeTags(normalizedPatch.tags);
  }
  const { data, error } = await supabase
    .from("routes")
    .update(normalizedPatch)
    .eq("id", id)
    .select(ROUTE_FIELDS)
    .single();
  if (error) throw error;
  return data as RouteRow;
}

/** Toggle favorite flag, returning the updated row. */
export async function toggleFavorite(row: RouteRow): Promise<RouteRow> {
  return updateRoute(row.id, { is_favorite: !row.is_favorite });
}

/**
 * Mark a route as done. Pass a Date for explicit hike date, or undefined
 * to use "now" as a stand-in. Pass null to unmark.
 */
export async function setDone(
  id: string,
  doneAt: Date | null,
): Promise<RouteRow> {
  return updateRoute(id, { done_at: doneAt ? doneAt.toISOString() : null });
}

export async function deleteRoute(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("routes").delete().eq("id", id);
  if (error) throw error;
}

/* ---------- helpers to convert RouteRow back into a ParsedRoute-ish shape for the map ---------- */

export interface RouteForMap {
  bbox: [number, number, number, number] | null;
  trackPoints: { lat: number; lon: number; ele: number | null }[];
  waypoints: {
    lat: number;
    lon: number;
    ele: number | null;
    name: string;
    metersIntoTour: number | null;
    isControlPoint: boolean;
  }[];
}

export function routeRowToMap(row: RouteRow): RouteForMap {
  const bbox: [number, number, number, number] | null =
    row.bbox_min_lon != null && row.bbox_min_lat != null && row.bbox_max_lon != null && row.bbox_max_lat != null
      ? [row.bbox_min_lon, row.bbox_min_lat, row.bbox_max_lon, row.bbox_max_lat]
      : null;

  const fc = (row.geojson as
    | { features?: { properties?: { kind?: string; name?: string; metersIntoTour?: number | null; ele?: number | null; isControlPoint?: boolean }; geometry: { type: string; coordinates: number[] | number[][] } }[] }
    | null) ?? null;

  const trackPoints: RouteForMap["trackPoints"] = [];
  const waypoints: RouteForMap["waypoints"] = [];

  if (fc?.features) {
    for (const f of fc.features) {
      if (f.geometry.type === "LineString") {
        const coords = f.geometry.coordinates as number[][];
        for (const c of coords) {
          trackPoints.push({ lon: c[0], lat: c[1], ele: c[2] ?? null });
        }
      } else if (f.geometry.type === "Point") {
        const c = f.geometry.coordinates as number[];
        waypoints.push({
          lon: c[0],
          lat: c[1],
          ele: f.properties?.ele ?? null,
          name: f.properties?.name ?? "",
          metersIntoTour: f.properties?.metersIntoTour ?? null,
          isControlPoint: f.properties?.isControlPoint ?? false,
        });
      }
    }
  }

  return { bbox, trackPoints, waypoints };
}
