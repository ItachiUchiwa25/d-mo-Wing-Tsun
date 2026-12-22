// Dessins du lexique, en SVG (nets sur tous les écrans, disponibles hors ligne, clairs ou sombres selon le téléphone).
// Rouge = le geste expliqué, foncé = l'élève, gris = le partenaire.
// Un dessin affiché aux élèves a été validé par le professeur avec sa fiche : pour le changer vraiment, donner une nouvelle clé.
const N = "var(--ink)", G = "var(--dg)", R = "var(--red)";
const line = (pts, c, w) => `<polyline points="${pts.map((p) => p.join()).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
// Flèche de mouvement (courbe si un point de contrôle est donné)
const arrow = (x1, y1, x2, y2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2) => {
  const a = Math.atan2(y2 - cy, x2 - cx), p = (d) => `${(x2 - 9 * Math.cos(a + d)).toFixed(1)},${(y2 - 9 * Math.sin(a + d)).toFixed(1)}`;
  return `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="var(--gold)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="7 6"/><path d="M${p(0.55)}L${x2},${y2}L${p(-0.55)}" fill="none" stroke="var(--gold)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
};
const contact = (x, y) => `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="var(--gold)" stroke-width="3"/>`;
// Main ouverte : paume (x,y), doigts dans la direction a (degrés), pouce du côté t (1 ou -1, 0 = caché)
const hand = (x, y, a, c, t = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-5" y="-5" width="28" height="10" rx="5" fill="${c}"/>${t ? `<path d="M3 0L11 ${10 * t}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>` : ""}</g>`;
const fist = (x, y, c) => `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="6" fill="${c}"/>`;
// Buste de profil. L'élève est à gauche, le partenaire à droite (mêmes coordonnées, en miroir).
const buste = (c) => `<circle cx="46" cy="30" r="17" fill="${c}"/><path d="M34 54Q48 48 62 58L64 160H26L28 66Q29 57 34 54Z" fill="${c}"/>`;
const bras = (coude, main, c) => line([[54, 72], coude, main], `var(--card)`, 17) + line([[54, 72], coude, main], c, 12);
const miroir = (s) => `<g transform="translate(240 0) scale(-1 1)">${s}</g>`;
const duo = (partenaire, eleve) => miroir(buste(G) + partenaire) + buste(N) + eleve;
const poing = (x, y) => bras([88, 82], [x, y], G) + fist(x, y, G);
// Personnage entier : articulations données une par une
const corps = (o, c = N) => `<circle cx="${o.tete[0]}" cy="${o.tete[1]}" r="11" fill="${c}"/>` + line([o.cou, o.bassin], c, 17) + (o.jambes || []).map((j) => line([o.bassin, ...j], c, 9)).join("");
const membre = (pts, c = R) => line(pts, "var(--card)", 12) + line(pts, c, 8);
const sol = '<path d="M14 152H226" stroke="var(--line)" stroke-width="3" stroke-linecap="round"/>';
// Empreinte de pied vue de dessus, avec son numéro
const pied = (x, y, c, n = "", a = 0) => `<g transform="translate(${x} ${y})"><g transform="rotate(${a})"><path d="M-9 -14Q-9 -25 0 -25Q10 -25 9 -12Q7 0 8 14Q8 23 0 23Q-8 23 -7 14Q-6 0 -9 -14Z" fill="${c}"/></g>${n ? `<text x="0" y="5" text-anchor="middle" font-size="15" font-weight="700" fill="var(--card)">${n}</text>` : ""}</g>`;
const mot = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="13" fill="var(--mute)">${t}</text>`;

const D = {
  sao: () => `<g transform="translate(120 82) rotate(-18)">${line([[-96, 0], [-20, 0]], N, 26)}${line([[-26, 0], [36, 0]], R, 24)}<rect x="28" y="-20" width="36" height="40" rx="11" fill="${R}"/>${[[-14, 92], [-5, 98], [4, 95], [13, 86]].map(([y, x]) => line([[56, y], [x, y * 1.35]], R, 8)).join("")}${line([[38, -14], [58, -34]], R, 9)}</g>`,
  siunimtao: () => sol + corps({ tete: [104, 24], cou: [104, 48], bassin: [104, 92], jambes: [[[84, 118], [78, 148]], [[124, 118], [130, 148]]] }) + line([[78, 148], [87, 150]], N, 8) + line([[130, 148], [121, 150]], N, 8) + membre([[100, 52], [82, 70], [98, 80]], N) + fist(100, 80, N) + membre([[106, 52], [128, 80], [156, 64]]) + hand(156, 64, -20, R, -1),
  chumkiu: () => sol + corps({ tete: [104, 24], cou: [104, 48], bassin: [102, 92], jambes: [[[82, 118], [74, 148]], [[126, 116], [136, 148]]] }) + membre([[104, 48], [134, 52], [164, 42]]) + hand(164, 42, -15, R) + membre([[102, 56], [126, 82], [156, 74]]) + hand(156, 74, -12, R) + arrow(60, 136, 152, 136, 106, 172),
  biujee: () => sol + corps({ tete: [92, 24], cou: [92, 48], bassin: [90, 92], jambes: [[[74, 118], [66, 148]], [[108, 118], [114, 148]]] }) + membre([[92, 50], [76, 70], [92, 76]], N) + fist(94, 74, N) + membre([[94, 48], [126, 42], [154, 34]]) + hand(154, 34, -14, R) + arrow(186, 26, 220, 17),
  chisao: () => duo(bras([82, 100], [116, 80], G) + hand(116, 80, -10, G), bras([82, 100], [116, 80], R) + hand(116, 76, -30, R) + contact(120, 80)),
  danchisao: () => duo(bras([82, 104], [112, 84], G) + hand(112, 84, 10, G), bras([82, 104], [116, 88], R) + hand(118, 86, -25, R, -1) + arrow(90, 62, 150, 62, 120, 40)),
  poonsao: () => duo(bras([84, 62], [116, 88], G) + bras([80, 112], [112, 104], G) + hand(112, 104, 0, G), bras([84, 62], [116, 88], R) + hand(116, 88, 40, R) + bras([80, 112], [112, 108], R) + hand(112, 108, -15, R)) + arrow(98, 46, 142, 46, 120, 26) + arrow(142, 134, 98, 134, 120, 154),
  luksao: () => duo(bras([82, 66], [112, 86], G) + hand(112, 86, 30, G), bras([84, 104], [116, 96], R) + hand(116, 96, -15, R) + bras([92, 66], [134, 58], R) + fist(138, 58, R)) + arrow(96, 38, 156, 38),
  tansao: () => duo(poing(136, 66), bras([80, 104], [112, 78], R) + hand(114, 76, -22, R, -1)) + arrow(84, 128, 124, 104),
  bongsao: () => duo(poing(136, 72), bras([88, 56], [122, 88], R) + hand(122, 88, 62, R)) + arrow(78, 38, 116, 42, 98, 26),
  fooksao: () => duo(bras([84, 108], [118, 90], G) + hand(118, 90, -12, G), bras([80, 98], [112, 70], R) + hand(114, 70, 58, R)) + arrow(120, 38, 122, 58),
  paksao: () => duo(poing(134, 70), bras([80, 102], [108, 82], R) + hand(110, 82, -82, R, 1)) + arrow(74, 128, 116, 112),
  lapsao: () => duo(poing(128, 80), bras([92, 60], [148, 48], N) + fist(154, 47, N) + bras([74, 108], [106, 86], R) + `<rect x="100" y="72" width="17" height="24" rx="7" fill="${R}"/>`) + arrow(118, 112, 84, 134),
  bilsao: () => duo(poing(130, 86), bras([90, 68], [130, 52], R) + hand(132, 51, -20, R)) + arrow(92, 40, 140, 22),
  fallingstep: () => sol + `<g opacity=".3">${corps({ tete: [66, 30], cou: [66, 52], bassin: [64, 94], jambes: [[[56, 120], [52, 148]], [[74, 120], [76, 148]]] })}</g>` + corps({ tete: [138, 34], cou: [132, 56], bassin: [118, 98], jambes: [[[98, 122], [78, 146]], [[146, 118], [152, 148]]] }) + membre([[134, 58], [158, 62], [182, 56]]) + fist(186, 55, R) + arrow(84, 60, 108, 92, 102, 66) + arrow(168, 118, 172, 146),
  pasarriere: () => mot(120, 16, "devant") + pied(98, 52, N, "", 0) + pied(140, 78, N) + pied(150, 132, R, "1", 0) + arrow(94, 82, 136, 130, 94, 118) + arrow(200, 50, 200, 132) + mot(38, 84, "tu recules"),
  pasavant: () => mot(120, 16, "devant") + pied(108, 92, N) + pied(144, 126, N) + pied(78, 52, R, "1", 0) + arrow(142, 96, 94, 42, 138, 46) + arrow(200, 132, 200, 50) + mot(38, 112, "tu avances"),
  coupsdepied: () => sol + corps({ tete: [186, 24], cou: [186, 48], bassin: [186, 90], jambes: [[[176, 118], [172, 148]], [[196, 118], [200, 148]]] }, G) + corps({ tete: [78, 26], cou: [82, 50], bassin: [88, 92], jambes: [[[84, 120], [80, 148]]] }) + membre([[84, 52], [106, 70], [122, 56]], N) + membre([[90, 92], [124, 100], [160, 118]]) + line([[160, 118], [165, 106]], R, 9) + arrow(104, 124, 144, 134),
  baton: () => sol + corps({ tete: [70, 40], cou: [70, 62], bassin: [68, 102], jambes: [[[42, 116], [38, 148]], [[98, 114], [104, 148]]] }) + line([[20, 82], [226, 62]], R, 6) + membre([[66, 64], [48, 84], [40, 80]], N) + dot(40, 80, 6, N) + membre([[74, 64], [94, 82], [108, 74]], N) + dot(108, 73, 6, N) + arrow(170, 46, 222, 40),
  couteaux: () => { const lame = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M8 -6H48Q58 -4 62 7H8Z" fill="${R}"/><path d="M8 -9V10M8 10H-9" stroke="${R}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-9 0H8" stroke="${N}" stroke-width="8" stroke-linecap="round"/></g>`; return sol + corps({ tete: [94, 26], cou: [94, 50], bassin: [92, 94], jambes: [[[74, 120], [68, 148]], [[112, 118], [118, 148]]] }) + membre([[92, 54], [112, 86], [132, 88]], N) + lame(138, 88, -8) + membre([[96, 52], [122, 60], [142, 46]], N) + lame(148, 44, -28); },
};
export const aDessin = (id) => Object.hasOwn(D, id);
export const dessin = (id, titre = "") => aDessin(id) ? `<svg class="ldes" viewBox="0 0 240 160" role="img" aria-label="Dessin : ${titre}">${D[id]()}</svg>` : "";
