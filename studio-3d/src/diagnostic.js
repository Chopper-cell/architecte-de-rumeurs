/*
 * Diagnostic de la machine (phase 0).
 * Mesure dans le navigateur : processeur, mémoire, carte graphique, WebGL 2, WebGPU,
 * encodeurs vidéo et audio (WebCodecs), voix disponibles, et fluidité réelle du studio
 * en 1080 × 1920 avec 1, 3 et 6 personnages, avec et sans post-production.
 * En déduit un profil (modeste / standard / confortable) et des réglages recommandés.
 *
 * La fonction `profiler` est pure (testable dans Node) ; `lancer` ne s'exécute que dans un navigateur.
 */
(function (racine, fabrique) {
  const api = fabrique(racine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.Diagnostic = api;
})(typeof self !== 'undefined' ? self : this, function (racine) {
  'use strict';

  const GPU_DEDIE = /nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|arc a\d/i;
  const GPU_LOGICIEL = /swiftshader|llvmpipe|software|basic render|microsoft basic/i;

  // Images par seconde mesurées → profil. Seuils (choix d'ingénierie, ajustables) :
  // confortable : 3 personnages avec post-production à 30 i/s ou plus en 1080 × 1920 ;
  // standard : 3 personnages sans post-production à 24 i/s ou plus ;
  // modeste : en dessous.
  function profiler(m) {
    const fps = (n, vfx) => {
      const r = (m.bancs || []).find(b => b.personnages === n && b.vfx === vfx);
      return r ? r.ips : 0;
    };
    const logiciel = GPU_LOGICIEL.test(m.gpu || '');
    let profil = 'modeste';
    if (!logiciel && fps(3, true) >= 30) profil = 'confortable';
    else if (!logiciel && fps(3, false) >= 24) profil = 'standard';

    const reglages = {
      modeste:     { apercu: '540 × 960', vfxApercu: false, ombres: false, personnagesConseilles: 3 },
      standard:    { apercu: '720 × 1280', vfxApercu: false, ombres: true, personnagesConseilles: 4 },
      confortable: { apercu: '1080 × 1920', vfxApercu: true, ombres: true, personnagesConseilles: 6 }
    }[profil];

    const h264 = (m.encodeurs || []).find(e => e.codec.startsWith('avc1') && e.pris);
    const aac = (m.encodeurs || []).find(e => e.codec.startsWith('mp4a') && e.pris);
    const remarques = [];
    if (logiciel) remarques.push('Rendu logiciel détecté : la carte graphique n\'est pas utilisée par le navigateur (accélération matérielle désactivée ?).');
    if (!m.webgl2) remarques.push('WebGL 2 indisponible : le studio ne peut pas fonctionner dans ce navigateur.');
    if (!h264) remarques.push('Encodeur H.264 non disponible dans ce navigateur : l\'export MP4 passera par FFmpeg (service local).');
    if (h264 && !aac) remarques.push('Encodeur AAC non disponible : le son de l\'export MP4 passera par FFmpeg, ou sera en Opus.');
    if (!m.voixFr) remarques.push('Aucune voix française du système : utiliser les voix neuronales Piper.');
    if (m.memoireGo && m.memoireGo < 8) remarques.push('Moins de 8 Go de mémoire signalés : éviter les scènes chargées.');

    return {
      profil, reglages, remarques,
      exportMp4: h264 ? (h264.materiel ? 'H.264 matériel dans le navigateur' : 'H.264 logiciel dans le navigateur') : 'FFmpeg requis',
      // L'IA locale dépend surtout de la mémoire et de la mémoire vidéo exactes, que le navigateur ne donne pas :
      // on ne conclut pas ici.
      iaLocale: 'à évaluer avec la quantité exacte de RAM et le modèle de carte graphique'
    };
  }

  // ---------- Mesures (navigateur) ----------

  function infosGenerales() {
    const n = racine.navigator || {};
    return {
      navigateur: n.userAgent || '',
      plateforme: (n.userAgentData && n.userAgentData.platform) || n.platform || '',
      coeurs: n.hardwareConcurrency || null,
      // Valeur volontairement arrondie (et parfois plafonnée) par le navigateur : approximative.
      memoireGo: n.deviceMemory || null,
      ecran: racine.screen ? `${racine.screen.width} × ${racine.screen.height} (×${racine.devicePixelRatio || 1})` : ''
    };
  }

  function infosWebGL() {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return { webgl2: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      webgl2: true,
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      gpuFabricant: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      textureMax: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      flottants: !!gl.getExtension('EXT_color_buffer_float'),
      echantillonsMsaa: gl.getParameter(gl.MAX_SAMPLES)
    };
  }

  async function infosWebGPU() {
    if (!racine.navigator || !navigator.gpu) return { webgpu: false };
    try {
      const a = await navigator.gpu.requestAdapter();
      if (!a) return { webgpu: false };
      const i = a.info || {};
      return { webgpu: true, webgpuAdaptateur: [i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'disponible' };
    } catch (e) { return { webgpu: false }; }
  }

  async function infosEncodeurs() {
    const res = [];
    const video = [
      ['avc1.640028', 'H.264 High (MP4, TikTok)'], ['avc1.42E028', 'H.264 Baseline'], ['vp09.00.40.08', 'VP9'], ['av01.0.08M.08', 'AV1']
    ];
    if (racine.VideoEncoder) {
      for (const [codec, nom] of video) {
        for (const acc of ['prefer-hardware', 'prefer-software']) {
          try {
            const r = await VideoEncoder.isConfigSupported({ codec, width: 1080, height: 1920, bitrate: 10e6, framerate: 30, hardwareAcceleration: acc });
            res.push({ codec, nom, materiel: acc === 'prefer-hardware', pris: !!r.supported });
          } catch (e) { res.push({ codec, nom, materiel: acc === 'prefer-hardware', pris: false }); }
        }
      }
    }
    if (racine.AudioEncoder) {
      for (const [codec, nom] of [['mp4a.40.2', 'AAC'], ['opus', 'Opus']]) {
        try {
          const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
          res.push({ codec, nom, materiel: false, pris: !!r.supported });
        } catch (e) { res.push({ codec, nom, materiel: false, pris: false }); }
      }
    }
    return { webcodecs: !!racine.VideoEncoder, encodeurs: res };
  }

  function infosVoix() {
    return new Promise(ok => {
      const s = racine.speechSynthesis;
      if (!s) return ok({ voixFr: 0, voix: [] });
      const lire = () => {
        const fr = s.getVoices().filter(v => /^fr/i.test(v.lang));
        ok({ voixFr: fr.length, voix: fr.map(v => v.name) });
      };
      if (s.getVoices().length) lire();
      else { s.addEventListener('voiceschanged', lire, { once: true }); setTimeout(lire, 1500); }
    });
  }

  // Banc d'essai : rendu réel de personnages cartoon en 1080 × 1920, synchronisé à chaque image.
  async function banc(THREE, n, vfx, images = 45) {
    const largeur = 1080, hauteur = 1920;
    const renderer = new THREE.WebGLRenderer({ antialias: !vfx });
    renderer.setPixelRatio(1);
    renderer.setSize(largeur, hauteur, false);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9cc9f0');
    scene.add(new THREE.HemisphereLight('#ffffff', '#776655', 1.4));
    const soleil = new THREE.DirectionalLight('#fff2dd', 2.5);
    soleil.position.set(4, 8, 5); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048);
    scene.add(soleil);
    const outils = racine.Personnages.creerOutils(THREE);
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshToonMaterial({ color: '#b3a898', gradientMap: outils.paliers }));
    sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);
    const rigs = [];
    for (let i = 0; i < n; i++) {
      const { fiche } = racine.Bible.normaliser({ id: 'banc' + i, nom: 'Banc ' + i, attributs: {} });
      const rig = racine.Personnages.construire(THREE, outils, fiche);
      const g = new THREE.Group(); g.add(rig.racine);
      g.position.set((i % 3 - 1) * 1.3, 0, -Math.floor(i / 3) * 1.6);
      scene.add(g);
      rigs.push(rig);
    }
    const camera = new THREE.PerspectiveCamera(40, largeur / hauteur, 0.1, 100);
    camera.position.set(0, 1.6, 6.5); camera.lookAt(0, 1.1, 0);
    const post = vfx && racine.VFX ? racine.VFX.creerPostProd(THREE, renderer, largeur, hauteur) : null;
    const params = {
      seuil: 1, bloom: 0.5, trainee: 0.3, teinteTrainee: new THREE.Color(0.5, 0.6, 1), rayons: 0, teinteRayons: new THREE.Color(1, 1, 1),
      soleil: new THREE.Vector2(0.5, 0.5), exposition: 1, saturation: 1, contraste: 1, ombres: new THREE.Color(0, 0, 0),
      lumieres: new THREE.Color(0, 0, 0), focus: 6, ouverture: 0.6, aberration: 0.002, vignette: 0.35, grain: 0.02, temps: 0
    };
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const image = k => {
      for (const r of rigs) {
        racine.Personnages.reinitialiser(r);
        racine.Personnages.appliquerPose(r, { epauleD: [-0.6 + Math.sin(k * 0.2) * 0.3, 0, -0.2], tete: [0, Math.sin(k * 0.1) * 0.2, 0] }, 1);
        racine.Personnages.expression(r, 'joie', 0.5 + 0.5 * Math.sin(k * 0.15));
      }
      if (post) { params.temps = k / 30; post.rendre(scene, camera, params); } else renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // force la fin du rendu de l'image
    };
    for (let k = 0; k < 5; k++) image(k); // préchauffage (compilation des shaders)
    const debut = performance.now();
    for (let k = 0; k < images; k++) {
      image(k);
      if (k % 10 === 9) await new Promise(r => setTimeout(r, 0)); // laisse l'interface respirer
    }
    const ms = (performance.now() - debut) / images;
    renderer.dispose();
    renderer.forceContextLoss();
    return { personnages: n, vfx, msParImage: Math.round(ms * 10) / 10, ips: Math.round(1000 / ms * 10) / 10 };
  }

  async function lancer(THREE, progression = () => {}) {
    const m = { date: new Date().toISOString(), ...infosGenerales() };
    progression('Carte graphique…');
    Object.assign(m, infosWebGL());
    Object.assign(m, await infosWebGPU());
    progression('Encodeurs vidéo et audio…');
    Object.assign(m, await infosEncodeurs());
    progression('Voix…');
    Object.assign(m, await infosVoix());
    m.bancs = [];
    if (m.webgl2) {
      for (const vfx of [false, true]) {
        for (const n of [1, 3, 6]) {
          progression(`Banc d'essai : ${n} personnage${n > 1 ? 's' : ''}, ${vfx ? 'avec' : 'sans'} post-production…`);
          await new Promise(r => setTimeout(r, 30));
          m.bancs.push(await banc(THREE, n, vfx));
        }
      }
    }
    m.resultat = profiler(m);
    return m;
  }

  return { profiler, lancer };
});
