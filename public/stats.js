/* TANIT-GESS Mobile – icône « CA & statistiques » (le chiffre d'affaires n'est plus affiché sur l'accueil). */
app.statsPeriode = function (choix) {
  var docs = D.documents, an = choix === "tous" ? null : String(choix);
  var dans = function (d) { var a = String(d.date || "").slice(0, 4); return an ? a === an : (a >= "2014" && a <= "2222"); };
  var fac = docs.filter(function (d) { return d.type === "Facture" && d.statut !== "Annulée" && dans(d); });
  var dev = docs.filter(function (d) { return d.type === "Devis" && dans(d); });
  var som = function (l) { return l.reduce(function (s, d) { return s + (d.total || 0); }, 0); };
  var r = { ca: som(fac), nb: fac.length, encaisse: som(fac.filter(function (d) { return d.statut === "Payée"; })),
    reste: som(fac.filter(function (d) { return d.statut === "En attente"; })), nbDevis: dev.length,
    acc: dev.filter(function (d) { return d.statut === "Accepté"; }).length, ref: dev.filter(function (d) { return d.statut === "Refusé"; }).length,
    attente: som(dev.filter(function (d) { return d.statut === "En attente"; })) };
  var serie = {};
  if (an) ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"].forEach(function (m, i) { serie[("0" + (i + 1)).slice(-2) + " " + m] = 0; });
  fac.forEach(function (d) {
    var k = an ? (function (m) { return Object.keys(serie)[parseInt(m, 10) - 1]; })(String(d.date).slice(5, 7)) : String(d.date).slice(0, 4);
    if (k) serie[k] = (serie[k] || 0) + (d.total || 0);
  });
  r.serie = Object.keys(serie).sort().map(function (k) { return [an ? k.slice(3) : k, serie[k]]; });
  var cl = {};
  fac.forEach(function (d) { cl[d.client || "?"] = (cl[d.client || "?"] || 0) + (d.total || 0); });
  r.top = Object.keys(cl).map(function (k) { return [k, cl[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  return r;
};
app.vue_stats = function () {
  var choix = this._anneeCA || this.anneeCA(), an = new Date().getFullYear(), opts = "";
  opts += '<option value="tous"' + (choix === "tous" ? " selected" : "") + ">Toutes les années (2014 – 2222)</option>";
  for (var a = 2014; a <= 2222; a++) opts += '<option value="' + a + '"' + (String(a) === choix ? " selected" : "") + ">" + a + "</option>";
  var s = this.statsPeriode(choix), mx = Math.max.apply(null, s.serie.map(function (x) { return x[1]; }).concat([1]));
  var tx = (s.acc + s.ref) ? Math.round(s.acc / (s.acc + s.ref) * 100) + " %" : "—";
  var h = '<button class="retour" onclick="app.retour()">‹ Retour</button>' +
    '<div class="hero reseau"><b>📈 Chiffre d\'affaires & statistiques</b><small>Factures TTC hors annulées</small>' +
    '<select class="champ" style="margin-top:10px;background:#0B2350;color:#fff;border-color:rgba(72,202,228,.5)" onchange="app.choisirAnnee(this.value)">' + opts + "</select></div>" +
    '<div class="kpis"><div class="kpi large"><label>Chiffre d\'affaires ' + (choix === "tous" ? "2014 – 2222" : choix) + "</label><b style=\"color:#48CAE4;font-size:22px\">" + dt(s.ca) + "</b></div>" +
    '<div class="kpi"><label>Factures</label><b>' + s.nb + '</b><label style="font-size:11px">panier moyen ' + dt(s.nb ? s.ca / s.nb : 0) + "</label></div>" +
    '<div class="kpi"><label>Encaissé</label><b style="color:#7CE38B">' + dt(s.encaisse) + "</b></div>" +
    '<div class="kpi"><label>Reste à encaisser</label><b class="' + (s.reste ? "rouge" : "") + '">' + dt(s.reste) + "</b></div>" +
    '<div class="kpi"><label>Devis acceptés</label><b>' + tx + '</b><label style="font-size:11px">' + s.nbDevis + " devis · attente " + dt(s.attente) + "</label></div></div>";
  h += "<h2>" + (choix === "tous" ? "CA par année" : "CA par mois – " + choix) + '</h2><div class="carte">' +
    (s.ca ? s.serie.filter(function (x) { return choix !== "tous" || x[1]; }).map(function (x) {
      var pc = Math.round(x[1] / mx * 100);
      return '<div style="display:flex;align-items:center;gap:8px;margin:5px 0"><span style="width:44px;font-size:12px;color:#64748B">' + esc(x[0]) + "</span>" +
        '<div style="flex:1;height:14px;background:#EAF2FA;border-radius:7px;overflow:hidden"><div style="height:14px;width:' + pc + '%;background:linear-gradient(90deg,#0B3D91,#00B4D8);border-radius:7px"></div></div>' +
        '<span style="width:92px;text-align:right;font-size:12px;font-weight:600">' + (x[1] ? dt(x[1]).replace(" DT", "") : "—") + "</span></div>";
    }).join("") : '<div class="vide">Aucune facture sur cette période</div>') + "</div>";
  if (s.top.length) h += "<h2>🏆 Meilleurs clients</h2><div class=\"carte\">" + s.top.map(function (x, i) {
    return '<div class="ligne"><span>' + (i + 1) + ". " + esc(x[0]) + '</span><span class="mt">' + dt(x[1]) + "</span></div>";
  }).join("") + "</div>";
  return h;
};
/* l'accueil n'affiche plus la carte du chiffre d'affaires */
(function () {
  var va = app.vue_accueil;
  app.vue_accueil = function () {
    var c = app.carteCA; app.carteCA = function () { return ""; };
    try { return va.call(app); } finally { app.carteCA = c; }
  };
})();
