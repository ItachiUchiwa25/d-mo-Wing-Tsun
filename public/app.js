// Point d'entrée : connexion, choix de l'espace (professeur ou élève), notifications et hors ligne.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, updateDoc, deleteDoc, addDoc, getDoc, onSnapshot, query, where, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getMessaging, getToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js";
import { startProf } from "./prof.js";
import { startEleve } from "./eleve.js";

const $ = (i) => document.getElementById(i);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Libellés des tableaux sur téléphone (cellules empilées)
new MutationObserver(() => {
  for (const c of document.querySelectorAll(".stack td:not([data-l])")) {
    let i = 0, p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest("table").rows[0].cells[i]?.textContent || "";
  }
}).observe(document, { childList: true, subtree: true });

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("on");
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove("on"), 2600);
}

if (!self.FIREBASE_CONFIG?.apiKey || self.FIREBASE_CONFIG.apiKey.startsWith("A_REMPLIR")) {
  $("main").innerHTML = `<div class="auth"><div class="card"><h2>Configuration manquante</h2><p>Remplissez le fichier <b>firebase-config.js</b> avec les clés de votre projet Firebase (voir le README).</p></div></div>`;
  throw new Error("firebase-config.js non rempli");
}

const app = initializeApp(self.FIREBASE_CONFIG);
const auth = getAuth(app);
// Cache local persistant : l'appli fonctionne sans réseau et synchronise toute seule au retour d'internet.
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
// Tests en local avec les émulateurs Firebase (firebase emulators:start)
if (location.hostname === "localhost" && self.FIREBASE_EMULATORS) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

// Service worker : ouvre l'appli sans réseau et reçoit les notifications
let swReg = null;
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").then((r) => (swReg = r)).catch(() => {});
}

const off = () => ($("offban").hidden = navigator.onLine);
addEventListener("online", () => { off(); toast("Connexion retrouvée : synchronisation en cours"); });
addEventListener("offline", off);
off();

const fail = (e) => { console.error(e); toast(e?.code === "permission-denied" ? "Action non autorisée" : "Erreur d'enregistrement"); };
// Prévient le service de notifications (Cloudflare) qu'un message vient d'arriver dans la base. Aucune donnée n'est envoyée.
const pingNotif = () => { if (self.NOTIF_URL) fetch(self.NOTIF_URL, { method: "POST", keepalive: true }).catch(() => {}); };
const api = {
  db, toast, esc,
  set: (col, id, data) => setDoc(doc(db, col, id), data).catch(fail),
  update: (col, id, data) => updateDoc(doc(db, col, id), data).catch(fail),
  add: (col, data) => { const r = doc(collection(db, col)); setDoc(r, data).then(() => col === "messages" && pingNotif()).catch(fail); return r.id; },
  del: (col, id) => deleteDoc(doc(db, col, id)).catch(fail),
  watch: (col, cb, q) => onSnapshot(q || collection(db, col), { includeMetadataChanges: true }, (snap) => {
    const o = {};
    snap.docs.forEach((d) => (o[d.id] = { ...d.data(), id: d.id }));
    cb(o, snap.metadata.fromCache);
  }, (e) => { console.error(col, e); }),
  watchDoc: (col, id, cb) => onSnapshot(doc(db, col, id), (d) => cb(d.exists() ? { ...d.data(), id: d.id } : null), (e) => console.error(e)),
  query: (col, field, value) => query(collection(db, col), where(field, "==", value)),
  arrayUnion, arrayRemove,
  banner: (m) => { $("ban").hidden = !m; $("ban").textContent = m; },
};

