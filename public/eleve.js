// Espace élève : progression, programme (techniques), parcours, messages de Seb, demandes, stages et coordonnées.
import { listeGrades, nomGrade, suivant, niveauVise } from "./grades.js";
import { prochainCours, reponse } from "./presence.js";
import { carteHeures, carteTravail, carteOublis, carteMois, cartePresences, carteTotaux, texteDemande } from "./stats.js";
import { etatPrive, quandPrive } from "./prive.js";
import { jourPrevu, estBloque, enPlus, plusJours, salle, salleHabituelle, nomLieu, ETAGES } from "./jours.mjs";
export function startEleve(api, eleveId, uid) {
  const $ = (i) => document.getElementById(i);
  const { esc, toast } = api;
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const pd = (s) => { if (!s) return null; const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); };
  const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  const fd = (s) => { const d = pd(s); return d ? `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}` : "—"; };
  const fds = (s) => { const d = pd(s); return d ? `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}` : "—"; };
  const gname = (g) => esc(nomGrade(listeGrades(cfg), g));

  let me = null, msgs = {}, stages = {}, cfg = {}, cmds = {}, techs = {}, prives = null;
  // Réponse en cours (id du message de Seb). Peut venir du bouton « Répondre » d'une notification.
  let repId = sessionStorage.getItem("wt-rep") || "";
  sessionStorage.removeItem("wt-rep");
  $("nav").innerHTML = [["accueil", "Ma progression"], ["programme", "Mon programme"], ["messages", "Messages"], ["stages", "Stages"], ["commandes", "Vêtements"], ["profil", "Mes coordonnées"]].map(([h, l]) => `<a href="#${h}">${l}</a>`).join("");

  api.watchDoc("eleves", eleveId, (d) => { me = d; render(); });
  api.watch("messages", (o) => { msgs = o; render(); }, api.query("messages", "eleveId", eleveId));
  api.watch("stages", (o) => { stages = o; render(); });
  api.watch("commandes", (o) => { cmds = o; render(); }, api.query("commandes", "eleveId", eleveId));
  api.watch("techniques", (o) => { techs = o; render(); });
  api.watch("prives", (o) => { prives = o; render(); }, api.query("prives", "eleveId", eleveId));
  api.watchDoc("config", "club", (d) => { cfg = d || {}; render(); });

  const V = {};
  // Projection : heures actuelles + heures du stage (comptées si Seb valide la présence au stage)
  const proj = (st) => { const s = me.suivi || {}, h = Number(s.heures) || 0, c = Number(s.cible) || 90, add = Number(st.heures) || Number(cfg.heuresStage) || 5, t = Math.round((h + add) * 10) / 10; return { h, c, add, t, ok: t >= c }; };
  // Jauge des heures : rouge avant 3/4, orange à partir de 3/4, verte quand les heures du grade sont atteintes. add = heures d'un stage (partie hachurée).
  const colOf = (x, c) => (x >= c ? "g" : x >= c * 0.75 ? "o" : "r");
  const gauge = (h, c, add = 0) => { const pc = (x) => Math.max(0, Math.min(100, (x / c) * 100)), tot = h + add;
    return `<div class="jauge ${colOf(h, c)} s${colOf(tot, c)}" role="img" aria-label="${Math.min(h, c)} h validées sur ${c} h${add ? `, ${add} h de stage en attente` : ""}"><i style="width:${pc(h)}%"></i>${add ? `<s style="left:${pc(h)}%;width:${pc(tot) - pc(h)}%"></s>` : ""}</div>`; };
  const projTxt = (st) => { const p = proj(st), r = (x) => Math.round(x * 10) / 10, ins = (st.inscrits || []).includes(eleveId), small = '<br><span class="small mute">Les heures comptent quand Seb valide ta présence le jour du stage.</span>';
    if (p.h >= p.c) return `<div class="verdict ok"><b>✅ Tu as déjà tes ${p.c} h : tu peux passer ton grade !</b><br>Le stage te fera encore progresser. Parles-en à Seb.</div>`;
    if (p.ok) return `<div class="verdict ok"><b>🥋 ${ins ? "Avec ce stage" : "Viens au stage"} : +${p.add} h, tu atteins tes ${p.c} h et tu peux passer ton grade !</b><br>Tu as ${r(p.h)} h, il ne t'en manque que ${r(p.c - p.h)}.${small}</div>`;
    return `<div class="verdict no"><b>💪 ${ins ? "Avec ce stage" : "Viens au stage"} : +${p.add} h d'un coup vers ton grade !</b><br>Tu passes de ${r(p.h)} h à ${p.t} h sur ${p.c} h. Plus que ${r(p.c - p.t)} h ensuite.${small}</div>`; };
  // Prochain cours : l'élève répond en un toucher, Seb le voit sur son Accueil. Il peut changer d'avis en touchant l'autre bouton.
  const cours = () => { const d = prochainCours(cfg, me.formule || "2"); return me.actif === false || !d || (me.inscription && me.inscription > d) ? null : d; };
  const carteCours = () => {
    const d = cours();
    if (!d) return "";
    const r = reponse(me, d), dans30 = iso(new Date(Date.now() + 30 * 864e5));
    // Jours bloqués par Seb qui concernent cet élève : tous ceux d'ici au prochain cours, et le mois à venir.
    const off = (cfg.annules || []).filter((x) => x >= today() && (x < d || x <= dans30) && jourPrevu(cfg, x, me.formule || "2")).sort();
    // Jours bloqués d'affilée : une seule période (« du 15 juil. au 15 août »)
    const pauses = [...new Set(off.map((x) => { let a = x, z = x; while (estBloque(cfg, plusJours(a, -1))) a = plusJours(a, -1); while (estBloque(cfg, plusJours(z, 1))) z = plusJours(z, 1);
      return (a === z ? esc(fds(x)) : `du ${esc(fds(a))} au ${esc(fds(z))}`) + (cfg.raisons?.[x] ? ` (${esc(cfg.raisons[x].toLowerCase())})` : ""); }))];
    const h = (t) => String(t || "").replace(":", "h"), plus = enPlus(cfg, d) ? cfg.ajouts[d] : null;
    const sl = salle(cfg, d), sh = salleHabituelle(cfg, d);
    return `<section class="card" style="margin-bottom:14px"><h3>Prochain cours : ${esc(fds(d))}${d === today() ? " (aujourd'hui)" : ""}</h3>
      ${sl ? `<p style="margin:0 0 8px"><b>${esc(nomLieu(sl))}</b>${ETAGES[sl] ? ` (${ETAGES[sl]})` : ""}${sh && sl !== sh ? ` <b class="warn">au lieu de la salle ${esc(sh)}</b>` : ""}</p>` : ""}
      ${plus ? `<p class="small" style="margin:6px 0 0"><b>Cours en plus, de ${esc(h(plus.de))} à ${esc(h(plus.a))}.</b></p>` : ""}
      ${off.length ? `<p class="small warn" style="margin:6px 0 0"><b>Pas de cours ${pauses.join(", ")}.</b></p>` : ""}
      <div class="vbtns"><button type="button" data-vient="1" data-d="${d}" class="${r === true ? "oui" : ""}" aria-pressed="${r === true}">✓ Je viens</button><button type="button" data-vient="0" data-d="${d}" class="${r === false ? "non" : ""}" aria-pressed="${r === false}">✗ Je ne viens pas</button></div>
      <p class="small mute" style="margin:0">${r === null ? "Touche ta réponse, Seb la voit tout de suite." : "C'est noté, Seb le voit. Tu peux encore changer d'avis."}</p></section>`;
  };
  // Cours privé : une demande à la fois. Un cours déjà passé laisse la place à une nouvelle demande.
  const monPrive = () => Object.values(prives || {}).filter((p) => !(p.etat === "accepte" && p.date < today())).sort((a, b) => ((a.cree || "") < (b.cree || "") ? 1 : -1))[0];
  const aRepondre = () => { const p = monPrive(); return !!p && etatPrive(p, today()) === "propose"; }; // en haut de la page tant que l'élève n'a pas répondu
  const cartePrive = () => {
    if (!prives || me.actif === false) return ""; // pas encore chargé : ne pas proposer une deuxième demande
    const p = monPrive(), e = p && etatPrive(p, today()), id = esc(p?.id), mot = p?.mot && e !== "attente" ? `<p class="note small" style="margin:8px 0;white-space:pre-wrap">${esc(p.mot)}</p>` : "";
    const carte = (titre, corps, cls = "") => `<section class="card prive ${cls}" style="margin-bottom:14px"><h3>${titre}</h3>${corps}</section>`;
    const moment = () => `<p class="pquand">${esc(quandPrive(p))}</p><p style="margin:0">${esc(p.lieu)}</p>${mot}`;
    if (e === "attente") return carte("Cours privé avec Seb", `<p class="warn" style="margin:6px 0 0"><b>En attente de la réponse de Seb</b></p><p style="margin:4px 0 0">Seb te proposera un moment.</p><button type="button" class="x small mute" data-pv="retire" data-id="${id}">Annuler ma demande</button>`);
    if (e === "propose") return carte("Seb te propose un cours privé", `${moment()}<div class="vbtns"><button type="button" class="oui" data-pv="ok" data-id="${id}">Ça me va</button><button type="button" data-pv="non" data-id="${id}">Pas possible</button></div>`, "al");
    if (e === "accepte") return carte("Ton cours privé", `<p class="ok" style="margin:6px 0 0"><b>Confirmé</b></p>${moment()}<button type="button" class="x small mute" data-pv="retire" data-id="${id}">Je ne peux plus venir</button>`, "conf");
    return carte("Cours privé avec Seb", `<p style="margin:6px 0 10px">${e === "refuse" ? '<b class="warn">Pas possible pour le moment.</b>' : e === "annule" ? `<b class="warn">Seb a dû annuler${p.date ? ` le cours du ${esc(quandPrive(p))}` : ""}.</b>` : "Envie d'un cours rien que pour toi ? Seb te proposera un moment."}</p>${mot}<button type="button" class="hbtn" data-pv="demande">${e ? "Refaire une demande" : "Demander un cours privé"}</button>`);
  };
  // Statistiques (stats.js) : période, case et jour choisis par l'élève.
  let per = 90, cat = "", jour = "";
  const seances = () => me.suivi?.seances || [];
  const mesStages = () => Object.values(stages).filter((x) => x.date <= today() && (x.presents || []).includes(eleveId)).map((x) => ({ ...x, h: Number(x.heures) || Number(cfg.heuresStage) || 5 }));
  const cnom = (id) => (cfg.categories || []).find((c) => c.id === id)?.nom || id;
  V.accueil = () => {
    const s = me.suivi || {}, st = { esc, seances: seances(), techs, msgs, cnom, per, sel: cat, jour, auj: today(), stages: mesStages(), horaire: cfg.horaire || "lundi et jeudi, 20h00 – 22h00" };
    const last = Object.values(msgs).filter((m) => m.de !== "eleve" && !m.efface && !m.priveId).sort((a, b) => ((a.cree || a.date) < (b.cree || b.date) ? 1 : -1))[0];
    return `<div class="bar"><h2>Bonjour ${esc(me.prenom || "")}</h2></div>
    ${aRepondre() ? cartePrive() : ""}${carteCours()}
    ${(() => { const h = Number(s.heures) || 0, c = Number(s.cible) || 90, ns = Object.values(stages).filter((x) => x.date >= today()).sort((a, b) => (a.date < b.date ? -1 : 1))[0], p = ns && h < c ? proj(ns) : null;
      return `${carteHeures({ esc, heures: h, cible: c, add: p ? p.add : 0, actuel: nomGrade(listeGrades(cfg), me.grade), suivant: suivant(listeGrades(cfg), me.grade)?.nom, duree: Number(cfg.duree) || 120 })}
      ${p ? `<a href="#stages" class="stline ${p.ok ? "ok" : ""}">🥋 Stage ${esc(fds(ns.date))} : +${p.add} h ${p.ok ? "→ tu peux passer ton grade !" : `→ ${p.t} h sur ${c}`}${(ns.inscrits || []).includes(eleveId) ? " · inscrit ✓" : " · m'inscrire ›"}</a>` : ""}`; })()}
    <div style="margin-top:14px">${aRepondre() ? "" : cartePrive()}</div>
    ${(() => { const p = prog(), n = revoir().length, l = [p.visible && p.need.length ? `${p.need.filter(acquis).length} / ${p.need.length} techniques validées pour ton prochain grade` : "", n ? `${n} technique${n > 1 ? "s" : ""} à revoir à la maison` : ""].filter(Boolean);
      return l.length ? `<a href="#programme" class="stline">📖 ${l.join(" · ")} ›</a>` : ""; })()}
    ${me.objectif ? `<p class="note"><b>Mon prochain objectif :</b> ${esc(me.objectif)}</p>` : ""}
    ${last ? `<div class="card msgc ${last.lu ? "lu" : ""}" style="margin:14px 0"><p class="small mute" style="margin:0">${esc(fds(last.date))} · ${esc(last.type || "Message")} de Seb</p><p style="white-space:pre-wrap">${esc(last.texte)}</p><a href="#messages">Voir tous les messages</a></div>` : ""}
    ${carteTravail(st)}${carteOublis(st)}${carteMois(st)}${cartePresences(st)}
    ${carteTotaux({ ...st, total: Number(s.total) || 0, avant: Number(me.heuresTotalesAvant) || 0 })}
    ${parcours()}`;
  };
  /* ---------- Mon programme : à revoir à la maison + techniques du prochain grade ---------- */
  const niv = (t) => Number(t.grade) || 0;
  const acquis = (t) => (me.techniquesAcquises || []).includes(t.id);
  const revoir = () => (me.suivi?.revoir?.t || []).map((id) => techs[id]).filter((t) => t && !t.retiree);
  // Le grade ne bloque rien : la liste est un repère, et une technique validée au-dessus du niveau reste affichée.
  // Tant que Seb n'a pas validé les niveaux (cfg.programmeVisible), l'élève ne voit que les techniques déjà cochées ; le prof voit tout dans l'aperçu.
  const prog = () => {
    const l = listeGrades(cfg), next = suivant(l, me.grade), cap = niveauVise(l, me.grade), visible = !!next && (!!cfg.programmeVisible || !!api.apercu);
    const all = Object.values(techs).sort((a, b) => niv(a) - niv(b) || String(a.nom).localeCompare(String(b.nom))), need = all.filter((t) => !t.retiree && niv(t) === cap);
    return { next, visible, need, avant: visible ? all.filter((t) => !t.retiree && niv(t) < cap && !acquis(t)) : [], autres: all.filter((t) => acquis(t) && !(visible && need.includes(t))) };
  };
  const tli = (t, coche = true) => `<li>${coche ? `<span class="tck ${acquis(t) ? "on" : ""}" role="img" aria-label="${acquis(t) ? "Validée par Seb" : "Pas encore validée"}">${acquis(t) ? "✓" : ""}</span>` : ""}<div><b>${esc(t.nom)}</b>${t.description ? `<p class="small mute">${esc(t.description)}</p>` : ""}${okUrl(t.video) ? `<a class="btn" href="${esc(t.video)}" target="_blank" rel="noopener">▶ Voir la vidéo</a>` : ""}</div></li>`;
  const tul = (l, coche) => `<ul class="tlist">${l.map((t) => tli(t, coche)).join("")}</ul>`;
  V.programme = () => {
    const r = revoir(), p = prog(), n = p.need.filter(acquis).length;
    return `<div class="bar"><h2>Mon programme</h2></div>
    <div class="card" style="margin-bottom:14px"><h3>🏠 À revoir à la maison</h3>${r.length ? `<p class="small mute" style="margin:4px 0 0">Vu au cours du ${esc(fds(me.suivi.revoir.date))}</p>${tul(r, false)}` : '<p class="mute small">Les techniques de ton dernier cours apparaîtront ici quand Seb les aura notées.</p>'}</div>
    <div class="card" style="margin-bottom:14px"><h3>🥋 ${p.next ? `Pour ton prochain grade : ${esc(p.next.nom)}` : "Mon prochain grade"}</h3>
    ${api.apercu && p.next && !cfg.programmeVisible ? '<p class="note small">Cette liste n\'est pas encore visible par les élèves. Pour la montrer : Techniques, puis Liste &amp; niveaux.</p>' : ""}
    ${!p.next ? '<p class="small">Tu as le dernier grade de la liste. Parles-en à Seb pour la suite.</p>' : !p.visible ? '<p class="mute small">Seb prépare la liste des techniques. Elle apparaîtra bientôt ici.</p>' : p.need.length ? `<p style="margin:6px 0"><b>${n} / ${p.need.length}</b> validée${n > 1 ? "s" : ""} par Seb</p><div class="pr g"><i style="width:${(n / p.need.length) * 100}%"></i></div>${tul(p.need)}` : '<p class="small">Pas de nouvelle technique pour ce grade : perfectionne celles que tu connais déjà.</p>'}
    ${p.visible ? '<p class="small mute" style="margin:10px 0 0">Seb coche une technique quand tu la maîtrises. C\'est un repère : tu peux en travailler d\'autres avec lui.</p>' : ""}</div>
    ${p.avant.length ? `<details class="card" style="margin-bottom:14px"><summary><b>Des grades précédents, pas encore cochées (${p.avant.length})</b></summary>${tul(p.avant)}</details>` : ""}
    ${p.autres.length ? `<details class="card"><summary><b>${p.visible ? "Autres techniques" : "Techniques"} déjà validées (${p.autres.length})</b></summary>${tul(p.autres)}</details>` : ""}`;
  };
  // Mon parcours : inscription, passages de grade et stages dont Seb a validé la présence, du plus récent au plus ancien.
  const parcours = () => {
    const h = (me.historiqueGrades || []).filter((x) => x.date).map((x) => ({ date: x.date, ic: "🏅", t: gname(x.grade), s: "Passage de grade", o: 2 }));
    // Grade noté directement dans la fiche, sans passage enregistré dans l'appli.
    if (me.dernierPassage && !h.some((x) => x.date === me.dernierPassage)) h.push({ date: me.dernierPassage, ic: "🏅", t: gname(me.grade), s: "Passage de grade", o: 2 });
    mesStages().forEach((x) => h.push({ date: x.date, ic: "🥋", t: esc(x.titre || "Stage"), s: `Stage · +${x.h} h`, o: 1 }));
    if (me.inscription) h.push({ date: me.inscription, ic: "👋", t: "Inscription au club", s: "", o: 0 });
    h.sort((a, b) => (a.date === b.date ? b.o - a.o : a.date < b.date ? 1 : -1));
    return `<div class="card" style="margin-top:22px"><h3>Mon parcours</h3>${h.length ? `<ul class="tlist">${h.map((x) => `<li><span aria-hidden="true">${x.ic}</span><div><b>${x.t}</b><p class="small mute">${esc(fd(x.date))}${x.s ? " · " + x.s : ""}</p></div></li>`).join("")}</ul>` : '<p class="mute small">Tes grades et tes stages apparaîtront ici.</p>'}</div>`;
  };
  V.messages = () => {
    const m = Object.values(msgs).filter((x) => !x.efface).sort((a, b) => ((a.cree || a.date) < (b.cree || b.date) ? 1 : -1));
    return `<div class="bar"><h2>Messages</h2></div>
    <form class="card mb" id="dem" style="margin-bottom:18px"><label>Envie de travailler un point ? Écris à Seb<textarea id="d_txt" placeholder="Ex. j'aimerais revoir le Chi Sao au prochain cours"></textarea></label><div><button class="p">Envoyer à Seb</button></div></form>
    ${m.length ? m.map((x) => `<div class="card msgc ${x.lu || x.de === "eleve" ? "lu" : ""}" style="margin-bottom:10px"><p class="small mute" style="margin:0">${esc(fds(x.date))} · <b>${x.de === "eleve" ? "Moi" : esc(x.type || "Message") + " de Seb"}</b></p>${x.citation ? `<p class="small mute" style="margin:6px 0 0;border-left:3px solid var(--line,#555);padding-left:8px">${esc(x.citation)}</p>` : ""}<p style="white-space:pre-wrap;margin:6px 0 0">${esc(x.texte)}</p>
      ${repId === x.id ? `<form class="mrep" id="repf" data-id="${esc(x.id)}" style="margin-top:10px"><textarea id="r_txt" placeholder="Ta réponse à Seb"></textarea><div class="bar" style="margin:8px 0 0"><button type="button" class="s" data-rep="">Annuler</button><button class="p">Envoyer</button></div></form>`
      : `<div class="bar" style="margin:10px 0 0">${x.priveId && x.de !== "eleve" ? '<a class="btn" href="#accueil">Voir mon cours privé</a>' : ""}${x.de !== "eleve" ? `<button type="button" class="s" data-rep="${esc(x.id)}">Répondre</button>` : ""}<button type="button" class="s" data-eff="${esc(x.id)}">Effacer</button></div>`}</div>`).join("") : '<p class="empty">Aucun message pour l\'instant.</p>'}`;
  };
  V.stages = () => {
    const st = Object.values(stages).filter((s) => s.date >= today()).sort((a, b) => (a.date < b.date ? -1 : 1));
    return `<div class="bar"><h2>Stages à venir</h2></div>${st.length ? `<div class="grid">${st.map((s) => {
      const ins = (s.inscrits || []).includes(eleveId), ad = s.lieu || cfg.adresse || "";
      return `<div class="card"><h3>${esc(s.titre)}</h3><p>${esc(fd(s.date))} · ${esc(s.heure || "")}<br><span class="small mute">${[ad, s.prix ? "stage " + s.prix + " €" : "", s.prixPassage ? "passage de grade " + s.prixPassage + " €" : ""].filter(Boolean).map(esc).join(" · ")}</span></p>
      <p class="small">${(s.inscrits || []).length} inscrit${(s.inscrits || []).length > 1 ? "s" : ""} · compte ${Number(s.heures) || 5} h pour ton grade</p>
      ${(() => { const p = proj(s); return gauge(p.h, p.c, p.h >= p.c ? 0 : p.add); })()}${projTxt(s)}
      <div class="bar" style="margin:0"><button class="${ins ? "" : "p"}" data-st="${esc(s.id)}">${ins ? "Me désinscrire" : "M'inscrire"}</button>
      ${ad ? `<a href="https://waze.com/ul?q=${encodeURIComponent(ad)}&navigate=yes" target="_blank" rel="noopener">Itinéraire Waze</a>` : ""}
      ${s.doc && /^https:\/\//.test(s.doc) ? `<a href="${esc(s.doc)}" target="_blank" rel="noopener">Affiche</a>` : ""}</div>${ins ? '<p class="ok small">Tu es inscrit, à bientôt au stage !</p>' : ""}</div>`;
    }).join("")}</div>` : '<p class="empty">Aucun stage prévu pour le moment.</p>'}`;
  };
  // Vêtements : l'élève choisit sur la boutique de la fédération, colle le lien et suit sa commande.
  const SHOP = "https://ewto-shop.de/";
  // Tailles proposées par la boutique EWTO (W = coupe femme, Ü = grandes tailles).
  const TAILLES = ["", "S", "M", "L", "XL", "2XL", "W-L", "W-XL", "W-2XL", "Ü1", "Ü2"];
  const CSTEPS = [["paye", "Payée à Seb"], ["federation", "Commandée à la fédération"], ["recu", "Arrivée au club"], ["donne", "Remise"]];
  const okUrl = (u) => /^https:\/\//.test(u || "");
  const eur = (n) => (Math.round(n * 100) / 100).toLocaleString("fr-BE", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
  V.commandes = () => {
    const l = Object.values(cmds).sort((a, b) => ((a.cree || "") < (b.cree || "") ? 1 : -1)), cours = l.filter((c) => !c.donne), fini = l.filter((c) => c.donne);
    const card = (c) => { const t = (Number(c.prix) || 0) * (Number(c.quantite) || 1), n = CSTEPS.findIndex(([k]) => !c[k]);
      return `<div class="card cmd" style="margin-bottom:10px"><p class="small mute" style="margin:0">Commandée le ${esc(fds(c.date))}</p>
      <p style="margin:4px 0 0"><b>${okUrl(c.lien) ? `<a href="${esc(c.lien)}" target="_blank" rel="noopener">${esc(c.article)}</a>` : esc(c.article)}</b>${c.taille ? ` · taille <b>${esc(c.taille)}</b>` : ""}${Number(c.quantite) > 1 ? ` · ×${Number(c.quantite)}` : ""}${t ? ` · ${eur(t)}` : ""}</p>
      <div class="csteps">${CSTEPS.map(([k, lb], i) => `<div class="cstep ${c[k] ? "on" : ""}"><span>${c[k] ? "✓" : i + 1}</span>${lb}${c[k] ? `<small>${esc(fds(c[k]))}</small>` : ""}</div>`).join("")}</div>
      <p class="small ${n === 2 ? "" : "mute"}" style="margin:8px 0 0">${n === -1 ? "✅ Tu as reçu ta commande." : n === 0 ? `À payer à Seb${t ? ` : <b>${eur(t)}</b>` : ""}. Il la commande ensuite à la fédération.` : n === 1 ? "Payée, merci ! Seb la commande à la fédération." : n === 2 ? "Commandée, elle arrive bientôt au club." : "🎉 Elle est arrivée au club : Seb te la donne au prochain cours."}</p>
      ${!c.federation ? `<div class="bar" style="margin:8px 0 0"><button type="button" class="s" data-annul="${esc(c.id)}">Annuler la commande</button></div>` : ""}</div>`; };
    return `<div class="bar"><h2>Vêtements</h2></div>
    <div class="card mb" style="margin-bottom:18px"><h3 style="margin-top:0">Commander un vêtement</h3>
    <ol class="small" style="margin:0 0 10px;padding-left:20px"><li>Ouvre la boutique de la fédération et choisis ton article.</li><li>Copie l'adresse de la page de l'article (ou note simplement son nom).</li><li>Reviens ici et remplis la commande : Seb s'occupe du reste.</li><li>Tu peux l'annuler tant que Seb ne l'a pas commandée à la fédération.</li></ol>
    <a class="btn p" href="${SHOP}" target="_blank" rel="noopener" style="margin-bottom:12px">🛒 Ouvrir la boutique EWTO</a>
    <form id="cmdf" style="display:grid;gap:10px">
    <label>Article<input id="c_art" required placeholder="Ex. Pantalon EWTO noir"></label>
    <label>Lien de l'article (facultatif)<input id="c_lien" type="url" inputmode="url" placeholder="Colle ici l'adresse de la page"></label>
    <div class="f2"><label>Taille<select id="c_tsel">${TAILLES.map((t) => `<option value="${t}">${t || "Choisir…"}</option>`).join("")}<option value="autre">Autre taille…</option><option value="-">Pas de taille</option></select></label><label id="c_tail" hidden>Autre taille<input id="c_tai" placeholder="Ex. 170, 42"></label><label>Quantité<input id="c_q" type="number" min="1" value="1"></label><label>Prix affiché (€)<input id="c_px" type="number" min="0" step="0.01" placeholder="Facultatif"></label></div>
    <label>Remarque pour Seb (facultatif)<textarea id="c_rem" placeholder="Ex. couleur, flocage…"></textarea></label>
    <button class="p">Envoyer ma commande à Seb</button><p class="small mute" style="margin:0">Tu paies Seb, il commande à la fédération et te prévient quand elle arrive.</p></form></div>
    <h3>Mes commandes en cours</h3>${cours.length ? cours.map(card).join("") : '<p class="empty">Aucune commande en cours.</p>'}
    ${fini.length ? `<details><summary class="small">Commandes reçues (${fini.length})</summary>${fini.map(card).join("")}</details>` : ""}`;
  };
  V.profil = () => `<h2>Mes coordonnées</h2>
    <form class="card mb" id="coord" style="margin-top:14px"><p style="margin:0 0 8px"><b>${esc(`${me.prenom || ""} ${me.nom || ""}`)}</b></p>
    <label>Téléphone<input id="p_tel" type="tel" value="${esc(me.tel || "")}" required></label>
    <label>E-mail de contact<input id="p_mail" type="email" value="${esc(me.email || "")}" required></label>
    <label>Adresse<input id="p_adr" value="${esc(me.adresse || "")}" required></label>
    <label>Contact d'urgence (nom et téléphone)<input id="p_urg" value="${esc(me.urgence || "")}"></label>
    <label>Infos médicales / blessures<textarea id="p_med">${esc(me.medical || "")}</textarea></label>
    <button class="p">Enregistrer mes coordonnées</button><p class="small mute">Seb voit tout de suite la mise à jour dans ta fiche.</p></form>
    <div class="card mb">
    ${[["Inscrit depuis", fd(me.inscription)], ["Formule", { "2": "2 cours par semaine", "1": "1 cours par semaine, jour au choix", j1: "1 cours par semaine, le lundi", j2: "1 cours par semaine, le mardi", j3: "1 cours par semaine, le mercredi", j4: "1 cours par semaine, le jeudi", j5: "1 cours par semaine, le vendredi", j6: "1 cours par semaine, le samedi", j0: "1 cours par semaine, le dimanche" }[me.formule || "2"]], ["Cotisation", me.cotisationEcheance ? (me.cotisationEcheance < new Date().toISOString().slice(0, 10) ? "en retard, " : "") + "valable jusqu'au " + fd(me.cotisationEcheance) : "—"], ["Paiement", { mois: "par mois", trimestre: "par trimestre", annee: "par année" }[me.paiement] || "—"], ["Assurance", me.assurance ? "jusqu'au " + fd(me.assurance) : "—"]].map(([k, v]) => `<p style="margin:0"><span class="small mute">${k}</span><br>${esc(v || "—")}</p>`).join("")}
    <p class="small mute">Grade, heures, cotisation et assurance sont gérés par Seb.</p></div>`;

  function render() {
    // Ne pas effacer ce que l'élève est en train de taper : on redessine quand il quitte le champ.
    const ae = document.activeElement;
    if (me && ae && $("main").contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) { ae.addEventListener("blur", render, { once: true }); return; }
    if (!me) { $("main").innerHTML = '<p class="empty">Chargement de ta fiche…</p>'; return; }
    let v = location.hash.slice(1) || "accueil";
    if (!V[v]) v = "accueil";
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + v));
    const a = document.activeElement;
    if (a && $("main").contains(a) && a.tagName === "TEXTAREA" && a.value) return; // ne pas effacer un message en cours
    $("main").innerHTML = V[v]();
    if (v === "messages" && repId && $("r_txt")) { $("r_txt").focus(); $("repf").scrollIntoView({ block: "center" }); }
    if (v === "messages") Object.values(msgs).filter((m) => m.de !== "eleve" && !m.lu).forEach((m) => api.update("messages", m.id, { lu: true }));
  }
  addEventListener("hashchange", render);
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-per],[data-cat],[data-jour],[data-revoir]");
    if (!b || !$("main").contains(b)) return;
    const d = b.dataset;
    if (d.revoir) {
      const t = techs[d.revoir];
      if (!t) return;
      b.disabled = true; // évite un double envoi ; l'affichage suit le message enregistré
      api.add("messages", { eleveId, de: "eleve", type: "Demande", texte: texteDemande(t.nom), date: today(), lu: false, cree: new Date().toISOString(), uid });
      toast("Demande envoyée à Seb");
      return;
    }
    if (d.per) { per = Number(d.per); cat = ""; }
    if (d.cat) cat = d.cat;
    if (d.jour) jour = d.jour;
    render();
    // La page est redessinée : on rend le focus au bouton touché.
    const k = Object.keys(d)[0];
    [...document.querySelectorAll(`[data-${k}]`)].find((x) => x.dataset[k] === d[k])?.focus({ preventScroll: true });
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "coord") return;
    ev.preventDefault();
    const o = { tel: $("p_tel").value.trim(), email: $("p_mail").value.trim(), adresse: $("p_adr").value.trim(), urgence: $("p_urg").value.trim(), medical: $("p_med").value.trim(), maj: new Date().toISOString() };
    if (!o.tel || !o.email || !o.adresse) { toast("Téléphone, e-mail et adresse sont obligatoires"); return; }
    const L = { tel: "téléphone", email: "e-mail", adresse: "adresse", urgence: "contact d'urgence", medical: "infos médicales" };
    const ch = Object.keys(L).filter((k) => (me[k] || "") !== o[k]);
    if (!ch.length) { toast("Rien n'a changé"); return; }
    api.update("eleves", eleveId, o);
    // Prévient Seb : message visible sur son Accueil (et notification quand elles seront branchées).
    api.add("messages", { eleveId, de: "eleve", type: "Coordonnées modifiées", texte: ch.map((k) => `${L[k]} : ${me[k] || "—"} → ${o[k] || "—"}`).join("\n"), date: today(), lu: false, cree: new Date().toISOString(), uid });
    toast("Coordonnées enregistrées, Seb est prévenu");
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "dem") return;
    ev.preventDefault();
    const t = $("d_txt").value.trim();
    if (!t) return;
    api.add("messages", { eleveId, de: "eleve", type: "Demande", texte: t, date: today(), lu: false, cree: new Date().toISOString(), uid });
    $("d_txt").value = "";
    toast("Message envoyé à Seb");
    render();
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "repf") return;
    ev.preventDefault();
    const t = $("r_txt").value.trim(), o = msgs[ev.target.dataset.id];
    if (!t) return;
    api.add("messages", { eleveId, de: "eleve", type: "Réponse", texte: t, reponseA: ev.target.dataset.id, citation: (o?.texte || "").slice(0, 120), date: today(), lu: false, cree: new Date().toISOString(), uid });
    $("r_txt").value = ""; repId = "";
    toast("Réponse envoyée à Seb");
    render();
  });
  document.addEventListener("click", (ev) => {
    const r = ev.target.closest("[data-rep]"), e = ev.target.closest("[data-eff]");
    if (r) { if ($("r_txt")) $("r_txt").value = ""; repId = r.dataset.rep; render(); return; }
    if (e) { api.update("messages", e.dataset.eff, { efface: true }); if (repId === e.dataset.eff) repId = ""; toast("Message effacé"); return; }
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id !== "cmdf") return;
    ev.preventDefault();
    const v = (i) => $(i).value.trim(), art = v("c_art"), lien = v("c_lien"), px = v("c_px"), ts = v("c_tsel"), taille = ts === "autre" ? v("c_tai") : ts === "-" ? "" : ts;
    if (!art) { toast("Indique l'article"); return; }
    if (!ts || (ts === "autre" && !taille)) { toast("Choisis la taille (ou « Pas de taille »)"); return; }
    if (lien && !okUrl(lien)) { toast("Le lien doit commencer par https://"); return; }
    const o = { eleveId, de: "eleve", article: art, lien, taille, quantite: Math.max(1, Number(v("c_q")) || 1), prix: px === "" ? "" : Number(px), remarque: v("c_rem"), date: today(), cree: new Date().toISOString(), uid };
    api.add("commandes", o);
    // Prévient Seb (Accueil + notification)
    api.add("messages", { eleveId, de: "eleve", type: "Commande", texte: `${art}${o.taille ? " · taille " + o.taille : ""}${o.quantite > 1 ? " · ×" + o.quantite : ""}${o.prix !== "" ? " · " + eur(o.prix * o.quantite) : ""}${o.remarque ? "\n" + o.remarque : ""}`, date: today(), lu: false, cree: o.cree, uid });
    ev.target.reset();
    $("c_tail").hidden = true;
    toast("Commande envoyée à Seb");
    render();
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "c_tsel") { $("c_tail").hidden = ev.target.value !== "autre"; if (ev.target.value === "autre") $("c_tai").focus(); }
  });
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-annul]");
    if (!b) return;
    const c = cmds[b.dataset.annul];
    if (!c || c.federation) return;
    if (!confirm(c.paye ? "Annuler cette commande ? Seb te rendra l'argent." : "Annuler cette commande ?")) return;
    api.del("commandes", c.id);
    // Prévient Seb (Accueil + notification), surtout s'il doit rembourser.
    api.add("messages", { eleveId, de: "eleve", type: "Commande annulée", texte: `${c.article}${c.taille ? " · taille " + c.taille : ""}${c.paye ? "\nDéjà payée : à rembourser" + ((Number(c.prix) || 0) ? " (" + eur((Number(c.prix) || 0) * (Number(c.quantite) || 1)) + ")" : "") : ""}`, date: today(), lu: false, cree: new Date().toISOString(), uid });
    toast("Commande annulée, Seb est prévenu");
  });
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-pv]");
    if (!b) return;
    const p = prives?.[b.dataset.id], k = b.dataset.pv;
    // Prévient Seb (Accueil + notification)
    const dire = (id, texte) => api.add("messages", { eleveId, de: "eleve", type: "Cours privé", texte, priveId: id, date: today(), lu: false, cree: new Date().toISOString(), uid });
    if (k === "demande") {
      const prec = monPrive();
      if (prec && !["refuse", "annule"].includes(prec.etat)) return;
      if (prec) api.del("prives", prec.id);
      dire(api.add("prives", { eleveId, etat: "attente", cree: new Date().toISOString(), uid }), "Aimerait un cours privé avec vous.");
      toast("Demande envoyée à Seb");
      return;
    }
    if (!p) return;
    if (k === "ok" && etatPrive(p, today()) === "propose") { api.update("prives", p.id, { etat: "accepte" }); dire(p.id, `C'est confirmé : ${quandPrive(p)}, ${p.lieu}.`); toast("C'est confirmé, Seb est prévenu"); }
    if (k === "non" && p.etat === "propose") { api.update("prives", p.id, { etat: "attente", non: quandPrive(p) }); dire(p.id, `Pas possible ${quandPrive(p)}. Proposez un autre moment.`); toast("Seb te proposera un autre moment"); }
    if (k === "retire") {
      const conf = p.etat === "accepte";
      if (!confirm(conf ? "Annuler ton cours privé ? Seb sera prévenu." : "Annuler ta demande ?")) return;
      api.del("prives", p.id);
      dire(p.id, conf ? `Ne peut plus venir : ${quandPrive(p)}.` : "A annulé sa demande de cours privé.");
      toast("C'est annulé, Seb est prévenu");
    }
  });
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-vient]");
    if (!b) return;
    const vient = b.dataset.vient === "1";
    if (reponse(me, b.dataset.d) === vient) return;
    api.update("eleves", eleveId, { reponse: { date: b.dataset.d, vient, maj: new Date().toISOString() } });
    toast(vient ? "C'est noté, à bientôt au cours !" : "C'est noté, Seb est au courant");
  });
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-st]");
    if (!b) return;
    const s = stages[b.dataset.st];
    const ins = (s.inscrits || []).includes(eleveId);
    api.update("stages", s.id, { inscrits: ins ? api.arrayRemove(eleveId) : api.arrayUnion(eleveId) });
    toast(ins ? "Désinscription enregistrée" : "Inscription enregistrée");
  });
  render();
}
