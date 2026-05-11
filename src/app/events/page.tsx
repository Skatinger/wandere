"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { createEvent, listEvents, setEventParticipation, type EventWithDetails } from "@/lib/events";
import { listMyRoutes } from "@/lib/routes";
import type { RouteRow } from "@/lib/supabase/types";

export default function EventsPage() {
  return (
    <Suspense fallback={<main className="p-4 text-sm text-gray-500">Lade…</main>}>
      <EventsPageInner />
    </Suspense>
  );
}

function EventsPageInner() {
  const searchParams = useSearchParams();
  const routeIdParam = searchParams.get("routeId") ?? "";

  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [events, setEvents] = useState<EventWithDetails[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [routeId, setRouteId] = useState("");
  const [eventDate, setEventDate] = useState(() => toDateInput(new Date()));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listMyRoutes()
      .then((r) => setRoutes(r.filter((route) => route.visibility === "public")))
      .catch((e) => setError(formatAppError(e)));
  }, []);

  useEffect(() => {
    if (!routeIdParam) return;
    const isPublicRoute = routes.some((r) => r.id === routeIdParam);
    if (isPublicRoute) {
      setRouteId(routeIdParam);
      return;
    }
    if (routes.length > 0) {
      setError("Events sind nur für öffentliche Routen möglich.");
    }
  }, [routeIdParam, routes]);

  const loadEvents = async () => {
    setEventsLoading(true);
    try {
      setEvents(await listEvents());
    } catch (e) {
      setEvents([]);
      setError(formatAppError(e));
    } finally {
      setEventsLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  useEffect(() => {
    if (routeId || routes.length === 0) return;
    setRouteId(routes[0].id);
  }, [routeId, routes]);

  const selectedRouteTitle = useMemo(
    () => routes.find((r) => r.id === routeId)?.title ?? "",
    [routes, routeId],
  );

  const handleCreate = async () => {
    if (!routeId || !eventDate) return;
    setBusy(true);
    setError(null);
    try {
      await createEvent({ routeId, eventDate, note });
      setNote("");
      await loadEvents();
    } catch (e) {
      setError(formatAppError(e));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (event: EventWithDetails) => {
    setBusy(true);
    setError(null);
    try {
      await setEventParticipation(event.id, !event.is_joined);
      await loadEvents();
    } catch (e) {
      setError(formatAppError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl p-4">
      <header className="mb-4">
        <h1 className="text-2xl font-semibold text-terrain-900">Events</h1>
        <p className="text-xs text-gray-600">Gemeinsame Touren planen und anmelden.</p>
      </header>

      <section className="mb-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-terrain-900">Neues Event erstellen</h2>
        {routes.length === 0 && (
          <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
            Du hast noch keine öffentliche Route. Stelle zuerst eine Route auf „öffentlich“.
          </p>
        )}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs text-gray-600">
            Route
            <select
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm"
            >
              {routes.length === 0 && <option value="">Keine öffentliche Route verfügbar</option>}
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-600">
            Datum
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm"
            />
          </label>
        </div>
        <label className="mt-3 block text-xs text-gray-600">
          Notiz (optional)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm"
            placeholder={selectedRouteTitle ? `Infos zu ${selectedRouteTitle}…` : "Infos…"}
          />
        </label>
        <button
          type="button"
          onClick={handleCreate}
          disabled={busy || !routeId || !eventDate}
          className="mt-3 rounded-md bg-terrain-700 px-3 py-2 text-sm font-medium text-white hover:bg-terrain-900 disabled:opacity-50"
        >
          Event erstellen
        </button>
      </section>

      {error && (
        <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {eventsLoading ? (
        <p className="text-sm text-gray-500">Lade Events…</p>
      ) : events.length === 0 ? (
        <div className="rounded-md border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          Noch keine Events.
        </div>
      ) : (
        <ul className="space-y-3">
          {events.map((event) => (
            <li key={event.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-terrain-900">{event.route_title}</h3>
                <span className="text-xs text-gray-600">
                  {new Date(`${event.event_date}T12:00:00`).toLocaleDateString("de-CH")}
                </span>
              </div>
              {event.note && <p className="mt-1 text-sm text-gray-700">{event.note}</p>}
              <p className="mt-2 text-xs text-gray-600">
                Organisator: {event.is_organizer ? "Du" : shortUser(event.organizer_id)} ·
                Anmeldungen: {event.participant_count}
              </p>
              <button
                type="button"
                onClick={() => void handleToggle(event)}
                disabled={busy}
                className={[
                  "mt-3 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                  event.is_joined
                    ? "border-red-300 text-red-700 hover:bg-red-50"
                    : "border-terrain-700 text-terrain-700 hover:bg-terrain-50",
                ].join(" ")}
              >
                {event.is_joined ? "Abmelden" : "Anmelden"}
              </button>
              <div className="mt-2">
                <Link
                  href={`/events/${event.id}`}
                  className="text-sm font-medium text-terrain-700 hover:underline"
                >
                  Event öffnen
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function formatAppError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const maybe = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    const message =
      typeof maybe.message === "string" && maybe.message.trim()
        ? maybe.message.trim()
        : "Unbekannter Fehler.";
    const details =
      typeof maybe.details === "string" && maybe.details.trim() ? maybe.details.trim() : "";
    const hint = typeof maybe.hint === "string" && maybe.hint.trim() ? maybe.hint.trim() : "";
    const code = typeof maybe.code === "string" ? maybe.code : "";
    if (code === "42P01") {
      return "Events-Tabellen fehlen in der Datenbank. Bitte das aktuelle supabase/schema.sql ausführen.";
    }
    return [message, details, hint].filter(Boolean).join(" · ");
  }
  return String(error);
}

function shortUser(id: string): string {
  return `${id.slice(0, 8)}…`;
}

function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