/* ---------- Connexion ---------- */
function welcome() { authScreen("in"); }
// Une seule connexion : après la connexion, l'appli ouvre l'espace prof ou l'espace élève selon le compte.
function authScreen(tab = "in", msg = "") {
  $("tools").hidden = true;
  $("nav").innerHTML = "";
  $("main").innerHTML = `<div class="auth"><img class="splash" src="/icons/logo-complet.jpg" alt="Kung Fu Wing Tsun Loverval, école officielle de l'OWWT"><form class="card" id="af">
    <h2>${tab === "in" ? "Connexion" : "Créer mon compte"}</h2>
    <label>E-mail<input id="a_mail" type="email" autocomplete="email" value="${esc(tab === "in" ? localStorage.getItem("wt-mail") || "" : "")}" required></label>
    <label>Mot de passe<span class="pwbox"><input id="a_pw" type="password" autocomplete="${tab === "in" ? "current-password" : "new-password"}" minlength="6" required><button type="button" id="a_eye" class="eye" aria-label="Afficher le mot de passe" aria-pressed="false">👁</button></span></label>
    ${tab === "up" ? `<label>Code d'accès donné par Seb<input id="a_code" autocomplete="off" placeholder="ABCD-EFGH" style="text-transform:uppercase"></label><p class="small mute" style="margin-top:-6px">Élève : entrez votre code. Professeur : laissez vide.</p>` : ""}
    <p class="err" id="a_err">${esc(msg)}</p>
    <button class="p">${tab === "in" ? "Se connecter" : "Créer mon compte"}</button>
    <button type="button" id="a_sw" class="${tab === "in" && localStorage.getItem("wt-mail") ? "x" : ""}">${tab === "in" ? "Première fois ? Créer mon compte" : "J'ai déjà un compte"}</button>
    ${tab === "in" ? `<button type="button" class="x" id="a_fg">Mot de passe oublié</button>` : ""}
  </form></div>`;
  $("a_sw").onclick = () => authScreen(tab === "in" ? "up" : "in", "");
  $("a_eye").onclick = () => { const i = $("a_pw"), show = i.type === "password"; i.type = show ? "text" : "password"; $("a_eye").setAttribute("aria-pressed", show); $("a_eye").setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe"); $("a_eye").textContent = show ? "🙈" : "👁"; i.focus(); };
  if ($("a_fg")) $("a_fg").onclick = async () => {
    const m = $("a_mail").value.trim();
    if (!m) { $("a_err").textContent = "Entrez d'abord votre e-mail."; return; }
    try { await sendPasswordResetEmail(auth, m); $("a_err").textContent = "E-mail de réinitialisation envoyé."; } catch { $("a_err").textContent = "Envoi impossible pour cet e-mail."; }
  };
  $("af").onsubmit = async (ev) => {
    ev.preventDefault();
    const m = $("a_mail").value.trim(), p = $("a_pw").value;
    $("a_err").textContent = "";
    try {
      localStorage.setItem("wt-mail", m);
      touche();
      if (tab === "in") await signInWithEmailAndPassword(auth, m, p);
      else {
        pendingCode = ($("a_code")?.value || "").trim().toUpperCase();
        await createUserWithEmailAndPassword(auth, m, p);
      }
    } catch (e) {
      const t = { "auth/invalid-credential": "E-mail ou mot de passe incorrect.", "auth/email-already-in-use": "Un compte existe déjà avec cet e-mail.", "auth/weak-password": "Mot de passe trop court (6 caractères minimum).", "auth/network-request-failed": "Pas de connexion internet." };
      $("a_err").textContent = t[e.code] || "Connexion impossible.";
    }
  };
}
let pendingCode = "";

async function linkCode(user, c) {
  const inv = await getDoc(doc(db, "invitations", c));
  if (!inv.exists()) throw new Error("code");
  await setDoc(doc(db, "users", user.uid), { role: "eleve", eleveId: inv.data().eleveId, code: c, email: user.email || "", fcmTokens: [] });
}

function codeScreen(user, msg = "") {
  $("tools").hidden = false;
  $("nav").innerHTML = "";
  $("main").innerHTML = '<p class="empty">Chargement…</p>';
  getDoc(doc(db, "inscriptions", user.uid)).then((d) => (d.exists() ? waitScreen(user) : choiceScreen(user, msg))).catch(() => choiceScreen(user, msg));
}
function waitScreen(user) {
  $("main").innerHTML = `<div class="auth"><div class="card"><h2>Merci, ta fiche est envoyée !</h2>
    <p>Seb doit maintenant activer ton inscription. Dès que c'est fait, ton espace élève s'ouvre ici tout seul.</p>
    <p class="small mute">Tes heures de cours commencent à compter à partir de l'activation.</p></div></div>`;
}
function choiceScreen(user, msg = "") {
  const sel = (id, opts) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>`;
  $("main").innerHTML = `<div class="auth"><form class="card" id="nf">
    <h2>Nouvel élève : ma fiche d'inscription</h2>
    <p class="small">Remplis ta fiche. Seb l'activera, puis ton espace élève s'ouvrira.</p>
    <div class="f2"><label>Prénom *<input id="n_prenom" required></label><label>Nom *<input id="n_nom" required></label>
    <label>Téléphone *<input id="n_tel" type="tel" required></label><label>E-mail *<input id="n_email" type="email" value="${esc(user.email || "")}" required></label></div>
    <label>Adresse *<input id="n_adr" required></label>
    <div class="f2"><label>Date de naissance<input id="n_naiss" type="date"></label><label>Contact d'urgence (nom et téléphone)<input id="n_urg"></label>
    <label>Cours par semaine${sel("n_form", [["2", "2 cours (lundi et jeudi)"], ["j1", "1 cours, le lundi"], ["j4", "1 cours, le jeudi"], ["1", "1 cours, jour au choix"]])}</label>
    <label>Paiement de la cotisation${sel("n_pay", [["mois", "Par mois"], ["trimestre", "Par trimestre"], ["annee", "Par année"]])}</label></div>
    <label>Infos médicales / blessures (facultatif)<textarea id="n_med"></textarea></label>
    <p class="err" id="n_err"></p>
    <button class="p">Envoyer ma fiche à Seb</button>
  </form>
  <form class="card" id="cf" style="margin-top:14px">
    <h3>Seb t'a déjà donné un code ?</h3>
    <label>Code d'accès<input id="c_code" autocomplete="off" placeholder="ABCD-EFGH" style="text-transform:uppercase"></label>
    <p class="err" id="c_err">${esc(msg)}</p>
    <button>Valider le code</button>
  </form>
  <div class="card" style="margin-top:14px"><h3>Vous êtes professeur ?</h3><p class="small">Demandez l'accès : un professeur déjà inscrit l'acceptera dans Réglages, et l'espace professeur s'ouvrira tout seul ici.</p>
    <button type="button" id="askProf">Je suis professeur : demander l'accès</button><p class="small ok" id="askMsg"></p>
    <p class="small mute">Identifiant du compte : ${esc(user.uid)}</p></div></div>`;
  $("askProf").onclick = async () => {
    try { await setDoc(doc(db, "demandes", user.uid), { email: user.email || "", cree: new Date().toISOString() }); $("askMsg").textContent = "Demande envoyée. Dès qu'elle est acceptée, l'espace professeur s'ouvre."; }
    catch { $("askMsg").textContent = "Demande déjà envoyée, ou pas de connexion internet. Si elle est déjà partie, il suffit d'attendre qu'elle soit acceptée."; }
  };
  $("nf").onsubmit = async (ev) => {
    ev.preventDefault();
    const v = (id) => $(id).value.trim();
    const o = { prenom: v("n_prenom"), nom: v("n_nom"), tel: v("n_tel"), email: v("n_email"), adresse: v("n_adr"), naissance: v("n_naiss"), urgence: v("n_urg"), medical: v("n_med"), formule: v("n_form"), paiement: v("n_pay"), cree: new Date().toISOString() };
    if (!o.prenom || !o.nom || !o.tel || !o.email || !o.adresse) { $("n_err").textContent = "Remplis les champs avec une *."; return; }
    try { await setDoc(doc(db, "inscriptions", user.uid), o); waitScreen(user); }
    catch { $("n_err").textContent = "Envoi impossible. Vérifie ta connexion internet et réessaie."; }
  };
  $("cf").onsubmit = async (ev) => {
    ev.preventDefault();
    const c = $("c_code").value.trim().toUpperCase();
    try { await linkCode(user, c); } catch { $("c_err").textContent = "Code inconnu. Vérifiez-le avec Seb."; }
  };
}

/* ---------- Notifications ---------- */
// L'appli s'ouvre sur l'Accueil, sauf si on vient d'une notification (?n=1) : on va alors sur la bonne page.
// ?rep=ID : bouton « Répondre » de la notification, ouvre directement la réponse à ce message.
function ouvrir() {
  const q = new URLSearchParams(location.search);
  if (q.get("rep")) sessionStorage.setItem("wt-rep", q.get("rep"));
  history.replaceState(null, "", location.pathname + (q.get("n") && location.hash ? location.hash : "#accueil"));
}
const notifOpts = (d) => ({
  body: d.body || "", icon: "/icons/logo-192.png", badge: "/icons/badge-96.png", tag: d.tag || undefined, vibrate: [200, 100, 200],
  data: { url: d.url || "/", id: d.id || "", jeton: d.jeton || "" }, actions: d.jeton ? [{ action: "oui", title: "Je viens" }, { action: "non", title: "Je ne viens pas" }] : d.id ? [{ action: "repondre", title: "Répondre" }] : [],
});
async function enablePush(uid) {
  try {
    if (!(await isSupported())) { toast("Notifications non disponibles : sur iPhone, ajoutez d'abord l'appli à l'écran d'accueil"); return; }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { toast("Notifications refusées dans les réglages du téléphone"); return; }
    const reg = swReg || (await navigator.serviceWorker.ready);
    const token = await getToken(getMessaging(app), { vapidKey: self.VAPID_KEY, serviceWorkerRegistration: reg });
    await updateDoc(doc(db, "users", uid), { fcmTokens: arrayUnion(token) });
    localStorage.setItem("wt-push", "1");
    $("btnNotif").textContent = "Notifications activées";
    toast("Notifications activées sur ce téléphone");
  } catch (e) { console.error(e); toast("Activation impossible pour l'instant"); }
}

let stopUser = null, started = null;
/* ---------- Déconnexion automatique après 15 minutes sans utilisation ---------- */
const INACTIF = 15 * 60 * 1000;
const touche = () => localStorage.setItem("wt-last", String(Date.now()));
["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => addEventListener(t, touche, { passive: true }));
const trop = () => Date.now() - Number(localStorage.getItem("wt-last") || 0) > INACTIF;
setInterval(() => { if (auth.currentUser && trop()) signOut(auth); }, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && auth.currentUser && trop()) signOut(auth); });

onAuthStateChanged(auth, (user) => {
  stopUser?.(); stopUser = null;
  if (!user) { if (started) location.reload(); welcome(); return; }
  // Appli rouverte après plus de 15 minutes : on redemande la connexion.
  if (trop() && localStorage.getItem("wt-last")) { localStorage.removeItem("wt-last"); signOut(auth); return; }
  touche();
  $("btnOut").onclick = () => signOut(auth);
  // Les notifications ne sont pas encore branchées (clé VAPID + envoi automatique, qui demande le forfait Blaze) : bouton caché d'ici là.
  $("btnNotif").hidden = !self.VAPID_KEY || self.VAPID_KEY === "A_REMPLIR";
  $("btnNotif").onclick = () => enablePush(user.uid);
  if (localStorage.getItem("wt-push") === "1" && self.Notification?.permission === "granted") $("btnNotif").textContent = "Notifications activées";
  stopUser = onSnapshot(doc(db, "users", user.uid), async (d) => {
    const u = d.exists() ? d.data() : null;
    if (!u) {
      if (d.metadata.fromCache) return; // attendre la réponse du serveur
      if (pendingCode) { const c = pendingCode; pendingCode = ""; try { await linkCode(user, c); return; } catch { codeScreen(user, "Code inconnu. Vérifiez-le avec Seb."); return; } }
      codeScreen(user); return;
    }
    if (started === u.role) return;
    if (started) { location.reload(); return; }
    started = u.role;
    $("tools").hidden = false;
    isSupported().then((ok) => ok && onMessage(getMessaging(app), (p) => {
      const d = { ...(p.notification || {}), ...(p.data || {}) };
      // Appli ouverte : on montre aussi la notification du téléphone (écran de verrouillage, barre du haut).
      navigator.serviceWorker?.ready.then((r) => r.showNotification(d.title || "Wing Tsun Loverval", notifOpts(d))).catch(() => {});
    })).catch(() => {});
    const apercu = u.role === "prof" ? sessionStorage.getItem("wt-apercu") : null;
    if (apercu) {
      // Aperçu de l'espace d'un élève par le prof : lecture seule, rien n'est enregistré.
      $("sub").textContent = "Aperçu de l'espace élève";
      const ro = (k) => () => { setTimeout(() => toast("Aperçu : rien n'est enregistré"), 0); return k === "add" ? "apercu" : Promise.resolve(); };
      const roApi = { ...api, apercu: true, set: ro(), add: ro("add"), del: ro(), update: (col, id, data) => (Object.keys(data).join() === "lu" ? Promise.resolve() : ro()()) };
      const bar = document.createElement("div");
      bar.className = "apercu";
      bar.innerHTML = '<span>Vous voyez l\'appli comme cet élève (aperçu, rien n\'est enregistré).</span><button type="button" class="p">Revenir à l\'espace prof</button>';
      bar.querySelector("button").onclick = () => { sessionStorage.removeItem("wt-apercu"); location.hash = "accueil"; location.reload(); };
      document.body.prepend(bar);
      history.replaceState(null, "", "#accueil");
      startEleve(roApi, apercu, user.uid);
    } else if (u.role === "prof") {
      $("sub").textContent = "Espace professeur";
      $("nav").innerHTML = [["accueil", "Accueil"], ["eleves", "Élèves"], ["cours", "Cours &amp; appel"], ["techniques", "Techniques"], ["materiel", "Matériel"], ["stages", "Stages"], ["commandes", "Vêtements"], ["rappels", "Cotisations"], ["stats", "Statistiques"], ["reglages", "Réglages"]].map(([h, l]) => `<a href="#${h}">${l}</a>`).join("");
      ouvrir();
      startProf(api);
    } else {
      $("sub").textContent = "Mon espace élève";
      // L'appli élève s'ouvre toujours sur « Ma progression » (pas sur le dernier onglet visité).
      ouvrir();
      startEleve(api, u.eleveId, user.uid);
    }
  }, (e) => { console.error(e); codeScreen(user); });
});
