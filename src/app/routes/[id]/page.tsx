"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  deleteRoute,
  getRoute,
  routeRowToMap,
  setDone,
  toggleFavorite,
  updateRoute,
} from "@/lib/routes";
import { formatDistance, formatDuration, formatElevation } from "@/lib/gpx";
import type { RouteRow, Visibility } from "@/lib/supabase/types";

const RouteMap = dynamic(() => import("@/components/RouteMap"), { ssr: false });

export default function RouteDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [row, setRow] = useState<RouteRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingField, setSavingField] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [swisstopoQrDataUrl, setSwisstopoQrDataUrl] = useState("");

  // Local editable mirrors so we don't hammer the DB on every keystroke.
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [report, setReport] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [bestMonths, setBestMonths] = useState<number[]>([]);
  const [tagsText, setTagsText] = useState("");

  useEffect(() => {
    let cancelled = false;
    getRoute(id)
      .then((r) => {
        if (cancelled) return;
        if (!r) {
          setError("Route nicht gefunden oder kein Zugriff.");
        } else {
          setRow(r);
          setTitle(r.title);
          setDescription(r.description);
          setReport(r.report);
          setDifficulty(r.difficulty ?? "");
          setBestMonths((r.best_months ?? []).slice().sort((a, b) => a - b));
          setTagsText((r.tags ?? []).join(", "));
        }
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const mapRoute = useMemo(() => (row ? routeRowToMap(row) : null), [row]);
  const publicGpxUrl = useMemo(
    () => (origin ? `${origin}/api/routes/${id}/gpx` : ""),
    [origin, id],
  );
  const swisstopoUrl = useMemo(
    () =>
      publicGpxUrl
        ? `https://swisstopo.app/u/${toBase64Url(publicGpxUrl)}`
        : "",
    [publicGpxUrl],
  );
  const canShareToSwisstopo = row?.visibility === "public";

  useEffect(() => {
    let cancelled = false;
    if (!swisstopoUrl || !canShareToSwisstopo) {
      setSwisstopoQrDataUrl("");
      return;
    }

    import("qrcode")
      .then(({ toDataURL }) =>
        toDataURL(swisstopoUrl, {
          width: 192,
          margin: 1,
          errorCorrectionLevel: "M",
        }),
      )
      .then((dataUrl) => {
        if (!cancelled) setSwisstopoQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSwisstopoQrDataUrl("");
      });

    return () => {
      cancelled = true;
    };
  }, [swisstopoUrl, canShareToSwisstopo]);

  const persist = async (
    field: "title" | "description" | "report" | "difficulty",
    value: string,
  ) => {
    if (!row || row[field] === value) return;
    setSavingField(field);
    try {
      const updated = await updateRoute(row.id, { [field]: value });
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const persistMonths = async (months: number[]) => {
    if (!row) return;
    const normalized = months.slice().sort((a, b) => a - b);
    const current = (row.best_months ?? []).slice().sort((a, b) => a - b);
    if (normalized.length === current.length && normalized.every((m, i) => m === current[i])) {
      return;
    }
    setSavingField("best_months");
    try {
      const updated = await updateRoute(row.id, { best_months: normalized });
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const persistTags = async (raw: string) => {
    if (!row) return;
    const next = parseTagInput(raw);
    const current = row.tags ?? [];
    if (next.length === current.length && next.every((t, i) => t === current[i])) return;
    setSavingField("tags");
    try {
      const updated = await updateRoute(row.id, { tags: next });
      setRow(updated);
      setTagsText(next.join(", "));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const setVisibility = async (v: Visibility) => {
    if (!row) return;
    setSavingField("visibility");
    try {
      const updated = await updateRoute(row.id, { visibility: v });
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const handleFavoriteToggle = async () => {
    if (!row) return;
    setSavingField("favorite");
    try {
      const updated = await toggleFavorite(row);
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const handleDoneToggle = async (checked: boolean) => {
    if (!row) return;
    setSavingField("done");
    try {
      const updated = await setDone(row.id, checked ? new Date() : null);
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const handleDoneDateChange = async (yyyymmdd: string) => {
    if (!row) return;
    // Use local noon to avoid timezone-rollback to the previous day on display.
    const d = yyyymmdd ? new Date(`${yyyymmdd}T12:00:00`) : null;
    setSavingField("done");
    try {
      const updated = await setDone(row.id, d);
      setRow(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingField(null);
    }
  };

  const handleDelete = async () => {
    if (!row) return;
    if (!confirm(`"${row.title}" wirklich löschen?`)) return;
    try {
      await deleteRoute(row.id);
      router.push("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDownloadGpx = () => {
    if (!row?.gpx_raw) return;
    const blob = new Blob([row.gpx_raw], { type: "application/gpx+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = row.source_filename || `${row.title || "route"}.gpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) return <p className="p-4 text-sm text-gray-500">Lade…</p>;
  if (error)
    return (
      <p className="m-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        {error}
      </p>
    );
  if (!row) return null;

  return (
    <main className="grid min-w-0 grid-cols-1 overflow-x-hidden lg:h-[calc(100vh-3rem)] lg:grid-cols-[400px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 border-b border-gray-200 bg-terrain-50 p-4 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <section>
          <div className="flex items-start gap-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => persist("title", title.trim())}
              className="flex-1 bg-transparent text-xl font-semibold text-terrain-900 focus:outline-none focus:ring-1 focus:ring-terrain-500 rounded"
            />
            <button
              onClick={handleFavoriteToggle}
              disabled={savingField === "favorite"}
              aria-label={row.is_favorite ? "Favorit entfernen" : "Als Favorit markieren"}
              title={row.is_favorite ? "Favorit entfernen" : "Als Favorit markieren"}
              className="shrink-0 rounded p-1 text-2xl leading-none transition-colors hover:bg-white disabled:opacity-50"
            >
              <Star filled={row.is_favorite} />
            </button>
          </div>
          <p className="text-xs text-gray-500">
            Hochgeladen: {new Date(row.created_at).toLocaleDateString("de-CH")}
            {savingField && " · gespeichert…"}
          </p>
        </section>

        <section className="grid grid-cols-2 gap-2 rounded-lg bg-white p-3 text-sm shadow-sm">
          {row.distance_m != null && (
            <Stat label="Distanz" value={formatDistance(row.distance_m)} />
          )}
          {row.duration_s != null && (
            <Stat label="Dauer" value={formatDuration(row.duration_s)} />
          )}
          {row.ascent_m != null && (
            <Stat label="Aufstieg" value={`↑ ${formatElevation(row.ascent_m)}`} />
          )}
          {row.descent_m != null && (
            <Stat label="Abstieg" value={`↓ ${formatElevation(row.descent_m)}`} />
          )}
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Beschreibung
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => persist("description", description)}
            rows={3}
            placeholder="Kurze Beschreibung der Tour…"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm focus:border-terrain-500 focus:outline-none"
          />
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Tourenbericht
          </label>
          <textarea
            value={report}
            onChange={(e) => setReport(e.target.value)}
            onBlur={() => persist("report", report)}
            rows={5}
            placeholder="Wie war’s? Wetter, Highlights, Kniffliges…"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm focus:border-terrain-500 focus:outline-none"
          />
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Schwierigkeit
          </label>
          <input
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            onBlur={() => persist("difficulty", difficulty.trim())}
            placeholder="z. B. T3, mittel, schwer…"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm focus:border-terrain-500 focus:outline-none"
            list="difficulty-suggestions"
          />
          <datalist id="difficulty-suggestions">
            <option value="leicht" />
            <option value="mittel" />
            <option value="schwer" />
            <option value="T1" />
            <option value="T2" />
            <option value="T3" />
            <option value="T4" />
          </datalist>
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Beste Monate
          </label>
          <div className="mt-1 grid grid-cols-4 gap-1 rounded-md bg-white p-2 text-xs shadow-sm sm:grid-cols-6">
            {MONTH_LABELS.map((label, idx) => {
              const month = idx + 1;
              const active = bestMonths.includes(month);
              return (
                <button
                  key={month}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? bestMonths.filter((m) => m !== month)
                      : [...bestMonths, month].sort((a, b) => a - b);
                    setBestMonths(next);
                    void persistMonths(next);
                  }}
                  className={[
                    "rounded px-2 py-1 transition-colors",
                    active
                      ? "bg-terrain-700 text-white"
                      : "border border-gray-200 text-gray-700 hover:border-terrain-500",
                  ].join(" ")}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Tags
          </label>
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            onBlur={() => void persistTags(tagsText)}
            placeholder="z. B. panorama, grat, hundefreundlich"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm focus:border-terrain-500 focus:outline-none"
          />
          <p className="mt-1 text-xs text-gray-500">Mehrere Tags mit Komma trennen.</p>
        </section>

        <section className="rounded-lg bg-white p-3 shadow-sm">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={row.done_at != null}
              onChange={(e) => handleDoneToggle(e.target.checked)}
              disabled={savingField === "done"}
              className="h-4 w-4 rounded border-gray-300 text-terrain-700 focus:ring-terrain-500"
            />
            <span className="font-medium text-terrain-900">
              {row.done_at ? "Erledigt" : "Noch nicht gemacht"}
            </span>
          </label>
          {row.done_at && (
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              <span>am</span>
              <input
                type="date"
                value={row.done_at.slice(0, 10)}
                onChange={(e) => handleDoneDateChange(e.target.value)}
                disabled={savingField === "done"}
                className="rounded border border-gray-300 px-2 py-1 text-xs focus:border-terrain-500 focus:outline-none"
              />
            </div>
          )}
        </section>

        <section>
          <label className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Sichtbarkeit
          </label>
          <div className="mt-1 inline-flex rounded-md border border-gray-300 bg-white p-0.5 text-xs">
            {(["private", "unlisted", "public"] as Visibility[]).map((v) => (
              <button
                key={v}
                onClick={() => setVisibility(v)}
                disabled={savingField === "visibility"}
                className={[
                  "rounded px-3 py-1 transition-colors",
                  row.visibility === v
                    ? "bg-terrain-700 text-white"
                    : "text-gray-600 hover:text-terrain-700",
                ].join(" ")}
              >
                {v === "private" ? "privat" : v === "unlisted" ? "unlisted" : "öffentlich"}
              </button>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <button
            onClick={handleDownloadGpx}
            className="flex-1 rounded-md border border-terrain-700 px-3 py-2 text-sm font-medium text-terrain-700 hover:bg-terrain-50"
          >
            GPX herunterladen
          </button>
          <button
            onClick={handleDelete}
            className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Löschen
          </button>
          {row.visibility === "public" ? (
            <Link
              href={`/events?routeId=${row.id}`}
              className="rounded-md bg-terrain-700 px-3 py-2 text-center text-sm font-medium text-white hover:bg-terrain-900 sm:col-span-2"
            >
              Event erstellen
            </Link>
          ) : (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:col-span-2">
              Events sind nur für öffentliche Routen möglich.
            </p>
          )}
        </section>

        <section className="rounded-lg bg-white p-3 shadow-sm">
          <h3 className="text-sm font-medium text-terrain-900">swisstopo</h3>
          {!canShareToSwisstopo ? (
            <p className="mt-1 text-xs text-gray-600">
              Für swisstopo-Links muss die Sichtbarkeit auf „öffentlich“ stehen.
            </p>
          ) : (
            <>
              <a
                href={swisstopoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block rounded-md bg-terrain-700 px-3 py-2 text-center text-sm font-medium text-white hover:bg-terrain-800 md:hidden"
              >
                in swisstopo öffnen
              </a>
              <div className="mt-2 hidden items-center gap-3 md:flex">
                {swisstopoQrDataUrl ? (
                  <img
                    src={swisstopoQrDataUrl}
                    alt="QR-Code für swisstopo"
                    className="h-24 w-24 rounded border border-gray-200"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded border border-gray-200 text-xs text-gray-500">
                    QR wird erstellt…
                  </div>
                )}
                <div className="text-xs text-gray-600">
                  QR-Code mit der swisstopo-App scannen oder{" "}
                  <a
                    href={swisstopoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-terrain-700 hover:underline"
                  >
                    Link öffnen
                  </a>
                  .
                </div>
              </div>
            </>
          )}
        </section>
      </aside>

      <div className="min-w-0 p-4 pt-0 lg:p-4">
        <div className="relative h-[48vh] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:h-full">
          <RouteMap route={mapRoute} />
        </div>
      </div>
    </main>
  );
}

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

const MONTH_LABELS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

function parseTagInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of raw.split(/[;,|]/g)) {
    const tag = p.trim().replace(/\s+/g, " ");
    if (!tag) continue;
    const k = tag.toLocaleLowerCase("de-CH");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(tag);
  }
  return out;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-base font-semibold text-terrain-900">{value}</div>
    </div>
  );
}

function Star({ filled }: { filled: boolean }) {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill={filled ? "#fbbf24" : "none"}
      stroke={filled ? "#d97706" : "#6b7280"}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  );
}
