/**
 * GPX parser for Swisstopo App exports.
 *
 * The Swisstopo Android app exports GPX 1.1 with a `swisstopo:` extension
 * namespace that carries pre-computed tour statistics. We rely on those
 * instead of recomputing distance/elevation from the track points, because
 * Swisstopo's values are what the user sees in the app.
 *
 * The format we parse looks like:
 *
 *   <gpx>
 *     <metadata>
 *       <name>Tour title</name>
 *       <desc>Optional description</desc>
 *       <time>2025-08-23T20:45:09+02:00</time>
 *       <extensions><swisstopo:tour_type>0</swisstopo:tour_type></extensions>
 *     </metadata>
 *     <wpt lat=".." lon="..">
 *       <ele>1490.7</ele>
 *       <name>Wegpunkt</name>
 *       <extensions>
 *         <swisstopo:waypoint_meters_into_tour>0</...>
 *         <swisstopo:waypoint_is_controlpoint>1</...>
 *         <swisstopo:waypoint_stage_before
 *            distance="..." duration="..." ascent="..." descent="..." />
 *       </extensions>
 *     </wpt>
 *     ... more wpt ...
 *     <trk>
 *       <name>Swisstopo Route</name>
 *       <trkseg>
 *         <trkpt lat=".." lon=".."><ele>..</ele>...</trkpt>
 *         ...
 *       </trkseg>
 *     </trk>
 *   </gpx>
 */

const SWISSTOPO_NS = "https://prod-static.swisstopo-app.ch/xmlschemas/SwisstopoExtensions";

export interface RouteStats {
  /** Total distance in meters. */
  distanceM: number;
  /** Total moving duration in seconds (Swisstopo's estimate for planned routes). */
  durationS: number;
  /** Total ascent in meters. */
  ascentM: number;
  /** Total descent in meters. */
  descentM: number;
}

export interface Waypoint {
  lat: number;
  lon: number;
  /** Elevation in meters, if present. */
  ele: number | null;
  /** Display name; may be empty string for unnamed waypoints. */
  name: string;
  /** Distance from start of tour in meters, if present. */
  metersIntoTour: number | null;
  /** Whether this waypoint is a user-placed control point. */
  isControlPoint: boolean;
}

export interface TrackPoint {
  lat: number;
  lon: number;
  ele: number | null;
}

export interface ParsedRoute {
  /** Tour title from <metadata><name>. */
  title: string;
  /** Optional free-text description from <metadata><desc>. */
  description: string;
  /** ISO timestamp of when the tour was created in the Swisstopo app. */
  createdAt: string | null;
  /** Raw swisstopo:tour_type value (0 = hiking, others not yet mapped). */
  tourType: string | null;
  /** Recommended months (1-12), parsed from metadata/extension hints when available. */
  bestSeasonMonths: number[];
  /** Difficulty label (e.g. T2, easy, medium), parsed from metadata/extension hints. */
  difficulty: string | null;
  /** Route tags/keywords parsed from metadata and extensions. */
  tags: string[];
  waypoints: Waypoint[];
  trackPoints: TrackPoint[];
  /** Aggregated stats from swisstopo:waypoint_stage_before extensions. */
  stats: RouteStats;
  /** Bounding box [minLon, minLat, maxLon, maxLat] over track + waypoints. */
  bbox: [number, number, number, number] | null;
}

/* ---------- Helpers ---------------------------------------------------- */

function getDOMParser(): typeof DOMParser {
  if (typeof DOMParser !== "undefined") return DOMParser;
  throw new Error(
    "DOMParser is not available. In Node, inject one via parseGpxDocument(doc).",
  );
}

function text(el: Element | null | undefined): string {
  return el?.textContent?.trim() ?? "";
}

