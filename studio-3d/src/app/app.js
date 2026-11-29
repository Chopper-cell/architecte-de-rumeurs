/*
 * Interface du studio : éditeur, lecture, découpage, voix et exports.
 */
import * as THREE from 'three';
import * as ScenarioParser from '../scenario/parser.js';
import * as Director from '../scenario/director.js';
import * as Stage from '../scene/stage.js';
import * as Voix from '../audio/voix.js';
import * as Atelier from '../personnages/atelier.js';
import SCENARIO_EXEMPLE from '../scenario/exemple.js';
import { HISTOIRES } from '../scenario/histoires.js';
import * as Projet from '../noyau/projet.ts';
import { Historique, chargerHistoire, modifierScenario, reglerOption, remplacerProjet, changerFormat, retoucherTemps, retoucherScene, effacerRetouches } from '../noyau/commandes.ts';
import { creerTimeline } from '../interface/timeline.js';
import { creerGestionScenes } from '../interface/scenes.js';
import { creerSelecteurChapitres } from '../interface/chapitres.js';
import * as Cadrage from '../scene/cadrage.ts';
import * as Mp4 from '../export/mp4.ts';
import { Bibliotheque } from '../bibliotheque/bibliotheque.ts';
import { Stockage, supportIndexedDB } from '../noyau/stockage.ts';
import { exporterBible } from '../narration/export-markdown.ts';

const racine = globalThis;


const $ = sel => document.querySelector(sel);
// Enregistrement automatique du projet (et ancienne clé du prototype, migrée au premier lancement).
const CLE_PROJET = 'studio3d.projet';
const CLE_ANCIEN_SCENARIO = 'studio3d.scenario';

const COULEURS_TYPES = { titre: '#5b4a6e', etablissement: '#3c6e71', dialogue: '#7b3f98', action: '#c27c2c', pause: '#555', fin: '#8a3b2e' };
const NOMS_PLANS = {
  titre: 'Titre', large: 'Plan large', deux: 'Plan à deux', amorce: 'Champ / contrechamp', moyen: 'Plan moyen',
  gros_plan: 'Gros plan', plongee: 'Plongée', contre_plongee: 'Contre-plongée', travelling: 'Travelling', grue: 'Plan de grue'
};

function formaterTemps(s) {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}

