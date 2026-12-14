const CACHE_NAME = "aiki-shell-v6";
const APP_SHELL = ["/", "/offline.html", "/manifest.json", "/splash.png", "/icons/adaptive-icon-192.png", "/icons/adaptive-icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        APP_SHELL.map(async (url) => {
          try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok && response.type === "basic") await cache.put(url, response);
          } catch {
            // A shell resource can be cached on a later successful visit.
          }
        })
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(keys.filter((key) => key.startsWith("aiki-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)));
      await self.clients.claim();
    })
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (/\/(auth|rest|storage|functions|realtime|graphql)(\/|$)/i.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          const cacheControl = response.headers.get("cache-control") || "";
          if (
            url.pathname === "/" &&
            !url.search &&
            response.ok &&
            response.type === "basic" &&
            !/private|no-store/i.test(cacheControl) &&
            !response.headers.has("set-cookie")
          ) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match("/")) || (await cache.match("/offline.html"));
        })
    );
    return;
  }

  if (url.pathname.startsWith("/_expo/static/") || APP_SHELL.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && response.type === "basic") await cache.put(request, response.clone());
        return response;
      })
    );
  }
});