function num(s: string | null | undefined): number | null {
  if (s === null || s === undefined || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** getElementsByTagNameNS works in browser DOMParser AND @xmldom/xmldom. */
function swisstopoEl(parent: Element, localName: string): Element | null {
  const list = parent.getElementsByTagNameNS(SWISSTOPO_NS, localName);
  return list.length > 0 ? list[0] : null;
}

function swisstopoEls(parent: Element, localName: string): Element[] {
  const list = parent.getElementsByTagNameNS(SWISSTOPO_NS, localName);
  return Array.from(list as ArrayLike<Element>);
}

function parseTagList(raw: string): string[] {
  if (!raw.trim()) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(/[;,|]/g)) {
    const t = part.trim().replace(/\s+/g, " ");
    if (!t) continue;
    const key = t.toLocaleLowerCase("de-CH");
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(t);
  }
  return tags;
}

function parseMonths(raw: string): number[] {
  if (!raw.trim()) return [];
  const text = raw
    .toLocaleLowerCase("de-CH")
    .replace(/\./g, "")
    .replace(/\bto\b/g, "-")
    .replace(/\bbis\b/g, "-")
    .replace(/\s+/g, " ");
  const monthMap: Record<string, number> = {
    jan: 1,
    january: 1,
    januar: 1,
    feb: 2,
    february: 2,
    februar: 2,
    mar: 3,
    march: 3,
    maerz: 3,
    märz: 3,
    apr: 4,
    april: 4,
    may: 5,
    mai: 5,
    jun: 6,
    june: 6,
    juni: 6,
    jul: 7,
    july: 7,
    juli: 7,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    oct: 10,
    okt: 10,
    october: 10,
    oktober: 10,
    nov: 11,
    november: 11,
    dec: 12,
    dez: 12,
    december: 12,
    dezember: 12,
  };

  const months = new Set<number>();
  for (const token of text.split(/[^a-z0-9äöüß-]+/g)) {
    if (!token) continue;
    if (monthMap[token] != null) {
      months.add(monthMap[token]);
      continue;
    }
    const rangeMatch = token.match(/^(\d{1,2})-(\d{1,2})$/);
    if (rangeMatch) {
      const from = Number(rangeMatch[1]);
      const to = Number(rangeMatch[2]);
      if (from >= 1 && from <= 12 && to >= 1 && to <= 12) {
        if (from <= to) {
          for (let m = from; m <= to; m++) months.add(m);
        } else {
          for (let m = from; m <= 12; m++) months.add(m);
          for (let m = 1; m <= to; m++) months.add(m);
        }
      }
      continue;
    }
    const n = Number(token);
    if (Number.isInteger(n) && n >= 1 && n <= 12) months.add(n);
  }
  return Array.from(months).sort((a, b) => a - b);
}

/* ---------- Parser ----------------------------------------------------- */

/** Parse a GPX XML string into a ParsedRoute. Browser-only convenience. */
export function parseGpx(xmlString: string): ParsedRoute {
  const Parser = getDOMParser();
  const doc = new Parser().parseFromString(xmlString, "application/xml");
  return parseGpxDocument(doc);
}

/** Parse a pre-parsed XML document. Use this when injecting a DOMParser in Node. */
export function parseGpxDocument(doc: XMLDocument | Document): ParsedRoute {
  const root = doc.documentElement;
  if (!root || root.localName !== "gpx") {
    throw new Error(`Expected <gpx> root, got <${root?.localName ?? "?"}>`);
  }

  // Metadata
  const metadata = root.getElementsByTagName("metadata")[0] ?? null;
  const title = metadata
    ? text(metadata.getElementsByTagName("name")[0])
    : "";
  const description = metadata
    ? text(metadata.getElementsByTagName("desc")[0])
    : "";
  const createdAt = metadata
    ? text(metadata.getElementsByTagName("time")[0]) || null
    : null;

  let tourType: string | null = null;
  let bestSeasonMonths: number[] = [];
  let difficulty: string | null = null;
  const tags = new Set<string>();
  if (metadata) {
    const ext = metadata.getElementsByTagName("extensions")[0];
    if (ext) {
      const tt = swisstopoEl(ext, "tour_type");
      tourType = tt ? text(tt) : null;

      // Support both namespaced swisstopo fields and generic extension names.
      const extensionEls = Array.from(ext.getElementsByTagName("*") as ArrayLike<Element>);
      for (const el of extensionEls) {
        const local = (el.localName || el.tagName || "").toLocaleLowerCase("de-CH");
        const value = text(el);
        if (!value) continue;

        if (
          [
            "difficulty",
            "tour_difficulty",
            "schwierigkeit",
            "level",
          ].includes(local) &&
          !difficulty
        ) {
          difficulty = value;
        }

        if (
          [
            "season",
            "best_season",
            "bestseason",
            "recommended_months",
            "months",
            "tour_months",
          ].includes(local)
        ) {
          bestSeasonMonths = parseMonths(value);
        }

        if (["tags", "tag", "keywords", "tour_tags"].includes(local)) {
          for (const tag of parseTagList(value)) tags.add(tag);
        }
      }
    }
    for (const tag of parseTagList(text(metadata.getElementsByTagName("keywords")[0]))) {
      tags.add(tag);
    }
  }

  // Waypoints
  const waypoints: Waypoint[] = [];
  const stats: RouteStats = { distanceM: 0, durationS: 0, ascentM: 0, descentM: 0 };

  const wpts = Array.from(root.getElementsByTagName("wpt") as ArrayLike<Element>);
  for (const wpt of wpts) {
    const lat = Number(wpt.getAttribute("lat"));
    const lon = Number(wpt.getAttribute("lon"));
    const ele = num(text(wpt.getElementsByTagName("ele")[0]));
    const name = text(wpt.getElementsByTagName("name")[0]);

    let metersIntoTour: number | null = null;
    let isControlPoint = false;

    const ext = wpt.getElementsByTagName("extensions")[0];
    if (ext) {
      metersIntoTour = num(text(swisstopoEl(ext, "waypoint_meters_into_tour")));
      const cp = swisstopoEl(ext, "waypoint_is_controlpoint");
      isControlPoint = cp ? text(cp) === "1" : false;

      // Stages: each `stage_before` element accumulates total tour stats.
      // For simple routes only the last waypoint carries one (= totals).
      // For multi-stop routes, summing yields the totals.
      for (const stage of swisstopoEls(ext, "waypoint_stage_before")) {
        stats.distanceM += Number(stage.getAttribute("distance") ?? 0);
        stats.durationS += Number(stage.getAttribute("duration") ?? 0);
        stats.ascentM += Number(stage.getAttribute("ascent") ?? 0);
        stats.descentM += Number(stage.getAttribute("descent") ?? 0);
      }
    }

    waypoints.push({ lat, lon, ele, name, metersIntoTour, isControlPoint });
  }

  // Track points (we flatten all <trkseg> from all <trk> for simplicity)
  const trackPoints: TrackPoint[] = [];
  const trkpts = Array.from(root.getElementsByTagName("trkpt") as ArrayLike<Element>);
  for (const tp of trkpts) {
    trackPoints.push({
      lat: Number(tp.getAttribute("lat")),
      lon: Number(tp.getAttribute("lon")),
      ele: num(text(tp.getElementsByTagName("ele")[0])),
    });
  }

  // BBox over all known coordinates (track + waypoints)
  const allCoords = [...trackPoints, ...waypoints];
  let bbox: [number, number, number, number] | null = null;
  if (allCoords.length > 0) {
    let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
    for (const p of allCoords) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    bbox = [minLon, minLat, maxLon, maxLat];
  }

  return {
    title,
    description,
    createdAt,
    tourType,
    bestSeasonMonths,
    difficulty,
    tags: Array.from(tags),
    waypoints,
    trackPoints,
    stats,
    bbox,
  };
}

/* ---------- Convenience formatters used by the UI ----------------------- */

/** "8.6 km" or "823 m" */
export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

/** "3h 1min" / "45 min" */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds / 60); // minutes
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h}h ${m}min`;
}

/** "667 m ↑" formatting helper. */
export function formatElevation(meters: number): string {
  return `${Math.round(meters)} m`;
}
