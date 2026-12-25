// Cours privés (collection « prives ») : l'élève demande sans date, Seb propose un moment ou refuse, l'élève confirme.
// etat : attente (Seb doit répondre) → propose (l'élève doit répondre) → accepte, ou refuse / annule (par Seb). L'élève qui annule supprime sa demande.
export const DUREES = [[60, "1 h"], [90, "1 h 30"], [120, "2 h"]];
// Une proposition dont la date est passée sans réponse redevient une demande en attente.
export const etatPrive = (p, today) => (p.etat === "propose" && p.date < today ? "attente" : p.etat);
export function quandPrive(p) {
  const [y, m, d] = p.date.split("-").map(Number), [h, mn] = p.heure.split(":").map(Number), f = h * 60 + mn + (Number(p.duree) || 60);
  const jour = new Intl.DateTimeFormat("fr-BE", { weekday: "long", day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
  return `${jour}, de ${p.heure.replace(":", "h")} à ${String(Math.floor(f / 60) % 24).padStart(2, "0")}h${String(f % 60).padStart(2, "0")}`;
}
