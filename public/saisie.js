/* TANIT-GESS Mobile – saisie de clients et de devis sur le téléphone (sans PC). */

/* ---------- montant en lettres (règles françaises, dinars / millimes) ---------- */
var U = ["zéro","un","deux","trois","quatre","cinq","six","sept","huit","neuf","dix","onze","douze","treize","quatorze","quinze","seize","dix-sept","dix-huit","dix-neuf"];
var DZ = {2:"vingt",3:"trente",4:"quarante",5:"cinquante",6:"soixante"};
function moins100(n) {
  if (n < 20) return U[n];
  var t = Math.floor(n / 10), u = n % 10, base, r;
  if (t === 7 || t === 9) { base = t === 7 ? "soixante" : "quatre-vingt"; r = 10 + u; }
  else { base = t === 8 ? "quatre-vingt" : DZ[t]; r = u; }
  if (t === 8 && r === 0) return "quatre-vingts";
  if (r === 0) return base;
  if ((r === 1 || r === 11) && t !== 8 && t !== 9) return base + " et " + U[r];
  return base + "-" + U[r];
}
function moins1000(n, avantMille) {
  var c = Math.floor(n / 100), r = n % 100, w;
  if (c === 0) w = moins100(r);
  else {
    var h = c === 1 ? "cent" : U[c] + " cent";
    w = r === 0 ? h + ((c === 1 || avantMille) ? "" : "s") : h + " " + moins100(r);
  }
  if (avantMille && /quatre-vingts$/.test(w)) w = w.slice(0, -1);
  return w;
}
function enLettres(x) {
  x = Math.round((Number(x) || 0) * 1000) / 1000;
  var d = Math.floor(x), m = Math.round((x - d) * 1000), th = Math.floor(d / 1000), r = d % 1000, w = "";
  if (d > 999999) return "montant trop élevé";
  if (th) w = th === 1 ? "mille" : moins1000(th, true) + " mille";
  if (r) w = (w ? w + " " : "") + moins1000(r);
  if (!d) w = "zéro";
  w += d > 1 ? " dinars" : " dinar";
  if (m) w += " et " + moins1000(m) + (m > 1 ? " millimes" : " millime");
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/* ---------- outils ---------- */
function q(id) { return typeof id === "number" ? id : "'" + String(id).replace(/[^\w-]/g, "") + "'"; }
function uid() { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function aujourdhui() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/\s/g, "").replace(",", ".")); return isNaN(n) ? 0 : n; }

/* Synchronisation : SEULES les créations initiales (client, devis, facture) partent vers l'extérieur
   (fichier d'échange Google Drive via l'application Android, serveur Netlify).
   Toutes les autres opérations (changement de statut, modification, suppression…) restent sur l'appareil
   dans « saisies_locales » et ne déclenchent aucun envoi. */
var TYPES_SYNCHRONISES = { client: 1, devis: 1, facture: 1 };

var S = {
  liste: [],
  synchronisable: function (s) { return !!(s && TYPES_SYNCHRONISES[s.type]); },
  lireSync: function () {
    try { return JSON.parse(A ? A.lireSaisies() : (localStorage.getItem("saisies") || "[]")) || []; } catch (e) { return []; }
  },
  lireLocales: function () {
    try { return JSON.parse(localStorage.getItem("saisies_locales") || "[]") || []; } catch (e) { return []; }
  },
  lire: function () {
    var vus = {}, l = [];
    this.lireSync().concat(this.lireLocales()).forEach(function (s) { if (s && !vus[s.uid]) { vus[s.uid] = 1; l.push(s); } });
    this.liste = l;
  },
  /* écrit la liste ; renvoie true seulement si la partie synchronisée a changé (= il y a quelque chose à envoyer) */
  enregistrer: function () {
    var sync = [], locales = [];
    this.liste.forEach(function (s) { (S.synchronisable(s) ? sync : locales).push(s); });
    try { localStorage.setItem("saisies_locales", JSON.stringify(locales)); } catch (e) {}
    var j = JSON.stringify(sync);
    if (j === JSON.stringify(this.lireSync())) return false;      /* rien de nouveau à synchroniser */
    if (A) A.enregistrerSaisies(j); else try { localStorage.setItem("saisies", j); } catch (e) {}
    return true;
  },
  ecrire: function () {
    if (this.enregistrer() && !A) app.envoi(true, "");
  }
};

