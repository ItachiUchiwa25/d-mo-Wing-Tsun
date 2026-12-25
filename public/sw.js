// Service worker : garde l'appli disponible sans réseau et affiche les notifications reçues en arrière-plan.
const VERSION = "wt-v20";
const SHELL = ["/", "/index.html", "/styles.css", "/app.js", "/prof.js", "/eleve.js", "/grades.js", "/presence.js", "/stats.js", "/calendrier.js", "/prive.js", "/jours.mjs", "/presence.html", "/firebase-config.js", "/manifest.webmanifest", "/icons/logo-192.png", "/icons/logo-512.png", "/icons/logo-rond.png", "/icons/logo-complet.jpg", "/icons/badge-96.png"];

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
      data: { url: d.url || "/", id: d.id || "", jeton: d.jeton || "" },
      // Rappel du cours : réponse directe, sans ouvrir l'appli. Messages de Seb : bouton « Répondre » (balayer la notification l'efface).
      actions: d.jeton ? [{ action: "oui", title: "Je viens" }, { action: "non", title: "Je ne viens pas" }] : d.id ? [{ action: "repondre", title: "Répondre" }] : [],
    });
  });
}
// Réponse « Je viens / Je ne viens pas » depuis la notification. En cas d'échec, une notification invite à réessayer (la toucher ouvre la page de réponse).
async function repondreCours(d, vient) {
  const ok = await fetch(`${self.NOTIF_URL}/presence`, { method: "POST", body: JSON.stringify({ jeton: d.jeton, vient }) }).then((r) => r.ok).catch(() => false);
  return self.registration.showNotification(ok ? "C'est noté" : "Réponse pas envoyée", {
    body: ok ? (vient ? "Tu viens au cours, à tout à l'heure !" : "Tu ne viens pas cette fois. Seb le voit dans l'appli.") : "Touche ici pour réessayer.",
    icon: "/icons/logo-192.png", badge: "/icons/badge-96.png", tag: "wt-cours", data: { url: ok ? "/" : d.url },
  });
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (d.jeton && (e.action === "oui" || e.action === "non")) { e.waitUntil(repondreCours(d, e.action === "oui")); return; }
  const url = e.action === "repondre" && d.id ? `/?n=1&rep=${encodeURIComponent(d.id)}#messages` : d.url || "/";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { for (const c of cs) { if ("focus" in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); }));
});
