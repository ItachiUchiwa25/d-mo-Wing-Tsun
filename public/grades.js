// Liste des grades élève, partagée par l'espace prof et l'espace élève.
// Chaque grade a un identifiant fixe (celui noté dans la fiche de l'élève), un nom et les heures à faire avant le passage suivant.
// L'ordre des grades est celui de la liste : renommer, déplacer ou ajouter un grade ne change donc jamais celui d'un élève.
const base = (n) => (!n ? "Débutant" : `${n}${n === 1 ? "er" : "e"} grade élève`);

// Liste de départ, tant que le prof n'a rien changé : les 10e, 11e et 12e grades se passent en deux parties.
// On arrive toujours à un grade par sa 1re partie : l'ancien grade 10 (déjà noté dans des fiches) devient donc la 1re partie. Idem pour 11 et 12.
function depart(heures = {}) {
  const l = [];
  for (let n = 0; n <= 12; n++) {
    const h = Number(heures[n]) || 90;
    if (n < 10) l.push({ id: n, nom: base(n), h });
    else l.push({ id: n, nom: `${base(n)}, 1re partie`, h }, { id: n * 10 + 2, nom: `${base(n)}, 2e partie`, h });
  }
  return l;
}

// Le niveau (0, 1, 2…) sert aux techniques : les deux parties d'un même grade ont le même niveau.
export function listeGrades(club) {
  const src = Array.isArray(club?.grades) && club.grades.length ? club.grades : depart(club?.heures);
  let prec = -1;
  return src.map((g) => {
    const n = g.id === 0 ? 0 : parseInt(g.nom, 10);
    prec = n >= prec && n <= prec + 5 ? n : prec + 1;
    return { id: Number(g.id) || 0, nom: String(g.nom || ""), h: Number(g.h) || 90, niveau: prec };
  });
}
export const trouve = (l, id) => l.find((g) => g.id === (Number(id) || 0));
export const nomGrade = (l, id) => trouve(l, id)?.nom || base(Number(id) || 0);
// Grade suivant dans la liste, ou null si l'élève a le dernier.
export const suivant = (l, id) => { const i = l.findIndex((g) => g.id === (Number(id) || 0)); return i < 0 ? null : l[i + 1] || null; };
// Niveau des techniques à savoir pour le grade suivant (après le dernier grade de la liste : un niveau de plus).
export const niveauVise = (l, id) => suivant(l, id)?.niveau ?? (trouve(l, id)?.niveau ?? (Number(id) || 0)) + 1;
