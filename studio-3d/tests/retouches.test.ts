// Phase 2 : retouches du réalisateur (document v2, commandes, application au plan) — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Parser from '../src/scenario/parser.js';
import * as Director from '../src/scenario/director.js';
import SCENARIO_EXEMPLE from '../src/scenario/exemple.js';
import * as Projet from '../src/noyau/projet.js';
import { Historique, effacerRetouches, retoucherScene, retoucherTemps } from '../src/noyau/commandes.js';

const T0 = new Date('2026-11-29T10:00:00Z');
const scenario = Parser.analyser(SCENARIO_EXEMPLE);
const auto: any = Director.construirePlan(scenario);
const plan = (retouches: unknown): any => Director.construirePlan(scenario, { retouches } as any);
const sansCles = (p: any) => JSON.parse(JSON.stringify(p, (k, v) => (k === 'cle' ? undefined : v)));
const dialogues = (p: any) => p.temps.filter((x: any) => x.type === 'dialogue');

test('sans retouche, le plan est exactement le plan automatique', () => {
  assert.deepEqual(sansCles(plan(Projet.retouchesVides())), sansCles(auto));
  assert.equal(auto.retouchesOrphelines, 0);
  // Chaque temps a une clé unique.
  const cles = auto.temps.map((x: any) => x.cle);
  assert.equal(new Set(cles).size, cles.length);
});

test('les clés ne dépendent pas des lignes : insérer une ligne ailleurs ne les change pas', () => {
  const texte = SCENARIO_EXEMPLE.replace(/(SCÈNE 1[^\n]*\n)/, '$1# commentaire ajouté\n\n');
  assert.notEqual(texte, SCENARIO_EXEMPLE);
  const autre = Director.construirePlan(Parser.analyser(texte));
  assert.deepEqual(autre.temps.map((x: any) => x.cle), auto.temps.map((x: any) => x.cle));
});

test('une durée retouchée décale tout ce qui suit, et rien d\'autre', () => {
  const d = dialogues(auto)[1];
  const delta = 2.5;
  const p = plan({ temps: { [d.cle]: { duree: d.fin - d.debut + delta } }, scenes: {} });
  const i = auto.temps.indexOf(d);
  assert.ok(Math.abs(p.duree - (auto.duree + delta)) < 0.02);
  for (let k = 0; k < auto.temps.length; k++) {
    const attendu = auto.temps[k].debut + (k > i ? delta : 0);
    assert.ok(Math.abs(p.temps[k].debut - attendu) < 0.02, `temps ${k}`);
  }
  assert.deepEqual(p.temps[i].retouche, ['duree']);
});

test('une réplique ne peut pas devenir plus courte que sa voix', () => {
  const d = dialogues(auto)[0];
  const durees = { [Director.cleReplique(d.personnage, d.texte)]: 3.4 };
  const p: any = Director.construirePlan(scenario, { durees, retouches: { temps: { [d.cle]: { duree: 1 } }, scenes: {} } });
  const r = dialogues(p)[0];
  assert.equal(Math.round((r.fin - r.debut) * 100) / 100, 3.4);
});

test('un plan imposé remplace le cadrage et les plans de réaction automatiques', () => {
  const d = dialogues(auto).find((x: any) => x.coupes.length > 1);
  assert.ok(d, 'l\'exemple contient une réplique avec plan de réaction');
  const p = plan({ temps: { [d.cle]: { plan: { type: 'plongee', sujet: d.interlocuteur } } }, scenes: {} });
  const r = p.temps[auto.temps.indexOf(d)];
  assert.equal(r.plan.type, 'plongee');
  assert.equal(r.plan.sujet, d.interlocuteur);
  assert.equal(r.coupes.length, 1);
  assert.equal(Director.cadreA(r, r.fin - 0.01).type, 'plongee');
  // Sujet inconnu ou type inconnu : on garde le choix automatique.
  const q = plan({ temps: { [d.cle]: { plan: { type: 'zoom_fou', sujet: 'inconnu' } } }, scenes: {} });
  const s = q.temps[auto.temps.indexOf(d)];
  assert.equal(s.plan.type, d.plan.type);
  assert.equal(s.plan.sujet, d.plan.sujet);
});

test('une coupe découpe le temps en deux plans', () => {
  const a = auto.temps.find((x: any) => x.type === 'action');
  const p = plan({ temps: { [a.cle]: { coupe: { k: 0.5, plan: { type: 'gros_plan', sujet: a.plan.sujet } } } }, scenes: {} });
  const r = p.temps[auto.temps.indexOf(a)];
  assert.equal(r.coupes.length, 2);
  assert.equal(Director.cadreA(r, r.debut + 0.01).type, a.plan.type);
  assert.equal(Director.cadreA(r, r.fin - 0.01).type, 'gros_plan');
});

