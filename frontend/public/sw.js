// ─── VERSIÓN DEL CACHÉ ───────────────────────────────────────────────────────
// v10: service worker para la app Next.js. Las navegaciones las gestiona el
// navegador (redirecciones de login incluidas); solo se cachean los archivos
// estáticos con hash de /_next/static/, que nunca cambian de contenido.
const CACHE_VERSION = "v11";
const CACHE_NAME    = `kuramatracker-${CACHE_VERSION}`;

// ─── INSTALL ─────────────────────────────────────────────────────────────────
self.addEventListener("install", () => {
  self.skipWaiting();
});

// ─── ACTIVATE: borra todas las cachés anteriores (incluida la de la SPA Vite) ──
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ─── MESSAGE ─────────────────────────────────────────────────────────────────
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// ─── FETCH ───────────────────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // En desarrollo (next dev) los chunks no llevan hash: nunca cachear en local
  if (self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1") return;

  // Solo archivos estáticos inmutables de Next.js → caché primero
  if (!url.pathname.startsWith("/_next/static/")) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
  );
});

// ─── WEB PUSH NOTIFICATIONS ──────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: "KuramaTracker", body: event.data.text() };
    }
  }

  const title = data.title || "KuramaTracker";
  const options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    image: data.image || undefined,
    data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
    vibrate: [100, 50, 100],
    tag: data.tag || "kurama",
    renotify: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// ─── CLICK EN NOTIFICACIÓN PUSH: abre (o enfoca) la app en la página del aviso ─
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          if ("navigate" in client && client.url !== target) await client.navigate(target).catch(() => undefined);
          return;
        }
      }
      if (clients.openWindow) await clients.openWindow(target);
    })
  );
});
