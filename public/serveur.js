/* TANIT-GESS – connexion au serveur Netlify (application Android et version web).
   Le téléphone lit et écrit directement sur le serveur : le PC n'a pas besoin d'être allumé. */

var SV = {
  DEFAUT: "https://tanit-gess.netlify.app",
  /* application Android / logiciel Windows : les pages sont embarquées, le serveur est sur Netlify */
  embarque: function () { return location.protocol === "file:" || location.hostname === "appassets.androidplatform.net" || !!window.TanitNatif; },
  conf: function () {
    var c = {};
    try { c = JSON.parse(localStorage.getItem("tg_serveur") || "{}") || {}; } catch (e) {}
    if (!c.url && !A) c.url = SV.embarque() ? SV.DEFAUT : (/^https?:/.test(location.protocol) ? location.origin : "");   /* version web : même site */
    return c;
  },
  enregistrer: function (c) { try { localStorage.setItem("tg_serveur", JSON.stringify(c)); } catch (e) {} },
  actif: function () { var c = SV.conf(); return !!(c.url && c.cle); },
  api: function (route, options) {
    var c = SV.conf();
    options = options || {};
    options.headers = Object.assign({ "X-Tanit-Cle": c.cle || "", "Content-Type": "application/json" }, options.headers || {});
    return fetch(String(c.url).replace(/\/+$/, "") + "/api/" + route, options).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.erreur || ("Erreur serveur " + r.status));
        return j;
      });
    });
  },
  cache: function (etat) {
    try { if (etat) localStorage.setItem("tg_cache_serveur", JSON.stringify(etat)); else return JSON.parse(localStorage.getItem("tg_cache_serveur") || "null"); } catch (e) { return null; }
  },
  /* opérations locales -> liste */
  /* les opérations non synchronisables (statut, modification…) sont gardées à part, voir S.enregistrer */
  ecrireLocal: function () { return S.enregistrer(); },
  envoyer: function () {
    S.lire();
    var faites = {};
    ((D && D.saisies_traitees) || []).forEach(function (u) { faites[u] = 1; });
    /* uniquement les créations initiales jamais envoyées */
    var a = S.liste.filter(function (s) { return S.synchronisable(s) && !s.envoye && !faites[s.uid]; });
    if (!a.length) return Promise.resolve(0);
    return SV.api("ops", { method: "POST", body: JSON.stringify({ ops: a }) }).then(function () {
      S.lire();
      S.liste.forEach(function (s) { if (a.some(function (x) { return x.uid === s.uid; })) s.envoye = true; });
      SV.ecrireLocal();
      return a.length;
    });
  },
  /* état reçu : instantané du PC + opérations des autres appareils */
  recevoir: function (etat) {
    if (!etat) return;
    SV.cache(etat);
    S.lire();
    var connus = {};
    S.liste.forEach(function (s) { connus[s.uid] = 1; });
    (etat.ops || []).forEach(function (o) { if (!connus[o.uid]) { o.envoye = true; S.liste.push(o); } });
    var faites = {};
    ((etat.instantane && etat.instantane.saisies_traitees) || []).forEach(function (u) { faites[u] = 1; });
    S.liste = S.liste.filter(function (s) { return !faites[s.uid]; });   /* déjà appliquées par le PC */
    SV.ecrireLocal();
    if (etat.instantane) app.charger(JSON.stringify(etat.instantane));
    else if (!D) D = { application: "TANIT-GESS", genere_le: new Date().toISOString(), stats: { ca_annee: 0, impaye: 0, nb_factures: 0, nb_devis: 0, a_verifier: 0, nb_clients: 0 }, clients: [], documents: [], materiaux: [] };
    app.fusionner();
  },
  synchroniser: function (silencieux) {
    var btn = document.getElementById("btnMaj");
    if (btn) btn.textContent = "…";
    return SV.envoyer().catch(function () { return 0; }).then(function () {
      return SV.api("etat");
    }).then(function (etat) {
      SV.recevoir(etat);
      if (btn) btn.textContent = "⟳";
      app.rafraichir();
      if (!silencieux) app.toast("Données du serveur à jour ✓");
    }).catch(function (e) {
      if (btn) btn.textContent = "⟳";
      app.toast("Serveur injoignable (" + e.message + ") — données gardées sur l'appareil");
      if (!D) app.aller("connexion", true);
    });
  }
};

