// Envoie tout de suite les notifications des nouveaux messages.
// Appelé par l'appli (POST, sans aucune donnée) juste après l'envoi d'un message.
// Il ne fait confiance à rien venant de l'appel : il relit lui-même la base et ne traite que les messages pas encore notifiés.
// Le dépôt est public : aucun nom, texte ou e-mail n'est écrit dans les journaux.

const FS = (env) => `https://firestore.googleapis.com/v1/projects/${env.PROJET}/databases/(default)/documents`;
let jeton = null, jetonFin = 0;

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlTxt = (s) => b64url(new TextEncoder().encode(s));

async function accessToken(env) {
  if (jeton && Date.now() < jetonFin) return jeton;
  const sa = JSON.parse(env.SA);
  const pem = sa.private_key.replace(/-----[^-]+-----|\s/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlTxt(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64urlTxt(JSON.stringify({
    iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
  }));
  const sig = b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${body}.${sig}`,
  });
  if (!r.ok) throw new Error(`jeton Google ${r.status}`);
  const j = await r.json();
  jeton = j.access_token; jetonFin = Date.now() + (j.expires_in - 120) * 1000;
  return jeton;
}

// Valeurs Firestore (REST) -> JS
const val = (v) => v == null ? undefined
  : "stringValue" in v ? v.stringValue : "booleanValue" in v ? v.booleanValue
  : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "arrayValue" in v ? (v.arrayValue.values || []).map(val)
  : "mapValue" in v ? obj(v.mapValue.fields) : null;
const obj = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

async function g(env, path, opt = {}) {
  const r = await fetch(path.startsWith("http") ? path : `${FS(env)}${path}`, {
    ...opt, headers: { authorization: `Bearer ${await accessToken(env)}`, "content-type": "application/json" },
  });
  return r;
}
async function query(env, sq) {
  const r = await g(env, ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: sq }) });
  if (!r.ok) throw new Error(`requête ${r.status}`);
  return (await r.json()).filter((x) => x.document).map((x) => x.document);
}
const eq = (field, v) => ({ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: v } } });

async function tokensFor(env, where) {
  const docs = await query(env, { from: [{ collectionId: "users" }], where });
  return docs.flatMap((d) => (obj(d.fields).fcmTokens || []).map((t) => ({ t, name: d.name })));
}

async function push(env, list, title, body, url, stats, id = "") {
  for (const { t, name } of list) {
    const r = await g(env, `https://fcm.googleapis.com/v1/projects/${env.PROJET}/messages:send`, {
      method: "POST",
      // Message « data » seulement : l'appli affiche elle-même la notification (logo du club + texte). Urgence haute = réveille le téléphone.
      body: JSON.stringify({ message: { token: t, data: { title, body, url, id, tag: `wt-${Date.now()}` }, webpush: { headers: { Urgency: "high", TTL: "86400" } } } }),
    });
    if (r.ok) { stats.sent++; continue; }
    stats.failed++;
    const err = await r.text();
    // Jeton qui ne marche plus (appli désinstallée, notifications coupées) : on le retire.
    if (r.status === 404 || err.includes("UNREGISTERED") || err.includes("INVALID_ARGUMENT")) {
      await g(env, ":commit", {
        method: "POST",
        body: JSON.stringify({ writes: [{ transform: { document: name, fieldTransforms: [{ fieldPath: "fcmTokens", removeAllFromArray: { values: [{ stringValue: t }] } }] } }] }),
      });
    }
  }
}

const titreEleve = (type, p) => type === "Réponse" ? `Réponse de ${p}` : type === "Coordonnées modifiées" ? `${p} a modifié ses coordonnées` : type === "Commande" ? `Commande de vêtement : ${p}` : type === "Commande annulée" ? `${p} a annulé une commande` : type === "Cours privé" ? `Cours privé : ${p}` : `Demande de ${p}`;

