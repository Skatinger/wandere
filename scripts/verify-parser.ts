/**
 * Quick CLI verification: parse a GPX file with the same logic the UI uses
 * and dump the extracted stats. Useful for confirming Swisstopo's exports
 * still match our assumptions when the app updates.
 *
 * Usage: npx tsx scripts/verify-parser.ts path/to/route.gpx
 *
 * Requires @xmldom/xmldom to be installed (it's not a runtime dep — install
 * on demand: npm install --no-save @xmldom/xmldom).
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseGpxDocument, formatDistance, formatDuration } from "../src/lib/gpx";

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npx tsx scripts/verify-parser.ts <file.gpx>");
    process.exit(1);
  }

  // Lazy-load xmldom so the dep is optional for the main app.
  let XmldomDOMParser: typeof DOMParser;
  try {
    const mod = await import("@xmldom/xmldom");
    XmldomDOMParser = mod.DOMParser as unknown as typeof DOMParser;
  } catch {
    console.error("Install @xmldom/xmldom first: npm install --no-save @xmldom/xmldom");
    process.exit(1);
  }

  const xml = readFileSync(resolve(file), "utf8");
  const doc = new XmldomDOMParser().parseFromString(xml, "application/xml") as unknown as Document;
  const route = parseGpxDocument(doc);

  console.log("Title:        ", route.title);
  console.log("Description:  ", route.description || "(empty)");
  console.log("Created:      ", route.createdAt);
  console.log("Tour type:    ", route.tourType);
  console.log("Difficulty:   ", route.difficulty ?? "(none)");
  console.log(
    "Best months:  ",
    route.bestSeasonMonths.length ? route.bestSeasonMonths.join(", ") : "(none)",
  );
  console.log("Tags:         ", route.tags.length ? route.tags.join(", ") : "(none)");
  console.log("Distance:     ", formatDistance(route.stats.distanceM), `(${route.stats.distanceM.toFixed(2)} m)`);
  console.log("Duration:     ", formatDuration(route.stats.durationS), `(${route.stats.durationS.toFixed(0)} s)`);
  console.log("Ascent:       ", `${route.stats.ascentM.toFixed(1)} m`);
  console.log("Descent:      ", `${route.stats.descentM.toFixed(1)} m`);
  console.log("Waypoints:    ", route.waypoints.length);
  for (const [i, w] of route.waypoints.entries()) {
    console.log(`  ${i + 1}. ${w.name || "(unnamed)"} @ ${w.lat.toFixed(5)},${w.lon.toFixed(5)} ele=${w.ele}m mit=${w.metersIntoTour}`);
  }
  console.log("Track points: ", route.trackPoints.length);
  console.log("BBox:         ", route.bbox);
}

main();
