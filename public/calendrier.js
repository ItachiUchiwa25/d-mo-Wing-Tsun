// Page « Cours & appel » du professeur : une semaine à la fois, du lundi au samedi (le dimanche s'ajoute s'il s'y passe quelque chose).
// Les stages viennent de l'onglet Stages. Les dates bloquées et les cours en plus sont dans config/club (voir presence.js).
import { jourPrevu, estBloque, enPlus, relances, PAUSE_MIN, SALLES, CHEZ, nomLieu, ETAGES, ETAGES_COURTS, salle, salleHabituelle } from "./jours.mjs";

const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const RAISONS = ["Congé", "Jour férié", "Salle fermée"];
const h = (t) => String(t || "").replace(":", "h"); // 20:00 → 20h00

export function calendrier(p) {
  const { S, vals, cfg, save, del, esc, nom, openM, closeM, head, fv, toast, render, today, addDays, wk, dow, fds, pd } = p;
  let sem = null, raison = RAISONS[0];

  const heure = (d) => { const a = cfg().ajouts?.[d]; return a ? `${h(a.de)} – ${h(a.a)}` : (cfg().horaire || "").match(/\d{1,2}h\d{0,2}\s*[–-]\s*\d{1,2}h\d{0,2}/)?.[0] || ""; };
  // Durée en minutes d'un cours en plus, sinon la durée habituelle : elle sert au calcul des heures vers le grade.
  const duree = (d) => { const a = cfg().ajouts?.[d], m = (t) => { const [x, y] = t.split(":").map(Number); return x * 60 + y; }; return a ? m(a.a) - m(a.de) : Number(cfg().duree) || 120; };
  const listeThemes = (c) => Object.entries(c?.themes || {}).filter(([, v]) => v > 0).map(([k, v]) => [p.cnom(k), v]).sort((a, b) => b[1] - a[1]);
  const qui = (c, s) => Object.entries(c.presences || {}).filter(([, x]) => x === s).map(([id]) => S.eleves[id]).filter(Boolean).map(nom).sort((a, b) => a.localeCompare(b));
  const faits = () => vals("cours").filter((c) => c.statut === "fait").sort((a, b) => (a.date < b.date ? -1 : 1));
  const dernierAvant = (d) => faits().filter((c) => c.date < d).pop();
  // Prochain cours non bloqué et encore sans séance, après cette date
  const libreApres = (d) => { for (let i = 1; i < 200; i++) { const x = addDays(d, i); if (jourPrevu(cfg(), x) && !estBloque(cfg(), x) && !vals("cours").some((c) => c.date === x)) return x; } return null; };

  async function saveCfg(o) {
    if (!S.config.club && !p.pret()) { toast("Réglages pas encore chargés, réessayez dans un instant"); return false; }
    await save("config", { ...(S.config.club || {}), id: "club", ...o });
    return true;
  }
  const sans = (o, d) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k !== d));
  const debloque = (d) => ({ annules: (cfg().annules || []).filter((x) => x !== d), raisons: sans(cfg().raisons, d) });

  function jour(d) {
    const cours = vals("cours").filter((c) => c.date === d), stages = vals("stages").filter((s) => s.date === d), c = cours.find((x) => x.statut === "fait") || cours[0];
    const bloque = estBloque(cfg(), d), fait = c?.statut === "fait", prevu = !bloque && (jourPrevu(cfg(), d) || !!c), debut = faits()[0]?.date;
    return { d, c, stages, bloque, fait, prevu, pret: listeThemes(c).length > 0 || (c?.techniques || []).length > 0,
      aFaire: prevu && !fait && (d === today() || (d < today() && !!debut && d >= debut)) };
  }

  function semaine() {
    const l = [0, 1, 2, 3, 4, 5, 6].map((i) => jour(addDays(sem, i))), dim = l[6];
    return dim.stages.length || dim.c || jourPrevu(cfg(), dim.d) ? l : l.slice(0, 6);
  }

  // Salle d'un jour de cours, en petit ; mise en évidence si elle change exceptionnellement
  const change = (d) => !!salleHabituelle(cfg(), d) && salle(cfg(), d) !== salleHabituelle(cfg(), d);
  const salleTag = (j) => { const s = (j.prevu || j.fait) && salle(cfg(), j.d); return s ? `<span class="ksal ${change(j.d) ? "chg" : ""}">${esc(nomLieu(s))} ${ETAGES_COURTS[s] || ""}</span>` : ""; };
  // Boutons F4 / F5 / Chez Seb : changent le lieu de cette date seulement, enregistré tout de suite
  const salleChoix = (d) => `<div class="ksc" data-d="${d}"><span class="small mute">Lieu</span>${[...SALLES, CHEZ].map((s) => `<button type="button" class="chip ${salle(cfg(), d) === s ? "on" : ""}" data-a="calSalle" data-d="${d}" data-s="${s}" aria-pressed="${salle(cfg(), d) === s}">${s}${ETAGES[s] ? ` <span class="small">${ETAGES[s]}</span>` : ""}</button>`).join("")}<span class="small warn">${change(d) ? `au lieu de ${esc(salleHabituelle(cfg(), d))}` : ""}</span></div>`;

  const kase = (j) => {
    const np = j.fait ? qui(j.c, "P").length : 0;
    const [k, t] = j.stages.length ? ["stg", "Stage"] : j.fait ? ["fait", `${np} présent${np > 1 ? "s" : ""}`] : j.bloque ? ["blq", "Bloqué"] : j.aFaire ? ["todo", "Appel à faire"]
      : j.prevu && j.d < today() ? ["", ""] : j.prevu ? (j.pret ? ["pret", "Préparé"] : ["todo", "À préparer"]) : ["", j.d >= today() ? "+ Ajouter" : ""];
    return `<button type="button" class="kj ${k} ${j.d === today() ? "auj" : ""}" data-a="calJour" data-d="${j.d}"><span>${JOURS[dow(j.d)]}</span><b>${pd(j.d).getDate()}</b><span>${t}</span>${salleTag(j)}</button>`;
  };

  const cartePrep = (j) => {
    const th = listeThemes(j.c), nt = (j.c?.techniques || []).length, plus = enPlus(cfg(), j.d);
    return `<div class="card kc"><h4>${esc(fds(j.d))}${heure(j.d) ? ` <span class="mute">· ${esc(heure(j.d))}</span>` : ""}</h4>
      ${salleChoix(j.d)}
      ${j.c?.titre && j.c.titre !== "Cours collectif" ? `<p>${esc(j.c.titre)}</p>` : ""}
      ${th.length ? `<ul class="kth">${th.map(([k, v]) => `<li><span>${esc(k)}</span><b>${Number(v)} min</b></li>`).join("")}</ul>` : ""}
      ${nt ? `<p class="small mute">${nt} technique${nt > 1 ? "s" : ""} au programme</p>` : ""}
      ${j.pret ? "" : '<p class="mute">Rien de préparé</p>'}
      <button type="button" class="${j.pret ? "" : "p"} kb" data-a="prep" data-d="${j.d}">${j.pret ? "Modifier" : "Préparer"}</button>
      ${j.fait || j.d < today() ? "" : `<button type="button" class="x small mute" data-a="${plus ? "calRetire" : "calBloc"}" data-d="${j.d}">${plus ? "Retirer ce cours" : "Pas de cours ce jour-là"}</button>`}</div>`;
  };
  const carteStage = (s) => {
    const ins = (s.inscrits || []).map((id) => S.eleves[id]).filter(Boolean).map(nom);
    return `<div class="card kc stg"><h4>${esc(fds(s.date))} · Stage</h4><p><b>${esc(s.titre)}</b>${s.heure ? `<br>${esc(s.heure)}` : ""}</p>
      <p>${ins.length ? `${ins.length} inscrit${ins.length > 1 ? "s" : ""} : ${ins.map(esc).join(", ")}` : '<span class="mute">Pas encore d\'inscrit</span>'}</p>
      <button type="button" class="kb" data-a="editStage" data-id="${esc(s.id)}">Voir le stage</button></div>`;
  };
  const carteFait = (j) => {
    if (!j.fait) return `<div class="card kc"><h4>${esc(fds(j.d))}</h4><p class="mute">Appel pas encore fait</p><button type="button" class="p kb" data-a="appel" data-d="${j.d}">Faire l'appel</button></div>`;
    const P = qui(j.c, "P"), E = qui(j.c, "E"), A = qui(j.c, "A");
    return `<div class="card kc"><h4>${esc(fds(j.d))}${salle(cfg(), j.d) ? ` <span class="mute">· ${esc(salle(cfg(), j.d))}</span>` : ""}</h4><p class="ok"><b>${P.length} présent${P.length > 1 ? "s" : ""}</b></p>
      <div class="hchips" style="margin:0">${P.map((n) => `<span class="hchip kp">${esc(n)}</span>`).join("")}</div>
      ${E.length ? `<p class="small warn">Excusé${E.length > 1 ? "s" : ""} : ${E.map(esc).join(", ")}</p>` : ""}${A.length ? `<p class="small bad">Absent${A.length > 1 ? "s" : ""} : ${A.map(esc).join(", ")}</p>` : ""}
      <button type="button" class="kb" data-a="editCours" data-id="${esc(j.c.id)}">Corriger l'appel</button></div>`;
  };

  function page() {
    sem = sem || wk(today());
    const l = semaine(), a = pd(sem), z = pd(l[l.length - 1].d), prep = l.filter((j) => j.prevu && (j.pret || (!j.fait && (j.c || j.d >= today())))), stg = l.flatMap((j) => j.stages), don = l.filter((j) => j.fait || j.aFaire), der = don.length ? null : dernierAvant(sem);
    const titre = `Du ${a.getDate()}${a.getMonth() === z.getMonth() ? "" : " " + MOIS[a.getMonth()]} au ${z.getDate()} ${MOIS[z.getMonth()]} ${z.getFullYear()}`;
    return `<div class="bar kbar"><h2>Cours &amp; appel</h2><button class="p" data-a="appel">Faire l'appel du jour</button><button data-a="calAjout">Ajouter un cours ou un stage</button><button data-a="calBloc">Bloquer des dates</button></div>
    <div class="kw"><button type="button" data-a="calSem" data-n="-7" aria-label="Semaine précédente">←</button><h3 aria-live="polite">${titre}</h3><button type="button" data-a="calSem" data-n="7" aria-label="Semaine suivante">→</button>${sem === wk(today()) ? "" : '<button type="button" class="x small mute" data-a="calSem" data-n="0">Revenir à cette semaine</button>'}</div>
    <div class="ks" style="--n:${l.length}">${l.map(kase).join("")}</div>
    <p class="small mute" style="margin:8px 0 22px">Touchez un jour pour l'ouvrir, ou un jour vide pour y ajouter un cours ou un stage.</p>
    <h3>Séances préparées</h3>${prep.length || stg.length ? `<div class="kg">${prep.map(cartePrep).join("")}${stg.map(carteStage).join("")}</div>` : '<p class="mute">Aucun cours à venir cette semaine.</p>'}
    <h3 style="margin-top:26px">Cours donnés</h3>${don.length ? `<div class="kg">${don.map(carteFait).join("")}</div>` : `<p class="mute">Pas de cours donné cette semaine.${der ? ` Le dernier, ${esc(fds(der.date))} : ${qui(der, "P").map(esc).join(", ") || "personne"}.` : ""}</p>`}
    <p style="margin-top:26px"><button type="button" class="s" data-a="csvPres">Export présences CSV</button></p>`;
  }

  const pied = (ok, a, d = "") => `<div class="mf"><button type="button" data-a="close">Annuler</button><button type="button" class="p" data-a="${a}" data-d="${d}">${ok}</button></div>`;
  const fen = (titre, corps, bas) => openM(`<form method="dialog">${head(titre)}<div class="mb">${corps}</div>${bas}</form>`, { t: "cal" });

  // Dates choisies dans la fenêtre « Bloquer des dates », dans l'ordre
  const periode = () => { let du = fv("kb_du"), au = fv("kb_au"); if (au < du) [du, au] = [au, du]; const l = []; if (du) for (let x = du; x <= au && l.length <= 100; x = addDays(x, 1)) l.push(x); return l; };
  // Longue pause : dire à Seb quel lundi les élèves seront relancés (envoi : scripts/notify)
  const relance = (l) => {
    if (!l.length || l.length > 100) return null;
    const tout = new Set([...(cfg().annules || []), ...l]);
    let a = l[0], z = l[l.length - 1], n = l.length;
    while (tout.has(addDays(a, -1))) { a = addDays(a, -1); n++; } // jours déjà bloqués juste avant ou après
    while (tout.has(addDays(z, 1))) { z = addDays(z, 1); n++; }
    return n < PAUSE_MIN ? null : relances([...tout]).filter((x) => x > z).sort()[0];
  };
  const majRelance = () => { const z = document.getElementById("kb_rel"); if (!z) return; const r = relance(periode()); z.hidden = !r; z.textContent = r ? `Le ${fds(r)} au matin, tous les élèves recevront une notification : les cours reprennent.` : ""; };
  document.addEventListener("change", (ev) => { if (/^kb_(du|au)$/.test(ev.target.id)) majRelance(); });

  const actions = {
    calSem: (d) => { sem = Number(d.n) ? addDays(sem, Number(d.n)) : wk(today()); render(); },
    calJour(d) {
      const j = jour(d.d);
      if (j.stages.length) return p.stage(j.stages[0].id);
      if (j.fait) return p.cours(j.c.id);
      if (j.bloque) return actions.calLibere(d);
      if (j.aFaire) return p.appel(j.d);
      return j.prevu ? p.cours(j.c?.id, j.d) : actions.calAjout(d);
    },
    calAjout(d) {
      const def = d.d || (sem && sem > today() ? sem : today());
      fen("Ajouter", `<label>Date<input id="ka_d" type="date" value="${def}"></label>
        <fieldset class="kf"><legend><b>Un cours en plus</b></legend><div class="f2"><label>De<input id="ka_de" type="time" value="20:00"></label><label>À<input id="ka_a" type="time" value="22:00"></label></div>
        <button type="button" class="p" data-a="calCours">Ajouter le cours</button></fieldset>
        <fieldset class="kf"><legend><b>Un stage</b></legend><p class="small mute" style="margin:0">Il apparaît aussi dans l'onglet Stages, où les élèves s'inscrivent.</p><button type="button" class="p" data-a="calStage">Créer le stage</button></fieldset>
        ${d.d ? `<button type="button" class="x small mute" data-a="calBloc" data-d="${d.d}">Bloquer ce jour à la place</button>` : ""}`, "");
    },
    async calSalle(d) {
      const o = sans(cfg().sallesDates, d.d);
      if (d.s !== salleHabituelle(cfg(), d.d)) o[d.d] = d.s; // la salle habituelle n'a pas besoin d'être notée
      if (!await saveCfg({ sallesDates: o })) return;
      S.config = { ...S.config, club: { ...(S.config.club || {}), sallesDates: o } };
      const z = document.querySelector(`dialog .ksc[data-d="${d.d}"]`); if (z) z.outerHTML = salleChoix(d.d);
      render(); toast(`${fds(d.d)} : ${nomLieu(d.s)}`);
    },
    calStage() { const d = fv("ka_d"); if (!d) return toast("Choisissez une date"); sem = wk(d); render(); p.stage(null, d); },
    async calCours() {
      const d = fv("ka_d"), de = fv("ka_de"), a = fv("ka_a");
      if (!d || !de || !a) return toast("Indiquez la date et les heures");
      if (a <= de) return toast("L'heure de fin doit être après le début");
      if (d < today()) return toast("Pour un cours déjà donné, utilisez l'appel");
      const habituel = jourPrevu({ ...cfg(), ajouts: {} }, d);
      if (habituel && !estBloque(cfg(), d)) return toast("Il y a déjà cours ce jour-là");
      if (!await saveCfg({ ...debloque(d), ...(habituel ? {} : { ajouts: { ...(cfg().ajouts || {}), [d]: { de, a } } }) })) return;
      sem = wk(d); closeM(); render(); toast(`Cours ajouté ${fds(d)}`);
    },
    calRetire(d) {
      const c = vals("cours").find((x) => x.date === d.d && x.statut !== "fait");
      fen("Retirer ce cours", `<p style="margin:0">Le cours en plus du ${esc(fds(d.d))} sera retiré.${c ? " La séance préparée ce jour-là sera supprimée." : ""}</p>`, pied("Retirer", "calRetireOk", d.d));
    },
    async calRetireOk(d) {
      if (!await saveCfg({ ajouts: sans(cfg().ajouts, d.d) })) return;
      for (const c of vals("cours").filter((x) => x.date === d.d && x.statut !== "fait")) await del("cours", c.id);
      closeM(); render(); toast("Cours retiré");
    },
    calBloc(d) {
      const def = d.d || (sem && sem > today() ? sem : today());
      raison = RAISONS[0];
      fen("Bloquer des dates", `<div class="f2"><label>Du<input id="kb_du" type="date" value="${def}"></label><label>Au<input id="kb_au" type="date" value="${def}"></label></div>
        <div class="chips">${RAISONS.map((r) => `<button type="button" class="chip ${r === raison ? "on" : ""}" data-a="calRaison" data-r="${r}">${r}</button>`).join("")}</div>
        <p class="small mute" style="margin:0">Pas de cours ces jours-là : les élèves le voient dans leur appli et ne reçoivent pas de rappel. Les stages ne sont pas touchés.</p><p class="note small" id="kb_rel" style="margin:0" hidden></p>`, pied("Bloquer", "calBlocOk"));
      majRelance();
    },
    calRaison: (d, b) => { raison = d.r; b.parentElement.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b)); },
    async calBlocOk() {
      if (!fv("kb_du") || !fv("kb_au")) return toast("Indiquez les deux dates");
      const l = periode(), du = l[0], au = l[l.length - 1];
      if (l.length > 100) return toast("Maximum 100 jours à la fois");
      if (!await saveCfg({ annules: [...new Set([...(cfg().annules || []), ...l])].sort(), raisons: { ...(cfg().raisons || {}), ...Object.fromEntries(l.map((x) => [x, raison])) } })) return;
      sem = wk(du); closeM(); render(); toast(du === au ? `${fds(du)} est bloqué` : `Bloqué du ${fds(du)} au ${fds(au)}`);
    },
    calLibere(d) {
      const r = cfg().raisons?.[d.d], c = vals("cours").find((x) => x.date === d.d && x.statut !== "fait"), n = c && libreApres(d.d > today() ? d.d : today());
      fen(esc(fds(d.d)), `<p style="margin:0">Pas de cours ce jour-là${r ? ` (${esc(r.toLowerCase())})` : ""}.</p>${n ? `<p style="margin:0">Une séance était prête.</p><button type="button" data-a="calDeplace" data-id="${esc(c.id)}" data-d="${n}">Déplacer la séance au ${esc(fds(n))}</button>` : ""}
        ${jourPrevu(cfg(), d.d) && d.d >= today() ? `<button type="button" data-a="calChez" data-d="${d.d}">Faire cours quand même, chez Seb</button>` : ""}`, pied("Débloquer", "calLibereOk", d.d));
    },
    async calLibereOk(d) { if (!await saveCfg(debloque(d.d))) return; closeM(); render(); toast(`${fds(d.d)} est débloqué`); },
    // Centre fermé mais cours maintenu : débloque cette date seulement et note le lieu
    async calChez(d) { if (!await saveCfg({ ...debloque(d.d), sallesDates: { ...(cfg().sallesDates || {}), [d.d]: CHEZ } })) return; closeM(); render(); toast(`Cours ${fds(d.d)}, chez Seb`); },
    async calDeplace(d) { await save("cours", { ...S.cours[d.id], date: d.d }); sem = wk(d.d); closeM(); render(); toast(`Séance déplacée au ${fds(d.d)}`); },
  };

  // Rappel du cours précédent, affiché quand Seb prépare une séance
  const rappel = (d) => { const c = dernierAvant(d); if (!c) return "";
    return `<div class="note small"><b>Dernier cours, ${esc(fds(c.date))}</b><br>Présents : ${qui(c, "P").map(esc).join(", ") || "personne"}${listeThemes(c).length ? `<br>Travaillé : ${listeThemes(c).map(([k]) => esc(k)).join(", ")}` : ""}</div>`; };

  return { page, actions, salleChoix, duree, rappel, debloque, vers: (d) => { sem = wk(d); } };
}
