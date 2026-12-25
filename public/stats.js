// « Ma progression » de l'élève : ce qu'il travaille le plus, techniques, heures par mois, présences et totaux.
// Tout est calculé à partir de suivi.seances, recopié dans sa fiche par l'appli prof :
// [{d: date, s: "P" | "E" | "A", h: heures, t: [techniques], m: {catégorie: minutes}}], du plus ancien au plus récent.
import { plusJours } from "./jours.mjs";

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const PERIODES = [[30, "1 mois", "Sur le dernier mois"], [90, "3 mois", "Sur les 3 derniers mois"], [0, "Depuis le début", "Depuis tes premiers cours notés"]];
const LONGTEMPS = 28; // jours sans avoir vu une technique
const DEMANDE = 14; // jours pendant lesquels le bouton reste sur « Demandé »

const nb = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
const jourSem = (d) => JOURS[new Date(d + "T12:00Z").getUTCDay()];
const ecart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const ilya = (d, auj) => {
  const j = ecart(d, auj);
  return j < 1 ? "aujourd'hui" : j === 1 ? "hier" : j < 14 ? `il y a ${j} jours` : j < 60 ? `il y a ${Math.round(j / 7)} semaines` : `il y a ${Math.round(j / 30)} mois`;
};
export const texteDemande = (nom) => `J'aimerais revoir : ${nom}`;

// Pourcentages entiers dont la somme fait toujours 100 (les plus grands restes sont arrondis vers le haut).
function parts(l) {
  const tot = l.reduce((a, b) => a + b, 0), ex = l.map((v) => (v / tot) * 100), out = ex.map(Math.floor);
  ex.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - out.reduce((a, b) => a + b, 0)).forEach(([, i]) => out[i]++);
  return out;
}

/* ---------- Heures vers le prochain grade ---------- */
// add = heures du prochain stage (cases rayées), comptées quand Seb valide la présence.
export function carteHeures({ esc, heures, cible, add, actuel, suivant, duree }) {
  const reste = Math.max(0, cible - heures), CASES = 18, pas = cible / CASES, h = duree / 60 || 2;
  const plein = (x, i) => Math.max(0, Math.min(1, (x - i * pas) / pas)) * 100;
  return `<section class="heros"><p class="act">${esc(actuel)}</p><div class="hn"><p class="num">${nb(heures)}<small> h</small></p><p>sur ${nb(cible)} h${suivant ? ` vers le<br><b>${esc(suivant)}</b>` : ""}</p></div>
  <div class="cases" role="img" aria-label="${nb(heures)} h sur ${nb(cible)} h${add ? `, ${nb(add)} h de stage en attente` : ""}">${Array.from({ length: CASES }, (_, i) => `<i><s style="width:${plein(heures + add, i)}%"></s><b style="width:${plein(heures, i)}%"></b></i>`).join("")}</div>
  <p>${reste ? `Encore ${nb(reste)} h : ${Math.ceil(reste / h)} cours${add && reste > add ? `, ou ${Math.ceil((reste - add) / h)} cours et un stage` : ""}.` : "<b>Tu as tes heures : tu peux passer ton grade !</b>"}</p></section>`;
}

