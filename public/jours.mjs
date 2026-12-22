// Jours de cours du club : calculs partagés par l'appli et par scripts/notify (GitHub Actions). Dates au format AAAA-MM-JJ, sans heure ni fuseau.
// config/club : jours = jours habituels, annules = dates « pas de cours », raisons = { date: "Congé" }, ajouts = { date: { de, a } } = cours en plus.
export const plusJours = (date, n) => new Date(Date.parse(date + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
const jourSem = (date) => new Date(date + "T12:00Z").getUTCDay();

// Le cours est-il un cours en plus (hors jours habituels) ?
export const enPlus = (club, date) => !!club?.ajouts?.[date];
export const estBloque = (club, date) => (club?.annules || []).includes(date);
// Y a-t-il cours à cette date, bloquée ou non ? formule "j1"/"j4" = seulement ce jour-là, sans les cours en plus.
export function jourPrevu(club, date, formule = "2") {
  const jours = club?.jours?.length ? club.jours : [1, 4], jour = jourSem(date);
  const fixe = formule[0] === "j" ? Number(formule.slice(1)) : null;
  if (jours.includes(fixe)) return jour === fixe;
  return jours.includes(jour) || enPlus(club, date);
}
// Premier cours non bloqué à partir de cette date (comprise)
export function coursDepuis(club, date, formule = "2") {
  for (let i = 0; i < 200; i++) { const d = plusJours(date, i); if (jourPrevu(club, d, formule) && !estBloque(club, d)) return d; }
  return null;
}

// Relance après une longue pause : 7 jours bloqués d'affilée ou plus. Elle part le premier lundi non bloqué après la fin.
export const PAUSE_MIN = 7;
export function relances(annules = []) {
  const l = [...new Set(annules)].sort(), bloque = new Set(l), out = new Set();
  let n = 0;
  for (const d of l) {
    n = bloque.has(plusJours(d, -1)) ? n + 1 : 1;
    if (n < PAUSE_MIN || bloque.has(plusJours(d, 1))) continue; // trop court, ou la pause continue
    let x = plusJours(d, 1);
    while (jourSem(x) !== 1 || bloque.has(x)) x = plusJours(x, 1);
    out.add(x);
  }
  return [...out];
}
