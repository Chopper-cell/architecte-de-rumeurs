// Les dix histoires : chaque action doit être réellement jouable par le moteur — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Parser from '../src/scenario/parser.js';
import * as Director from '../src/scenario/director.js';
import * as Bible from '../src/personnages/bible.js';
import { HISTOIRES } from '../src/scenario/histoires.js';

const troupe = ['alice', 'bruno', 'chloe'];

test('dix histoires, titres et identifiants uniques, avec la troupe d\'origine', () => {
  assert.equal(HISTOIRES.length, 10);
  assert.equal(new Set(HISTOIRES.map(h => h.id)).size, 10);
  assert.equal(new Set(HISTOIRES.map(h => h.titre)).size, 10);
  for (const h of HISTOIRES) {
    const s = Parser.analyser(h.texte);
    assert.equal(s.titre, h.titre, h.id);
    assert.deepEqual(s.personnages.map(p => p.id).sort(), troupe, h.id);
    assert.ok(h.resume.length > 20, h.id);
  }
});

for (const h of HISTOIRES) {
  test(`« ${h.titre} » : toutes les actions sont jouables, sans avertissement`, () => {
    const s = Parser.analyser(h.texte);
    assert.deepEqual(s.avertissements, [], 'analyse du scénario');
    const plan = Director.construirePlan(s);
    assert.deepEqual(plan.avertissements, [], 'réalisation');
    const actions = plan.temps.filter(t => t.type === 'action');
    assert.ok(actions.length >= 6, `${actions.length} actions`);
    for (const a of actions) {
      assert.ok(a.verbe, `action non reconnue : « ${a.texte} »`);
      assert.ok(a.sujets.length > 0, `action sans personnage : « ${a.texte} »`);
    }
    // Une cible nommée (personnage ou repère du décor) doit avoir été trouvée.
    s.scenes.forEach((sc, i) => {
      const decor = Director.DECORS[plan.scenes[i].decor];
      for (const x of sc.temps.filter(x => x.type === 'action')) {
        const a = Director.analyserAction(x.texte, s.personnages, decor);
        const n = Parser.normaliser(x.texte);
        for (const r of Object.keys(decor.reperes)) {
          if (new RegExp(`\\b${r}\\b`).test(n) && !(a.cible && a.cible.personnage)) {
            assert.equal(a.cible && a.cible.repere, r, `repère « ${r} » non utilisé dans « ${x.texte} »`);
          }
        }
      }
    });
    // Durée d'une courte séquence (TikTok ou épisode court).
    assert.ok(plan.duree > 45 && plan.duree < 150, `durée ${plan.duree} s`);
    // Chaque personnage déclaré joue, et chacun est conforme à la bible graphique.
    for (const p of s.personnages) {
      assert.ok(plan.temps.some(t => t.personnage === p.id || (t.sujets || []).includes(p.id)), `${p.id} ne joue pas`);
      assert.ok(Bible.normaliser(p).rapport.conforme, `${p.id} non conforme`);
    }
  });
}

test('ensemble, les histoires couvrent les décors et presque tout le répertoire d\'actions', () => {
  const decors = new Set();
  const verbes = new Set();
  for (const h of HISTOIRES) {
    const plan = Director.construirePlan(Parser.analyser(h.texte));
    plan.scenes.forEach(sc => decors.add(sc.decor));
    plan.temps.filter(t => t.type === 'action').forEach(t => verbes.add(t.verbe));
  }
  assert.deepEqual([...decors].sort(), Object.keys(Director.DECORS).sort());
  assert.ok(verbes.size >= 17, `${verbes.size} actions différentes : ${[...verbes].sort().join(', ')}`);
});

test('verbes ambigus : « se retourne » et « recule d\'un pas » ne sont pas des déplacements', () => {
  const s = Parser.analyser(HISTOIRES[0].texte);
  const decor = Director.DECORS.place;
  assert.equal(Director.analyserAction('Bruno se retourne.', s.personnages, decor).verbe, 'retourner');
  assert.equal(Director.analyserAction('Bruno recule d\'un pas.', s.personnages, decor).verbe, 'sursauter');
  assert.equal(Director.analyserAction('Bruno retourne vers la fontaine.', s.personnages, decor).verbe, 'marcher');
});

test('aller vers un objet plein (fontaine, arbre…) : on s\'arrête devant, sans entrer dedans', () => {
  for (const h of HISTOIRES) {
    const plan = Director.construirePlan(Parser.analyser(h.texte));
    for (const d of plan.deplacements) {
      const sc = plan.scenes[d.scene];
      for (const [nom, rayon] of [['fontaine', 1.6], ['arbre', 0.5], ['comptoir', 0.6], ['table', 0.6], ['bureau', 0.6]]) {
        const r = sc.reperes[nom];
        if (r) assert.ok(Math.hypot(d.vers[0] - r[0], d.vers[1] - r[1]) >= rayon, `${h.id} : ${d.personnage} finit dans « ${nom} »`);
      }
    }
  }
});
