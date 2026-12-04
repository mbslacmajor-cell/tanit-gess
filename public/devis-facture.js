/* TANIT-GESS Mobile – statut des devis (En attente / Accepté / Refusé) et conversion automatique
   d'un devis accepté en facture modifiable.

   Synchronisation :
   - le changement de statut est une opération LOCALE (« statut_doc ») : elle n'est jamais envoyée ;
   - la facture générée est une CRÉATION (« facture ») : elle est envoyée une seule fois, comme toute création ;
   - les modifications ultérieures de la facture (« modif_doc ») restent locales (voir S.enregistrer dans saisie.js). */

var STATUTS_DEVIS = ["En attente", "Accepté", "Refusé"];

/* ---------- registre local devis -> facture (empêche les doublons) ---------- */
app.registreFactures = function (maj) {
  try {
    if (maj) { localStorage.setItem("tg_devis_factures", JSON.stringify(maj)); return maj; }
    return JSON.parse(localStorage.getItem("tg_devis_factures") || "{}") || {};
  } catch (e) { return maj || {}; }
};
app.cleDevis = function (dv) { return dv.uid ? "u:" + dv.uid : "i:" + dv.id; };

/* Facture déjà liée à ce devis ? Renvoie le document facture, { numero } si seul le n° est connu, ou null. */
app.factureDuDevis = function (dv) {
  if (!D || !dv) return null;
  var f = null;
  D.documents.forEach(function (d) {
    if (f || d.type !== "Facture") return;
    if ((dv.uid && d.devis_uid === dv.uid) || (typeof dv.id === "number" && d.devis_id === dv.id)) f = d;
  });
  if (f) return f;
  var r = app.registreFactures()[app.cleDevis(dv)];
  if (r) {
    D.documents.forEach(function (d) { if (!f && d.type === "Facture" && d.uid === r.uid) f = d; });
    if (f) return f;
    S.lire();
    if (S.liste.some(function (s) { return s.uid === r.uid; })) return { numero: r.numero };
  }
  if (dv.facture_liee) {                                   /* lien déjà connu du PC */
    D.documents.forEach(function (d) { if (!f && d.type === "Facture" && String(d.numero) === String(dv.facture_liee)) f = d; });
    return f || { numero: dv.facture_liee };
  }
  return null;
};

/* Ajoute à S.liste l'opération de création de la facture (sans écrire). Renvoie l'opération, ou null si une facture existe déjà. */
app.preparerFacture = function (dv) {
  if (app.factureDuDevis(dv)) return null;
  var c = client(dv.client_id);
  var lignes = (dv.lignes && dv.lignes.length ? dv.lignes : [{ designation: dv.designation, qte: 1, pu: dv.total }])
    .filter(function (l) { return l.designation || l.montant || l.pu; })
    .map(function (l) {
      var qte = l.qte == null || l.qte === "" ? 1 : num(l.qte) || 1;
      var pu = l.pu != null && l.pu !== "" ? num(l.pu) : num(l.montant) / qte;
      pu = Math.round(pu * 1000) / 1000;
      return { designation: String(l.designation || "").trim(), qte: qte, pu: pu, montant: Math.round(qte * pu * 1000) / 1000 };
    });
  var calc = app.calculer(lignes, dv.remise || 0);
  var total = lignes.length ? calc.total : (dv.total || 0);
  var s = {
    uid: uid(), type: "facture", cree_le: new Date().toISOString(),
    numero: app.prochain("Facture"), date: aujourdhui(), validite: null, mode_paiement: "Virement", statut: "En attente",
    client_id: c && !c.attente ? c.id : (typeof dv.client_id === "number" ? dv.client_id : null),
    client_uid: c && c.attente ? c.uid : null, client_nom: dv.client || (c && c.nom) || "",
    lignes: lignes, sous_total: lignes.length ? calc.sous_total : total, remise: calc.remise, total: total,
    remarque: "Facture établie à partir du devis n° " + (dv.numero || "—"),
    designation: dv.designation || lignes.map(function (l) { return l.designation; }).filter(Boolean).slice(0, 4).join(" + ").slice(0, 160),
    devis_id: typeof dv.id === "number" ? dv.id : null, devis_uid: dv.uid || "", devis_numero: dv.numero || ""
  };
  S.liste.push(s);
  var reg = app.registreFactures();
  reg[app.cleDevis(dv)] = { uid: s.uid, numero: s.numero, le: s.cree_le };
  app.registreFactures(reg);
  return s;
};

