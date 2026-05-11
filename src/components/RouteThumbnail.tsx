/**
 * Tiny SVG preview of a route track. Renders the LineString from a stored
 * GeoJSON FeatureCollection (the shape produced by lib/routes.ts).
 *
 * Decimates long tracks to ~80 sampled points so thumbnails stay light
 * even with thousand-point GPX exports.
 */

interface GeoJsonFeature {
  geometry: { type: string; coordinates: number[] | number[][] | number[][][] };
}

interface Props {
  geojson: unknown;
  width?: number;
  height?: number;
  className?: string;
}

export default function RouteThumbnail({
  geojson,
  width = 96,
  height = 64,
  className = "",
}: Props) {
  const path = buildPath(geojson, width, height);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`rounded bg-terrain-50 ${className}`}
      aria-hidden="true"
    >
      {path ? (
        <path
          d={path}
          fill="none"
          stroke="#dc2626"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
      ) : (
        <text x={width / 2} y={height / 2 + 4} textAnchor="middle" fontSize={10} fill="#9ca3af">
          ?
        </text>
      )}
    </svg>
  );
}

function buildPath(geojson: unknown, w: number, h: number): string | null {
  const fc = geojson as { features?: GeoJsonFeature[] } | null;
  const line = fc?.features?.find((f) => f.geometry.type === "LineString");
  if (!line) return null;

  const coords = line.geometry.coordinates as number[][];
  if (!coords || coords.length < 2) return null;

  // Decimate for thumbnails — 80 points is plenty of detail at this size.
  const target = 80;
  const step = Math.max(1, Math.floor(coords.length / target));
  const sampled: number[][] = [];
  for (let i = 0; i < coords.length; i += step) sampled.push(coords[i]);
  // Always keep the endpoint so the line ends at "Ziel".
  if (sampled[sampled.length - 1] !== coords[coords.length - 1]) {
    sampled.push(coords[coords.length - 1]);
  }

  // Local bbox of the sampled set.
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lon, lat] of sampled) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  // Equirectangular projection corrected by cos(latitude) so EW/NS scales
  // are visually proportional in Switzerland.
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180) || 1;

  const projected = sampled.map(([lon, lat]) => [
    (lon - minLon) * cosLat,
    maxLat - lat, // SVG y grows downward
  ]);

  let projW = 0, projH = 0;
  for (const [x, y] of projected) {
    if (x > projW) projW = x;
    if (y > projH) projH = y;
  }
  // Degenerate routes (all points coincident) — avoid division by zero.
  if (projW === 0 && projH === 0) return null;
  if (projW === 0) projW = 1;
  if (projH === 0) projH = 1;

  const padding = 4;
  const scale = Math.min((w - padding * 2) / projW, (h - padding * 2) / projH);
  const offsetX = (w - projW * scale) / 2;
  const offsetY = (h - projH * scale) / 2;

  return projected
    .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${(x * scale + offsetX).toFixed(2)} ${(y * scale + offsetY).toFixed(2)}`)
    .join(" ");
}
