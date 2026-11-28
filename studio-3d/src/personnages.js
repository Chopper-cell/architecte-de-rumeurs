/*
 * Département character design : construction des personnages cartoon 3D.
 * Chaque personnage est bâti à partir d'une fiche normalisée par la bible graphique (bible.js) :
 * corps entier modélisé (tête, visage, cou, torse, bras, mains à doigts, jambes, chaussures,
 * vêtements, cheveux, accessoires), matériaux toon et contours encrés.
 *
 * Rig cartoon : articulations du corps, sourcils, paupières, regard, bouche déformable par
 * blend shapes (morph targets), joues, doigts, squash and stretch et éléments secondaires
 * (cheveux, écharpe, cravate) pour le follow-through.
 */
(function (racine) {
  'use strict';

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function hash(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }

  // ---------- Outils de rendu cartoon partagés (personnages et décors) ----------

  function creerOutils(THREE) {
    // Paliers d'ombrage. Three.js lit ce dégradé avec (N·L)·0,5 + 0,5 : la moitié gauche
    // correspond aux faces opposées à la lumière, qui restent dans l'ombre.
    const paliers = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 120, 120, 120, 255, 215, 215, 215, 255]), 4, 1, THREE.RGBAFormat);
    paliers.minFilter = paliers.magFilter = THREE.NearestFilter;
    paliers.generateMipmaps = false;
    paliers.needsUpdate = true;

    const cache = new Map();
    function toon(couleur) {
      const cle = String(couleur);
      if (!cache.has(cle)) cache.set(cle, new THREE.MeshToonMaterial({ color: couleur, gradientMap: paliers }));
      return cache.get(cle);
    }

    const couleurEncre = new THREE.Color('#1d1424');
    // Contour par coque inversée gonflée le long des normales (épaisseur en unités locales).
    function materiauContour(epaisseur) {
      return new THREE.ShaderMaterial({
        uniforms: { epaisseur: { value: epaisseur }, couleur: { value: couleurEncre } },
        vertexShader: `uniform float epaisseur;
          void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(normal) * epaisseur, 1.0); }`,
        fragmentShader: `uniform vec3 couleur; void main() { gl_FragColor = vec4(couleur, 1.0); }`,
        side: THREE.BackSide
      });
    }
    const contours = new Map();
    const contourBoite = new THREE.MeshBasicMaterial({ color: couleurEncre, side: THREE.BackSide });

    // Encre tous les volumes toon d'un objet. Les boîtes (normales par face) sont encrées
    // par une copie agrandie, pour éviter les trous aux arêtes.
    function encrer(objet, epaisseur = 0.011) {
      if (!contours.has(epaisseur)) contours.set(epaisseur, materiauContour(epaisseur));
      const liste = [];
      objet.traverse(o => {
        if (o.isMesh && o.material && o.material.isMeshToonMaterial && o.userData.contour !== false && !o.userData.encrePosee &&
            o.geometry.type !== 'PlaneGeometry') liste.push(o);
      });
      for (const m of liste) {
        let c;
        if (m.geometry.type === 'BoxGeometry') {
          const p = m.geometry.parameters;
          c = new THREE.Mesh(m.geometry, contourBoite);
          c.scale.set(1 + 2 * epaisseur / p.width, 1 + 2 * epaisseur / p.height, 1 + 2 * epaisseur / p.depth);
        } else {
          c = new THREE.Mesh(m.geometry, contours.get(epaisseur));
        }
        c.userData.contour = false;
        c.userData.encre = true;
        m.userData.encrePosee = true;
        c.castShadow = false;
        m.add(c);
      }
    }

    return { toon, encrer, paliers };
  }

  // ---------- Bouche à blend shapes ----------

  // Formes de bouche (morph targets) : chaque forme est une position absolue des sommets.
  const FORMES_BOUCHE = ['ouvert', 'sourire', 'triste', 'o', 'large'];

  function geometrieBouche(THREE) {
    const R = 0.042;
    const g = new THREE.SphereGeometry(R, 28, 14);
    const pos = g.attributes.position;
    // Forme de repos : ellipse fine et plate.
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i), pos.getY(i) * 0.22, pos.getZ(i) * 0.35);
    const base = Float32Array.from(pos.array);
    const cible = f => {
      const a = new Float32Array(base.length);
      for (let i = 0; i < base.length; i += 3) {
        const [x, y, z] = f(base[i], base[i + 1], base[i + 2], (base[i] / R) ** 2);
        a[i] = x; a[i + 1] = y; a[i + 2] = z;
      }
      return new THREE.Float32BufferAttribute(a, 3);
    };
    g.morphAttributes.position = [
      cible((x, y, z) => [x * 0.92, y * 3.6 - 0.006, z]),                       // ouvert
      cible((x, y, z, k) => [x * 1.25, y * 1.3 + k * 0.026 - 0.004, z]),        // sourire : coins relevés
      cible((x, y, z, k) => [x * 0.85, y * 1.1 - k * 0.022 + 0.006, z]),        // triste : coins tombants
      cible((x, y, z) => [x * 0.5, y * 3.0, z * 1.1]),                          // o
      cible((x, y, z, k) => [x * 1.4, y * 2.0 - k * 0.008, z])                  // large (cri, colère)
    ];
    g.computeVertexNormals();
    return g;
  }

  // ---------- Expressions (bible : expressions faciales) ----------
  // sourcils : rot (inclinaison, + = froncé), haut (hauteur) ; paupiere : 0 ouvert, 1 fermé, < 0 écarquillé ;
  // bouche : poids des blend shapes ; joues : gonflement ; rougeur : opacité des pommettes ; pupille : taille.
  const EXPRESSIONS = {
    neutre:     { rot: 0, haut: 0, paupiere: 0.12, bouche: {}, joues: 0, rougeur: 0.25, pupille: 1 },
    joie:       { rot: -0.05, haut: 0.012, paupiere: 0.3, bouche: { sourire: 1 }, joues: 1, rougeur: 0.6, pupille: 1.05 },
    colere:     { rot: 0.55, haut: -0.018, paupiere: 0.38, bouche: { large: 0.7, triste: 0.45 }, joues: 0.2, rougeur: 0.7, pupille: 0.85 },
    tristesse:  { rot: -0.5, haut: 0.006, paupiere: 0.45, bouche: { triste: 1 }, joues: 0, rougeur: 0.15, pupille: 1.1 },
    surprise:   { rot: 0, haut: 0.022, paupiere: -0.45, bouche: { o: 1 }, joues: 0, rougeur: 0.3, pupille: 0.85, yeux: 1.12 },
    peur:       { rot: -0.35, haut: 0.018, paupiere: -0.35, bouche: { large: 0.5, triste: 0.7 }, joues: 0, rougeur: 0, pupille: 0.65, yeux: 1.08 },
    inquietude: { rot: -0.32, haut: 0.01, paupiere: 0.12, bouche: { triste: 0.55 }, joues: 0, rougeur: 0.2, pupille: 1 },
    chuchote:   { rot: -0.1, haut: 0.004, paupiere: 0.25, bouche: { o: 0.35 }, joues: 0, rougeur: 0.3, pupille: 1 },
    ironie:     { rot: 0.15, haut: 0, unSeul: 0.026, paupiere: 0.32, bouche: { sourire: 0.55 }, joues: 0.4, rougeur: 0.3, pupille: 1 },
    calme:      { rot: 0, haut: 0.004, paupiere: 0.28, bouche: { sourire: 0.35 }, joues: 0.3, rougeur: 0.3, pupille: 1 }
  };

  // Positions de mains : courbure des doigts (0 tendu, 1,6 replié) et du pouce.
  const MAINS = {
    repos:   { doigts: [0.35, 0.45, 0.55], pouce: 0.3 },
    ouverte: { doigts: [0, 0, 0.05], pouce: -0.2 },
    poing:   { doigts: [1.6, 1.6, 1.6], pouce: 0.9 },
    pointe:  { doigts: [0, 1.6, 1.6], pouce: 0.8 },
    tenir:   { doigts: [0.9, 0.95, 1.0], pouce: 0.5 }
  };

  // ---------- Construction ----------

  function construire(THREE, outils, fiche) {
    const p = fiche.proportions, pal = fiche.palette;
    const g = k => hash(fiche.id + k);
    const toon = outils.toon;

    const forme = (geo, couleur) => { const m = new THREE.Mesh(geo, toon(couleur)); m.castShadow = true; m.receiveShadow = true; return m; };
    const capsule = (r, l, couleur) => forme(new THREE.CapsuleGeometry(r, l, 8, 16), couleur);
    const boule = (r, couleur, seg = 20) => forme(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), couleur);
    const tore = (r, tube, couleur) => forme(new THREE.TorusGeometry(r, tube, 10, 28), couleur);
    const detail = m => { m.userData.contour = false; m.userData.detail = true; m.castShadow = false; return m; };
    const basique = (geo, couleur, extra = {}) => detail(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: couleur, ...extra })));
    const groupe = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    const secondaires = [];
    const secondaire = (objet, amplitude, axe = 'x') => { secondaires.push({ objet, amplitude, axe, base: objet.rotation.clone() }); return objet; };

    const racineP = new THREE.Group();

    // --- Jambes et bassin ---
    const lJ = p.jambes, mb = p.membres;
    const hauteurBassin = 0.9 * lJ + 0.05;
    const bassin = groupe(racineP, 0, hauteurBassin, 0);
    const hanches = capsule(0.17 * p.hanches, 0.12, pal.bas); hanches.rotation.z = Math.PI / 2; bassin.add(hanches);
    const ceinture = detail(tore(0.17 * p.hanches * 1.02, 0.025, pal.accent)); ceinture.rotation.x = Math.PI / 2; ceinture.position.y = 0.06; ceinture.scale.set(1.05, 0.75, 1); bassin.add(ceinture);

    function jambe(cote) {
      const hanche = groupe(bassin, cote * 0.1 * p.hanches, -0.04, 0);
      const cuisse = capsule(0.085 * mb, 0.28 * lJ, pal.bas); cuisse.position.y = -0.22 * lJ; hanche.add(cuisse);
      const genou = groupe(hanche, 0, -0.45 * lJ, 0);
      const tibia = capsule(0.072 * mb, 0.27 * lJ, pal.bas); tibia.position.y = -0.2 * lJ; genou.add(tibia);
      // Chaussure stylisée : empeigne arrondie + semelle épaisse.
      const pied = groupe(genou, 0, -0.43 * lJ, 0.05);
      pied.scale.setScalar(p.pieds);
      const empeigne = capsule(0.062, 0.15, pal.chaussures); empeigne.rotation.x = Math.PI / 2; empeigne.position.set(0, 0.02, 0.03); empeigne.scale.set(1.15, 1, 0.9); pied.add(empeigne);
      const semelle = capsule(0.064, 0.17, '#f2ece0'); semelle.rotation.x = Math.PI / 2; semelle.position.set(0, -0.025, 0.03); semelle.scale.set(1.2, 1, 0.35); pied.add(semelle);
      return { hanche, genou };
    }
    const jambeG = jambe(1), jambeD = jambe(-1);

    // --- Buste ---
    const T = p.torse;
    const buste = groupe(bassin, 0, 0.05, 0);
    const torse = capsule(0.21, 0.3, pal.tenue); torse.position.y = 0.28 * T[1]; torse.scale.set(T[0], T[1], T[2]); buste.add(torse);
    if (p.ventre > 0) { const ventre = boule(0.21, pal.tenue, 24); ventre.position.set(0, 0.17, 0.05 + p.ventre); ventre.scale.set(T[0] * 0.9, 0.9, T[2] * 0.75); buste.add(ventre); }
    const col = detail(tore(0.085, 0.024, pal.accent)); col.rotation.x = Math.PI / 2; col.position.y = 0.56 * T[1]; buste.add(col);
    for (let i = 0; i < 2; i++) {
      const bouton = basique(new THREE.SphereGeometry(0.014, 8, 6), pal.accent);
      bouton.position.set(0, (0.42 - i * 0.14) * T[1], 0.2 * T[2] + 0.005 + (p.ventre && i ? p.ventre : 0));
      buste.add(bouton);
    }

    const cou = groupe(buste, 0, 0.58 * T[1], 0);
    const nuque = capsule(0.055, 0.03, pal.peau); nuque.position.y = 0.02; cou.add(nuque);

    // --- Tête ---
    const tete = groupe(cou, 0, 0.05, 0);
    tete.scale.setScalar(p.tete);
    const crane = boule(0.145, pal.peau, 32); crane.position.y = 0.1; crane.scale.set(1.04, 1.02, 1); tete.add(crane);
    const machoire = boule(0.12, pal.peau, 24); machoire.position.set(0, 0.045, 0.02); machoire.scale.set(1.02, 0.8, 0.95); tete.add(machoire);
    [-1, 1].forEach(c => { const o = boule(0.035, pal.peau, 14); o.position.set(c * 0.148, 0.09, 0); o.scale.set(0.5, 1, 0.8); tete.add(o); });

    // Nez : trois formes possibles selon l'identité du personnage.
    const typeNez = ['bouton', 'pointu', 'patate'][Math.floor(g('n') * 3)];
    const nez = typeNez === 'pointu' ? forme(new THREE.ConeGeometry(0.02, 0.06, 14), pal.peau) : boule(typeNez === 'patate' ? 0.03 : 0.021, pal.peau, 14);
    if (typeNez === 'pointu') nez.rotation.x = Math.PI / 2;
    nez.position.set(0, 0.075, 0.148); tete.add(nez);

    // Joues (volume) et pommettes rosées.
    const joues = [-1, 1].map(c => { const j = boule(0.045, pal.peau, 16); j.position.set(c * 0.075, 0.055, 0.085); tete.add(j); return j; });
    const rougeurs = [-1, 1].map(c => {
      const r = basique(new THREE.SphereGeometry(0.026, 14, 10), '#ff6f7d', { transparent: true, opacity: 0.25, depthWrite: false });
      r.position.set(c * 0.09, 0.062, 0.118); r.scale.set(1, 0.6, 0.35); tete.add(r); return r;
    });

    // Yeux : blanc, iris, pupille, reflets ; paupière supérieure en couleur de peau.
    const tY = p.yeux;
    const yeux = [], iris = [], pupilles = [], paupieres = [];
    for (const c of [-1, 1]) {
      const oeil = groupe(tete, c * 0.054, 0.125, 0.108);
      oeil.scale.set(0.9 * tY, 1.1 * tY, 0.7 * tY);
      const blanc = boule(0.038, '#ece7dc', 20); blanc.userData.contour = false; oeil.add(blanc);
      const visee = groupe(oeil, 0, 0, 0);
      const disque = detail(new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), toon(pal.iris)));
      disque.position.z = 0.026; disque.scale.set(1, 1, 0.5); visee.add(disque);
      const pupille = basique(new THREE.SphereGeometry(0.013, 12, 8), '#0d0a12'); pupille.position.z = 0.011; disque.add(pupille);
      for (const [x, y, r] of [[0.009, 0.01, 0.0065], [-0.007, -0.008, 0.0032]]) {
        const reflet = basique(new THREE.SphereGeometry(r, 8, 6), '#ffffff'); reflet.position.set(x, y, 0.017); disque.add(reflet);
      }
      const paupiere = detail(new THREE.Mesh(new THREE.SphereGeometry(0.041, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(pal.peau)));
      paupiere.material = toon(pal.peau);
      oeil.add(paupiere);
      yeux.push(oeil); iris.push(visee); pupilles.push(pupille); paupieres.push(paupiere);
    }
    const sourcils = [];
    for (const c of [-1, 1]) {
      const s = groupe(tete, c * 0.056, 0.125 + 0.052 * tY, 0.128);
      const trait = detail(capsule(0.01, 0.046, pal.cheveux)); trait.rotation.z = Math.PI / 2; s.add(trait);
      s.userData.cote = c; s.userData.base = s.position.y;
      sourcils.push(s);
    }
    const bouche = basique(geometrieBouche(THREE), '#4a1420');
    bouche.position.set(0, 0.03, 0.133);
    tete.add(bouche);

    // --- Cheveux ---
    const H = pal.cheveux;
    const calotte = () => {
      const c = forme(new THREE.SphereGeometry(0.157, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), H);
      c.position.set(0, 0.115, -0.025); c.rotation.x = -0.62; c.scale.set(1.05, 1.08, 1.06); tete.add(c); return c;
    };
    switch (fiche.coiffure) {
      case 'herissee': {
        calotte();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 1.4 - Math.PI * 0.7;
          const pointe = forme(new THREE.ConeGeometry(0.04, 0.11, 10), H);
          pointe.position.set(Math.sin(a) * 0.09, 0.25, Math.cos(a) * 0.05 - 0.04); pointe.rotation.set(-0.3 + Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.6);
          tete.add(secondaire(pointe, 0.12));
        }
        break;
      }
      case 'couettes': {
        calotte();
        for (const c of [-1, 1]) {
          const attache = groupe(tete, c * 0.15, 0.12, -0.05);
          const couette = boule(0.062, H, 18); couette.position.set(c * 0.03, -0.06, 0); couette.scale.set(0.9, 1.35, 0.9); attache.add(couette);
          const elastique = detail(tore(0.025, 0.01, pal.accent)); elastique.rotation.z = Math.PI / 2; attache.add(elastique);
          secondaire(attache, 0.5, 'x');
        }
        break;
      }
      case 'chignon': {
        calotte();
        const chignon = boule(0.07, H, 18); chignon.position.set(0, 0.26, -0.07); tete.add(secondaire(chignon, 0.15));
        break;
      }
      case 'longue': {
        calotte();
        const attache = groupe(tete, 0, 0.13, -0.09);
        const masse = capsule(0.12, 0.16, H); masse.position.y = -0.12; masse.scale.set(1.25, 1, 0.6); attache.add(masse);
        secondaire(attache, 0.35);
        break;
      }
      case 'frange': {
        calotte();
        const frange = capsule(0.04, 0.17, H); frange.rotation.z = Math.PI / 2; frange.position.set(0, 0.23, 0.11); frange.scale.set(1, 1, 0.7); tete.add(secondaire(frange, 0.08));
        break;
      }
      case 'bouclee': {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const boucle = boule(0.055, H, 14);
          boucle.position.set(Math.cos(a) * 0.12, 0.2 + Math.sin(a * 2) * 0.02, Math.sin(a) * 0.1 - 0.03);
          tete.add(boucle);
        }
        const sommet = boule(0.11, H, 20); sommet.position.set(0, 0.24, -0.03); tete.add(sommet);
        break;
      }
      case 'chauve': {
        for (const c of [-1, 1]) { const touffe = boule(0.05, H, 14); touffe.position.set(c * 0.135, 0.15, -0.04); touffe.scale.set(0.6, 1, 1.2); tete.add(touffe); }
        break;
      }
      default: {
        calotte();
        const meche = forme(new THREE.ConeGeometry(0.035, 0.09, 10), H); meche.position.set(0.02, 0.27, 0); meche.rotation.set(-0.5, 0, -0.4);
        tete.add(secondaire(meche, 0.25));
      }
    }

    // --- Bras et mains à doigts ---
    function bras(cote) {
      const epaule = groupe(buste, cote * 0.27 * p.epaules * T[0] / 1.2, 0.5 * T[1], 0);
      const moignon = boule(0.075 * mb, pal.tenue, 16); epaule.add(moignon);
      const haut = capsule(0.065 * mb, 0.19, pal.tenue); haut.position.y = -0.14; epaule.add(haut);
      const coude = groupe(epaule, 0, -0.3, 0);
      const manchette = detail(tore(0.06 * mb, 0.016, pal.accent)); manchette.rotation.x = Math.PI / 2; manchette.position.y = 0.0; coude.add(manchette);
      const avant = capsule(0.055 * mb, 0.17, pal.peau); avant.position.y = -0.12; coude.add(avant);
      const main = groupe(coude, 0, -0.27, 0);
      main.scale.setScalar(p.mains);
      const paume = boule(0.055, pal.peau, 16); paume.scale.set(0.75, 0.9, 1); main.add(paume);
      // Trois doigts + pouce (convention cartoon), articulés vers la paume (côté intérieur).
      const doigts = [0.032, 0, -0.032].map((z, i) => {
        const d = groupe(main, -cote * 0.005, -0.04, z);
        const phalange = capsule(0.017, 0.035 - i * 0.004, pal.peau); phalange.position.y = -0.026; d.add(phalange);
        return d;
      });
      const pouce = groupe(main, -cote * 0.03, -0.005, 0.04);
      pouce.rotation.x = 0.5;
      const phalangePouce = capsule(0.017, 0.03, pal.peau); phalangePouce.position.y = -0.022; pouce.add(phalangePouce);
      return { epaule, coude, main, doigts, pouce, cote };
    }
    const brasG = bras(1), brasD = bras(-1); // gauche du personnage = +x (il regarde vers +z)

    // --- Accessoires ---
    const A = new Set(fiche.accessoires);
    if (A.has('lunettes')) {
      for (const c of [-1, 1]) {
        const monture = detail(tore(0.045 * tY, 0.007, '#2a2133')); monture.position.set(c * 0.056, 0.125, 0.145); tete.add(monture);
      }
      const pont = detail(capsule(0.006, 0.02, '#2a2133')); pont.rotation.z = Math.PI / 2; pont.position.set(0, 0.13, 0.15); tete.add(pont);
    }
    if (A.has('chapeau')) {
      const chapeau = groupe(tete, 0, 0.25, -0.01);
      chapeau.rotation.x = -0.12;
      const bord = forme(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 32), pal.accent); chapeau.add(bord);
      const calot = forme(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 28), pal.accent); calot.position.y = 0.075; chapeau.add(calot);
      const ruban = detail(new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 28, 1, true), toon(pal.tenue))); ruban.position.y = 0.025; chapeau.add(ruban);
    }
    if (A.has('casquette')) {
      const casquette = groupe(tete, 0, 0.2, 0);
      const dome = forme(new THREE.SphereGeometry(0.16, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), pal.accent); casquette.add(dome);
      const visiere = forme(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 24, 1, false, -Math.PI / 2, Math.PI), pal.accent);
      visiere.position.set(0, 0, 0.12); casquette.add(visiere);
    }
    if (A.has('echarpe')) {
      const tour = tore(0.11, 0.055, pal.accent); tour.rotation.x = Math.PI / 2; tour.position.y = 0.55 * T[1]; tour.scale.set(T[0] / 1.1, T[2] / 0.8, 1); buste.add(tour);
      const pan = groupe(buste, 0.07, 0.52 * T[1], 0.21 * T[2] + 0.05);
      const tissu = capsule(0.035, 0.18, pal.accent); tissu.position.y = -0.12; tissu.scale.set(1.2, 1, 0.5); pan.add(tissu);
      secondaire(pan, 0.45);
    }
    if (A.has('tablier')) {
      const tablier = forme(new THREE.BoxGeometry(0.34 * T[0], 0.5, 0.02), '#f4efe6');
      tablier.position.set(0, 0.18, 0.2 * T[2] + 0.03 + p.ventre); buste.add(tablier);
      const poche = forme(new THREE.BoxGeometry(0.16, 0.08, 0.01), pal.accent); poche.position.set(0, -0.06, 0.016); tablier.add(poche);
    }
    if (A.has('cravate')) {
      const attache = groupe(buste, 0, 0.53 * T[1], 0.2 * T[2] + 0.02);
      const noeud = boule(0.024, pal.accent, 12); attache.add(noeud);
      const lame = forme(new THREE.ConeGeometry(0.035, 0.26, 4), pal.accent); lame.rotation.set(Math.PI, Math.PI / 4, 0); lame.scale.set(1, 1, 0.3); lame.position.y = -0.15; attache.add(lame);
      secondaire(attache, 0.3);
    }
    if (A.has('noeud')) {
      for (const c of [-1, 1]) {
        const aile = forme(new THREE.ConeGeometry(0.03, 0.06, 4), pal.accent); aile.rotation.z = c * Math.PI / 2; aile.position.set(c * 0.035, 0.55 * T[1], 0.2 * T[2] + 0.02); aile.scale.set(1, 1, 0.4);
        buste.add(aile);
      }
    }

    // Trait plus fin sur le visage (la tête est agrandie, son épaisseur aussi) puis sur le corps.
    outils.encrer(tete, 0.0065 / Math.sqrt(p.tete));
    outils.encrer(racineP, 0.011);

    // Hauteur naturelle → échelle pour obtenir la taille demandée.
    racineP.updateMatrixWorld(true);
    const boite = new THREE.Box3().setFromObject(racineP);
    const hauteurNaturelle = boite.max.y - Math.min(0, boite.min.y);
    const echelle = fiche.taille / hauteurNaturelle;
    racineP.scale.setScalar(echelle);

    const ancreYeux = groupe(tete, 0, 0.125, 0.1);

    const rig = {
      fiche, racine: racineP, echelle, hauteurBassin, bassin, buste, cou, tete, bouche, yeux, iris, pupilles, paupieres, sourcils,
      joues, rougeurs, brasG, brasD, jambeG, jambeD, secondaires, ancreYeux,
      posture: { buste: fiche.proportions.voute, tete: -fiche.proportions.voute * 0.8 }
    };
    reinitialiser(rig);
    return rig;
  }

  // ---------- Contrôles du rig ----------

  function reinitialiser(r) {
    for (const o of [r.bassin, r.buste, r.cou, r.tete, r.brasG.epaule, r.brasG.coude, r.brasD.epaule, r.brasD.coude,
                     r.jambeG.hanche, r.jambeG.genou, r.jambeD.hanche, r.jambeD.genou]) o.rotation.set(0, 0, 0);
    r.buste.rotation.x = r.posture.buste;
    r.tete.rotation.x = r.posture.tete;
    r.bassin.position.set(0, r.hauteurBassin, 0);
    r.racine.scale.setScalar(r.echelle);
    r.tete.scale.setScalar(r.fiche.proportions.tete);
    r.bouche.morphTargetInfluences.fill(0);
    r.yeux.forEach(o => o.userData.facteur = 1);
    r.paupiereCourante = 0.12;
    r.iris.forEach(v => v.position.set(0, 0, 0));
    r.pupilles.forEach(pu => pu.scale.setScalar(1));
    r.sourcils.forEach(s => { s.rotation.set(0, 0, 0); s.position.y = s.userData.base; });
    r.joues.forEach(j => j.scale.setScalar(1));
    r.rougeurs.forEach(x => { x.material.opacity = 0.25; });
    r.secondaires.forEach(s => s.objet.rotation.copy(s.base));
    for (const b of [r.brasG, r.brasD]) mains(r, b === r.brasG ? 'G' : 'D', 'repos', 1);
    appliquerPaupieres(r);
  }

  function appliquerPaupieres(r) {
    const p = r.paupiereCourante;
    // Rotation de la demi-sphère : -1,3 rad = œil ouvert, -1,6 = écarquillé, +1,55 = fermé.
    const angle = p < 0 ? lerp(-1.3, -1.6, -p) : lerp(-1.3, 1.55, p);
    r.paupieres.forEach(pa => { pa.rotation.x = angle; });
    r.yeux.forEach(o => { const f = o.userData.facteur || 1; o.scale.set(0.9 * r.fiche.proportions.yeux * f, 1.1 * r.fiche.proportions.yeux * f, 0.7 * r.fiche.proportions.yeux * f); });
  }

  // Expression faciale complète (poids w entre 0 et 1, au-delà = exagération).
  function expression(r, emotion, w) {
    const e = EXPRESSIONS[emotion] || EXPRESSIONS.neutre;
    if (w <= 0) return;
    for (const s of r.sourcils) {
      const c = s.userData.cote;
      s.rotation.z = lerp(s.rotation.z, c * e.rot, w);
      s.position.y = lerp(s.position.y, s.userData.base + e.haut + (e.unSeul && c > 0 ? e.unSeul : 0), w);
    }
    r.paupiereCourante = lerp(r.paupiereCourante, e.paupiere, w);
    FORMES_BOUCHE.forEach((nom, i) => {
      r.bouche.morphTargetInfluences[i] = lerp(r.bouche.morphTargetInfluences[i], e.bouche[nom] || 0, w);
    });
    r.joues.forEach(j => j.scale.set(1 + e.joues * 0.12 * w, 1 + e.joues * 0.22 * w, 1));
    r.rougeurs.forEach(x => { x.material.opacity = lerp(x.material.opacity, e.rougeur, w); });
    r.pupilles.forEach(pu => pu.scale.setScalar(lerp(pu.scale.x, e.pupille, w)));
    r.yeux.forEach(o => { o.userData.facteur = lerp(o.userData.facteur || 1, e.yeux || 1, w); });
    appliquerPaupieres(r);
  }

  // Ouverture de bouche pendant la parole (0 à 1), combinée à la forme d'expression.
  function parler(r, ouverture) {
    const i = FORMES_BOUCHE.indexOf('ouvert');
    r.bouche.morphTargetInfluences[i] = clamp(Math.max(r.bouche.morphTargetInfluences[i], ouverture), 0, 1.2);
  }

  function cligner(r, k) {
    r.paupiereCourante = lerp(r.paupiereCourante, 1, k);
    appliquerPaupieres(r);
  }

  // Direction du regard dans le repère de l'œil (x, y entre -1 et 1).
  function regard(r, x, y) {
    r.iris.forEach(v => v.position.set(clamp(x, -1, 1) * 0.011, clamp(y, -1, 1) * 0.009, 0));
  }

  function mains(r, cote, pose, w = 1) {
    const b = cote === 'G' ? r.brasG : r.brasD;
    const m = MAINS[pose] || MAINS.repos;
    b.doigts.forEach((d, i) => { d.rotation.z = lerp(d.rotation.z, -b.cote * m.doigts[i], w); });
    b.pouce.rotation.z = lerp(b.pouce.rotation.z, -b.cote * m.pouce, w);
  }

  // Squash and stretch à volume constant (s > 0 : étirement, s < 0 : écrasement).
  function squash(r, s) {
    const k = clamp(1 + s, 0.6, 1.5);
    const l = 1 / Math.sqrt(k);
    r.racine.scale.set(r.echelle * l, r.echelle * k, r.echelle * l);
  }

  // Follow-through / overlapping action des éléments souples (cheveux, écharpe, cravate).
  function balancer(r, ax, az = 0) {
    for (const s of r.secondaires) {
      s.objet.rotation.x = s.base.x + ax * s.amplitude * 2;
      s.objet.rotation.z = s.base.z + az * s.amplitude * 2;
    }
  }

  // Applique une pose partielle avec un poids (0 = rien, 1 = pose complète, > 1 = dépassement).
  // « hauteur » est exprimée pour un bassin de référence à 0,95 m ; mainG / mainD sont des positions de main.
  function appliquerPose(r, pose, w) {
    if (w === 0) return;
    const cibles = {
      bassin: r.bassin, buste: r.buste, cou: r.cou, tete: r.tete,
      epauleG: r.brasG.epaule, coudeG: r.brasG.coude, epauleD: r.brasD.epaule, coudeD: r.brasD.coude,
      hancheG: r.jambeG.hanche, genouG: r.jambeG.genou, hancheD: r.jambeD.hanche, genouD: r.jambeD.genou
    };
    for (const cle in pose) {
      const v = pose[cle];
      if (cle === 'hauteur') { r.bassin.position.y = lerp(r.bassin.position.y, r.hauteurBassin + (v - 0.95), w); continue; }
      if (cle === 'mainG' || cle === 'mainD') { mains(r, cle[4], v, clamp(w, 0, 1)); continue; }
      const o = cibles[cle];
      if (!o || !Array.isArray(v)) continue;
      o.rotation.x = lerp(o.rotation.x, v[0], w);
      o.rotation.y = lerp(o.rotation.y, v[1], w);
      o.rotation.z = lerp(o.rotation.z, v[2], w);
    }
  }

  // Hauteur des yeux dans le monde (pour cadrer la caméra et placer les lumières).
  const tmp = { v: null };
  function hauteurYeux(THREE, r) {
    if (!tmp.v) tmp.v = new THREE.Vector3();
    r.ancreYeux.getWorldPosition(tmp.v);
    return tmp.v.y;
  }

  // Audit de conformité : chaque volume du personnage doit utiliser un matériau cartoon.
  function audit(r) {
    let total = 0, cartoon = 0;
    const nonConformes = [];
    r.racine.traverse(o => {
      if (!o.isMesh || o.userData.encre) return;
      total++;
      const m = o.material;
      if (m.isMeshToonMaterial || (o.userData.detail && m.isMeshBasicMaterial)) cartoon++;
      else nonConformes.push(o.geometry.type + ' / ' + m.type);
    });
    const encre = (() => { let n = 0; r.racine.traverse(o => { if (o.userData.encre) n++; }); return n; })();
    return { total, cartoon, ratio: total ? cartoon / total : 0, contours: encre, nonConformes };
  }

  racine.Personnages = {
    creerOutils, construire, reinitialiser, expression, parler, cligner, regard, mains, squash, balancer,
    appliquerPose, hauteurYeux, audit, EXPRESSIONS, MAINS, FORMES_BOUCHE
  };
})(typeof self !== 'undefined' ? self : this);