/* Ajoute aux données du PC les clients / devis saisis sur le téléphone et pas encore enregistrés par le PC. */
app.fusionner = function () {
  if (!D) return;
  S.lire();
  D.clients = D.clients.filter(function (c) { return !c.attente; });
  D.documents = D.documents.filter(function (d) { return !d.attente; });
  var uidsC = {}, uidsD = {};
  D.clients.forEach(function (c) { if (c.uid) uidsC[c.uid] = c; });
  D.documents.forEach(function (d) { if (d.uid) uidsD[d.uid] = 1; });
  S.liste.forEach(function (s) {
    if (s.type === "client" && !uidsC[s.uid])
      D.clients.push({ id: "c" + s.uid, uid: s.uid, numero: "Nouveau", nom: s.nom, adresse: s.adresse, tel: s.tel, mf: s.mf,
        email: s.email, notes: s.notes, ca: 0, impaye: 0, nb_factures: 0, nb_devis: 0, attente: true });
  });
  S.liste.forEach(function (s) {
    if ((s.type !== "devis" && s.type !== "facture") || uidsD[s.uid]) return;
    var cid = s.client_id;
    if (s.client_uid) cid = uidsC[s.client_uid] ? uidsC[s.client_uid].id : "c" + s.client_uid;
    var fac = s.type === "facture";
    D.documents.push({ id: "d" + s.uid, uid: s.uid, type: fac ? "Facture" : "Devis", numero: s.numero, date: s.date, client_id: cid,
      client: s.client_nom, total: s.total, designation: s.designation, statut: s.statut || "En attente", remarque: s.remarque || "",
      validite: s.validite, mode_paiement: s.mode_paiement || "", date_paiement: s.statut === "Payée" ? s.date : "", lignes: s.lignes, fichiers: [], excel: "", attente: true,
      remise: s.remise || 0, sous_total: s.sous_total != null ? s.sous_total : s.total,
      devis_id: s.devis_id != null ? s.devis_id : null, devis_uid: s.devis_uid || "", devis_numero: s.devis_numero || "" });
    var c = client(cid);
    if (c) {
      if (fac) { c.nb_factures++; c.ca += s.total || 0; if ((s.statut || "En attente") === "En attente") c.impaye += s.total || 0; }
      else c.nb_devis++;
    }
  });
};

app.envoi = function (ok, msg) {
  if (ok) { this.toast("Envoyé dans Google Drive ✓ — le PC l'enregistrera à la prochaine synchronisation"); return; }
  if (msg === "config") { this.aller("config_envoi"); return; }
  if (msg === "annule") { this.toast("Saisie gardée sur le téléphone (pas encore envoyée)"); return; }
  this.toast(msg || "Envoi impossible");
};

app.vue_config_envoi = function () {
  return '<div class="carte"><div class="titre" style="white-space:normal">Envoyer vos saisies au PC (une seule fois)</div>' +
    '<p style="line-height:1.55;color:#374151">Votre saisie est enregistrée sur le téléphone. Pour qu\'elle arrive dans TANIT-GESS sur le PC, ' +
    'choisissez où créer le fichier d\'échange :</p><ol><li>Touchez le bouton ci-dessous.</li>' +
    '<li>Ouvrez <b>Google Drive</b> (ou OneDrive) puis le dossier <b>TANIT-GESS</b>.</li>' +
    '<li>Gardez le nom <b>tanit_mobile_saisies.json</b> et touchez <b>Enregistrer</b>.</li></ol></div>' +
    '<button class="bouton" onclick="A && A.creerFichierSaisies()">Choisir le dossier TANIT-GESS</button>' +
    '<button class="bouton sec" onclick="app.aller(\'accueil\')">Plus tard</button>';
};

