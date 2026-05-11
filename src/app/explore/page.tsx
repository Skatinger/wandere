"use client";

import { useEffect, useState } from "react";
import { listPublicRoutes } from "@/lib/routes";
import type { RouteRow } from "@/lib/supabase/types";
import RouteListItem from "@/components/RouteListItem";

type Scope = "public_only" | "mine_only";

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [scope, setScope] = useState<Scope>("public_only");
  const [routes, setRoutes] = useState<RouteRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setError(null);
    listPublicRoutes(debouncedQuery, scope)
      .then(setRoutes)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [debouncedQuery, scope]);

  return (
    <main className="mx-auto max-w-4xl p-4">
      <header className="mb-4">
        <h1 className="text-2xl font-semibold text-terrain-900">Entdecken</h1>
        <p className="text-xs text-gray-600">
          {scope === "public_only"
            ? "Öffentliche Routen aller Wandere-Nutzer:innen."
            : "Alle deine Routen — auch private."}
        </p>
      </header>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suchen in Titel, Beschreibung, Tourenbericht…"
          className="flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-terrain-500 focus:outline-none"
        />
        <div className="inline-flex shrink-0 rounded-md border border-gray-300 bg-white p-0.5 text-xs">
          <ScopeButton
            active={scope === "public_only"}
            onClick={() => setScope("public_only")}
          >
            Alle öffentlichen
          </ScopeButton>
          <ScopeButton
            active={scope === "mine_only"}
            onClick={() => setScope("mine_only")}
          >
            Nur eigene
          </ScopeButton>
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
        <div className="rounded-md border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          {debouncedQuery
            ? `Keine Routen für „${debouncedQuery}".`
            : scope === "public_only"
              ? "Noch keine öffentlichen Routen."
              : "Noch keine eigenen Routen."}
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

function ScopeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "rounded px-3 py-1 transition-colors whitespace-nowrap",
        active
          ? "bg-terrain-700 text-white"
          : "text-gray-600 hover:text-terrain-700",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
