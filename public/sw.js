// Service worker : garde l'appli disponible sans réseau et affiche les notifications reçues en arrière-plan.
const VERSION = "wt-v9";
const SHELL = ["/", "/index.html", "/styles.css", "/app.js", "/prof.js", "/eleve.js", "/grades.js", "/lexique.js", "/lexique-dessins.js", "/lexique-fiches.js", "/firebase-config.js", "/manifest.webmanifest", "/icons/logo-192.png", "/icons/logo-512.png", "/icons/logo-rond.png", "/icons/logo-complet.jpg", "/icons/badge-96.png"];

importScripts("/firebase-config.js");
importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js");

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// Réseau d'abord pour les fichiers de l'appli, cache si hors ligne. Les données passent par Firestore, qui a son propre cache.
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const ours = u.origin === location.origin;
  const lib = u.hostname === "www.gstatic.com" || u.hostname.endsWith("fonts.googleapis.com") || u.hostname === "fonts.gstatic.com";
  if (!ours && !lib) return;
  if (ours && u.pathname.startsWith("/__/")) return;
  e.respondWith(
    // « no-cache » : toujours vérifier auprès du serveur, pour que chaque mise à jour arrive tout de suite.
    fetch(e.request, ours ? { cache: "no-cache" } : undefined)
      .then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("/index.html") : Response.error())))
  );
});

if (self.FIREBASE_CONFIG?.apiKey && !self.FIREBASE_CONFIG.apiKey.startsWith("A_REMPLIR")) {
  firebase.initializeApp(self.FIREBASE_CONFIG);
  const messaging = firebase.messaging();
  // Les messages arrivent « sans affichage » : c'est nous qui montrons la notification, avec le logo du club et le texte.
  messaging.onBackgroundMessage((p) => {
    const d = { ...(p.notification || {}), ...(p.data || {}) };
    return self.registration.showNotification(d.title || "Wing Tsun Loverval", {
      body: d.body || "", icon: "/icons/logo-192.png", badge: "/icons/badge-96.png",
      tag: d.tag || undefined, renotify: !!d.tag, vibrate: [200, 100, 200], timestamp: Date.now(),
      data: { url: d.url || "/", id: d.id || "" },
      // Bouton « Répondre » sur les messages de Seb (balayer la notification l'efface).
      actions: d.id ? [{ action: "repondre", title: "Répondre" }] : [],
    });
  });
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = e.action === "repondre" && d.id ? `/?n=1&rep=${encodeURIComponent(d.id)}#messages` : d.url || "/";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { for (const c of cs) { if ("focus" in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); }));
});
