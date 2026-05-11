const SHARE_CACHE = "wandere-share-target-v1";
const SHARED_FILE_KEY = "/__shared_gpx__";
const SHARE_ACTION_PATH = "/share-target";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.pathname !== SHARE_ACTION_PATH || event.request.method !== "POST") return;

  event.respondWith(
    (async () => {
      try {
        const formData = await event.request.formData();
        const files = formData.getAll("gpx");
        const gpxFile = files.find((value) => value instanceof File);
        if (!gpxFile) {
          return Response.redirect("/upload?share=missing-file", 303);
        }

        const cache = await caches.open(SHARE_CACHE);
        const body = new Response(gpxFile, {
          headers: {
            "Content-Type": gpxFile.type || "application/gpx+xml",
            "X-Shared-Filename": gpxFile.name || "shared.gpx",
          },
        });
        await cache.put(SHARED_FILE_KEY, body);
        return Response.redirect("/upload?share=ok", 303);
      } catch (_err) {
        return Response.redirect("/upload?share=failed", 303);
      }
    })(),
  );
});
