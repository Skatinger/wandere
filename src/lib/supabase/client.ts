"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client. Reads anon key + URL from public env vars.
 * Auth state is persisted in cookies via @supabase/ssr so server components
 * see the same session.
 *
 * NOTE: We intentionally don't pass a <Database> generic here. Our hand-rolled
 * Database type didn't match the strict shape supabase-js expects, which made
 * Insert/Update types collapse to `never`. Returns are still cast to RouteRow
 * in lib/routes.ts so runtime types are sound. To restore strong typing later,
 * regenerate via `supabase gen types typescript`.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
