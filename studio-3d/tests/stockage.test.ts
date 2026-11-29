// Phase N1 : enregistrement automatique et copies de sécurité — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Projet from '../src/noyau/projet.js';
import { modifierScenario } from '../src/noyau/commandes.js';
import { Stockage, supportMemoire } from '../src/noyau/stockage.js';

const T = (min: number) => new Date(Date.UTC(2026, 10, 29, 10, min));

test('le projet enregistré se relit à l\'identique ; rien d\'enregistré → null', async () => {
  const s = new Stockage(supportMemoire());
  assert.deepEqual(await s.chargerCourant(), { projet: null, erreur: null });
  const p = Projet.nouveauProjet('TITRE: Un', T(0));
  await s.enregistrer(p, T(0));
  assert.deepEqual((await s.chargerCourant()).projet, p);
});

test('copies horodatées : au plus une par intervalle, à la demande, et limitées en nombre', async () => {
  const s = new Stockage(supportMemoire(), { copiesMax: 3, intervalleCopieMs: 10 * 60_000 });
  let p = Projet.nouveauProjet('TITRE: Un', T(0));
  assert.ok(await s.enregistrer(p, T(0)), 'première copie');
  assert.equal(await s.enregistrer(p, T(5)), null, 'trop tôt : pas de copie');
  assert.ok(await s.enregistrer(p, T(5), 'avant ouverture'), 'copie demandée');
  for (let i = 1; i <= 4; i++) {
    p = modifierScenario(`TITRE: Version ${i}`, T(20 * i)).appliquer(p);
    await s.enregistrer(p, T(20 * i));
  }
  const copies = await s.copies();
  assert.equal(copies.length, 3, 'les plus anciennes sont supprimées');
  assert.deepEqual(copies.map(c => c.titre), ['Version 4', 'Version 3', 'Version 2']);
  const restauree = await s.lireCopie(copies[2].cle);
  assert.equal(Projet.scenarioCourant(restauree), 'TITRE: Version 2');
});

test('un enregistrement illisible est signalé au lieu de faire échouer le démarrage', async () => {
  const support = supportMemoire();
  await support.ecrire('courant', '{ pas du json');
  const r = await new Stockage(support).chargerCourant();
  assert.equal(r.projet, null);
  assert.match(r.erreur!, /JSON/);
});

test('une ancienne copie (v2) est migrée à la restauration', async () => {
  const support = supportMemoire();
  const v2 = { format: 'studio-projet', version: 2, titre: 'Vieux', scenario: 'TITRE: Vieux', creeLe: T(0).toISOString(),
    modifieLe: T(0).toISOString(), reglages: {}, retouches: { temps: {}, scenes: {} } };
  await support.ecrire('copie:2026-01-01T00:00:00.000Z', JSON.stringify({ raison: 'automatique', projet: v2 }));
  const s = new Stockage(support);
  const [c] = await s.copies();
  assert.equal(c.titre, 'Vieux');
  const p = await s.lireCopie(c.cle);
  assert.equal(p.version, 3);
  assert.equal(Projet.scenarioCourant(p), 'TITRE: Vieux');
});
