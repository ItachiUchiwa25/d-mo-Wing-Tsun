// Jours de cours du club et « Je viens / Je ne viens pas » au prochain cours, partagés par l'espace prof et l'espace élève.
// config/club : jours = jours habituels, annules = dates « pas de cours », raisons = { date: "Congé" }, ajouts = { date: { de, a } } = cours en plus.
// La réponse est notée dans la fiche : eleves.reponse = { date, vient, maj }. Seul le prochain cours compte : une nouvelle réponse remplace l'ancienne.
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const FIN = 22; // après 22h, le cours du jour est passé

// Le cours est-il un cours en plus (hors jours habituels) ?
export const enPlus = (club, date) => !!club?.ajouts?.[date];
// Y a-t-il cours à cette date, bloquée ou non ? formule "j1"/"j4" = seulement ce jour-là, sans les cours en plus.
export function jourPrevu(club, date, formule = "2") {
  const jours = club?.jours?.length ? club.jours : [1, 4], jour = new Date(date + "T12:00").getDay();
  const fixe = formule[0] === "j" ? Number(formule.slice(1)) : null;
  if (jours.includes(fixe)) return jour === fixe;
  return jours.includes(jour) || enPlus(club, date);
}
export const estBloque = (club, date) => (club?.annules || []).includes(date);

// Date du prochain cours du club, sans les jours « pas de cours ».
export function prochainCours(club, formule = "2") {
  const now = new Date();
  for (let i = now.getHours() >= FIN ? 1 : 0; i < 200; i++) {
    const d = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    if (jourPrevu(club, d, formule) && !estBloque(club, d)) return d;
  }
  return null;
}
// true = vient, false = ne vient pas, null = pas encore répondu pour cette date
export const reponse = (e, date) => (date && e?.reponse?.date === date ? !!e.reponse.vient : null);
