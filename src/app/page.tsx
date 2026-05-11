"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listMyRoutes } from "@/lib/routes";
import type { RouteRow } from "@/lib/supabase/types";
import RouteListItem from "@/components/RouteListItem";

type DoneStatus = "any" | "open" | "done";

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [doneStatus, setDoneStatus] = useState<DoneStatus>("any");
  const [bestMonth, setBestMonth] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState("");
  const [tagsText, setTagsText] = useState("");

  const [routes, setRoutes] = useState<RouteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setError(null);
    listMyRoutes({
      query: debouncedQuery,
      favoritesOnly,
      doneStatus,
      bestMonth,
      difficulty,
      tags: parseTags(tagsText),
    })
      .then(setRoutes)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [debouncedQuery, favoritesOnly, doneStatus, bestMonth, difficulty, tagsText]);

  const filtersActive =
    debouncedQuery.length > 0 ||
    favoritesOnly ||
    doneStatus !== "any" ||
    bestMonth != null ||
    difficulty.trim().length > 0 ||
    parseTags(tagsText).length > 0;

  return (
    <main className="mx-auto max-w-4xl p-4">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-terrain-900">Meine Routen</h1>
          <p className="text-xs text-gray-600">
            Deine gespeicherten Touren. Privat per Default.
          </p>
        </div>
        <Link
          href="/upload"
          className="rounded-md bg-terrain-700 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-terrain-900"
        >
          + GPX hochladen
        </Link>
      </header>

      <div className="mb-3 space-y-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suchen in Titel, Beschreibung, Tourenbericht…"
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-terrain-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            onClick={() => setFavoritesOnly((v) => !v)}
            className={[
              "rounded-md border px-3 py-1 transition-colors",
              favoritesOnly
                ? "border-amber-500 bg-amber-50 text-amber-800"
                : "border-gray-300 bg-white text-gray-600 hover:border-terrain-500",
            ].join(" ")}
          >
            ★ Nur Favoriten
          </button>
          <div className="inline-flex rounded-md border border-gray-300 bg-white p-0.5">
            {(["any", "open", "done"] as DoneStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => setDoneStatus(s)}
                className={[
                  "rounded px-3 py-1 transition-colors",
                  doneStatus === s
                    ? "bg-terrain-700 text-white"
                    : "text-gray-600 hover:text-terrain-700",
                ].join(" ")}
              >
                {s === "any" ? "Alle" : s === "open" ? "Offen" : "Erledigt"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
          <label className="text-gray-600">
            Bester Monat
            <select
              value={bestMonth ?? ""}
              onChange={(e) => setBestMonth(e.target.value ? Number(e.target.value) : null)}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
            >
              <option value="">Alle Monate</option>
              {MONTH_LABELS.map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-gray-600">
            Schwierigkeit
            <input
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              placeholder="z. B. T3, mittel…"
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-gray-600">
            Tags
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="panorama, grat…"
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {routes === null && !error && (
        <p className="text-sm text-gray-500">Lade…</p>
      )}

      {routes && routes.length === 0 && (
        <div className="rounded-md border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-sm text-gray-700">
            {filtersActive
              ? "Keine Routen mit diesen Filtern."
              : "Noch keine Routen."}
          </p>
          {!filtersActive && (
            <Link
              href="/upload"
              className="mt-3 inline-block rounded-md bg-terrain-700 px-3 py-2 text-sm font-medium text-white"
            >
              Erste GPX hochladen
            </Link>
          )}
        </div>
      )}

      {routes && routes.length > 0 && (
        <ul className="space-y-2">
          {routes.map((r) => (
            <RouteListItem key={r.id} route={r} />
          ))}
        </ul>
      )}
    </main>
  );
}

const MONTH_LABELS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of raw.split(/[;,|]/g)) {
    const t = p.trim().replace(/\s+/g, " ");
    if (!t) continue;
    const k = t.toLocaleLowerCase("de-CH");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}
