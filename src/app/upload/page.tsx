"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import GpxUpload from "@/components/GpxUpload";
import { saveRoute } from "@/lib/routes";
import {
  formatDistance,
  formatDuration,
  formatElevation,
  parseGpx,
  type ParsedRoute,
} from "@/lib/gpx";

const RouteMap = dynamic(() => import("@/components/RouteMap"), { ssr: false });

interface Pending {
  parsed: ParsedRoute;
  filename: string;
  rawXml: string;
}

export default function UploadPage() {
  return (
    <Suspense fallback={<main className="p-4 text-sm text-gray-500">Lade…</main>}>
      <UploadPageInner />
    </Suspense>
  );
}

function UploadPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const shareStatus = searchParams.get("share");
    if (shareStatus !== "ok") {
      if (shareStatus === "missing-file") {
        setError("Keine GPX-Datei aus Teilen empfangen.");
      } else if (shareStatus === "failed") {
        setError("Geteilte Datei konnte nicht importiert werden.");
      }
      return;
    }

    let cancelled = false;
    const loadSharedRoute = async () => {
      try {
        const cache = await caches.open("wandere-share-target-v1");
        const response = await cache.match("/__shared_gpx__");
        if (!response) {
          if (!cancelled) setError("Geteilte GPX-Datei nicht gefunden.");
          return;
        }

        await cache.delete("/__shared_gpx__");
        const rawXml = await response.text();
        const filename = response.headers.get("X-Shared-Filename") || "shared.gpx";
        const parsed = parseGpx(rawXml);
        if (!cancelled) setPending({ parsed, filename, rawXml });

        const params = new URLSearchParams(searchParams.toString());
        params.delete("share");
        const nextQuery = params.toString();
        router.replace(nextQuery ? `/upload?${nextQuery}` : "/upload");
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Geteilte GPX konnte nicht gelesen werden.");
        }
      }
    };

    void loadSharedRoute();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  const handleSave = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const row = await saveRoute({
        parsed: pending.parsed,
        filename: pending.filename,
        rawXml: pending.rawXml,
      });
      router.push(`/routes/${row.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <main className="grid h-[calc(100vh-3rem)] grid-cols-1 lg:grid-cols-[360px_1fr]">
      <aside className="flex flex-col gap-4 overflow-y-auto border-b border-gray-200 bg-terrain-50 p-4 lg:border-b-0 lg:border-r">
        <header>
          <h1 className="text-xl font-semibold text-terrain-900">GPX hochladen</h1>
          <p className="text-xs text-gray-600">
            Aus der Swisstopo-App: Route → Teilen → Wandere oder als GPX speichern.
          </p>
        </header>

        <GpxUpload
          onParsed={(parsed, filename, rawXml) =>
            setPending({ parsed, filename, rawXml })
          }
        />

        {pending && (
          <div className="space-y-4">
            <section>
              <h2 className="text-lg font-semibold text-terrain-900">
                {pending.parsed.title || pending.filename}
              </h2>
              {pending.parsed.description && (
                <p className="mt-1 text-sm text-gray-700">
                  {pending.parsed.description}
                </p>
              )}
            </section>

            <section className="grid grid-cols-2 gap-2 rounded-lg bg-white p-3 text-sm shadow-sm">
              <Stat label="Distanz" value={formatDistance(pending.parsed.stats.distanceM)} />
              <Stat label="Dauer" value={formatDuration(pending.parsed.stats.durationS)} />
              <Stat label="Aufstieg" value={`↑ ${formatElevation(pending.parsed.stats.ascentM)}`} />
              <Stat label="Abstieg" value={`↓ ${formatElevation(pending.parsed.stats.descentM)}`} />
            </section>

            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              onClick={handleSave}
              disabled={busy}
              className="w-full rounded-md bg-terrain-700 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-terrain-900 disabled:opacity-60"
            >
              {busy ? "Speichern…" : "Route speichern"}
            </button>
            <p className="text-xs text-gray-500">
              Wird privat gespeichert. Sichtbarkeit kannst du danach ändern.
            </p>
          </div>
        )}
      </aside>

      <div className="relative h-[60vh] lg:h-full">
        <RouteMap route={pending?.parsed ?? null} />
        {!pending && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="rounded-md bg-white/90 px-4 py-2 text-sm text-gray-600 shadow">
              GPX hochladen, um eine Route zu sehen.
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-base font-semibold text-terrain-900">{value}</div>
    </div>
  );
}
