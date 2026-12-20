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
const api = {
  db, toast, esc,
  set: (col, id, data) => setDoc(doc(db, col, id), data).catch(fail),
  update: (col, id, data) => updateDoc(doc(db, col, id), data).catch(fail),
  add: (col, data) => { const r = doc(collection(db, col)); setDoc(r, data).catch(fail); return r.id; },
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
function welcome() {
  $("tools").hidden = true;
  $("nav").innerHTML = "";
  $("main").innerHTML = `<div class="auth"><div class="card"><h2>Bienvenue au club</h2><p class="small">Choisissez votre entrée.</p>
    <button class="p" id="w_prof">Entrée professeur</button><button class="p" id="w_el">Entrée élève</button></div></div>`;
  $("w_prof").onclick = () => authScreen("in", "", "prof");
  $("w_el").onclick = () => authScreen("in", "", "eleve");
}
function authScreen(tab = "in", msg = "", who = "eleve") {
  $("tools").hidden = true;
  $("nav").innerHTML = "";
  $("main").innerHTML = `<div class="auth"><form class="card" id="af">
    <h2>${who === "prof" ? (tab === "in" ? "Entrée professeur" : "Créer mon compte professeur") : tab === "in" ? "Entrée élève" : "Créer mon compte élève"}</h2>
    <label>E-mail<input id="a_mail" type="email" autocomplete="email" required></label>
    <label>Mot de passe<input id="a_pw" type="password" autocomplete="${tab === "in" ? "current-password" : "new-password"}" minlength="6" required></label>
    ${tab === "up" && who === "eleve" ? `<label>Code d'accès donné par Seb<input id="a_code" autocomplete="off" placeholder="ABCD-EFGH" style="text-transform:uppercase"></label>` : ""}
    <p class="err" id="a_err">${esc(msg)}</p>
    <button class="p">${tab === "in" ? "Se connecter" : "Créer mon compte"}</button>
    <button type="button" id="a_sw">${tab === "in" ? (who === "eleve" ? "Première fois ? Créer mon compte avec mon code" : "Première fois ? Créer mon compte") : "J'ai déjà un compte"}</button>
    <button type="button" class="x" id="a_back">← Changer d'entrée</button>
    ${tab === "in" ? `<button type="button" class="x" id="a_fg">Mot de passe oublié</button>` : ""}
  </form></div>`;
  if ($("a_sw")) $("a_sw").onclick = () => authScreen(tab === "in" ? "up" : "in", "", who);
  $("a_back").onclick = welcome;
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
      if (tab === "in") await signInWithEmailAndPassword(auth, m, p);
      else {
        pendingCode = ($("a_code")?.value || "").trim().toUpperCase();
        pendingProf = who === "prof";
        await createUserWithEmailAndPassword(auth, m, p);
      }
    } catch (e) {
      const t = { "auth/invalid-credential": "E-mail ou mot de passe incorrect.", "auth/email-already-in-use": "Un compte existe déjà avec cet e-mail.", "auth/weak-password": "Mot de passe trop court (6 caractères minimum).", "auth/network-request-failed": "Pas de connexion internet." };
      $("a_err").textContent = t[e.code] || "Connexion impossible.";
    }
  };
}
let pendingCode = "", pendingProf = false;

async function linkCode(user, c) {
  const inv = await getDoc(doc(db, "invitations", c));
  if (!inv.exists()) throw new Error("code");
  await setDoc(doc(db, "users", user.uid), { role: "eleve", eleveId: inv.data().eleveId, code: c, email: user.email || "", fcmTokens: [] });
}

function codeScreen(user, msg = "") {
  $("tools").hidden = false;
  $("main").innerHTML = `<div class="auth"><form class="card" id="cf">
    <h2>Entrez votre code d'accès</h2>
    <p class="small">Seb vous a donné un code à 8 caractères. Il relie votre compte à votre fiche d'élève.</p>
    <label>Code d'accès<input id="c_code" autocomplete="off" placeholder="ABCD-EFGH" style="text-transform:uppercase"></label>
    <p class="err" id="c_err">${esc(msg)}</p>
    <button class="p">Valider</button>
  </form>
  <div class="card" style="margin-top:14px"><h3>Vous êtes professeur ?</h3><p class="small">Demandez l'accès : un professeur déjà inscrit l'acceptera dans Réglages, et l'espace professeur s'ouvrira tout seul ici.</p>
    <button type="button" id="askProf">Je suis professeur : demander l'accès</button><p class="small ok" id="askMsg"></p>
    <p class="small mute">Identifiant du compte : ${esc(user.uid)}</p></div></div>`;
  $("askProf").onclick = askProf;
  if (pendingProf) { pendingProf = false; askProf(); }
  async function askProf() {
    try { await setDoc(doc(db, "demandes", user.uid), { email: user.email || "", cree: new Date().toISOString() }); $("askMsg").textContent = "Demande envoyée. Dès qu'elle est acceptée, l'espace professeur s'ouvre."; }
    catch { $("askMsg").textContent = "Demande déjà envoyée, ou pas de connexion internet. Si elle est déjà partie, il suffit d'attendre qu'elle soit acceptée."; }
  }
  $("cf").onsubmit = async (ev) => {
    ev.preventDefault();
    const c = $("c_code").value.trim().toUpperCase();
    try { await linkCode(user, c); } catch { $("c_err").textContent = "Code inconnu. Vérifiez-le avec Seb."; }
  };
}

/* ---------- Notifications ---------- */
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
onAuthStateChanged(auth, (user) => {
  stopUser?.(); stopUser = null;
  if (!user) { if (started) location.reload(); welcome(); return; }
  $("btnOut").onclick = () => signOut(auth);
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
    isSupported().then((ok) => ok && onMessage(getMessaging(app), (p) => toast(p.notification?.title ? `${p.notification.title} : ${p.notification.body || ""}` : "Nouveau message"))).catch(() => {});
    const apercu = u.role === "prof" ? sessionStorage.getItem("wt-apercu") : null;
    if (apercu) {
      // Aperçu de l'espace d'un élève par le prof : lecture seule, rien n'est enregistré.
      $("sub").textContent = "Aperçu de l'espace élève";
      const ro = (k) => () => { setTimeout(() => toast("Aperçu : rien n'est enregistré"), 0); return k === "add" ? "apercu" : Promise.resolve(); };
      const roApi = { ...api, set: ro(), add: ro("add"), del: ro(), update: (col, id, data) => (Object.keys(data).join() === "lu" ? Promise.resolve() : ro()()) };
      const bar = document.createElement("div");
      bar.className = "apercu";
      bar.innerHTML = '<span>Vous voyez l\'appli comme cet élève (aperçu, rien n\'est enregistré).</span><button type="button" class="p">Revenir à l\'espace prof</button>';
      bar.querySelector("button").onclick = () => { sessionStorage.removeItem("wt-apercu"); location.hash = "accueil"; location.reload(); };
      document.body.prepend(bar);
      startEleve(roApi, apercu, user.uid);
    } else if (u.role === "prof") {
      $("sub").textContent = "Espace professeur";
      $("nav").innerHTML = [["accueil", "Accueil"], ["eleves", "Élèves"], ["cours", "Cours &amp; appel"], ["techniques", "Techniques"], ["materiel", "Matériel"], ["stages", "Stages"], ["rappels", "Cotisations"], ["stats", "Statistiques"], ["reglages", "Réglages"]].map(([h, l]) => `<a href="#${h}">${l}</a>`).join("");
      startProf(api);
    } else {
      $("sub").textContent = "Mon espace élève";
      startEleve(api, u.eleveId, user.uid);
    }
  }, (e) => { console.error(e); codeScreen(user); });
});
