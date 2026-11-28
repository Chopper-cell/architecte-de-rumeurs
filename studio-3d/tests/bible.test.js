// Tests de la bible graphique : node --test studio-3d/tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Bible = require('../src/bible.js');
const Parser = require('../src/parser.js');
const exemple = require('../exemples/la-rumeur-du-boulanger.js');

test('les personnages de l\'exemple sont conformes et lisent leurs attributs de bible', () => {
  const s = Parser.analyser(exemple);
  const fiches = s.personnages.map(p => Bible.normaliser(p));
  for (const { rapport } of fiches) assert.ok(rapport.conforme, JSON.stringify(rapport.regles.filter(r => !r.ok)));
  const [alice, bruno, chloe] = fiches.map(f => f.fiche);
  assert.equal(alice.silhouette, 'fine');
  assert.equal(alice.coiffure, 'chignon');
  assert.deepEqual(alice.accessoires, ['echarpe']);
  assert.equal(bruno.silhouette, 'costaud');
  assert.deepEqual(bruno.accessoires, ['cravate']);
  assert.equal(chloe.age, 'ado');
  assert.equal(chloe.coiffure, 'couettes');
  assert.deepEqual(chloe.accessoires, ['lunettes']);
});

test('aucun personnage ne peut sortir des proportions cartoon', () => {
  for (const age of Object.keys(Bible.AGES)) {
    for (const silhouette of Object.keys(Bible.SILHOUETTES)) {
      for (const stylisation of ['modere', 'marque', 'extreme']) {
        const { fiche, rapport } = Bible.normaliser({ id: `${age}-${silhouette}`, nom: 'Test', attributs: { age, silhouette, stylisation } });
        assert.ok(rapport.conforme, `${age}/${silhouette}/${stylisation}`);
        assert.ok(fiche.proportions.tete >= Bible.REGLES.teteMin);
        assert.ok(fiche.proportions.mains >= Bible.REGLES.mainsMin);
        assert.ok(fiche.proportions.pieds >= Bible.REGLES.piedsMin);
      }
    }
  }
});

test('les valeurs hors bible sont corrigées et signalées', () => {
  const { fiche, rapport } = Bible.normaliser({ id: 'x', nom: 'X', taille: 3.1, couleur: '#ffffff',
                                                attributs: { age: 'martien', coiffure: 'iroquoise', silhouette: 'cubique' } });
  assert.ok(rapport.conforme);
  assert.equal(fiche.taille, Bible.REGLES.tailleMax);
  assert.ok(Bible.dansGamme(fiche.palette.tenue), 'blanc pur ramené dans la gamme');
  assert.ok(rapport.corrections.some(c => c.includes('martien')));
  assert.ok(rapport.corrections.some(c => c.includes('iroquoise')));
  assert.ok(rapport.corrections.some(c => c.includes('cubique')));
  assert.ok(rapport.corrections.some(c => c.includes('taille')));
});

test('un enfant a une tête et des yeux plus grands qu\'un adulte', () => {
  const enfant = Bible.normaliser({ id: 'e', nom: 'E', attributs: { age: 'enfant' } }).fiche;
  const adulte = Bible.normaliser({ id: 'a', nom: 'A', attributs: { age: 'adulte' } }).fiche;
  assert.ok(enfant.proportions.tete > adulte.proportions.tete);
  assert.ok(enfant.proportions.yeux > adulte.proportions.yeux);
  assert.ok(enfant.taille < adulte.taille);
});

test('conversion de couleurs aller-retour', () => {
  for (const c of ['#d1495b', '#2e86ab', '#76b041', '#000000', '#ffffff']) {
    const [h, s, l] = Bible.hexVersHsl(c);
    assert.equal(Bible.hslVersHex(h, s, l), c);
  }
});
