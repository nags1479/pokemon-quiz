self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).then((res) => {
        if (res.status === 502 || res.status === 503) {
          return new Response(
            "<!doctype html><html><head><meta charset=utf-8><meta http-equiv=refresh content=5><title>Waking Up Server...</title></head><body style=background:#0d0b1a;color:#e9d5ff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:20px><div><h2>\u26A1 Waking up Pok\u00E9mon Quiz server...</h2><p>Please wait ~10 seconds. Auto-reloading automatically!</p></div></body></html>",
            { headers: { "Content-Type": "text/html" } }
          );
        }
        return res;
      }).catch(() => new Response(
        "<!doctype html><html><head><meta charset=utf-8><meta http-equiv=refresh content=5><title>Waking Up Server...</title></head><body style=background:#0d0b1a;color:#e9d5ff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:20px><div><h2>\u26A1 Waking up Pok\u00E9mon Quiz server...</h2><p>Please wait ~10 seconds. Auto-reloading automatically!</p></div></body></html>",
        { headers: { "Content-Type": "text/html" } }
      ))
    );
  }
});