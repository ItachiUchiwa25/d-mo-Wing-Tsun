// Lexique illustré : relecture par le professeur, puis affichage chez l'élève.
// Base : lexique/{id} = { titre, sens, texte, cat, dessin, statut: "valide" | "retire", maj }. Une fiche absente de la base est « à relire ».
import { dessin, aDessin } from "./lexique-dessins.js";
const CATS = ["Pour commencer", "Formes", "Mouvements de bras", "Chi Sao", "Déplacements", "Jambes et armes"];

/* ---------- Élève : seulement les fiches validées (la règle de la base l'impose aussi) ---------- */
export function lexiqueEleve(api, render) {
  const { esc } = api, ouvertes = new Set();
  let L = {};
  const lien = () => { const a = document.querySelector('nav a[href="#lexique"]'); if (a) a.hidden = !Object.keys(L).length; };
  lien();
  api.watch("lexique", (o) => { L = o; lien(); render(); }, api.query("lexique", "statut", "valide"));
  document.addEventListener("toggle", (ev) => { const id = ev.target.dataset?.lex; if (id) ev.target.open ? ouvertes.add(id) : ouvertes.delete(id); }, true);
  return () => {
    const l = Object.values(L).sort((a, b) => a.titre.localeCompare(b.titre));
    const fiche = (f) => { const d = f.dessin ? dessin(f.id, esc(f.titre)) : "";
      return `<details class="card lex" data-lex="${esc(f.id)}" ${ouvertes.has(f.id) ? "open" : ""}><summary>${d ? `<span class="lmini" aria-hidden="true">${d}</span>` : ""}<span><b>${esc(f.titre)}</b>${f.sens ? `<br><span class="small mute">${esc(f.sens)}</span>` : ""}</span></summary>${d}<p>${esc(f.texte)}</p></details>`; };
    return `<div class="bar"><h2>Lexique</h2></div>${l.length ? CATS.map((c) => { const x = l.filter((f) => f.cat === c); return x.length ? `<h3 class="lcat">${esc(c)}</h3><div class="llist">${x.map(fiche).join("")}</div>` : ""; }).join("") : '<p class="empty">Le lexique arrive bientôt.</p>'}`;
  };
}

