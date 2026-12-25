// Espace professeur : porté du prototype. Les données passent par Firestore (api), qui garde les modifications hors ligne et synchronise tout seul.
import { listeGrades, trouve, nomGrade, suivant, niveauVise } from "./grades.js";
import { prochainCours, reponse } from "./presence.js";
import { jourPrevu, estBloque, enPlus, SALLES, ETAGES, salleDuJour, CHEZ, nomLieu } from "./jours.mjs";
import { DUREES, etatPrive, quandPrive } from "./prive.js";
import { calendrier } from "./calendrier.js";
export function startProf(api){

/* Catégories de techniques : liste modifiable dans Techniques (config/club.categories = [{id,nom}]).
   L'id est noté dans les techniques, les cours et les fiches ; renommer ne change que le nom affiché. */
const CATS_BASE=["Formes","Chi Sao","Mouvements de bras","Déplacements","Défenses","Sparring","Jambes et armes"];
/* Une technique retirée (retiree:true) n'est plus proposée, mais reste enregistrée : les cours passés et les acquis des élèves gardent son nom. */
const techs=()=>vals("techniques").filter(t=>!t.retiree);
const catL=()=>{const src=S.config.club?.categories,l=(Array.isArray(src)&&src.length?src:CATS_BASE.map(id=>({id,nom:id}))).map(({id,nom})=>({id,nom}));
 techs().forEach(t=>{if(t.categorie&&!l.some(c=>c.id===t.categorie))l.push({id:t.categorie,nom:t.categorie})});return l};
const cats=()=>catL().map(c=>c.id);
const cnom=id=>catL().find(c=>c.id===id)?.nom||id||"";
const catsUtiles=()=>cats().filter(c=>techs().some(t=>t.categorie===c)); // une catégorie encore vide ne compte pas comme « pas assez travaillée »
const COLS=["eleves","notes","techniques","materiel","cours","stages","config","messages","demandes","inscriptions","passeports","commandes","prives"];let NOTES={};
const DEF_CFG={nom:"Wing Tsun Loverval",adresse:"",horaire:"Lundi et jeudi, 20h00 – 22h00",jours:[1,4],duree:120,prixStage:45,prixPassage:15,heuresStage:5};
const S={};COLS.forEach(c=>S[c]={});
let loaded=new Set(),view="accueil";
const $=i=>document.getElementById(i);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
const pd=s=>{if(!s)return null;const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return iso(d)};
const MOIS=["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
const JOURS=["dim.","lun.","mar.","mer.","jeu.","ven.","sam."];
const fd=s=>{const d=pd(s);return d?`${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`:"—"};
const fds=s=>{const d=pd(s);return d?`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`:"—"};
const age=s=>{const d=pd(s);if(!d)return"";const t=new Date();let a=t.getFullYear()-d.getFullYear();if(t<new Date(t.getFullYear(),d.getMonth(),d.getDate()))a--;return a};
/* Grades : liste modifiable dans Réglages (voir grades.js) */
const GL=()=>listeGrades(S.config.club);
const gnom=g=>nomGrade(GL(),g); // texte brut (export, messages)
const gname=g=>esc(gnom(g)); // pour l'affichage
const gnext=g=>suivant(GL(),g);
const gord=g=>GL().findIndex(x=>x.id===(Number(g)||0));
const nivMax=()=>Math.max(12,...GL().map(g=>g.niveau));
const niveaux=()=>[...Array(nivMax()+1).keys()];
const nom=e=>`${e.prenom||""} ${e.nom||""}`.trim()||"Sans nom";
const ini=e=>{const p=(e.prenom||"").trim(),n=(e.nom||"").trim();return((p[0]||"")+(n[0]||p[1]||"")).toUpperCase()||"?"};
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const cfg=()=>({...DEF_CFG,...(S.config.club||{})});
const vals=c=>Object.values(S[c]);
const actifs=()=>vals("eleves").filter(e=>e.actif!==false).sort((a,b)=>nom(a).localeCompare(nom(b)));
function toast(m){const t=$("toast");t.textContent=m;t.classList.add("on");clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove("on"),2200)}

/* ---------- Stockage ---------- */
const code=()=>{const c="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let s="";const r=crypto.getRandomValues(new Uint32Array(8));for(const x of r)s+=c[x%c.length];return s.slice(0,4)+"-"+s.slice(4)};
async function save(col,obj){
 const id=obj.id||nid();const data={...obj};delete data.id;data.maj=new Date().toISOString();
 if(col==="eleves"){if("notes" in data){api.set("notes",id,{notes:data.notes||""});delete data.notes}
  if(!data.code){data.code=code();api.set("invitations",data.code,{eleveId:id})}}
 api.set(col,id,data);return id}
async function del(col,id){if(col==="eleves"){const c=S.eleves[id]?.code;if(c)api.del("invitations",c);api.del("notes",id)}api.del(col,id)}
let rq=0;function schedule(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;const a=document.activeElement;if(a&&$("main").contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){a.addEventListener("blur",schedule,{once:true});return}render();syncSuivi()})}
function boot(){
 const tm=setTimeout(()=>{if(loaded.size<COLS.length)api.banner("Connexion lente : les données affichées peuvent être incomplètes.")},10000);
 COLS.forEach(c=>api.watch(c,(o,fromCache)=>{
  if(c==="notes"){NOTES=o}else S[c]=o;
  if(c==="eleves"||c==="notes")Object.values(S.eleves).forEach(e=>e.notes=NOTES[e.id]?.notes||"");
  if(!fromCache)loaded.add(c);if(loaded.size===COLS.length){clearTimeout(tm);api.banner("")}
  schedule()}))}
/* Résumé de progression recopié dans la fiche, pour que l'élève le voie dans son espace */
let lastSync={};
function syncSuivi(){if(loaded.size<COLS.length)return;
 vals("eleves").forEach(e=>{const s=stat(e);const su={total:s.tot,heures:s.h,heuresStage:s.hs,cible:s.cible,pct:s.pct,assiduite:s.ass,derniere:s.last||"",seances:seancesDe(e),revoir:aRevoir(e)};
  const j=stable(su);if(j!==stable(e.suivi||null)&&lastSync[e.id]!==j){lastSync[e.id]=j;api.update("eleves",e.id,{suivi:su})}
  // Passeport : page publique du parcours (sans coordonnées ni infos médicales), ouverte par le QR code.
  if(!e.passeport){if(!lastSync["p_"+e.id]){lastSync["p_"+e.id]="1";api.update("eleves",e.id,{passeport:ptoken()})}return}
  const pd=passData(e,s),pj=JSON.stringify(pd),old=S.passeports[e.passeport];
  if(lastSync["pp_"+e.id]!==pj&&(!old||JSON.stringify({...old,id:undefined,maj:undefined})!==JSON.stringify({...pd,maj:undefined}))){lastSync["pp_"+e.id]=pj;api.set("passeports",e.passeport,pd)}})}
// « À revoir à la maison » : techniques du dernier cours suivi par l'élève où des techniques sont notées (son programme à lui, sinon celles du cours).
function aRevoir(e){const c=coursFaits().filter(x=>x.presences?.[e.id]==="P"&&techDe(x,e).length).pop();return c?{date:c.date,t:techDe(c,e)}:null}
const techDe=(c,e)=>{const p=c.programmes?.[e.id]?.t||[];return(p.length?p:c.techniques||[]).filter(id=>S.techniques[id])};
/* Les cours de l'élève, pour ses statistiques (voir stats.js). Si son programme diffère de celui du cours, le temps par catégorie est calculé sur le sien.
   Limité aux 400 derniers cours (environ 4 ans) pour garder une fiche légère. */
function seancesDe(e){return coursFaits().filter(c=>c.presences?.[e.id]).slice(-400).map(c=>{const s=c.presences[e.id],o={d:c.date,s};if(s!=="P")return o;
 const du=Number(c.duree)||120,t=techDe(c,e),co=(c.techniques||[]).filter(id=>S.techniques[id]),perso=t.length!==co.length||t.some(id=>!co.includes(id));
 return{...o,h:Math.round(du/6)/10,t,m:Object.fromEntries(Object.entries(perso?themesDe(t,du):tempsPar(c)).filter(([,v])=>Number(v)>0).map(([k,v])=>[k,Number(v)]))}})}
/* Comparaison sans tenir compte de l'ordre des champs : Firestore peut les rendre dans un autre ordre. */
const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
const ptoken=()=>{const c="abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";return [...crypto.getRandomValues(new Uint32Array(22))].map(x=>c[x%c.length]).join("")};
function passData(e,s){const cf=coursFaits(),c=cfg();let coursH=0;cf.forEach(x=>{if(x.presences?.[e.id]==="P")coursH+=(Number(x.duree)||120)/60});
 const st=vals("stages").filter(x=>x.date<=today()&&(x.presents||[]).includes(e.id)).sort((a,b)=>a.date<b.date?-1:1).map(x=>({date:x.date,titre:x.titre||"",heures:Number(x.heures)||Number(c.heuresStage)||5}));
 const r=x=>Math.round(x*10)/10;
 return{prenom:e.prenom||"",nom:e.nom||"",club:c.nom,inscription:e.inscription||"",grade:Number(e.grade)||0,gradeNom:gnom(e.grade),dernierPassage:e.dernierPassage||"",
  heures:{total:s.tot,cours:r(coursH),stages:r(st.reduce((a,x)=>a+x.heures,0)),avant:Number(e.heuresTotalesAvant)||0,depuisGrade:s.h,cible:s.cible},
  assiduite:s.ass,stages:st,grades:(e.historiqueGrades||[]).map(x=>({date:x.date,grade:Number(x.grade)||0,nom:gnom(x.grade)})).sort((a,b)=>a.date<b.date?-1:1),maj:today()}}
/* ---------- Calculs ---------- */
const coursFaits=()=>vals("cours").filter(c=>c.statut==="fait").sort((a,b)=>a.date<b.date?-1:1);
/* Minutes par catégorie d'un cours. Si le temps n'est pas réparti mais que des techniques sont notées, la durée est partagée entre leurs catégories. */
const tempsPar=x=>{const t=(x.techniques||[]).filter(id=>S.techniques[id]);return t.length&&!Object.values(x.themes||{}).some(v=>Number(v)>0)?themesDe(t,Number(x.duree)||120):x.themes||{}};
function stat(e,days=90){
 const cf=coursFaits(),c=cfg();
 const since=e.dernierPassage||e.inscription||"0000";
 let h=Number(e.heuresInitiales)||0;
 const after=d=>e.dernierPassage?d>e.dernierPassage:d>=(e.inscription||"0000"); // le jour de l'inscription compte, pas celui du passage
 cf.forEach(x=>{if(after(x.date)&&x.presences?.[e.id]==="P")h+=(Number(x.duree)||120)/60});
 let hs=0;vals("stages").forEach(x=>{if(after(x.date)&&x.date<=today()&&(x.presents||[]).includes(e.id))hs+=Number(x.heures)||Number(c.heuresStage)||5});h+=hs;
 const cible=trouve(GL(),e.grade)?.h||90;
 const from=addDays(today(),-days),ins=e.inscription||"0000";
 const f=e.formule||"2",all=cf.filter(x=>x.date>=from&&x.date>=ins&&(!enPlus(c,x.date)||x.presences?.[e.id]==="P")),per=f[0]==="j"?all.filter(x=>dow(x.date)===Number(f.slice(1))):all;
 const p=per.filter(x=>x.presences?.[e.id]==="P").length,ex=per.filter(x=>x.presences?.[e.id]==="E").length;
 let ass=per.length?Math.round(p/per.length*100):null;
 if(f==="1"){const ws=new Set(all.map(x=>wk(x.date))),wp=new Set(all.filter(x=>x.presences?.[e.id]==="P").map(x=>wk(x.date)));ass=ws.size?Math.round(wp.size/ws.size*100):null}
 const hist=cf.filter(x=>x.presences?.[e.id]).slice(-8).reverse().map(x=>({date:x.date,s:x.presences[e.id],id:x.id}));
 const last=cf.filter(x=>x.presences?.[e.id]==="P").pop();
 const th={};cf.forEach(x=>{if(x.presences?.[e.id]==="P")Object.entries(tempsPar(x)).forEach(([k,v])=>th[k]=(th[k]||0)+Number(v||0))});
 // Total depuis le début : heures d'avant l'appli (ou, si non remplies et aucun passage fait dans l'appli, les heures reprises du grade en cours) + tout ce qui est noté dans l'appli.
 let tot=Number(e.heuresTotalesAvant)||(!(e.historiqueGrades||[]).length?Number(e.heuresInitiales)||0:0);cf.forEach(x=>{if(x.presences?.[e.id]==="P")tot+=(Number(x.duree)||120)/60});vals("stages").forEach(x=>{if(x.date<=today()&&(x.presents||[]).includes(e.id))tot+=Number(x.heures)||Number(c.heuresStage)||5});
 return{h:Math.round(h*10)/10,tot:Math.round(tot*10)/10,hs,cible,pct:Math.min(100,Math.round(h/cible*100)),ass,p,ex,n:per.length,hist,last:last?.date,th}}
function cotis(e){
 /* statut calculé uniquement à partir de la date de validité */
 if(!e.cotisationEcheance)return["Date à remplir","mute"];
 if(e.cotisationEcheance<today())return["En retard","bad"];
 if(addDays(today(),payWin(e))>=e.cotisationEcheance)return["Bientôt à payer","warn"];
 return["À jour","ok"]}
function assur(e){if(!e.assurance)return["—","mute"];return e.assurance<today()?["Expirée","bad"]:addDays(today(),30)>=e.assurance?["Expire bientôt","warn"]:["Valide","ok"]}
const SL={P:"Présent",E:"Excusé",A:"Absent"},SC={P:"ok",E:"warn",A:"bad"};
const PAY={mois:["Par mois",1,7],trimestre:["Par trimestre",3,30],annee:["Par année",12,30]};
const addMonths=(d,n)=>{const x=new Date(d+"T12:00"),day=x.getDate();x.setMonth(x.getMonth()+n);if(x.getDate()<day)x.setDate(0);return iso(x)};
const payL=e=>PAY[e.paiement]?.[0]||"Non précisé";
/* fenêtre de rappel : 7 jours pour un paiement au mois, 30 jours sinon */
const payWin=e=>PAY[e.paiement]?.[2]||30;
const JN=["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
const dow=d=>new Date(d+"T12:00").getDay();
const wk=d=>{const x=new Date(d+"T12:00");x.setDate(x.getDate()-((x.getDay()+6)%7));return iso(x)};
/* Formule : "2" = tous les cours (défaut), "j1"/"j4" = 1 cours par semaine, jour fixe, "1" = 1 cours par semaine, jour au choix */
const formules=()=>[["2","2 cours par semaine (tous les cours)"],...cfg().jours.map(j=>["j"+j,"1 cours par semaine, le "+JN[j]]),["1","1 cours par semaine, jour au choix"]];
const fLabel=e=>{const f=e.formule||"2";return f==="2"?"2 cours / sem.":f==="1"?"1 cours / sem.":"1 cours / sem. ("+(JN[Number(f.slice(1))]||"?")+")"};
/* 1 = attendu, 0.5 = peut venir (1 cours au choix, pas encore venu cette semaine), 0 = pas attendu */
function attendu(e,date){const f=e.formule||"2";if(e.inscription&&e.inscription>date)return 0;
 if(enPlus(cfg(),date)&&f[0]!=="j")return 0.5; // cours en plus : chacun peut venir, personne n'est noté absent d'office
 if(f==="2")return 1;if(f[0]==="j")return dow(date)===Number(f.slice(1))?1:0;
 const w=wk(date);return vals("cours").some(c=>c.date!==date&&c.date<date&&wk(c.date)===w&&c.presences?.[e.id]==="P")?0:0.5}
const nextCourse=()=>prochainCours(cfg())||today();
/* À montrer dans la liste d'appel : attendu selon sa formule, ou a répondu « je viens » */
const vientPeut=(e,date)=>attendu(e,date)>0||reponse(e,date)===true;

/* ---------- Rendu ---------- */
const V={};
/* ---------- Appel rapide (téléphone) ---------- */
let Q=null;
function qInit(date){const c=cfg(),t=today();let sv=null;try{sv=JSON.parse(localStorage.getItem("wt-appel")||"null")}catch{}if(sv&&sv.date<addDays(t,-1))sv=null;
 if(!date&&sv?.date)date=sv.date;date=date||(jourPrevu(c,t)&&!estBloque(c,t)?t:nextCourse());const x=vals("cours").find(k=>k.date===date);
 Q={date,pres:{...(x?.presences||{}),...(sv?.date===date?sv.pres:{})},id:x?.id||null}}
/* l'appel en cours est gardé sur le téléphone tant qu'il n'est pas enregistré (coupure, déconnexion automatique) */
const qKeep=()=>{if(Q)localStorage.setItem("wt-appel",JSON.stringify({date:Q.date,pres:Q.pres}))};
V.appel=()=>{if(!Q)qInit();
 const all=actifs().filter(e=>!e.inscription||e.inscription<=Q.date||Q.pres[e.id]),att=all.filter(e=>vientPeut(e,Q.date)),oth=all.filter(e=>!vientPeut(e,Q.date));
 const v=Object.values(Q.pres),np=v.filter(x=>x==="P").length;
 const row=e=>{const st=Q.pres[e.id];return `<div class="qrow ${st||""}" data-a="qtap" data-id="${esc(e.id)}"><span class="qchk">${st==="P"?"✓":st||""}</span><span class="qn"><b>${esc(nom(e))}</b><span class="small mute">${gname(e.grade||0)}${attendu(e,Q.date)===0.5?" · 1 cours au choix":""}${{true:' · <b class="ok">a dit : je viens</b>',false:' · <b class="warn">a dit : je ne viens pas</b>'}[reponse(e,Q.date)]||""}</span></span><button type="button" class="qb E ${st==="E"?"on":""}" data-a="qset" data-id="${esc(e.id)}" data-s="E" aria-label="Excusé">E</button><button type="button" class="qb A ${st==="A"?"on":""}" data-a="qset" data-id="${esc(e.id)}" data-s="A" aria-label="Absent">A</button></div>`};
 return `<div class="qhead"><h2 style="margin:0">Appel</h2><input id="q_date" type="date" value="${esc(Q.date)}" aria-label="Date du cours"></div>
 <p class="small mute" style="margin:6px 0 10px">Touchez un nom : présent. E = excusé, A = absent. Ceux qui ont prévenu qu'ils ne viennent pas sont notés excusés à l'enregistrement. ${att.length} attendu${att.length>1?"s":""} ce ${JN[dow(Q.date)]}.</p>
 <div class="qlist">${att.map(row).join("")||'<p class="empty">Aucun élève attendu ce jour.</p>'}</div>
 ${oth.length?`<details class="qoth" ${oth.some(e=>Q.pres[e.id])?"open":""}><summary>+ Autres élèves (${oth.length})</summary><div class="qlist">${oth.map(row).join("")}</div></details>`:""}
 <div class="qbar"><button type="button" data-a="qall">Tous présents</button><span class="qcnt"><b>${np}</b> présent${np>1?"s":""}</span><button type="button" class="p" data-a="qsave">Enregistrer</button></div>`};
function render(){
 view=(location.hash.slice(1)||"accueil");if(!V[view])view="accueil";
 document.querySelectorAll("nav a").forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#"+view));
 $("clubName").textContent=cfg().nom;
 $("main").innerHTML=V[view]();
}
addEventListener("hashchange",render);

let hp=30; // période de l'accueil : 30 ou 91 jours
function techSeen(days){const from=addDays(today(),-days),cs=coursFaits().filter(c=>c.date>=from&&c.date<=today()),k={};
 cs.forEach(c=>{const ids=new Set([...(c.techniques||[]),...Object.values(c.programmes||{}).flatMap(x=>x.t||[])]);ids.forEach(id=>{if(S.techniques[id])k[id]=(k[id]||0)+1})});
 const all=techs().map(t=>[t,k[t.id]||0]);return{n:cs.length,used:cs.some(c=>(c.techniques||[]).length||c.programmes),
  plus:all.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5),moins:all.sort((a,b)=>a[1]-b[1]||lv(a[0])-lv(b[0])).slice(0,5)}}
