/**
 * Hand-rolled subset of the Supabase database types so we have type safety
 * without running `supabase gen types`. Keep in sync with supabase/schema.sql.
 *
 * Once you have the Supabase CLI set up, regenerate this file with:
 *   supabase gen types typescript --project-id YOUR_REF > src/lib/supabase/types.ts
 */

export type Visibility = "private" | "unlisted" | "public";

export interface RouteRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  report: string;
  tour_type: string | null;
  hiked_on: string | null;
  source_filename: string | null;
  distance_m: number | null;
  duration_s: number | null;
  ascent_m: number | null;
  descent_m: number | null;
  bbox_min_lon: number | null;
  bbox_min_lat: number | null;
  bbox_max_lon: number | null;
  bbox_max_lat: number | null;
  visibility: Visibility;
  gpx_raw: string | null;
  geojson: unknown | null;
  is_favorite: boolean;
  done_at: string | null;
  created_at: string;
  updated_at: string;
}

export type RouteInsert = Omit<RouteRow, "id" | "created_at" | "updated_at"> & {
  id?: string;
  created_at?: string;
  updated_at?: string;
};

export type RouteUpdate = Partial<Omit<RouteRow, "id" | "owner_id" | "created_at">>;

export interface Database {
  public: {
    Tables: {
      routes: { Row: RouteRow; Insert: RouteInsert; Update: RouteUpdate };
      tags: {
        Row: { id: string; name: string };
        Insert: { id?: string; name: string };
        Update: Partial<{ id: string; name: string }>;
      };
      route_tags: {
        Row: { route_id: string; tag_id: string };
        Insert: { route_id: string; tag_id: string };
        Update: never;
      };
      share_links: {
        Row: {
          id: string;
          route_id: string;
          token: string;
          expires_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          route_id: string;
          token: string;
          expires_at?: string | null;
          created_at?: string;
        };
        Update: Partial<{
          token: string;
          expires_at: string | null;
        }>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
