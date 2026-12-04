/* TANIT-GESS Mobile – appui long : modifier / supprimer un devis, une facture ou un client. */

/* ---------- détection de l'appui long (doigt ou souris) ---------- */
(function () {
  var minuteur = null, cible = null, x0 = 0, y0 = 0;
  app._appuiLong = false;
  function trouver(el) {
    while (el && el !== document.body) { if (el.getAttribute && el.getAttribute("data-lp")) return el; el = el.parentNode; }
    return null;
  }
  function debut(e, x, y) {
    cible = trouver(e.target);
    if (!cible || (e.target.closest && e.target.closest(".xl"))) return;
    x0 = x; y0 = y; app._appuiLong = false;
    cible.classList.add("appui");
    minuteur = setTimeout(function () {
      app._appuiLong = true;
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (err) {}
      cible.classList.remove("appui");
      app.menuAction(cible.getAttribute("data-lp"));
    }, 550);
  }
  function annuler() { clearTimeout(minuteur); minuteur = null; if (cible) cible.classList.remove("appui"); }
  document.addEventListener("touchstart", function (e) { var t = e.touches[0]; debut(e, t.clientX, t.clientY); }, { passive: true });
  document.addEventListener("touchmove", function (e) { var t = e.touches[0]; if (Math.abs(t.clientX - x0) > 10 || Math.abs(t.clientY - y0) > 10) annuler(); }, { passive: true });
  document.addEventListener("touchend", annuler);
  document.addEventListener("touchcancel", annuler);
  document.addEventListener("mousedown", function (e) { if (e.button === 0) debut(e, e.clientX, e.clientY); });
  document.addEventListener("mouseup", annuler);
  document.addEventListener("contextmenu", function (e) { if (trouver(e.target)) e.preventDefault(); });
  /* après un appui long, le « clic » qui suit ne doit pas ouvrir la fiche */
  document.addEventListener("click", function (e) {
    if (app._appuiLong) { e.stopPropagation(); e.preventDefault(); app._appuiLong = false; }
  }, true);
})();

/* ---------- menu Modifier / Supprimer ---------- */
app.menuAction = function (ref) {
  var p = ref.split(":"), genre = p[0], id = p.slice(1).join(":");
  id = /^\d+$/.test(id) ? parseInt(id, 10) : id;
  var o = genre === "client" ? client(id) : doc(id);
  if (!o) return;
  app._cibleAction = { genre: genre, id: id };
  var titre = genre === "client" ? (o.numero && o.numero !== "Nouveau" ? o.numero + " · " : "") + o.nom
    : o.type + " n° " + (o.numero || "—") + " · " + (o.client || "");
  app.ouvrirModal('<div class="titre" style="font-size:16px;white-space:normal;margin-bottom:4px">' + esc(titre) + "</div>" +
    (genre !== "client" ? '<div class="sous">' + df(o.date) + " · " + dt(o.total) + "</div>" : '<div class="sous">' + esc(o.adresse || o.tel || "") + "</div>") +
    (o.attente ? '<div class="sous" style="color:#1565C0;margin-top:4px">⏳ Créé sur le téléphone, pas encore reçu par le PC</div>' : "") +
    (genre !== "client" && o.type === "Devis" && app.boutonsStatutDevis ? app.boutonsStatutDevis(o, true) : "") +
    '<button class="bouton" onclick="app.fermerModal();app.modifier()">✏️ Modifier</button>' +
    '<button class="bouton" style="background:linear-gradient(90deg,#B71C1C,#D32F2F)" onclick="app.confirmerSuppression()">🗑 Supprimer</button>' +
    '<button class="bouton sec" onclick="app.fermerModal()">Annuler</button>');
};

app.confirmerSuppression = function () {
  var c = app._cibleAction, o = c.genre === "client" ? client(c.id) : doc(c.id);
  var txt = c.genre === "client"
    ? "Supprimer le client « " + esc(o.nom) + " » ? Ses factures et devis sont conservés (sans client)."
    : "Supprimer " + (o.type === "Facture" ? "la facture" : "le devis") + " n° " + esc(o.numero || "—") + " (" + dt(o.total) + ") ?";
  app.ouvrirModal('<div class="titre" style="white-space:normal;color:#B71C1C">🗑 Confirmer la suppression</div>' +
    '<p style="line-height:1.5">' + txt + (o.attente ? "" : "<br><br>La suppression sera aussi faite sur le PC à la prochaine synchronisation.") + "</p>" +
    '<button class="bouton" style="background:linear-gradient(90deg,#B71C1C,#D32F2F)" onclick="app.fermerModal();app.supprimer()">Oui, supprimer</button>' +
    '<button class="bouton sec" onclick="app.fermerModal()">Annuler</button>');
};