/* ---------- formulaire client ---------- */
app.vue_form_client = function (retourDevis) {
  this._retourDevis = retourDevis;
  var ch = function (id, lib, type, ph) {
    return '<label class="lib">' + lib + '</label><input id="' + id + '" class="champ" type="' + (type || "text") + '" placeholder="' + (ph || "") + '">';
  };
  return '<button class="retour" onclick="app.retour()">‹ Retour</button><div class="carte">' +
    '<div class="titre">Nouveau client</div>' +
    ch("fc_nom", "Nom / Société *", "text", "ex. Clinique Les Oliviers") + ch("fc_adresse", "Adresse") +
    ch("fc_tel", "Téléphone", "tel") + ch("fc_mf", "Matricule fiscal") + ch("fc_email", "E-mail", "email") +
    '<label class="lib">Notes</label><textarea id="fc_notes" class="champ" rows="2"></textarea></div>' +
    '<button class="bouton" onclick="app.enregistrerClient()">Enregistrer le client</button>';
};
app.enregistrerClient = function () {
  var v = function (id) { return document.getElementById(id).value.trim(); };
  if (!v("fc_nom")) { this.toast("Le nom est obligatoire"); return; }
  var s = { uid: uid(), type: "client", cree_le: new Date().toISOString(), nom: v("fc_nom"), adresse: v("fc_adresse"),
    tel: v("fc_tel"), mf: v("fc_mf"), email: v("fc_email"), notes: v("fc_notes") };
  S.lire(); S.liste.push(s); S.ecrire(); this.fusionner();
  if (this._retourDevis) { pile.pop(); this.aller(this._formRetour || "form_devis", true, "c" + s.uid); }
  else this.aller("client", true, "c" + s.uid);
};

