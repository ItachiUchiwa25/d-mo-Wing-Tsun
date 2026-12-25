// Notifications sans forfait Blaze : lancé par GitHub Actions toutes les 10 minutes (voir .github/workflows/notifications.yml).
// 1. Envoie une notification pour chaque nouveau message (de Seb, d'un rappel, ou d'un élève vers les profs).
// 2. Une fois par jour, à partir de 9h (heure de Bruxelles) : crée les rappels d'assurance, de cotisation et de stage.
// 3. Le même matin, un jour de cours : demande « Tu viens ? » aux élèves attendus selon leur formule et qui n'ont pas encore répondu.
// 4. Le premier lundi après une longue pause (7 jours bloqués ou plus) : annonce la reprise à tous les élèves, à la place de « Tu viens ? ».
// Le dépôt est public : ce script n'écrit JAMAIS de nom, de texte de message ou d'e-mail dans les journaux, seulement des nombres.
const { createHmac } = require("crypto");
const { readFileSync } = require("fs");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

initializeApp({ credential: applicationDefault(), projectId: "wing-tsun-loverval" });
const db = getFirestore();
const TZ = "Europe/Brussels";
const pad = (n) => String(n).padStart(2, "0");
function brussels(offsetDays = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + offsetDays));
  return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, hour: +p.hour };
}
const J = (n) => brussels(n).date;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const fd = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MOIS[m - 1]} ${y}`; };

const jourTxt = (s) => new Intl.DateTimeFormat("fr-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(s + "T12:00Z"));

async function tokensFor(q) {
  const out = [];
  (await q.get()).forEach((u) => (u.data().fcmTokens || []).forEach((t) => out.push({ t, ref: u.ref })));
  return out;
}
let sent = 0, failed = 0;
async function push(list, title, body, url, id = "", extra = {}, ttl = "86400") {
  if (!list.length) return;
  const res = await getMessaging().sendEach(list.map(({ t }) => ({ token: t, data: { title, body, url, id, tag: `wt-${Date.now()}`, ...extra }, webpush: { headers: { Urgency: "high", TTL: ttl } } })));
  sent += res.successCount; failed += res.failureCount;
  // Retire les jetons qui ne marchent plus (appli désinstallée, notifications coupées).
  await Promise.all(res.responses.map((r, i) => {
    const code = r.error?.code || "";
    return code.includes("registration-token-not-registered") || code.includes("invalid-argument")
      ? list[i].ref.update({ fcmTokens: FieldValue.arrayRemove(list[i].t) }) : null;
  }));
}

// Lien de réponse sans connexion, vérifié par notif-worker avec la même clé.
let cle = null;
function jeton(id, date) {
  cle ??= JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8")).private_key;
  return `${id}.${date}.${createHmac("sha256", cle).update(`presence|${id}|${date}`).digest("base64url")}`;
}
// Élèves à qui demander « Tu viens ? » aujourd'hui.
async function aDemander(t, cfg, eleves) {
  const jour = new Date(t + "T12:00Z").getUTCDay(), jours = cfg.jours?.length ? cfg.jours : [1, 4];
  // Jour habituel ou cours en plus ajouté par Seb (config/club.ajouts), sauf date bloquée.
  if (!(jours.includes(jour) || cfg.ajouts?.[t]) || (cfg.annules || []).includes(t)) return [];
  // « 1 cours, jour au choix » : on demande à chaque cours, sauf s'il est déjà venu cette semaine.
  const lundi = J(-((jour + 6) % 7)), venus = new Set();
  (await db.collection("cours").where("date", ">=", lundi).where("date", "<", t).get()).forEach((c) => Object.entries(c.data().presences || {}).forEach(([id, s]) => s === "P" && venus.add(id)));
  return eleves.filter((e) => {
    const f = e.formule || "2";
    if ((e.inscription && e.inscription > t) || e.reponse?.date === t) return false;
    return f === "2" || (f[0] === "j" ? Number(f.slice(1)) === jour : !venus.has(e.id));
  });
}

async function rappels() {
  const t = J(0);
  const cfgRef = db.doc("config/club"), cfg = (await cfgRef.get()).data() || {};
  if (cfg.dernierRappel === t) return 0;
  const club = cfg.nom || "Wing Tsun Loverval";
  const eleves = (await db.collection("eleves").get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => e.actif !== false);
  const batch = db.batch();
  let n = 0;
  const msg = (eleveId, type, texte) => { n++; batch.set(db.collection("messages").doc(), { eleveId, de: "systeme", type, texte, date: t, lu: false, cree: new Date().toISOString() }); };
  for (const e of eleves) {
    const p = e.prenom || "";
    for (const k of [30, 7, 0]) {
      if (e.assurance && e.assurance === J(k)) msg(e.id, "Rappel assurance", k ? `Bonjour ${p}, ton assurance pour le ${club} se termine le ${fd(e.assurance)}. Pense à la renouveler pour continuer à t'entraîner.` : `Bonjour ${p}, ton assurance pour le ${club} se termine aujourd'hui. Merci de la renouveler avant le prochain cours.`);
      // Paiement au mois : rappels J-7 et jour J seulement.
      if (e.cotisationEcheance && e.cotisationEcheance === J(e.paiement === "mois" && k === 30 ? 7 : k) && !(e.paiement === "mois" && k === 7)) msg(e.id, "Rappel cotisation", k ? `Bonjour ${p}, ta cotisation au ${club} arrive à échéance le ${fd(e.cotisationEcheance)}. Pense à la renouveler.` : `Bonjour ${p}, ta cotisation au ${club} arrive à échéance aujourd'hui. Merci de la renouveler au prochain cours.`);
    }
  }
  const stages = (await db.collection("stages").get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.rappels !== false);
  for (const s of stages) {
    const ad = s.lieu || cfg.adresse || "";
    const waze = ad ? ` Itinéraire : https://waze.com/ul?q=${encodeURIComponent(ad)}&navigate=yes` : "";
    const ins = s.inscrits || [];
    if (s.date === J(30)) eleves.forEach((e) => msg(e.id, "Stage dans 1 mois", `${s.titre} le ${fd(s.date)} · ${s.heure || ""}. +${Number(s.heures) || 5} h pour ton grade ! Inscris-toi dans l'onglet Stages.${waze}`));
    if (s.date === J(7)) eleves.forEach((e) => msg(e.id, "Stage dans 7 jours", ins.includes(e.id) ? `Rappel : ${s.titre} le ${fd(s.date)} · ${s.heure || ""}. À bientôt !${waze}` : `Dernière ligne droite pour t'inscrire à ${s.titre} (${fd(s.date)}).${waze}`));
    if (s.date === J(1)) eleves.filter((e) => ins.includes(e.id)).forEach((e) => msg(e.id, "Stage demain", `${s.titre} demain · ${s.heure || ""}. Pense à ta tenue et à ta gourde.${waze}`));
  }
  const { relances, coursDepuis, salle, salleHabituelle, CHEZ } = await import("../../public/jours.mjs");
  const reprise = relances(cfg.annules).includes(t);
  if (reprise) for (const e of eleves.filter((x) => !x.inscription || x.inscription <= t)) {
    const d = coursDepuis(cfg, t, e.formule || "2");
    msg(e.id, "Les cours reprennent !", `Bonjour ${e.prenom || ""}, la pause est finie.${d ? ` Ton prochain cours : ${d === t ? "aujourd'hui" : jourTxt(d)}.` : ""} Dis à Seb si tu viens dans l'appli.`);
  }
  batch.set(cfgRef, { dernierRappel: t }, { merge: true });
  const demandes = !reprise && brussels().hour < 20 ? await aDemander(t, cfg, eleves) : [];
  await batch.commit();
  // Lieu changé pour cette date (autre salle ou chez Seb) : le dire dès la notification
  const lieu = salle(cfg, t), habituel = salleHabituelle(cfg, t);
  const ou = lieu && lieu !== habituel ? ` Attention, aujourd'hui c'est ${lieu === CHEZ ? "chez Seb" : `en salle ${lieu}`}${habituel ? `, pas en salle ${habituel}` : ""}.` : "";
  for (const e of demandes) {
    const j = jeton(e.id, t);
    // Pas de message enregistré : la question est déjà dans l'appli, inutile de remplir l'onglet Messages à chaque cours.
    await push(await tokensFor(db.collection("users").where("eleveId", "==", e.id)), "Tu viens au cours aujourd'hui ?", `Bonjour ${e.prenom || ""}, dis à Seb si tu viens.${ou}`, `/presence.html#${j}`, "", { jeton: j, tag: "wt-cours" }, "39600");
  }
  return n + demandes.length;
}

