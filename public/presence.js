// « Je viens / Je ne viens pas » au prochain cours, partagé par l'espace prof et l'espace élève.
// La réponse est notée dans la fiche : eleves.reponse = { date, vient, maj }. Seul le prochain cours compte : une nouvelle réponse remplace l'ancienne.
import { coursDepuis, plusJours } from "./jours.mjs";
const pad = (n) => String(n).padStart(2, "0");
const FIN = 22; // après 22h, le cours du jour est passé

// Date du prochain cours du club, sans les jours « pas de cours ».
export function prochainCours(club, formule = "2") {
  const now = new Date(), t = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return coursDepuis(club, now.getHours() >= FIN ? plusJours(t, 1) : t, formule);
}
// true = vient, false = ne vient pas, null = pas encore répondu pour cette date
export const reponse = (e, date) => (date && e?.reponse?.date === date ? !!e.reponse.vient : null);