/* ---------- formulaire devis ---------- */
/* numéro suivant = dernier (plus grand) numéro de ce type + 1 */
app.prochain = function (type) {
  var m = 0;
  D.documents.forEach(function (d) { if (d.type === type && /^\d+$/.test(d.numero || "")) m = Math.max(m, parseInt(d.numero, 10)); });
  return String(m + 1);
};
app.prochainDevis = function () { return this.prochain("Devis"); };
app.vue_form_facture = function (clientId) { return this.formDoc("Facture", clientId); };
app.apres_form_facture = function () { this.dessinerLignes(); };
app.vue_form_devis = function (clientId) { return this.formDoc("Devis", clientId); };
app.formDoc = function (type, clientId) {
  var fac = type === "Facture";
  this._type = type;
  this._formRetour = fac ? "form_facture" : "form_devis";
  var cl = D.clients.slice().sort(function (a, b) { return norm(a.nom).localeCompare(norm(b.nom)); });
  this._lignes = this._lignes && this._lignesPour === clientId ? this._lignes : [{ designation: "", qte: 1, pu: "" }];
  this._lignesPour = clientId;
  var opts = '<option value="">— Choisir un client —</option>' + cl.map(function (c) {
    return '<option value="' + esc(String(c.id)) + '"' + (String(c.id) === String(clientId) ? " selected" : "") + ">" +
      esc((c.numero && c.numero !== "Nouveau" ? c.numero + " · " : "") + c.nom) + "</option>";
  }).join("");
  return '<button class="retour" onclick="app.retour()">‹ Retour</button><div class="carte"><div class="titre">' + (fac ? "Nouvelle facture" : "Nouveau devis") + '</div>' +
    '<label class="lib">Client *</label><div style="display:flex;gap:8px"><select id="fd_client" class="champ" style="flex:1">' + opts + '</select>' +
    '<button class="mini" onclick="app.aller(\'form_client\',false,true)">+ Nouveau</button></div>' +
    '<div style="display:flex;gap:8px"><div style="flex:1"><label class="lib">N° ' + (fac ? "facture" : "devis") + '</label><input id="fd_num" class="champ" value="' + this.prochain(type) + '"></div>' +
    '<div style="flex:1.3"><label class="lib">Date</label><input id="fd_date" class="champ" type="date" value="' + aujourdhui() + '"></div>' +
    (fac ? "" : '<div style="flex:.8"><label class="lib">Validité (j)</label><input id="fd_val" class="champ" type="number" value="30"></div>') + "</div>" +
    '<div class="sous" style="margin-top:4px">Numéro proposé : dernier n° + 1</div>' +
    (fac ? '<div style="display:flex;gap:8px"><div style="flex:1"><label class="lib">Paiement</label><select id="fd_mode" class="champ">' +
      ["Virement", "Chèque", "Espèces", "Traite"].map(function (x) { return "<option>" + x + "</option>"; }).join("") + '</select></div>' +
      '<div style="flex:1"><label class="lib">Statut</label><select id="fd_statut" class="champ"><option>En attente</option><option>Payée</option></select></div></div>' : "") +
    '</div><h2>Lignes ' + (fac ? "de la facture" : "du devis") + '</h2><div id="fd_lignes"></div>' +
    '<button class="bouton sec" style="margin-top:6px" onclick="app.ajouterLigne()">+ Ajouter une ligne</button>' +
    '<div class="carte" style="margin-top:12px"><div class="ligne"><span>Sous-total</span><span id="fd_sous">0,000 DT</span></div>' +
    '<div class="ligne" style="align-items:center"><span>Remise (%)</span><span><input id="fd_remise" class="champ" type="number" inputmode="decimal" min="0" max="100" step="0.01" value="0" style="width:90px;margin:0;text-align:right" oninput="app.totaux()"></span></div>' +
    '<div class="ligne"><span>Montant remise</span><span id="fd_mremise">0,000 DT</span></div>' +
    '<div class="ligne"><span>Total TTC</span><span class="mt" id="fd_total">0,000 DT</span></div>' +
    '<div class="sous" id="fd_lettres" style="white-space:normal">Zéro dinar</div>' +
    '<label class="lib">Remarque / notes (imprimée sur le document)</label><input id="fd_rem" class="champ" placeholder="ex. garantie 12 mois"></div>' +
    '<button class="bouton" onclick="app.enregistrerDevis()">Enregistrer ' + (fac ? "la facture" : "le devis") + '</button>';
};
app.dessinerLignes = function () {
  var z = document.getElementById("fd_lignes"); if (!z) return;
  z.innerHTML = this._lignes.map(function (l, i) {
    return '<div class="carte ligne-devis"><div style="display:flex;gap:8px;align-items:center"><b style="color:#6B7280">' + (i + 1) + '</b>' +
      '<input class="champ" style="flex:1;margin:0" placeholder="Désignation (ex. Caméra IP 4MP)" value="' + esc(l.designation) + '" oninput="app._lignes[' + i + '].designation=this.value">' +
      (app._lignes.length > 1 ? '<button class="mini rouge" onclick="app._lignes.splice(' + i + ',1);app.dessinerLignes()">✕</button>' : "") + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:8px"><div style="flex:.7"><label class="lib">Qté</label><input class="champ" type="number" inputmode="decimal" value="' + esc(l.qte) + '" oninput="app._lignes[' + i + '].qte=this.value;app.totaux()"></div>' +
      '<div style="flex:1"><label class="lib">Prix unitaire TTC</label><input class="champ" type="number" inputmode="decimal" step="0.001" value="' + esc(l.pu) + '" oninput="app._lignes[' + i + '].pu=this.value;app.totaux()"></div>' +
      '<div style="flex:1;text-align:right"><label class="lib">Montant</label><div class="mt" id="fd_m' + i + '" style="padding-top:10px"></div></div></div></div>';
  }).join("");
  this.totaux();
};
app.ajouterLigne = function () { this._lignes.push({ designation: "", qte: 1, pu: "" }); this.dessinerLignes(); };
/* sous-total des lignes, remise globale en %, total TTC — recalculés à chaque frappe */
app.calculer = function (lignes, remise) {
  var st = 0;
  (lignes || []).forEach(function (l) { st += Math.round(num(l.qte) * num(l.pu) * 1000) / 1000; });
  st = Math.round(st * 1000) / 1000;
  var r = Math.min(100, Math.max(0, num(remise)));
  var mr = Math.round(st * r / 100 * 1000) / 1000;
  return { sous_total: st, remise: r, montant_remise: mr, total: Math.round((st - mr) * 1000) / 1000 };
};
app.totaux = function () {
  this._lignes.forEach(function (l, i) { var e = document.getElementById("fd_m" + i); if (e) e.textContent = dt(Math.round(num(l.qte) * num(l.pu) * 1000) / 1000); });
  var er = document.getElementById("fd_remise");
  var c = this.calculer(this._lignes, er ? er.value : 0);
  var set = function (id, t) { var e = document.getElementById(id); if (e) e.textContent = t; };
  set("fd_sous", dt(c.sous_total)); set("fd_mremise", c.montant_remise ? "− " + dt(c.montant_remise) : dt(0));
  set("fd_total", dt(c.total)); set("fd_lettres", enLettres(c.total));
  this._calcul = c;
  return c.total;
};
app.enregistrerDevis = function () {
  var cidTxt = document.getElementById("fd_client").value;
  if (!cidTxt) { this.toast("Choisissez le client"); return; }
  var c = null; D.clients.forEach(function (x) { if (String(x.id) === cidTxt) c = x; });
  var lignes = this._lignes.filter(function (l) { return String(l.designation).trim() || num(l.pu); }).map(function (l) {
    return { designation: String(l.designation).trim(), qte: num(l.qte) || 1, pu: num(l.pu), montant: Math.round((num(l.qte) || 1) * num(l.pu) * 1000) / 1000 };
  });
  if (!lignes.length) { this.toast("Ajoutez au moins une ligne"); return; }
  var total = this.totaux(), calc = this._calcul;
  var fac = this._type === "Facture";
  var s = { uid: uid(), type: fac ? "facture" : "devis", cree_le: new Date().toISOString(), numero: document.getElementById("fd_num").value.trim(),
    date: document.getElementById("fd_date").value || aujourdhui(), validite: fac ? null : (parseInt(document.getElementById("fd_val").value, 10) || 30),
    mode_paiement: fac ? document.getElementById("fd_mode").value : "", statut: fac ? document.getElementById("fd_statut").value : "En attente",
    client_id: c && !c.attente ? c.id : null, client_uid: c && c.attente ? c.uid : null, client_nom: c ? c.nom : "",
    lignes: lignes, total: total, sous_total: calc.sous_total, remise: calc.remise, remarque: document.getElementById("fd_rem").value.trim(),
    designation: lignes.map(function (l) { return l.designation; }).filter(Boolean).slice(0, 4).join(" + ").slice(0, 160) };
  S.lire(); S.liste.push(s); S.ecrire(); this.fusionner();
  this._lignes = null;
  pile = []; this.courant = { v: fac ? "factures" : "devis" };
  this.aller("doc", false, "d" + s.uid);
};