V.accueil=()=>{
 const el=actifs(),nc=nextCourse(),oui=el.filter(e=>reponse(e,nc)===true),non=el.filter(e=>reponse(e,nc)===false),att=el.filter(e=>reponse(e,nc)===null&&attendu(e,nc)>0),annu=(cfg().annules||[]).filter(d=>d>=today()&&jourPrevu(cfg(),d)).sort().slice(0,3);
 const stg=vals("stages").filter(s=>s.date>=today()).sort((a,b)=>a.date<b.date?-1:1)[0],ins=stg?(stg.inscrits||[]).map(id=>S.eleves[id]).filter(Boolean):[];
 const st=el.map(e=>[e,stat(e,hp)]).sort((a,b)=>(a[1].ass??101)-(b[1].ass??101));
 const ts=techSeen(hp),nd=dues().length,lbl=hp===30?"1 mois":"3 mois";
 const chip=(e,k)=>`<a href="#" class="hchip ${k==="may"?k:""}" data-a="fiche" data-id="${esc(e.id)}">${esc(nom(e))}</a>`;
 const tl=(l,cls)=>l.length?`<ol class="hlist">${l.map(([t,n])=>`<li><span>${esc(t.nom)}<br><span class="small mute">${esc(cnom(t.categorie))}</span></span><b class="${cls}">${n?n+" cours":"jamais"}</b></li>`).join("")}</ol>`:'<p class="small mute">Rien sur la période.</p>';
 return `<button class="p hbtn happel" data-a="appel">Faire l'appel</button><div class="hgrid">
 ${privBox()}
 <section class="card hcard"><h3>Prochain cours · ${esc(fds(nc))}</h3>
  <p class="hbig"><b>${oui.length}</b> ${oui.length>1?"viennent":"vient"} <span class="small mute">· ${non.length} ne ${non.length>1?"viennent":"vient"} pas · ${att.length} sans réponse</span></p>
  ${oui.length?`<p class="hrep ok">✓ ${oui.length>1?"Viennent":"Vient"}</p><div class="hchips">${oui.map(chip).join("")}</div>`:""}
  ${non.length?`<p class="hrep warn">✗ Ne ${non.length>1?"viennent":"vient"} pas</p><div class="hchips">${non.map(chip).join("")}</div>`:""}
  ${att.length?`<p class="hrep mute">Pas encore répondu</p><div class="hchips">${att.map(e=>chip(e,"may")).join("")}</div>`:""}
  <button class="hbtn" style="margin-top:8px" data-a="grpM">✉️ Envoyer un message aux élèves</button>
  <button class="x small mute" style="width:100%;margin-top:4px" data-a="annul" data-d="${nc}">Pas de cours ce jour-là ?</button>
  ${annu.map(d=>`<p class="small" style="margin:6px 0 0">Pas de cours <b>${esc(fds(d))}</b> <button type="button" class="s" data-a="remet" data-d="${d}">Remettre</button></p>`).join("")}</section>
 <section class="card hcard"><h3>Prochain stage</h3>${stg?`<p style="margin:0"><b>${esc(stg.titre)}</b> · ${esc(fds(stg.date))}</p>
  <p class="hbig"><b>${ins.length}</b> inscrit${ins.length>1?"s":""}</p><div class="hchips">${ins.map(chip).join("")||'<span class="small mute">Personne pour l\'instant.</span>'}</div><a href="#stages" class="small">Voir le stage</a>`:'<p class="mute small">Aucun stage à venir.</p><a href="#stages" class="small">Créer un stage</a>'}</section>
 <div class="hper"><span class="small mute">Période :</span><button type="button" class="${hp===30?"on":""}" data-a="hper" data-d="30">1 mois</button><button type="button" class="${hp===91?"on":""}" data-a="hper" data-d="91">3 mois</button></div>
 <section class="card hcard"><h3>Présences par élève · ${lbl}</h3>
  ${st.length?`<ul class="hlist">${st.map(([e,s])=>`<li data-a="fiche" data-id="${esc(e.id)}" style="cursor:pointer"><span><b>${esc(nom(e))}</b><br><span class="small mute">${s.p} présence${s.p>1?"s":""}${s.last?" · dernière "+esc(fds(s.last)):""}</span></span><span class="hpct"><span class="pr ${s.ass!==null&&s.ass<50?"low":""}"><i style="width:${s.ass||0}%"></i></span><b>${s.ass===null?"—":s.ass+"%"}</b></span></li>`).join("")}</ul>`:'<p class="mute small">Aucun élève.</p>'}
  <p class="small mute" style="margin-bottom:0">% calculé sur les cours où l'élève est attendu (1 ou 2 cours par semaine). Les plus bas en haut.</p></section>
 <section class="card hcard"><h3>Techniques · ${lbl}</h3>
  ${!vals("techniques").length?'<p class="small mute">Aucune technique enregistrée.</p>':!ts.used?`<p class="small mute">Pas encore de techniques notées dans les cours de la période (${ts.n} cours). Elles se remplissent quand Seb note les techniques d'un cours.</p>`:`<div class="f2"><div><h4>Les plus vues</h4>${tl(ts.plus,"ok")}</div><div><h4>Les moins vues</h4>${tl(ts.moins,"warn")}</div></div>`}</section>
 ${(()=>{const w=vals("messages").filter(m=>m.de==="eleve"&&!m.lu&&S.eleves[m.eleveId]&&!(m.priveId&&S.prives[m.priveId]&&etatPrive(S.prives[m.priveId],today())==="attente")).sort((a,b)=>(a.cree||"")<(b.cree||"")?1:-1);return w.length?`<section class="card hcard al"><h3>De la part des élèves (${w.length})</h3><ul class="hlist">${w.map(m=>`<li><span><b>${esc(nom(S.eleves[m.eleveId]))}</b> · <span class="small mute">${esc(m.type||"Message")} · ${esc(fds(m.date))}</span>${m.citation?`<br><span class="small mute">En réponse à : « ${esc(m.citation)} »</span>`:""}<br><span class="small" style="white-space:pre-wrap">${esc(m.texte)}</span></span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="s" data-a="mRep" data-id="${esc(m.id)}" data-e="${esc(m.eleveId)}">Répondre</button><button class="s" data-a="mVu" data-id="${esc(m.id)}">Vu</button></span></li>`).join("")}</ul></section>`:""})()}
 ${vals("inscriptions").length?`<a href="#eleves" class="card hcard al" style="color:inherit;text-decoration:none"><b>${vals("inscriptions").length}</b> nouvelle${vals("inscriptions").length>1?"s":""} inscription${vals("inscriptions").length>1?"s":""} à activer</a>`:""}
 ${vals("demandes").length?`<a href="#reglages" class="card hcard al" style="color:inherit;text-decoration:none"><b>${vals("demandes").length}</b> demande d'accès professeur à accepter</a>`:""}
 ${(()=>{const k=cmdCounts(),p=[[k.enc,"à encaisser auprès de l'élève"],[k.fed,"à payer à la fédération"],[k.rem,"à donner à l'élève"]].filter(x=>x[0].length).map(([a,l])=>`<b>${a.length}</b> ${l}`);return p.length?`<a href="#commandes" class="card hcard al" style="color:inherit;text-decoration:none">👕 Vêtements : ${p.join(" · ")}</a>`:""})()}
 ${nd?`<a href="#rappels" class="card hcard al" style="color:inherit;text-decoration:none"><b>${nd}</b> rappel${nd>1?"s":""} cotisation / assurance à envoyer</a>`:""}
 </div>`};
let fq="",fg="",fs="actifs";
V.eleves=()=>{
 let el=vals("eleves").sort((a,b)=>nom(a).localeCompare(nom(b)));
 return `<div class="bar"><h2>Élèves</h2>
  <input id="fq" type="search" placeholder="Rechercher un nom…" value="${esc(fq)}" aria-label="Rechercher">
  <select id="fg" aria-label="Grade"><option value="">Tous les grades</option>${GL().map(g=>`<option value="${g.id}" ${fg===String(g.id)?"selected":""}>${esc(g.nom)}</option>`).join("")}</select>
  <select id="fs" aria-label="Statut"><option value="actifs">Actifs</option><option value="tous" ${fs==="tous"?"selected":""}>Tous</option><option value="inactifs" ${fs==="inactifs"?"selected":""}>Inactifs</option></select>
  <button class="p" data-a="newEleve">+ Nouvel élève</button><button data-a="bulkM">+ Plusieurs élèves</button><button data-a="csvEleves">Export CSV</button></div>
  ${inscrBox()}<div id="elist">${eleveTable()}</div>`};
function inscrBox(){const l=vals("inscriptions").sort((a,b)=>(a.cree||"")<(b.cree||"")?-1:1);if(!l.length)return "";
 return `<div class="card mb" style="border:2px solid var(--warn);margin-bottom:16px"><h3>Nouvelles inscriptions à activer</h3><p class="small mute">L'élève a rempli sa fiche lui-même. Choisissez la date d'inscription et cochez si la cotisation est payée : à l'activation, ses heures commencent à compter à partir de cette date.</p>
 ${l.map(q=>`<div style="border-top:1px solid var(--line);padding:10px 0"><b>${esc((q.prenom||"")+" "+(q.nom||""))}</b> <span class="small mute">· envoyée le ${esc(fds((q.cree||"").slice(0,10)))}</span><br>
  <span class="small">${esc(q.tel||"")} · ${esc(q.email||"")}<br>${esc(q.adresse||"")}<br>${esc(fLabel(q))} · paiement ${esc(payL(q).toLowerCase())}${q.medical?`<br>Médical : ${esc(q.medical)}`:""}</span>
  <div class="f2" style="margin-top:8px"><label>Date d'inscription<input type="date" id="ia_${esc(q.id)}" value="${today()}"></label><label style="align-self:end"><input type="checkbox" id="ip_${esc(q.id)}" checked style="width:auto"> Cotisation payée (${esc(payL(q).toLowerCase())})</label></div>
  <div class="bar" style="margin:8px 0 0"><button class="p s" data-a="iOk" data-id="${esc(q.id)}">Activer la fiche</button><button class="s" data-a="iNo" data-id="${esc(q.id)}">Refuser</button></div></div>`).join("")}</div>`}
function eleveTable(){
 const el=vals("eleves").filter(e=>(fs==="tous"||(fs==="actifs")===(e.actif!==false))&&(!fg||String(e.grade||0)===fg)&&(!fq||nom(e).toLowerCase().includes(fq.toLowerCase()))).sort((a,b)=>nom(a).localeCompare(nom(b)));
 if(!el.length)return `<p class="empty">Aucun élève${vals("eleves").length?" ne correspond aux filtres":" pour l'instant. Ajoutez le premier avec « + Nouvel élève »"}.</p>`;
 return `<table class="stack"><thead><tr><th>Élève</th><th>Grade</th><th>Progression vers le grade suivant</th><th>Assiduité 90 j</th><th>Cotisation</th><th>Dernière présence</th></tr></thead><tbody>
 ${el.map(e=>{const s=stat(e),c=cotis(e);return `<tr class="cl" data-a="fiche" data-id="${esc(e.id)}"><td><div class="who"><span class="av">${esc(ini(e))}</span><span><b>${esc(nom(e))}</b><br><span class="small mute">${esc(fLabel(e))}</span>${!e.tel||!e.email||!e.adresse||!e.nom?' <span class="tag warn">fiche à compléter</span>':""}</span>${e.actif===false?' <span class="tag mute">inactif</span>':""}</div></td><td>${gname(e.grade||0)}</td><td><div class="pr"><i style="width:${s.pct}%"></i></div><span class="small">${s.h} / ${s.cible} h</span></td><td>${s.ass===null?"—":s.ass+"%"}</td><td><span class="tag ${c[1]}">${c[0]}</span></td><td>${esc(s.last?fds(s.last):"—")}</td></tr>`}).join("")}</tbody></table>`}

V.cours=()=>CAL.page(); // une semaine à la fois, voir calendrier.js

/* ---------- Techniques & programme (réservé au prof) ---------- */
const DEFAULT_TECH=[["Formes","1re forme : Siu Nim Tao",1],["Formes","2e forme : Chum Kiu",5],["Formes","3e forme : Biu Jee",9],
 ["Chi Sao","Chi Sao à une main (Dan Chi Sao)",2],["Chi Sao","Chi Sao à deux mains : Poon Sao",3],["Chi Sao","Chi Sao à deux mains : Luk Sao",4],["Chi Sao","Chi Sao libre",6],
 ["Mouvements de bras","Tan Sao",1],["Mouvements de bras","Bong Sao",1],["Mouvements de bras","Fook Sao",1],["Mouvements de bras","Pak Sao",1],["Mouvements de bras","Lap Sao",2],["Mouvements de bras","Bil Sao",3],
 ["Déplacements","Falling Step (pas tombant)",3],["Déplacements","Pas croisé arrière (Long Step Back)",4],["Déplacements","Pas croisé avant (Long Step)",4],
 ["Défenses","Défense contre coup de poing haut",1],["Défenses","Défense contre coup de poing bas",2],["Défenses","Défense contre un crochet",3],
 ["Sparring","Sparring léger contrôlé",2],["Sparring","Sparring avec contraintes (Chi Sao vers frappe)",3],["Sparring","Sparring libre",5],
 ["Jambes et armes","Coups de pied bas",5],["Jambes et armes","Bâton long (Luk Dim Boon Kwun)",10],["Jambes et armes","Couteaux papillons (Baat Jaam Dao)",12]];
const lv=t=>Number(t.grade)||0;
const capG=g=>niveauVise(GL(),g); // on travaille jusqu'au niveau du grade suivant
/* niveau réel d'un élève : son grade + 1, ou plus si Seb l'a relevé (expérience dans d'autres arts martiaux) */
const capE=e=>Math.max(capG(e?.grade),Number(e?.niveauPratique)||0);
const okE=(e,t)=>lv(t)<=capE(e)||(e?.debloque||[]).includes(t.categorie);
const grpEl=()=>P.grp.map(id=>S.eleves[id]).filter(Boolean);
/* sans élève choisi, on se base sur tous les élèves actifs : le programme peut se préparer avant de savoir qui vient */
const grpNiv=()=>{const g=grpEl();return g.length?g:actifs()};
const okG=t=>grpNiv().every(e=>okE(e,t));
const grpCap=()=>{const g=grpNiv();return g.length?Math.min(...g.map(capE)):1};
let tsub="prep",tc="";
const P={date:"",grp:[],mode:"",sel:[],nb:6,per:null,open:null};
function techShare(n=8){const cs=coursFaits().filter(c=>(c.techniques||[]).length).slice(-n),k={};
 cs.forEach(c=>c.techniques.forEach(id=>{const t=S.techniques[id];if(t)k[t.categorie]=(k[t.categorie]||0)+1}));return{k,tot:Object.values(k).reduce((a,b)=>a+b,0),cs}}
function tdraw(ok,n){const pool={};techs().filter(ok).forEach(t=>(pool[t.categorie]=pool[t.categorie]||[]).push(t));
 Object.values(pool).forEach(a=>a.sort(()=>Math.random()-.5));const sh=techShare().k,cs=Object.keys(pool).sort((a,b)=>((sh[a]||0)-(sh[b]||0))||(Math.random()-.5)),out=[];
 while(out.length<n&&cs.some(c=>pool[c].length))for(const c of cs){if(out.length>=n)break;const x=pool[c].shift();if(x)out.push(x.id)}return out}
/* répartition du temps par catégorie, arrondie à 5 minutes */
function themesDe(ids,dur){const cnt={},th={};ids.forEach(id=>{const k=S.techniques[id].categorie;cnt[k]=(cnt[k]||0)+1});cats().forEach(k=>th[k]=Math.round(dur*(cnt[k]||0)/Math.max(1,ids.length)/5)*5);return th}
const tname=id=>S.techniques[id]?.nom||"";
function tlist(ok,sel,attr,gere){return cats().map(c=>{const l=techs().filter(t=>t.categorie===c).sort((a,b)=>lv(a)-lv(b)||a.nom.localeCompare(b.nom));return l.length||gere?`<div><h3 style="font-size:18px;margin:12px 0 6px;color:var(--red)">${esc(cnom(c))}</h3>${l.map(t=>{const off=!ok(t);return `<div style="display:flex;gap:4px;align-items:center;border-bottom:1px solid var(--line)"><label class="small" style="flex:1;display:flex;gap:10px;align-items:center;padding:6px 0"><input type="checkbox" ${attr} value="${esc(t.id)}" ${sel.includes(t.id)?"checked":""} style="width:22px;height:22px;accent-color:var(--red);flex:none"><span style="flex:1">${esc(t.nom)}</span><span class="${off?"warn":"mute"}">${off?"au-dessus du niveau":"niveau "+lv(t)}</span></label>${gere?`<button type="button" class="s" style="flex:none;min-width:40px;min-height:40px;background:none;border:0;color:var(--mute)" data-a="retTech" data-id="${esc(t.id)}" aria-label="Retirer ${esc(t.nom)}">✕</button>`:""}</div>`}).join("")}${gere?`<div style="padding:8px 0"><button type="button" class="s" data-a="newTech" data-cat="${esc(c)}">+ Ajouter</button></div>`:""}</div>`:""}).join("")}
V.techniques=()=>{
 const sub=`<div class="tabs" style="padding:0;margin-bottom:18px">${[["prep","Préparer le cours"],["bilan","Bilan"],["liste","Liste & niveaux"]].map(([k,l])=>`<button type="button" class="${tsub===k?"on":""}" data-a="tsub" data-t="${k}">${l}</button>`).join("")}</div>`;
 if(!vals("techniques").length)return `<div class="bar"><h2>Techniques &amp; programme</h2></div><div class="card"><p>Aucune technique pour l'instant.</p><button class="p" data-a="seedTech">Ajouter la liste des techniques du club (${DEFAULT_TECH.length})</button> <button data-a="newCat">+ Catégorie</button> <button data-a="newTech">+ Technique</button></div>`;
 return `<div class="bar"><h2>Techniques &amp; programme</h2></div>${sub}${TV[tsub]()}`};
