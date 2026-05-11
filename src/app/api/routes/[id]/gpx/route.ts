import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("routes")
    .select("title, gpx_raw")
    .eq("id", id)
    .maybeSingle();

  if (error || !data?.gpx_raw) {
    return new Response("Route not found", { status: 404 });
  }

  const safeTitle = (data.title || "route").replace(/[^a-zA-Z0-9._-]+/g, "_");
  return new Response(data.gpx_raw, {
    status: 200,
    headers: {
      "Content-Type": "application/gpx+xml; charset=utf-8",
      "Content-Disposition": `inline; filename="${safeTitle}.gpx"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