/* ---------- impression / PDF (modèle Tanit Security) ---------- */
app.htmlImpression = function (d) {
  var c = client(d.client_id) || {};
  var lignes = (d.lignes && d.lignes.length ? d.lignes : [{ designation: d.designation, qte: 1, pu: d.total, montant: d.total }])
    .filter(function (l) { return l.designation || l.montant; });
  var n = function (v) { return v == null || v === "" ? "" : dt(v).replace(" DT", ""); };
  var estDevis = d.type === "Devis";
  var vide = ""; for (var i = lignes.length; i < 12; i++) vide += "<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>";
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#222;margin:0}' +
    '.h{display:flex;justify-content:space-between;align-items:flex-start}.h h1{color:#1F4E79;font-size:22px;margin:0 0 6px}.h p{margin:2px 0;font-weight:bold;font-size:10.5px}' +
    '.h img{height:78px}.bar{background:#2E75B6;color:#fff;font-weight:bold;padding:4px 8px}' +
    'table{width:100%;border-collapse:collapse}.cases td{padding:4px 8px;vertical-align:top}' +
    '.lig th{background:#2E75B6;color:#fff;padding:5px;text-align:left}.lig td{border:1px solid #444;padding:4px 6px;height:14px}.lig td.n{text-align:right;white-space:nowrap}' +
    '.tot td{padding:4px 8px}.tot .l{background:#BDD7EE}.tot .v{background:#DDEBF7;text-align:right}.tot .g{font-weight:bold;font-size:14px;color:#1F4E79}' +
    '.pied{text-align:center;color:#9DC3E6;font-size:9.5px;margin-top:26px}</style></head><body>' +
    '<div class="h"><div><h1>TANIT SECURITY</h1><p>RNE: A09270742022</p><p>MF : 1400898 N/N/C 000</p><p>TEL : 22954221</p>' +
    '<p>E-mail : tanitsecurity1@gnet.tn</p><p>RIB UBCI : 11060002257500878896</p></div><img src="logo.png"></div>' +
    '<table class="cases" style="margin-top:10px"><tr><td style="width:55%"></td><td class="bar" style="text-align:center">N° ' + (estDevis ? "DEVIS" : "FACTURE") + '</td><td class="bar" style="text-align:center">DATE</td></tr>' +
    '<tr><td></td><td style="text-align:center;font-weight:bold">' + esc(d.numero || "") + '</td><td style="text-align:center;font-weight:bold">' + df(d.date) + "</td></tr></table>" +
    '<table class="cases"><tr><td class="bar" style="width:47%">' + (estDevis ? "DEVIS POUR" : "FACTURER À") + '</td><td style="width:8%"></td><td class="bar" style="text-align:center">RÉF CLIENT</td><td class="bar" style="text-align:center">' + (estDevis ? "VALIDITÉ" : "MODE DE PAIEMENT") + "</td></tr>" +
    "<tr><td>CLIENT : <b>" + esc(d.client || c.nom || "") + "</b><br>ADRESSE : " + esc(c.adresse || "") + "<br>MF : " + esc(c.mf || "") + "<br>TEL : " + esc(c.tel || "") +
    '</td><td></td><td style="text-align:center;font-weight:bold">' + esc(c.numero && c.numero !== "Nouveau" ? c.numero : "***") + '</td><td style="text-align:center;font-weight:bold">' +
    (estDevis ? (d.validite || 30) + " jours" : esc(d.mode_paiement || "Virement / Chèque")) + "</td></tr></table>" +
    '<table class="lig" style="margin-top:14px"><tr><th>DESCRIPTION</th><th style="width:45px">QTÉ</th><th style="width:110px">PRIX UNITAIRE TTC</th><th style="width:100px">MONTANT</th></tr>' +
    lignes.map(function (l) { return "<tr><td>" + esc(l.designation) + '</td><td class="n" style="text-align:center">' + (l.qte == null ? "" : esc(l.qte)) + '</td><td class="n">' + n(l.pu) + '</td><td class="n">' + n(l.montant) + "</td></tr>"; }).join("") + vide + "</table>" +
    '<table class="tot" style="margin-top:2px"><tr><td style="width:58%;color:#2E75B6;font-weight:bold;font-style:italic;text-align:center">Nous vous remercions de votre confiance.</td><td class="l">SOUS-TOTAL</td><td class="v">' + n(d.sous_total != null ? d.sous_total : d.total) + "</td></tr>" +
    (num(d.remise) ? '<tr><td></td><td class="l">REMISE ' + esc(String(d.remise).replace(".", ",")) + ' %</td><td class="v">- ' + n(Math.round(num(d.sous_total) * num(d.remise) / 100 * 1000) / 1000) + "</td></tr>" : "") +
    '<tr><td>*Arrêter le présent ' + (estDevis ? "devis" : "facture") + ' à la somme de :</td><td class="l">TAUX TVA</td><td class="v">0,000%</td></tr>' +
    '<tr><td style="padding-left:20px"><b>' + esc(enLettres(d.total)) + '</b></td><td class="l">TAXE</td><td class="v">-</td></tr>' +
    '<tr><td></td><td class="l g">TOTAL TTC</td><td class="v g">' + n(d.total) + "</td></tr></table>" +
    (d.remarque && (d.attente || d.modifie) ? '<p style="margin-top:10px">' + esc(d.remarque) + "</p>" : "") +
    (estDevis ? '<table style="margin-top:26px"><tr><td style="width:55%;font-weight:bold">Bon pour accord du client (date, signature et cachet) :</td><td style="font-weight:bold">Signature et cachet Tanit Security</td></tr></table>' : "") +
    '<div class="pied">Alarme Sécurité – Télésurveillance - Détection incendie - Anti-vol - Contrôle d’accès - réseau informatique - point d\'accès<br>' +
    "Tél : 22 954 221 &nbsp; E-mail : tanitsecurity1@gnet.tn &nbsp; RNE : A09270742022 &nbsp; MF : 1400898 N/N/C 000</div></body></html>";
};
app.imprimer = function (id) {
  var d = doc(id); if (!d) return;
  var titre = (d.type === "Devis" ? "Devis_" : "Facture_") + (d.numero || "sans-num") + "_" + String(d.client || "").replace(/[^\w]+/g, "_").slice(0, 30);
  if (A) A.imprimer(this.htmlImpression(d), titre);
  else if (window.TanitNatif && window.TanitNatif.imprimer) window.TanitNatif.imprimer(this.htmlImpression(d), titre);   /* APK / logiciel Windows */
  else {
    var w = window.open("");
    if (!w) { this.toast("Autorisez les fenêtres pop-up pour imprimer"); return; }
    w.document.write(this.htmlImpression(d).replace("<head>", '<head><base href="' + location.href.replace(/[^\/]*$/, "") + '"><title>' + esc(titre) + "</title>"));
    w.document.close(); w.focus();
    setTimeout(function () { try { w.print(); } catch (e) {} }, 400);
  }
};

app.apres_form_devis = function () { this.dessinerLignes(); };
/* actualiser : renvoie aussi les saisies pas encore parties */
(function () {
  var act = app.actualiser;
  app.actualiser = function (silencieux) { if (A && A.saisiesConfigurees() && S.liste.length) A.envoyer(); return act.call(app, silencieux); };
})();
