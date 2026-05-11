"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getEventById, setEventParticipation, type EventDetail } from "@/lib/events";
import { getRoute, routeRowToMap } from "@/lib/routes";
import type { RouteRow } from "@/lib/supabase/types";

const RouteMap = dynamic(() => import("@/components/RouteMap"), { ssr: false });

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [route, setRoute] = useState<RouteRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapRoute = useMemo(() => (route ? routeRowToMap(route) : null), [route]);

  const load = async () => {
    setLoading(true);
    try {
      const e = await getEventById(id);
      if (!e) {
        setEvent(null);
        setRoute(null);
        return;
      }
      setEvent(e);
      const r = await getRoute(e.route_id);
      setRoute(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  const handleToggle = async () => {
    if (!event) return;
    setBusy(true);
    setError(null);
    try {
      await setEventParticipation(event.id, !event.is_joined);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="p-4 text-sm text-gray-500">Lade Event…</main>;
  if (error)
    return (
      <p className="m-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        {error}
      </p>
    );
  if (!event)
    return (
      <main className="p-4 text-sm text-gray-600">
        Event nicht gefunden.
      </main>
    );

  return (
    <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 p-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <h1 className="text-xl font-semibold text-terrain-900">{event.route_title}</h1>
          <p className="mt-1 text-sm text-gray-700">
            {new Date(`${event.event_date}T12:00:00`).toLocaleDateString("de-CH")}
          </p>
          {event.note && <p className="mt-2 text-sm text-gray-700">{event.note}</p>}
          <p className="mt-2 text-xs text-gray-600">
            Organisator: {event.is_organizer ? "Du" : shortUser(event.organizer_id)} ·
            Anmeldungen: {event.participant_count}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleToggle}
              disabled={busy}
              className={[
                "rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                event.is_joined
                  ? "border-red-300 text-red-700 hover:bg-red-50"
                  : "border-terrain-700 text-terrain-700 hover:bg-terrain-50",
              ].join(" ")}
            >
              {event.is_joined ? "Abmelden" : "Anmelden"}
            </button>
            <Link
              href={`/routes/${event.route_id}`}
              className="rounded-md bg-terrain-700 px-3 py-2 text-sm font-medium text-white hover:bg-terrain-900"
            >
              Route öffnen
            </Link>
            <Link
              href="/events"
              className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:border-terrain-500 hover:text-terrain-700"
            >
              Zurück zu Events
            </Link>
          </div>
        </section>
      </aside>

      <section className="min-w-0">
        <div className="relative h-[52vh] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:h-[calc(100vh-10rem)]">
          <RouteMap route={mapRoute} />
        </div>
      </section>
    </main>
  );
}

function shortUser(id: string): string {
  return `${id.slice(0, 8)}…`;
}
