/*
 * Plateau 3D (Three.js r159, build classique « three.min.js »).
 * Évalue le plan de tournage à l'instant t : décor, personnages articulés,
 * animations, éclairage, météo et caméra, puis compose l'image finale
 * (sous-titres, cartons, bandes cinéma, fondus) dans un canvas 2D enregistrable.
 */
(function (racine) {
  'use strict';

  const D = racine.Director;

  // ---------- Utilitaires ----------

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lisser = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  // Poids d'un geste : montée et descente douces.
  function enveloppe(t, debut, fin, montee = 0.35) {
    if (t < debut || t > fin) return 0;
    const m = Math.min(montee, (fin - debut) / 2);
    return lisser(Math.min((t - debut) / m, (fin - t) / m, 1));
  }

  function hash(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }

  // Bruit pseudo-aléatoire déterministe (pour les éclairs et la bouche).
  function bruit(x) { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  // Hauteur de repos des sourcils dans le repère de la tête.
  const BASE_SOURCIL = 0.178;

  const PEAUX = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0673f'];
  const CHEVEUX = ['#2b1b10', '#5a3825', '#a55728', '#1c1c1c', '#d6b370', '#7a7a7a'];
  const TENUES = ['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085', '#7f8c8d'];

  // ---------- Éclairages ----------

  const PRESETS = {
    jour:           { ciel: '#9cc9f0', brume: '#c7dcef', densite: 0.012, hemiCiel: '#cfe6ff', hemiSol: '#7a6a4f', hemi: 1.1,
                      soleil: '#fff3d6', intensite: 2.6, dir: [6, 10, 4], expo: 1.0, lampes: 0, eclairs: false },
    aube:           { ciel: '#f2b8a0', brume: '#e8c2b0', densite: 0.02, hemiCiel: '#ffd7c2', hemiSol: '#5c4a5a', hemi: 0.8,
                      soleil: '#ffb07a', intensite: 1.8, dir: [-9, 3, 2], expo: 1.0, lampes: 0.4, eclairs: false },
    crepuscule:     { ciel: '#e0795a', brume: '#a85a5a', densite: 0.02, hemiCiel: '#ff9e6e', hemiSol: '#3b2a3d', hemi: 0.7,
                      soleil: '#ff8040', intensite: 2.0, dir: [9, 2.5, -3], expo: 1.05, lampes: 1.2, eclairs: false },
    nuit:           { ciel: '#0b1430', brume: '#101a35', densite: 0.03, hemiCiel: '#3a4f8a', hemiSol: '#0a0a12', hemi: 0.65,
                      soleil: '#9fb6ff', intensite: 0.7, dir: [-4, 8, -5], expo: 1.3, lampes: 2.4, eclairs: false },
    interieur:      { ciel: '#d9cbb5', brume: '#d9cbb5', densite: 0.004, hemiCiel: '#fff1dc', hemiSol: '#6b5b4b', hemi: 1.0,
                      soleil: '#fff0d0', intensite: 1.6, dir: [5, 9, 6], expo: 1.0, lampes: 1.0, eclairs: false },
    interieur_nuit: { ciel: '#1b1712', brume: '#1b1712', densite: 0.01, hemiCiel: '#7d6c5a', hemiSol: '#3a2c20', hemi: 0.6,
                      soleil: '#8fa6d9', intensite: 0.35, dir: [5, 6, -4], expo: 1.15, lampes: 2.6, eclairs: false },
    tamise:         { ciel: '#2a1c14', brume: '#2a1c14', densite: 0.012, hemiCiel: '#b08a66', hemiSol: '#4a3526', hemi: 0.7,
                      soleil: '#ffb070', intensite: 0.5, dir: [3, 5, 5], expo: 1.0, lampes: 1.6, eclairs: false },
    orage:          { ciel: '#2c3440', brume: '#3a4350', densite: 0.035, hemiCiel: '#6d7c90', hemiSol: '#15181d', hemi: 0.55,
                      soleil: '#c8d4ff', intensite: 0.5, dir: [-3, 9, 3], expo: 1.1, lampes: 1.6, eclairs: true },
    neon:           { ciel: '#140a26', brume: '#1d0f33', densite: 0.03, hemiCiel: '#ff3cac', hemiSol: '#2b86c5', hemi: 0.7,
                      soleil: '#7b5cff', intensite: 0.8, dir: [4, 6, -5], expo: 1.2, lampes: 2.8, eclairs: false }
  };

  // Étalonnage et lumières de cinéma associés à chaque ambiance :
  // saturation, contraste, teinte des ombres / hautes lumières, bloom, rayons,
  // couleur de la lumière principale (cle) et du contre-jour (contre).
  const ETALONNAGES = {
    jour:           { sat: 1.08, contraste: 1.06, ombres: [-0.1, 0.05, 0.25], lumieres: [0.25, 0.12, -0.05], bloom: 0.35, seuil: 1.4, rayons: 0.35, cle: '#fff1dc', contre: '#cfe3ff', forceCle: 18, forceContre: 26 },
    aube:           { sat: 1.05, contraste: 1.04, ombres: [0.05, -0.02, 0.25], lumieres: [0.35, 0.15, 0.05], bloom: 0.55, seuil: 1.1, rayons: 0.9, cle: '#ffd2b0', contre: '#ffb07a', forceCle: 14, forceContre: 34 },
    crepuscule:     { sat: 1.15, contraste: 1.1, ombres: [-0.05, 0.05, 0.3], lumieres: [0.45, 0.18, -0.05], bloom: 0.6, seuil: 1.0, rayons: 1.1, cle: '#ffb487', contre: '#ff8040', forceCle: 14, forceContre: 40 },
    nuit:           { sat: 0.85, contraste: 1.12, ombres: [-0.08, 0.04, 0.35], lumieres: [0.3, 0.18, 0.0], bloom: 0.85, seuil: 0.8, rayons: 0.0, cle: '#a9c1ff', contre: '#7fa0ff', forceCle: 10, forceContre: 30 },
    interieur:      { sat: 1.0, contraste: 1.05, ombres: [0.0, 0.03, 0.12], lumieres: [0.2, 0.1, 0.0], bloom: 0.4, seuil: 1.3, rayons: 0.0, cle: '#fff0d8', contre: '#ffe2b8', forceCle: 14, forceContre: 18 },
    interieur_nuit: { sat: 0.88, contraste: 1.05, ombres: [-0.05, 0.03, 0.3], lumieres: [0.4, 0.2, 0.0], bloom: 0.8, seuil: 0.9, rayons: 0.0, cle: '#ffcf96', contre: '#8fa6d9', forceCle: 10, forceContre: 22 },
    tamise:         { sat: 0.85, contraste: 1.04, ombres: [-0.05, 0.06, 0.28], lumieres: [0.25, 0.16, 0.0], bloom: 0.8, seuil: 0.9, rayons: 0.0, cle: '#ffc58a', contre: '#6f8fd0', forceCle: 9, forceContre: 20 },
    orage:          { sat: 0.7, contraste: 1.08, ombres: [-0.05, 0.05, 0.3], lumieres: [0.05, 0.1, 0.2], bloom: 0.7, seuil: 0.9, rayons: 0.0, cle: '#c8d4ff', contre: '#a6b8ff', forceCle: 10, forceContre: 26 },
    neon:           { sat: 1.3, contraste: 1.12, ombres: [0.0, 0.1, 0.4], lumieres: [0.45, 0.0, 0.35], bloom: 1.1, seuil: 0.7, rayons: 0.0, cle: '#ff5cc8', contre: '#3cc8ff', forceCle: 14, forceContre: 40 }
  };

  function melangerPresets(a, b, k, C, ga, gb) {
    const couleur = (x, y) => new C(x).lerp(new C(y), k);
    const vec = (x, y) => new C(lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k));
    return {
      sat: lerp(ga.sat, gb.sat, k), contraste: lerp(ga.contraste, gb.contraste, k),
      ombres: vec(ga.ombres, gb.ombres), lumieres: vec(ga.lumieres, gb.lumieres),
      bloom: lerp(ga.bloom, gb.bloom, k), seuil: lerp(ga.seuil, gb.seuil, k), rayons: lerp(ga.rayons, gb.rayons, k),
      cle: couleur(ga.cle, gb.cle), contre: couleur(ga.contre, gb.contre),
      forceCle: lerp(ga.forceCle, gb.forceCle, k), forceContre: lerp(ga.forceContre, gb.forceContre, k),
      ciel: couleur(a.ciel, b.ciel), brume: couleur(a.brume, b.brume), densite: lerp(a.densite, b.densite, k),
      hemiCiel: couleur(a.hemiCiel, b.hemiCiel), hemiSol: couleur(a.hemiSol, b.hemiSol), hemi: lerp(a.hemi, b.hemi, k),
      soleil: couleur(a.soleil, b.soleil), intensite: lerp(a.intensite, b.intensite, k),
      dir: a.dir.map((v, i) => lerp(v, b.dir[i], k)), expo: lerp(a.expo, b.expo, k),
      lampes: lerp(a.lampes, b.lampes, k), eclairs: k > 0.5 ? b.eclairs : a.eclairs
    };
  }

  // ---------- Création ----------

  function creerPlateau(THREE, options) {
    const largeur = options.largeur || 1280;
    const hauteur = options.hauteur || 720;
    const sortie = options.canvas;
    const ctx = sortie.getContext('2d');

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(largeur, hauteur, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene3d = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, largeur / hauteur, 0.1, 200);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    scene3d.add(hemi);
    const soleil = new THREE.DirectionalLight(0xffffff, 2);
    soleil.castShadow = true;
    soleil.shadow.mapSize.set(2048, 2048);
    soleil.shadow.camera.left = -14; soleil.shadow.camera.right = 14;
    soleil.shadow.camera.top = 14; soleil.shadow.camera.bottom = -14;
    soleil.shadow.camera.near = 0.5; soleil.shadow.camera.far = 60;
    soleil.shadow.bias = -0.0004;
    scene3d.add(soleil);
    scene3d.add(soleil.target);
    // Lumière de « remplissage » qui suit la caméra pour garder les visages lisibles.
    const remplissage = new THREE.PointLight(0xffffff, 0, 12, 1.6);
    scene3d.add(remplissage);
    scene3d.fog = new THREE.FogExp2(0xffffff, 0.01);
    // Éclairage de plateau « trois points » : lumière principale et contre-jour qui suivent le cadre.
    const projecteurCle = new THREE.SpotLight(0xffffff, 0, 14, 0.5, 0.8, 1.6);
    const projecteurContre = new THREE.SpotLight(0xffffff, 0, 14, 0.3, 1, 1.6);
    for (const pr of [projecteurCle, projecteurContre]) { scene3d.add(pr); scene3d.add(pr.target); }

    const etat = {
      plan: null, decorCourant: -1, groupeDecor: null, lampes: [], personnages: new Map(),
      vitres: [], fenetres: [], sols: [], pluie: null, poussieres: null, brumes: null, dernierT: null,
      options: { sousTitres: true, cinemascope: true, nomsLocuteurs: true, vfx: true }
    };

    // ---------- Matériaux ----------
    const cacheMateriaux = new Map();
    function mat(couleur, rugosite = 0.85, extra = {}) {
      const cle = couleur + '|' + rugosite + '|' + JSON.stringify(extra);
      if (!cacheMateriaux.has(cle)) cacheMateriaux.set(cle, new THREE.MeshStandardMaterial({ color: couleur, roughness: rugosite, ...extra }));
      return cacheMateriaux.get(cle);
    }

    function boite(l, h, p, couleur, x, y, z, parent, ombre = true) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat(couleur));
      m.position.set(x, y, z);
      m.castShadow = ombre; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function cylindre(rh, rb, h, couleur, x, y, z, parent, segments = 16) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rh, rb, h, segments), mat(couleur));
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // Cône de lumière volumétrique : dégradé additif, plus dense près de la source.
    function materiauCone(couleur) {
      return new THREE.ShaderMaterial({
        uniforms: { couleur: { value: new THREE.Color(couleur) }, force: { value: 0 } },
        vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV;
          void main() { vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
        fragmentShader: `uniform vec3 couleur; uniform float force; varying float vH; varying vec3 vN; varying vec3 vV;
          void main() { float bord = pow(abs(dot(vN, vV)), 1.5);
            gl_FragColor = vec4(couleur * force * bord * pow(vH, 1.6) * 0.35, 1.0); }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
    }

    function lampe(x, y, z, couleur, parent, portee = 9, cone = 0) {
      const l = new THREE.PointLight(couleur, 0, portee, 1.8);
      l.position.set(x, y, z);
      parent.add(l);
      const ampoule = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8),
        new THREE.MeshStandardMaterial({ color: couleur, emissive: couleur, emissiveIntensity: 0 }));
      ampoule.position.set(x, y, z);
      parent.add(ampoule);
      let volume = null;
      if (cone > 0) {
        volume = new THREE.Mesh(new THREE.CylinderGeometry(0.1, cone * 0.55, cone, 24, 1, true), materiauCone(couleur));
        volume.position.set(x, y - cone / 2, z);
        parent.add(volume);
      }
      etat.lampes.push({ lumiere: l, ampoule, volume, base: 10 });
      return l;
    }

    // ---------- Décors procéduraux ----------

    function maison(x, z, l, h, p, couleur, toit, parent, rotation = 0) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotation;
      boite(l, h, p, couleur, 0, h / 2, 0, g);
      const t = new THREE.Mesh(new THREE.ConeGeometry(Math.max(l, p) * 0.75, 1.6, 4), mat(toit));
      t.position.y = h + 0.8; t.rotation.y = Math.PI / 4; t.scale.set(l / Math.max(l, p), 1, p / Math.max(l, p));
      t.castShadow = true;
      g.add(t);
      // Fenêtres légèrement émissives : elles s'allument la nuit.
      const vitre = new THREE.MeshStandardMaterial({ color: '#30343a', emissive: '#ffcc77', emissiveIntensity: 0 });
      etat.vitres.push(vitre);
      for (let i = -1; i <= 1; i += 2) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), vitre);
        f.position.set(i * l * 0.25, h * 0.62, p / 2 + 0.01);
        g.add(f);
      }
      boite(0.9, 1.8, 0.05, '#5b3a29', 0, 0.9, p / 2 + 0.03, g, false);
      parent.add(g);
      return g;
    }

    function arbre(x, z, echelle, parent) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(echelle);
      cylindre(0.15, 0.22, 1.6, '#5a3d27', 0, 0.8, 0, g, 8);
      const teinte = ['#2f6b3a', '#3c7d43', '#285c34'][Math.floor(hash(x + ':' + z) * 3)];
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(1.2 - i * 0.3, 1.6, 9), mat(teinte));
        c.position.y = 1.9 + i * 0.75; c.castShadow = true;
        g.add(c);
      }
      parent.add(g);
    }

    function chaise(x, z, rot, parent) {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = rot;
      boite(0.45, 0.06, 0.45, '#7a5232', 0, 0.46, 0, g);
      boite(0.45, 0.5, 0.05, '#7a5232', 0, 0.72, -0.2, g);
      for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) boite(0.04, 0.46, 0.04, '#5b3a22', a, 0.23, b, g);
      parent.add(g);
    }

    function table(x, z, l, p, parent, couleur = '#8a5a35') {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      boite(l, 0.06, p, couleur, 0, 0.76, 0, g);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) boite(0.06, 0.74, 0.06, '#4a2f1c', a * (l / 2 - 0.08), 0.37, b * (p / 2 - 0.08), g);
      parent.add(g);
      return g;
    }

    function banc(x, z, parent, rot = 0) {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = rot;
      boite(1.8, 0.08, 0.45, '#7d5a3c', 0, 0.45, 0, g);
      boite(1.8, 0.4, 0.06, '#7d5a3c', 0, 0.75, -0.2, g);
      boite(0.08, 0.45, 0.4, '#333', -0.8, 0.22, 0, g); boite(0.08, 0.45, 0.4, '#333', 0.8, 0.22, 0, g);
      parent.add(g);
    }

    function lampadaire(x, z, parent) {
      cylindre(0.06, 0.09, 3.6, '#2b2f33', x, 1.8, z, parent, 8);
      boite(0.5, 0.08, 0.08, '#2b2f33', x + 0.22, 3.55, z, parent);
      lampe(x + 0.42, 3.4, z, '#ffd18a', parent, 11, 3.3);
    }

    // Les sols ont leur propre matériau : ils deviennent brillants et mouillés sous la pluie.
    function sol(l, p, couleur, parent, rugosite = 0.95) {
      const materiauSol = new THREE.MeshStandardMaterial({ color: couleur, roughness: rugosite });
      materiauSol.userData.base = { couleur: new THREE.Color(couleur), rugosite };
      etat.sols.push(materiauSol);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(l, p), materiauSol);
      m.rotation.x = -Math.PI / 2;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function piece(parent, couleurMur, couleurSol, porteX, porteCote) {
      sol(12, 10, couleurSol, parent, 0.7);
      const mur = '#' + couleurMur.replace('#', '');
      boite(12, 4, 0.2, mur, 0, 2, -4.2, parent, false);           // fond
      boite(0.2, 4, 10, mur, -6, 2, 0.8, parent, false);           // gauche
      boite(0.2, 4, 10, mur, 6, 2, 0.8, parent, false);            // droite
      boite(12, 0.2, 10, '#efe7da', 0, 4, 0.8, parent, false);      // plafond
      // Plinthe
      boite(12, 0.15, 0.05, '#5b4636', 0, 0.075, -4.08, parent, false);
      const porte = boite(0.08, 2.1, 1.1, '#6b4429', porteCote * 5.88, 1.05, porteX, parent, false);
      return porte;
    }

    const CONSTRUCTEURS = {
      place(g) {
        sol(60, 60, '#9a9187', g);
        const pave = sol(16, 16, '#b3a898', g); pave.position.y = 0.005;
        // Fontaine
        cylindre(1.4, 1.5, 0.5, '#8d8d8d', 0, 0.25, -5.2, g, 24);
        cylindre(1.2, 1.2, 0.08, '#4a7fa0', 0, 0.5, -5.2, g, 24).material = mat('#4a7fa0', 0.15);
        cylindre(0.15, 0.2, 1.4, '#8d8d8d', 0, 0.9, -5.2, g, 12);
        cylindre(0.5, 0.15, 0.2, '#8d8d8d', 0, 1.6, -5.2, g, 12);
        maison(-8, -8, 5, 4.5, 4, '#e3d3b6', '#8a3b2e', g);
        maison(-2, -10.5, 5, 5.5, 4, '#d8c7a5', '#6d3a2a', g);
        maison(4, -9.5, 4.5, 4, 4, '#e8dcc8', '#7a3e2c', g);
        maison(10, -6, 4, 4.8, 4, '#cdb999', '#8a3b2e', g, -0.5);
        maison(-11.5, -1, 4, 4, 4, '#e0cfae', '#6d3a2a', g, 0.9);
        arbre(7.5, -2, 1, g); arbre(-9, 4.5, 1.2, g); arbre(11, 3, 1.1, g);
        banc(4.6, -2.8, g);
        lampadaire(-4.5, -3, g); lampadaire(6, 1.5, g);
      },
      rue(g) {
        sol(60, 60, '#6f6a64', g);
        boite(40, 0.15, 3, '#a39e96', 0, 0.075, -3.2, g, false);   // trottoir
        boite(40, 0.15, 3, '#a39e96', 0, 0.075, 5.5, g, false);
        const couleurs = ['#d9c7a7', '#c9b08f', '#e3d6bf', '#b98f6d', '#cfc0a3'];
        for (let i = 0; i < 6; i++) maison(-13 + i * 5.2, -7.2, 5, 5 + (i % 3), 4.6, couleurs[i % 5], '#5a3b30', g);
        lampadaire(-4, -2.6, g); lampadaire(5, -2.6, g);
        banc(-1.8, -3.3, g);
        boite(1.2, 0.9, 0.6, '#3d6b4a', 7.5, 0.6, -3.3, g); // jardinière
      },
      foret(g) {
        sol(70, 70, '#4f6b3a', g);
        const chemin = sol(5, 40, '#7b6a4e', g); chemin.position.y = 0.004; chemin.rotation.z = 0.25;
        const places = [[-4.5, -4], [-6, 1], [-3, -7], [3, -6.5], [5.5, -3.5], [7, 1.5], [-8, -6], [9, -6], [0, -9], [-10, 3], [11, -1], [6.5, -9]];
        places.forEach(([x, z], i) => arbre(x, z, 0.9 + (i % 4) * 0.2, g));
        cylindre(0.4, 0.45, 0.45, '#6b4a2f', 2.4, 0.22, -1.9, g, 12);
        for (let i = 0; i < 14; i++) {
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + hash('r' + i) * 0.3), mat('#7c7c74'));
          r.position.set((hash('x' + i) - 0.5) * 22, 0.1, -3 - hash('z' + i) * 8); r.castShadow = true;
          g.add(r);
        }
        lampe(-1, 3.5, -2, '#ffe2b0', g, 7, 3.2); // lumière d'ambiance (lanterne)
      },
      salon(g) {
        piece(g, '#c9b79c', '#8b6b4a', -1.5, -1);
        // Canapé
        boite(2.6, 0.45, 0.9, '#7b4b5a', 0, 0.3, -2.9, g); boite(2.6, 0.7, 0.25, '#6e4250', 0, 0.75, -3.3, g);
        boite(0.25, 0.6, 0.9, '#6e4250', -1.35, 0.5, -2.9, g); boite(0.25, 0.6, 0.9, '#6e4250', 1.35, 0.5, -2.9, g);
        table(0, -1.1, 1.4, 0.7, g);
        chaise(2.6, -1.5, -0.6, g);
        // Tapis, bibliothèque, fenêtre
        const tapis = sol(4, 3, '#8c3f3f', g, 1); tapis.position.set(0, 0.006, -1);
        boite(1.6, 2.4, 0.4, '#5b3a22', -4, 1.2, -3.9, g);
        for (let i = 0; i < 3; i++) boite(1.4, 0.3, 0.3, ['#9b2c2c', '#2c5d9b', '#c99b2c'][i], -4, 0.5 + i * 0.7, -3.85, g);
        const fenetre = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.6), new THREE.MeshStandardMaterial({ color: '#9cc9f0', emissive: '#9cc9f0', emissiveIntensity: 0.4 }));
        fenetre.position.set(3.5, 2.1, -4.09); g.add(fenetre);
        etat.fenetres.push(fenetre.material);
        cylindre(0.03, 0.03, 1.5, '#333', 2.9, 0.75, -3.4, g, 6);
        lampe(2.9, 1.65, -3.4, '#ffcf8a', g, 8);
        lampe(0, 3.7, 0, '#fff0d6', g, 12);
      },
      cafe(g) {
        piece(g, '#b46b4a', '#3f2f25', 1.2, -1);
        // Comptoir et étagère à bouteilles
        boite(4, 1.1, 0.8, '#5a3a24', 3, 0.55, -3.4, g); boite(4.1, 0.08, 0.95, '#2a1a10', 3, 1.12, -3.4, g);
        for (let i = 0; i < 9; i++) cylindre(0.06, 0.06, 0.32, ['#2f6b3a', '#7a2a2a', '#c9a227'][i % 3], 1.4 + i * 0.4, 1.95, -4.0, g, 8);
        boite(4, 0.05, 0.3, '#3a2616', 3, 1.78, -4.0, g);
        table(-1.6, -1.3, 1.1, 1.1, g, '#6a4126'); chaise(-2.4, -1.3, Math.PI / 2, g); chaise(-0.8, -1.3, -Math.PI / 2, g);
        table(2.4, 0.6, 0.9, 0.9, g, '#6a4126'); chaise(2.4, -0.2, 0, g);
        lampe(-1.6, 3.2, -1.3, '#ffbe6b', g, 9, 2.6); lampe(2.8, 3.2, -2.6, '#ffbe6b', g, 9, 2.6);
        cylindre(0.01, 0.01, 0.8, '#111', -1.6, 3.6, -1.3, g, 4); cylindre(0.01, 0.01, 0.8, '#111', 2.8, 3.6, -2.6, g, 4);
      },
      bureau(g) {
        piece(g, '#9fb0bf', '#5f6670', -0.5, 1);
        boite(2.2, 0.08, 1, '#3d3d3d', 0, 0.76, -2, g);
        boite(0.08, 0.74, 0.9, '#2a2a2a', -1.0, 0.37, -2, g); boite(0.08, 0.74, 0.9, '#2a2a2a', 1.0, 0.37, -2, g);
        const ecran = boite(0.7, 0.45, 0.04, '#111', 0, 1.1, -2.25, g);
        ecran.material = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#6fb3ff', emissiveIntensity: 0.6 });
        chaise(0, -2.7, Math.PI, g); chaise(-1.5, -0.9, 0.3, g); chaise(1.5, -0.9, -0.3, g);
        boite(1, 1.9, 0.5, '#7d8590', 4.5, 0.95, -3.8, g); boite(1, 1.9, 0.5, '#7d8590', 3.4, 0.95, -3.8, g);
        const fenetre = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ color: '#9cc9f0', emissive: '#9cc9f0', emissiveIntensity: 0.4 }));
        fenetre.position.set(-3.5, 2.1, -4.09); g.add(fenetre);
        etat.fenetres.push(fenetre.material);
        lampe(0, 3.7, -1, '#eef4ff', g, 12);
        cylindre(0.25, 0.3, 0.5, '#a0522d', -5, 0.25, -3.5, g, 12); arbre(-5, -3.5, 0.35, g);
      }
    };

    function construireDecor(scene) {
      if (etat.groupeDecor) {
        scene3d.remove(etat.groupeDecor);
        etat.groupeDecor.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      }
      etat.lampes = []; etat.vitres = []; etat.fenetres = []; etat.sols = [];
      const g = new THREE.Group();
      (CONSTRUCTEURS[scene.decor] || CONSTRUCTEURS.place)(g);
      scene3d.add(g);
      etat.groupeDecor = g;
      etat.decorCourant = scene.index;
      construireMeteo(scene);
    }

    // ---------- Ciel, météo et particules ----------

    // Texture ronde et douce, partagée par les particules (neige, poussière, brume).
    function textureDouce(dur = 0) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      d.addColorStop(0, 'rgba(255,255,255,1)');
      d.addColorStop(dur, 'rgba(255,255,255,0.8)');
      d.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = d; g.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    const spriteDoux = textureDouce(0.25);
    const spriteBrume = textureDouce(0);

    // Dôme de ciel en dégradé avec halo solaire.
    const ciel = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), new THREE.ShaderMaterial({
      uniforms: { horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, sol: { value: new THREE.Color() },
                  dirSoleil: { value: new THREE.Vector3(0, 1, 0) }, couleurSoleil: { value: new THREE.Color() }, halo: { value: 1 } },
      vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sol; uniform vec3 dirSoleil; uniform vec3 couleurSoleil; uniform float halo;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = d.y > 0.0 ? mix(horizon, zenith, pow(d.y, 0.55)) : mix(horizon, sol, pow(-d.y, 0.4));
          float s = max(dot(d, normalize(dirSoleil)), 0.0);
          c += couleurSoleil * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 1.2 + smoothstep(0.9993, 0.9997, s) * 18.0) * halo;
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false
    }));
    ciel.renderOrder = -10;
    scene3d.add(ciel);

    // Étoiles, visibles seulement quand le ciel est sombre.
    const etoiles = (() => {
      const n = 900, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = bruit(i * 4.1) * Math.PI * 2, h = 0.08 + bruit(i * 7.3) * 0.92;
        const r = Math.sqrt(1 - h * h);
        pos.set([Math.cos(a) * r * 90, h * 90, Math.sin(a) * r * 90], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.5, map: spriteDoux, transparent: true,
                                                               depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      scene3d.add(p);
      return p;
    })();

    function construireMeteo(scene) {
      for (const cle of ['pluie', 'poussieres', 'brumes']) {
        if (etat[cle]) { scene3d.remove(etat[cle].objet); etat[cle].objet.traverse(o => { if (o.geometry) o.geometry.dispose(); }); etat[cle] = null; }
      }
      const orageDansScene = etat.plan.eclairages.some(e => e.scene === scene.index && e.preset === 'orage');
      const type = scene.meteo === 'neige' ? 'neige' : (scene.meteo === 'pluie' || orageDansScene) ? 'pluie' : null;

      // Sol mouillé : reflets brillants sous la pluie.
      for (const m of etat.sols) {
        const b = m.userData.base;
        const mouille = type === 'pluie' && !scene.interieur;
        m.color.copy(b.couleur).multiplyScalar(mouille ? 0.55 : 1);
        m.roughness = mouille ? 0.18 : b.rugosite;
        m.metalness = mouille ? 0.35 : 0;
      }

      // Poussière en suspension qui accroche la lumière.
      {
        const n = scene.interieur ? 140 : 90;
        const pos = new Float32Array(n * 3);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.PointsMaterial({ color: '#fff3dd', size: 0.035, map: spriteDoux, transparent: true, opacity: 0.5,
                                             depthWrite: false, blending: THREE.AdditiveBlending });
        const objet = new THREE.Points(g, m);
        scene3d.add(objet);
        etat.poussieres = { objet, n, etendue: scene.interieur ? [11, 3.8, 8] : [18, 5, 14] };
      }

      // Nappes de brume basses (sprites) : brouillard, aube, nuit et orage en extérieur.
      if (!scene.interieur) {
        const objet = new THREE.Group();
        for (let i = 0; i < 16; i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteBrume, transparent: true, depthWrite: false, opacity: 0 }));
          sp.userData = { x: (bruit(i * 3.3) - 0.5) * 30, z: -2 - bruit(i * 5.1) * 16, y: 0.4 + bruit(i * 1.7) * 1.3,
                          taille: 6 + bruit(i * 9.9) * 6, vitesse: 0.15 + bruit(i * 2.2) * 0.25 };
          objet.add(sp);
        }
        scene3d.add(objet);
        etat.brumes = { objet, force: scene.meteo === 'brouillard' ? 0.12 : 0.06 };
      }

      if (!type) return;
      if (type === 'neige') {
        const n = 2500, base = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) base.set([(bruit(i * 1.1) - 0.5) * 30, bruit(i * 2.3) * 14, (bruit(i * 3.7) - 0.5) * 30], i * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base), 3));
        const objet = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.1, map: spriteDoux, transparent: true,
                                                                        opacity: 0.95, depthWrite: false }));
        scene3d.add(objet);
        etat.pluie = { objet, base, type, interieur: scene.interieur };
        return;
      }
      // Pluie : des traits fins étirés par le mouvement plutôt que des points.
      const n = 4000, base = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) base.set([(bruit(i * 1.1) - 0.5) * 30, bruit(i * 2.3) * 14, (bruit(i * 3.7) - 0.5) * 26 + 2], i * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      const objet = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#b8cde6', transparent: true, opacity: 0.45, depthWrite: false }));
      objet.frustumCulled = false;
      scene3d.add(objet);
      etat.pluie = { objet, base, type, interieur: scene.interieur };
    }

    function animerMeteo(t, lumiere) {
      const p = etat.pluie;
      if (p) {
        // À l'intérieur, la pluie reste dehors : on la masque.
        p.objet.visible = !p.interieur;
        if (p.objet.visible) {
          const pos = p.objet.geometry.attributes.position.array;
          if (p.type === 'neige') {
            for (let i = 0; i < pos.length; i += 3) {
              const y = (p.base[i + 1] - t * 0.9) % 14;
              pos[i + 1] = y < 0 ? y + 14 : y;
              pos[i] = p.base[i] + Math.sin(t * 0.8 + i) * 0.3;
            }
          } else {
            for (let i = 0, j = 0; i < p.base.length; i += 3, j += 6) {
              let y = (p.base[i + 1] - t * 13) % 14;
              if (y < 0) y += 14;
              const x = p.base[i] + y * 0.08;
              pos[j] = x; pos[j + 1] = y; pos[j + 2] = p.base[i + 2];
              pos[j + 3] = x + 0.03; pos[j + 4] = y + 0.45; pos[j + 5] = p.base[i + 2];
            }
          }
          p.objet.geometry.attributes.position.needsUpdate = true;
        }
      }
      const d = etat.poussieres;
      if (d) {
        const pos = d.objet.geometry.attributes.position.array;
        const [ex, ey, ez] = d.etendue;
        for (let i = 0; i < d.n; i++) {
          // Dérive lente et déterministe (pas d'état : le saut dans le temps reste exact).
          const k = i * 3;
          pos[k] = (bruit(i * 1.3) - 0.5) * ex + Math.sin(t * 0.13 + i) * 0.6;
          pos[k + 1] = 0.2 + ((bruit(i * 2.9) * ey + t * 0.05 * (0.5 + bruit(i))) % ey);
          pos[k + 2] = (bruit(i * 4.7) - 0.5) * ez - 1 + Math.cos(t * 0.11 + i * 1.7) * 0.6;
        }
        d.objet.geometry.attributes.position.needsUpdate = true;
        d.objet.material.opacity = clamp(0.15 + lumiere.poussiere, 0, 0.6);
      }
      const b = etat.brumes;
      if (b) {
        for (const sp of b.objet.children) {
          const u = sp.userData;
          sp.position.set(((u.x + t * u.vitesse + 15) % 30) - 15, u.y, u.z);
          sp.scale.set(u.taille * 1.6, u.taille * 0.45, 1);
          sp.material.color.copy(lumiere.brume);
          sp.material.opacity = b.force * lumiere.brumeForce;
        }
      }
    }

    // ---------- Personnages articulés ----------

    // ---------- Style cartoon ----------

    // Ombrage en aplats : paliers de lumière au lieu d'un dégradé continu.
    // Three.js lit ce dégradé avec (N·L)·0,5 + 0,5 : la moitié gauche correspond aux faces
    // tournées à l'opposé de la lumière, qui doivent rester dans l'ombre (sinon le contre-jour
    // éclairerait aussi le visage).
    const paliersToon = (() => {
      const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 120, 120, 120, 255, 215, 215, 215, 255]), 4, 1, THREE.RGBAFormat);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    })();
    const cacheToon = new Map();
    function toon(couleur) {
      if (!cacheToon.has(couleur)) cacheToon.set(couleur, new THREE.MeshToonMaterial({ color: couleur, gradientMap: paliersToon }));
      return cacheToon.get(couleur);
    }

    // Contour encré : coque inversée gonflée le long des normales (épaisseur constante, en mètres).
    const materiauContour = new THREE.ShaderMaterial({
      uniforms: { epaisseur: { value: 0.011 }, couleur: { value: new THREE.Color('#1d1424') } },
      vertexShader: `uniform float epaisseur;
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(normal) * epaisseur, 1.0); }`,
      fragmentShader: `uniform vec3 couleur; void main() { gl_FragColor = vec4(couleur, 1.0); }`,
      side: THREE.BackSide
    });

    function encrer(racine) {
      const meshes = [];
      racine.traverse(o => { if (o.isMesh && o.userData.contour !== false) meshes.push(o); });
      for (const m of meshes) {
        const c = new THREE.Mesh(m.geometry, materiauContour);
        c.userData.contour = false;
        m.add(c);
      }
    }

    function creerPersonnage(def) {
      const peau = def.peau || PEAUX[Math.floor(hash(def.id + 'p') * PEAUX.length)];
      const cheveux = def.cheveux || CHEVEUX[Math.floor(hash(def.id + 'c') * CHEVEUX.length)];
      const tenue = def.couleur || TENUES[Math.floor(hash(def.id + 't') * TENUES.length)];
      const pantalon = new THREE.Color(tenue).multiplyScalar(0.35).getStyle();
      const chaussures = new THREE.Color(tenue).multiplyScalar(0.2).lerp(new THREE.Color('#2a1f1a'), 0.6).getStyle();
      const femme = hash(def.id + 'g') > 0.5;

      const racineP = new THREE.Group();
      const echelle = (def.taille || 1.7) / 1.75;
      racineP.scale.setScalar(echelle);

      const forme = (geo, couleur) => {
        const m = new THREE.Mesh(geo, toon(couleur));
        m.castShadow = true; m.receiveShadow = true;
        return m;
      };
      const capsule = (r, l, couleur) => forme(new THREE.CapsuleGeometry(r, l, 6, 14), couleur);
      const boule = (r, couleur, segments = 20) => forme(new THREE.SphereGeometry(r, segments, Math.round(segments * 0.75)), couleur);
      const detail = (m) => { m.userData.contour = false; m.castShadow = false; return m; };
      const articulation = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

      const bassin = articulation(racineP, 0, 0.95, 0);
      const hanches = capsule(0.17, 0.12, pantalon); hanches.rotation.z = Math.PI / 2; bassin.add(hanches);

      // Buste en poire : plus large en bas, épaules arrondies.
      const buste = articulation(bassin, 0, 0.05, 0);
      const torse = capsule(0.21, 0.3, tenue); torse.position.y = 0.28; torse.scale.set(1.2, 1, 0.85); buste.add(torse);
      const col = detail(capsule(0.09, 0.02, tenue)); col.position.y = 0.55; buste.add(col);

      // Tête agrandie : toutes les proportions du visage suivent l'échelle du groupe.
      const cou = articulation(buste, 0, 0.58, 0);
      const tete = articulation(cou, 0, 0.05, 0);
      tete.scale.setScalar(1.35);
      const crane = boule(0.145, peau, 28); crane.position.y = 0.1; crane.scale.set(1.04, 1.02, 1); tete.add(crane);
      const chevelure = forme(new THREE.SphereGeometry(0.157, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), cheveux);
      // Chevelure basculée vers l'arrière : le front dégagé laisse voir les sourcils.
      chevelure.position.set(0, 0.115, -0.02); chevelure.rotation.x = -0.5; chevelure.scale.set(1.05, 1.08, 1.06); tete.add(chevelure);
      // Mèche rebelle sur le dessus.
      const meche = forme(new THREE.ConeGeometry(0.035, 0.09, 10), cheveux);
      meche.position.set(0.02, 0.27, 0.0); meche.rotation.set(-0.5, 0, -0.4); tete.add(meche);
      if (femme) {
        // Couettes de part et d'autre.
        for (const c of [-1, 1]) {
          const couette = boule(0.06, cheveux, 16); couette.position.set(c * 0.16, 0.08, -0.05); couette.scale.set(0.9, 1.3, 0.9); tete.add(couette);
        }
      }
      const oreilles = [-1, 1].map(c => { const o = boule(0.035, peau, 12); o.position.set(c * 0.148, 0.09, 0); o.scale.set(0.5, 1, 0.8); tete.add(o); return o; });

      // Grands yeux : blanc, iris coloré, pupille et deux reflets.
      const yeux = [];
      const iris = new THREE.Color(cheveux).lerp(new THREE.Color('#3a6ea5'), 0.5).getStyle();
      for (const c of [-1, 1]) {
        const blanc = boule(0.038, '#d9d4ca', 18); blanc.position.set(c * 0.054, 0.12, 0.112); blanc.scale.set(0.9, 1.1, 0.7); tete.add(blanc); yeux.push(blanc);
        const disque = detail(new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), toon(iris)));
        disque.position.set(0, 0, 0.028); disque.scale.set(1, 1, 0.5); blanc.add(disque);
        const pupille = detail(new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: '#0d0a12' })));
        pupille.position.set(0, 0, 0.01); disque.add(pupille);
        for (const [x, y, r] of [[0.009, 0.01, 0.006], [-0.006, -0.008, 0.003]]) {
          const reflet = detail(new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' })));
          reflet.position.set(x, y, 0.016); disque.add(reflet);
        }
      }
      const sourcils = [];
      for (const c of [-1, 1]) {
        const b = detail(capsule(0.009, 0.045, cheveux)); b.rotation.z = Math.PI / 2;
        const g = new THREE.Group(); g.position.set(c * 0.054, BASE_SOURCIL, 0.13); g.userData.cote = c; g.add(b); tete.add(g); sourcils.push(g);
      }
      const bouche = detail(new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), new THREE.MeshBasicMaterial({ color: '#4a1420' })));
      bouche.position.set(0, 0.035, 0.135); bouche.scale.set(1, 0.25, 0.4); tete.add(bouche);
      const nez = boule(0.02, peau, 10); nez.position.set(0, 0.075, 0.145); nez.scale.set(1.1, 0.9, 1); tete.add(nez);
      // Joues roses.
      for (const c of [-1, 1]) {
        const joue = detail(new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8),
          new THREE.MeshBasicMaterial({ color: '#ff7f8a', transparent: true, opacity: 0.45, depthWrite: false })));
        joue.position.set(c * 0.088, 0.065, 0.118); joue.scale.set(1, 0.6, 0.35); tete.add(joue);
      }

      function bras(cote) {
        const epaule = articulation(buste, cote * 0.27, 0.5, 0);
        const haut = capsule(0.065, 0.2, tenue); haut.position.y = -0.14; epaule.add(haut);
        const coude = articulation(epaule, 0, -0.3, 0);
        const avant = capsule(0.055, 0.18, peau); avant.position.y = -0.12; coude.add(avant);
        // Main « moufle » arrondie avec un pouce.
        const main = boule(0.075, peau, 16); main.position.y = -0.29; main.scale.set(0.9, 1, 0.8); coude.add(main);
        const pouce = boule(0.028, peau, 10); pouce.position.set(-cote * 0.05, -0.26, 0.04); coude.add(pouce);
        return { epaule, coude };
      }
      function jambe(cote) {
        const hanche = articulation(bassin, cote * 0.1, -0.04, 0);
        const cuisse = capsule(0.085, 0.28, pantalon); cuisse.position.y = -0.22; hanche.add(cuisse);
        const genou = articulation(hanche, 0, -0.45, 0);
        const tibia = capsule(0.07, 0.28, pantalon); tibia.position.y = -0.2; genou.add(tibia);
        // Grosse chaussure arrondie.
        const pied = capsule(0.065, 0.16, chaussures); pied.rotation.x = Math.PI / 2; pied.position.set(0, -0.44, 0.07); pied.scale.set(1.15, 1, 0.85);
        genou.add(pied);
        return { hanche, genou };
      }
      const brasG = bras(1), brasD = bras(-1); // gauche du personnage = +x (il regarde vers +z)
      const jambeG = jambe(1), jambeD = jambe(-1);
      encrer(racineP);

      // Tabouret de secours quand un personnage s'assoit sans siège dans le décor.
      const tabouret = new THREE.Group();
      boite(0.42, 0.05, 0.42, '#6b4a2f', 0, 0.45, -0.05, tabouret);
      cylindre(0.04, 0.05, 0.43, '#4a3220', 0, 0.22, -0.05, tabouret, 8);
      tabouret.visible = false;

      const groupe = new THREE.Group();
      groupe.add(racineP); groupe.add(tabouret);
      scene3d.add(groupe);

      return {
        def, groupe, racine: racineP, echelle, bassin, buste, cou, tete, bouche, yeux, sourcils, oreilles, brasG, brasD, jambeG, jambeD, tabouret,
        orientation: 0, phaseMarche: 0
      };
    }

    function reinitialiserPose(r) {
      for (const o of [r.bassin, r.buste, r.cou, r.tete, r.brasG.epaule, r.brasG.coude, r.brasD.epaule, r.brasD.coude,
                       r.jambeG.hanche, r.jambeG.genou, r.jambeD.hanche, r.jambeD.genou]) o.rotation.set(0, 0, 0);
      r.bassin.position.set(0, 0.95, 0);
      r.bouche.scale.set(1, 0.25, 0.4);
      r.yeux.forEach(o => o.scale.set(1, 1, 1));
      r.sourcils.forEach(b => { b.rotation.set(0, 0, 0); b.position.y = BASE_SOURCIL; });
    }

    // Expressions du visage : sourcils et forme de la bouche selon l'émotion.
    const EXPRESSIONS = {
      colere:     { rot: 0.42, haut: -0.012, bouche: [1.25, 1] },
      peur:       { rot: -0.25, haut: 0.016, bouche: [0.85, 1.2] },
      inquietude: { rot: -0.28, haut: 0.006, bouche: [0.85, 1] },
      tristesse:  { rot: -0.38, haut: 0.006, bouche: [0.8, 0.8] },
      joie:       { rot: 0, haut: 0.008, bouche: [1.55, 1] },
      surprise:   { rot: 0, haut: 0.024, bouche: [0.8, 1.6] },
      chuchote:   { rot: -0.1, haut: 0, bouche: [0.8, 0.7] },
      ironie:     { rot: 0.15, haut: 0, unSeul: 0.022, bouche: [1.2, 0.9] },
      calme:      { rot: 0, haut: 0.002, bouche: [1.15, 0.9] }
    };

    function appliquerExpression(r, emotion, w) {
      const e = EXPRESSIONS[emotion];
      if (!e || w <= 0) return;
      for (const b of r.sourcils) {
        const s = b.userData.cote;
        b.rotation.z = lerp(b.rotation.z, s * e.rot, w);
        b.position.y = lerp(b.position.y, BASE_SOURCIL + e.haut + (e.unSeul && s > 0 ? e.unSeul : 0), w);
      }
      r.bouche.scale.x = lerp(r.bouche.scale.x, e.bouche[0], w);
      r.bouche.userData.ouverture = lerp(1, e.bouche[1], w);
    }

    // Synchronisation labiale approximative : voyelles ouvertes, labiales fermées, pauses sur la ponctuation.
    function ouvertureBouche(texte, u) {
      const n = texte.length;
      if (!n || u >= 1) return 0.2;
      const x = u * n;
      const i = Math.floor(x), f = x - i;
      const forme = c => {
        if (!c) return 0.15;
        const k = c.normalize('NFD')[0].toLowerCase();
        if ('ao'.includes(k)) return 1;
        if ('eiuy'.includes(k)) return 0.7;
        if ('mbp'.includes(k)) return 0.08;
        if (/[a-z]/.test(k)) return 0.4;
        return /[,.;:!?…]/.test(k) ? 0.05 : 0.2;
      };
      return lerp(forme(texte[i]), forme(texte[i + 1]), lisser(f));
    }

    // Applique une pose partielle avec un poids (0 = rien, 1 = pose complète).
    function appliquer(r, pose, w) {
      if (w <= 0) return;
      const cibles = {
        bassin: r.bassin, buste: r.buste, cou: r.cou, tete: r.tete,
        epauleG: r.brasG.epaule, coudeG: r.brasG.coude, epauleD: r.brasD.epaule, coudeD: r.brasD.coude,
        hancheG: r.jambeG.hanche, genouG: r.jambeG.genou, hancheD: r.jambeD.hanche, genouD: r.jambeD.genou
      };
      for (const cle in pose) {
        if (cle === 'hauteur') { r.bassin.position.y = lerp(r.bassin.position.y, pose.hauteur, w); continue; }
        const o = cibles[cle];
        const [x, y, z] = pose[cle];
        o.rotation.x = lerp(o.rotation.x, x, w);
        o.rotation.y = lerp(o.rotation.y, y, w);
        o.rotation.z = lerp(o.rotation.z, z, w);
      }
    }

    // Les gestes : fonctions (temps local, temps absolu) → pose.
    const GESTES = {
      saluer: (u, t) => ({ epauleD: [0, 0, -2.6], coudeD: [0, 0, -0.4 + Math.sin(t * 9) * 0.45], tete: [-0.05, 0, 0.08] }),
      pointer: () => ({ epauleD: [-1.5, 0, -0.15], coudeD: [-0.05, 0, 0], buste: [0, -0.15, 0] }),
      acquiescer: (u, t) => ({ tete: [Math.sin(t * 10) * 0.22 + 0.1, 0, 0] }),
      refuser: (u, t) => ({ tete: [0, Math.sin(t * 10) * 0.35, 0] }),
      sursauter: (u) => ({ hauteur: 0.95 + Math.sin(clamp(u * 2.2, 0, 1) * Math.PI) * 0.12, epauleG: [-0.4, 0, 1.1], epauleD: [-0.4, 0, -1.1],
                           coudeG: [-0.8, 0, 0], coudeD: [-0.8, 0, 0], buste: [-0.15, 0, 0], tete: [-0.2, 0, 0] }),
      rire: (u, t) => ({ buste: [-0.12 + Math.abs(Math.sin(t * 12)) * 0.08, 0, 0], tete: [-0.3, 0, 0],
                         epauleG: [-0.5, 0, 0.3], coudeG: [-1.6, 0, 0], epauleD: [-0.5, 0, -0.3], coudeD: [-1.6, 0, 0], bouche: 1 }),
      pleurer: (u, t) => ({ buste: [0.35, 0, 0], tete: [0.45, 0, 0], epauleG: [-1.2, 0, -0.35], coudeG: [-2.1, 0, 0],
                            epauleD: [-1.2, 0, 0.35], coudeD: [-2.1, 0, 0], hauteur: 0.95 + Math.sin(t * 7) * 0.01 }),
      reflechir: () => ({ epauleD: [-0.9, 0, 0.35], coudeD: [-2.3, 0, 0], epauleG: [-0.3, 0, -0.5], coudeG: [-1.6, 0, 0], tete: [0.1, 0, 0.12] }),
      danser: (u, t) => ({ bassin: [0, Math.sin(t * 5) * 0.3, Math.sin(t * 5) * 0.08], hauteur: 0.95 + Math.abs(Math.sin(t * 5)) * 0.05,
                           epauleG: [0, 0, 2.4 + Math.sin(t * 5) * 0.4], epauleD: [0, 0, -2.4 + Math.sin(t * 5) * 0.4],
                           hancheG: [Math.max(0, Math.sin(t * 5)) * -0.5, 0, 0], genouG: [Math.max(0, Math.sin(t * 5)) * 0.8, 0, 0] }),
      regarder: () => ({ tete: [0, 0, 0], buste: [0.05, 0, 0] }),
      chuchoter: () => ({ buste: [0.25, 0, 0.08], tete: [0, 0, 0.15], epauleD: [-1.0, 0, 0.3], coudeD: [-1.9, 0, 0] }),
      retourner: () => ({})
    };

    // Expression corporelle pendant une réplique, selon l'émotion.
    function poseParole(emotion, t, graine) {
      const s1 = Math.sin(t * 3.1 + graine * 10), s2 = Math.sin(t * 2.3 + graine * 7);
      switch (emotion) {
        case 'colere': return { buste: [0.18, 0, 0], tete: [0.1 + s1 * 0.05, 0, 0], epauleD: [-1.2 + s1 * 0.25, 0, -0.2], coudeD: [-1.4, 0, 0],
                                epauleG: [-0.2, 0, 0.25], coudeG: [-0.8, 0, 0] };
        case 'peur': return { buste: [-0.2, 0, 0], tete: [-0.1, s1 * 0.15, 0], epauleG: [-1.3, 0, 0.3], coudeG: [-1.6, 0, 0],
                              epauleD: [-1.3, 0, -0.3], coudeD: [-1.6, 0, 0], hauteur: 0.92 };
        case 'inquietude': return { tete: [0.12, s2 * 0.1, 0.05], epauleG: [-0.55, 0, -0.25], coudeG: [-1.3, 0, 0],
                                    epauleD: [-0.55, 0, 0.25], coudeD: [-1.3, 0, 0] };
        case 'tristesse': return { buste: [0.22, 0, 0], tete: [0.35, 0, 0], epauleG: [0, 0, 0.05], epauleD: [0, 0, -0.05] };
        case 'joie': return { buste: [-0.08, 0, 0], tete: [-0.1, s2 * 0.1, 0], epauleG: [-0.4, 0, 0.9 + s1 * 0.2], coudeG: [-0.6, 0, 0],
                              epauleD: [-0.4, 0, -0.9 - s1 * 0.2], coudeD: [-0.6, 0, 0], hauteur: 0.95 + Math.abs(s1) * 0.02 };
        case 'surprise': return { buste: [-0.15, 0, 0], tete: [-0.2, 0, 0], epauleG: [-0.6, 0, 1.0], coudeG: [-1.4, 0, 0],
                                  epauleD: [-0.6, 0, -1.0], coudeD: [-1.4, 0, 0], yeux: 1.5 };
        case 'chuchote': return { buste: [0.22, 0, 0], tete: [0.05, 0, 0.12], epauleD: [-1.0, 0, 0.25], coudeD: [-1.9, 0, 0] };
        case 'ironie': return { tete: [-0.05, 0.15, 0.15], epauleG: [-0.3, 0, 0.6], coudeG: [-1.0, 0, 0] };
        default: return { tete: [s2 * 0.06, s1 * 0.08, 0], epauleD: [-0.6 + s1 * 0.2, 0, -0.15], coudeD: [-1.1 + s2 * 0.3, 0, 0] };
      }
    }

    function angleVers(de, vers) { return Math.atan2(vers[0] - de[0], vers[1] - de[1]); }
    function differenceAngle(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

    // ---------- Évaluation complète à l'instant t ----------

    function evaluer(t, dt) {
      const plan = etat.plan;
      if (!plan) return null;
      const scene = D.sceneA(plan, t);
      const temps = D.tempsA(plan, t);
      if (!scene) return { scene: null, temps };
      const saut = etat.dernierT === null || Math.abs(t - etat.dernierT) > 0.5 || dt <= 0;
      if (etat.decorCourant !== scene.index) construireDecor(scene);
      etat.dernierT = t;

      // Positions de chaque membre de la distribution.
      const positions = {};
      for (const [id, r] of etat.personnages) {
        const visible = scene.distribution.includes(id) && D.visibleA(plan, scene, id, t);
        r.groupe.visible = visible;
        if (!visible) continue;
        const { pos, enMouvement } = D.positionA(plan, scene, id, t);
        positions[id] = { pos, enMouvement, rig: r };
      }

      // Qui parle, à qui ?
      let dialogue = temps && temps.type === 'dialogue' && t <= temps.fin ? temps : null;
      let referenceDialogue = dialogue;
      if (!referenceDialogue) {
        for (const b of plan.temps) if (b.scene === scene.index && b.type === 'dialogue' && b.debut <= t) referenceDialogue = b;
      }

      for (const id in positions) {
        const { pos, enMouvement, rig: r } = positions[id];
        reinitialiserPose(r);
        r.groupe.position.set(pos[0], 0, pos[1]);
        const { posture, brasCroises } = D.postureA(plan, id, t, scene);
        const assis = posture.type === 'assis';
        const graine = hash(id);

        // Orientation visée.
        let cap = r.orientation;
        if (enMouvement) {
          cap = angleVers(enMouvement.de, enMouvement.vers);
        } else {
          let regard = null;
          const geste = plan.gestes.find(g => g.personnage === id && t >= g.debut && t <= g.fin && g.vers);
          if (geste && positions[geste.vers]) regard = positions[geste.vers].pos;
          else if (referenceDialogue) {
            if (referenceDialogue.personnage === id && referenceDialogue.interlocuteur && positions[referenceDialogue.interlocuteur]) regard = positions[referenceDialogue.interlocuteur].pos;
            else if (referenceDialogue.personnage !== id && positions[referenceDialogue.personnage]) regard = positions[referenceDialogue.personnage].pos;
          }
          if (!regard) {
            // Sinon : regarder le plus proche voisin, ou vers l'avant de la scène.
            let meilleur = null, dMin = Infinity;
            for (const autre in positions) {
              if (autre === id) continue;
              const d = Math.hypot(positions[autre].pos[0] - pos[0], positions[autre].pos[1] - pos[1]);
              if (d < dMin) { dMin = d; meilleur = positions[autre].pos; }
            }
            regard = meilleur && dMin < 6 ? meilleur : [pos[0], pos[1] + 5];
          }
          cap = angleVers(pos, regard);
          const dos = plan.orientations.find(o => o.personnage === id && t >= o.debut && t <= o.fin);
          if (dos) cap += Math.PI * lisser((t - dos.debut) / 0.8);
        }
        if (saut) r.orientation = cap;
        else r.orientation += differenceAngle(r.orientation, cap) * clamp(dt * 6, 0, 1);
        r.groupe.rotation.y = r.orientation;

        // Base : respiration et balancement léger.
        const respire = Math.sin(t * 1.6 + graine * 6);
        // Report du poids d'une jambe sur l'autre, lent et propre à chaque personnage.
        const appui = Math.sin(t * 0.35 + graine * 20) * 0.035;
        appliquer(r, { buste: [respire * 0.015, 0, -appui * 0.6], epauleG: [0.02, 0, 0.09 + respire * 0.01], epauleD: [0.02, 0, -0.09 - respire * 0.01],
                       bassin: [0, 0, appui], hancheG: [0, 0, -appui], hancheD: [0, 0, -appui],
                       tete: [0, Math.sin(t * 0.4 + graine * 9) * 0.08, appui * 0.5] }, 1);

        // Marche / course.
        if (enMouvement) {
          const course = enMouvement.mode === 'courir';
          const k = (t - enMouvement.debut) * (course ? 11 : 7.2);
          const amp = course ? 0.9 : 0.55;
          const s = Math.sin(k), c = Math.cos(k);
          appliquer(r, {
            hancheG: [-s * amp, 0, 0], hancheD: [s * amp, 0, 0],
            genouG: [Math.max(0, c) * amp * 1.4, 0, 0], genouD: [Math.max(0, -c) * amp * 1.4, 0, 0],
            epauleG: [s * amp * 0.9, 0, 0.08], epauleD: [-s * amp * 0.9, 0, -0.08],
            coudeG: [course ? -1.4 : -0.3, 0, 0], coudeD: [course ? -1.4 : -0.3, 0, 0],
            // Rotation des hanches et contre-rotation des épaules : la marche paraît moins mécanique.
            bassin: [0, s * 0.12, c * 0.035], buste: [course ? 0.2 : 0.04, -s * 0.18, -c * 0.03],
            tete: [0, s * 0.06, 0], hauteur: 0.95 + Math.abs(c) * (course ? 0.06 : 0.035)
          }, 1);
        }

        // Postures.
        r.tabouret.visible = false;
        if (assis) {
          const w = lisser((t - posture.t) / 0.7);
          appliquer(r, { hauteur: 0.52, hancheG: [-1.5, 0, 0.06], hancheD: [-1.5, 0, -0.06], genouG: [1.5, 0, 0], genouD: [1.5, 0, 0],
                         buste: [-0.05, 0, 0], epauleG: [-0.45, 0, 0.1], epauleD: [-0.45, 0, -0.1], coudeG: [-0.7, 0, 0], coudeD: [-0.7, 0, 0] }, w);
          if (posture.tabouret) {
            r.tabouret.visible = w > 0.05;
            r.tabouret.scale.setScalar(Math.max(0.01, w));
          }
        } else if (posture.type === 'debout' && posture.t > scene.debut) {
          // Transition assis → debout.
          const w = 1 - lisser((t - posture.t) / 0.7);
          if (w > 0) appliquer(r, { hauteur: 0.52, hancheG: [-1.5, 0, 0], hancheD: [-1.5, 0, 0], genouG: [1.5, 0, 0], genouD: [1.5, 0, 0] }, w);
        }
        if (brasCroises !== false && !enMouvement) {
          appliquer(r, { epauleG: [-0.75, 0, -0.45], coudeG: [-1.75, -0.5, 0], epauleD: [-0.85, 0, 0.45], coudeD: [-1.75, 0.5, 0] },
                    lisser((t - brasCroises) / 0.6));
        }

        // Réplique en cours.
        if (dialogue && dialogue.personnage === id) {
          const w = enveloppe(t, dialogue.debut, dialogue.fin, 0.4);
          const pose = poseParole(dialogue.emotion, t, graine);
          const yeux = pose.yeux; delete pose.yeux;
          if (assis || enMouvement) { delete pose.hauteur; }
          appliquer(r, pose, w * (brasCroises !== false ? 0.6 : 1));
          appliquerExpression(r, dialogue.emotion, w);
          // Bouche synchronisée sur les lettres de la réplique.
          const u = (t - dialogue.debut) / Math.max(0.3, dialogue.fin - dialogue.debut - 0.25);
          const ouverture = 0.2 + ouvertureBouche(dialogue.texte, u) * (dialogue.emotion === 'chuchote' ? 0.35 : 0.9);
          r.bouche.scale.y = ouverture * (r.bouche.userData.ouverture || 1) * (dialogue.emotion === 'colere' ? 1.25 : 1);
          if (yeux) r.yeux.forEach(o => o.scale.setScalar(lerp(1, yeux, w)));
        } else if (dialogue && dialogue.interlocuteur === id) {
          // L'interlocuteur réagit : posture et visage en écho à l'émotion entendue.
          const w = enveloppe(t, dialogue.debut, dialogue.fin, 0.6);
          const reaction = { tristesse: { tete: [0.2, 0, 0] }, colere: { buste: [-0.08, 0, 0], tete: [-0.05, 0, 0] },
                             surprise: { tete: [-0.1, 0, 0.1] }, joie: { tete: [-0.05, 0, 0.08] },
                             neutre: { tete: [Math.max(0, Math.sin((t - dialogue.debut) * 2.2)) * 0.08, 0, 0.04] } }[dialogue.emotion];
          if (reaction) appliquer(r, reaction, w * 0.7);
          const echo = { colere: 'inquietude', peur: 'inquietude', surprise: 'surprise', tristesse: 'tristesse', joie: 'joie',
                         inquietude: 'inquietude', ironie: 'calme' }[dialogue.emotion];
          if (echo) appliquerExpression(r, echo, w * 0.8);
        } else if (referenceDialogue && referenceDialogue.personnage === id && t - referenceDialogue.fin < 1.5) {
          // L'expression s'efface doucement après la réplique.
          appliquerExpression(r, referenceDialogue.emotion, 1 - lisser((t - referenceDialogue.fin) / 1.5));
        }

        // Gestes ponctuels.
        for (const g of plan.gestes) {
          if (g.personnage !== id || t < g.debut || t > g.fin) continue;
          const f = GESTES[g.type];
          if (!f) continue;
          const pose = f((t - g.debut) / (g.fin - g.debut), t);
          const ouvrir = pose.bouche; delete pose.bouche;
          if (assis) delete pose.hauteur;
          const w = enveloppe(t, g.debut, g.fin, 0.3);
          appliquer(r, pose, w);
          if (ouvrir) r.bouche.scale.y = lerp(r.bouche.scale.y, 0.5 + Math.abs(Math.sin(t * 14)) * 0.5, w);
        }

        // Clignement des yeux.
        if (bruit(Math.floor(t * 4) + graine * 50) > 0.93) r.yeux.forEach(o => { o.scale.y = 0.15; });
      }

      return { scene, temps, positions, dialogue };
    }

    // ---------- Lumière ----------

    function appliquerEclairage(scene, t) {
      const { courant, precedent } = D.eclairageA(etat.plan, scene, t);
      const a = PRESETS[(precedent || courant).preset] || PRESETS.jour;
      const b = PRESETS[courant.preset] || PRESETS.jour;
      const k = precedent ? lisser((t - courant.t) / 1.5) : 1;
      const p = melangerPresets(a, b, k, THREE.Color, ETALONNAGES[(precedent || courant).preset] || ETALONNAGES.jour,
                                ETALONNAGES[courant.preset] || ETALONNAGES.jour);
      scene3d.background = p.ciel;
      // Ciel : horizon = couleur d'ambiance, zénith plus profond, halo du soleil.
      const u = ciel.material.uniforms;
      u.horizon.value.copy(p.ciel);
      u.zenith.value.copy(p.ciel).lerp(p.hemiCiel, 0.25).multiplyScalar(0.55);
      u.sol.value.copy(p.brume).multiplyScalar(0.6);
      u.dirSoleil.value.set(p.dir[0], p.dir[1], p.dir[2]).normalize();
      u.couleurSoleil.value.copy(p.soleil);
      u.halo.value = p.intensite > 1 ? 1 : p.intensite * 0.6;
      ciel.visible = !scene.interieur;
      const luminanceCiel = p.ciel.r * 0.2126 + p.ciel.g * 0.7152 + p.ciel.b * 0.0722;
      etoiles.visible = !scene.interieur && luminanceCiel < 0.03;
      etoiles.material.opacity = clamp((0.03 - luminanceCiel) * 60, 0, 1) * (p.eclairs ? 0.3 : 1);
      scene3d.fog.color.copy(p.brume);
      const meteo = scene.meteo === 'brouillard' ? 0.018 : 0;
      scene3d.fog.density = scene.interieur ? p.densite * 0.4 : p.densite + meteo;
      hemi.color.copy(p.hemiCiel); hemi.groundColor.copy(p.hemiSol); hemi.intensity = p.hemi;
      soleil.color.copy(p.soleil); soleil.intensity = p.intensite * (scene.interieur ? 0.7 : 1);
      soleil.position.set(p.dir[0], p.dir[1], p.dir[2]);
      soleil.target.position.set(0, 0, 0);
      renderer.toneMappingExposure = p.expo;
      for (const l of etat.lampes) {
        l.lumiere.intensity = l.base * p.lampes;
        l.ampoule.material.emissiveIntensity = Math.min(8, p.lampes * 4);
        if (l.volume) l.volume.material.uniforms.force.value = clamp(p.lampes * 0.6, 0, 1.8) * (1 + scene3d.fog.density * 20);
      }
      for (const v of etat.vitres) v.emissiveIntensity = clamp(p.lampes * 0.5, 0, 1.4);
      for (const f of etat.fenetres) { f.color.copy(p.ciel); f.emissive.copy(p.ciel); f.emissiveIntensity = 0.6; }
      // Éclairs : flash bref, déterministe.
      let eclair = 0;
      if (p.eclairs) {
        const fenetre = Math.floor(t * 1.5);
        if (bruit(fenetre + scene.index * 31) > 0.86) {
          const u = t * 1.5 - fenetre;
          eclair = u < 0.12 ? 1 : u < 0.2 ? 0 : u < 0.28 ? 0.7 : 0;
        }
        hemi.intensity += eclair * 3;
        scene3d.background = p.ciel.clone().lerp(new THREE.Color('#dfe8ff'), eclair * 0.7);
        u.horizon.value.lerp(new THREE.Color('#dfe8ff'), eclair * 0.8);
        u.zenith.value.lerp(new THREE.Color('#c8d4ff'), eclair * 0.6);
      }
      remplissage.intensity = scene.interieur ? 2.5 : 1.5 + (p.lampes > 1.5 ? 1.5 : 0);
      return {
        eclair, preset: courant.preset, orage: p.eclairs, p,
        brume: p.brume, brumeForce: clamp(p.densite * 40, 0.3, 1.5),
        poussiere: scene.interieur ? 0.25 : clamp(p.intensite * 0.1, 0, 0.3)
      };
    }

    // ---------- Caméra ----------

    function centreDe(positions) {
      const ids = Object.keys(positions);
      if (!ids.length) return [0, 0];
      let x = 0, z = 0;
      ids.forEach(id => { x += positions[id].pos[0]; z += positions[id].pos[1]; });
      return [x / ids.length, z / ids.length];
    }

    function cadrer(temps, positions, scene, t, cadreForce) {
      const cadre = cadreForce || D.cadreA(temps, t);
      // Début et fin du plan courant : un plan de réaction découpe la réplique.
      let debutPlan = temps ? temps.debut : t, finPlan = temps ? temps.fin : t + 1;
      if (temps && temps.coupes) {
        for (const c of temps.coupes) { if (c.t <= t) debutPlan = c.t; else { finPlan = c.t; break; } }
      }
      const u = clamp((t - debutPlan) / Math.max(0.01, finPlan - debutPlan), 0, 1);
      const pos = id => id && positions[id] ? positions[id].pos : null;
      const hauteurTete = id => {
        const r = id && positions[id] ? positions[id].rig : null;
        if (!r) return 1.6;
        return (r.bassin.position.y + 0.8) * r.echelle;
      };
      const centre = centreDe(positions);
      const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const sujet = pos(cadre.sujet);
      const cible = pos(cadre.cible);
      // Côté de l'axe : on reste toujours du même côté (règle des 180°), ici vers +z (avant-scène).
      function cote(a, b) {
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const d = Math.hypot(dx, dz) || 1;
        let nx = -dz / d, nz = dx / d;
        if (nz < 0) { nx = -nx; nz = -nz; }
        return [nx, nz, dx / d, dz / d, d];
      }
      let position, regard, focale = 40;

      switch (cadre.type) {
        case 'titre':
        case 'large': {
          const ouverture = cadre.ouverture;
          const recul = ouverture ? lerp(13, 10.5, lisser(u)) : 9.5;
          const balayage = ouverture ? lerp(-0.35, 0.05, lisser(u)) : 0.1 * Math.sin(t * 0.1);
          position = v3(centre[0] + Math.sin(balayage) * recul, ouverture ? lerp(5.5, 3.6, lisser(u)) : 3.4, centre[1] + Math.cos(balayage) * recul);
          regard = v3(centre[0], 1.1, centre[1] - 0.5);
          focale = 38;
          break;
        }
        case 'grue': {
          // Plan final : la caméra s'élève et recule au-dessus de la scène.
          const k = lisser(u);
          position = v3(centre[0] + Math.sin(0.3 * k) * 9, lerp(2.2, 9, k), centre[1] + lerp(7, 12, k));
          regard = v3(centre[0], lerp(1.2, 0.3, k), centre[1] - 1);
          focale = 40;
          break;
        }
        case 'deux': {
          if (!sujet || !cible) return cadrer(temps, positions, scene, t, { type: sujet ? 'moyen' : 'large', sujet: cadre.sujet });
          const [nx, nz, ux, uz, d] = cote(sujet, cible);
          const m = [(sujet[0] + cible[0]) / 2, (sujet[1] + cible[1]) / 2];
          const recul = 2.8 + d * 0.9 - u * 0.3;
          // Léger arc de travelling autour du couple pendant le plan.
          const arc = lerp(-0.12, 0.12, lisser(u));
          const ax = nx * Math.cos(arc) + ux * Math.sin(arc), az = nz * Math.cos(arc) + uz * Math.sin(arc);
          position = v3(m[0] + ax * recul, 1.55, m[1] + az * recul);
          regard = v3(m[0], 1.35, m[1]);
          focale = 38;
          break;
        }
        case 'amorce': {
          if (!sujet || !cible) return cadrer(temps, positions, scene, t, { type: 'moyen', sujet: cadre.sujet });
          // Caméra derrière l'épaule de la cible, qui reste en amorce au premier plan.
          const [nx, nz, ux, uz] = cote(sujet, cible);
          const h = hauteurTete(cadre.cible);
          position = v3(cible[0] + ux * 1.5 + nx * 0.8, h + 0.1, cible[1] + uz * 1.5 + nz * 0.8);
          regard = v3(sujet[0] + nx * 0.15, hauteurTete(cadre.sujet) - 0.05, sujet[1] + nz * 0.15);
          focale = 32 + u * 3;
          break;
        }
        case 'moyen':
        case 'gros_plan':
        case 'plongee':
        case 'contre_plongee': {
          if (!sujet) return cadrer(temps, positions, scene, t, { type: 'large' });
          const r = positions[cadre.sujet].rig;
          // Face au personnage, légèrement de trois quarts.
          const a = r.orientation + (hash(cadre.sujet) > 0.5 ? 0.35 : -0.35);
          const fx = Math.sin(a), fz = Math.cos(a);
          const h = hauteurTete(cadre.sujet);
          if (cadre.type === 'moyen') {
            const recul = 3.1 - u * 0.25;
            position = v3(sujet[0] + fx * recul, h - 0.2, sujet[1] + fz * recul);
            regard = v3(sujet[0], h - 0.4, sujet[1]);
            focale = 36;
          } else if (cadre.type === 'gros_plan') {
            const recul = 2.1 - u * 0.15;
            position = v3(sujet[0] + fx * recul, h + 0.02, sujet[1] + fz * recul);
            regard = v3(sujet[0], h - 0.12, sujet[1]);
            focale = 30;
          } else if (cadre.type === 'plongee') {
            position = v3(sujet[0] + fx * 2.6, h + 2.6, sujet[1] + fz * 2.6);
            regard = v3(sujet[0], h - 0.6, sujet[1]);
            focale = 40;
          } else {
            position = v3(sujet[0] + fx * 2.0, 0.55, sujet[1] + fz * 2.0);
            regard = v3(sujet[0], h + 0.05, sujet[1]);
            focale = 38;
          }
          break;
        }
        case 'travelling': {
          if (!sujet) return cadrer(temps, positions, scene, t, { type: 'large' });
          const mv = positions[cadre.sujet].enMouvement;
          let dx = 1, dz = 0;
          if (mv) { const d = Math.hypot(mv.vers[0] - mv.de[0], mv.vers[1] - mv.de[1]) || 1; dx = (mv.vers[0] - mv.de[0]) / d; dz = (mv.vers[1] - mv.de[1]) / d; }
          let nx = -dz, nz = dx;
          if (nz < 0) { nx = -nx; nz = -nz; }
          position = v3(sujet[0] + nx * 5.2 - dx * 1.2, 1.7, sujet[1] + nz * 5.2 - dz * 1.2);
          regard = v3(sujet[0] + dx * 0.6, 1.2, sujet[1] + dz * 0.6);
          focale = 36;
          break;
        }
        default:
          position = v3(centre[0], 3.4, centre[1] + 9.5);
          regard = v3(centre[0], 1.1, centre[1]);
      }

      // Mise au point et ouverture : profondeur de champ plus courte sur les plans serrés.
      const OUVERTURES = { titre: 0.15, large: 0.15, grue: 0.12, deux: 0.5, amorce: 1.3, moyen: 0.7, gros_plan: 1.6,
                           plongee: 0.6, contre_plongee: 0.8, travelling: 0.5 };
      let ouverture = OUVERTURES[cadre.type] || 0.4;
      let focus = position.distanceTo(regard);
      if (cadre.type === 'amorce' && cible) {
        // Bascule de point : de l'épaule au premier plan vers le visage du locuteur.
        const premier = position.distanceTo(v3(cible[0], hauteurTete(cadre.cible), cible[1]));
        focus = lerp(premier, focus, lisser((t - debutPlan) / 0.8));
      }

      // Langage de caméra selon l'émotion de la réplique en cours.
      let aberration = 0;
      if (temps && temps.type === 'dialogue' && cadre.sujet === temps.personnage && !cadre.reaction) {
        const e = temps.emotion;
        const local = t - debutPlan;
        if (e === 'colere') {
          // Caméra à l'épaule nerveuse.
          const f = 0.035 * enveloppe(t, temps.debut, temps.fin, 0.3);
          position.x += (Math.sin(t * 23) + Math.sin(t * 37) * 0.5) * f;
          position.y += (Math.sin(t * 29 + 1) + Math.sin(t * 41) * 0.5) * f;
          regard.x += Math.sin(t * 19) * f * 0.5;
        } else if (e === 'peur') {
          // Travelling compensé (effet « Vertigo ») : la caméra recule pendant que la focale se resserre.
          const k = lisser(u);
          const dir = position.clone().sub(regard);
          const d0 = dir.length();
          const d1 = d0 * (1 + 0.9 * k);
          position.copy(regard).add(dir.multiplyScalar(d1 / d0));
          const demi = Math.atan(Math.tan(focale * Math.PI / 360) * d0 / d1);
          focale = demi * 360 / Math.PI;
          focus = d1;
        } else if (e === 'surprise') {
          // Zoom éclair au début de la réplique, avec un sursaut d'aberration.
          const k = lisser(local / 0.25);
          focale *= lerp(1, 0.72, k);
          aberration = (1 - lisser((local - 0.1) / 0.6)) * 0.03;
        } else if (e === 'chuchote' || e === 'tristesse') {
          ouverture *= 1.4;
        }
      }

      // Décors intérieurs : la caméra ne traverse pas les murs.
      if (scene.interieur) {
        position.x = clamp(position.x, -5.6, 5.6);
        position.z = clamp(position.z, -3.8, 9);
        position.y = clamp(position.y, 0.4, 3.7);
      }
      // Légère respiration de caméra « à l'épaule ».
      position.x += Math.sin(t * 0.7) * 0.02;
      position.y += Math.sin(t * 0.9 + 1) * 0.015;
      return { position, regard, focale, focus, ouverture, aberration, cadre };
    }

    // ---------- Composition 2D ----------

    function decouper(ctx, texte, largeurMax) {
      const mots = texte.split(/\s+/);
      const lignes = [];
      let courante = '';
      for (const m of mots) {
        const essai = courante ? courante + ' ' + m : m;
        if (ctx.measureText(essai).width > largeurMax && courante) { lignes.push(courante); courante = m; }
        else courante = essai;
      }
      if (courante) lignes.push(courante);
      return lignes;
    }

    // Interlettrage (pris en charge par les navigateurs récents ; ignoré sinon).
    function espacer(c, px) {
      if ('letterSpacing' in c) c.letterSpacing = `${px.toFixed(1)}px`;
    }

    function composer(t, info) {
      const W = sortie.width, H = sortie.height;
      ctx.drawImage(renderer.domElement, 0, 0, W, H);
      const plan = etat.plan;
      const echelle = H / 720;

      // Bandes cinéma 2.39:1.
      let bande = 0;
      if (etat.options.cinemascope) {
        bande = Math.round((H - W / 2.39) / 2);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, bande); ctx.fillRect(0, H - bande, W, bande);
      }

      // Fondus au noir entre les scènes.
      let noir = 0;
      if (info.scene) {
        const sc = info.scene;
        if (sc.index > 0) noir = Math.max(noir, 1 - clamp((t - sc.debut) / 0.7, 0, 1));
        noir = Math.max(noir, 1 - clamp((sc.fin - t) / 0.6, 0, 1));
      }

      // Carton de titre.
      const titre = plan.temps[0];
      if (titre && titre.type === 'titre' && t < titre.fin) {
        // Ouverture : on sort du noir sur le plan de grue, le titre apparaît en surimpression.
        const a = clamp(Math.min((t - 0.4) / 0.9, (titre.fin - t) / 0.8), 0, 1);
        ctx.fillStyle = `rgba(0,0,0,${clamp(1 - t / 1.6, 0, 1) * 0.6 + 0.35})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5efe4';
        ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18 * echelle;
        espacer(ctx, 0.06 * 58 * echelle);
        ctx.font = `600 ${Math.round(58 * echelle)}px Georgia, 'Times New Roman', serif`;
        ctx.fillText(plan.titre, W / 2, H / 2);
        espacer(ctx, 0.35 * 13 * echelle);
        ctx.font = `${Math.round(13 * echelle)}px Arial, sans-serif`;
        ctx.fillStyle = '#d8c9ec';
        ctx.fillText('UN FILM GÉNÉRÉ PAR LE STUDIO 3D', W / 2, H / 2 + 44 * echelle);
        const l = 140 * echelle * lisser(a);
        ctx.fillRect(W / 2 - l, H / 2 + 20 * echelle, l * 2, Math.max(1, echelle));
        espacer(ctx, 0);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      // Carton final.
      if (info.temps && info.temps.type === 'fin') {
        const u = t - info.temps.debut;
        const a = clamp((u - 0.8) / 1.2, 0, 1);
        ctx.fillStyle = `rgba(0,0,0,${a * 0.55})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5efe4';
        espacer(ctx, 0.4 * 46 * echelle);
        ctx.font = `600 ${Math.round(46 * echelle)}px Georgia, 'Times New Roman', serif`;
        ctx.fillText('FIN', W / 2, H / 2 + 16 * echelle);
        espacer(ctx, 0);
        ctx.globalAlpha = 1;
      }

      if (noir > 0) { ctx.fillStyle = `rgba(0,0,0,${noir})`; ctx.fillRect(0, 0, W, H); }

      // Carton de lieu en début de scène.
      if (info.temps && info.temps.type === 'etablissement') {
        const u = t - info.temps.debut;
        const a = clamp(Math.min((u - 0.3) / 0.5, (info.temps.fin - t) / 0.5), 0, 1);
        if (a > 0) {
          // Incrustation de lieu : filet d'accent et texte qui glisse légèrement.
          ctx.globalAlpha = a;
          ctx.textAlign = 'left';
          const glisse = (1 - lisser(a)) * 18 * echelle;
          const x = 44 * echelle - glisse, y = bande + 52 * echelle;
          ctx.fillStyle = '#b07ad8';
          ctx.fillRect(x - 14 * echelle, y - 30 * echelle, 3 * echelle, 46 * echelle);
          ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 10 * echelle;
          ctx.fillStyle = '#ffffff';
          espacer(ctx, 0.18 * 15 * echelle);
          ctx.font = `bold ${Math.round(15 * echelle)}px Arial, sans-serif`;
          ctx.fillText(info.scene.lieu.toUpperCase(), x, y - 8 * echelle);
          ctx.font = `${Math.round(12 * echelle)}px Arial, sans-serif`;
          ctx.fillStyle = '#d8d0e4';
          const moment = { jour: 'JOUR', aube: 'AUBE', crepuscule: 'CRÉPUSCULE', nuit: 'NUIT' }[info.scene.moment] || '';
          ctx.fillText(`SCÈNE ${info.scene.numero}${moment ? ' · ' + moment : ''} · ${info.scene.interieur ? 'INTÉRIEUR' : 'EXTÉRIEUR'}`, x, y + 12 * echelle);
          espacer(ctx, 0);
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }

      // Sous-titres.
      if (etat.options.sousTitres && info.dialogue) {
        const d = info.dialogue;
        const a = clamp(Math.min((t - d.debut) / 0.15, (d.fin - t) / 0.15), 0, 1);
        if (a > 0) {
          const perso = plan.personnages.find(p => p.id === d.personnage);
          const taille = Math.round(26 * echelle);
          ctx.font = `${taille}px Arial, sans-serif`;
          ctx.textAlign = 'center';
          const lignes = decouper(ctx, (d.emotion === 'chuchote' ? '(bas) ' : '') + d.texte, W * 0.72);
          const base = H - Math.max(bande, 0) - 34 * echelle - (lignes.length - 1) * taille * 1.25;
          ctx.globalAlpha = a;
          ctx.lineJoin = 'round';
          ctx.lineWidth = 3 * echelle;
          ctx.strokeStyle = 'rgba(0,0,0,0.7)';
          ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 8 * echelle;
          if (etat.options.nomsLocuteurs && perso) {
            espacer(ctx, 0.2 * 13 * echelle);
            ctx.font = `bold ${Math.round(13 * echelle)}px Arial, sans-serif`;
            ctx.fillStyle = perso.couleurRendu || '#ffd27f';
            ctx.fillText(perso.nom.toUpperCase(), W / 2, base - taille * 1.05);
            espacer(ctx, 0);
            ctx.font = `${taille}px Arial, sans-serif`;
          }
          ctx.fillStyle = '#ffffff';
          lignes.forEach((l, i) => {
            ctx.strokeText(l, W / 2, base + i * taille * 1.25);
            ctx.fillText(l, W / 2, base + i * taille * 1.25);
          });
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }
    }

    // ---------- API ----------

    function charger(plan) {
      for (const r of etat.personnages.values()) {
        scene3d.remove(r.groupe);
        r.groupe.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      }
      etat.personnages.clear();
      etat.plan = plan;
      etat.decorCourant = -1;
      etat.dernierT = null;
      for (const p of plan.personnages) {
        const r = creerPersonnage(p);
        etat.personnages.set(p.id, r);
        // Couleur lisible pour le nom dans les sous-titres.
        const c = new THREE.Color(p.couleur || TENUES[Math.floor(hash(p.id + 't') * TENUES.length)]);
        const hsl = {}; c.getHSL(hsl);
        p.couleurRendu = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s + 0.1), Math.max(0.62, hsl.l)).getStyle();
      }
    }

    function rendre(t, dt = 0) {
      if (!etat.plan) return null;
      const info = evaluer(t, dt);
      if (!info || !info.scene) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, sortie.width, sortie.height);
        return info;
      }
      const lumiere = appliquerEclairage(info.scene, t);
      animerMeteo(t, lumiere);
      const vue = cadrer(info.temps, info.positions, info.scene, t,
                         info.temps && info.temps.type === 'titre' ? { type: 'large', ouverture: true } : undefined);
      camera.position.copy(vue.position);
      camera.fov = vue.focale;
      camera.aspect = sortie.width / sortie.height;
      camera.updateProjectionMatrix();
      camera.lookAt(vue.regard);
      remplissage.position.copy(vue.position).lerp(vue.regard, 0.35);
      remplissage.position.y += 0.6;
      placerProjecteurs(vue, info, lumiere);
      if (etat.options.vfx && postProd) postProd.rendre(scene3d, camera, parametresVFX(vue, info, lumiere, t));
      else {
        renderer.setRenderTarget(null);
        renderer.toneMappingExposure = lumiere.p.expo;
        renderer.render(scene3d, camera);
      }
      composer(t, info);
      info.lumiere = lumiere;
      return info;
    }

    // Lumière principale de trois quarts face au sujet, contre-jour derrière lui pour détacher la silhouette.
    function placerProjecteurs(vue, info, lumiere) {
      const p = lumiere.p;
      const id = vue.cadre && vue.cadre.sujet && info.positions[vue.cadre.sujet] ? vue.cadre.sujet : null;
      const centre = id ? info.positions[id].pos : centreDe(info.positions);
      const r = id ? info.positions[id].rig : null;
      const h = r ? (r.bassin.position.y + 0.8) * r.echelle : 1.4;
      const tete = new THREE.Vector3(centre[0], h, centre[1]);
      const versCamera = new THREE.Vector3(vue.position.x - tete.x, 0, vue.position.z - tete.z).normalize();
      const lateral = new THREE.Vector3(-versCamera.z, 0, versCamera.x);
      projecteurCle.position.copy(tete).addScaledVector(versCamera, 2.0).addScaledVector(lateral, 1.6).add(new THREE.Vector3(0, 1.1, 0));
      projecteurCle.target.position.copy(tete);
      projecteurCle.color.copy(p.cle);
      projecteurCle.intensity = p.forceCle * (id ? 1 : 0.2) * (1 + lumiere.eclair);
      projecteurContre.position.copy(tete).addScaledVector(versCamera, -2.2).addScaledVector(lateral, -0.9).add(new THREE.Vector3(0, 1.3, 0));
      projecteurContre.target.position.copy(tete);
      projecteurContre.color.copy(p.contre);
      // Le contre-jour éclaire aussi le sol derrière le sujet : on le réserve aux plans serrés.
      const serre = { gros_plan: 1, amorce: 1, contre_plongee: 1, moyen: 0.7, plongee: 0.6, deux: 0.45 }[vue.cadre && vue.cadre.type] || 0.2;
      projecteurContre.intensity = id ? p.forceContre * serre : 0;
    }

    // Réglages de post-production : ambiance lumineuse + émotion de la réplique + optique du plan.
    const soleilEcran = new THREE.Vector3();
    function parametresVFX(vue, info, lumiere, t) {
      const p = lumiere.p;
      let sat = p.sat, contraste = p.contraste, vignette = 0.38;
      const ombres = p.ombres.clone(), lumieres = p.lumieres.clone();
      const d = info.dialogue;
      if (d) {
        const w = enveloppe(t, d.debut, d.fin, 0.6);
        const nuances = {
          colere: { sat: 1.05, contraste: 0.1, lumieres: [0.2, -0.04, -0.08] },
          peur: { sat: 0.75, contraste: 0.06, ombres: [-0.1, 0.12, 0.2] },
          tristesse: { sat: 0.65, contraste: -0.03, ombres: [-0.05, 0.0, 0.2], vignette: 0.18 },
          joie: { sat: 1.12, contraste: 0.02, lumieres: [0.15, 0.08, -0.03] },
          chuchote: { sat: 0.9, contraste: 0.04, vignette: 0.2 },
          surprise: { sat: 1.05, contraste: 0.06 }
        }[d.emotion];
        if (nuances) {
          sat *= lerp(1, nuances.sat, w);
          contraste += (nuances.contraste || 0) * w;
          vignette += (nuances.vignette || 0) * w;
          if (nuances.ombres) ombres.add(new THREE.Color(...nuances.ombres).multiplyScalar(w));
          if (nuances.lumieres) lumieres.add(new THREE.Color(...nuances.lumieres).multiplyScalar(w));
        }
      }
      // Rayons crépusculaires si le soleil est devant la caméra, en extérieur.
      let rayons = 0;
      const dirSoleil = new THREE.Vector3(p.dir[0], p.dir[1], p.dir[2]).normalize();
      if (!info.scene.interieur && p.rayons > 0) {
        soleilEcran.copy(camera.position).addScaledVector(dirSoleil, 80).project(camera);
        const devant = camera.getWorldDirection(new THREE.Vector3()).dot(dirSoleil);
        if (devant > 0) {
          const ecart = Math.max(Math.abs(soleilEcran.x), Math.abs(soleilEcran.y));
          rayons = p.rayons * clamp(1.6 - ecart, 0, 1) * clamp(devant * 2, 0, 1);
        }
      }
      return {
        seuil: p.seuil, bloom: p.bloom * (1 + lumiere.eclair * 2), trainee: p.bloom * 0.55,
        teinteTrainee: new THREE.Color(0.45, 0.62, 1), rayons, teinteRayons: p.soleil.clone(),
        soleil: new THREE.Vector2(soleilEcran.x * 0.5 + 0.5, soleilEcran.y * 0.5 + 0.5),
        exposition: p.expo * (1 + lumiere.eclair * 0.8), saturation: sat, contraste, ombres, lumieres,
        focus: vue.focus, ouverture: vue.ouverture, aberration: 0.0015 + vue.aberration,
        vignette, grain: 0.022, temps: t
      };
    }

    let postProd = null;
    try {
      postProd = racine.VFX ? racine.VFX.creerPostProd(THREE, renderer, largeur, hauteur) : null;
    } catch (e) {
      // Sans flottants ni textures de profondeur, on rend sans post-production.
      postProd = null;
    }

    function redimensionner(l, h) {
      sortie.width = l; sortie.height = h;
      renderer.setSize(l, h, false);
      if (postProd) postProd.redimensionner(l, h);
    }

    redimensionner(largeur, hauteur);

    return {
      charger, rendre, redimensionner,
      reglerOptions(o) { Object.assign(etat.options, o); },
      get vfxDisponible() { return !!postProd; },
      get plan() { return etat.plan; }
    };
  }

  racine.Stage = { creerPlateau, PRESETS };
})(typeof self !== 'undefined' ? self : this);