/* ---------- Professeur : une fiche à la fois, un toucher pour valider ---------- */
// ui = { V, A, openM, closeM, head, fv, schedule, toast } fourni par prof.js
export function lexiqueProf(api, { V, A, openM, closeM, head, fv, schedule, toast }) {
  const { esc } = api, plusTard = new Set();
  let L = {}, F = [], pret = false;
  import("./lexique-fiches.js").then((m) => { F = m.FICHES; schedule(); }).catch(() => {});
  api.watch("lexique", (o, cache) => { L = o; if (!cache) pret = true; schedule(); });
  const base = (id) => F.find((f) => f.id === id);
  const voir = (id) => ({ ...base(id), dessin: aDessin(id), ...L[id] });
  const aRelire = () => F.filter((f) => !L[f.id]);
  const poser = (id, o, statut) => { const f = { ...voir(id), ...o }; api.set("lexique", id, { titre: f.titre, sens: f.sens, texte: f.texte, cat: f.cat, dessin: !!f.dessin, statut, maj: new Date().toISOString() }); };
  const redessine = () => { V.lexique && location.hash === "#lexique" && (document.getElementById("main").innerHTML = V.lexique()); };

  V.lexique = () => {
    if (!F.length || (!pret && !Object.keys(L).length && navigator.onLine)) return '<h2>Lexique</h2><p class="empty">Chargement…</p>';
    const reste = aRelire(), f = reste.find((x) => !plusTard.has(x.id)) || reste[0], fait = F.length - reste.length;
    const vus = F.filter((x) => L[x.id]).map((x) => voir(x.id));
    return `<div class="lrel"><div class="bar"><h2>Lexique des élèves</h2></div>
    ${f ? `<p class="small mute">Les élèves ne voient que les fiches validées par Seb.</p>
    <div class="pr g" role="img" aria-label="${fait} fiches relues sur ${F.length}"><i style="width:${(fait / F.length) * 100}%"></i></div><p class="small">${reste.length} fiche${reste.length > 1 ? "s" : ""} à relire sur ${F.length}</p>
    <article class="card lfiche">${dessin(f.id, esc(f.titre))}<h3>${esc(f.titre)}</h3>${f.sens ? `<p class="mute">${esc(f.sens)}</p>` : ""}<p>${esc(f.texte)}</p>
    ${f.doute ? `<p class="note small"><b>À vérifier surtout :</b> ${esc(f.doute)}.</p>` : ""}
    <button type="button" class="p hbtn" data-a="lexOk" data-id="${f.id}">✓ C'est bon, montrer aux élèves</button>
    <div class="lbtns"><button type="button" data-a="lexEdit" data-id="${f.id}">Corriger</button><button type="button" data-a="lexNon" data-id="${f.id}">Ne pas montrer</button></div>
    ${reste.length > 1 ? `<button type="button" class="x" data-a="lexPlus" data-id="${f.id}">Plus tard, fiche suivante</button>` : ""}</article>` : '<p class="note"><b>Tout est relu, merci !</b> Touchez une fiche pour la corriger ou la retirer.</p>'}
    ${vus.length ? `<h3 class="lcat">Déjà relues</h3><div class="glist">${vus.map((x) => `<button type="button" data-a="lexEdit" data-id="${x.id}"><span><b>${esc(x.titre)}</b></span><span class="small ${x.statut === "valide" ? "ok" : "mute"}">${x.statut === "valide" ? "Visible" : "Pas montrée"} ›</span></button>`).join("")}</div>` : ""}</div>`;
  };
  // Fiche suivante : on remonte en haut, et un double toucher ne doit pas valider une fiche que Seb n'a pas lue.
  let dernier = 0;
  const suite = () => { dernier = Date.now(); scrollTo(0, 0); };
  const tropVite = () => Date.now() - dernier < 600;
  Object.assign(A, {
    lexVoir: () => { location.hash = "lexique"; },
    lexOk: (d) => { if (tropVite()) return; suite(); poser(d.id, {}, "valide"); toast(`${base(d.id).titre} : visible pour les élèves`); },
    lexNon: (d) => { if (tropVite()) return; suite(); poser(d.id, {}, "retire"); closeM(); toast(`${base(d.id).titre} : pas montrée aux élèves`); },
    lexPlus: (d) => { if (aRelire().every((f) => f.id === d.id || plusTard.has(f.id))) plusTard.clear(); plusTard.add(d.id); suite(); redessine(); },
    lexEdit: (d) => { const f = voir(d.id), vu = L[d.id]?.statut === "valide";
      openM(`<form method="dialog">${head(esc(f.titre))}<div class="mb">
      <label>Nom<input id="l_titre" value="${esc(f.titre)}"></label><label>Ce que ça veut dire<input id="l_sens" value="${esc(f.sens)}"></label>
      <label>Explication<textarea id="l_texte" rows="7">${esc(f.texte)}</textarea></label>
      ${aDessin(d.id) ? `${dessin(d.id, esc(f.titre))}<label class="lcase"><input type="checkbox" id="l_des" ${f.dessin ? "checked" : ""}> Montrer ce dessin aux élèves</label>` : ""}</div>
      <div class="mf">${vu ? `<button type="button" data-a="lexNon" data-id="${d.id}">Ne plus montrer</button>` : ""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button type="button" class="p" data-a="lexSave" data-id="${d.id}">${vu ? "Enregistrer" : "Montrer aux élèves"}</button></div></form>`, { t: "lex", id: d.id }); },
    lexSave: (d) => { const titre = fv("l_titre"), texte = fv("l_texte"); if (!titre || !texte) { toast("Le nom et l'explication sont obligatoires"); return; }
      poser(d.id, { titre, sens: fv("l_sens"), texte, dessin: !!document.getElementById("l_des")?.checked }, "valide"); closeM(); toast(`${titre} : visible pour les élèves`); },
  });
  // Encart de l'Accueil, tant qu'il reste des fiches à relire
  return () => { const n = F.length && pret ? aRelire().length : 0; return n ? `<a href="#lexique" class="card hcard al" style="color:inherit;text-decoration:none">📖 Lexique des élèves : <b>${n}</b> fiche${n > 1 ? "s" : ""} à relire par Seb</a>` : ""; };
}