const TV={};
TV.prep=()=>{if(!P.date)P.date=nextCourse();
 const el=actifs(),g=P.grp.map(id=>S.eleves[id]).filter(Boolean),max=grpCap(),chosen=P.sel.filter(id=>S.techniques[id]),deja=(vals("cours").find(c=>c.date===P.date)?.techniques||[]).filter(id=>S.techniques[id]);
 const left=`<div class="card mb" style="padding:16px"><h3>1. Quand, et avec qui ?</h3><label>Date du cours<input id="p_date" type="date" value="${esc(P.date)}"></label>
  <div class="bar" style="margin:6px 0"><button type="button" class="s" data-a="patt">Prendre les élèves attendus ce jour</button></div>
  <div class="chips">${el.slice().sort((a,b)=>attendu(b,P.date)-attendu(a,P.date)).map(e=>`<button type="button" class="chip ${P.grp.includes(e.id)?"on":""}" data-a="pg" data-id="${esc(e.id)}">${esc(nom(e))} · ${gname(e.grade||0)}${attendu(e,P.date)?"":" · pas attendu"}</button>`).join("")}</div>
  <p class="small mute">${g.length?`${g.length} élève${g.length>1?"s":""}. Le tirage au sort reste au niveau de tout le groupe (niveau ${max}, plus ce qui est débloqué pour tous). Vous pouvez toujours cocher autre chose.`:"Choisir les élèves est facultatif : vous pouvez prévoir la séance sans eux et faire l'appel le jour du cours."}</p></div>
  <div class="card mb" style="padding:16px;margin-top:16px"><h3>2. Comment faire le programme ?</h3>
  <div class="bar" style="margin:0"><button type="button" class="${P.mode==="rnd"?"p":""}" data-a="pm" data-m="rnd">Programme aléatoire</button><button type="button" class="${P.mode==="moi"?"p":""}" data-a="pm" data-m="moi">Je fais mon programme</button></div>
  ${P.mode==="rnd"?`<label>Nombre de techniques<input id="p_nb" type="number" min="1" max="15" value="${P.nb}"></label><div><button type="button" data-a="pagain">Retirer au sort</button></div>`:""}
  ${P.mode==="moi"?`<p class="small mute">Cochez les techniques. « Au-dessus du niveau » est une simple indication : tout reste cochable. Touchez ✕ pour retirer une technique de la liste.</p>${tlist(okG,P.sel,'data-ps="1"',true)}<div class="bar" style="margin:12px 0 0"><button type="button" data-a="newCat">+ Nouvelle catégorie</button></div>`:""}</div>`;
 const right=`${chosen.length?`<div class="card"><h3>3. Programme commun : ${chosen.length} technique${chosen.length>1?"s":""}</h3><ol>${chosen.map(id=>`<li>${esc(tname(id))} <span class="small mute">· ${esc(cnom(S.techniques[id].categorie))}</span></li>`).join("")}</ol>
  ${!g.length&&deja.length?`<p class="small warn">Une séance est déjà notée à cette date (${deja.map(id=>esc(tname(id))).join(", ")}). Ce programme la remplacera.</p>`:""}
  ${P.per?"":`<div class="bar" style="margin:0">${g.length?`<button type="button" class="p" data-a="pper">Passer au programme de chaque élève</button>`:`<button type="button" class="p" data-a="pseance">${deja.length?"Remplacer":"Enregistrer"} la séance du ${esc(fds(P.date))}</button>`}${P.mode==="rnd"?`<button type="button" data-a="pm" data-m="moi">Modifier à la main</button>`:""}</div>`}</div>`:`<div class="card"><h3>3. Programme du cours</h3><p class="small mute">Choisissez une façon de faire le programme à l'étape 2 : il s'affichera ici.</p></div>`}
  ${P.per?`<div class="card" style="margin-top:16px"><h3>4. Programme de chaque élève</h3><p class="small mute">Chacun reçoit le programme commun. Ajoutez ce qui correspond à son grade et une note : tout ira dans sa fiche, à la date du cours.</p>
  ${g.map(e=>{const p=P.per[e.id]||(P.per[e.id]={t:[...chosen],note:""});return `<details ${P.open===e.id?"open":""} data-o="${esc(e.id)}" style="border-top:1px solid var(--line);padding:8px 0"><summary style="cursor:pointer;min-height:36px"><b>${esc(nom(e))}</b> · ${gname(e.grade||0)}${capE(e)>capG(e.grade)||(e.debloque||[]).length?" · expérience":""} · ${p.t.length} technique${p.t.length>1?"s":""}</summary>
   <p class="small mute">${p.t.map(id=>esc(tname(id))).join(" · ")||"Aucune technique"}</p><button type="button" class="s" data-a="pextra" data-id="${esc(e.id)}">+ 2 techniques à son niveau, au hasard</button>
   ${tlist(t=>okE(e,t),p.t,`data-pe="${esc(e.id)}"`)}<label>Note de Seb pour ${esc(e.prenom||nom(e))}<textarea data-pnote="${esc(e.id)}">${esc(p.note)}</textarea></label></details>`}).join("")}
  <div class="bar" style="margin:10px 0 0"><button type="button" class="p" data-a="psave">Enregistrer dans les fiches élèves</button></div></div>`:""}`;
 return `<div class="cols2"><div>${left}</div><div>${right}</div></div>`};
TV.bilan=()=>{const {k,tot,cs}=techShare();if(!tot)return `<p class="empty">Le bilan apparaîtra après les premiers cours enregistrés avec leur programme.</p>`;
 const cu=catsUtiles(),fair=1/Math.max(1,cu.length),rows=cu.map(c=>[cnom(c),(k[c]||0)/tot]).sort((a,b)=>b[1]-a[1]),trop=rows.filter(r=>r[1]>fair*1.6).map(r=>r[0]),peu=rows.filter(r=>r[1]<fair*.5).map(r=>r[0]);
 return `<div class="cols2"><div><div class="card"><h3>${trop.length?esc(trop.join(" et "))+" : beaucoup travaillé ces derniers cours":"Travail bien réparti"}</h3><p class="small mute">Sur les ${cs.length} derniers cours, part de chaque catégorie dans les techniques travaillées.</p>
 ${rows.map(([c,v])=>`<div class="row"><span>${esc(c)}</span><div class="pr"><i style="width:${Math.round(v*100)}%;background:${trop.includes(c)?"var(--red)":peu.includes(c)?"var(--gold)":"var(--ok)"}"></i></div><em>${Math.round(v*100)}%</em></div>`).join("")}
 <p class="note small">${trop.length?`Trop : <b>${esc(trop.join(", "))}</b>. `:""}${peu.length?`Pas assez : <b>${esc(peu.join(", "))}</b>. `:""}Le programme aléatoire choisit d'abord les catégories les moins travaillées.</p></div></div>
 <div><div class="card"><h3>Derniers cours</h3>${cs.slice().reverse().map(c=>`<p class="small" style="margin:6px 0"><b>${esc(fds(c.date))}</b> · ${c.techniques.map(id=>esc(tname(id))).filter(Boolean).join(", ")}</p>`).join("")}</div></div></div>`};
TV.liste=()=>{const t=techs().filter(x=>!tc||x.categorie===tc).sort((a,b)=>lv(a)-lv(b)||a.nom.localeCompare(b.nom));
 const used={};coursFaits().forEach(c=>(c.techniques||[]).forEach(id=>used[id]=(used[id]||0)+1));
 const ret=vals("techniques").filter(x=>x.retiree).sort((a,b)=>a.nom.localeCompare(b.nom));
 const nb={};techs().forEach(x=>nb[x.categorie]=(nb[x.categorie]||0)+1);
 return `<div class="card mb" style="padding:16px;margin-bottom:16px"><h3>Catégories</h3><p class="small mute">Touchez une catégorie pour y ajouter des détails ou la renommer.</p>
 <div class="chips">${catL().map(c=>`<button type="button" class="chip" data-a="editCat" data-id="${esc(c.id)}">${esc(c.nom)} <span class="small">(${nb[c.id]||0})</span></button>`).join("")}</div>
 <div class="bar" style="margin:12px 0 0"><button type="button" class="p" data-a="newCat">+ Nouvelle catégorie</button></div></div>
 <div class="bar"><select id="tc" aria-label="Catégorie"><option value="">Toutes les catégories</option>${catL().map(c=>`<option value="${esc(c.id)}" ${tc===c.id?"selected":""}>${esc(c.nom)}</option>`).join("")}</select><button class="p" data-a="newTech">+ Technique</button></div>
 <div class="note small" style="margin-bottom:14px">${cfg().programmeVisible?`<p style="margin:0 0 8px"><b class="ok">✓ Les élèves voient ce programme.</b> Chacun voit les techniques de son prochain grade, avec celles que vous avez cochées dans sa fiche.</p><button type="button" class="s" data-a="progVis" data-v="">Cacher aux élèves</button>`:`<p style="margin:0 0 8px"><b>Les élèves ne voient pas encore ce programme.</b> Vérifiez les niveaux ci-dessous, puis montrez-le : chacun verra les techniques de son prochain grade.</p><button type="button" class="p" data-a="progVis" data-v="1">Les niveaux sont bons : montrer aux élèves</button>`}</div>
 <p class="small mute">Le niveau est le grade à partir duquel on peut travailler la technique (un élève va jusqu'au grade suivant). Changez-le directement dans la liste.</p>
 <table class="stack"><thead><tr><th>Technique</th><th>Catégorie</th><th>Niveau</th><th>Travaillée</th></tr></thead><tbody>${t.map(x=>`<tr><td><a href="#" data-a="editTech" data-id="${esc(x.id)}"><b>${esc(x.nom)}</b></a>${okUrl(x.video)?' <span title="Vidéo ajoutée">🎬</span>':""}<div class="small mute">${esc(x.description||"")}</div></td><td>${esc(cnom(x.categorie))}</td><td><select data-tlv="${esc(x.id)}" aria-label="Niveau" style="width:auto">${niveaux().map(g=>`<option value="${g}" ${lv(x)===g?"selected":""}>niveau ${g}</option>`).join("")}</select></td><td>${used[x.id]||0} cours</td></tr>`).join("")}</tbody></table>
 ${ret.length?`<details style="margin-top:16px"><summary style="cursor:pointer;min-height:36px">Techniques retirées (${ret.length})</summary>${ret.map(x=>`<div class="bar" style="margin:6px 0"><span style="flex:1">${esc(x.nom)}</span><button type="button" class="s" data-a="remetTech" data-id="${esc(x.id)}">Remettre</button></div>`).join("")}</details>`:""}`};

V.materiel=()=>{
 const m=vals("materiel").sort((a,b)=>(a.categorie||"").localeCompare(b.categorie||"")||a.nom.localeCompare(b.nom));
 const tot=m.reduce((a,x)=>a+(Number(x.quantite)||0),0);
 return `<div class="bar"><h2>Matériel</h2><button class="p" data-a="newMat">+ Article</button><button data-a="csvMat">Export CSV</button></div>
 <div class="kpis"><div class="card kpi"><b>${m.length}</b><span>articles</span></div><div class="card kpi"><b>${tot}</b><span>pièces au total</span></div><div class="card kpi ${m.some(x=>x.etat==="À remplacer")?"al":""}"><b>${m.filter(x=>x.etat==="À remplacer").length}</b><span>à remplacer</span></div><div class="card kpi"><b>${m.filter(x=>x.pretA).length}</b><span>prêtés</span></div></div>
 ${m.length?`<table class="stack"><thead><tr><th>Article</th><th>Catégorie</th><th>Quantité</th><th>État</th><th>Emplacement</th><th>Prêté à</th></tr></thead><tbody>${m.map(x=>{const low=Number(x.seuil)>0&&Number(x.quantite)<=Number(x.seuil);return `<tr class="cl" data-a="editMat" data-id="${esc(x.id)}"><td><b>${esc(x.nom)}</b></td><td>${esc(x.categorie||"")}</td><td class="${low?"bad":""}">${Number(x.quantite)||0}${low?" (stock bas)":""}</td><td><span class="tag ${x.etat==="Bon"?"ok":x.etat==="Usé"?"warn":"bad"}">${esc(x.etat||"Bon")}</span></td><td>${esc(x.emplacement||"")}</td><td>${x.pretA&&S.eleves[x.pretA]?esc(nom(S.eleves[x.pretA])):"—"}</td></tr>`}).join("")}</tbody></table>`:'<p class="empty">Aucun matériel enregistré.</p>'}`};

/* ---------- Cours privés : demandes des élèves (voir prive.js) ---------- */
const privs=()=>vals("prives").filter(p=>S.eleves[p.eleveId]);
function privBox(){const t=today(),par=k=>privs().filter(p=>etatPrive(p,t)===k),att=par("attente").sort((a,b)=>(a.cree||"")<(b.cree||"")?-1:1),
 suite=[...par("propose"),...par("accepte").filter(p=>p.date>=t)].sort((a,b)=>a.date+a.heure<b.date+b.heure?-1:1),n=p=>`<a href="#" data-a="fiche" data-id="${esc(p.eleveId)}" style="color:inherit"><b>${esc(nom(S.eleves[p.eleveId]))}</b></a>`;
 return (att.length?`<section class="card hcard prive al"><h3>Demande${att.length>1?"s":""} de cours privé</h3>${att.map(p=>`<div class="pdem"><p style="margin:0">${n(p)}</p>${p.non?`<p class="small warn" style="margin:4px 0 0">Pas possible ${esc(p.non)}. Proposez un autre moment.</p>`:p.etat==="propose"?`<p class="small warn" style="margin:4px 0 0">Sans réponse à votre proposition (${esc(quandPrive(p))}).</p>`:""}
  <div class="vbtns"><button type="button" class="p" data-a="pvM" data-id="${esc(p.id)}">Proposer un moment</button><button type="button" data-a="pvNon" data-id="${esc(p.id)}">Refuser</button></div></div>`).join("")}</section>`:"")
 +(suite.length?`<section class="card hcard"><h3>Cours privés à venir</h3><ul class="hlist">${suite.map(p=>`<li><span>${n(p)}<br>${esc(quandPrive(p))}<br><span class="small mute">${esc(p.lieu)}</span> · <span class="small ${p.etat==="accepte"?"ok":"warn"}">${p.etat==="accepte"?"confirmé":"en attente de sa réponse"}</span></span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${p.etat==="propose"?`<button type="button" class="s" data-a="pvM" data-id="${esc(p.id)}">Modifier</button>`:""}<button type="button" class="s" data-a="pvNon" data-id="${esc(p.id)}">Annuler</button></span></li>`).join("")}</ul></section>`:"")}
const pvLieux=()=>[CHEZ,...SALLES.map(nomLieu)];
function pvM(id){const p=S.prives[id];if(!p)return;const f=!!p.date&&p.date>=today();let d=addDays(today(),1);while(pd(d).getDay()!==6)d=addDays(d,1);
 openM(`<form method="dialog">${head("Cours privé · "+esc(nom(S.eleves[p.eleveId]||{})))}<div class="mb"><label>Date<input id="pv_d" type="date" min="${today()}" value="${f?p.date:d}"></label>
 <div class="f2"><label>Début<input id="pv_h" type="time" value="${esc(p.heure||"14:00")}"></label><label>Durée<select id="pv_n">${DUREES.map(([v,l])=>`<option value="${v}" ${Number(p.duree)===v?"selected":""}>${l}</option>`).join("")}</select></label></div>
 <div><span class="small mute">Lieu</span><div class="chips" style="margin-top:4px">${pvLieux().map(l=>`<button type="button" class="chip ${l===(p.lieu||CHEZ)?"on":""}" data-a="pvLieu" data-l="${esc(l)}">${esc(l)}</button>`).join("")}</div></div>
 <label>Un mot (facultatif)<textarea id="pv_m"></textarea></label></div>
 <div class="mf"><button type="button" data-a="close">Retour</button><button type="button" class="p" data-a="pvOk" data-id="${esc(id)}">Envoyer la proposition</button></div></form>`,{t:"pv",lieu:p.lieu||CHEZ})}
// Refuser une demande, ou annuler un cours proposé ou confirmé
function pvNon(id){const p=S.prives[id];if(!p)return;const dem=etatPrive(p,today())==="attente";
 openM(`<form method="dialog">${head((dem?"Refuser la demande · ":"Annuler le cours privé · ")+esc(nom(S.eleves[p.eleveId]||{})))}<div class="mb">${dem?"":`<p style="margin:0">${esc(quandPrive(p))}, ${esc(p.lieu)}</p>`}<label>Un mot pour l'élève (facultatif)<textarea id="pv_m"></textarea></label></div>
 <div class="mf"><button type="button" data-a="close">Retour</button><button type="button" class="p" data-a="pvNonOk" data-id="${esc(id)}">${dem?"Envoyer le refus":"Annuler le cours"}</button></div></form>`,{t:"pv"})}
// Réponse de Seb : message à l'élève (avec notification), et les messages de l'élève sur cette demande sont vus
function pvDire(p,texte){vals("messages").filter(m=>m.priveId===p.id&&m.de==="eleve"&&!m.lu).forEach(m=>api.update("messages",m.id,{lu:true}));
 api.add("messages",{eleveId:p.eleveId,de:"prof",type:"Cours privé",texte,priveId:p.id,date:today(),lu:false,cree:new Date().toISOString()})}

