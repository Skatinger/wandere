"use client";

import Link from "next/link";
import { formatDistance, formatDuration, formatElevation } from "@/lib/gpx";
import type { RouteRow } from "@/lib/supabase/types";
import RouteThumbnail from "./RouteThumbnail";

/** Shared list-row used by /, /explore, and (later) friend-shared lists. */
export default function RouteListItem({ route }: { route: RouteRow }) {
  return (
    <li className="rounded-md border border-gray-200 bg-white shadow-sm hover:border-terrain-500">
      <Link href={`/routes/${route.id}`} className="flex gap-3 p-3">
        <RouteThumbnail geojson={route.geojson} className="shrink-0 self-center" />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-1.5 truncate text-base font-semibold text-terrain-900">
            {route.is_favorite && (
              <span className="text-amber-500" aria-label="Favorit" title="Favorit">
                ★
              </span>
            )}
            {route.done_at && (
              <span
                className="text-terrain-700"
                aria-label="Erledigt"
                title={`Erledigt am ${new Date(route.done_at).toLocaleDateString("de-CH")}`}
              >
                ✓
              </span>
            )}
            <span className="truncate">{route.title}</span>
          </h2>
          {route.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-gray-600">
              {route.description}
            </p>
          )}
          <p className="mt-0.5 text-xs text-gray-500">
            {new Date(route.created_at).toLocaleDateString("de-CH")}
            {" · "}
            <VisibilityBadge visibility={route.visibility} />
          </p>
        </div>
        <div className="shrink-0 self-center text-right text-xs text-gray-700">
          {route.distance_m != null && <div>{formatDistance(route.distance_m)}</div>}
          {route.duration_s != null && <div>{formatDuration(route.duration_s)}</div>}
          {route.ascent_m != null && <div>↑ {formatElevation(route.ascent_m)}</div>}
        </div>
      </Link>
    </li>
  );
}

function VisibilityBadge({ visibility }: { visibility: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    private: { label: "privat", cls: "text-gray-500" },
    unlisted: { label: "unlisted", cls: "text-amber-700" },
    public: { label: "öffentlich", cls: "text-terrain-700" },
  };
  const v = map[visibility] || map.private;
  return <span className={v.cls}>{v.label}</span>;
}
