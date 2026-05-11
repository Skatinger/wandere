"use client";

import { createClient } from "./supabase/client";
import type { EventParticipantRow, EventRow, RouteRow } from "./supabase/types";

const EVENT_FIELDS = "id, route_id, organizer_id, event_date, note, created_at";

export interface EventWithDetails extends EventRow {
  route_title: string;
  participant_count: number;
  is_joined: boolean;
  is_organizer: boolean;
}

export interface EventDetail extends EventWithDetails {
  participants: EventParticipantRow[];
}

export async function listEvents(): Promise<EventWithDetails[]> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: events, error: eventsErr } = await supabase
    .from("events")
    .select(EVENT_FIELDS)
    .order("event_date", { ascending: true });
  if (eventsErr) throw eventsErr;
  const rows = (events ?? []) as EventRow[];
  if (rows.length === 0) return [];

  const eventIds = rows.map((e) => e.id);
  const routeIds = Array.from(new Set(rows.map((e) => e.route_id)));

  const [{ data: participants, error: partErr }, { data: routes, error: routeErr }] =
    await Promise.all([
      supabase
        .from("event_participants")
        .select("event_id, user_id, created_at")
        .in("event_id", eventIds),
      supabase.from("routes").select("id, title").in("id", routeIds),
    ]);
  if (partErr) throw partErr;
  if (routeErr) throw routeErr;

  const routeById = new Map<string, Pick<RouteRow, "id" | "title">>(
    ((routes ?? []) as Pick<RouteRow, "id" | "title">[]).map((r) => [r.id, r]),
  );

  const participantsByEvent = new Map<string, EventParticipantRow[]>();
  for (const p of (participants ?? []) as EventParticipantRow[]) {
    const list = participantsByEvent.get(p.event_id) ?? [];
    list.push(p);
    participantsByEvent.set(p.event_id, list);
  }

  return rows.map((event) => {
    const parts = participantsByEvent.get(event.id) ?? [];
    return {
      ...event,
      route_title: routeById.get(event.route_id)?.title ?? "Route nicht sichtbar",
      participant_count: parts.length,
      is_joined: parts.some((p) => p.user_id === user.id),
      is_organizer: event.organizer_id === user.id,
    };
  });
}

export async function getEventById(id: string): Promise<EventDetail | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: event, error: eventErr } = await supabase
    .from("events")
    .select(EVENT_FIELDS)
    .eq("id", id)
    .maybeSingle();
  if (eventErr) throw eventErr;
  if (!event) return null;

  const [{ data: participants, error: partErr }, { data: route, error: routeErr }] =
    await Promise.all([
      supabase
        .from("event_participants")
        .select("event_id, user_id, created_at")
        .eq("event_id", id),
      supabase.from("routes").select("id, title").eq("id", event.route_id).maybeSingle(),
    ]);
  if (partErr) throw partErr;
  if (routeErr) throw routeErr;

  const parts = (participants ?? []) as EventParticipantRow[];
  return {
    ...(event as EventRow),
    route_title: (route as Pick<RouteRow, "id" | "title"> | null)?.title ?? "Route nicht sichtbar",
    participant_count: parts.length,
    is_joined: parts.some((p) => p.user_id === user.id),
    is_organizer: (event as EventRow).organizer_id === user.id,
    participants: parts,
  };
}

export async function createEvent(input: {
  routeId: string;
  eventDate: string;
  note?: string;
}): Promise<EventRow> {
  const supabase = createClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user) throw new Error("Nicht angemeldet");

  const { data, error } = await supabase
    .from("events")
    .insert({
      route_id: input.routeId,
      organizer_id: user.id,
      event_date: input.eventDate,
      note: input.note ?? "",
    })
    .select(EVENT_FIELDS)
    .single();
  if (error) throw error;
  return data as EventRow;
}

export async function setEventParticipation(eventId: string, participate: boolean): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();
  if (userErr || !user) throw new Error("Nicht angemeldet");

  if (participate) {
    const { error } = await supabase
      .from("event_participants")
      .upsert({ event_id: eventId, user_id: user.id }, { onConflict: "event_id,user_id" });
    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from("event_participants")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", user.id);
  if (error) throw error;
}
