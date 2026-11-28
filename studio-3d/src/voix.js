/*
 * Voix des personnages : voix d'homme et de femme, avec intonation selon l'émotion.
 *
 * Deux moteurs :
 * - « navigateur » : synthèse vocale du système (Web Speech API). Gratuit, hors ligne, qualité
 *   variable selon l'appareil ; le son ne peut pas être enregistré dans la vidéo exportée.
 * - « piper » : voix neuronales Piper calculées sur l'ordinateur (ONNX Runtime + phonémiseur
 *   espeak-ng en WebAssembly). Les modèles (plusieurs dizaines de Mo chacun) sont téléchargés
 *   depuis Hugging Face à la première utilisation puis gardés en cache (IndexedDB) ; le son est
 *   mixé dans une piste audio synchronisée, enregistrée dans la vidéo.
 *
 * La partie « choix des voix » est pure (testable dans Node) ; le reste ne s'exécute que dans un navigateur.
 */
(function (racine, fabrique) {
  const api = fabrique(racine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.Voix = api;
})(typeof self !== 'undefined' ? self : this, function (racine) {
  'use strict';

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function hash(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }

  function sansAccents(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  // ---------- Intonation selon l'émotion ----------
  // debit : vitesse ; hauteur : hauteur de voix ; volume ; pause : silence ajouté après la réplique (s).
  const PROSODIE = {
    neutre:     { debit: 1.0,  hauteur: 1.0,  volume: 1.0,  pause: 0.15 },
    joie:       { debit: 1.06, hauteur: 1.08, volume: 1.0,  pause: 0.12 },
    colere:     { debit: 1.1,  hauteur: 0.95, volume: 1.0,  pause: 0.1 },
    tristesse:  { debit: 0.86, hauteur: 0.93, volume: 0.8,  pause: 0.35 },
    peur:       { debit: 1.14, hauteur: 1.1,  volume: 0.9,  pause: 0.1 },
    surprise:   { debit: 1.04, hauteur: 1.14, volume: 1.0,  pause: 0.15 },
    inquietude: { debit: 0.97, hauteur: 1.03, volume: 0.9,  pause: 0.2 },
    chuchote:   { debit: 0.92, hauteur: 1.0,  volume: 0.45, pause: 0.2 },
    ironie:     { debit: 0.94, hauteur: 0.98, volume: 1.0,  pause: 0.2 },
    calme:      { debit: 0.92, hauteur: 0.98, volume: 0.9,  pause: 0.25 }
  };

  function prosodie(voixPerso, emotion) {
    const e = PROSODIE[emotion] || PROSODIE.neutre;
    const v = voixPerso || { hauteur: 1, debit: 1 };
    return { debit: e.debit * (v.debit || 1), hauteur: e.hauteur * (v.hauteur || 1), volume: e.volume, pause: e.pause };
  }

  // ---------- Catalogue Piper (voix françaises) ----------
  const PIPER_HF = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main';
  const PIPER_MODELES = {
    'fr_FR-siwis-medium': 'fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx',
    'fr_FR-upmc-medium': 'fr/fr_FR/upmc/medium/fr_FR-upmc-medium.onnx',
    'fr_FR-tom-medium': 'fr/fr_FR/tom/medium/fr_FR-tom-medium.onnx',
    'fr_FR-gilles-low': 'fr/fr_FR/gilles/low/fr_FR-gilles-low.onnx'
  };
  // Ordre de préférence par genre. upmc contient deux locuteurs (« jessica », « pierre »).
  const PIPER_VOIX = {
    femme: [{ modele: 'fr_FR-siwis-medium', nom: 'Siwis' }, { modele: 'fr_FR-upmc-medium', locuteur: 'jessica', nom: 'Jessica (UPMC)' }],
    homme: [{ modele: 'fr_FR-tom-medium', nom: 'Tom' }, { modele: 'fr_FR-upmc-medium', locuteur: 'pierre', nom: 'Pierre (UPMC)' }, { modele: 'fr_FR-gilles-low', nom: 'Gilles' }]
  };

  // ---------- Voix du navigateur : genre et naturel d'après le nom ----------
  const PRENOMS_FEMININS = ['amelie', 'audrey', 'aurelie', 'celine', 'denise', 'eloise', 'elise', 'hortense', 'julie', 'lea', 'marie',
    'virginie', 'sylvie', 'brigitte', 'charline', 'coralie', 'jacqueline', 'josephine', 'yvette', 'ariane', 'vivienne', 'chantal',
    'caroline', 'manon', 'chloe', 'juliette', 'celeste', 'aurore', 'agnes', 'sandy', 'flo', 'grandma', 'shelley', 'female', 'femme'];
  const PRENOMS_MASCULINS = ['thomas', 'jacques', 'daniel', 'henri', 'paul', 'claude', 'jerome', 'antoine', 'jean', 'alain', 'fabrice',
    'gerard', 'maurice', 'remy', 'yves', 'guillaume', 'nicolas', 'mathieu', 'denis', 'louis', 'eddy', 'reed', 'rocko', 'grandpa', 'male', 'homme'];

  function genreVoixNavigateur(nom) {
    const n = sansAccents(nom).replace(/[^a-z ]/g, ' ');
    const mots = n.split(/\s+/);
    if (mots.some(m => PRENOMS_FEMININS.includes(m))) return 'femme';
    if (mots.some(m => PRENOMS_MASCULINS.includes(m))) return 'homme';
    if (/google/.test(n)) return 'femme'; // « Google français » est une voix féminine
    return 'inconnu';
  }

  function naturelVoixNavigateur(v) {
    const n = sansAccents(v.name);
    let score = 0;
    if (/natural|neural|naturel/.test(n)) score += 5;
    if (/online|premium|enhanced|ameliore|multilingual/.test(n)) score += 3;
    if (/google/.test(n)) score += 2;
    if (v.localService === false) score += 1;
    if (/compact|espeak|robot/.test(n)) score -= 3;
    if (/^fr-fr/i.test(v.lang)) score += 1;
    return score;
  }

  /*
   * Attribue une voix à chaque personnage.
   * personnages : [{ id, nom, voix: { genre, timbre, hauteur, debit } }] (fiche.voix de la bible)
   * voixNavigateur : liste SpeechSynthesisVoice (ou objets { name, lang, localService })
   * Renvoie Map id → { genre, navigateur: { voix, hauteurCompensee }, piper: { modele, locuteur, nom } }
   */
  function attribuer(personnages, voixNavigateur = []) {
    const fr = voixNavigateur.filter(v => /^fr/i.test(v.lang))
      .map(v => ({ v, genre: genreVoixNavigateur(v.name), score: naturelVoixNavigateur(v) }))
      .sort((a, b) => b.score - a.score);
    const compteurs = { navigateur: { homme: 0, femme: 0 }, piper: { homme: 0, femme: 0 } };
    const resultat = new Map();
    for (const p of personnages) {
      const vp = p.voix || {};
      let genre = vp.genre === 'homme' || vp.genre === 'femme' ? vp.genre : (hash(p.id + 'voix') < 0.5 ? 'femme' : 'homme');
      // Navigateur : la voix la plus naturelle du bon genre, différente pour chaque personnage tant que possible.
      const candidates = fr.filter(x => x.genre === genre);
      let choix = null, compense = 1;
      if (candidates.length) {
        choix = candidates[compteurs.navigateur[genre]++ % candidates.length].v;
      } else if (fr.length) {
        // Aucune voix de ce genre sur l'appareil : on en prend une autre et on corrige la hauteur.
        choix = (fr.find(x => x.genre === 'inconnu') || fr[0]).v;
        compense = genre === 'homme' ? 0.75 : 1.25;
      }
      const liste = PIPER_VOIX[genre];
      const piper = liste[compteurs.piper[genre]++ % liste.length];
      resultat.set(p.id, { genre, navigateur: { voix: choix, hauteurCompensee: compense }, piper });
    }
    return resultat;
  }

  // ---------- Moteur navigateur ----------

  function creerMoteurNavigateur() {
    const synth = racine && racine.speechSynthesis;
    return {
      disponible: !!synth,
      voix() { return synth ? synth.getVoices() : []; },
      quandPret(rappel) {
        if (!synth) return;
        if (synth.getVoices().length) rappel();
        synth.addEventListener('voiceschanged', rappel);
      },
      parler(texte, attribution, voixPerso, emotion) {
        if (!synth) return;
        synth.cancel();
        const pr = prosodie(voixPerso, emotion);
        const u = new SpeechSynthesisUtterance(texte);
        u.lang = 'fr-FR';
        if (attribution && attribution.navigateur.voix) u.voice = attribution.navigateur.voix;
        const compense = attribution ? attribution.navigateur.hauteurCompensee : 1;
        u.pitch = clamp(pr.hauteur * compense, 0.1, 2);
        u.rate = clamp(pr.debit * 1.02, 0.5, 2);
        u.volume = clamp(pr.volume, 0, 1);
        synth.speak(u);
      },
      arreter() { if (synth) synth.cancel(); }
    };
  }

  // ---------- Moteur Piper (voix neuronales locales) ----------

  const ORT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
  const PHONEMISEUR = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

  function chargerScript(url) {
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = url; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => ok(); s.onerror = () => ko(new Error('Chargement impossible : ' + url));
      document.head.appendChild(s);
    });
  }

  // Cache persistant des modèles (IndexedDB), avec repli en mémoire si indisponible.
  function creerCache() {
    const memoire = new Map();
    let base = null;
    const ouvrir = () => base || (base = new Promise(ok => {
      try {
        const r = indexedDB.open('studio3d-voix', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('fichiers');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ok(null);
      } catch (e) { ok(null); }
    }));
    return {
      async lire(cle) {
        if (memoire.has(cle)) return memoire.get(cle);
        const db = await ouvrir();
        if (!db) return null;
        return new Promise(ok => {
          try {
            const r = db.transaction('fichiers').objectStore('fichiers').get(cle);
            r.onsuccess = () => { if (r.result) memoire.set(cle, r.result); ok(r.result || null); };
            r.onerror = () => ok(null);
          } catch (e) { ok(null); }
        });
      },
      async ecrire(cle, valeur) {
        memoire.set(cle, valeur);
        const db = await ouvrir();
        if (!db) return;
        try { db.transaction('fichiers', 'readwrite').objectStore('fichiers').put(valeur, cle); } catch (e) { /* quota ou mode privé : mémoire seule */ }
      }
    };
  }

  async function telecharger(url, progression) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Téléchargement refusé (${r.status}) : ${url}`);
    const total = +(r.headers.get('Content-Length') || 0);
    if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
    const lecteur = r.body.getReader();
    const morceaux = [];
    let recu = 0;
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      morceaux.push(value); recu += value.length;
      if (progression) progression(recu, total);
    }
    const tout = new Uint8Array(recu);
    let k = 0;
    for (const m of morceaux) { tout.set(m, k); k += m.length; }
    return tout;
  }

  function creerMoteurPiper() {
    const cache = creerCache();
    const sessions = new Map();   // modèle → { session, config }
    const audios = new Map();     // clé (modèle|locuteur|vitesse|texte) → { donnees, frequence }
    let pret = null;

    function initialiser() {
      if (pret) return pret;
      pret = (async () => {
        if (!racine.ort) await chargerScript(ORT_URL + 'ort.min.js');
        racine.ort.env.wasm.wasmPaths = ORT_URL;
        // Sans isolation cross-origin (cas d'un fichier ouvert localement), un seul fil de calcul.
        racine.ort.env.wasm.numThreads = racine.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
        if (!racine.createPiperPhonemize) await chargerScript(PHONEMISEUR + '.js');
      })();
      pret.catch(() => { pret = null; });
      return pret;
    }

    async function modele(nom, progression) {
      if (sessions.has(nom)) return sessions.get(nom);
      const url = `${PIPER_HF}/${PIPER_MODELES[nom]}`;
      let octets = await cache.lire(url);
      if (!octets) { octets = await telecharger(url, progression); await cache.ecrire(url, octets); }
      let configOctets = await cache.lire(url + '.json');
      if (!configOctets) { configOctets = await telecharger(url + '.json'); await cache.ecrire(url + '.json', configOctets); }
      const config = JSON.parse(new TextDecoder().decode(configOctets));
      const session = await racine.ort.InferenceSession.create(octets);
      const entree = { session, config };
      sessions.set(nom, entree);
      return entree;
    }

    // Texte → identifiants de phonèmes, via espeak-ng compilé en WebAssembly.
    function phonemes(texte, voixEspeak) {
      return new Promise((ok, ko) => {
        let fini = false;
        racine.createPiperPhonemize({
          print: ligne => { if (!fini) { fini = true; ok(JSON.parse(ligne).phoneme_ids); } },
          printErr: m => { if (!fini && /error/i.test(m)) { fini = true; ko(new Error(m)); } },
          locateFile: f => f.endsWith('.wasm') ? PHONEMISEUR + '.wasm' : f.endsWith('.data') ? PHONEMISEUR + '.data' : f
        }).then(module => {
          module.callMain(['-l', voixEspeak, '--input', JSON.stringify([{ text: texte }]), '--espeak_data', '/espeak-ng-data']);
        }).catch(e => { if (!fini) { fini = true; ko(e); } });
      });
    }

    return {
      // Prépare les modèles nécessaires (téléchargement avec progression).
      async preparer(modeles, progression) {
        await initialiser();
        let i = 0;
        for (const nom of modeles) {
          await modele(nom, (recu, total) => progression && progression({ modele: nom, index: i, nombre: modeles.length, recu, total }));
          i++;
        }
      },

      // Synthèse d'une réplique ; renvoie { donnees: Float32Array, frequence }.
      async synthetiser(texte, voixPiper, debit = 1) {
        await initialiser();
        const cle = `${voixPiper.modele}|${voixPiper.locuteur || ''}|${debit.toFixed(2)}|${texte}`;
        if (audios.has(cle)) return audios.get(cle);
        const { session, config } = await modele(voixPiper.modele);
        const ids = await phonemes(texte.trim(), config.espeak.voice);
        const ort = racine.ort;
        const i = config.inference;
        const entrees = {
          input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
          input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
          scales: new ort.Tensor('float32', Float32Array.from([i.noise_scale, i.length_scale / debit, i.noise_w]), [3])
        };
        const carte = config.speaker_id_map || {};
        if (Object.keys(carte).length) {
          const sid = voixPiper.locuteur && voixPiper.locuteur in carte ? carte[voixPiper.locuteur] : 0;
          entrees.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(sid)]), [1]);
        }
        const sortie = await session.run(entrees);
        const audio = { donnees: Float32Array.from(sortie.output.data), frequence: config.audio.sample_rate };
        audios.set(cle, audio);
        return audio;
      }
    };
  }

  // ---------- Piste audio synchronisée (lecture + export vidéo) ----------

  function creerPiste() {
    let ctx = null, sortie = null, destination = null;
    let elements = [];   // { debut, buffer, vitesse, volume }
    let sources = [];
    let tDepart = 0, horlogeDepart = 0, enCours = false;

    function contexte() {
      if (!ctx) {
        const AC = racine.AudioContext || racine.webkitAudioContext;
        ctx = new AC();
        sortie = ctx.createGain();
        sortie.connect(ctx.destination);
        destination = ctx.createMediaStreamDestination();
        sortie.connect(destination);
      }
      return ctx;
    }

    return {
      // elements : [{ debut (s), audio: { donnees, frequence }, vitesse, volume }]
      definir(liste) {
        const c = contexte();
        elements = liste.map(e => {
          const buffer = c.createBuffer(1, e.audio.donnees.length, e.audio.frequence);
          buffer.copyToChannel(e.audio.donnees, 0);
          return { debut: e.debut, buffer, vitesse: e.vitesse || 1, volume: e.volume == null ? 1 : e.volume };
        });
      },
      vide() { return !elements.length; },
      jouer(t) {
        const c = contexte();
        this.arreter();
        if (c.state === 'suspended') c.resume();
        const maintenant = c.currentTime + 0.05;
        tDepart = t; horlogeDepart = maintenant; enCours = true;
        for (const e of elements) {
          const duree = e.buffer.duration / e.vitesse;
          if (e.debut + duree <= t) continue;
          const src = c.createBufferSource();
          src.buffer = e.buffer;
          src.playbackRate.value = e.vitesse;
          const gain = c.createGain();
          gain.gain.value = e.volume;
          src.connect(gain); gain.connect(sortie);
          const decalage = Math.max(0, t - e.debut) * e.vitesse;
          src.start(maintenant + Math.max(0, e.debut - t), decalage);
          sources.push(src);
        }
      },
      arreter() {
        for (const s of sources) { try { s.stop(); } catch (e) { /* déjà arrêtée */ } }
        sources = [];
        enCours = false;
      },
      // Temps de lecture piloté par l'horloge audio (évite toute dérive entre image et son).
      temps() { return enCours && ctx ? tDepart + Math.max(0, ctx.currentTime - horlogeDepart) : null; },
      flux() { contexte(); return destination.stream; }
    };
  }

  return {
    PROSODIE, PIPER_VOIX, PIPER_MODELES, prosodie, attribuer, genreVoixNavigateur, naturelVoixNavigateur,
    creerMoteurNavigateur, creerMoteurPiper, creerPiste
  };
});
