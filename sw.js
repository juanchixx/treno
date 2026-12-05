// Guarda la app para que abra rápido y funcione sin conexión (los datos los cachea Firestore).
// Al publicar un cambio, subir la versión de CACHE.
const CACHE = "treno-v14";
const FILES = ["./", "index.html", "app.js", "fb.js", "firebase-config.js", "manifest.webmanifest", "icons/icon.svg", "icons/mark.svg", "icons/icon-192.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Red primero para los archivos propios (siempre la última versión), caché si no hay conexión.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
// Al tocar una notificación, abrir (o enfocar) Treno.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
      const c = cs.find((x) => x.url.startsWith(self.registration.scope));
      return c ? c.focus() : self.clients.openWindow("./");
    })
  );
});

// Avisos push enviados por Cloud Functions (mensajes "data": title, body, tag).
self.addEventListener("push", (e) => {
  let p = {};
  try { p = e.data.json(); } catch (x) {}
  const d = p.data || p;
  if (!d.title) return;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
      if (cs.some((c) => c.visibilityState === "visible")) return; // la app abierta ya lo muestra
      return self.registration.showNotification(d.title, { body: d.body || "", tag: d.tag || undefined, icon: "icons/icon-192.png", badge: "icons/icon-192.png", lang: "es" });
    })
  );
});