/* ---------- Vêtements : commandes des élèves (boutique de la fédération) ---------- */
const SHOP="https://ewto-shop.de/";
const PROFS=["Sébastien"];
const pourN=p=>p==="Sébastian"?"Sébastien":p||""; // ancienne orthographe // commandes pour un professeur (pas de fiche élève)
const TAILLES=["S","M","L","XL","2XL","W-L","W-XL","W-2XL","Ü1","Ü2"]; // tailles de la boutique EWTO (W = femme, Ü = grandes tailles)
const CSTEPS=[["paye","Payé par l'élève"],["federation","Payé à la fédération"],["recu","Reçu de la fédération"],["donne","Donné à l'élève"]];
const cmdTot=c=>Math.round((Number(c.prix)||0)*(Number(c.quantite)||1)*100)/100;
const eur=n=>(Math.round(n*100)/100).toLocaleString("fr-BE",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})+" €";
const okUrl=u=>/^https:\/\//.test(u||"");
function cmdCounts(){const c=vals("commandes");return{enc:c.filter(x=>!x.paye),fed:c.filter(x=>!x.federation),att:c.filter(x=>x.federation&&!x.recu),rem:c.filter(x=>x.recu&&!x.donne)}}
let cflt="cours";
V.commandes=()=>{const k=cmdCounts(),all=vals("commandes").sort((a,b)=>(!!b.pour-!!a.pour)||((a.cree||"")<(b.cree||"")?1:-1)),l=cflt==="cours"?all.filter(c=>!c.donne):all,
 fedSum=k.fed.filter(x=>x.paye).reduce((a,x)=>a+cmdTot(x),0);
 return `<div class="bar"><h2>Vêtements</h2><button class="p" data-a="newCmd">+ Commande</button><a href="${SHOP}" target="_blank" rel="noopener" class="small">Boutique EWTO</a></div>
 <div class="kpis"><div class="card kpi ${k.enc.length?"al":""}"><b>${k.enc.length}</b><span>pas encore payée${k.enc.length>1?"s":""} par l'élève</span></div><div class="card kpi ${k.fed.length?"al":""}"><b>${k.fed.length}</b><span>à payer à la fédération${fedSum?` (${eur(fedSum)} déjà encaissés)`:""}</span></div><div class="card kpi"><b>${k.att.length}</b><span>en attente de la fédération</span></div><div class="card kpi ${k.rem.length?"al":""}"><b>${k.rem.length}</b><span>à donner à l'élève</span></div></div>
 <div class="hper" style="margin-bottom:12px"><button type="button" class="${cflt==="cours"?"on":""}" data-a="cFlt" data-f="cours">En cours</button><button type="button" class="${cflt==="tout"?"on":""}" data-a="cFlt" data-f="tout">Toutes</button></div>
 ${l.length?`<div class="grid">${l.map(cmdCard).join("")}</div>`:`<p class="empty">${all.length?"Toutes les commandes ont été données aux élèves.":"Aucune commande. Les élèves commandent depuis leur espace (onglet Vêtements), ou ajoutez-en une avec « + Commande »."}</p>`}
 <p class="small mute">Touchez une étape pour la cocher (avec la date du jour) ou la décocher. Quand vous cochez « Reçu de la fédération », l'élève reçoit un message : sa commande est arrivée.</p>`};
function cmdCard(c){const e=S.eleves[c.eleveId],t=cmdTot(c);
 return `<div class="card cmd${c.pour?" cmdprof":""}"><div class="bar" style="margin:0"><span><b>${c.pour?"★ "+esc(pourN(c.pour))+" (prof)":e?esc(nom(e)):"Élève supprimé"}</b> <span class="small mute">· ${esc(fds(c.date))}${c.de==="eleve"?" · par l'élève":""}</span></span><button class="s" data-a="editCmd" data-id="${esc(c.id)}">Modifier</button></div>
 <p style="margin:8px 0 0"><b>${okUrl(c.lien)?`<a href="${esc(c.lien)}" target="_blank" rel="noopener">${esc(c.article)}</a>`:esc(c.article)}</b>${c.taille?` · taille <b>${esc(c.taille)}</b>`:""}${Number(c.quantite)>1?` · ×${Number(c.quantite)}`:""}${t?` · ${eur(t)}`:""}</p>
 ${c.remarque?`<p class="small mute" style="margin:4px 0 0;white-space:pre-wrap">${esc(c.remarque)}</p>`:""}
 <div class="csteps">${CSTEPS.map(([k,lb],i)=>`<button type="button" class="cstep ${c[k]?"on":""}" data-a="cStep" data-id="${esc(c.id)}" data-k="${k}"><span>${c[k]?"✓":i+1}</span>${lb}${c[k]?`<small>${esc(fds(c[k]))}</small>`:""}</button>`).join("")}</div></div>`}
