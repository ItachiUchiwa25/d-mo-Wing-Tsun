// Notifications et rappels automatiques.
// - Chaque nouveau message de Seb (ou rappel) envoie une notification au téléphone de l'élève.
// - Chaque demande d'un élève envoie une notification au professeur.
// - Tous les matins à 9h : rappels d'assurance et de cotisation (J-30, J-7, jour J) et de stage (J-30, J-7, J-1).
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");

admin.initializeApp();
setGlobalOptions({ region: "europe-west1" });
const db = admin.firestore();
const TZ = "Europe/Brussels";

const pad = (n) => String(n).padStart(2, "0");
function todayBrussels(offsetDays = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + offsetDays));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const fd = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MOIS[m - 1]} ${y}`; };

async function tokensFor(snapQuery) {
  const out = [];
  (await snapQuery.get()).forEach((u) => (u.data().fcmTokens || []).forEach((t) => out.push({ t, ref: u.ref })));
  return out;
}
async function push(list, title, body, url = "/") {
  if (!list.length) return;
  const res = await admin.messaging().sendEach(list.map(({ t }) => ({ token: t, notification: { title, body }, data: { url }, webpush: { fcmOptions: { link: url } } })));
  // Retire les jetons qui ne marchent plus (appli désinstallée, notifications coupées).
  await Promise.all(res.responses.map((r, i) => {
    const code = r.error?.code || "";
    if (code.includes("registration-token-not-registered") || code.includes("invalid-argument")) {
      return list[i].ref.update({ fcmTokens: admin.firestore.FieldValue.arrayRemove(list[i].t) });
    }
    return null;
  }));
}

exports.notifierMessage = onDocumentCreated("messages/{id}", async (ev) => {
  const m = ev.data?.data();
  if (!m) return;
  const court = (m.texte || "").slice(0, 140);
  if (m.de === "eleve") {
    const e = (await db.doc(`eleves/${m.eleveId}`).get()).data() || {};
    await push(await tokensFor(db.collection("users").where("role", "==", "prof")), `Demande de ${e.prenom || "un élève"}`, court, "/#accueil");
  } else {
    const titre = m.de === "systeme" ? m.type || "Rappel" : `${m.type || "Message"} de Seb`;
    await push(await tokensFor(db.collection("users").where("eleveId", "==", m.eleveId)), titre, court, "/#messages");
  }
});

exports.rappelsQuotidiens = onSchedule({ schedule: "every day 09:00", timeZone: TZ }, async () => {
  const t = todayBrussels();
  const cfg = (await db.doc("config/club").get()).data() || {};
  const club = cfg.nom || "Wing Tsun Loverval";
  const eleves = (await db.collection("eleves").get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => e.actif !== false);
  const batch = db.batch();
  const msg = (eleveId, type, texte) => batch.set(db.collection("messages").doc(), { eleveId, de: "systeme", type, texte, date: t, lu: false, cree: new Date().toISOString() });
  const J = (n) => todayBrussels(n);

  for (const e of eleves) {
    const n = e.prenom || "";
    for (const k of [30, 7, 0]) {
      if (e.assurance && e.assurance === J(k)) msg(e.id, "Rappel assurance", k ? `Bonjour ${n}, ton assurance pour le ${club} se termine le ${fd(e.assurance)}. Pense à la renouveler pour continuer à t'entraîner.` : `Bonjour ${n}, ton assurance pour le ${club} se termine aujourd'hui. Merci de la renouveler avant le prochain cours.`);
      if (e.cotisationEcheance && e.cotisationEcheance === J(e.paiement === "mois" && k === 30 ? 7 : k) && !(e.paiement === "mois" && k === 7)) msg(e.id, "Rappel cotisation", k ? `Bonjour ${n}, ta cotisation au ${club} arrive à échéance le ${fd(e.cotisationEcheance)}. Pense à la renouveler.` : `Bonjour ${n}, ta cotisation au ${club} arrive à échéance aujourd'hui. Merci de la renouveler au prochain cours.`);
    }
  }
  const stages = (await db.collection("stages").get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.rappels !== false);
  for (const s of stages) {
    const ad = s.lieu || cfg.adresse || "";
    const waze = ad ? ` Itinéraire : https://waze.com/ul?q=${encodeURIComponent(ad)}&navigate=yes` : "";
    const ins = s.inscrits || [];
    if (s.date === J(30)) eleves.forEach((e) => msg(e.id, "Stage dans 1 mois", `${s.titre} le ${fd(s.date)} · ${s.heure || ""}${s.prix ? " · " + s.prix + " €" : ""}. Inscris-toi dans l'onglet Stages.${waze}`));
    if (s.date === J(7)) eleves.forEach((e) => msg(e.id, "Stage dans 7 jours", ins.includes(e.id) ? `Rappel : ${s.titre} le ${fd(s.date)} · ${s.heure || ""}. À bientôt !${waze}` : `Dernière ligne droite pour t'inscrire à ${s.titre} (${fd(s.date)}).${waze}`));
    if (s.date === J(1)) eleves.filter((e) => ins.includes(e.id)).forEach((e) => msg(e.id, "Stage demain", `${s.titre} demain · ${s.heure || ""}. Pense à ta tenue et à ta gourde.${waze}`));
  }
  await batch.commit();
});
