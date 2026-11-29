// Tests du document de projet et de l'historique de commandes : npm test (dans studio-3d)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Projet from '../src/noyau/projet.js';
import { Historique, modifierScenario, reglerOption, remplacerProjet } from '../src/noyau/commandes.js';
const sc = Projet.scenarioCourant;

const T0 = new Date('2026-11-29T10:00:00Z');
const T1 = new Date('2026-11-29T10:05:00Z');

test('un nouveau projet est valide et tire son titre du scénario', () => {
  const p = Projet.nouveauProjet('TITRE: Ma série\nSCÈNE 1 — EXT. RUE — JOUR', T0);
  assert.deepEqual(Projet.valider(p), { ok: true, erreurs: [] });
  assert.equal(p.titre, 'Ma série');
  assert.equal(p.version, Projet.VERSION_PROJET);
  assert.equal(p.reglages.format, '16:9');
  assert.equal(Projet.nouveauProjet('', T0).titre, 'Sans titre');
});

test('enregistrer puis rouvrir redonne exactement le même projet', () => {
  const p = Projet.nouveauProjet('TITRE: Aller-retour', T0);
  assert.deepEqual(Projet.charger(Projet.serialiser(p)), p);
});

test('migration : un ancien scénario en texte devient un projet', () => {
  const p = Projet.migrer('TITRE: Ancien\nALICE: Bonjour.', T0);
  assert.equal(p.titre, 'Ancien');
  assert.ok(Projet.valider(p).ok);
});

test('les réglages manquants sont complétés, les fichiers invalides refusés', () => {
  const partiel = { format: 'studio-projet', version: 1, titre: 'X', scenario: '', creeLe: T0.toISOString(), modifieLe: T0.toISOString(), reglages: { voix: 'piper' } };
  const p = Projet.migrer(partiel, T0);
  assert.equal(p.reglages.voix, 'piper');
  assert.equal(p.reglages.sousTitres, true);
  assert.throws(() => Projet.charger('pas du json'), /JSON/);
  assert.throws(() => Projet.charger('{"format":"autre"}'), /pas un projet/);
  assert.throws(() => Projet.charger(JSON.stringify({ ...partiel, version: 99 })), /mets le studio à jour/);
  assert.throws(() => Projet.migrer({ ...partiel, reglages: { voix: 'robot' } }, T0), /moteur de voix invalide/);
});

test('une commande produit un nouveau projet sans modifier l\'ancien', () => {
  const p = Projet.nouveauProjet('A', T0);
  const q = modifierScenario('TITRE: B', T1).appliquer(p);
  assert.equal(sc(p), 'A');
  assert.equal(sc(q), 'TITRE: B');
  assert.equal(q.titre, 'B');
  assert.equal(q.modifieLe, T1.toISOString());
  const r = reglerOption('voix', 'piper', T1).appliquer(q);
  assert.equal(r.reglages.voix, 'piper');
  assert.equal(q.reglages.voix, 'navigateur');
});

test('annuler et rétablir parcourent l\'historique', () => {
  const h = new Historique(Projet.nouveauProjet('A', T0));
  h.executer(reglerOption('vfx', false, T1), 0);
  h.executer(reglerOption('cinemascope', false, T1), 10_000);
  assert.equal(h.prochaineAnnulation(), 'régler « cinemascope »');
  h.annuler();
  assert.equal(h.projet.reglages.cinemascope, true);
  assert.equal(h.projet.reglages.vfx, false);
  h.annuler();
  assert.equal(h.projet.reglages.vfx, true);
  assert.equal(h.peutAnnuler(), false);
  h.retablir(); h.retablir();
  assert.equal(h.projet.reglages.vfx, false);
  assert.equal(h.projet.reglages.cinemascope, false);
  assert.equal(h.peutRetablir(), false);
});

test('la frappe continue ne fait qu\'une étape d\'annulation, une pause en crée une nouvelle', () => {
  const h = new Historique(Projet.nouveauProjet('', T0));
  h.executer(modifierScenario('B', T1), 1000);
  h.executer(modifierScenario('Bo', T1), 1500);
  h.executer(modifierScenario('Bon', T1), 2000);
  h.executer(modifierScenario('Bonjour', T1), 10_000); // pause de 8 s : nouvelle étape
  h.annuler();
  assert.equal(sc(h.projet), 'Bon');
  h.annuler();
  assert.equal(sc(h.projet), '');
});

test('une nouvelle action après une annulation efface le futur', () => {
  const h = new Historique(Projet.nouveauProjet('A', T0));
  h.executer(reglerOption('vfx', false, T1), 0);
  h.annuler();
  h.executer(reglerOption('sousTitres', false, T1), 5000);
  assert.equal(h.peutRetablir(), false);
});

test('les abonnés sont prévenus avec l\'origine du changement', () => {
  const h = new Historique(Projet.nouveauProjet('A', T0));
  const vus: string[] = [];
  const desabonner = h.abonner((_p, origine) => vus.push(origine));
  h.executer(remplacerProjet(Projet.nouveauProjet('B', T0)), 0);
  h.annuler();
  h.retablir();
  desabonner();
  h.annuler();
  assert.deepEqual(vus, ['execution', 'annulation', 'retablissement']);
});

test('l\'historique est borné', () => {
  const h = new Historique(Projet.nouveauProjet('', T0), 3);
  for (let i = 0; i < 6; i++) h.executer(reglerOption('vfx', i % 2 === 0, T1), i * 10_000);
  let n = 0;
  while (h.peutAnnuler()) { h.annuler(); n++; }
  assert.equal(n, 3);
});