function cmdM(id){const c=id?S.commandes[id]:{quantite:1};if(!c)return;const arts=[...new Set(vals("commandes").map(x=>x.article).filter(Boolean))].sort();
 openM(`<form method="dialog">${head(id?"Commande":"Nouvelle commande")}<div class="mb"><div class="f2">
 <label>Pour<select id="c_el">${id?"":'<option value="">Choisir…</option>'}${PROFS.map(n=>`<option value="prof:${esc(n)}" ${pourN(c.pour)===n?"selected":""} style="font-weight:700;color:#7f2f33">★ ${esc(n)} (prof)</option>`).join("")}${actifs().concat(id&&S.eleves[c.eleveId]&&S.eleves[c.eleveId].actif===false?[S.eleves[c.eleveId]]:[]).map(e=>`<option value="${esc(e.id)}" ${c.eleveId===e.id?"selected":""}>${esc(nom(e))}</option>`).join("")}</select></label>
 <label>Article<input id="c_art" list="carts" value="${esc(c.article)}" placeholder="Ex. Pantalon EWTO noir"><datalist id="carts">${arts.map(a=>`<option>${esc(a)}</option>`).join("")}</datalist></label>
 ${(()=>{const t=c.taille||"",sel=!id?"":!t?"-":TAILLES.includes(t)?t:"autre";return `<label>Taille<select id="c_tsel"><option value="" ${sel===""?"selected":""}>Choisir…</option>${TAILLES.map(x=>`<option ${sel===x?"selected":""}>${x}</option>`).join("")}<option value="autre" ${sel==="autre"?"selected":""}>Autre taille…</option><option value="-" ${sel==="-"?"selected":""}>Pas de taille</option></select></label><label id="c_tail" ${sel==="autre"?"":"hidden"}>Autre taille<input id="c_tai" value="${sel==="autre"?esc(t):""}" placeholder="Ex. 170, 42"></label>`})()}<label>Quantité<input id="c_q" type="number" min="1" value="${Number(c.quantite)||1}"></label>
 <label>Prix à l'unité (€)<input id="c_px" type="number" min="0" step="0.01" value="${esc(c.prix)}"></label><label>Lien de l'article (boutique)<input id="c_lien" type="url" value="${esc(c.lien)}" placeholder="${SHOP}…"></label></div>
 <label>Remarque<textarea id="c_rem">${esc(c.remarque)}</textarea></label><p class="small"><a href="${SHOP}" target="_blank" rel="noopener">Ouvrir la boutique EWTO</a></p></div>
 <div class="mf">${id?`<button type="button" data-a="delCmd" data-id="${esc(id)}">Supprimer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveCmd" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"cmd",id})}

V.stages=()=>{
 const st=vals("stages").sort((a,b)=>a.date<b.date?1:-1);
 return `<div class="bar"><h2>Stages &amp; événements</h2><button class="p" data-a="newStage">+ Nouveau stage</button></div>
 ${st.length?`<div class="grid">${st.map(s=>{const n=(s.inscrits||[]).length,past=s.date<today();const r=[30,7,1].map(j=>[j,addDays(s.date,-j)]);
  return `<div class="card"><h3>${esc(s.titre)}</h3><p>${esc(fd(s.date))} · ${esc(s.heure||"")}<br><span class="small mute">${[s.lieu||cfg().adresse,s.prix?"stage "+s.prix+" €":"",s.prixPassage?"passage de grade "+s.prixPassage+" €":""].filter(Boolean).map(esc).join(" · ")}</span></p>
  <p class="small"><b>${n}</b> inscrit${n>1?"s":""} · ${Number(s.heures)||Number(cfg().heuresStage)||5} h comptées pour le grade</p>
  ${past?"":(()=>{const add=Number(s.heures)||Number(cfg().heuresStage)||5,r=(s.inscrits||[]).map(id=>S.eleves[id]).filter(e=>{if(!e)return false;const t=stat(e);return t.h<t.cible&&t.h+add>=t.cible});return r.length?`<p class="small ok">Avec ce stage, ${r.map(e=>esc(nom(e))).join(", ")} atteindr${r.length>1?"ont leurs":"a ses"} heures pour le grade suivant.</p>`:""})()}
  ${past?(s.presents?`<p class="small ok">Présences validées : ${s.presents.length}.</p>`:'<p class="tag warn">Présences à valider</p>'):'<p class="small mute">Le jour du stage, validez les présents dans « Inscriptions &amp; détails » : leurs heures compteront.</p>'}
  ${past?'<p class="tag mute">terminé</p>':`<p class="small">Rappels : ${r.map(([j,d])=>`<span class="${d<today()?"mute":""}">J-${j} (${esc(fds(d))})</span>`).join(" · ")} ${s.rappels===false?'<span class="tag bad">désactivés</span>':""}</p>`}
  <div class="bar" style="margin:0"><button class="s" data-a="editStage" data-id="${esc(s.id)}">Inscriptions &amp; détails</button>${past?"":`<button class="s" data-a="rappel" data-id="${esc(s.id)}">Copier le rappel</button>`}</div></div>`}).join("")}</div>`:'<p class="empty">Aucun stage. Créez le premier.</p>'}`};

function dues(){const r=[],t=today(),lim=addDays(t,30);
 actifs().forEach(e=>{
  if(e.assurance&&e.assurance<=lim)r.push({e,k:"assurance",d:e.assurance,late:e.assurance<t});
  if(e.cotisationEcheance&&e.cotisationEcheance<=addDays(t,payWin(e)))r.push({e,k:"cotisation",d:e.cotisationEcheance,late:e.cotisationEcheance<t})});
 return r.sort((a,b)=>(a.d||"")<(b.d||"")?-1:1)}
function rmsg(x){const n=x.e.prenom||nom(x.e),club=cfg().nom;
 if(x.k==="assurance")return x.late?`Bonjour ${n}, ton assurance pour le ${club} a expiré le ${fd(x.d)}. Merci de la renouveler avant le prochain cours pour pouvoir continuer à t'entraîner. À bientôt ! Seb`:`Bonjour ${n}, petit rappel : ton assurance pour le ${club} arrive à échéance le ${fd(x.d)}. Pense à la renouveler d'ici là pour continuer à t'entraîner sans interruption. Merci ! Seb`;
 return x.att?`Bonjour ${n}, ta cotisation au ${club} est toujours en attente. Peux-tu la régler au prochain cours ? Merci ! Seb`:x.late?`Bonjour ${n}, ta cotisation au ${club} a expiré le ${fd(x.d)}. Merci de la renouveler au prochain cours. Seb`:`Bonjour ${n}, petit rappel : ta cotisation au ${club} arrive à échéance le ${fd(x.d)}. Pense à la renouveler. Merci ! Seb`}
function assurCell(e){if(!e.assurance)return'<span class="tag mute">Date à remplir</span>';const a=assur(e);return `${esc(fd(e.assurance))} <span class="tag ${a[1]}">${a[0]}</span>`}
function payList(){const el=actifs(),cnt=k=>el.filter(e=>(e.paiement||"")===k).length;
 return `<div class="bar"><h2>Cotisations</h2></div>
 <p class="small">${Object.entries(PAY).map(([k,[l]])=>`${l.toLowerCase()} : <b>${cnt(k)}</b>`).join(" · ")}${cnt("")?` · non précisé : <b>${cnt("")}</b>`:""}</p>
 <table class="stack"><thead><tr><th>Élève</th><th>Paiement</th><th>Cours</th><th>Assurance</th><th>Cotisation jusqu'au</th><th>Statut</th><th></th></tr></thead><tbody>
 ${el.map(e=>{const c=cotis(e);return `<tr><td><a href="#" data-a="fiche" data-id="${esc(e.id)}">${esc(nom(e))}</a></td><td>${esc(payL(e))}</td><td>${esc(fLabel(e))}</td><td>${assurCell(e)}</td><td>${e.cotisationEcheance?esc(fd(e.cotisationEcheance)):'<span class="mute">—</span>'}</td><td><span class="tag ${c[1]}">${c[0]}</span></td><td>${PAY[e.paiement]?`<button class="s" data-a="payOk" data-id="${esc(e.id)}">Paiement reçu</button>`:'<span class="small mute">Choisir le paiement dans la fiche</span>'}</td></tr>`}).join("")||'<tr><td class="mute">Aucun élève.</td></tr>'}</tbody></table>
 <p class="small mute">« Paiement reçu » prolonge la cotisation d'un mois, d'un trimestre ou d'un an selon le paiement de l'élève. La date de l'assurance se remplit dans la fiche de l'élève.</p>`}
V.rappels=()=>{const r=dues();
 return `${payList()}<div class="bar" style="margin-top:24px"><h2>Rappels cotisations &amp; assurances</h2></div>
 <p class="note small">Un rappel apparaît ici automatiquement 1 mois avant la fin de l'assurance ou de la cotisation (1 semaine avant pour un paiement au mois), et reste tant que la date n'est pas renouvelée dans la fiche. Copiez le message pour l'envoyer à l'élève par SMS, WhatsApp ou e-mail, puis marquez-le comme envoyé.</p>
 ${r.length?`<table class="stack"><thead><tr><th>Élève</th><th>Rappel</th><th>Échéance</th><th>Contact</th><th>Envoyé</th><th></th></tr></thead><tbody>${r.map((x,i)=>{const sent=x.e["rappel_"+x.k];const ok=sent&&sent.d===(x.d||"att");return `<tr><td><a href="#" data-a="fiche" data-id="${esc(x.e.id)}">${esc(nom(x.e))}</a></td><td>${x.k==="assurance"?"Assurance":"Cotisation"}</td><td class="${x.late?"bad":"warn"}">${x.att?"En attente":esc(fd(x.d))+(x.late?" (expirée)":"")}</td><td class="small">${esc(x.e.tel||"")}<br>${esc(x.e.email||"")}</td><td>${ok?`<span class="ok">le ${esc(fds(sent.le))}</span>`:'<span class="mute">pas encore</span>'}</td><td><div class="bar" style="margin:0"><button class="s" data-a="rcopy" data-i="${i}">Copier le message</button>${ok?"":`<button class="s" data-a="rsent" data-i="${i}">Marquer envoyé</button>`}</div></td></tr>`}).join("")}</tbody></table>`:'<p class="empty">Aucun rappel à envoyer : toutes les cotisations et assurances sont valables plus d\'un mois.</p>'}`};
V.stats=()=>{
 const cf=coursFaits(),el=actifs();
 if(!cf.length)return `<h2>Statistiques</h2><p class="empty">Les statistiques apparaîtront dès que des cours auront été enregistrés avec l'appel.</p>`;
 const now=new Date(),months=[];for(let i=11;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push([d.getFullYear()+"-"+pad(d.getMonth()+1),MOIS[d.getMonth()]])}
 const mp=months.map(([k,l])=>{const cs=cf.filter(c=>c.date.startsWith(k));const p=cs.reduce((a,c)=>a+Object.values(c.presences||{}).filter(x=>x==="P").length,0);return[l,cs.length?Math.round(p/cs.length*10)/10:0,cs.length]});
 const mx=Math.max(1,...mp.map(x=>x[1]));
 const q=addDays(today(),-91),cq=cf.filter(c=>c.date>=q);
 const th={};catsUtiles().forEach(k=>th[k]=0);cq.forEach(c=>Object.entries(c.themes||{}).forEach(([k,v])=>th[k]=(th[k]||0)+Number(v||0)));
 const tt=Object.values(th).reduce((a,b)=>a+b,0)||1;const ths=Object.entries(th).map(([k,v])=>[cnom(k),v]).sort((a,b)=>b[1]-a[1]);
 const strong=ths.filter(x=>x[1]>0).slice(0,2).map(x=>x[0]),weak=ths.filter(x=>x[1]/tt<.08).map(x=>x[0]);
 const gr={};el.forEach(e=>{const g=e.grade||0;gr[g]=(gr[g]||0)+1});const gm=Math.max(1,...Object.values(gr));
 const as=el.map(e=>[e,stat(e)]).filter(([,s])=>s.ass!==null).sort((a,b)=>b[1].ass-a[1].ass);
 const tu={};cq.forEach(c=>(c.techniques||[]).forEach(id=>{if(S.techniques[id])tu[id]=(tu[id]||0)+1}));const tus=Object.entries(tu).sort((a,b)=>b[1]-a[1]).slice(0,8);const tm=Math.max(1,...tus.map(x=>x[1]));
 const avgAss=as.length?Math.round(as.reduce((a,[,s])=>a+s.ass,0)/as.length):0;
 const hrs=Math.round(cq.reduce((a,c)=>a+(Number(c.duree)||120),0)/60);
 const ok=el.filter(e=>cotis(e)[1]==="ok").length;
 return `<div class="bar"><h2>${strong.length?`Ce trimestre, l'accent a été mis sur ${esc(strong.join(" et "))}`:"Statistiques du club"}</h2></div>
 <div class="kpis"><div class="card kpi"><b>${cq.length}</b><span>cours sur 3 mois</span></div><div class="card kpi"><b>${hrs} h</b><span>enseignées sur 3 mois</span></div><div class="card kpi"><b>${avgAss}%</b><span>assiduité moyenne</span></div><div class="card kpi"><b>${ok}/${el.length}</b><span>cotisations à jour</span></div></div>
 <div class="cols">
  <div class="card"><h3>Élèves présents par cours, mois par mois</h3><div class="vb">${mp.map(([l,v,n])=>`<div title="${n} cours"><i style="height:${v/mx*100}%"><span>${v||""}</span></i>${l}</div>`).join("")}</div></div>
  <div class="card"><h3>Temps par thème sur 3 mois</h3>${ths.map(([k,v])=>`<div class="row"><span>${esc(k)}</span><div class="pr"><i style="width:${v/tt*100}%"></i></div><em>${Math.round(v/tt*100)}%</em></div>`).join("")}
   <p class="note small">${strong.length?`Points forts : ${esc(strong.join(", "))}.`:""} ${weak.length?`À renforcer : ${esc(weak.join(", "))} (moins de 8 % du temps).`:"Répartition équilibrée."}</p></div>
  <div class="card"><h3>Assiduité par élève (90 jours)</h3>${as.map(([e,s])=>`<div class="row"><a href="#" data-a="fiche" data-id="${esc(e.id)}">${esc(nom(e))}</a><div class="pr ${s.ass<60?"":"g"}"><i style="width:${s.ass}%"></i></div><em class="${s.ass<60?"bad":""}">${s.ass}%</em></div>`).join("")}</div>
  <div class="card"><h3>Répartition des grades</h3>${Object.keys(gr).sort((a,b)=>gord(a)-gord(b)).map(g=>`<div class="row"><span>${gname(+g)}</span><div class="pr"><i style="width:${gr[g]/gm*100}%"></i></div><em>${gr[g]}</em></div>`).join("")}</div>
  ${tus.length?`<div class="card"><h3>Techniques les plus travaillées (3 mois)</h3>${tus.map(([id,n])=>`<div class="row"><span>${esc(S.techniques[id].nom)}</span><div class="pr g"><i style="width:${n/tm*100}%"></i></div><em>${n}</em></div>`).join("")}</div>`:""}
 </div>`};

V.reglages=()=>{const c=cfg();return `<h2>Réglages du club</h2><form id="cfgf" class="card mb" style="margin-top:16px">
 <div class="f2"><label>Nom du club<input id="c_nom" value="${esc(c.nom)}"></label><label>Horaire des cours<input id="c_hor" value="${esc(c.horaire)}"></label></div>
 <label>Adresse de la salle (sert au lien Waze des stages)<input id="c_adr" value="${esc(c.adresse)}"></label>
 <div class="f2"><label>Durée d'un cours (minutes)<input id="c_dur" type="number" min="30" step="15" value="${Number(c.duree)}"></label>
 <fieldset style="border:0;padding:0"><legend class="small mute">Jours de cours</legend><div class="chips">${[1,2,3,4,5,6,0].map(d=>`<label class="chip"><input type="checkbox" name="jr" value="${d}" ${c.jours.includes(d)?"checked":""} style="width:auto"> ${["Dim","Lun","Mar","Mer","Jeu","Ven","Sam"][d]}</label>`).join("")}</div></fieldset>
 <fieldset style="border:0;padding:0"><legend class="small mute">Salle habituelle de chaque jour de cours</legend><div class="f2">${c.jours.map(d=>`<label>${JN[d][0].toUpperCase()+JN[d].slice(1)}<select name="sal" data-j="${d}"><option value="">Aucune</option>${SALLES.map(s=>`<option value="${s}" ${salleDuJour(c,d)===s?"selected":""}>${s} (${ETAGES[s]})</option>`).join("")}</select></label>`).join("")}</div><p class="small mute" style="margin:6px 0 0">Pour changer la salle d'une seule date, touchez ce jour dans Cours &amp; appel.</p></fieldset></div>
 <div class="f2"><label>Prix d'un stage (€)<input id="c_ps" type="number" min="0" value="${Number(c.prixStage)}"></label><label>Frais de passage de grade (€)<input id="c_pp" type="number" min="0" value="${Number(c.prixPassage)}"></label><label>Heures comptées par stage<input id="c_hs" type="number" min="0" step="0.5" value="${Number(c.heuresStage)}"></label></div>
 <div><button class="p">Enregistrer les réglages</button></div></form>
 <div class="card mb" style="margin-top:16px"><h3>Grades élève</h3>
 <p class="small mute">Touchez un grade pour changer son nom, ses heures ou sa place. Les heures sont celles des cours et des stages à faire avant le passage suivant.</p>
 <div class="glist">${GL().map(g=>{const n=actifs().filter(e=>(Number(e.grade)||0)===g.id).length;return `<button type="button" data-a="editGrade" data-id="${g.id}"><span><b>${esc(g.nom)}</b>${n?` <span class="small mute">· ${n} élève${n>1?"s":""}</span>`:""}</span><span class="small">${g.h} h ›</span></button>`}).join("")}</div>
 <div style="margin-top:12px"><button type="button" class="p" data-a="newGrade">+ Ajouter un grade</button></div></div>
 <div class="card mb" style="margin-top:16px"><h3>Demandes d'accès professeur</h3>${vals("demandes").length?vals("demandes").map(q=>`<div class="bar" style="margin:6px 0"><span><b>${esc(q.email||"?")}</b> <span class="small mute">${esc(q.cree?fds(q.cree.slice(0,10)):"")}</span></span><button class="p s" data-a="dOk" data-id="${esc(q.id)}">Donner l'accès prof</button><button class="s" data-a="dNo" data-id="${esc(q.id)}">Refuser</button></div>`).join(""):'<p class="small mute">Aucune demande. Pour Seb : il ouvre l\'appli, touche « Première fois ? Créer mon compte » (sans code), puis « Je suis professeur : demander l\'accès ». Sa demande apparaît ici.</p>'}</div>
 <form id="profAdd" class="card mb" style="margin-top:16px"><h3>Ajouter un professeur avec son identifiant</h3>
 <p class="small">Solution de secours : la personne crée son compte sans code, l'appli lui affiche son identifiant, collez-le ici.</p>
 <label>Identifiant du compte<input id="p_uid" autocomplete="off"></label><div><button class="p">Donner l'accès professeur</button></div></form>`};

/* ---------- Fenêtres ---------- */
const dlg=$("dlg");let modal=null;
function openM(html,state){dlg.innerHTML=html;modal=state;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function closeM(){dlg.close();modal=null}
dlg.addEventListener("close",()=>modal=null);
const head=t=>`<div class="mh"><h3>${t}</h3><button type="button" class="x" data-a="close" aria-label="Fermer">✕</button></div>`;
const fv=id=>dlg.querySelector("#"+id)?.value?.trim()??"";

function fiche(id,tab="infos"){
 const e=id?S.eleves[id]:{actif:true,grade:0,inscription:today()};if(!e)return;
 const tabs=id?`<div class="tabs">${[["infos","Fiche"],["suivi","Suivi"],["msg","Messages"],["tech","Techniques"],["grade","Grades"]].map(([k,l])=>`<button type="button" class="${tab===k?"on":""}" data-a="ftab" data-t="${k}">${l}</button>`).join("")}</div>`:"";
 let body="",foot="";
 if(tab==="infos"){
  body=`<div class="f2"><label>Prénom *<input id="e_prenom" value="${esc(e.prenom)}" required></label><label>Nom *<input id="e_nom" value="${esc(e.nom)}"></label>
  <label>Téléphone *<input id="e_tel" type="tel" value="${esc(e.tel)}"></label><label>E-mail *<input id="e_email" type="email" value="${esc(e.email)}"></label>
  <label>Date de naissance<input id="e_naiss" type="date" value="${esc(e.naissance)}"></label><label>Grade actuel<select id="e_grade">${GL().map(g=>`<option value="${g.id}" ${(Number(e.grade)||0)===g.id?"selected":""}>${esc(g.nom)}</option>`).join("")}</select></label></div>
  <label>Adresse *<input id="e_adr" value="${esc(e.adresse)}"></label>
  <label>Contact d'urgence (nom et téléphone)<input id="e_urg" value="${esc(e.urgence)}"></label>
  <div class="f2"><label>Date d'inscription<input id="e_ins" type="date" value="${esc(e.inscription)}"></label><label>Dernier passage de grade (se met à jour tout seul)<input id="e_dp" type="date" value="${esc(e.dernierPassage)}"></label>
  <label>Paiement de la cotisation<select id="e_pay"><option value="">Non précisé</option>${Object.entries(PAY).map(([k,[l]])=>`<option value="${k}" ${e.paiement===k?"selected":""}>${l}</option>`).join("")}</select></label><div><span class="small">Statut de la cotisation</span><br><span class="tag ${cotis(e)[1]}" style="margin-top:8px;display:inline-block">${cotis(e)[0]}</span><br><span class="small mute">Calculé selon la date de validité.</span></div><label>Cotisation valable jusqu'au<input id="e_cote" type="date" value="${esc(e.cotisationEcheance)}"></label>
  <label>Assurance valable jusqu'au<input id="e_ass" type="date" value="${esc(e.assurance)}"></label><label>Heures déjà faites depuis le dernier grade (avant l'appli)<input id="e_hi" type="number" min="0" step="0.5" value="${Number(e.heuresInitiales)||0}"></label><label>Heures de pratique au total, avant l'appli<input id="e_ht" type="number" min="0" step="0.5" value="${Number(e.heuresTotalesAvant)||0}"></label></div>
  <label>Infos médicales / blessures<textarea id="e_med">${esc(e.medical)}</textarea></label>
  ${id&&e.code?`<p class="note small">Code d'accès de l'élève : <b style="font-size:18px;letter-spacing:1px">${esc(e.code)}</b><br>L'élève installe l'application, crée son compte avec son e-mail et entre ce code.</p>`:""}
  <label>Formule de cours<select id="e_form">${formules().map(([v,l])=>`<option value="${v}" ${(e.formule||"2")===v?"selected":""}>${esc(l)}</option>`).join("")}</select></label>
  <p class="small mute" style="margin-top:-6px">Vous pouvez la changer à tout moment. Elle sert à savoir qui est attendu à chaque cours et à calculer l'assiduité.</p>
  <h3 style="margin-top:18px">Expérience en arts martiaux</h3>
  <p class="small mute" style="margin-top:-6px">Pour un élève qui a déjà pratiqué ailleurs (ex. prof de kung fu) : il peut travailler au-dessus de son grade dans le programme.</p>
  <div class="f2"><label>Niveau technique<select id="e_np"><option value="">Selon son grade</option>${niveaux().slice(1).map(n=>`<option value="${n}" ${Number(e.niveauPratique)===n?"selected":""}>Niveau ${n}</option>`).join("")}</select></label></div>
  <div class="chips" style="margin:6px 0 12px">${cats().map(c=>`<label class="chip" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-deb value="${esc(c)}" ${(e.debloque||[]).includes(c)?"checked":""} style="width:auto"> ${esc(cnom(c))} débloqué</label>`).join("")}</div>
  <label><input id="e_act" type="checkbox" ${e.actif!==false?"checked":""} style="width:auto"> Élève actif</label>`;
  foot=`${id?`<button type="button" data-a="delEleve" data-id="${esc(id)}">Supprimer</button><button type="button" data-a="apercu" data-id="${esc(id)}">Voir son espace élève</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveEleve" data-id="${esc(id||"")}">Enregistrer</button>`}
 if(tab==="suivi"){const progs=coursFaits().concat(vals("cours").filter(c=>c.statut!=="fait")).filter(c=>c.programmes?.[e.id]).sort((a,b)=>a.date<b.date?1:-1).slice(0,10);const s=stat(e),ths=Object.entries(s.th).map(([k,v])=>[cnom(k),v]).sort((a,b)=>b[1]-a[1]),tm=Math.max(1,...ths.map(x=>x[1]));
  body=`<div class="kpis" style="margin:0"><div class="card kpi"><b>${s.h} h</b><span>sur ${s.cible} h vers le grade suivant${s.hs?` (dont ${s.hs} h de stage)`:""}</span></div><div class="card kpi"><b>${s.ass===null?"—":s.ass+"%"}</b><span>assiduité 90 jours</span></div><div class="card kpi"><b>${esc(s.last?fds(s.last):"—")}</b><span>dernière présence</span></div></div>
  <div class="pr"><i style="width:${s.pct}%"></i></div>
  ${e.souhait?`<p class="note"><b>Souhait de l'élève :</b> ${esc(e.souhait)}</p>`:""}
  <div class="cols"><div><h3>Thèmes travaillés</h3>${ths.length?ths.map(([k,v])=>`<div class="row"><span>${esc(k)}</span><div class="pr g"><i style="width:${v/tm*100}%"></i></div><em>${Math.round(v/60*10)/10} h</em></div>`).join(""):'<p class="mute small">Pas encore de cours enregistré.</p>'}</div>
  <div><h3>Dernières séances</h3>${s.hist.length?`<ul class="list">${s.hist.map(h=>`<li>${esc(fds(h.date))} : <span class="${SC[h.s]}">${SL[h.s]}</span></li>`).join("")}</ul>`:'<p class="mute small">Aucune séance.</p>'}</div></div>
  <h3>Programme travaillé</h3>${progs.length?progs.map(c=>{const p=c.programmes[e.id];return `<div class="card small" style="padding:10px 12px"><b>${esc(fds(c.date))} ${esc(c.date.slice(0,4))}</b> · ${p.t.map(id=>esc(S.techniques[id]?.nom||"")).filter(Boolean).join(", ")||"—"}${p.note?`<br><span class="mute">Note de Seb : ${esc(p.note)}</span>`:""}</div>`}).join(""):'<p class="mute small">Aucun programme enregistré. Préparez un cours dans Techniques &amp; programme.</p>'}
  <label>Souhait de l'élève<input id="e_souhait" value="${esc(e.souhait)}" placeholder="Ex. revoir le Chi Sao"></label>
  <label>Notes pédagogiques (privées)<textarea id="e_notes">${esc(e.notes)}</textarea></label>
  <label>Prochain objectif<textarea id="e_obj">${esc(e.objectif)}</textarea></label>
  <label><input id="e_pret" type="checkbox" ${e.pretPassage?"checked":""} style="width:auto"> Prêt pour le passage de grade</label>`;
  foot=`<span class="sp"></span><button class="p" data-a="saveSuivi" data-id="${esc(id)}">Enregistrer le suivi</button>`}
 if(tab==="msg"){const m=vals("messages").filter(x=>x.eleveId===id).sort((a,b)=>(a.cree||a.date)<(b.cree||b.date)?1:-1);
  body=`<p class="small mute">Un mot de motivation ou un exercice à faire à la maison. L'élève le reçoit dans son espace, avec une notification sur son téléphone s'il les a activées.</p>
  <div class="f2"><label>Type<select id="m_type"><option>Motivation</option><option>Exercice à la maison</option><option>Conseil technique</option></select></label><label>Pour le<input id="m_date" type="date" value="${today()}"></label></div>
  <label>Message<textarea id="m_txt" placeholder="Ex. 10 minutes de Siu Nim Tao chaque soir, en gardant les coudes sur la ligne centrale."></textarea></label>
  <div><button type="button" class="p" data-a="addMsg" data-id="${esc(id)}">Ajouter le message</button></div>
  <h3>Échanges avec l'élève</h3>${m.length?m.map(x=>`<div class="card"><p class="small mute" style="margin:0 0 4px">${esc(fds(x.date))} · <b>${x.de==="eleve"?(x.type==="Réponse"?"Réponse de l'élève":"Message de l'élève"):esc(x.type)}</b>${x.de!=="eleve"?(x.lu?' · <span class="ok">lu</span>':' · <span class="mute">pas encore lu</span>'):""}${x.efface?' · <span class="mute">effacé par l\'élève</span>':""}</p>${x.citation?`<p class="small mute" style="margin:0 0 4px">En réponse à : « ${esc(x.citation)} »</p>`:""}<p style="margin:0 0 8px;white-space:pre-wrap">${esc(x.texte)}</p><div class="bar" style="margin:0"><button type="button" class="s" data-a="delMsg" data-id="${esc(id)}" data-m="${esc(x.id)}">Retirer</button></div></div>`).join(""):'<p class="mute small">Aucun message pour l\'instant.</p>'}`}
 if(tab==="tech"){const acq=new Set(e.techniquesAcquises||[]),cap=capG(e.grade),nx=gnext(e.grade),but=nx?"jusqu'au "+esc(nx.nom):"jusqu'au niveau "+cap;
  const t=vals("techniques").filter(x=>lv(x)<=cap&&(!x.retiree||acq.has(x.id))).sort((a,b)=>(a.grade||0)-(b.grade||0));
  const need=t.filter(x=>lv(x)===cap&&!x.retiree);
  body=`<p class="small mute">Cochez ce que l'élève maîtrise. Programme affiché ${but}.</p>
  ${need.length?`<p class="note small">Pour le ${nx?esc(nx.nom):"niveau "+cap} : <b>${need.filter(x=>acq.has(x.id)).length} / ${need.length}</b> techniques acquises.</p>`:""}
  ${cats().map(c=>{const l=t.filter(x=>x.categorie===c);return l.length?`<div><h3 style="font-size:18px;margin-bottom:6px">${esc(cnom(c))}</h3><div class="chips">${l.map(x=>`<button type="button" class="chip ${acq.has(x.id)?"on":""}" data-a="tgl" data-id="${esc(x.id)}">${esc(x.nom)} <span class="small">(${x.grade||0})</span></button>`).join("")}</div></div>`:""}).join("")||'<p class="empty">Aucune technique dans le programme. Ajoutez-en dans l\'onglet Techniques.</p>'}`;
  foot=`<span class="sp"></span><button class="p" data-a="saveTech" data-id="${esc(id)}">Enregistrer</button>`}
 if(tab==="grade"){const h=(e.historiqueGrades||[]).slice().sort((a,b)=>a.date<b.date?1:-1),s=stat(e);
  body=`<p>Grade actuel : <b>${gname(e.grade||0)}</b>${e.dernierPassage?" depuis le "+esc(fd(e.dernierPassage)):""}</p>
  <p class="small">${s.h} h sur ${s.cible} h requises pour le grade suivant · <b>${s.tot} h de pratique au total</b>. ${s.pct>=100?'<span class="ok">Heures atteintes.</span>':""}</p>
  ${(()=>{const ns=vals("stages").filter(x=>x.date>=today()).sort((a,b)=>a.date<b.date?-1:1)[0];return ns?`<p class="small">Prochain passage possible : au stage du <b>${esc(fd(ns.date))}</b>${(ns.inscrits||[]).includes(id)?' <span class="ok">(inscrit)</span>':' <span class="mute">(pas encore inscrit)</span>'}. Le passage s'enregistre depuis le stage.</p>`:""})()}
  <p class="small mute">Le plus simple : après le stage, dans « Inscriptions &amp; détails », touchez les élèves qui ont passé leur grade. Le bouton ci-dessous sert pour un passage en dehors d'un stage (date d'aujourd'hui).</p>
  ${gnext(e.grade)?`<label>Remarque<input id="g_rem" placeholder="Ex. examen avec Sifu"></label>
  <label><input id="g_paye" type="checkbox" style="width:auto"> Frais de passage payés (${Number(cfg().prixPassage)||15} €)</label>
  <div><button class="p" data-a="passGrade" data-id="${esc(id)}">Valider le passage au ${esc(gnext(e.grade).nom)}</button></div>`:'<p class="note small">Dernier grade de la liste atteint. Pour aller plus loin, ajoutez un grade dans Réglages.</p>'}
  <div class="bar" style="margin:12px 0"><button type="button" data-a="passM" data-id="${esc(id)}">🛂 Passeport : QR code à imprimer</button></div>
  <h3>Historique</h3>${h.length?`<ul class="list">${h.map(x=>`<li>${esc(fd(x.date))} : ${gname(x.grade)}${x.rem?" · "+esc(x.rem):""}${x.frais?` · ${Number(x.frais)} € <span class="${x.paye?"ok":"warn"}">${x.paye?"payé":"à payer"}</span>${x.paye?"":` <button type="button" class="s" data-a="gpaye" data-id="${esc(id)}" data-g="${x.grade}">Marquer payé</button>`}`:""}</li>`).join("")}</ul>`:'<p class="mute small">Aucun passage enregistré dans l\'application.</p>'}`}
 openM(`<form method="dialog">${head(id?`<span class="who"><span class="av">${esc(ini(e))}</span>${esc(nom(e))} · <span class="small mute">${gname(e.grade||0)}</span></span>`:"Nouvel élève")}${tabs}<div class="mb">${body}</div>${foot?`<div class="mf">${foot}</div>`:""}</form>`,{t:"fiche",id,tab,acq:[...(e.techniquesAcquises||[])]})}

function coursM(id,date){
 const c=cfg(),x=id?S.cours[id]:{date:date||today(),duree:CAL.duree(date||today()),themes:Object.fromEntries(cats().map(k=>[k,0])),techniques:[],presences:{},statut:"prévu"};if(!x)return;
 const pres={...(x.presences||{})},all=actifs().filter(e=>!e.inscription||e.inscription<=x.date||pres[e.id]);
 const el=all.filter(e=>attendu(e,x.date)>0),oth=all.filter(e=>!attendu(e,x.date));
 const row=(e,att)=>`<tr><td><div class="who"><span class="av">${esc(ini(e))}</span><span>${esc(nom(e))}<br><span class="small mute">${gname(e.grade||0)} · ${esc(fLabel(e))}</span></span></div></td><td><div class="pae" data-e="${esc(e.id)}" ${att?'data-x="1"':""}>${["P","E","A"].map(s=>`<button type="button" class="s ${s} ${pres[e.id]===s?"on":""}" data-a="pae" data-s="${s}" aria-label="${SL[s]}">${s}</button>`).join("")}</div></td></tr>`;
 openM(`<form method="dialog">${head(id?"Séance du "+esc(fd(x.date)):"Nouvelle séance")}<div class="mb">${x.statut==="fait"?"":CAL.rappel(x.date)}${jourPrevu(c,x.date)||id?CAL.salleChoix(x.date):""}
 <div class="f2"><label>Date<input id="k_date" type="date" value="${esc(x.date)}"></label><label>Durée (minutes)<input id="k_dur" type="number" min="15" step="15" value="${Number(x.duree)||120}"></label><label>Intitulé<input id="k_tit" value="${esc(x.titre||"")}" placeholder="Cours collectif"></label></div>
 <h3>Répartition du temps <span id="gauge" class="gauge"></span></h3>
 ${cats().map((k,i)=>`<div class="sl"><span>${esc(cnom(k))}</span><input type="range" min="0" max="120" step="5" id="th${i}" data-th="${esc(k)}" value="${Number(x.themes?.[k])||0}" aria-label="${esc(cnom(k))}"><b id="thv${i}">${Number(x.themes?.[k])||0} min</b></div>`).join("")}
 <h3>Techniques travaillées</h3><div class="chips" id="ktech">${vals("techniques").filter(t=>!t.retiree||(x.techniques||[]).includes(t.id)).sort((a,b)=>a.nom.localeCompare(b.nom)).map(t=>`<button type="button" class="chip ${(x.techniques||[]).includes(t.id)?"on":""}" data-a="ktg" data-id="${esc(t.id)}">${esc(t.nom)}</button>`).join("")||'<span class="small mute">Ajoutez des techniques dans l\'onglet Techniques.</span>'}</div>
 <label>Note de séance<textarea id="k_note">${esc(x.note||"")}</textarea></label>
 <h3>Appel <span class="small mute" id="cnt"></span></h3>
 <div class="bar" style="margin:0"><button type="button" class="s" data-a="allP">Tous les attendus présents</button></div>
 <p class="small mute">${el.length} élève${el.length>1?"s":""} attendu${el.length>1?"s":""} ce ${JN[dow(x.date)]} (selon leur formule).</p>
 <table><tbody>${el.map(e=>row(e,1)).join("")||'<tr><td class="mute">Aucun élève attendu ce jour.</td></tr>'}</tbody></table>
 ${oth.length?`<details ${oth.some(e=>pres[e.id])?"open":""}><summary class="small" style="cursor:pointer;margin:10px 0">Autres élèves, pas attendus ce jour (${oth.length})</summary><table><tbody>${oth.map(e=>row(e,0)).join("")}</tbody></table></details>`:""}
 </div><div class="mf">${id?`<button type="button" data-a="delCours" data-id="${esc(id)}">Supprimer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveCours" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"cours",id,pres,tech:[...(x.techniques||[])]});
 gauge();count()}
function grpRefresh(){dlg.querySelectorAll("#grpEl [data-id]").forEach(b=>b.classList.toggle("on",modal.sel.includes(b.dataset.id)));$("grpN").textContent=modal.sel.length}
function gauge(){let t=0;dlg.querySelectorAll("[data-th]").forEach(r=>{const v=Number(r.value);t+=v;r.nextElementSibling.textContent=v+" min"});const d=Number($("k_dur").value)||120;const g=$("gauge");g.textContent=`${t} / ${d} min`;g.className="gauge "+(t===d?"ok":t>d?"bad":"warn")}
function count(){const v=Object.values(modal.pres);$("cnt").textContent=`${v.filter(x=>x==="P").length} présents · ${v.filter(x=>x==="E").length} excusés · ${v.filter(x=>x==="A").length} absents`}

const nivOpts=n=>niveaux().map(g=>`<option value="${g}" ${n===g?"selected":""}>${esc((GL().find(x=>x.niveau===g)?.nom||"Niveau "+g).replace(/, 1re partie$/,""))}</option>`).join("");
function techM(id,cat){const t=id?S.techniques[id]:{categorie:cat||(tsub==="liste"&&tc)||cats()[0],grade:1};if(!t)return;
 openM(`<form method="dialog">${head(id?esc(t.nom):"Nouvelle technique")}<div class="mb"><label>Nom<input id="t_nom" value="${esc(t.nom)}" placeholder="Ex. Siu Nim Tao, 1re section"></label>
 <div class="f2"><label>Catégorie<select id="t_cat">${catL().map(c=>`<option value="${esc(c.id)}" ${t.categorie===c.id?"selected":""}>${esc(c.nom)}</option>`).join("")}<option value="${NEUF}">+ Nouvelle catégorie…</option></select></label><label id="t_ncl" hidden>Nom de la nouvelle catégorie<input id="t_nc" placeholder="Ex. Lat Sao"></label><label>Grade où elle est exigée<select id="t_gr">${nivOpts(lv(t))}</select></label></div>
 <label>Courte explication / points clés (visible par les élèves)<textarea id="t_desc">${esc(t.description)}</textarea></label>
 <label>Lien vers une vidéo, Facebook par exemple (facultatif, visible par les élèves)<input id="t_url" type="url" value="${esc(t.video)}" placeholder="https://www.facebook.com/…"></label>
 <p class="small mute" style="margin:-8px 0 0">Sur Facebook : Partager, puis Copier le lien. Si la vidéo est dans un groupe privé, seuls les membres du groupe pourront la voir.</p>
 ${t.video&&/^https:\/\//.test(t.video)?`<a href="${esc(t.video)}" target="_blank" rel="noopener">Ouvrir la vidéo</a>`:""}
 </div><div class="mf">${id?`<button type="button" data-a="retTech" data-id="${esc(id)}">Retirer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveTechnique" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"tech",id})}

/* Pendant « Je fais mon programme », ce qu'on vient d'ajouter est coché tout de suite. */
const enPrep=()=>view==="techniques"&&tsub==="prep"&&P.mode==="moi";
function coche(ids){if(enPrep()&&ids.length){P.sel=[...new Set([...P.sel,...ids])];P.per=null}}
function retM(id){const t=S.techniques[id];if(!t)return;
 openM(`<form method="dialog">${head("Retirer cette technique ?")}<div class="mb"><p><b>${esc(t.nom)}</b> ne sera plus proposée.</p><p class="small mute">Les cours déjà donnés et les fiches des élèves ne changent pas. Vous pourrez la remettre dans « Liste &amp; niveaux ».</p></div><div class="mf"><span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="retTechOk" data-id="${esc(id)}">Retirer</button></div></form>`,{t:"ret",id})}

/* ---------- Catégories de techniques ---------- */
const NEUF="__nouvelle__";
const propre=v=>v.trim().replace(/\s+/g," "),pareil=(a,b)=>a.toLowerCase()===b.toLowerCase();
/* Dans une catégorie créée par le prof, « base » seul ne dirait rien dans un programme de cours : on note « Lat Sao : base ». */
const detail=(c,n)=>CATS_BASE.includes(c.id)||n.toLowerCase().includes(c.nom.toLowerCase())?n:`${c.nom} : ${n}`;
function catM(id){const c=id?catL().find(x=>x.id===id):{nom:""};if(!c)return;
 const l=id?techs().filter(t=>t.categorie===id).sort((a,b)=>lv(a)-lv(b)||a.nom.localeCompare(b.nom)):[];
 openM(`<form method="dialog">${head(id?esc(c.nom):"Nouvelle catégorie")}<div class="mb"><label>Nom de la catégorie<input id="c_nom" value="${esc(c.nom)}" placeholder="Ex. Lat Sao"></label>
 ${l.length?`<h3>Déjà dans cette catégorie</h3><div class="chips">${l.map(t=>`<button type="button" class="chip" data-a="editTech" data-id="${esc(t.id)}">${esc(t.nom)}</button>`).join("")}</div>`:""}
 <label>${id?"Ajouter des détails":"Détails"} (un par ligne)<textarea id="c_det" rows="4" placeholder="base&#10;avancé&#10;couteaux"></textarea></label>
 <label>Grade de ces détails<select id="c_gr">${nivOpts(1)}</select></label>
 <p class="small mute">Le grade se change ensuite pour chacun dans la liste.</p>
 </div><div class="mf">${id?`<button type="button" data-a="delCat" data-id="${esc(id)}">Supprimer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveCat" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"cat",id})}
async function saveCats(l){if(!S.config.club&&!loaded.has("config")){toast("Réglages pas encore chargés, réessayez dans un instant");return false}
 await save("config",{...(S.config.club||{}),id:"club",categories:l});return true}
/* Ajoute une catégorie et la renvoie, ou null si le nom manque ou existe déjà. */
async function ajouteCat(v){const n=propre(v),l=catL();
 if(!n){toast("Indiquez le nom de la catégorie");return null}
 if(l.some(c=>pareil(c.nom,n))){toast("Cette catégorie existe déjà");return null}
 let id=n,i=2;while(id===NEUF||l.some(c=>c.id===id)||vals("techniques").some(t=>t.categorie===id))id=`${n} (${i++})`;
 const c={id,nom:n};return await saveCats([...l,c])?c:null}

/* ---------- Grades ---------- */
const partie=/, (1re|2e) partie$/;
function gradeM(id){const l=GL(),neu=id===null,g=neu?{nom:"",h:90}:trouve(l,id);if(!g)return;
 const i=neu?l.length:l.indexOf(g),av=l[i-1]?.id;
 openM(`<form method="dialog">${head(neu?"Nouveau grade":esc(g.nom))}<div class="mb"><label>Nom du grade<input id="r_nom" value="${esc(g.nom)}" placeholder="Ex. 13e grade élève, 1re partie"></label>
 <div class="f2"><label>Heures à faire avant le passage suivant<input id="r_h" type="number" min="1" step="0.5" value="${g.h}"></label>
 ${id===0?"":`<label>Placé juste après<select id="r_ap">${l.filter(x=>x!==g).map(x=>`<option value="${x.id}" ${x.id===av?"selected":""}>${esc(x.nom)}</option>`).join("")}</select></label>`}</div>
 ${neu||id===0||partie.test(g.nom)?"":`<div><button type="button" data-a="splitGrade" data-id="${id}">Diviser en 1re et 2e partie</button><p class="small mute" style="margin:6px 0 0">Les élèves qui ont déjà ce grade seront notés à la 1re partie.</p></div>`}
 </div><div class="mf">${neu||id===0?"":`<button type="button" data-a="delGrade" data-id="${id}">Supprimer</button>`}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveGrade" data-id="${neu?"":id}">Enregistrer</button></div></form>`,{t:"grade",id})}
const newGid=l=>Math.max(1000,...l.map(g=>g.id))+1;
async function saveGrades(l){if(!S.config.club&&!loaded.has("config")){toast("Réglages pas encore chargés, réessayez dans un instant");return false}
 await save("config",{...(S.config.club||{}),id:"club",grades:l.map(({id,nom,h})=>({id,nom,h}))});return true}

function matM(id){const m=id?S.materiel[id]:{quantite:1,etat:"Bon"};if(!m)return;
 openM(`<form method="dialog">${head(id?esc(m.nom):"Nouvel article")}<div class="mb"><div class="f2"><label>Article<input id="m_nom" value="${esc(m.nom)}" placeholder="Ex. Pao, mannequin de bois"></label>
 <label>Catégorie<input id="m_cat" list="mcats" value="${esc(m.categorie)}"><datalist id="mcats">${["Protections","Frappe","Mannequin","Armes","Tenues","Tapis","Divers"].map(c=>`<option>${c}</option>`).join("")}</datalist></label>
 <label>Quantité<input id="m_q" type="number" min="0" value="${Number(m.quantite)||0}"></label><label>Alerte si stock ≤<input id="m_s" type="number" min="0" value="${Number(m.seuil)||0}"></label>
 <label>État<select id="m_et">${["Bon","Usé","À remplacer"].map(x=>`<option ${m.etat===x?"selected":""}>${x}</option>`).join("")}</select></label><label>Emplacement<input id="m_emp" value="${esc(m.emplacement)}"></label>
 <label>Prêté à<select id="m_pret"><option value="">Personne</option>${actifs().map(e=>`<option value="${esc(e.id)}" ${m.pretA===e.id?"selected":""}>${esc(nom(e))}</option>`).join("")}</select></label><label>Prix unitaire (€)<input id="m_px" type="number" min="0" step="0.01" value="${esc(m.prix)}"></label></div>
 <label>Notes<textarea id="m_n">${esc(m.notes)}</textarea></label></div>
 <div class="mf">${id?`<button type="button" data-a="delMat" data-id="${esc(id)}">Supprimer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveMat" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"mat",id})}

function stageM(id,date){const c=cfg(),s=id?S.stages[id]:{date:date||addDays(today(),30),heure:"10h00 – 16h00",lieu:c.adresse,prix:String(c.prixStage),prixPassage:String(c.prixPassage),heures:c.heuresStage,inscrits:[],rappels:true};if(!s)return;
 const ins=new Set(s.inscrits||[]),prs=new Set(s.presents||s.inscrits||[]),past=s.date<=today();
 openM(`<form method="dialog">${head(id?esc(s.titre):"Nouveau stage")}<div class="mb"><label>Titre<input id="s_tit" value="${esc(s.titre)}" placeholder="Ex. Stage Chi Sao"></label>
 <div class="f2"><label>Date<input id="s_date" type="date" value="${esc(s.date)}"></label><label>Horaire<input id="s_h" value="${esc(s.heure)}"></label><label>Prix du stage (€)<input id="s_px" type="number" min="0" value="${esc(s.prix)}"></label><label>Prix si passage de grade (€)<input id="s_pg" type="number" min="0" value="${esc(s.prixPassage??c.prixPassage)}"></label><label>Heures comptées pour le grade<input id="s_hr" type="number" min="0" step="0.5" value="${Number(s.heures)||Number(c.heuresStage)||5}"></label></div>
 <label>Adresse<input id="s_lieu" value="${esc(s.lieu)}"></label>
 <label>Lien vers l'affiche ou le document (facultatif)<input id="s_doc" type="url" value="${esc(s.doc)}" placeholder="https://…"></label>
 <label><input id="s_rap" type="checkbox" ${s.rappels!==false?"checked":""} style="width:auto"> Rappels J-30 / J-7 / J-1 activés</label>
 <h3>Inscrits <span class="small mute" id="icnt">${ins.size}</span></h3>
 <div class="chips">${actifs().map(e=>`<button type="button" class="chip ${ins.has(e.id)?"on":""}" data-a="itg" data-id="${esc(e.id)}">${esc(nom(e))}</button>`).join("")}</div>
 ${past?`<h3>Présents le jour du stage</h3><p class="small">Laissez allumés les élèves venus, éteignez les absents, puis <b>Enregistrer</b> : les heures du stage s'ajoutent alors à leur progression.</p><div class="chips">${actifs().map(e=>`<button type="button" class="chip ${prs.has(e.id)?"on":""}" data-a="ptg" data-id="${esc(e.id)}">${esc(nom(e))}</button>`).join("")}</div>`:""}
 ${past?`<h3>Ont passé leur grade à ce stage</h3><p class="small">Touchez les élèves qui ont réussi, puis <b>Enregistrer</b> : ils passent au grade suivant de la liste, la date du passage devient celle du stage, leurs heures en trop sont gardées pour le grade suivant (ex. 86 h + 5 h = 91 h : il repart à 1 h) et les frais (${Number(s.prixPassage??c.prixPassage)||0} €) sont notés dans leur fiche.</p><div class="chips">${actifs().filter(e=>ins.has(e.id)||(s.passages||[]).includes(e.id)).map(e=>{const done=(s.passages||[]).includes(e.id),nx=gnext(e.grade);return `<button type="button" class="chip ${done?"on":""}" ${done||!nx?"disabled":`data-a="gtg" data-id="${esc(e.id)}"`}>${esc(nom(e))} · ${done?"passé au "+gname(e.grade||0):nx?"vers le "+esc(nx.nom):"dernier grade atteint"}</button>`}).join("")||'<span class="small mute">Aucun inscrit.</span>'}</div>`:""}
 </div><div class="mf">${id?`<button type="button" data-a="delStage" data-id="${esc(id)}">Supprimer</button>`:""}<span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="saveStage" data-id="${esc(id||"")}">Enregistrer</button></div></form>`,{t:"stage",id,gp:[],ins:[...ins],prs:s.presents?[...prs]:null})}

async function confirmM(msg){return new Promise(r=>{const prev=dlg.innerHTML,pm=modal;
 const box=document.createElement("div");box.className="mb";box.innerHTML=`<p><b>${esc(msg)}</b></p><div class="bar" style="margin:0;justify-content:flex-end"><button type="button" id="cno">Annuler</button><button type="button" class="p" id="cyes">Supprimer</button></div>`;
 dlg.querySelector(".mf")?.replaceWith(box);box.scrollIntoView();
 box.querySelector("#cno").onclick=()=>{box.remove();dlg.innerHTML=prev;modal=pm;r(false)};box.querySelector("#cyes").onclick=()=>r(true)})}

/* ---------- Export ---------- */
function csv(rows){return rows.map(r=>r.map(v=>{const s=String(v??"");return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(";")).join("\n")}
function exp(name,rows){const blob=new Blob(["\ufeff"+csv(rows)],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
/* ---------- Calendrier (page Cours & appel) ---------- */
const CAL=calendrier({cnom,S,vals,cfg,save,del,esc,nom,openM,closeM,head,fv,toast,render,today,addDays,wk,dow,fds,pd,pret:()=>loaded.has("config"),cours:(id,d)=>coursM(id,d),stage:(id,d)=>stageM(id,d),appel:d=>A.appel({d})});
/* ---------- Actions ---------- */
const A={
 ...CAL.actions,
 close:()=>closeM(),
 pvM:d=>pvM(d.id),pvNon:d=>pvNon(d.id),
 pvLieu:(d,b)=>{modal.lieu=d.l;b.parentElement.querySelectorAll(".chip").forEach(x=>x.classList.toggle("on",x===b))},
 pvOk(d){const p=S.prives[d.id],o={etat:"propose",date:fv("pv_d"),heure:fv("pv_h"),duree:Number(fv("pv_n"))||60,lieu:modal.lieu,mot:fv("pv_m"),non:""};
  if(!p){closeM();toast("L'élève a annulé sa demande");return}if(!o.date||!o.heure){toast("Indiquez la date et l'heure");return}if(o.date<today()){toast("Cette date est déjà passée");return}
  api.update("prives",p.id,o);pvDire(p,`Je te propose ${quandPrive(o)}, ${o.lieu===CHEZ?"chez moi":o.lieu.replace("Salle","en salle")}.${o.mot?"\n"+o.mot:""}\nDis-moi si ça te va dans « Ma progression ».`);closeM();toast("Proposition envoyée à l'élève")},
 pvNonOk(d){const p=S.prives[d.id],mot=fv("pv_m");if(!p){closeM();toast("L'élève a annulé sa demande");return}const dem=etatPrive(p,today())==="attente";
  api.update("prives",p.id,{etat:dem?"refuse":"annule",mot});pvDire(p,(dem?"Pas possible pour le moment.":`Je dois annuler le cours privé : ${quandPrive(p)}.`)+(mot?"\n"+mot:""));closeM();toast(dem?"Refus envoyé à l'élève":"Cours annulé, l'élève est prévenu")},
 newCmd:()=>cmdM(null),editCmd:d=>cmdM(d.id),cFlt:d=>{cflt=d.f;render()},
 async saveCmd(d){const el=fv("c_el"),art=fv("c_art"),li=fv("c_lien"),ts=fv("c_tsel"),tai=ts==="autre"?fv("c_tai"):ts==="-"?"":ts;if(!el){toast("Choisissez pour qui");return}if(!ts||(ts==="autre"&&!tai)){toast("Choisissez la taille (ou « Pas de taille »)");return}if(!art){toast("Indiquez l'article");return}if(li&&!okUrl(li)){toast("Le lien doit commencer par https://");return}
  const o={...(d.id?S.commandes[d.id]:{date:today(),cree:new Date().toISOString(),de:"prof"}),eleveId:el.startsWith("prof:")?"":el,pour:el.startsWith("prof:")?el.slice(5):"",article:art,taille:tai,quantite:Math.max(1,Number(fv("c_q"))||1),prix:fv("c_px")===""?"":Number(fv("c_px")),lien:li,remarque:fv("c_rem")};if(d.id)o.id=d.id;
  await save("commandes",o);closeM();toast("Commande enregistrée")},
 async delCmd(d){if(await confirmM("Supprimer cette commande ?")){await del("commandes",d.id);closeM()}},
 cStep(d){const c=S.commandes[d.id];if(!c)return;const k=d.k,on=!c[k],o={[k]:on?today():""};
  if(on&&k==="recu"&&!c.avertie&&S.eleves[c.eleveId]){o.avertie=true;api.add("messages",{eleveId:c.eleveId,de:"prof",type:"Commande",date:today(),texte:`Bonne nouvelle : ta commande est arrivée au club ! ${c.article}${c.taille?" (taille "+c.taille+")":""}${Number(c.quantite)>1?" ×"+Number(c.quantite):""}. Je te la donne au prochain cours.`,lu:false,cree:new Date().toISOString()})}
  api.update("commandes",c.id,o);toast((on?"✓ ":"Décoché : ")+CSTEPS.find(x=>x[0]===k)[1]+(on&&k==="recu"&&o.avertie?" · l'élève est prévenu":""))},
 async payOk(d){const e=S.eleves[d.id],m=PAY[e?.paiement];if(!m)return;const t=today(),base=e.cotisationEcheance&&e.cotisationEcheance>=addDays(t,-31)?e.cotisationEcheance:t,jusqu=addMonths(base,m[1]);
  await save("eleves",{...e,cotisationEcheance:jusqu,paiements:[...(e.paiements||[]).slice(-23),{le:t,jusqu}]});toast(`${nom(e)} : cotisation payée jusqu'au ${fd(jusqu)}`)},
 fiche:d=>fiche(d.id),newEleve:()=>fiche(null),
 bulkM:()=>openM(`<form method="dialog">${head("Ajouter plusieurs élèves")}<div class="mb"><p class="small">Un élève par ligne : le prénom puis le nom. Le nom peut manquer, il sera complété plus tard.</p>
  <label>Élèves<textarea id="b_list" rows="9" placeholder="Prénom Nom"></textarea></label><p class="small mute">Les fiches sont créées avec le grade Débutant et 2 cours par semaine. Ouvrez ensuite chaque fiche pour compléter le téléphone, l'adresse, l'e-mail, le grade et la formule.</p></div>
  <div class="mf"><span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="bulkSave">Créer les fiches</button></div></form>`,{t:"bulk"}),
 async bulkSave(){const l=fv("b_list").split(/[\n,;]+/).map(x=>x.replace(/["“”]/g,"").trim().replace(/\s+/g," ")).filter(Boolean);if(!l.length){toast("Écrivez au moins un nom");return}
  const ex=new Set(vals("eleves").map(e=>nom(e).toLowerCase()));let n=0,skip=[];
  for(const x of l){const [pr,...rest]=x.split(" ");const o={prenom:pr,nom:rest.join(" "),grade:0,inscription:today(),formule:"2",actif:true,heuresInitiales:0};
   if(ex.has(nom(o).toLowerCase())){skip.push(x);continue}ex.add(nom(o).toLowerCase());await save("eleves",o);n++}
  closeM();toast(`${n} fiche${n>1?"s":""} créée${n>1?"s":""}`+(skip.length?` · déjà là : ${skip.join(", ")}`:""))},ftab:d=>fiche(modal.id,d.t),
 async saveEleve(d){const miss=[["e_prenom","prénom"],["e_nom","nom"],["e_tel","téléphone"],["e_adr","adresse"],["e_email","e-mail"]].filter(([i])=>!fv(i)).map(x=>x[1]);
  if(miss.length){toast("À compléter : "+miss.join(", "));dlg.querySelector("#"+["e_prenom","e_nom","e_tel","e_adr","e_email"].find(i=>!fv(i)))?.focus();return}
  const o={...(d.id?S.eleves[d.id]:{}),prenom:fv("e_prenom"),nom:fv("e_nom"),tel:fv("e_tel"),email:fv("e_email"),naissance:fv("e_naiss"),grade:Number(fv("e_grade")),adresse:fv("e_adr"),urgence:fv("e_urg"),inscription:fv("e_ins"),dernierPassage:fv("e_dp"),cotisationEcheance:fv("e_cote"),assurance:fv("e_ass"),heuresInitiales:Number(fv("e_hi"))||0,heuresTotalesAvant:Number(fv("e_ht"))||0,medical:fv("e_med"),formule:fv("e_form")||"2",paiement:fv("e_pay"),niveauPratique:Number(fv("e_np"))||0,debloque:[...dlg.querySelectorAll("[data-deb]:checked")].map(x=>x.value),actif:$("e_act").checked};
  if(d.id)o.id=d.id;const id=await save("eleves",o);toast("Fiche enregistrée");d.id?closeM():fiche(id)},
 async saveSuivi(d){await save("eleves",{...S.eleves[d.id],souhait:fv("e_souhait"),notes:fv("e_notes"),objectif:fv("e_obj"),pretPassage:$("e_pret").checked});toast("Suivi enregistré")},
 tgl:(d,b)=>{const s=new Set(modal.acq);s.has(d.id)?s.delete(d.id):s.add(d.id);modal.acq=[...s];b.classList.toggle("on")},
 async saveTech(d){await save("eleves",{...S.eleves[d.id],techniquesAcquises:modal.acq});toast("Techniques enregistrées")},
 async passGrade(d){const e=S.eleves[d.id],g=gnext(e.grade)?.id;if(!g)return;const dt=today(),t=stat(e),rest=Math.max(0,Math.round((t.h-t.cible)*10)/10);
  await save("eleves",{...e,grade:g,dernierPassage:dt,heuresInitiales:rest,pretPassage:false,historiqueGrades:[...(e.historiqueGrades||[]),{grade:g,date:dt,rem:fv("g_rem"),frais:Number(cfg().prixPassage)||15,paye:$("g_paye").checked}]});toast("Bravo ! Passage au "+gnom(g));setTimeout(()=>fiche(d.id,"grade"),300)},
 async delEleve(d){if(await confirmM("Supprimer définitivement cette fiche élève ?")){await del("eleves",d.id);closeM();toast("Fiche supprimée")}},
 async csvEleves(){await exp("eleves.csv",[["Prénom","Nom","Grade","Téléphone","E-mail","Adresse","Naissance","Urgence","Inscription","Dernier passage","Cotisation","Assurance","Heures vers grade","Assiduité 90j","Actif"],...vals("eleves").map(e=>{const s=stat(e);return[e.prenom,e.nom,gnom(e.grade),e.tel,e.email,e.adresse,e.naissance,e.urgence,e.inscription,e.dernierPassage,cotis(e)[0],e.assurance,s.h,s.ass??"",e.actif===false?"non":"oui"]})])},
 async csvPres(){const el=vals("eleves").sort((a,b)=>nom(a).localeCompare(nom(b)));const cf=coursFaits();await exp("presences.csv",[["Date","Séance",...el.map(nom)],...cf.map(c=>[c.date,c.titre||"Cours",...el.map(e=>c.presences?.[e.id]||"")])])},
 async csvMat(){await exp("materiel.csv",[["Article","Catégorie","Quantité","État","Emplacement","Prêté à","Prix"],...vals("materiel").map(m=>[m.nom,m.categorie,m.quantite,m.etat,m.emplacement,m.pretA&&S.eleves[m.pretA]?nom(S.eleves[m.pretA]):"",m.prix])])},
 apercu:d=>{sessionStorage.setItem("wt-apercu",d.id);location.hash="accueil";location.reload()},
 hper:d=>{hp=Number(d.d);render()},
 appel:d=>{qInit(d?.d);if(location.hash==="#appel")render();else location.hash="appel"},
 /* Congé, jour férié… : ni rappel ni question aux élèves pour ce jour. Plusieurs jours à la fois : page Cours & appel. */
 async annul(d){if(!S.config.club&&!loaded.has("config")){toast("Réglages pas encore chargés, réessayez dans un instant");return}
  await save("config",{...(S.config.club||{}),id:"club",annules:[...new Set([...(cfg().annules||[]),d.d])]});toast(`Pas de cours ${fds(d.d)} : les élèves le voient dans l'appli`)},
 async remet(d){await save("config",{...(S.config.club||{}),id:"club",...CAL.debloque(d.d)});toast("Cours remis")},
 qtap:(d,b)=>{Q.pres[d.id]=Q.pres[d.id]==="P"?undefined:"P";if(!Q.pres[d.id])delete Q.pres[d.id];qKeep();render()},
 qset:(d)=>{Q.pres[d.id]=Q.pres[d.id]===d.s?undefined:d.s;if(!Q.pres[d.id])delete Q.pres[d.id];qKeep();render()},
 qall:()=>{actifs().filter(e=>vientPeut(e,Q.date)&&reponse(e,Q.date)!==false&&!Q.pres[e.id]).forEach(e=>Q.pres[e.id]="P");qKeep();render()},
 async qsave(){const jourQ=Q.date;const att=actifs().filter(e=>(!e.inscription||e.inscription<=Q.date)&&attendu(e,Q.date)===1);const pres={...Q.pres};att.forEach(e=>{if(!pres[e.id])pres[e.id]=reponse(e,Q.date)===false?"E":"A"});
  if(!Object.values(pres).some(x=>x==="P")){toast("Touchez au moins un élève présent");return}
  const c=cfg(),x=Q.id&&S.cours[Q.id]||vals("cours").find(k=>k.date===Q.date);
  const o={...(x||{titre:"Cours collectif",duree:CAL.duree(Q.date),themes:Object.fromEntries(cats().map(k=>[k,0])),techniques:[]}),date:Q.date,presences:pres};o.statut=Q.date<=today()?"fait":"prévu";if(x)o.id=x.id;
  await save("cours",o);const n=Object.values(pres).filter(v=>v==="P").length;Q=null;CAL.vers(jourQ);localStorage.removeItem("wt-appel");toast(`Appel enregistré : ${n} présent${n>1?"s":""}`);location.hash="accueil"},
 prep:d=>{const c=vals("cours").find(x=>x.date===d.d);coursM(c?.id,d.d)},
 editCours:d=>coursM(d.id),
 pae:(d,b)=>{const e=b.parentElement.dataset.e;modal.pres[e]=modal.pres[e]===d.s?undefined:d.s;if(!modal.pres[e])delete modal.pres[e];b.parentElement.querySelectorAll("button").forEach(x=>x.classList.toggle("on",modal.pres[e]===x.dataset.s));count()},
 allP:()=>{dlg.querySelectorAll('.pae[data-x="1"]').forEach(p=>{modal.pres[p.dataset.e]="P";p.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x.dataset.s==="P"))});count()},
 ktg:(d,b)=>{const s=new Set(modal.tech);s.has(d.id)?s.delete(d.id):s.add(d.id);modal.tech=[...s];b.classList.toggle("on")},
 async saveCours(d){const date=fv("k_date")||today();const th={...(S.cours[d.id]?.themes||{})};dlg.querySelectorAll("[data-th]").forEach(r=>th[r.dataset.th]=Number(r.value));
  const o={...(d.id?S.cours[d.id]:{}),date,duree:Number(fv("k_dur"))||120,titre:fv("k_tit"),themes:th,techniques:modal.tech,presences:modal.pres,note:fv("k_note")};
  o.statut=Object.keys(o.presences).length&&date<=today()?"fait":"prévu";if(d.id)o.id=d.id;await save("cours",o);CAL.vers(date);closeM();render();toast(o.statut==="fait"?"Appel enregistré":"Séance préparée")},
 async delCours(d){if(await confirmM("Supprimer cette séance et son appel ?")){await del("cours",d.id);closeM()}},
 tsub:d=>{tsub=d.t;render()},
 async seedTech(){for(const [categorie,n,grade] of DEFAULT_TECH)await save("techniques",{nom:n,categorie,grade,description:""});toast("Liste des techniques ajoutée")},
 pg:d=>{P.grp=P.grp.includes(d.id)?P.grp.filter(x=>x!==d.id):[...P.grp,d.id];P.sel=P.sel.filter(id=>S.techniques[id]);if(P.mode==="rnd")P.sel=tdraw(okG,P.nb);P.per=null;render()},
 pm:d=>{P.mode=d.m;if(d.m==="rnd")P.sel=tdraw(okG,P.nb);P.per=null;render()},
 patt:()=>{P.grp=actifs().filter(e=>attendu(e,P.date)===1).map(e=>e.id);P.sel=P.sel.filter(id=>S.techniques[id]);if(P.mode==="rnd")P.sel=tdraw(okG,P.nb);P.per=null;render()},
 pagain:()=>{P.sel=tdraw(okG,P.nb);P.per=null;render()},
 pper:()=>{P.per={};P.open=P.grp[0]||null;render()},
 pextra:d=>{const e=S.eleves[d.id],p=P.per[d.id],m=0;const pool=techs().filter(t=>okE(e,t)&&!p.t.includes(t.id)).sort((a,b)=>lv(b)-lv(a)||Math.random()-.5).slice(0,6).sort(()=>Math.random()-.5).slice(0,2);p.t.push(...pool.map(t=>t.id));P.open=d.id;render();toast(pool.length?pool.length+" technique(s) ajoutée(s)":"Plus rien à ajouter à son niveau")},
 /* séance prévue sans élèves : les techniques et la répartition du temps, l'appel se fera le jour même */
 async pseance(){const date=P.date||today(),c=vals("cours").find(x=>x.date===date),t=P.sel.filter(id=>S.techniques[id]);if(!t.length)return;
  const dur=Number(c?.duree)||CAL.duree(date);
  await save("cours",{...(c||{titre:"Cours collectif",duree:dur,presences:{},statut:"prévu"}),date,techniques:t,themes:themesDe(t,dur)});
  toast("Séance prévue le "+fds(date));P.sel=[];P.mode="";render()},
 async psave(){const date=P.date||today(),c=vals("cours").find(x=>x.date===date);
  const prog={};Object.entries(P.per).forEach(([id,p])=>{if(P.grp.includes(id))prog[id]={t:p.t.filter(x=>S.techniques[x]),note:(p.note||"").trim()}});
  const u=[...new Set(Object.values(prog).flatMap(p=>p.t))],dur=Number(c?.duree)||CAL.duree(date);
  const pres={...(c?.presences||{})};P.grp.forEach(id=>{if(!pres[id])pres[id]="P"});
  const o={...(c||{titre:"Cours collectif",duree:dur}),date,techniques:u,programmes:prog,themes:themesDe(u,dur),presences:pres};o.statut=Object.keys(pres).length&&date<=today()?"fait":"prévu";if(c)o.id=c.id;
  await save("cours",o);toast("Programme enregistré dans "+Object.keys(prog).length+" fiche(s)");P.sel=[];P.per=null;P.mode="";P.grp=[];render()},
 newTech:d=>techM(null,d.cat),editTech:d=>techM(d.id),
 async saveTechnique(d){if(!fv("t_nom")){toast("Indiquez un nom");return}const u=fv("t_url");if(u&&!okUrl(u)){toast("Le lien doit commencer par https://");return}
  const c=fv("t_cat")===NEUF?await ajouteCat(fv("t_nc")):catL().find(x=>x.id===fv("t_cat"));if(!c)return;
  const id=await save("techniques",{...(d.id?S.techniques[d.id]:{}),...(d.id?{id:d.id}:{}),nom:d.id?fv("t_nom"):detail(c,fv("t_nom")),categorie:c.id,grade:Number(fv("t_gr")),description:fv("t_desc"),video:u});if(!d.id)coche([id]);closeM();render();toast("Technique enregistrée")},
 retTech:d=>retM(d.id),
 async retTechOk(d){const t=S.techniques[d.id];if(!t)return;await save("techniques",{...t,retiree:true});
  P.sel=P.sel.filter(x=>x!==d.id);Object.values(P.per||{}).forEach(p=>p.t=p.t.filter(x=>x!==d.id));closeM();render();toast("Technique retirée")},
 async remetTech(d){const t=S.techniques[d.id];if(!t)return;await save("techniques",{...t,retiree:false});toast("Technique remise dans la liste")},
 newCat:()=>catM(null),editCat:d=>catM(d.id),
 async saveCat(d){const l=catL(),n=propre(fv("c_nom")),gr=Number(fv("c_gr")),det=fv("c_det").split("\n").map(propre).filter(Boolean);let c;
  if(d.id){c=l.find(x=>x.id===d.id);if(!c)return;if(!n){toast("Indiquez le nom de la catégorie");return}
   if(l.some(x=>x.id!==c.id&&pareil(x.nom,n))){toast("Cette catégorie existe déjà");return}
   if(n!==c.nom){const av=c.nom+" : ",tl=vals("techniques").filter(t=>t.categorie===c.id&&t.nom.startsWith(av));c.nom=n;if(!await saveCats(l))return;
    for(const t of tl)await save("techniques",{...t,nom:`${n} : ${t.nom.slice(av.length)}`})}}
  else{c=await ajouteCat(n);if(!c)return}
  const deja=vals("techniques").filter(t=>t.categorie===c.id),ids=[];
  for(const x of det){const nm=detail(c,x);const y=deja.find(t=>pareil(t.nom,nm));if(y&&!y.retiree)continue;
   const t=y?{...y,retiree:false}:{nom:nm,categorie:c.id,grade:gr,description:""},id=await save("techniques",t);ids.push(id);if(y)y.retiree=false;else deja.push({...t,id})}
  const k=ids.length;coche(ids);if(!enPrep()){tsub="liste";tc=""}closeM();render();toast((d.id?"Catégorie enregistrée":"Catégorie ajoutée")+(k?`, ${k} détail${k>1?"s":""} en plus`:""))},
 async delCat(d){const l=catL(),n=techs().filter(t=>t.categorie===d.id).length;
  if(n){toast(`Impossible : elle contient encore ${n} technique${n>1?"s":""}`);return}if(l.length<2){toast("Gardez au moins une catégorie");return}
  if(await confirmM("Supprimer cette catégorie ?")&&await saveCats(l.filter(c=>c.id!==d.id))){if(tc===d.id)tc="";closeM();render();toast("Catégorie supprimée")}},
 async progVis(d){if(!S.config.club&&!loaded.has("config")){toast("Réglages pas encore chargés, réessayez dans un instant");return}
  await save("config",{...(S.config.club||{}),id:"club",programmeVisible:!!d.v});toast(d.v?"Les élèves voient le programme":"Programme caché aux élèves")},
 newGrade:()=>gradeM(null),editGrade:d=>gradeM(Number(d.id)),
 async saveGrade(d){const l=GL(),neu=d.id==="",id=neu?newGid(l):Number(d.id),nm=fv("r_nom").replace(/\s+/g," "),h=Number(fv("r_h"));
  if(!nm){toast("Indiquez le nom du grade");return}if(!(h>0)){toast("Indiquez les heures");return}
  if(l.some(x=>x.id!==id&&x.nom.toLowerCase()===nm.toLowerCase())){toast("Ce grade existe déjà");return}
  const g={id,nom:nm,h},r=l.filter(x=>x.id!==id);r.splice(id===0?0:r.findIndex(x=>x.id===Number(fv("r_ap")))+1,0,g);
  if(await saveGrades(r)){closeM();toast(neu?"Grade ajouté":"Grade enregistré")}},
 async splitGrade(d){const l=GL(),i=l.findIndex(x=>x.id===Number(d.id)),g=l[i];if(!g)return;
  l.splice(i,1,{...g,nom:g.nom+", 1re partie"},{id:newGid(l),nom:g.nom+", 2e partie",h:g.h});if(await saveGrades(l)){closeM();toast("Grade divisé en 2 parties")}},
 async delGrade(d){const id=Number(d.id),n=vals("eleves").filter(e=>(Number(e.grade)||0)===id||(e.historiqueGrades||[]).some(x=>Number(x.grade)===id)).length;
  if(n){toast(`Impossible : ${n} élève${n>1?"s ont":" a"} ce grade ou l'${n>1?"ont":"a"} passé`);return}
  if(await confirmM("Supprimer ce grade de la liste ?")&&await saveGrades(GL().filter(x=>x.id!==id))){closeM();toast("Grade supprimé")}},
 newMat:()=>matM(null),editMat:d=>matM(d.id),
 async saveMat(d){if(!fv("m_nom")){toast("Indiquez un nom");return}await save("materiel",{...(d.id?S.materiel[d.id]:{}),...(d.id?{id:d.id}:{}),nom:fv("m_nom"),categorie:fv("m_cat"),quantite:Number(fv("m_q"))||0,seuil:Number(fv("m_s"))||0,etat:fv("m_et"),emplacement:fv("m_emp"),pretA:fv("m_pret"),prix:fv("m_px"),notes:fv("m_n")});closeM();toast("Article enregistré")},
 async delMat(d){if(await confirmM("Supprimer cet article ?")){await del("materiel",d.id);closeM()}},
 newStage:()=>stageM(null),editStage:d=>stageM(d.id),
 ptg:(d,b)=>{const s=new Set(modal.prs||modal.ins);s.has(d.id)?s.delete(d.id):s.add(d.id);modal.prs=[...s];b.classList.toggle("on")},
 async gpaye(d){const e=S.eleves[d.id];await save("eleves",{...e,historiqueGrades:(e.historiqueGrades||[]).map(x=>String(x.grade)===d.g?{...x,paye:true}:x)});toast("Frais de passage payés");setTimeout(()=>fiche(d.id,"grade"),300)},
 async iOk(d){const q=S.inscriptions[d.id];if(!q)return;const c=code(),o={prenom:q.prenom||"",nom:q.nom||"",tel:q.tel||"",email:q.email||"",adresse:q.adresse||"",naissance:q.naissance||"",urgence:q.urgence||"",medical:q.medical||"",formule:q.formule||"2",paiement:q.paiement||"",grade:0,inscription:document.getElementById("ia_"+d.id)?.value||today(),actif:true,heuresInitiales:0,code:c};
  const m=PAY[o.paiement];if(document.getElementById("ip_"+d.id)?.checked&&m){o.cotisationEcheance=addMonths(o.inscription,m[1]);o.paiements=[{le:today(),jusqu:o.cotisationEcheance}]}
  const id=await save("eleves",o);api.set("invitations",c,{eleveId:id});api.set("users",d.id,{role:"eleve",eleveId:id,code:c,email:q.email||"",fcmTokens:[]});api.del("inscriptions",d.id);toast(`${o.prenom} est activé : son espace élève s'ouvre`)},
 iNo:d=>{api.del("inscriptions",d.id);toast("Inscription refusée")},
 dOk:d=>{const q=S.demandes[d.id];api.set("users",d.id,{role:"prof",email:q?.email||""});api.del("demandes",d.id);toast("Accès professeur donné")},
 dNo:d=>{api.del("demandes",d.id);toast("Demande refusée")},
 grpM:()=>{const el=actifs(),gs=[...new Set(el.map(e=>e.grade||0))].sort((a,b)=>gord(a)-gord(b));
  openM(`<form method="dialog">${head("Message aux élèves")}<div class="mb">
  <h3>À qui ?</h3><div class="chips"><button type="button" class="chip" data-a="gsel" data-k="all">Tous les élèves (${el.length})</button>${gs.map(g=>`<button type="button" class="chip" data-a="gsel" data-k="g${g}">${gname(g)} (${el.filter(e=>(e.grade||0)===g).length})</button>`).join("")}</div>
  <p class="small mute" style="margin:8px 0 4px">Ou touchez les élèves un par un :</p>
  <div class="chips" id="grpEl">${el.map(e=>`<button type="button" class="chip" data-a="gtog" data-id="${esc(e.id)}">${esc(nom(e))}</button>`).join("")}</div>
  <p class="small"><b id="grpN">0</b> destinataire(s)</p>
  <label>Type<select id="g_type"><option>Information</option><option>Motivation</option><option>Exercice à la maison</option><option>Conseil technique</option></select></label>
  <label>Message<textarea id="g_txt" placeholder="Ex. Pas de cours jeudi, on se retrouve lundi !"></textarea></label></div>
  <div class="mf"><span class="sp"></span><button type="button" data-a="close">Annuler</button><button class="p" data-a="grpSend">Envoyer</button></div></form>`,{t:"grp",sel:[]})},
 gsel:d=>{const el=actifs(),ids=d.k==="all"?el.map(e=>e.id):el.filter(e=>"g"+(e.grade||0)===d.k).map(e=>e.id),all=ids.every(id=>modal.sel.includes(id));
  modal.sel=all?modal.sel.filter(id=>!ids.includes(id)):[...new Set([...modal.sel,...ids])];grpRefresh()},
 gtog:d=>{modal.sel=modal.sel.includes(d.id)?modal.sel.filter(x=>x!==d.id):[...modal.sel,d.id];grpRefresh()},
 grpSend(){const t=fv("g_txt");if(!modal.sel.length){toast("Choisissez au moins un élève");return}if(!t){toast("Écrivez le message");return}
  const c=new Date().toISOString(),ty=fv("g_type");modal.sel.forEach(id=>api.add("messages",{eleveId:id,de:"prof",type:ty,date:today(),texte:t,lu:false,cree:c}));toast(`Message envoyé à ${modal.sel.length} élève${modal.sel.length>1?"s":""}`);closeM()},
 async passM(d){const e=S.eleves[d.id];if(!e?.passeport){toast("Le passeport se prépare, réessayez dans un instant");return}
  const url=location.origin+"/passeport.html#"+e.passeport;let svg="";try{const {default:qrcode}=await import("./vendor/qrcode.mjs");const q=qrcode(0,"M");q.addData(url);q.make();svg=q.createSvgTag({cellSize:6,margin:2,scalable:true})}catch{svg='<p class="small">QR indisponible hors ligne.</p>'}
  openM(`<form method="dialog">${head("Passeport de "+esc(nom(e)))}<div class="mb" id="passPrint"><div style="max-width:260px;margin:auto">${svg}</div>
  <p class="small" style="text-align:center"><b>${esc(nom(e))}</b> · ${esc(cfg().nom)}</p>
  <p class="small mute">Collez ce QR dans le passeport papier. Toute personne qui le scanne voit le parcours (heures, stages, grades), en allemand ou en français, jamais les coordonnées ni les infos médicales. Le QR reste valable et la page est toujours à jour.</p>
  <p class="small"><a href="${esc(url)}" target="_blank" rel="noopener">Ouvrir la page du passeport</a></p></div>
  <div class="mf"><button type="button" data-a="passNew" data-id="${esc(d.id)}">Nouveau QR (l'ancien ne marche plus)</button><span class="sp"></span><button type="button" data-a="close">Fermer</button><button type="button" class="p" data-a="passPrint">Imprimer</button></div></form>`,{t:"pass",id:d.id})},
 passPrint:()=>{document.body.classList.add("printing");window.print();setTimeout(()=>document.body.classList.remove("printing"),500)},
 async passNew(d){if(!await confirmM("Créer un nouveau QR ? L'ancien passeport imprimé ne fonctionnera plus."))return;const e=S.eleves[d.id],old=e.passeport,t=ptoken();
  await api.update("eleves",d.id,{passeport:t});if(old)api.del("passeports",old);lastSync["pp_"+d.id]="";toast("Nouveau QR créé");setTimeout(()=>A.passM(d),800)},
 mVu:d=>{api.update("messages",d.id,{lu:true})},
 mRep:d=>{api.update("messages",d.id,{lu:true});fiche(d.e,"msg")},
 gtg:(d,b)=>{const s=new Set(modal.gp);s.has(d.id)?s.delete(d.id):s.add(d.id);modal.gp=[...s];b.classList.toggle("on")},
 itg:(d,b)=>{const s=new Set(modal.ins);s.has(d.id)?s.delete(d.id):s.add(d.id);modal.ins=[...s];b.classList.toggle("on");$("icnt").textContent=s.size},
 async saveStage(d){if(!fv("s_tit")){toast("Indiquez un titre");return}const u=fv("s_doc");await save("stages",{...(d.id?S.stages[d.id]:{}),...(d.id?{id:d.id}:{}),titre:fv("s_tit"),date:fv("s_date"),heure:fv("s_h"),prix:fv("s_px"),prixPassage:fv("s_pg"),lieu:fv("s_lieu"),doc:/^https:\/\//.test(u)?u:"",rappels:$("s_rap").checked,heures:Number(fv("s_hr"))||0,inscrits:modal.ins,...(modal.prs||S.stages[d.id]?.date<=today()?{presents:[...new Set([...(modal.prs||modal.ins),...(modal.gp||[])])]}:{}),passages:[...new Set([...(S.stages[d.id]?.passages||[]),...(modal.gp||[])])]});
  const st=S.stages[d.id],dt=fv("s_date")||today(),fr=Number(fv("s_pg"))||0,gp=(modal.gp||[]).filter(id=>!(st?.passages||[]).includes(id)&&S.eleves[id]);
  const sh=Number(fv("s_hr"))||Number(cfg().heuresStage)||5;
  for(const id of gp){const e=S.eleves[id],g=gnext(e.grade)?.id;if(!g)continue;const t=stat(e),since=e.dernierPassage||e.inscription||"0000",counted=(st?.presents||[]).includes(id)&&dt>since&&dt<=today(),rest=Math.max(0,Math.round((t.h+(counted?0:sh)-t.cible)*10)/10);
   await save("eleves",{...e,id,grade:g,dernierPassage:dt,heuresInitiales:rest,pretPassage:false,historiqueGrades:[...(e.historiqueGrades||[]),{grade:g,date:dt,rem:"Stage : "+fv("s_tit"),frais:fr,paye:false}]})}
  closeM();toast(gp.length?`Stage enregistré · ${gp.length} passage${gp.length>1?"s":""} de grade 🎉`:"Stage enregistré")},
 async delStage(d){if(await confirmM("Supprimer ce stage ?")){await del("stages",d.id);closeM()}},
 async addMsg(d){const t=fv("m_txt");if(!t){toast("Écrivez le message");return}
  api.add("messages",{eleveId:d.id,de:"prof",type:fv("m_type"),date:fv("m_date")||today(),texte:t,lu:false,cree:new Date().toISOString()});toast("Message envoyé à l'élève");setTimeout(()=>fiche(d.id,"msg"),200)},
 async delMsg(d){await del("messages",d.m);setTimeout(()=>fiche(d.id,"msg"),200)},
 lireDemande(d){const m=S.messages[d.id];if(!m)return;api.update("messages",m.id,{lu:true});fiche(m.eleveId,"msg")},
 async rcopy(d){const x=dues()[d.i];if(!x)return;try{await navigator.clipboard.writeText(rmsg(x));toast("Message copié")}catch{toast("Copie refusée par le navigateur")}},
 async rsent(d){const x=dues()[d.i];if(!x)return;await save("eleves",{...x.e,["rappel_"+x.k]:{d:x.d||"att",le:today()}});toast("Rappel marqué comme envoyé")},
 async rappel(d){const s=S.stages[d.id],ad=s.lieu||cfg().adresse,n=Math.round((pd(s.date)-pd(today()))/864e5);
  const txt=`🥋 ${s.titre}\n📅 ${fd(s.date)} (dans ${n} jour${n>1?"s":""}) · ${s.heure||""}\n📍 ${ad}${ad?"\n🚗 Waze : https://waze.com/ul?q="+encodeURIComponent(ad)+"&navigate=yes":""}${s.doc?"\n📄 "+s.doc:""}\n${s.prix?"💶 Stage : "+s.prix+" €"+(s.prixPassage?" · passage de grade : "+s.prixPassage+" €":"")+"\n":""}Déjà ${(s.inscrits||[]).length} inscrit${(s.inscrits||[]).length>1?"s":""}. Réponds pour t'inscrire !`;
  try{await navigator.clipboard.writeText(txt);toast("Message copié : collez-le dans le groupe WhatsApp")}catch{toast("Copie refusée par le navigateur")}},
};
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-a]");if(!b)return;const f=A[b.dataset.a];if(!f)return;ev.preventDefault();Promise.resolve(f(b.dataset,b)).catch(()=>{})});
document.addEventListener("toggle",ev=>{const d=ev.target;if(d.dataset?.o&&d.open)P.open=d.dataset.o},true);
dlg.addEventListener("input",ev=>{if(/^th\d|k_dur/.test(ev.target.id))gauge()});
dlg.addEventListener("submit",ev=>ev.preventDefault());
dlg.addEventListener("keydown",ev=>{if(ev.key==="Enter"&&ev.target.tagName==="INPUT"&&ev.target.type!=="checkbox")ev.preventDefault()});
document.addEventListener("input",ev=>{const t=ev.target;if(t.dataset.pnote&&P.per?.[t.dataset.pnote])P.per[t.dataset.pnote].note=t.value;
 if(t.id==="fq"){fq=t.value;$("elist").innerHTML=eleveTable()}});
document.addEventListener("change",ev=>{const t=ev.target;
 if(t.id==="c_tsel"){const l=dlg.querySelector("#c_tail");if(l){l.hidden=t.value!=="autre";if(t.value==="autre")dlg.querySelector("#c_tai").focus()}}
 if(t.id==="t_cat"){const l=dlg.querySelector("#t_ncl");l.hidden=t.value!==NEUF;if(!l.hidden)dlg.querySelector("#t_nc").focus()}
 if(t.id==="p_date"&&t.value){P.date=t.value;render()}
 if(t.id==="q_date"&&t.value){qInit(t.value);render()}
 if(t.id==="p_nb"){P.nb=Math.max(1,Math.min(15,Number(t.value)||6));P.sel=tdraw(okG,P.nb);P.per=null;render()}
 if(t.dataset.ps){P.sel=t.checked?[...P.sel,t.value]:P.sel.filter(x=>x!==t.value);P.per=null;render()}
 if(t.dataset.pe){const p=P.per[t.dataset.pe];p.t=t.checked?[...p.t,t.value]:p.t.filter(x=>x!==t.value);P.open=t.dataset.pe;render()}
 if(t.dataset.tlv){const x=S.techniques[t.dataset.tlv];if(x)save("techniques",{...x,grade:Number(t.value)}).then(()=>toast(x.nom+" : niveau "+t.value))}
 if(t.id==="fg"){fg=t.value;$("elist").innerHTML=eleveTable()}if(t.id==="fs"){fs=t.value;$("elist").innerHTML=eleveTable()}if(t.id==="tc"){tc=t.value;render()}});
document.addEventListener("submit",ev=>{if(ev.target.id!=="profAdd")return;ev.preventDefault();const u=$("p_uid").value.trim();
 if(!/^[A-Za-z0-9]{20,40}$/.test(u)){toast("Identifiant invalide");return}api.set("users",u,{role:"prof"});$("p_uid").value="";toast("Accès professeur donné")});
document.addEventListener("submit",async ev=>{if(ev.target.id!=="cfgf")return;ev.preventDefault();
 await save("config",{...(S.config.club||{}),id:"club",nom:$("c_nom").value.trim()||DEF_CFG.nom,horaire:$("c_hor").value.trim(),adresse:$("c_adr").value.trim(),duree:Number($("c_dur").value)||120,jours:[...document.querySelectorAll("[name=jr]:checked")].map(i=>Number(i.value)),salles:{...(cfg().salles||{}),...Object.fromEntries([...document.querySelectorAll("[name=sal]")].map(i=>[i.dataset.j,i.value]))},prixStage:Number($("c_ps").value)||0,prixPassage:Number($("c_pp").value)||0,heuresStage:Number($("c_hs").value)||0});toast("Réglages enregistrés")});
render();boot();

return {render};
}
