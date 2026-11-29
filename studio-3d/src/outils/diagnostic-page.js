/*
 * Page de diagnostic : affichage du rapport mesuré par diagnostic.js.
 */
import * as THREE from 'three';
import { lancer } from './diagnostic.js';

const $ = s => document.querySelector(s);
let rapport = null;

const echapper = x => String(x == null ? '—' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lignes = paires => paires.map(([k, v]) => `<tr><th>${echapper(k)}</th><td>${echapper(v)}</td></tr>`).join('');

function afficher(m) {
  const r = m.resultat;
  $('#profil').textContent = { modeste: 'Modeste', standard: 'Standard', confortable: 'Confortable' }[r.profil];
  $('#remarques').innerHTML = r.remarques.map(x => `<li>${echapper(x)}</li>`).join('');
  $('#reglages').innerHTML = lignes([
    ['Aperçu conseillé', r.reglages.apercu], ['Post-production en aperçu', r.reglages.vfxApercu ? 'oui' : 'non (activée à l\'export)'],
    ['Ombres', r.reglages.ombres ? 'oui' : 'non'], ['Personnages par scène (aperçu fluide)', r.reglages.personnagesConseilles],
    ['Export MP4', r.exportMp4], ['IA locale', r.iaLocale]
  ]);
  $('#machine').innerHTML = lignes([
    ['Carte graphique (vue par le navigateur)', m.gpu], ['Fabricant', m.gpuFabricant], ['Cœurs logiques', m.coeurs],
    ['Mémoire (valeur arrondie par le navigateur)', m.memoireGo ? 'environ ' + m.memoireGo + ' Go' : 'non communiquée'],
    ['WebGL 2', m.webgl2 ? 'oui' : 'non'], ['Textures flottantes (post-production)', m.flottants ? 'oui' : 'non'],
    ['WebGPU', m.webgpu ? m.webgpuAdaptateur : 'non'], ['WebCodecs', m.webcodecs ? 'oui' : 'non'],
    ['Voix françaises du système', m.voixFr ? `${m.voixFr} : ${m.voix.join(', ')}` : 'aucune'],
    ['Écran', m.ecran], ['Navigateur', m.navigateur]
  ]);
  $('#bancs').innerHTML = '<tr><th>Configuration</th><th>ms par image</th><th>Images par seconde</th></tr>' +
    m.bancs.map(b => `<tr><td>${b.personnages} personnage${b.personnages > 1 ? 's' : ''}, ${b.vfx ? 'avec' : 'sans'} post-production</td>` +
                     `<td class="num">${b.msParImage}</td><td class="num">${b.ips}</td></tr>`).join('');
  $('#encodeurs').innerHTML = '<tr><th>Codec</th><th>Accélération</th><th>Disponible</th></tr>' +
    m.encodeurs.map(e => `<tr><td>${echapper(e.nom)} <small>(${echapper(e.codec)})</small></td><td>${e.codec.startsWith('mp4a') || e.codec === 'opus' ? '—' : e.materiel ? 'matérielle' : 'logicielle'}</td><td>${e.pris ? 'oui' : 'non'}</td></tr>`).join('');
  $('#resultats').classList.remove('cache');
}

$('#lancer').addEventListener('click', async () => {
  $('#lancer').disabled = true;
  try {
    rapport = await lancer(THREE, t => { $('#etat').textContent = t; });
    $('#etat').textContent = 'Diagnostic terminé.';
    afficher(rapport);
    try { localStorage.setItem('studio3d.diagnostic', JSON.stringify(rapport)); } catch (e) { /* facultatif */ }
  } catch (e) {
    $('#etat').textContent = 'Le diagnostic a échoué : ' + e.message;
  } finally {
    $('#lancer').disabled = false;
  }
});

$('#copier').addEventListener('click', async () => {
  const texte = JSON.stringify(rapport, null, 2);
  try { await navigator.clipboard.writeText(texte); $('#etat').textContent = 'Rapport copié.'; }
  catch (e) { $('#etat').textContent = 'Copie impossible : utilise « Télécharger le rapport ».'; }
});

$('#telecharger').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(rapport, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'diagnostic-studio3d.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});
