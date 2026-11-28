/*
 * Bible graphique du studio — style cartoon 3D intégral.
 * Définit les proportions, formes dominantes, palettes, matériaux, coiffures, accessoires
 * et niveaux de stylisation. Chaque personnage est normalisé et contrôlé ici AVANT
 * sa construction : aucun personnage ne peut sortir des règles cartoon.
 * Script classique (fonctionne en file://) et module Node pour les tests.
 */
(function (racine, fabrique) {
  const api = fabrique();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.Bible = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = '1.0';

  // ---------- Âges : proportions de base ----------
  // tete : facteur d'agrandissement de la tête (1 = humain réaliste, interdit).
  // yeux : taille des yeux ; membres : épaisseur ; jambes : longueur ; taille : hauteur par défaut (m).
  const AGES = {
    enfant: { tete: 1.6, yeux: 1.3, membres: 0.85, jambes: 0.78, taille: 1.15, voute: 0, description: 'Grosse tête, très grands yeux, jambes courtes.' },
    ado:    { tete: 1.45, yeux: 1.15, membres: 0.9, jambes: 0.95, taille: 1.6, voute: 0, description: 'Tête encore grande, silhouette élancée.' },
    adulte: { tete: 1.35, yeux: 1.0, membres: 1.0, jambes: 1.0, taille: 1.72, voute: 0, description: 'Proportions de référence du studio.' },
    senior: { tete: 1.35, yeux: 0.92, membres: 0.95, jambes: 0.92, taille: 1.65, voute: 0.18, description: 'Dos légèrement voûté, yeux plus petits.' }
  };

  // ---------- Silhouettes : forme dominante ----------
  // torse : [largeur, hauteur, profondeur] ; hanches ; epaules ; ventre (rondeur avant).
  const SILHOUETTES = {
    equilibree: { forme: 'ovale',             torse: [1.2, 1.0, 0.85], hanches: 1.0, epaules: 1.0, ventre: 0,    membres: 1.0,  description: 'Silhouette neutre et sympathique.' },
    fine:       { forme: 'rectangle étiré',   torse: [1.0, 1.08, 0.75], hanches: 0.88, epaules: 0.92, ventre: 0,  membres: 0.82, description: 'Lignes verticales, membres fins.' },
    ronde:      { forme: 'cercle',            torse: [1.5, 0.95, 1.25], hanches: 1.3, epaules: 0.95, ventre: 0.08, membres: 1.08, description: 'Formes rondes, perçues comme douces et chaleureuses.' },
    costaud:    { forme: 'triangle inversé',  torse: [1.55, 1.1, 1.0], hanches: 0.95, epaules: 1.35, ventre: 0,   membres: 1.3,  description: 'Épaules larges, buste massif, perçu comme fort.' },
    grande:     { forme: 'rectangle',         torse: [1.05, 1.18, 0.82], hanches: 0.95, epaules: 1.0, ventre: 0,  membres: 0.92, description: 'Tronc et jambes allongés.' }
  };

  // ---------- Palettes ----------
  // Peaux stylisées : teintes franches et lumineuses, sans rendu photographique.
  const PEAUX = ['#ffd9b8', '#f6c39a', '#e8a87c', '#c98a5e', '#a86b43', '#7d4b2e'];
  const CHEVEUX = ['#2d1b12', '#5b3423', '#9c4f22', '#d9a441', '#f2d27a', '#c94f3a', '#3a3a52', '#d8d8d8'];
  const IRIS = ['#5b8fd6', '#3f9a6e', '#8a5a2b', '#5c4033', '#7d5fb8', '#2f7f8f'];
  // Tenues : couleur principale + couleur d'accent complémentaire, saturées mais pas criardes.
  const TENUES = [
    ['#e4572e', '#2e86ab'], ['#2e86ab', '#f6ae2d'], ['#76b041', '#7d3c98'], ['#f6ae2d', '#3d5a80'],
    ['#9b5de5', '#f15bb5'], ['#00a6a6', '#ef8354'], ['#d1495b', '#00798c'], ['#5c6bc0', '#ffb74d']
  ];

  // Plages de couleurs autorisées pour les vêtements (évite le gris terne et le fluo brûlant).
  const SATURATION = [0.35, 0.9];
  const LUMINOSITE = [0.3, 0.72];

  // ---------- Coiffures et accessoires ----------
  const COIFFURES = {
    courte:   'Calotte arrondie et mèche rebelle.',
    herissee: 'Pointes coniques dressées, silhouette dynamique.',
    couettes: 'Deux couettes rondes de part et d\'autre.',
    chignon:  'Calotte et chignon rond au sommet.',
    longue:   'Calotte et masse arrondie tombant dans le dos.',
    frange:   'Calotte et frange épaisse sur le front.',
    bouclee:  'Couronne de boucles sphériques.',
    chauve:   'Crâne nu avec deux touffes sur les côtés.'
  };
  const ACCESSOIRES = {
    lunettes: 'Grosses montures rondes.',
    chapeau:  'Chapeau à bord rond.',
    echarpe:  'Écharpe épaisse enroulée autour du cou.',
    tablier:  'Tablier de travail sur le devant.',
    cravate:  'Cravate triangulaire.',
    noeud:    'Nœud papillon.',
    casquette:'Casquette avec visière.'
  };

  // ---------- Matériaux ----------
  const MATERIAUX = {
    ombrage: 'Toon shading : 2 paliers de lumière nets, faces opposées à la lumière dans l\'ombre.',
    contour: 'Contour encré violet-noir #1d1424, 1,1 cm sur les personnages, 2 cm sur les décors.',
    peau: 'Aplat uni, sans pores, sans texture photographique.',
    cheveux: 'Volumes simples (calottes, sphères, cônes), une seule couleur.',
    vetements: 'Couleur principale + accent ; col, ceinture et semelles en couleur d\'accent ou sombre.',
    yeux: 'Blanc cassé, iris coloré, pupille sombre, deux reflets blancs ; paupières en couleur de peau.',
    interdits: ['MeshStandardMaterial sur un personnage', 'texture de peau photographique', 'pores', 'proportions humaines réalistes']
  };

  // ---------- Règles de stylisation ----------
  const REGLES = {
    teteMin: 1.25,      // tête au moins 25 % plus grosse qu'un humain réaliste
    teteMax: 1.75,
    yeuxMin: 0.9,
    mainsMin: 1.15,     // mains légèrement exagérées
    mainsMax: 1.45,
    piedsMin: 1.1,      // chaussures stylisées, plus grosses que nature
    tailleMin: 0.9,
    tailleMax: 2.2,
    niveaux: { modere: 1.0, marque: 1.15, extreme: 1.3 } // multiplicateur d'exagération des proportions
  };

  function normaliserTexte(x) {
    return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  function hash(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }

  function choisir(liste, graine) { return liste[Math.floor(graine * liste.length) % liste.length]; }

  // ---------- Couleurs (sans dépendance) ----------
  function hexVersHsl(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hslVersHex(h, s, l) {
    const f = n => {
      const k = (n + h * 12) % 12;
      const a = s * Math.min(l, 1 - l);
      const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(c * 255).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  }

  const borner = (x, [a, b]) => Math.min(b, Math.max(a, x));

  // Ramène une couleur de vêtement dans la gamme du studio.
  function harmoniser(hex) {
    const hsl = hexVersHsl(hex);
    if (!hsl) return null;
    return hslVersHex(hsl[0], borner(hsl[1], SATURATION), borner(hsl[2], LUMINOSITE));
  }

  function complementaire(hex) {
    const hsl = hexVersHsl(hex);
    return hslVersHex((hsl[0] + 0.5) % 1, borner(hsl[1], [0.45, 0.8]), borner(hsl[2], [0.4, 0.6]));
  }

  function assombrir(hex, k) {
    const hsl = hexVersHsl(hex);
    return hslVersHex(hsl[0], hsl[1] * 0.8, hsl[2] * k);
  }

  // ---------- Normalisation + conformité ----------

  const ALIAS_AGES = { enfant: 'enfant', gamin: 'enfant', petit: 'enfant', petite: 'enfant', ado: 'ado', adolescent: 'ado',
                       adolescente: 'ado', jeune: 'ado', adulte: 'adulte', senior: 'senior', age: 'senior', agee: 'senior',
                       vieux: 'senior', vieille: 'senior', ancien: 'senior' };
  const ALIAS_GENRES = { homme: 'homme', masculin: 'homme', h: 'homme', m: 'homme', garcon: 'homme', femme: 'femme', feminin: 'femme',
                         f: 'femme', fille: 'femme', neutre: 'neutre', autre: 'neutre', nb: 'neutre' };
  const ALIAS_SILHOUETTES = { equilibree: 'equilibree', normale: 'equilibree', moyenne: 'equilibree', fine: 'fine', mince: 'fine',
                              svelte: 'fine', ronde: 'ronde', rond: 'ronde', gros: 'ronde', grosse: 'ronde', costaud: 'costaud',
                              musclee: 'costaud', muscle: 'costaud', fort: 'costaud', forte: 'costaud', grande: 'grande', grand: 'grande', elancee: 'grande' };

  /*
   * Transforme la déclaration d'un personnage (issue du scénario) en fiche complète conforme.
   * Renvoie { fiche, rapport } : le rapport liste chaque règle vérifiée et les corrections appliquées.
   */
  function normaliser(def) {
    const a = def.attributs || {};
    const id = def.id || normaliserTexte(def.nom);
    const g = k => hash(id + k);
    const corrections = [];

    const ageBrut = normaliserTexte(a.age);
    const age = ALIAS_AGES[ageBrut] || (def.taille && def.taille < 1.35 ? 'enfant' : 'adulte');
    if (ageBrut && !ALIAS_AGES[ageBrut]) corrections.push(`âge « ${a.age} » inconnu : « ${age} » retenu`);
    const silBrute = normaliserTexte(a.silhouette || a.morphologie);
    const silhouette = ALIAS_SILHOUETTES[silBrute] || choisir(Object.keys(SILHOUETTES), g('s'));
    if (silBrute && !ALIAS_SILHOUETTES[silBrute]) corrections.push(`silhouette « ${a.silhouette || a.morphologie} » inconnue : « ${silhouette} » retenue`);
    const coiffureBrute = normaliserTexte(a.coiffure).replace(/e?s$/, '');
    const coiffureDemandee = Object.keys(COIFFURES).find(c => c.replace(/e?s$/, '') === coiffureBrute);
    const coiffure = coiffureDemandee || choisir(['courte', 'herissee', 'couettes', 'chignon', 'longue', 'frange', 'bouclee'], g('c'));
    if (coiffureBrute && !coiffureDemandee) corrections.push(`coiffure « ${a.coiffure} » inconnue : « ${coiffure} » retenue`);
    const accessoires = normaliserTexte(a.accessoire || a.accessoires).split(/[,+ ]+/).filter(Boolean)
      .map(x => Object.keys(ACCESSOIRES).find(k => k.startsWith(x.slice(0, 5)))).filter(Boolean);
    // Voix : le genre se déclare (genre=homme|femme). À défaut, le timbre grave/aigu sert d'indice ;
    // sinon la voix reste neutre (choisie de façon stable d'après l'identifiant).
    const genreBrut = normaliserTexte(a.genre || a.sexe);
    const timbre = normaliserTexte(def.voix || a.voix);
    let genre = ALIAS_GENRES[genreBrut] || null;
    if (genreBrut && !genre) corrections.push(`genre « ${a.genre || a.sexe} » inconnu`);
    if (!genre) {
      genre = timbre === 'grave' ? 'homme' : timbre === 'aigue' ? 'femme' : 'neutre';
      corrections.push(`genre de voix non précisé : voix ${genre === 'neutre' ? 'neutre' : 'd\'' + genre} attribuée (ajoute genre=homme ou genre=femme)`);
    }
    const niveau = REGLES.niveaux[normaliserTexte(a.stylisation)] ? normaliserTexte(a.stylisation) : 'marque';

    const base = AGES[age], sil = SILHOUETTES[silhouette];
    const exag = REGLES.niveaux[niveau];
    let tete = base.tete * (1 + (exag - 1) * 0.6);
    if (tete < REGLES.teteMin) { corrections.push('tête agrandie au minimum cartoon'); tete = REGLES.teteMin; }
    tete = Math.min(REGLES.teteMax, tete);
    let taille = def.taille || base.taille;
    if (taille < REGLES.tailleMin || taille > REGLES.tailleMax) {
      corrections.push(`taille ramenée dans [${REGLES.tailleMin} ; ${REGLES.tailleMax}] m`);
      taille = Math.min(REGLES.tailleMax, Math.max(REGLES.tailleMin, taille));
    }

    // Palette.
    let tenue = def.couleur ? harmoniser(def.couleur) : null;
    if (def.couleur && !tenue) corrections.push(`couleur « ${def.couleur} » illisible : palette du studio utilisée`);
    if (def.couleur && tenue && tenue.toLowerCase() !== def.couleur.toLowerCase()) corrections.push('couleur de tenue harmonisée (saturation / luminosité)');
    const duo = choisir(TENUES, g('t'));
    tenue = tenue || harmoniser(duo[0]);
    const accent = a.accent ? (harmoniser(a.accent) || complementaire(tenue)) : (def.couleur ? complementaire(tenue) : harmoniser(duo[1]));
    const peau = hexVersHsl(def.peau) ? def.peau : choisir(PEAUX, g('p'));
    const cheveux = hexVersHsl(def.cheveux) ? def.cheveux : choisir(CHEVEUX, g('h'));
    const iris = hexVersHsl(a.iris) ? a.iris : choisir(IRIS, g('i'));

    const fiche = {
      id, nom: def.nom, version: VERSION, age, silhouette, coiffure, accessoires, niveau, taille,
      forme: sil.forme,
      proportions: {
        tete,
        yeux: Math.max(REGLES.yeuxMin, base.yeux * (1 + (exag - 1) * 0.5)),
        mains: Math.min(REGLES.mainsMax, Math.max(REGLES.mainsMin, 1.2 * sil.membres ** 0.3 * (1 + (exag - 1) * 0.5))),
        pieds: Math.max(REGLES.piedsMin, 1.2 * (age === 'enfant' ? 1.1 : 1)),
        torse: sil.torse.map((x, i) => i === 1 ? x : x * (1 + (exag - 1) * 0.3)),
        hanches: sil.hanches, epaules: sil.epaules, ventre: sil.ventre,
        membres: base.membres * sil.membres, jambes: base.jambes * (silhouette === 'grande' ? 1.12 : 1), voute: base.voute
      },
      palette: { peau, cheveux, iris, tenue, accent, bas: assombrir(tenue, 0.45), chaussures: assombrir(accent, 0.55) },
      voix: {
        genre,
        timbre: timbre === 'grave' || timbre === 'aigue' ? timbre : null,
        // Hauteur et débit de base : les enfants parlent plus haut, les seniors plus posément.
        hauteur: (timbre === 'grave' ? 0.88 : timbre === 'aigue' ? 1.12 : 1) * (age === 'enfant' ? 1.22 : age === 'ado' ? 1.06 : age === 'senior' ? 0.95 : 1),
        debit: age === 'enfant' ? 1.05 : age === 'senior' ? 0.92 : 1
      }
    };
    return { fiche, rapport: verifier(fiche, corrections) };
  }

  // Contrôle d'une fiche : chaque règle de la bible, avec son résultat.
  function verifier(fiche, corrections = []) {
    const p = fiche.proportions;
    const regles = [
      { regle: 'Tête agrandie (≥ ×' + REGLES.teteMin + ')', ok: p.tete >= REGLES.teteMin, detail: '×' + p.tete.toFixed(2) },
      { regle: 'Yeux expressifs (≥ ×' + REGLES.yeuxMin + ')', ok: p.yeux >= REGLES.yeuxMin, detail: '×' + p.yeux.toFixed(2) },
      { regle: 'Mains exagérées', ok: p.mains >= REGLES.mainsMin && p.mains <= REGLES.mainsMax, detail: '×' + p.mains.toFixed(2) },
      { regle: 'Chaussures stylisées', ok: p.pieds >= REGLES.piedsMin, detail: '×' + p.pieds.toFixed(2) },
      { regle: 'Silhouette reconnaissable', ok: !!SILHOUETTES[fiche.silhouette], detail: `${fiche.silhouette} (${fiche.forme})` },
      { regle: 'Âge apparent défini', ok: !!AGES[fiche.age], detail: fiche.age },
      { regle: 'Coiffure de la bible', ok: !!COIFFURES[fiche.coiffure], detail: fiche.coiffure },
      { regle: 'Accessoires de la bible', ok: fiche.accessoires.every(x => ACCESSOIRES[x]), detail: fiche.accessoires.join(', ') || 'aucun' },
      { regle: 'Tenue dans la gamme de couleurs', ok: dansGamme(fiche.palette.tenue), detail: fiche.palette.tenue },
      { regle: 'Voix définie', ok: !!fiche.voix && ['homme', 'femme', 'neutre'].includes(fiche.voix.genre), detail: fiche.voix ? fiche.voix.genre + (fiche.voix.timbre ? ', ' + fiche.voix.timbre : '') : '—' },
      { regle: 'Taille plausible', ok: fiche.taille >= REGLES.tailleMin && fiche.taille <= REGLES.tailleMax, detail: fiche.taille.toFixed(2) + ' m' }
    ];
    return { conforme: regles.every(r => r.ok), regles, corrections };
  }

  // Tolérance de 0,01 : l'arrondi des couleurs à 8 bits décale légèrement saturation et luminosité.
  function dansGamme(hex) {
    const hsl = hexVersHsl(hex), e = 0.01;
    return !!hsl && hsl[1] >= SATURATION[0] - e && hsl[1] <= SATURATION[1] + e && hsl[2] >= LUMINOSITE[0] - e && hsl[2] <= LUMINOSITE[1] + e;
  }

  return {
    VERSION, AGES, SILHOUETTES, PEAUX, CHEVEUX, IRIS, TENUES, COIFFURES, ACCESSOIRES, MATERIAUX, REGLES,
    normaliser, verifier, harmoniser, complementaire, hexVersHsl, hslVersHex, dansGamme
  };
});
