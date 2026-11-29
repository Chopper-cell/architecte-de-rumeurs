// Tests de la phase 3a (format vertical, sous-titres, export) : npm test (dans studio-3d)
import test from 'node:test';
import assert from 'node:assert/strict';
import { adapterIntention, convertirOptique, FOCALE_MAX_VERTICALE, RESOLUTION_EXPORT } from '../src/scene/cadrage.js';
import { segmenter, minuter, etatA } from '../src/montage/sous-titres.js';
import { debitVideo, nombreImages } from '../src/export/mp4.js';
import * as Projet from '../src/noyau/projet.js';
import { Historique, changerFormat } from '../src/noyau/commandes.js';

test('en 9:16, un plan à deux de dialogue devient un champ/contrechamp en amorce', () => {
  const deux = { type: 'deux', sujet: 'alice', cible: 'bruno' };
  assert.equal(adapterIntention(deux, '9:16', { dialogue: true }).type, 'amorce');
  assert.equal(adapterIntention(deux, '9:16', { dialogue: true }).sujet, 'alice');
  assert.equal(adapterIntention(deux, '9:16', { dialogue: false }).type, 'deux', 'hors dialogue, le plan à deux est gardé');
  assert.equal(adapterIntention(deux, '16:9', { dialogue: true }), deux, 'le 16:9 est inchangé');
});

test('les plans larges s\'élargissent en vertical, sans dépasser la focale maximale', () => {
  const large = convertirOptique('large', 38, '9:16');
  assert.equal(large.focale, FOCALE_MAX_VERTICALE);
  assert.ok(large.recul > 1.1 && large.recul < 1.4, `recul ${large.recul}`);
  const serre = convertirOptique('gros_plan', 30, '9:16');
  assert.deepEqual(serre, { focale: 30, recul: 1 }, 'les plans serrés gardent leur focale');
  assert.deepEqual(convertirOptique('large', 38, '16:9'), { focale: 38, recul: 1 });
  // Le champ horizontal obtenu correspond à 72 % de celui du 16:9.
  const champ = (f: number, ratio: number) => 2 * Math.atan(Math.tan(f * Math.PI / 360) * ratio);
  const obtenu = 2 * Math.atan(Math.tan(champ(large.focale, 9 / 16) / 2) * large.recul);
  assert.ok(Math.abs(obtenu / champ(38, 16 / 9) - 0.72) < 1e-9);
});

test('sous-titres découpés en courts morceaux, coupés après la ponctuation', () => {
  const s = segmenter('Tu as entendu ? Le boulanger aurait vendu sa recette secrète à une multinationale.');
  assert.deepEqual(s[0], ['Tu', 'as', 'entendu', '?']);
  for (const morceau of s) assert.ok(morceau.length <= 4 && (morceau.join(' ').length <= 20 || morceau.length === 1));
  assert.equal(s.flat().join(' '), 'Tu as entendu ? Le boulanger aurait vendu sa recette secrète à une multinationale.');
});

test('le mot actif avance avec le temps et couvre toute la réplique', () => {
  const m = minuter('Bonjour Max, déjà là ?', 2, 4);
  assert.equal(etatA(m, 1.9), null);
  assert.deepEqual(etatA(m, 2.01), { mots: ['Bonjour', 'Max,', 'déjà', 'là', '?'].slice(0, m.segments[0].length), actif: 0 });
  const dernier = etatA(m, 3.95)!;
  assert.equal(dernier.actif, dernier.mots.length - 1);
  assert.ok(Math.abs(m.mots[m.mots.length - 1].fin - 3.9) < 1e-9, 'fin avec une marge de 0,1 s');
  for (let i = 1; i < m.mots.length; i++) assert.ok(m.mots[i].debut >= m.mots[i - 1].debut);
});

test('export : nombre d\'images exact et débit proportionnel à la résolution', () => {
  assert.equal(nombreImages(10, 30), 300);
  assert.equal(nombreImages(10.01, 30), 301);
  assert.equal(debitVideo(...RESOLUTION_EXPORT['9:16']), 10_000_000);
  assert.ok(debitVideo(1280, 720) < debitVideo(1920, 1080));
});

test('changer de format change aussi la résolution, en une seule étape d\'annulation', () => {
  const h = new Historique(Projet.nouveauProjet('A'));
  h.executer(changerFormat('9:16', '720x1280'));
  assert.equal(h.projet.reglages.format, '9:16');
  assert.equal(h.projet.reglages.resolution, '720x1280');
  h.annuler();
  assert.equal(h.projet.reglages.format, '16:9');
  assert.equal(h.projet.reglages.resolution, '1280x720');
});