/* ---------- Ce que tu travailles le plus + top 5 ---------- */
export function carteTravail({ esc, seances, techs, cnom, per, sel, auj }) {
  const debut = per ? plusJours(auj, -per) : "", vus = seances.filter((x) => x.s === "P" && x.d >= debut);
  const seg = `<div class="seg">${PERIODES.map(([v, l]) => `<button type="button" data-per="${v}" aria-pressed="${v === per}">${l}</button>`).join("")}</div>`;
  const min = {}, fois = {};
  vus.forEach((x) => { Object.entries(x.m || {}).forEach(([c, v]) => (min[c] = (min[c] || 0) + v)); (x.t || []).forEach((id) => (fois[id] = (fois[id] || 0) + 1)); });
  let k = Object.entries(min).filter(([, v]) => v > 0).map(([c, v]) => ({ id: c, nom: cnom(c), v, cats: [c] })).sort((a, b) => b.v - a.v);
  const top = Object.entries(fois).filter(([id]) => techs[id]).sort((a, b) => b[1] - a[1] || techs[a[0]].nom.localeCompare(techs[b[0]].nom)).slice(0, 5);
  const vide = '<p class="mute">Pas encore de contenu de cours noté sur cette période. Tes statistiques se remplissent quand Seb note ce qui a été travaillé.</p>';
  if (!k.length) return `<section class="st"><h3>Ce que tu travailles le plus</h3>${seg}${vide}</section>`;
  // Six cases au maximum pour rester lisible sur un téléphone.
  const fin = k.slice(5);
  if (fin.length > 1) k = [...k.slice(0, 5), { id: "*", nom: "Autres", v: fin.reduce((a, x) => a + x.v, 0), cats: fin.flatMap((x) => x.cats) }];
  const tot = k.reduce((a, x) => a + x.v, 0), pc = parts(k.map((x) => x.v));
  k.forEach((x, i) => { x.pc = pc[i]; x.i = i; });
  const cur = k.find((x) => x.id === sel) || k[0];
  const caseH = (x) => `<button type="button" class="k${Math.min(x.i, 3)}" data-cat="${esc(x.id)}" aria-pressed="${x === cur}"><span>${esc(x.nom)}</span><b>${x.pc || "&lt; 1"} %</b></button>`;
  // Surfaces proportionnelles : la 1re à gauche, les 2e et 3e empilées à droite, les autres en dessous.
  const boite = (l, cl, html) => `<div class="${cl}" style="flex:${(l.reduce((a, x) => a + x.v, 0) / tot) * 100} 1 0">${html}</div>`;
  const [a, ...r] = k, droite = r.slice(0, 2), bas = r.slice(2);
  const carte = `<div class="carte">${boite([a, ...droite], "", boite([a], "", caseH(a)) + (droite.length ? boite(droite, "col", droite.map((x) => boite([x], "", caseH(x))).join("")) : ""))}${bas.length ? boite(bas, "bas", bas.map((x) => boite([x], "", caseH(x))).join("")) : ""}</div>`;
  const dern = {};
  seances.forEach((x) => x.s === "P" && (x.t || []).forEach((id) => (dern[id] = x.d)));
  const det = Object.entries(fois).filter(([id]) => cur.cats.includes(techs[id]?.categorie)).sort((p, q) => q[1] - p[1]);
  return `<section class="st"><h3>${esc(a.nom)} : ce que tu travailles le plus</h3><p class="mute">Touche une case pour voir le détail.</p>${seg}${carte}
  <div class="det"><div class="li"><h4>${esc(cur.nom)}</h4><span>${nb(cur.v / 60)} h sur ${nb(tot / 60)} h notées</span></div>${det.length ? `<ul>${det.map(([id, n]) => `<li class="li"><b>${esc(techs[id].nom)}</b><span>${n} fois, ${ilya(dern[id], auj)}</span></li>`).join("")}</ul>` : '<p class="small mute">Seb n\'a pas noté de technique précise ici.</p>'}</div></section>
  ${top.length ? `<section class="st"><h3>${top.length > 1 ? `Tes ${top.length} techniques les plus vues` : "Ta technique la plus vue"}</h3><p class="mute">${PERIODES.find(([v]) => v === per)[2]}</p><ol class="top">${top.map(([id, n], i) => `<li><span class="rg">${i + 1}</span><b>${esc(techs[id].nom)}</b><span class="nb">${n} <small>fois</small></span><div class="pts" aria-hidden="true">${"<i></i>".repeat(Math.min(n, 60))}</div></li>`).join("")}</ol></section>` : ""}`;
}

/* ---------- Pas vu depuis longtemps ---------- */
export function carteOublis({ esc, seances, techs, msgs, auj }) {
  const dern = {};
  seances.forEach((x) => x.s === "P" && (x.t || []).forEach((id) => (dern[id] = x.d)));
  const l = Object.entries(dern).filter(([id, d]) => techs[id] && !techs[id].retiree && ecart(d, auj) >= LONGTEMPS).sort((a, b) => (a[1] < b[1] ? -1 : 1)).slice(0, 4);
  if (!l.length) return "";
  const fait = (nom) => Object.values(msgs).some((m) => m.de === "eleve" && m.texte === texteDemande(nom) && ecart(m.date, auj) < DEMANDE);
  return `<section class="st"><h3>Pas vu depuis longtemps</h3><p class="mute">Envie d'en revoir une ? Demande-la à Seb en un toucher.</p><ul class="oubli">${l.map(([id, d]) => `<li><div><b>${esc(techs[id].nom)}</b><small>Vu ${ilya(d, auj)}</small></div>${fait(techs[id].nom) ? '<button type="button" disabled>Demandé ✓</button>' : `<button type="button" data-revoir="${esc(id)}">Demander à Seb</button>`}</li>`).join("")}</ul></section>`;
}

