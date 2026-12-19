// WeRoll service worker: notificaciones push + página offline.
// Se sirve sin caché (ver headers en next.config.ts) para que las versiones
// nuevas se activen en cuanto se despliegan.
const OFFLINE_CACHE = "weroll-offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== OFFLINE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Solo navegaciones: si no hay red, se muestra la página offline. El resto
// de peticiones (datos, imágenes, Supabase) van directas a la red.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(OFFLINE_URL).then((r) => r || Response.error()))
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "WeRoll", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "WeRoll";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag,
    renotify: Boolean(data.tag),
    vibrate: [80, 40, 80],
    timestamp: Date.now(),
    data: { url: data.url || "/", notificationId: data.notificationId || null },
  };

  const tasks = [self.registration.showNotification(title, options)];
  if (typeof data.unreadCount === "number" && "setAppBadge" in self.navigator) {
    tasks.push(
      (data.unreadCount > 0 ? self.navigator.setAppBadge(data.unreadCount) : self.navigator.clearAppBadge()).catch(
        () => {}
      )
    );
  }
  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, notificationId } = event.notification.data || {};
  const target = new URL(url || "/", self.location.origin).href;

  const markRead = notificationId
    ? fetch(`/api/notifications/${notificationId}/read`, { method: "POST", credentials: "same-origin" }).catch(
        () => {}
      )
    : Promise.resolve();

  const focusOrOpen = self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
    const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
    if (existing) {
      return existing.focus().then((w) => (w && "navigate" in w ? w.navigate(target) : null));
    }
    return self.clients.openWindow(target);
  });

  event.waitUntil(Promise.all([markRead, focusOrOpen]));
});