/* ---------- suppression ---------- */
app.supprimer = function () {
  var c = app._cibleAction, o = c.genre === "client" ? client(c.id) : doc(c.id);
  if (!o) return;
  S.lire();
  if (o.attente) {
    /* créé sur le téléphone et pas encore reçu par le PC : on retire simplement la saisie */
    S.liste = S.liste.filter(function (s) { return s.uid !== o.uid; });
  } else {
    S.liste.push({ uid: uid(), type: c.genre === "client" ? "suppr_client" : "suppr_doc", cree_le: new Date().toISOString(),
      cible_id: typeof o.id === "number" ? o.id : null, cible_uid: o.uid || "", libelle: c.genre === "client" ? o.nom : o.type + " " + (o.numero || "") });
  }
  S.ecrire(); app.fusionner();
  app.toast(c.genre === "client" ? "Client supprimé" : "Document supprimé");
  pile = [];
  app.aller(c.genre === "client" ? "clients" : (o.type === "Facture" ? "factures" : "devis"), true);
};

/* ---------- modification ---------- */
app.modifier = function () {
  var c = app._cibleAction;
  if (c.genre === "client") { app._editionClient = client(c.id); app.aller("form_client"); return; }
  var d = doc(c.id); if (!d) return;
  app._edition = d;
  var ls = (d.lignes && d.lignes.length ? d.lignes : [{ designation: d.designation, qte: 1, pu: d.total }])
    .filter(function (l) { return l.designation || l.montant || l.pu; })
    .map(function (l) { return { designation: l.designation || "", qte: l.qte == null ? 1 : l.qte, pu: l.pu != null ? l.pu : (l.montant != null ? l.montant / (l.qte || 1) : "") }; });
  app._lignes = ls.length ? ls : [{ designation: "", qte: 1, pu: "" }];
  app._lignesPour = d.client_id;
  app.aller(d.type === "Facture" ? "form_facture" : "form_devis", false, d.client_id);
};

/* préremplir les formulaires en mode modification */
(function () {
  var fd = app.formDoc;
  app.formDoc = function (type, clientId) {
    var html = fd.call(app, type, clientId), e = app._edition;
    if (e && e.type === type) {
      html = html.replace(type === "Facture" ? "Nouvelle facture</div>" : "Nouveau devis</div>",
        "Modifier " + (type === "Facture" ? "la facture" : "le devis") + " n° " + esc(e.numero || "—") + "</div>")
        .replace(/Enregistrer (la facture|le devis)<\/button>/, "Enregistrer les modifications</button>")
        .replace("Numéro proposé : dernier n° + 1", "Modification d'un document existant");
    }
    return html;
  };
  var pf = function () {
    var e = app._edition; if (!e) return;
    var set = function (id, v) { var el = document.getElementById(id); if (el && v != null && v !== "") el.value = v; };
    set("fd_num", e.numero); set("fd_date", String(e.date || "").slice(0, 10)); set("fd_val", e.validite);
    set("fd_mode", e.mode_paiement); set("fd_statut", e.statut === "Payée" ? "Payée" : "En attente"); set("fd_rem", e.remarque);
    set("fd_remise", e.remise ? e.remise : null);
    if (app.totaux && document.getElementById("fd_lignes")) app.totaux();
    var sel = document.getElementById("fd_client"); if (sel && e.client_id != null) sel.value = String(e.client_id);
  };
  var a1 = app.apres_form_devis, a2 = app.apres_form_facture;
  app.apres_form_devis = function (x) { a1.call(app, x); pf(); };
  app.apres_form_facture = function (x) { a2.call(app, x); pf(); };
  var fc = app.vue_form_client;
  app.vue_form_client = function (r) {
    var html = fc.call(app, r);
    if (app._editionClient) html = html.replace("Nouveau client</div>", "Modifier le client</div>").replace("Enregistrer le client</button>", "Enregistrer les modifications</button>");
    return html;
  };
  app.apres_form_client = function () {
    var c = app._editionClient; if (!c) return;
    [["fc_nom", "nom"], ["fc_adresse", "adresse"], ["fc_tel", "tel"], ["fc_mf", "mf"], ["fc_email", "email"], ["fc_notes", "notes"]]
      .forEach(function (p) { var el = document.getElementById(p[0]); if (el) el.value = c[p[1]] || ""; });
  };
  /* quitter un formulaire sans enregistrer annule le mode modification */
  var al = app.aller;
  app.aller = function (v, r, a) {
    if (["form_devis", "form_facture"].indexOf(v) < 0) app._edition = null;
    if (v !== "form_client") app._editionClient = null;
    return al.call(app, v, r, a);
  };
})();

