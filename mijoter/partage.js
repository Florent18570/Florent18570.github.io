/*
 * La page d'une recette partagée depuis Mijoter.
 *
 * Recette du catalogue : ses données sont dans la page (window.RECETTE).
 * Recette perso : elle voyage dans le lien (« ?r=z.… »), compressée, comme
 * l'écrit l'appli (src/donnees/lien-partage.ts) ; window.ALIMENTS donne le
 * nom de ses ingrédients.
 *
 * Sur Android, « Ouvrir dans Mijoter » passe par un lien intent:// : l'appli
 * s'ouvre si elle est installée, sinon on revient ici avec « sans-appli ».
 */
(function () {
  "use strict";

  var PAQUET_APPLI = "fr.mijoter.app.essai";
  var racine = document.getElementById("recette");
  if (!racine) return;

  function el(balise, classe, texte) {
    var n = document.createElement(balise);
    if (classe) n.className = classe;
    if (texte !== undefined && texte !== null) n.textContent = String(texte);
    return n;
  }

  function nombreFr(q) {
    return Number.isInteger(q) ? String(q) : String(Math.round(q * 10) / 10).replace(".", ",");
  }

  function libelleQuantite(q, unite) {
    var n = nombreFr(q);
    if (unite === "unites") return n + " " + (q > 1 ? "unités" : "unité");
    if (unite === "paquet") return n + " " + (q > 1 ? "paquets" : "paquet");
    var u = { g: "g", kg: "kg", ml: "ml", l: "L" }[unite] || unite;
    return n + " " + u;
  }

  /* --- Une recette perso, lue dans le lien --- */

  function depuisBase64Url(texte) {
    var b64 = texte.replace(/-/g, "+").replace(/_/g, "/");
    var binaire = atob(b64 + "===".slice((b64.length + 3) % 4));
    var octets = new Uint8Array(binaire.length);
    for (var i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
    return octets;
  }

  /** Toujours une promesse : un lien abîmé finit en « Recette illisible », jamais en erreur. */
  function decoder(code) {
    return Promise.resolve().then(function () {
      var mode = code.slice(0, 2);
      var octets = depuisBase64Url(code.slice(2));
      if (mode === "j.") return JSON.parse(new TextDecoder().decode(octets));
      if (mode !== "z." || typeof DecompressionStream === "undefined") throw new Error("illisible");
      var flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Response(flux).text().then(JSON.parse);
    });
  }

  function texte(v, max) {
    return typeof v === "string" ? v.slice(0, max) : "";
  }

  function depuisPaquet(p) {
    if (!p || p.v !== 1 || !texte(p.nom, 120)) return null;
    var aliments = window.ALIMENTS || {};
    return {
      nom: texte(p.nom, 120),
      emoji: texte(p.emoji, 8) || "🍽️",
      teinte: "#f0d3b8",
      photo: "",
      minutes: typeof p.minutes === "number" ? p.minutes : 0,
      personnes: typeof p.personnes === "number" ? p.personnes : 2,
      calories: typeof p.calories === "number" ? p.calories : 0,
      auteur: texte(p.auteur, 60),
      description: texte(p.description, 2000),
      ingredients: (Array.isArray(p.ingredients) ? p.ingredients : []).slice(0, 60).map(function (e) {
        // Un aliment de la table Ciqual voyage avec son nom et son emoji (4e et 5e cases).
        var connu =
          aliments[e[0]] ||
          (typeof e[3] === "string" ? [e[3].slice(0, 120), typeof e[4] === "string" ? e[4].slice(0, 8) : "•"] : [String(e[0]).replace(/-/g, " "), "•"]);
        return [connu[1], connu[0], typeof e[1] === "number" ? libelleQuantite(e[1], e[2]) : ""];
      }).concat((Array.isArray(p.aussi) ? p.aussi : []).slice(0, 40).filter(function (x) { return Array.isArray(x) && texte(x[0], 120); }).map(function (x) {
        // Le sel « au goût », un ingrédient que l'appli ne compte pas : à montrer quand même.
        return ["•", texte(x[0], 120), ""];
      })),
      etapes: (Array.isArray(p.etapes) ? p.etapes : []).slice(0, 40).map(function (e) {
        return [texte(e[0], 200), texte(e[1], 2000), typeof e[2] === "number" ? e[2] : 0];
      }),
    };
  }

  function codeDuLien() {
    return new URLSearchParams(location.hash.slice(1)).get("r") || new URLSearchParams(location.search).get("r");
  }

  /* --- La page --- */

  function blocAppli() {
    var bloc = el("section", "appli");
    var android = /Android/i.test(navigator.userAgent);
    var sansAppli = /[?&]sans-appli=1/.test(location.search);
    // Dans une adresse « intent: », le « # » est déjà pris : la recette repasse par « ?r= », qui ne sort pas du téléphone.
    var code = codeDuLien();
    if (android && !sansAppli) {
      var retour = location.origin + location.pathname + "?sans-appli=1" + (code ? "#r=" + encodeURIComponent(code) : "");
      var lien = el("a", "appli__bouton", "Ouvrir dans Mijoter");
      lien.href =
        "intent://" + location.host + location.pathname + (code ? "?r=" + encodeURIComponent(code) : "") +
        "#Intent;scheme=https;package=" + PAQUET_APPLI +
        ";S.browser_fallback_url=" + encodeURIComponent(retour) + ";end";
      bloc.appendChild(lien);
      bloc.appendChild(el("p", "", "Tu as l’appli ? La recette s’y ouvre, prête à planifier."));
    } else {
      // Pas d'appli ici (iPhone, ordinateur) : la recette s'ouvre dans Mijoter sur le web. Une recette personnelle, elle, vit dans son lien.
      var morceaux = location.pathname.split("/r/"), id = (morceaux[1] || "").replace(/\/.*$/, "");
      if (id && id !== "perso") {
        var site = el("a", "appli__bouton", "Ouvrir dans Mijoter");
        site.href = morceaux[0] + "/#/recette/" + encodeURIComponent(id);
        bloc.appendChild(site);
      }
      bloc.appendChild(el("p", "", "Mijoter range tes repas sur la semaine, et la liste de courses s’écrit toute seule."));
    }
    return bloc;
  }

  function afficher(r) {
    document.title = r.nom + " · Mijoter";
    racine.textContent = "";

    var photo = el("div", "photo" + (r.photo ? " photo--image" : ""));
    photo.style.backgroundColor = r.teinte || "#f0d3b8";
    if (r.photo) photo.style.backgroundImage = 'url("' + r.photo + '")';
    photo.appendChild(el("span", "photo__emoji", r.emoji));
    photo.setAttribute("role", "img");
    photo.setAttribute("aria-label", r.nom);
    racine.appendChild(photo);

    var contenu = el("div", "contenu");
    contenu.appendChild(el("h1", "", r.emoji + " " + r.nom));
    var infos = el("ul", "infos");
    if (r.minutes) infos.appendChild(el("li", "", "⏱ " + r.minutes + " min"));
    if (r.personnes) infos.appendChild(el("li", "", "👥 " + r.personnes + " pers."));
    if (r.calories) infos.appendChild(el("li", "", "🔥 " + r.calories + " kcal / pers."));
    contenu.appendChild(infos);
    if (r.auteur) contenu.appendChild(el("p", "auteur", "Par " + r.auteur));
    if (r.description) contenu.appendChild(el("p", "description", r.description));
    contenu.appendChild(blocAppli());

    if (r.ingredients.length) {
      contenu.appendChild(el("h2", "", "Ingrédients · " + r.personnes + " pers."));
      var liste = el("ul", "ingredients");
      r.ingredients.forEach(function (i) {
        var li = el("li");
        li.appendChild(el("span", "emoji", i[0]));
        li.appendChild(el("span", "nom", i[1]));
        if (i[2]) li.appendChild(el("span", "quantite", i[2]));
        liste.appendChild(li);
      });
      contenu.appendChild(liste);
    }

    if (r.etapes.length) {
      contenu.appendChild(el("h2", "", "Préparation"));
      var etapes = el("ol", "etapes");
      r.etapes.forEach(function (e) {
        var li = el("li");
        if (e[0]) li.appendChild(el("strong", "", e[0]));
        if (e[1]) li.appendChild(el("p", "", e[1]));
        if (e[2]) li.appendChild(el("span", "minutes", "⏱ " + e[2] + " min"));
        etapes.appendChild(li);
      });
      contenu.appendChild(etapes);
    }
    racine.appendChild(contenu);
  }

  function introuvable() {
    racine.textContent = "";
    var bloc = el("div", "vide");
    bloc.appendChild(el("div", "grand", "🍳"));
    bloc.appendChild(el("h1", "", "Recette illisible"));
    bloc.appendChild(el("p", "description", "Le lien a peut-être été coupé en route. Demande-le à nouveau à la personne qui te l’a envoyé."));
    racine.appendChild(bloc);
  }

  if (window.RECETTE) {
    afficher(window.RECETTE);
  } else {
    var code = codeDuLien();
    if (!code) introuvable();
    else
      decoder(code)
        .then(function (p) {
          var r = depuisPaquet(p);
          if (r) afficher(r);
          else introuvable();
        })
        .catch(introuvable);
  }
})();
