/* TANIT-GESS Mobile – catalogue des matériaux, bannière des nouveaux matériaux, informations Tanit Security. */

var CATS = ["Caméra", "NVR", "DVR", "Disque dur", "Câble", "Connectique", "Réseau / Wi-Fi", "Moulure / Goulotte",
  "Transfo / Alimentation", "Onduleur", "Centrale d'alarme", "Détecteur / Accessoire alarme", "Centrale incendie",
  "Détection incendie", "Informatique", "Bureautique", "Électricité", "Main-d'œuvre", "Autre"];
var REGLES = [
  ["Main-d'œuvre", ["INSTALLATION", "MISE EN SERVICE", "INTERVENTION", "MAINTENANCE", "MAIN-D", "MAIN D", "FRAIS DE", "DEPLACEMENT", "LIVRAISON", "VISITE TECHNIQUE", "CONFIGURATION"]],
  ["Transfo / Alimentation", ["TRANSFORMATEUR", "TRANSFO", "ALIMENTATION", "ADAPTATEUR", "BATTERIE"]],
  ["Onduleur", ["ONDULEUR", "UPS"]],
  ["Centrale incendie", ["CENTRAL INCENDIE", "CENTRALE INCENDIE", "MAG 8P", "MAG 4P"]],
  ["Détection incendie", ["FUMEE", "DETECTEUR DE GAZ", "GAZ NATUREL", "BRISE DE GLACE", "SIRENE INCENDIE", "SENSOMAG"]],
  ["Centrale d'alarme", ["CENTRAL", "ECLIPSE", "HA-VGW", "CLAVIER", "TRANSMETTEUR"]],
  ["Détecteur / Accessoire alarme", ["DETECTEUR", "PIR", "TITAN", "CONTACT", "TELECOMMANDE", "SIRENE", "BADGE"]],
  ["Électricité", ["MULTIPRISE", "DISJONCTEUR", "RALLONGE", "CABLE ELECTRIQUE"]],
  ["Moulure / Goulotte", ["MOULURE", "GOULOTTE", "TUBE", "GAINE", "BOITE POUR", "SUPPORT MURAL", "QUINCAILLERIE"]],
  ["NVR", ["NVR"]], ["DVR", ["DVR", "XVR"]],
  ["Caméra", ["CAMERA", "CAM ", "DOME IP", "BULLET", "IPC-", "PTZ"]],
  ["Disque dur", ["DISQUE DUR", "HDD", "SKYHAWK", "SEAGATE"]],
  ["Réseau / Wi-Fi", ["POINT D'ACCES", "SWITCH", "ROUTEUR", "ARMOIRE", "COFFRET", "WIFI"]],
  ["Connectique", ["RJ45", "CORDON", "PRISE", "BALLUN", "FICHE", "EXTENDEUR", "HDMI", "BNC"]],
  ["Câble", ["CABLE"]], ["Moulure / Goulotte", ["BOITE", "SUPPORT"]],
  ["Informatique", ["PC ", "MINI PC", "PORTABLE", "SOURIS", "ENCRE", "RUBAN", "IMPRIMANTE", "ECRAN"]],
  ["Bureautique", ["FELLOWES", "DESTRUCTEUR", "RELIEUSE", "RELIEURE", "PLASTIFIEUSE"]]
];
function N(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim(); }
function categorieMat(d) {
  var t = " " + N(d) + " ";
  if (/CABLE/.test(t) && /HDMI/.test(t)) return "Connectique";
  if (/^ CABLE/.test(t) && !/ELECTRIQUE/.test(t)) return "Câble";
  for (var i = 0; i < REGLES.length; i++)
    for (var j = 0; j < REGLES[i][1].length; j++)
      if (new RegExp("(^|[^A-Z])" + REGLES[i][1][j].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(t)) return REGLES[i][0];
  return "Autre";
}

/* matériaux tapés sur le téléphone et absents du catalogue du PC */
app.materiauxLocaux = function () {
  if (!D) return [];
  var connus = {};
  (D.materiaux || []).forEach(function (m) { connus[N(m.designation)] = 1; });
  var res = [], vus = {};
  try { S.lire(); } catch (e) {}
  (S.liste || []).forEach(function (s) {
    (s.lignes || []).forEach(function (l) {
      var k = N(l.designation);
      if (!k || k.length < 3 || connus[k] || vus[k]) return;
      vus[k] = 1;
      res.push({ id: "L" + res.length, designation: l.designation, reference: "", categorie: categorieMat(l.designation),
        pu: l.pu, nb: 1, derniere: s.date, nouveau: 1, local: true });
    });
  });
  return res;
};
app.tousMateriaux = function () { return (D && D.materiaux ? D.materiaux.slice() : []).concat(app.materiauxLocaux()); };

/* ---------- onglet Matériaux ---------- */
etat.filtreM = "Toutes";
app.vue_materiaux = function () {
  var tous = this.tousMateriaux(), f = etat.filtreM;
  if (!tous.length) return '<div class="carte vide">Le catalogue arrivera avec la prochaine synchronisation du PC (TANIT-GESS 1.7 ou plus).</div>';
  var cats = CATS.filter(function (c) { return tous.some(function (m) { return m.categorie === c; }); });
  var nb = tous.filter(function (m) { return m.nouveau; }).length;
  var l = tous.filter(function (m) { return f === "Toutes" || (f === "🆕 Nouveaux" ? m.nouveau : m.categorie === f); });
  l.sort(function (a, b) { return (CATS.indexOf(a.categorie) - CATS.indexOf(b.categorie)) || N(a.designation).localeCompare(N(b.designation)); });
  app._listeMat = l;
  var h = '<input id="rech" class="rech" placeholder="Rechercher un matériau, une référence…">' +
    '<div class="puces">' + ["Toutes"].concat(nb ? ["🆕 Nouveaux"] : []).concat(cats).map(function (c) {
      return '<button class="' + (c === f ? "actif" : "") + '" onclick="etat.filtreM=\'' + c.replace(/'/g, "\\'") + '\';app.rafraichir()">' + esc(c) + "</button>";
    }).join("") + "</div>" +
    '<div class="sous" style="margin:0 4px 6px;color:#64748B">' + l.length + " matériau(x) — touchez pour le détail ou pour l'utiliser dans un devis</div>";
  var cat = null;
  h += '<div class="liste">' + l.map(function (m, i) {
    var t = "";
    if (m.categorie !== cat) { cat = m.categorie; t = '<div class="cat-titre" data-q="' + esc(cat) + '">' + esc(cat) + "</div>"; }
    return t + '<div class="carte" data-q="' + esc(m.designation + " " + (m.reference || "") + " " + m.categorie) + '" onclick="app.detailMateriau(' + i + ')">' +
      '<div class="g"><div class="titre" style="white-space:normal">' + esc(m.designation) + "</div>" +
      '<div class="sous">' + (m.reference ? "Réf. " + esc(m.reference) + " · " : "") + "utilisé " + (m.nb || 0) + " fois" + "</div></div>" +
      '<div class="d"><div class="mt">' + (m.pu != null ? dt(m.pu) : "—") + "</div>" +
      (m.nouveau ? '<span class="badge b-new">🆕 ' + (m.local ? "Nouveau (téléphone)" : "Nouveau") + "</span>" : "") + "</div></div>";
  }).join("") + '</div><div id="vide" class="vide" style="display:none">Aucun matériau</div>';
  return h;
};
app.detailMateriau = function (i) {
  var m = app._listeMat[i]; if (!m) return;
  app._matChoisi = m;
  var h = '<div class="titre" style="font-size:16px;white-space:normal">' + esc(m.designation) + "</div>" +
    (m.nouveau ? '<span class="badge b-new">🆕 Nouveau matériau</span>' : "") +
    '<div class="carte" style="margin-top:10px">' +
    '<div class="ligne"><span>Catégorie</span><span>' + esc(m.categorie) + "</span></div>" +
    '<div class="ligne"><span>Référence</span><span>' + esc(m.reference || "—") + "</span></div>" +
    '<div class="ligne"><span>Dernier prix TTC</span><span class="mt">' + (m.pu != null ? dt(m.pu) : "—") + "</span></div>" +
    (m.pu_min != null && m.pu_min !== m.pu_max ? '<div class="ligne"><span>Prix min / max</span><span>' + dt(m.pu_min) + " / " + dt(m.pu_max) + "</span></div>" : "") +
    '<div class="ligne"><span>Utilisé</span><span>' + (m.nb || 0) + " fois</span></div>" +
    '<div class="ligne"><span>Dernière fois</span><span>' + df(m.derniere) + "</span></div></div>" +
    '<button class="bouton" onclick="app.fermerModal();app.utiliserMateriau(\'devis\')">📝 Utiliser dans un nouveau devis</button>' +
    '<button class="bouton sec" onclick="app.fermerModal();app.utiliserMateriau(\'facture\')">🧾 Utiliser dans une nouvelle facture</button>' +
    '<button class="bouton sec" style="border:0;box-shadow:none;background:transparent" onclick="app.fermerModal()">Fermer</button>';
  app.ouvrirModal(h);
};
app.utiliserMateriau = function (type) {
  var m = app._matChoisi; if (!m) return;
  app._lignes = [{ designation: m.designation + (m.reference && N(m.designation).replace(/ /g, "").indexOf(N(m.reference).replace(/ /g, "")) < 0 ? " (" + m.reference + ")" : ""), qte: 1, pu: m.pu != null ? m.pu : "" }];
  app._lignesPour = undefined;
  app.aller(type === "facture" ? "form_facture" : "form_devis");
};

/* ---------- fenêtre modale ---------- */
app.ouvrirModal = function (html) {
  app.fermerModal();
  var m = document.createElement("div");
  m.className = "modal"; m.id = "modal";
  m.innerHTML = '<div class="feuille">' + html + "</div>";
  m.onclick = function (e) { if (e.target === m) app.fermerModal(); };
  document.body.appendChild(m);
};
app.fermerModal = function () { var m = document.getElementById("modal"); if (m) m.remove(); };

/* ---------- bannière + catalogue dans les formulaires devis / facture ---------- */
(function () {
  var orig = app.formDoc;
  app.formDoc = function (type, clientId) {
    var html = orig.call(app, type, clientId);
    var nv = app.tousMateriaux().filter(function (m) { return m.nouveau; });
    app._banniere = nv;
    var b = '<div class="carte" style="border-left:3px solid var(--cyan)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
      '<b style="color:var(--bleu)">📦 Catalogue matériaux</b><button class="mini" onclick="app.ouvrirCatalogue()">Parcourir</button></div>' +
      (nv.length ? '<div class="sous" style="margin-top:6px;color:#006C85;white-space:normal">🆕 Nouveaux matériaux à réutiliser :</div>' +
        nv.slice(0, 8).map(function (m, i) { return '<span class="puce-mat" onclick="app.ajouterDepuisBanniere(' + i + ')">＋ ' + esc(m.designation.slice(0, 34)) + (m.pu != null ? " · " + dt(m.pu).replace(" DT", "") : "") + "</span>"; }).join("")
        : '<div class="sous" style="margin-top:6px;white-space:normal">Touchez « Parcourir » pour ajouter un matériau avec son dernier prix.</div>') + "</div>";
    return html.replace("<h2>Lignes", b + "<h2>Lignes");
  };
})();
app.ajouterLigneMateriau = function (m) {
  if (!app._lignes) app._lignes = [];
  var des = m.designation + (m.reference && N(m.designation).replace(/ /g, "").indexOf(N(m.reference).replace(/ /g, "")) < 0 ? " (" + m.reference + ")" : "");
  var vide = null;
  app._lignes.forEach(function (l) { if (!vide && !String(l.designation).trim() && !String(l.pu).trim()) vide = l; });
  if (vide) { vide.designation = des; vide.qte = 1; vide.pu = m.pu != null ? m.pu : ""; }
  else app._lignes.push({ designation: des, qte: 1, pu: m.pu != null ? m.pu : "" });
  app.dessinerLignes();
  app.toast("Ajouté : " + m.designation.slice(0, 40));
};
app.ajouterDepuisBanniere = function (i) { var m = app._banniere[i]; if (m) app.ajouterLigneMateriau(m); };
app.ouvrirCatalogue = function () {
  var tous = app.tousMateriaux();
  tous.sort(function (a, b) { return (b.nouveau || 0) - (a.nouveau || 0) || (CATS.indexOf(a.categorie) - CATS.indexOf(b.categorie)) || N(a.designation).localeCompare(N(b.designation)); });
  app._picker = tous;
  var h = '<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--bleu);font-size:16px">📦 Ajouter un matériau</b>' +
    '<button class="mini" onclick="app.fermerModal()">Fermer</button></div>' +
    '<input id="rechm" class="rech" style="margin-top:10px" placeholder="Rechercher (caméra, NVR, câble…)" oninput="app.filtrerPicker()">' +
    '<div id="pick">' + tous.map(function (m, i) {
      return '<div class="carte" data-q="' + esc(m.designation + " " + (m.reference || "") + " " + m.categorie) + '" onclick="app.ajouterLigneMateriau(app._picker[' + i + '])" style="display:flex;gap:10px;align-items:center">' +
        '<div class="g"><div class="titre" style="white-space:normal;font-size:14px">' + esc(m.designation) + '</div><div class="sous">' + esc(m.categorie) + (m.reference ? " · " + esc(m.reference) : "") + "</div></div>" +
        '<div class="d"><div class="mt">' + (m.pu != null ? dt(m.pu) : "—") + "</div>" + (m.nouveau ? '<span class="badge b-new">🆕</span>' : "") + "</div></div>";
    }).join("") + "</div>";
  app.ouvrirModal(h);
};
app.filtrerPicker = function () {
  var q = N(document.getElementById("rechm").value);
  var it = document.querySelectorAll("#pick [data-q]");
  for (var i = 0; i < it.length; i++) it[i].style.display = N(it[i].getAttribute("data-q")).indexOf(q) >= 0 ? "" : "none";
};

/* ---------- informations TANIT SECURITY (Réglages) ---------- */
(function () {
  var orig = app.vue_reglages;
  app.vue_reglages = function () {
    var T = (D && D.tanit) || { nom: "TANIT SECURITY", forme: "S.A.R.L", tel: "22 954 221", tel2: "54 346 367", email: "tanitsecurity1@gnet.tn",
      rne: "A09270742022", mf: "1400898 N/N/C 000", rib: "UBCI 11060002257500878896", slogan: "Sécurité • Vidéosurveillance • Réseaux",
      activites: ["Alarme sécurité", "Télésurveillance", "Vidéosurveillance", "Détection incendie", "Anti-vol", "Contrôle d'accès", "Réseau informatique", "Point d'accès Wi-Fi"] };
    var tel = function (t) { var n = String(t || "").replace(/[^\d+]/g, ""); return n ? '<a href="tel:' + n + '">' + esc(t) + "</a>" : "—"; };
    var info = '<div class="hero reseau" style="display:flex;gap:12px;align-items:center"><img src="logo.png" style="height:52px;background:#fff;border-radius:8px;padding:3px">' +
      "<div><b>" + esc(T.nom) + " " + esc(T.forme || "") + "</b><small>" + esc(T.slogan || "") + "</small></div></div>" +
      '<div class="carte">' +
      (T.responsable ? '<div class="ligne"><span>Responsable</span><span>' + esc(T.responsable) + "</span></div>" : "") +
      (T.adresse ? '<div class="ligne"><span>Adresse</span><span>' + esc(T.adresse) + "</span></div>" : "") +
      '<div class="ligne"><span>Téléphone</span><span>' + tel(T.tel) + " / " + tel(T.tel2) + "</span></div>" +
      '<div class="ligne"><span>E-mail</span><span><a href="mailto:' + esc(T.email) + '">' + esc(T.email) + "</a></span></div>" +
      '<div class="ligne"><span>RNE</span><span>' + esc(T.rne) + "</span></div>" +
      '<div class="ligne"><span>Matricule fiscal</span><span>' + esc(T.mf) + "</span></div>" +
      '<div class="ligne"><span>RIB</span><span>' + esc(T.rib) + "</span></div>" +
      '<div class="sous" style="white-space:normal;margin-top:8px;color:#0B3D91">' + (T.activites || []).map(esc).join(" • ") + "</div></div>";
    return info + orig.call(app);
  };
})();