async function traiter(env) {
  const stats = { msg: 0, sent: 0, failed: 0 };
  const depuis = new Date(Date.now() - 24 * 3600e3).toISOString();
  const docs = await query(env, {
    from: [{ collectionId: "messages" }],
    where: { fieldFilter: { field: { fieldPath: "cree" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: depuis } } },
  });
  for (const d of docs) {
    const m = obj(d.fields);
    if (m.notifie) continue;
    // On marque d'abord « notifié », seulement si personne ne l'a fait entre-temps : jamais de double notification.
    const ok = await g(env, ":commit", {
      method: "POST",
      body: JSON.stringify({ writes: [{ update: { name: d.name, fields: { notifie: { booleanValue: true } } }, updateMask: { fieldPaths: ["notifie"] }, currentDocument: { updateTime: d.updateTime } }] }),
    });
    if (!ok.ok) continue;
    stats.msg++;
    const court = (m.texte || "").slice(0, 140);
    if (m.de === "eleve") {
      const r = await g(env, `/eleves/${encodeURIComponent(m.eleveId || "x")}`);
      const e = r.ok ? obj((await r.json()).fields) : {};
      await push(env, await tokensFor(env, eq("role", "prof")), titreEleve(m.type, e.prenom || "Un élève"), court, "/?n=1#accueil", stats);
    } else if (m.eleveId) {
      const titre = m.de === "systeme" ? m.type || "Rappel" : `${m.type || "Message"} de Seb`;
      await push(env, await tokensFor(env, eq("eleveId", m.eleveId)), titre, court, "/?n=1#messages", stats, d.name.split("/").pop());
    }
  }
  console.log(`messages traités : ${stats.msg} · notifications envoyées : ${stats.sent} · échecs : ${stats.failed}`);
  return stats;
}

// Réponse « Je viens / Je ne viens pas » depuis la notification du matin, sans connexion.
// Le jeton (élève.date.signature) est signé par scripts/notify avec la même clé : il permet seulement de répondre pour cet élève et ce cours.
async function presence(env, brut) {
  let q;
  try { q = JSON.parse(brut); } catch { return 400; }
  const p = /^([A-Za-z0-9_-]{1,64})\.(\d{4}-\d{2}-\d{2})\.([A-Za-z0-9_-]{43})$/.exec(q?.jeton || "");
  if (!p || typeof q.vient !== "boolean") return 400;
  const [, id, date, sig] = p, enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(JSON.parse(env.SA).private_key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const octets = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/") + "="), (c) => c.charCodeAt(0));
  if (!await crypto.subtle.verify("HMAC", key, octets, enc.encode(`presence|${id}|${date}`))) return 403;
  if (date < new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date())) return 410;
  const r = await g(env, `/eleves/${id}?updateMask.fieldPaths=reponse&currentDocument.exists=true`, {
    method: "PATCH",
    body: JSON.stringify({ fields: { reponse: { mapValue: { fields: { date: { stringValue: date }, vient: { booleanValue: q.vient }, maj: { stringValue: new Date().toISOString() } } } } } }),
  });
  return r.ok ? 200 : 502;
}

export default {
  async fetch(req, env, ctx) {
    const cors = { "access-control-allow-origin": env.ORIGINE, "access-control-allow-methods": "POST", "access-control-max-age": "86400" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    // GET /etat : vérification après mise en ligne (renvoie seulement des nombres).
    if (req.method === "GET" && new URL(req.url).pathname === "/etat") {
      try { const st = await traiter(env); return Response.json({ ok: true, ...st }); }
      catch (e) { return Response.json({ ok: false, erreur: e.message }, { status: 500 }); }
    }
    if (req.method !== "POST") return new Response("ok", { headers: cors });
    if (new URL(req.url).pathname === "/presence") {
      const s = await presence(env, (await req.text()).slice(0, 500)).catch((e) => { console.error("Erreur :", e.message); return 500; });
      return new Response(null, { status: s, headers: cors });
    }
    // Petit délai : laisse le temps au message d'arriver dans la base.
    ctx.waitUntil(new Promise((r) => setTimeout(r, 1500)).then(() => traiter(env)).catch((e) => console.error("Erreur :", e.message)));
    return new Response(null, { status: 202, headers: cors });
  },
  async scheduled(_ev, env, ctx) {
    ctx.waitUntil(traiter(env).catch((e) => console.error("Erreur :", e.message)));
  },
};
