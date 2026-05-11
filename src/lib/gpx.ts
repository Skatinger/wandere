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
  if (metadata) {
    const ext = metadata.getElementsByTagName("extensions")[0];
    if (ext) {
      const tt = swisstopoEl(ext, "tour_type");
      tourType = tt ? text(tt) : null;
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