/* ---------- changement de statut ---------- */
app.changerStatutDevis = function (id, statut) {
  var dv = doc(id);
  if (!dv || dv.type !== "Devis" || STATUTS_DEVIS.indexOf(statut) < 0) return;
  var fac = null;
  S.lire();
  if (dv.statut !== statut) {
    /* une seule opération de statut par devis : la dernière remplace les précédentes */
    S.liste = S.liste.filter(function (s) {
      return !(s.type === "statut_doc" && ((s.cible_uid && s.cible_uid === dv.uid) || (s.cible_id != null && s.cible_id === dv.id)));
    });
    S.liste.push({ uid: uid(), type: "statut_doc", doc_type: "Devis", cree_le: new Date().toISOString(), statut: statut,
      cible_id: typeof dv.id === "number" ? dv.id : null, cible_uid: dv.uid || "" });
  }
  if (statut === "Accepté") fac = app.preparerFacture(dv);
  S.ecrire();              /* n'envoie que la facture créée, jamais le changement de statut */
  app.fusionner();
  app.rafraichir();
  if (fac) app.toast("Devis accepté — facture n° " + fac.numero + " créée");
  else if (statut === "Accepté") {
    var f = app.factureDuDevis(doc(id));
    app.toast("Devis accepté" + (f ? " — facture n° " + (f.numero || "—") + " déjà existante" : ""));
  } else app.toast("Statut du devis : " + statut);
};

app.boutonsStatutDevis = function (d, dansModal) {
  var couleurs = { "En attente": ["#FDECEA", "#D32F2F"], "Accepté": ["#E8F5E9", "#2E7D32"], "Refusé": ["#EEEEEE", "#555555"] };
  return '<div class="lib" style="margin-top:12px">Statut du devis</div><div style="display:flex;gap:6px">' +
    STATUTS_DEVIS.map(function (st) {
      var actif = d.statut === st, c = couleurs[st];
      return '<button class="mini" style="flex:1;padding:10px 4px;' + (actif ? "background:" + c[0] + ";color:" + c[1] + ";border:2px solid " + c[1] + ";font-weight:700" : "") + '" ' +
        "onclick=\"" + (dansModal ? "app.fermerModal();" : "") + "app.changerStatutDevis(" + q(d.id) + ",'" + st + "')\">" +
        (actif ? "✓ " : "") + st + "</button>";
    }).join("") + "</div>";
};

app.ouvrirEdition = function (id) {
  var d = doc(id); if (!d) return;
  app._cibleAction = { genre: "doc", id: d.id };
  app.modifier();
};

/* ---------- fiche document : statut, facture liée, bouton Modifier ---------- */
(function () {
  var vd = app.vue_doc;
  app.vue_doc = function (id) {
    var html = vd.call(app, id), d = doc(id);
    if (!d) return html;
    var bloc = "";
    if (d.type === "Devis") {
      var f = app.factureDuDevis(d);
      var lien = f ? (f.id != null ? '<a onclick="app.aller(\'doc\',false,' + q(f.id) + ')">Facture n° ' + esc(f.numero || "—") + " ›</a>" : "Facture n° " + esc(f.numero || "—")) : "—";
      html = html.replace(/(<span>Facture liée<\/span><span>)[^<]*(<\/span>)/, "$1" + lien + "$2");
      bloc += '<div class="carte" style="border-left-color:var(--cyan)">' + app.boutonsStatutDevis(d, false) +
        (d.statut === "Accepté" && !f ? '<button class="bouton sec" onclick="app.changerStatutDevis(' + q(d.id) + ',\'Accepté\')">🧾 Générer la facture</button>' : "") +
        '<div class="sous" style="white-space:normal;margin-top:8px">Passer le devis en « Accepté » crée automatiquement la facture (une seule fois).</div></div>';
    } else if (d.devis_numero || d.devis_uid || d.devis_id != null) {
      var dv = null;
      D.documents.forEach(function (x) { if (!dv && x.type === "Devis" && ((d.devis_uid && x.uid === d.devis_uid) || (d.devis_id != null && x.id === d.devis_id))) dv = x; });
      var txt = "Devis n° " + esc(d.devis_numero || (dv && dv.numero) || "—");
      html = html.replace('<div class="ligne"><span>Date</span>',
        '<div class="ligne"><span>Devis d\'origine</span><span>' + (dv ? '<a onclick="app.aller(\'doc\',false,' + q(dv.id) + ')">' + txt + " ›</a>" : txt) + "</span></div>" +
        '<div class="ligne"><span>Date</span>');
    }
    if (num(d.remise)) html = html.replace('<div class="ligne"><span>Total TTC</span>',
      '<div class="ligne"><span>Remise</span><span>' + esc(String(d.remise).replace(".", ",")) + " %</span></div>" + '<div class="ligne"><span>Total TTC</span>');
    bloc += '<button class="bouton sec" style="margin-top:8px" onclick="app.ouvrirEdition(' + q(d.id) + ')">✏️ Modifier ' +
      (d.type === "Facture" ? "la facture (lignes, quantités, prix, remise, notes)" : "le devis") + "</button>";
    return html.replace('<button class="bouton" style="margin-top:4px" onclick="app.imprimer(', bloc + '<button class="bouton" style="margin-top:12px" onclick="app.imprimer(');
  };
})();
