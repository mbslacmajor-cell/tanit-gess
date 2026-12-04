// TANIT-GESS – serveur (Netlify Functions + Netlify Blobs)
//
// Données stockées (store « tanit-gess ») :
//   etat/instantane          dernier instantané envoyé par le PC (clients, factures, devis, matériaux…)
//   ops/<uid>                une opération saisie sur un téléphone / le web (création, modification, suppression)
//   base/actuelle            copie de la base SQLite du PC (sauvegarde)
//   base/AAAA-MM-JJ          une copie de la base par jour
//   sauvegardes/AAAA-MM-JJ   un instantané par jour
//
// Toutes les requêtes doivent porter l'en-tête  X-Tanit-Cle: <clé>.
// Aucune configuration n'est nécessaire sur Netlify : la PREMIÈRE clé reçue (12 caractères minimum)
// devient la clé du serveur ; seule son empreinte SHA-256 est enregistrée (config/cle).
// (Facultatif : une variable d'environnement TANIT_CLE, si elle existe, est prioritaire.)

import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const empreinte = (t) => createHash("sha256").update("tanit-gess:" + t).digest("hex");

const ENTETES = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-tanit-cle, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Cache-Control": "no-store",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...ENTETES, "Content-Type": "application/json; charset=utf-8" } });

const jour = () => new Date().toISOString().slice(0, 10);
const JOURS_GARDES = 60;

function cleServeur() {
  try { if (typeof Netlify !== "undefined" && Netlify.env) return Netlify.env.get("TANIT_CLE"); } catch (e) {}
  return process.env.TANIT_CLE;
}

async function lireOps(store) {
  const { blobs } = await store.list({ prefix: "ops/" });
  const ops = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return ops.filter(Boolean).sort((a, b) => String(a.recu_le || "").localeCompare(String(b.recu_le || "")));
}

async function nettoyer(store, prefixe) {
  const { blobs } = await store.list({ prefix: prefixe });
  const cles = blobs.map((b) => b.key).filter((k) => /\d{4}-\d{2}-\d{2}/.test(k)).sort();
  const enTrop = cles.slice(0, Math.max(0, cles.length - JOURS_GARDES));
  await Promise.all(enTrop.map((k) => store.delete(k)));
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ENTETES });

  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)\/?/, "").replace(/\/+$/, "");

  const store = getStore({ name: "tanit-gess", consistency: "strong" });
  const cleEnv = cleServeur();
  const cfg = cleEnv ? null : await store.get("config/cle", { type: "json" });

  if (route === "" || route === "ping") {
    return json({ application: "TANIT-GESS", serveur: "ok", cle_configuree: !!(cleEnv || cfg), heure: new Date().toISOString() });
  }

  const recue = req.headers.get("x-tanit-cle") || "";
  if (cleEnv) {
    if (recue !== cleEnv) return json({ erreur: "Clé d'accès incorrecte." }, 401);
  } else if (cfg) {
    if (empreinte(recue) !== cfg.empreinte) return json({ erreur: "Clé d'accès incorrecte." }, 401);
  } else {
    // premier branchement : cette clé devient la clé du serveur
    if (recue.length < 12) return json({ erreur: "Choisissez une clé d'au moins 12 caractères (lettres et chiffres)." }, 400);
    await store.setJSON("config/cle", { empreinte: empreinte(recue), creee_le: new Date().toISOString() });
  }

  try {
    // ---- tout l'état : instantané du PC + opérations pas encore traitées par le PC
    if (route === "etat" && req.method === "GET") {
      const [instantane, ops] = await Promise.all([store.get("etat/instantane", { type: "json" }), lireOps(store)]);
      return json({ instantane, ops, serveur_le: new Date().toISOString() });
    }

    // ---- opérations (téléphone / web -> serveur ; PC <- serveur)
    if (route === "ops" && req.method === "GET") return json({ ops: await lireOps(store) });
    if (route === "ops" && req.method === "POST") {
      const corps = await req.json();
      const liste = Array.isArray(corps) ? corps : corps.ops || [];
      let ajoutees = 0;
      for (const op of liste) {
        if (!op || !op.uid || !/^[\w-]{4,64}$/.test(op.uid)) continue;
        const k = "ops/" + op.uid;
        const existe = await store.getMetadata(k);
        op.recu_le = op.recu_le || new Date().toISOString();
        await store.setJSON(k, op);
        if (!existe) ajoutees++;
      }
      return json({ ok: true, recues: liste.length, nouvelles: ajoutees });
    }

    // ---- instantané envoyé par le PC
    if (route === "instantane" && req.method === "PUT") {
      const inst = await req.json();
      if (!inst || inst.application !== "TANIT-GESS") return json({ erreur: "Instantané invalide" }, 400);
      inst.recu_le = new Date().toISOString();
      await store.setJSON("etat/instantane", inst);
      await store.setJSON("sauvegardes/" + jour(), inst);
      // les opérations déjà appliquées par le PC sont retirées
      const faites = new Set(inst.saisies_traitees || []);
      const { blobs } = await store.list({ prefix: "ops/" });
      await Promise.all(blobs.filter((b) => faites.has(b.key.slice(4))).map((b) => store.delete(b.key)));
      await nettoyer(store, "sauvegardes/");
      return json({ ok: true, clients: (inst.clients || []).length, documents: (inst.documents || []).length });
    }

    // ---- base SQLite du PC (sauvegarde / restauration)
    if (route === "base" && req.method === "PUT") {
      const octets = await req.arrayBuffer();
      if (octets.byteLength < 100) return json({ erreur: "Base vide" }, 400);
      const meta = { taille: octets.byteLength, envoye_le: new Date().toISOString(), poste: req.headers.get("x-tanit-poste") || "" };
      await store.set("base/actuelle", octets, { metadata: meta });
      await store.set("base/" + jour(), octets, { metadata: meta });
      await nettoyer(store, "base/");
      return json({ ok: true, ...meta });
    }
    if (route === "base" && req.method === "GET") {
      const quand = url.searchParams.get("jour");
      const r = await store.getWithMetadata(quand ? "base/" + quand : "base/actuelle", { type: "arrayBuffer" });
      if (!r) return json({ erreur: "Aucune sauvegarde de base sur le serveur." }, 404);
      return new Response(r.data, { headers: { ...ENTETES, "Content-Type": "application/octet-stream",
        "X-Tanit-Envoye-Le": (r.metadata && r.metadata.envoye_le) || "" } });
    }

    // ---- liste des sauvegardes
    if (route === "sauvegardes" && req.method === "GET") {
      const [b, s] = await Promise.all([store.list({ prefix: "base/" }), store.list({ prefix: "sauvegardes/" })]);
      return json({ bases: b.blobs.map((x) => x.key.slice(5)).filter((k) => k !== "actuelle").sort().reverse(),
                    instantanes: s.blobs.map((x) => x.key.slice(12)).sort().reverse() });
    }

    return json({ erreur: "Route inconnue : " + route }, 404);
  } catch (e) {
    return json({ erreur: String((e && e.message) || e) }, 500);
  }
};

export const config = { path: ["/api", "/api/*"] };