const titreEleve = (type, p) => type === "Réponse" ? `Réponse de ${p}` : type === "Coordonnées modifiées" ? `${p} a modifié ses coordonnées` : type === "Commande" ? `Commande de vêtement : ${p}` : type === "Commande annulée" ? `${p} a annulé une commande` : type === "Cours privé" ? `Cours privé : ${p}` : `Demande de ${p}`;

async function messages() {
  // Messages des dernières 24 h pas encore notifiés.
  const depuis = new Date(Date.now() - 24 * 3600e3).toISOString();
  const snap = await db.collection("messages").where("cree", ">=", depuis).get();
  let n = 0;
  for (const d of snap.docs) {
    const m = d.data();
    if (m.notifie) continue;
    // On marque d'abord « notifié », seulement si personne (le service Cloudflare) ne l'a fait entre-temps.
    try { await d.ref.update({ notifie: true }, { lastUpdateTime: d.updateTime }); } catch { continue; }
    const court = (m.texte || "").slice(0, 140);
    if (m.de === "eleve") {
      const e = (await db.doc(`eleves/${m.eleveId}`).get()).data() || {};
      await push(await tokensFor(db.collection("users").where("role", "==", "prof")), titreEleve(m.type, e.prenom || "Un élève"), court, "/?n=1#accueil");
    } else if (m.eleveId) {
      const titre = m.de === "systeme" ? m.type || "Rappel" : `${m.type || "Message"} de Seb`;
      await push(await tokensFor(db.collection("users").where("eleveId", "==", m.eleveId)), titre, court, "/?n=1#messages", d.id);
    }
    n++;
  }
  return n;
}

(async () => {
  const b = brussels();
  const r = b.hour >= 9 || process.env.FORCER_RAPPELS === "1" ? await rappels() : 0;
  const m = await messages();
  console.log(`Rappels créés : ${r} · messages traités : ${m} · notifications envoyées : ${sent} · échecs : ${failed}`);
})().catch((e) => { console.error("Erreur :", e.code || "", e.message?.split("\n")[0] || e); process.exit(1); });