/* ---------- branchement sur l'application ---------- */
(function () {
  var dem = app.demarrer, act = app.actualiser, env = app.envoi, vc = app.vue_connexion, vr = app.vue_reglages;

  app.demarrer = function () {
    if (!SV.actif()) return dem.call(app);
    var c = SV.cache();
    if (c) SV.recevoir(c);
    app.aller(D ? "accueil" : "connexion", true);
    SV.synchroniser(true);
  };
  app.actualiser = function (silencieux) {
    if (!SV.actif()) return act.call(app, silencieux);
    return SV.synchroniser(silencieux);
  };
  /* après une saisie : envoi immédiat au serveur */
  app.envoi = function (ok, msg) {
    if (!SV.actif()) return env.call(app, ok, msg);
    SV.envoyer().then(function (n) { if (n) app.toast("Enregistré sur le serveur ✓"); })
      .catch(function () { app.toast("Hors connexion : la saisie sera envoyée au serveur plus tard"); });
  };
  /* sans Android : la saisie locale passe aussi par app.envoi */
  var ecr = S.ecrire;
  S.ecrire = function () {
    if (!SV.actif()) return ecr.call(S);
    if (SV.ecrireLocal()) app.envoi(true, "");   /* pas d'envoi pour une simple modification */
  };

  app.vue_connexion = function () {
    var c = SV.conf();
    var html = '<div class="carte" style="margin-top:6px;border-left:3px solid var(--cyan)"><div class="titre">☁ Serveur TANIT-GESS (Netlify)</div>' +
      '<div class="sous" style="white-space:normal">Fonctionne même quand le PC est éteint.</div>' +
      '<label class="lib">Adresse du serveur</label><input id="sv_url" class="champ" placeholder="https://tanit-gess.netlify.app" value="' + esc(c.url || "") + '">' +
      '<label class="lib">Clé d\'accès</label><input id="sv_cle" class="champ" type="password" placeholder="la clé TANIT_CLE" value="' + esc(c.cle || "") + '">' +
      '<button class="bouton" onclick="app.connecterServeur()">Se connecter au serveur</button></div>';
    if (!A) return '<div class="hero reseau"><b>TANIT-GESS</b><small>Version web — Tanit Security</small></div>' + html;
    return html + '<div class="cat-titre" style="text-align:center">ou</div>' + vc.call(app);
  };
  app.connecterServeur = function () {
    var url = document.getElementById("sv_url").value.trim().replace(/\/+$/, ""), cle = document.getElementById("sv_cle").value.trim();
    if (!/^https?:\/\//.test(url) || !cle) { app.toast("Indiquez l'adresse (https://…) et la clé"); return; }
    SV.enregistrer({ url: url, cle: cle });
    app.toast("Connexion…");
    SV.api("etat").then(function (etat) {
      SV.recevoir(etat);
      app.aller("accueil", true);
      app.toast(etat.instantane ? "Connecté ✓" : "Connecté ✓ — le serveur attend le premier envoi du PC");
    }).catch(function (e) { SV.enregistrer({ url: url }); app.toast("Échec : " + e.message); });
  };
  app.deconnecterServeur = function () {
    SV.enregistrer({ url: SV.conf().url });
    try { localStorage.removeItem("tg_cache_serveur"); } catch (e) {}
    D = null; app.aller("connexion", true);
  };
  app.vue_reglages = function () {
    var c = SV.conf();
    var carte = '<div class="carte" style="border-left:3px solid var(--cyan)"><div class="titre">☁ Serveur TANIT-GESS</div>' +
      (SV.actif() ? '<div class="sous" style="white-space:normal">Connecté à ' + esc(c.url) + "</div>" +
        '<div class="ligne"><span>Envoyé par le PC le</span><span>' + (D && D.recu_le ? df(D.recu_le) + " " + String(D.recu_le).slice(11, 16) : "—") + "</span></div>" +
        '<button class="bouton sec" onclick="app.deconnecterServeur()">Se déconnecter du serveur</button>'
        : '<div class="sous" style="white-space:normal">Non connecté.</div><button class="bouton sec" onclick="app.aller(\'connexion\')">Se connecter au serveur</button>') + "</div>";
    return carte + vr.call(app);
  };
})();