function telecharger(nom, contenu, type) {
  const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function nomFichier(titre, extension) {
  return (ScenarioParser.identifiant(titre) || 'sequence') + '.' + extension;
}

async function demarrer() {
    const editeur = $('#scenario');
  const canvas = $('#rendu');
  const curseur = $('#curseur');
  const affichageTemps = $('#temps');
  const boutonLecture = $('#lecture');
  const listeDecoupage = $('#decoupage');
  const frise = $('#frise');
  const tete = $('#tete-lecture');
  const messages = $('#messages');
  const etatExport = $('#etat-export');

  if (!THREE) {
    messages.innerHTML = '<li class="erreur">Three.js n\'a pas pu être chargé (vendor/three.min.js manquant).</li>';
    return;
  }

  // ---------- Projet : source de vérité, modifié uniquement par des commandes ----------
  // Enregistrement automatique dans IndexedDB (copies de sécurité horodatées) ; l'ancien enregistrement
  // dans localStorage (versions précédentes du studio) est repris une fois, puis migré.
  let stockage = null;
  try { if (typeof indexedDB !== 'undefined') stockage = new Stockage(supportIndexedDB()); } catch (e) { stockage = null; }
  let alerteDemarrage = '';
  async function projetInitial() {
    if (stockage) {
      try {
        const { projet, erreur } = await stockage.chargerCourant();
        if (projet) return projet;
        if (erreur) alerteDemarrage = `Le projet enregistré n'a pas pu être relu (${erreur}) : restaure une copie de sécurité si besoin.`;
      } catch (e) { stockage = null; }
    }
    try {
      const enregistre = localStorage.getItem(CLE_PROJET);
      if (enregistre) return Projet.charger(enregistre);
      const ancien = localStorage.getItem(CLE_ANCIEN_SCENARIO);
      if (ancien) return Projet.migrer(ancien);
    } catch (e) { /* stockage indisponible ou projet illisible : on repart de l'exemple */ }
    return Projet.nouveauProjet(SCENARIO_EXEMPLE);
  }
  const historique = new Historique(await projetInitial());
  const scenarioCourant = () => Projet.scenarioCourant(historique.projet);
  const retouchesCourantes = () => Projet.retouchesCourantes(historique.projet);
  editeur.value = scenarioCourant();

  // Toute modification passe par ici : une commande refusée (chapitre validé, référence manquante…) est
  // expliquée à l'utilisateur au lieu d'interrompre l'interface.
  function executer(commande) {
    try {
      return historique.executer(commande);
    } catch (e) {
      etatExport.textContent = e.message;
      if (editeur.value !== scenarioCourant()) editeur.value = scenarioCourant();
      return historique.projet;
    }
  }

  let plateau;
  try {
    plateau = Stage.creerPlateau(THREE, { canvas, largeur: 1280, hauteur: 720 });
  } catch (e) {
    messages.innerHTML = `<li class="erreur">WebGL indisponible dans ce navigateur : ${e.message}</li>`;
    return;
  }

  let plan = null;
  let t = 0;
  let lecture = false;
  let dernierInstant = null;
  let dernierTempsParle = null;
  let enregistrement = null;

  // ---------- Voix ----------
  const V = Voix;
  const moteurNavigateur = V.creerMoteurNavigateur();
  const moteurPiper = V.creerMoteurPiper();
  const piste = V.creerPiste();
  let moteurVoix = historique.projet.reglages.voix;   // 'aucune' | 'navigateur' | 'piper'
  let attributions = new Map();          // id personnage → voix attribuées
  const sons = new Map();                // clé de réplique → { audio, vitesse, volume, duree }
  let preparationEnCours = false;

  function fichesVoix() {
    return plateau.conformite().map(c => ({ id: c.fiche.id, nom: c.nom, voix: c.fiche.voix }));
  }

  function attribuerVoix() {
    attributions = V.attribuer(fichesVoix(), moteurNavigateur.voix());
  }

  // Durées réelles des voix neuronales, pour caler les répliques sur le son.
  function dureesVoix() {
    if (moteurVoix !== 'piper') return {};
    const d = {};
    for (const [cle, son] of sons) d[cle] = son.duree;
    return d;
  }

  // Répliques synthétisées placées au début de leur plan (lecture et export).
  function elementsAudio() {
    const elements = [];
    let manquantes = 0;
    for (const b of plan.temps) {
      if (b.type !== 'dialogue') continue;
      const son = sons.get(Director.cleReplique(b.personnage, b.texte));
      if (son) elements.push({ debut: b.debut, audio: son.audio, vitesse: son.vitesse, volume: son.volume });
      else manquantes++;
    }
    return { elements: moteurVoix === 'piper' ? elements : [], manquantes };
  }

  function construirePiste() {
    const { elements, manquantes } = elementsAudio();
    piste.definir(elements);
    return manquantes;
  }

  // ---------- Génération ----------

  // ---------- Timeline et scènes (phase 2) : les retouches du réalisateur ----------
  const timeline = creerTimeline({
    conteneur: $('#timeline'), inspecteur: $('#inspecteur'), zoom: $('#tl-zoom'),
    nomsPlans: NOMS_PLANS, couleurs: COULEURS_TYPES, sauter: x => sauter(x), temps: () => t,
    retoucher: (cle, changements, description) => executer(retoucherTemps(cle, changements, description))
  });
  const gestionScenes = creerGestionScenes({
    liste: $('#liste-scenes'), sol: $('#plan-sol'), etat: $('#etat-sol'), reinitialiser: $('#positions-auto'),
    sauter: x => sauter(x), retouches: () => retouchesCourantes(),
    retoucher: (index, changements, description) => executer(retoucherScene(index, changements, description))
  });
  let retouchesAppliquees = null;

  function generer() {
    const scenario = ScenarioParser.analyser(scenarioCourant());
    retouchesAppliquees = retouchesCourantes();
    plan = Director.construirePlan(scenario, { durees: dureesVoix(), retouches: retouchesAppliquees });
    plateau.charger(plan);
    attribuerVoix();
    const manquantes = construirePiste();
    if (moteurVoix === 'piper' && !preparationEnCours) {
      $('#etat-voix').textContent = manquantes
        ? `${manquantes} réplique${manquantes > 1 ? 's' : ''} sans voix neuronale : clique sur « Préparer les voix ».`
        : 'Voix neuronales prêtes, synchronisées et incluses dans l\'export vidéo.';
    }
    curseur.max = plan.duree;
    t = Math.min(t, plan.duree);
    afficherDecoupage();
    afficherMessages(scenario);
    timeline.afficher(plan);
    gestionScenes.afficher(plan);
    const n = Object.keys(retouchesAppliquees.temps).length + Object.keys(retouchesAppliquees.scenes).length;
    $('#tout-automatique').disabled = n === 0;
    $('#etat-retouches').textContent = n ? `${n} retouche${n > 1 ? 's' : ''} du réalisateur appliquée${n > 1 ? 's' : ''} au plan automatique.` : 'Plan entièrement automatique.';
    rendre(0);
  }

  function afficherMessages() {
    const s = plan.scenes.length, d = plan.temps.filter(b => b.type === 'dialogue').length;
    const items = [`<li class="ok">${s} scène${s > 1 ? 's' : ''}, ${plan.personnages.length} personnage${plan.personnages.length > 1 ? 's' : ''}, ${d} réplique${d > 1 ? 's' : ''}, ${plan.temps.length} plans — durée ${formaterTemps(plan.duree)}.</li>`];
    // Règle absolue du studio : chaque personnage est contrôlé par la bible graphique.
    const controles = plateau.conformite();
    const valides = controles.filter(c => c.rapport.conforme && c.audit.ratio === 1).length;
    items.push(`<li class="${valides === controles.length ? 'ok' : 'erreur'}">Bible graphique : ${valides}/${controles.length} personnage${controles.length > 1 ? 's' : ''} conforme${valides > 1 ? 's' : ''}, cartoon intégral (${controles.map(c => `${echapper(c.nom)} ${Math.round(c.audit.ratio * 100)} %`).join(', ')}).</li>`);
    for (const c of controles) for (const x of c.rapport.corrections) items.push(`<li class="alerte">${echapper(c.nom)} : ${echapper(x)}${c.modele ? ' (Blender)' : ''}.</li>`);
    for (const c of controles.filter(x => x.modele)) items.push(`<li class="ok">${echapper(c.nom)} : modèle Blender « ${echapper(c.modele)} ».</li>`);
    for (const a of plan.avertissements) items.push(`<li class="alerte">${echapper(a)}</li>`);
    // Distribution des voix.
    for (const c of controles) {
      const a = attributions.get(c.fiche.id);
      if (!a) continue;
      const nav = a.navigateur.voix ? a.navigateur.voix.name : 'aucune voix française sur cet appareil';
      items.push(`<li class="ok">Voix de ${echapper(c.nom)} : ${a.genre}${c.fiche.voix.timbre ? ', ' + c.fiche.voix.timbre : ''} — navigateur : ${echapper(nav)} · neuronale : Piper ${echapper(a.piper.nom)}.</li>`);
    }
    messages.innerHTML = items.join('');
  }

  function echapper(x) {
    return String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function afficherDecoupage() {
    frise.querySelectorAll('.segment').forEach(e => e.remove());
    listeDecoupage.innerHTML = '';
    plan.temps.forEach((b, i) => {
      const seg = document.createElement('div');
      seg.className = 'segment';
      seg.style.left = (b.debut / plan.duree * 100) + '%';
      seg.style.width = Math.max(0.2, (b.fin - b.debut) / plan.duree * 100) + '%';
      seg.style.background = COULEURS_TYPES[b.type] || '#666';
      seg.title = `${formaterTemps(b.debut)} — ${b.description}`;
      seg.addEventListener('click', () => sauter(b.debut + 0.01));
      frise.appendChild(seg);

      const li = document.createElement('li');
      li.dataset.index = i;
      const sc = plan.scenes[b.scene];
      li.innerHTML = `<button type="button">
          <span class="tc">${formaterTemps(b.debut)}</span>
          <span class="type" style="background:${COULEURS_TYPES[b.type]}">${NOMS_PLANS[b.plan.type] || b.plan.type}</span>
          <span class="desc">${b.retouche ? '✎ ' : ''}${echapper(b.description)}${b.emotion && b.emotion !== 'neutre' ? ` <em>(${b.emotion})</em>` : ''}${b.coupes && b.coupes.length > 1 ? ' <em>+ réaction</em>' : ''}</span>
          ${sc && b.type === 'etablissement' ? `<span class="lieu">Sc. ${sc.numero} · ${echapper(sc.nomDecor)}</span>` : ''}
        </button>`;
      li.querySelector('button').addEventListener('click', () => { sauter(b.debut + 0.01); timeline.selectionner(b.cle); });
      listeDecoupage.appendChild(li);
    });
  }

  // ---------- Lecture ----------

  let indexActif = -1;
  function rendre(dt) {
    if (!plan) return;
    const info = plateau.rendre(t, dt);
    curseur.value = t;
    affichageTemps.textContent = `${formaterTemps(t)} / ${formaterTemps(plan.duree)}`;
    tete.style.left = (t / plan.duree * 100) + '%';
    timeline.placerTete(t);
    gestionScenes.suivre(t);
    const actif = info && info.temps ? plan.temps.indexOf(info.temps) : -1;
    if (actif !== indexActif) {
      listeDecoupage.querySelectorAll('li.actif').forEach(e => e.classList.remove('actif'));
      const li = listeDecoupage.querySelector(`li[data-index="${actif}"]`);
      if (li) {
        li.classList.add('actif');
        if (lecture) li.scrollIntoView({ block: 'nearest' });
      }
      indexActif = actif;
    }
    if (lecture && moteurVoix === 'navigateur' && !enregistrement && info && info.dialogue && info.dialogue !== dernierTempsParle) {
      dernierTempsParle = info.dialogue;
      parler(info.dialogue);
    }
  }

  function boucle(instant) {
    // Pendant un export, on suit l'horloge réelle (quitte à sauter des images) pour que la vidéo garde le bon rythme.
    const dt = dernierInstant === null ? 0 : Math.min(enregistrement ? 1 : 0.1, (instant - dernierInstant) / 1000);
    dernierInstant = instant;
    if (lecture && plan) {
      // Avec les voix neuronales, l'image suit l'horloge audio : pas de dérive entre lèvres et son.
      const tAudio = piste.temps();
      t = tAudio !== null ? tAudio : t + dt;
      if (t >= plan.duree) {
        t = plan.duree;
        arreter();
        if (enregistrement) enregistrement.stop();
      }
    }
    rendre(lecture ? dt : 0);
    requestAnimationFrame(boucle);
  }

  function jouer() {
    if (!plan) return;
    if (t >= plan.duree - 0.05) t = 0;
    lecture = true;
    dernierTempsParle = null;
    if (moteurVoix === 'piper' && !piste.vide()) piste.jouer(t);
    boutonLecture.textContent = '❚❚ Pause';
    boutonLecture.setAttribute('aria-label', 'Pause');
  }

  function arreter() {
    lecture = false;
    boutonLecture.textContent = '▶ Lecture';
    boutonLecture.setAttribute('aria-label', 'Lecture');
    moteurNavigateur.arreter();
    piste.arreter();
  }

  function sauter(instant) {
    if (!plan || enregistrement) return;
    t = Math.max(0, Math.min(plan.duree, instant));
    dernierTempsParle = null;
    moteurNavigateur.arreter();
    if (lecture && moteurVoix === 'piper' && !piste.vide()) piste.jouer(t);
  }

  // ---------- Voix du navigateur ----------

  function parler(b) {
    const fiche = plateau.conformite().find(c => c.fiche.id === b.personnage);
    moteurNavigateur.parler(b.texte, attributions.get(b.personnage), fiche && fiche.fiche.voix, b.emotion);
  }

  // ---------- Voix neuronales (Piper) ----------

  async function preparerVoix() {
    if (!plan || preparationEnCours) return;
    preparationEnCours = true;
    const etat = $('#etat-voix');
    const bouton = $('#preparer-voix');
    bouton.disabled = true;
    arreter();
    try {
      const repliques = plan.temps.filter(b => b.type === 'dialogue');
      const fiches = new Map(plateau.conformite().map(c => [c.fiche.id, c.fiche]));
      const modeles = [...new Set(repliques.map(b => attributions.get(b.personnage).piper.modele))];
      etat.textContent = 'Chargement du moteur de voix…';
      await moteurPiper.preparer(modeles, p => {
        const mo = x => (x / 1048576).toFixed(0);
        etat.textContent = `Téléchargement de la voix ${p.index + 1}/${p.nombre} (${p.modele}) : ${mo(p.recu)}${p.total ? ' / ' + mo(p.total) : ''} Mo`;
      });
      let i = 0;
      for (const b of repliques) {
        const cle = Director.cleReplique(b.personnage, b.texte);
        i++;
        if (sons.has(cle)) continue;
        etat.textContent = `Synthèse des répliques : ${i}/${repliques.length}…`;
        const a = attributions.get(b.personnage);
        const fiche = fiches.get(b.personnage);
        const pr = V.prosodie(fiche && fiche.voix, b.emotion);
        const audio = await moteurPiper.synthetiser(b.texte, a.piper, pr.debit);
        // Piper ne règle pas la hauteur : on la module légèrement par la vitesse de lecture.
        const vitesse = Math.max(0.88, Math.min(1.15, 1 + (pr.hauteur - 1) * 0.5));
        sons.set(cle, { audio, vitesse, volume: pr.volume, duree: audio.donnees.length / audio.frequence / vitesse + pr.pause });
      }
      preparationEnCours = false;
      t = 0;
      generer();
      etat.textContent = `Voix neuronales prêtes : ${repliques.length} répliques, ${modeles.length} voix. Elles sont synchronisées et incluses dans l'export vidéo.`;
    } catch (e) {
      etat.textContent = `Voix neuronales indisponibles : ${e.message}. Vérifie la connexion Internet (premier téléchargement des modèles), ou utilise les voix du navigateur.`;
    } finally {
      preparationEnCours = false;
      bouton.disabled = false;
    }
  }

  function choisirMoteur(valeur) {
    moteurVoix = valeur;
    arreter();
    $('#preparer-voix').hidden = valeur !== 'piper';
    $('#etat-voix').textContent = valeur === 'navigateur'
      ? (moteurNavigateur.disponible ? 'Voix du système : aperçu seulement, non enregistrées dans la vidéo.' : 'Synthèse vocale indisponible dans ce navigateur.')
      : valeur === 'aucune' ? '' : '';
    generer();
  }

  // ---------- Exports ----------

  // Export principal : MP4 H.264 rendu image par image, à la résolution finale du format
  // (1080 × 1920 en 9:16, 1920 × 1080 en 16:9), avec les voix neuronales si elles sont prêtes.
  let exportEnCours = null;
  async function exporterMp4() {
    if (!plan || enregistrement || exportEnCours) return;
    const format = historique.projet.reglages.format;
    const [largeur, hauteur] = Cadrage.RESOLUTION_EXPORT[format];
    const ips = 30;
    let capacites;
    try {
      capacites = typeof VideoEncoder === 'undefined' ? { video: false, audio: null } : await Mp4.capacitesMp4(largeur, hauteur, ips);
    } catch (e) { capacites = { video: false, audio: null }; }
    if (!capacites.video) {
      etatExport.textContent = 'Encodage H.264 indisponible dans ce navigateur : export WebM en temps réel à la place.';
      exporterVideo();
      return;
    }
    arreter();
    const controleur = new AbortController();
    exportEnCours = controleur;
    document.body.classList.add('export-en-cours');
    $('#annuler-export').hidden = false;
    const avant = historique.projet.reglages.resolution.split('x').map(Number);
    const debutExport = performance.now();
    try {
      const { elements } = elementsAudio();
      const audio = elements.length && capacites.audio ? await Mp4.mixerBandeSon(elements, plan.duree) : null;
      const remarqueSon = audio ? ` avec les voix (${capacites.audio.toUpperCase()})`
        : moteurVoix === 'navigateur' ? ' — les voix du navigateur ne peuvent pas être enregistrées : vidéo muette'
        : moteurVoix === 'piper' ? ' — voix neuronales non préparées : vidéo muette' : '';
      plateau.redimensionner(largeur, hauteur);
      const blob = await Mp4.exporterMp4({
        canvas, largeur, hauteur, ips, duree: plan.duree, audio, codecAudio: capacites.audio, signal: controleur.signal,
        rendreImage: (temps, dt) => { t = temps; plateau.rendre(temps, dt); },
        progression: (i, total) => {
          const ecoule = (performance.now() - debutExport) / 1000;
          const reste = ecoule / i * (total - i);
          etatExport.textContent = `Export MP4 ${largeur} × ${hauteur} : image ${i} / ${total} — environ ${Math.ceil(reste)} s restantes${remarqueSon}.`;
          curseur.value = t;
        }
      });
      telecharger(nomFichier(plan.titre + (format === '9:16' ? '-vertical' : ''), 'mp4'), blob);
      etatExport.textContent = `Vidéo MP4 exportée (${largeur} × ${hauteur}, ${formaterTemps(plan.duree)}, ${(blob.size / 1048576).toFixed(1)} Mo) en ${Math.round((performance.now() - debutExport) / 1000)} s${remarqueSon}.`;
    } catch (e) {
      etatExport.textContent = e instanceof Mp4.ExportAnnule ? 'Export annulé.' : `Échec de l'export MP4 : ${e.message}`;
    } finally {
      plateau.redimensionner(avant[0], avant[1]);
      exportEnCours = null;
      $('#annuler-export').hidden = true;
      document.body.classList.remove('export-en-cours');
      t = 0;
    }
  }

  // Secours : enregistrement en temps réel (WebM) quand l'encodage H.264 n'est pas disponible.
  function exporterVideo() {
    if (!plan || enregistrement) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      etatExport.textContent = 'Ce navigateur ne permet pas l\'enregistrement vidéo du canvas.';
      return;
    }
    const types = moteurVoix === 'piper'
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const type = types.find(x => MediaRecorder.isTypeSupported(x));
    if (!type) { etatExport.textContent = 'Aucun format vidéo pris en charge par ce navigateur.'; return; }
    // Avec les voix neuronales, la piste audio est mixée dans la vidéo.
    const avecSon = moteurVoix === 'piper' && !piste.vide();
    const flux = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...(avecSon ? piste.flux().getAudioTracks() : [])]);
    const morceaux = [];
    const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 8000000 });
    rec.ondataavailable = e => { if (e.data.size) morceaux.push(e.data); };
    rec.onstop = () => {
      flux.getTracks().forEach(p => p.stop());
      enregistrement = null;
      document.body.classList.remove('export-en-cours');
      etatExport.textContent = 'Vidéo exportée.';
      telecharger(nomFichier(plan.titre, type.includes('mp4') ? 'mp4' : 'webm'), new Blob(morceaux, { type: type.split(';')[0] }));
    };
    enregistrement = { stop: () => rec.stop() };
    document.body.classList.add('export-en-cours');
    etatExport.textContent = `Enregistrement en temps réel… (${formaterTemps(plan.duree)})` +
      (avecSon ? ' avec les voix.' : moteurVoix === 'navigateur' ? ' Les voix du navigateur ne peuvent pas être enregistrées : vidéo muette.' : '');
    t = 0;
    rec.start(250);
    jouer();
  }

  function exporterImage() {
    if (!plan) return;
    rendre(0);
    canvas.toBlob(b => telecharger(nomFichier(plan.titre + '-' + t.toFixed(1), 'png'), b), 'image/png');
  }

  function exporterPlan() {
    if (!plan) return;
    const propre = { ...plan, personnages: plan.personnages.map(({ couleurRendu, ...p }) => p) };
    telecharger(nomFichier(plan.titre + '-plan-de-tournage', 'json'), JSON.stringify(propre, null, 2), 'application/json');
  }

  // ---------- Événements ----------

  $('#generer').addEventListener('click', () => { arreter(); t = 0; generer(); });
  editeur.addEventListener('input', () => executer(modifierScenario(editeur.value)));
  // Dix histoires prêtes à jouer (troupe d'origine : Alice, Bruno, Chloé).
  const choixHistoire = $('#histoire');
  choixHistoire.innerHTML = HISTOIRES.map((h, i) => `<option value="${h.id}">${i + 1}. ${echapper(h.titre)}</option>`).join('');
  const resumeHistoire = () => {
    const h = HISTOIRES.find(x => x.id === choixHistoire.value);
    $('#resume-histoire').textContent = h ? h.resume : '';
  };
  choixHistoire.addEventListener('change', resumeHistoire);
  resumeHistoire();
  $('#charger-histoire').addEventListener('click', () => {
    const h = HISTOIRES.find(x => x.id === choixHistoire.value);
    if (!h) return;
    // L'abonnement à l'historique met l'éditeur à jour et régénère la séquence.
    executer(chargerHistoire(h.texte, h.titre));
  });
  // Ouvrir : un projet .studio.json, ou un scénario .txt (qui devient un nouveau projet).
  $('#importer').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then(texte => {
      try {
        const projet = /\.json$/i.test(f.name) ? Projet.charger(texte) : Projet.nouveauProjet(texte);
        copieDeSecurite(historique.projet, 'avant ouverture d\'un autre projet');
        executer(remplacerProjet(projet, `ouvrir « ${f.name} »`));
        arreter(); t = 0; generer();
        etatExport.textContent = `« ${f.name} » ouvert.`;
      } catch (err) {
        etatExport.textContent = `Impossible d'ouvrir « ${f.name} » : ${err.message}`;
      }
    });
    e.target.value = '';
  });
  $('#enregistrer').addEventListener('click', () => {
    const p = historique.projet;
    telecharger(nomFichier(p.titre, 'studio.json'), Projet.serialiser(p), 'application/json');
  });
  $('#exporter-txt').addEventListener('click', () => telecharger(nomFichier(historique.projet.titre, 'txt'), scenarioCourant(), 'text/plain'));
  $('#nouveau').addEventListener('click', () => {
    copieDeSecurite(historique.projet, 'avant nouveau projet');
    executer(remplacerProjet(Projet.nouveauProjet('TITRE: Nouveau projet\n\nSCÈNE 1 — EXT. RUE — JOUR\n'), 'nouveau projet'));
    arreter(); t = 0; generer();
  });
  $('#annuler').addEventListener('click', () => historique.annuler());
  $('#retablir').addEventListener('click', () => historique.retablir());
  boutonLecture.addEventListener('click', () => (lecture ? arreter() : jouer()));
  $('#debut').addEventListener('click', () => sauter(0));
  curseur.addEventListener('input', () => sauter(parseFloat(curseur.value)));
  frise.addEventListener('click', e => {
    if (e.target !== frise) return;
    const r = frise.getBoundingClientRect();
    sauter((e.clientX - r.left) / r.width * plan.duree);
  });
  $('#opt-soustitres').addEventListener('change', e => executer(reglerOption('sousTitres', e.target.checked)));
  $('#opt-cinema').addEventListener('change', e => executer(reglerOption('cinemascope', e.target.checked)));
  $('#opt-vfx').addEventListener('change', e => executer(reglerOption('vfx', e.target.checked)));
  if (!plateau.vfxDisponible) {
    $('#opt-vfx').checked = false;
    $('#opt-vfx').disabled = true;
    etatExport.textContent = 'Post-production indisponible sur ce navigateur : rendu standard.';
  }
  $('#opt-voix').value = moteurVoix;
  $('#preparer-voix').hidden = moteurVoix !== 'piper';
  $('#opt-voix').addEventListener('change', e => executer(reglerOption('voix', e.target.value)));
  $('#preparer-voix').addEventListener('click', preparerVoix);
  // Les voix du système arrivent parfois après le chargement de la page.
  moteurNavigateur.quandPret(() => { if (plan) { attribuerVoix(); afficherMessages(); } });
  $('#opt-resolution').addEventListener('change', e => executer(reglerOption('resolution', e.target.value)));
  $('#opt-format').addEventListener('change', e => {
    const format = e.target.value;
    executer(changerFormat(format, Cadrage.RESOLUTIONS[format][0].valeur));
  });

  // Le projet a changé (commande, annulation, rétablissement) : on aligne l'interface et le rendu dessus.
  let reglagesAppliques = null;
  function appliquerReglages(r) {
    $('#opt-soustitres').checked = r.sousTitres;
    $('#opt-cinema').checked = r.cinemascope;
    if (plateau.vfxDisponible) $('#opt-vfx').checked = r.vfx;
    $('#opt-voix').value = r.voix;
    $('#opt-format').value = r.format;
    // Les résolutions proposées dépendent du format ; l'écran d'aperçu prend la forme du format.
    if (!reglagesAppliques || reglagesAppliques.format !== r.format) {
      $('#opt-resolution').innerHTML = Cadrage.RESOLUTIONS[r.format].map(x => `<option value="${x.valeur}">${x.nom}</option>`).join('');
      document.querySelector('.ecran').classList.toggle('vertical', r.format === '9:16');
      plateau.reglerOptions({ format: r.format });
    }
    $('#opt-resolution').value = r.resolution;
    $('#opt-cinema').disabled = r.format === '9:16';
    plateau.reglerOptions({ sousTitres: r.sousTitres, cinemascope: r.cinemascope, vfx: r.vfx && plateau.vfxDisponible });
    if (!reglagesAppliques || reglagesAppliques.resolution !== r.resolution) {
      const [l, h] = r.resolution.split('x').map(Number);
      plateau.redimensionner(l, h);
    }
    const changementVoix = reglagesAppliques && reglagesAppliques.voix !== r.voix;
    reglagesAppliques = r;
    if (changementVoix) choisirMoteur(r.voix);
  }

  let minuteurSauvegarde = null;
  function mettreAJourHistorique() {
    const a = historique.prochaineAnnulation(), r = historique.prochainRetablissement();
    $('#annuler').disabled = !a; $('#annuler').title = a ? `Annuler : ${a} (Ctrl+Z)` : 'Rien à annuler';
    $('#retablir').disabled = !r; $('#retablir').title = r ? `Rétablir : ${r} (Ctrl+Y)` : 'Rien à rétablir';
  }
  historique.abonner((projet, origine) => {
    if (projet.reglages !== reglagesAppliques) appliquerReglages(projet.reglages);
    const scenario = Projet.scenarioCourant(projet);
    if (origine !== 'execution' || editeur.value !== scenario) {
      if (editeur.value !== scenario) { editeur.value = scenario; arreter(); t = 0; generer(); }
    }
    // Retouche (timeline, caméra, scènes) ou son annulation : le plan est recalculé, la tête de lecture reste en place.
    if (Projet.retouchesCourantes(projet) !== retouchesAppliquees) { const garde = t; arreter(); generer(); sauter(garde); }
    mettreAJourHistorique();
    afficherNarration();
    clearTimeout(minuteurSauvegarde);
    minuteurSauvegarde = setTimeout(() => enregistrer(projet), 400);
  });
  // ---------- Enregistrement, copies de sécurité, bible de la série (phase N1) ----------
  // Écritures enchaînées : chacune attend la précédente (l'ordre des enregistrements est garanti).
  let fileEnregistrement = Promise.resolve();
  function enregistrer(projet) {
    fileEnregistrement = fileEnregistrement.then(async () => {
      if (!stockage) {
        try { localStorage.setItem(CLE_PROJET, Projet.serialiser(projet)); } catch (e) { /* stockage plein ou indisponible */ }
        return;
      }
      try {
        const copie = await stockage.enregistrer(projet, new Date());
        if (copie) afficherCopies();
      } catch (e) { etatExport.textContent = `Enregistrement automatique impossible : ${e.message}. Enregistre le projet en fichier.`; }
    });
    return fileEnregistrement;
  }

  // Copie de sécurité seule (avant une opération risquée) : le projet courant enregistré n'est pas touché.
  function copieDeSecurite(projet, raison) {
    if (!stockage) return Promise.resolve();
    fileEnregistrement = fileEnregistrement.then(() => stockage.copier(projet, new Date(), raison).then(afficherCopies)).catch(() => {});
    return fileEnregistrement;
  }

  /** Enregistre tout de suite ce qui attend (fermeture de la page, tests). */
  function enregistrerMaintenant() {
    clearTimeout(minuteurSauvegarde);
    return enregistrer(historique.projet);
  }
  addEventListener('pagehide', enregistrerMaintenant);

  async function afficherCopies() {
    const choix = $('#copies');
    if (!stockage) { choix.innerHTML = '<option value="">Copies indisponibles (navigateur sans IndexedDB)</option>'; return; }
    const copies = await stockage.copies();
    choix.innerHTML = copies.length
      ? copies.map(c => `<option value="${echapper(c.cle)}">${new Date(c.date).toLocaleString('fr-FR')} — ${echapper(c.titre)} (${c.chapitres} ch., ${echapper(c.raison)})</option>`).join('')
      : '<option value="">Aucune copie pour l\'instant</option>';
    $('#restaurer-copie').disabled = !copies.length;
  }

  $('#restaurer-copie').addEventListener('click', async () => {
    const cle = $('#copies').value;
    if (!cle || !stockage) return;
    try {
      await copieDeSecurite(historique.projet, 'avant restauration');
      const projet = await stockage.lireCopie(cle);
      executer(remplacerProjet(projet, 'restaurer une copie de sécurité'));
      arreter(); t = 0; generer();
      etatExport.textContent = 'Copie restaurée (annulable avec Ctrl + Z).';
    } catch (e) { etatExport.textContent = `Impossible de restaurer : ${e.message}`; }
  });

  $('#exporter-bible').addEventListener('click', () => {
    const avecSecrets = $('#bible-secrets').checked;
    telecharger(nomFichier(historique.projet.titre + '-bible', 'md'), exporterBible(historique.projet, { avecSecrets }), 'text/markdown');
  });

  const selecteurChapitres = creerSelecteurChapitres({ projet: () => historique.projet, executer: c => executer(c) });
  function afficherNarration() {
    selecteurChapitres.afficher();
    const n = historique.projet.narration;
    const c = Projet.chapitreCourant(historique.projet);
    $('#etat-narration').textContent = n.mode === 'serie'
      ? `Série « ${n.serie.titre} » · chapitre ${c.numero} « ${c.titre} » (${c.statut}) · ${n.chapitres.length} chapitre(s), ${n.personnages.length} personnage(s), ${n.mysteres.length} mystère(s).`
      : `Mode indépendant : une histoire seule (chapitre ${c.numero}).`;
  }

  appliquerReglages(historique.projet.reglages);
  mettreAJourHistorique();
  afficherNarration();
  afficherCopies();
  if (alerteDemarrage) etatExport.textContent = alerteDemarrage;
  $('#tout-automatique').addEventListener('click', () => executer(effacerRetouches()));
  $('#export-video').addEventListener('click', exporterMp4);
  $('#annuler-export').addEventListener('click', () => { if (exportEnCours) exportEnCours.abort(); });
  $('#export-image').addEventListener('click', exporterImage);
  $('#export-plan').addEventListener('click', exporterPlan);

  // ---------- Atelier : planches de validation des personnages ----------
  const dialogue = $('#atelier');
  const choixPersonnage = $('#atelier-personnage');
  const toileAtelier = $('#atelier-canvas');
  let atelier = null;

  function dessinerPlanche() {
    const p = plan && plan.personnages.find(x => x.id === choixPersonnage.value);
    if (!p) return;
    $('#atelier-etat').textContent = 'Rendu de la planche…';
    // Laisse le navigateur afficher le message avant le rendu (quelques centaines de ms).
    setTimeout(() => {
      try {
        atelier = atelier || Atelier.creerAtelier(THREE);
        const r = atelier.rendrePlanche(p, toileAtelier, modelePour(p));
        $('#atelier-etat').textContent = r.conforme
          ? `${p.nom} : conforme à la bible graphique, ${Math.round(r.audit.ratio * 100)} % cartoon.`
          : `${p.nom} : non conforme, voir la planche.`;
      } catch (e) {
        $('#atelier-etat').textContent = 'Impossible de rendre la planche : ' + e.message;
      }
    }, 30);
  }

  $('#ouvrir-atelier').addEventListener('click', () => {
    if (!plan || !plan.personnages.length) { etatExport.textContent = 'Aucun personnage dans le scénario.'; return; }
    arreter();
    choixPersonnage.innerHTML = plan.personnages.map(p => `<option value="${echapper(p.id)}">${echapper(p.nom)}</option>`).join('');
    dialogue.showModal();
    dessinerPlanche();
  });
  choixPersonnage.addEventListener('change', dessinerPlanche);
  $('#atelier-fermer').addEventListener('click', () => dialogue.close());
  $('#atelier-png').addEventListener('click', () => {
    toileAtelier.toBlob(b => telecharger(nomFichier('planche-' + choixPersonnage.value, 'png'), b), 'image/png');
  });
  // ---------- Bibliothèque de personnages importés de Blender ----------
  const bibliotheque = new Bibliotheque();
  function modelePour(def) {
    const id = def.attributs && def.attributs.modele ? String(def.attributs.modele).trim().toLowerCase() : def.id;
    return bibliotheque.modeles.get(id) || null;
  }

  function afficherBibliotheque() {
    const liste = bibliotheque.liste;
    const utilises = new Set(plateau.conformite().map(c => c.modele).filter(Boolean));
    $('#liste-bibliotheque').innerHTML = liste.map(e => {
      const m = e.manifeste || {};
      const detail = e.erreur ? `<span class="detail ko">${echapper(e.erreur)}</span>`
        : `<span class="detail">${m.triangles || '?'} triangles · pose ${echapper(m.pose_repos || '?')} · ${m.hauteur_m || '?'} m · ` +
          `${Object.keys((m.formes && m.formes.expressions) || {}).length} expression(s)${utilises.has(e.id) ? ' · <strong>utilisé dans la scène</strong>' : ''}</span>`;
      return `<li><span class="nom">${echapper(e.nom)}</span><code>${echapper(e.id)}</code>` +
        (e.modele ? `<button type="button" data-inserer="${echapper(e.id)}" title="Ajoute une ligne PERSONNAGE au scénario">Ajouter au scénario</button>` : '') + detail + '</li>';
    }).join('') || '<li class="aide">Aucun personnage importé pour l\'instant.</li>';
    const n = liste.filter(e => e.modele).length;
    $('#etat-bibliotheque').textContent = (bibliotheque.nomDossier ? `Dossier « ${bibliotheque.nomDossier} » : ` : '') +
      `${n} personnage${n > 1 ? 's' : ''} prêt${n > 1 ? 's' : ''}` + (bibliotheque.nomDossier ? ', relu automatiquement.' : '.');
  }

  bibliotheque.abonner(() => {
    plateau.definirModeles(bibliotheque.modeles);
    arreter(); generer();
    afficherBibliotheque();
  });
  $('#liste-bibliotheque').addEventListener('click', e => {
    const id = e.target.dataset && e.target.dataset.inserer;
    if (!id) return;
    const entree = bibliotheque.liste.find(x => x.id === id);
    const ligne = `PERSONNAGE: ${entree.nom.toUpperCase()} | modele=${id}`;
    // Après les déclarations existantes (ou après le titre), pour rester lisible.
    const lignes = scenarioCourant().split('\n');
    const i = lignes.reduce((dernier, l, k) => (/^\s*(titre|personnage)\s*:/i.test(l) ? k : dernier), -1);
    lignes.splice(i + 1, 0, ligne);
    executer(modifierScenario(lignes.join('\n')));
    arreter(); t = 0; generer();
  });
  if (Bibliotheque.dossierPossible) $('#choisir-dossier').hidden = false;
  $('#choisir-dossier').addEventListener('click', async () => {
    try { await bibliotheque.choisirDossier(); $('#reconnecter-dossier').hidden = true; afficherBibliotheque(); }
    catch (err) { if (err.name !== 'AbortError') $('#etat-bibliotheque').textContent = 'Dossier inaccessible : ' + err.message; }
  });
  $('#reconnecter-dossier').addEventListener('click', async () => {
    if (await bibliotheque.reconnecter()) { $('#reconnecter-dossier').hidden = true; afficherBibliotheque(); }
  });
  $('#importer-modeles').addEventListener('change', async e => {
    await bibliotheque.importerFichiers(e.target.files);
    e.target.value = '';
    afficherBibliotheque();
  });
  bibliotheque.restaurer().then(etat => {
    if (etat === 'permission') {
      $('#reconnecter-dossier').hidden = false;
      $('#etat-bibliotheque').textContent = 'Le navigateur demande ton accord pour relire le dossier de la bibliothèque.';
    } else afficherBibliotheque();
  });
  afficherBibliotheque();

  editeur.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); arreter(); t = 0; generer(); jouer(); }
  });
  document.addEventListener('keydown', e => {
    if (e.target === editeur || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); historique.annuler(); return; }
    if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); historique.retablir(); return; }
    if (e.code === 'Space') { e.preventDefault(); lecture ? arreter() : jouer(); }
    if (e.code === 'ArrowRight') sauter(t + 2);
    if (e.code === 'ArrowLeft') sauter(t - 2);
  });

  generer();
  requestAnimationFrame(boucle);

  // Accès pour le débogage et les tests automatisés.
  racine.studio = { generer, jouer, arreter, sauter, historique, bibliotheque, executer, get stockage() { return stockage; }, copieDeSecurite, enregistrerMaintenant, afficherCopies, timeline, scenes: gestionScenes, get plan() { return plan; }, get t() { return t; } };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
else demarrer();