/* enregistrement en mode modification (client) */
(function () {
  var ec = app.enregistrerClient;
  app.enregistrerClient = function () {
    var c = app._editionClient;
    if (!c) return ec.call(app);
    var v = function (id) { return document.getElementById(id).value.trim(); };
    if (!v("fc_nom")) { app.toast("Le nom est obligatoire"); return; }
    var champs = { nom: v("fc_nom"), adresse: v("fc_adresse"), tel: v("fc_tel"), mf: v("fc_mf"), email: v("fc_email"), notes: v("fc_notes") };
    S.lire();
    /* modification = opération locale, jamais synchronisée (l'opération de création n'est pas réécrite) */
    var s = { uid: uid(), type: "modif_client", cree_le: new Date().toISOString(), cible_id: typeof c.id === "number" ? c.id : null, cible_uid: c.uid || "" };
    for (var k in champs) s[k] = champs[k];
    S.liste.push(s);
    S.ecrire(); app.fusionner();
    var id = c.id;
    app._editionClient = null;
    app.toast("Client modifié");
    pile = []; app.courant = { v: "clients" };
    app.aller("client", false, id);
  };
})();

/* enregistrement en mode modification (devis / facture) */
(function () {
  var ed = app.enregistrerDevis;
  app.enregistrerDevis = function () {
    var e = app._edition;
    if (!e) return ed.call(app);
    var avant = S.liste ? S.liste.length : 0;
    /* on laisse le formulaire construire la saisie, puis on la transforme en modification */
    S.lire();
    var n0 = S.liste.length;
    var ecrire = S.ecrire;
    var capture = null;
    S.ecrire = function () { capture = S.liste[S.liste.length - 1]; };
    var fus = app.fusionner, alr = app.aller;
    app.fusionner = function () {}; app.aller = function () {};
    try { ed.call(app); } finally { S.ecrire = ecrire; app.fusionner = fus; app.aller = alr; }
    if (!capture || S.liste.length === n0) return;          /* formulaire incomplet : message déjà affiché */
    S.liste.pop();
    /* modification = opération locale « modif_doc », jamais synchronisée.
       L'opération de création (déjà envoyée ou non) n'est pas réécrite. */
    capture.type = "modif_doc";
    capture.doc_type = e.type;
    capture.cible_id = typeof e.id === "number" ? e.id : null;
    capture.cible_uid = e.uid || "";
    if (e.type === "Devis") capture.statut = e.statut || "En attente";   /* le formulaire devis n'a pas de statut : on garde l'actuel */
    S.liste.push(capture);
    S.ecrire(); app.fusionner();
    var id = e.id;
    app._edition = null; app._lignes = null;
    app.toast("Modifications enregistrées");
    pile = []; app.courant = { v: e.type === "Facture" ? "factures" : "devis" };
    app.aller("doc", false, id);
  };
})();

/* ---------- appliquer sur le téléphone les modifications / suppressions pas encore traitées par le PC ---------- */
(function () {
  var fus = app.fusionner;
  app.fusionner = function () {
    fus.call(app);
    if (!D) return;
    var faits = {};
    (D.saisies_traitees || []).forEach(function (u) { faits[u] = 1; });
    var trouverDoc = function (s) { for (var i = 0; i < D.documents.length; i++) { var d = D.documents[i]; if ((s.cible_id != null && d.id === s.cible_id) || (s.cible_uid && d.uid === s.cible_uid)) return i; } return -1; };
    var trouverCli = function (s) { for (var i = 0; i < D.clients.length; i++) { var c = D.clients[i]; if ((s.cible_id != null && c.id === s.cible_id) || (s.cible_uid && c.uid === s.cible_uid)) return i; } return -1; };
    (S.liste || []).forEach(function (s) {
      if (faits[s.uid]) return;
      var i;
      if (s.type === "suppr_doc" && (i = trouverDoc(s)) >= 0) D.documents.splice(i, 1);
      else if (s.type === "suppr_client" && (i = trouverCli(s)) >= 0) {
        var cid = D.clients[i].id;
        D.clients.splice(i, 1);
        D.documents.forEach(function (d) { if (d.client_id === cid) d.client_id = null; });
      } else if (s.type === "modif_client" && (i = trouverCli(s)) >= 0) {
        ["nom", "adresse", "tel", "mf", "email", "notes"].forEach(function (k) { if (s[k] != null) D.clients[i][k] = s[k]; });
        D.clients[i].modifie = true;
      } else if (s.type === "modif_doc" && (i = trouverDoc(s)) >= 0) {
        var d = D.documents[i];
        ["numero", "date", "statut", "mode_paiement", "validite", "total", "sous_total", "remise", "remarque", "designation", "lignes"].forEach(function (k) { if (s[k] != null) d[k] = s[k]; });
        if (d.type === "Facture") d.date_paiement = d.statut === "Payée" ? (d.date_paiement || s.date) : "";
        if (s.client_id != null) d.client_id = s.client_id;
        else if (s.client_uid) { var cp = null; D.clients.forEach(function (c) { if (c.uid === s.client_uid) cp = c; }); d.client_id = cp ? cp.id : "c" + s.client_uid; }
        if (s.client_nom) d.client = s.client_nom;
        d.modifie = true;
      } else if (s.type === "statut_doc" && (i = trouverDoc(s)) >= 0) {
        D.documents[i].statut = s.statut;
        D.documents[i].statut_local = true;
      }
    });
  };
})();
