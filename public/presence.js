// « Je viens / Je ne viens pas » au prochain cours, partagé par l'espace prof et l'espace élève.
// La réponse est notée dans la fiche : eleves.reponse = { date, vient, maj }. Seul le prochain cours compte : une nouvelle réponse remplace l'ancienne.
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const FIN = 22; // après 22h, le cours du jour est passé

// Date du prochain cours du club, sans les jours « pas de cours » (config/club.annules). formule "j1"/"j4" = seulement ce jour-là.
export function prochainCours(club, formule = "2") {
  const jours = club?.jours?.length ? club.jours : [1, 4], annules = club?.annules || [];
  const fixe = formule[0] === "j" ? Number(formule.slice(1)) : null, ok = jours.includes(fixe) ? [fixe] : jours;
  const now = new Date();
  for (let i = now.getHours() >= FIN ? 1 : 0; i < 60; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (ok.includes(d.getDay()) && !annules.includes(iso(d))) return iso(d);
  }
  return null;
}
// true = vient, false = ne vient pas, null = pas encore répondu pour cette date
export const reponse = (e, date) => (date && e?.reponse?.date === date ? !!e.reponse.vient : null);