test('retouches de scène : décor, éclairage et positions de départ', () => {
  const sc = auto.scenes[0];
  const id = Object.keys(sc.positionsInitiales)[0];
  const p = plan({ temps: {}, scenes: { 0: { decor: 'foret', eclairage: 'nuit', positions: { [id]: [1.25, -0.5] } } } });
  assert.equal(p.scenes[0].decor, 'foret');
  assert.equal(p.eclairages.find((e: any) => e.scene === 0).preset, 'nuit');
  assert.deepEqual(p.scenes[0].positionsInitiales[id], [1.25, -0.5]);
  assert.deepEqual(Director.positionA(p, p.scenes[0], id, 0).pos, [1.25, -0.5]);
  // Valeurs invalides ignorées.
  const q = plan({ temps: {}, scenes: { 0: { decor: 'lune', eclairage: 'disco', positions: { [id]: [99, 0] } } } });
  assert.equal(q.scenes[0].decor, auto.scenes[0].decor);
  assert.deepEqual(q.scenes[0].positionsInitiales[id], sc.positionsInitiales[id]);
});

test('les retouches qui ne correspondent plus au scénario sont signalées', () => {
  const p = plan({ temps: { '0|dialogue|ALICE|réplique supprimée|0': { duree: 4 } }, scenes: { 9: { decor: 'rue' } } });
  assert.equal(p.retouchesOrphelines, 2);
  assert.ok(p.avertissements.some((a: string) => a.includes('2 retouches')));
});

test('migration depuis v1 et v2 (retouches conservées), aller-retour identique, validation', () => {
  const v1 = { format: 'studio-projet', version: 1, titre: 'X', scenario: 'TITRE: X', creeLe: T0.toISOString(), modifieLe: T0.toISOString(), reglages: {} };
  const p = Projet.migrer(v1, T0);
  assert.equal(p.version, Projet.VERSION_PROJET);
  assert.deepEqual(Projet.retouchesCourantes(p), { temps: {}, scenes: {} });
  const q = retoucherScene(0, { positions: { alice: [1, 2] } }, 'déplacer', { maintenant: T0 }).appliquer(
    retoucherTemps('0|action|x|0', { duree: 3, plan: { type: 'moyen', sujet: 'alice' } }, 'durée', { maintenant: T0 }).appliquer(p));
  assert.deepEqual(Projet.charger(Projet.serialiser(q)), q);
  assert.ok(Projet.valider(q).ok);
  assert.throws(() => Projet.migrer({ ...v1, version: 2, retouches: { temps: { a: { duree: -1 } }, scenes: {} } }, T0), /durée invalide/);
  assert.throws(() => Projet.migrer({ ...v1, version: 2, retouches: { temps: {}, scenes: { 0: { positions: { a: [1] } } } } }, T0), /position de a invalide/);
});

test('commandes de retouche : fusion des champs, retrait par null, aucune étape vide, annulation', () => {
  const h = new Historique(Projet.nouveauProjet('TITRE: X', T0));
  h.executer(retoucherTemps('k', { duree: 3 }, 'durée'), 0);
  h.executer(retoucherTemps('k', { plan: { type: 'large' } }, 'plan'), 10_000);
  assert.deepEqual(Projet.retouchesCourantes(h.projet).temps.k, { duree: 3, plan: { type: 'large' } });
  const avant = h.projet;
  h.executer(retoucherTemps('k', { duree: 3 }, 'même durée'), 20_000);
  assert.equal(h.projet, avant, 'une retouche identique ne change rien');
  h.executer(retoucherTemps('k', { duree: null, plan: null }, 'automatique'), 30_000);
  assert.equal(Projet.retouchesCourantes(h.projet).temps.k, undefined, 'une retouche vide disparaît');
  h.annuler();
  assert.deepEqual(Projet.retouchesCourantes(h.projet).temps.k, { duree: 3, plan: { type: 'large' } });
  h.executer(retoucherScene(0, { decor: 'rue' }, 'décor'), 40_000);
  h.executer(effacerRetouches(), 50_000);
  assert.deepEqual(Projet.retouchesCourantes(h.projet), { temps: {}, scenes: {} });
  h.annuler();
  assert.equal(Projet.retouchesCourantes(h.projet).scenes['0'].decor, 'rue');
});
