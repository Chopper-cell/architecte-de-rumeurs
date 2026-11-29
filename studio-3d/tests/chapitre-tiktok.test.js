// Chapitres de série au format TikTok : ouverture à froid, voix hors champ, carton « à suivre » — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Parser from '../src/scenario/parser.js';
import * as Director from '../src/scenario/director.js';

const CHAPITRE = `TITRE: Chapitre 1 — Essai
SÉRIE: Les Rumeurs de Valbrume
OUVERTURE: froide
FIN: à suivre
PERSONNAGE: ALICE | genre=femme
PERSONNAGE: BRUNO | genre=homme
PERSONNAGE: GÉRARD | genre=homme

SCÈNE 1 — EXT. PLACE DU VILLAGE — NUIT
GÉRARD: (voix off, déformée) Cette forêt sera vendue.
[Alice sursaute.]
ALICE: C'était le maire ?
BRUNO: Il est à Sarlenne.
`;

test('ouverture à froid : l\'accroche à 0 s, ses réactions, puis le titre ; pas de plan d\'établissement', () => {
  const plan = Director.construirePlan(Parser.analyser(CHAPITRE));
  assert.equal(plan.ouverture, 'froide');
  assert.equal(plan.temps[0].type, 'dialogue');
  assert.equal(plan.temps[0].debut, 0, 'l\'accroche commence à la première image');
  assert.equal(plan.temps[1].type, 'action', 'la réaction suit l\'accroche sans coupure');
  assert.equal(plan.temps[2].type, 'titre');
  assert.equal(plan.temps[3].type, 'dialogue');
  assert.ok(plan.temps[2].fin - plan.temps[2].debut <= 2.5, 'titre bref');
  assert.ok(!plan.temps.some(t => t.type === 'etablissement' && t.scene === 0));
  assert.equal(Director.tempsA(plan, 0.5), plan.temps[0]);
  // Sans la directive : comportement historique (titre puis plan d'ensemble).
  const classique = Director.construirePlan(Parser.analyser(CHAPITRE.replace('OUVERTURE: froide\n', '')));
  assert.deepEqual(classique.temps.slice(0, 2).map(t => t.type), ['titre', 'etablissement']);
});

test('voix hors champ : on l\'entend, le personnage n\'est pas en scène, on filme ceux qui écoutent', () => {
  const s = Parser.analyser(CHAPITRE);
  assert.equal(s.scenes[0].temps[0].horsChamp, true);
  assert.equal(s.scenes[0].temps[2].horsChamp, false);
  const plan = Director.construirePlan(s);
  const voix = plan.temps[0];
  assert.equal(voix.horsChamp, true);
  assert.equal(voix.personnage, 'gerard');
  assert.ok(!plan.scenes[0].distribution.includes('gerard'), 'le maire n\'est pas sur la place');
  assert.equal(Director.visibleA(plan, plan.scenes[0], 'gerard', 1), false);
  assert.ok(['alice', 'bruno'].includes(voix.plan.sujet), 'la caméra filme un témoin');
  assert.deepEqual(plan.avertissements, []);
});

test('chapitre de série : nom de la série et carton « à suivre »', () => {
  const plan = Director.construirePlan(Parser.analyser(CHAPITRE));
  assert.equal(plan.serie, 'Les Rumeurs de Valbrume');
  assert.equal(plan.carton, 'à suivre');
  assert.match(plan.temps.at(-1).description, /à suivre/);
});