/* ---------- Heures mois par mois ---------- */
// stages = [{date, h}] : stages où Seb a validé la présence.
export function carteMois({ seances, stages, auj }) {
  const [a, m] = auj.split("-").map(Number);
  const l = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(a, m - 6 + i, 1)); return { k: d.toISOString().slice(0, 7), n: MOIS[d.getUTCMonth()], c: 0, s: 0 }; });
  const add = (date, champ, h) => { const x = l.find((y) => y.k === date.slice(0, 7)); if (x) x[champ] += h; };
  seances.forEach((x) => x.s === "P" && add(x.d, "c", Number(x.h) || 0));
  stages.forEach((x) => add(x.date, "s", x.h));
  while (l.length > 1 && !(l[0].c + l[0].s)) l.shift();
  const max = Math.max(...l.map((x) => x.c + x.s));
  if (!max) return "";
  return `<section class="st"><h3>Tes heures mois par mois</h3><div class="mois">${l.map((x) => `<div><b>${nb(x.c + x.s)} h</b>${x.s ? `<i class="sg" style="height:${(x.s / max) * 150}px"></i>` : ""}${x.c ? `<i style="height:${(x.c / max) * 150}px"></i>` : ""}</div>`).join("")}</div><div class="axe">${l.map((x) => `<span>${x.n}</span>`).join("")}</div>
  <p class="leg"><span><i></i>Cours</span><span><i class="sg"></i>Stage</span></p></section>`;
}

/* ---------- Présences ---------- */
export function cartePresences({ esc, seances, techs, jour, auj, horaire }) {
  const debut = plusJours(auj, -90), l = seances.filter((x) => x.d >= debut), pied = `<p class="small mute">Cours : ${esc(horaire)}</p>`;
  if (!l.length) return `<section class="st"><h3>Tes présences</h3><p class="mute">Aucun cours sur les 3 derniers mois.</p>${pied}</section>`;
  const p = l.filter((x) => x.s === "P").length, inv = [...seances].reverse(), nonP = inv.findIndex((x) => x.s !== "P"), suite = nonP < 0 ? inv.length : nonP;
  const mois = [...new Set(l.map((x) => x.d.slice(0, 7)))], MOT = { P: "présent", E: "excusé", A: "absent" };
  const x = l.find((y) => y.d === jour) || l[l.length - 1], tl = (x.t || []).map((id) => techs[id]?.nom).filter(Boolean);
  const dj = (d) => `${jourSem(d)} ${Number(d.slice(8))} ${MOIS[Number(d.slice(5, 7)) - 1]}`;
  return `<section class="st"><h3>Présent à ${p} cours sur ${l.length}</h3><p class="mute">Sur 3 mois${suite > 1 ? `, dont les ${suite} derniers de suite` : ""}. Touche un jour pour voir le cours.</p>
  <div class="pres">${mois.map((m) => `<span>${MOIS[Number(m.slice(5)) - 1]}</span><div>${l.filter((y) => y.d.startsWith(m)).map((y) => `<button type="button" class="${y.s}" data-jour="${y.d}" aria-pressed="${y === x}" aria-label="${dj(y.d)}, ${MOT[y.s]}">${Number(y.d.slice(8))}</button>`).join("")}</div>`).join("")}</div>
  <p class="leg"><span><i class="P"></i>Présent</span><span><i class="E"></i>Excusé</span><span><i class="A"></i>Absent</span></p>
  <p class="det"><b>${dj(x.d)}, ${MOT[x.s]}</b>${x.s === "P" ? `<br>${tl.length ? tl.map(esc).join(", ") : "Techniques pas notées."}` : ""}</p>${pied}</section>`;
}

/* ---------- Totaux ---------- */
export function carteTotaux({ total, avant, seances, stages }) {
  const p = seances.filter((x) => x.s === "P"), v = new Set(p.flatMap((x) => x.t || [])).size;
  const l = [[`${nb(total)} h`, "de pratique"], [p.length, avant ? "cours depuis l'appli" : "cours suivis"], [stages.length, stages.length > 1 ? "stages" : "stage"], [v, v > 1 ? "techniques vues" : "technique vue"]];
  return `<section class="heros tot"><h3>Au total</h3><div>${l.map(([n, t]) => `<p><b class="num">${n}</b>${t}</p>`).join("")}</div></section>`;
}
