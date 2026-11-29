// Mémoire narrative, continuité et validation des chapitres — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Projet from '../src/noyau/projet.js';
import { Historique, modifierScenario } from '../src/noyau/commandes.js';
import * as N from '../src/narration/commandes-narration.js';
import { analyserContinuite, calculerEtat } from '../src/narration/memoire.js';
import type { Effet } from '../src/narration/modele.js';

const T = new Date('2026-11-30T10:00:00Z');
const troupe = 'PERSONNAGE: ALICE | genre=femme\nPERSONNAGE: BRUNO | genre=homme\n';

/** Une série de trois chapitres, avec effets. */
function serie() {
  const h = new Historique(Projet.nouveauProjet(`TITRE: Ch1\n${troupe}SCÈNE 1 — EXT. RUE — NUIT\nALICE: Bonjour.\n`, T));
  let q = 0;
  const go = (c: Parameters<Historique['executer']>[0]) => h.executer(c, (q += 10_000));
  go(N.definirSerie({ titre: 'Test' }, T));
  go(N.inscrireTroupe(T));
  const fiche = (accroche: string) => ({ ...h.projet.narration.chapitres[0].fiche, accroche, cliffhanger: { type: 'question', texte: '?' } });
  const effets1: Effet[] = [
    { type: 'objet_gagne', sujet: 'alice', valeur: 'La clé du moulin' },
    { type: 'blessure', sujet: 'bruno', valeur: 'Bras gauche' },
    { type: 'apprend', sujet: 'alice', valeur: 'Le maire ment.' },
    { type: 'relation', sujet: 'alice', cible: 'bruno', valeur: 'Elle lui en veut.', delta: -1 }
  ];
  go(N.modifierChapitre('ch-1', { fiche: fiche('Une voix.'), effets: effets1 }, 'ch1', T));
  go(N.ajouterChapitre('s-1', 'Ch2', { scenario: `TITRE: Ch2\n${troupe}SCÈNE 1 — EXT. RUE — JOUR\nBRUNO: Salut.\n`, maintenant: T }));
  go(N.modifierChapitre('ch-2', { fiche: fiche('Un cri.'), effets: [{ type: 'objet_perdu', sujet: 'alice', valeur: 'la clé du moulin.' }, { type: 'guerison', sujet: 'bruno', valeur: 'Bras gauche' }] }, 'ch2', T));
  go(N.ajouterChapitre('s-1', 'Ch3', { scenario: `TITRE: Ch3\n${troupe}SCÈNE 1 — EXT. RUE — JOUR\nALICE: Fin.\n`, maintenant: T }));
  go(N.modifierChapitre('ch-3', { fiche: fiche('Un silence.'), effets: [{ type: 'mort', sujet: 'bruno', valeur: 'Chute du moulin' }] }, 'ch3', T));
  return { h, go };
}

test('la mémoire est calculée à partir des effets des chapitres validés, dans l\'ordre', () => {
  const { h, go } = serie();
  assert.deepEqual(calculerEtat(h.projet.narration).etat.personnages, {}, 'rien de validé : mémoire vide');
  go(N.validerChapitre('ch-1', { maintenant: T }));
  let e = calculerEtat(h.projet.narration).etat;
  assert.deepEqual(e.personnages.alice.objets, ['La clé du moulin']);
  assert.deepEqual(e.personnages.bruno.blessures, ['Bras gauche']);
  assert.deepEqual(e.personnages.alice.connaissances, ['Le maire ment.']);
  assert.deepEqual(e.personnages.alice.relations.bruno, { delta: -1, note: 'Elle lui en veut.' });
  assert.equal(e.personnages.alice.premiereApparition, 1);
  go(N.validerChapitre('ch-2', { maintenant: T }));
  e = calculerEtat(h.projet.narration).etat;
  assert.deepEqual(e.personnages.alice.objets, [], 'objet perdu (nom comparé sans casse ni ponctuation)');
  assert.deepEqual(e.personnages.bruno.blessures, [], 'guéri');
  assert.equal(e.jusquAu, 2);
  // Un instantané de mémoire par validation, enregistré dans le projet.
  assert.equal(h.projet.narration.memoire.instantanes.length, 2);
  assert.equal(h.projet.narration.memoire.instantanes[1].chapitre, 'ch-2');
  assert.deepEqual(Projet.charger(Projet.serialiser(h.projet)), h.projet, 'la mémoire survit à l\'enregistrement');
});

test('validation : ordre obligatoire, chapitre verrouillé, annulable', () => {
  const { h, go } = serie();
  assert.throws(() => h.executer(N.validerChapitre('ch-2')), /précédents non validés : 1/);
  assert.equal(h.projet.narration.chapitres[1].statut, 'idee', 'refus : rien n\'a changé');
  go(N.validerChapitre('ch-1', { maintenant: T }));
  const c1 = h.projet.narration.chapitres[0];
  assert.equal(c1.statut, 'valide');
  assert.equal(c1.valideLe, T.toISOString());
  go(N.ouvrirChapitre('ch-1', T));
  assert.throws(() => h.executer(modifierScenario('autre')), /validé/, 'chapitre ouvert verrouillé');
  assert.throws(() => h.executer(N.validerChapitre('ch-1')), /validé/);
  h.annuler(); // ouverture du chapitre 1
  h.annuler(); // validation
  assert.equal(h.projet.narration.chapitres[0].statut, 'brouillon');
  assert.equal(h.projet.narration.memoire.instantanes.length, 0);
});

test('continuité : un mort qui parle, un objet ou une blessure inventés sont signalés et classés', () => {
  const { h, go } = serie();
  go(N.validerChapitre('ch-1', { maintenant: T }));
  go(N.validerChapitre('ch-2', { maintenant: T }));
  go(N.validerChapitre('ch-3', { maintenant: T }));
  // Chapitre 4 : Bruno (mort au chapitre 3) parle, perd un objet qu'il n'a pas, guérit d'une blessure inexistante.
  go(N.ajouterChapitre('s-1', 'Ch4', { scenario: `TITRE: Ch4\n${troupe}SCÈNE 1 — EXT. RUE — JOUR\nBRUNO: Je suis revenu.\nALICE: Impossible.\n`, maintenant: T }));
  go(N.modifierChapitre('ch-4', { effets: [{ type: 'objet_perdu', sujet: 'alice', valeur: 'Une lampe' }, { type: 'guerison', sujet: 'alice', valeur: 'Jambe' }] }, 'ch4', T));
  const pb = analyserContinuite(h.projet.narration, 'ch-4');
  assert.ok(pb.some(p => p.gravite === 'critique' && /bruno apparaît alors qu'il est mort/.test(p.message)));
  assert.ok(pb.some(p => p.gravite === 'important' && /Une lampe/.test(p.message)));
  assert.ok(pb.some(p => p.gravite === 'important' && /Jambe/.test(p.message)));
  assert.ok(pb.some(p => /accroche/.test(p.message)), 'fiche incomplète signalée');
  assert.ok(pb.every(p => p.correction.length > 0), 'chaque problème propose une correction');
  // Critique : refusé… sauf si l'utilisateur décide de passer outre.
  assert.throws(() => h.executer(N.validerChapitre('ch-4')), N.ValidationRefusee);
  go(N.validerChapitre('ch-4', { forcer: true, maintenant: T }));
  assert.equal(h.projet.narration.chapitres[3].statut, 'valide');
  // Le flash-back explicite lève l'objection.
  const flash = { ...h.projet.narration, chapitres: h.projet.narration.chapitres.map(c => (c.id === 'ch-4' ? { ...c, statut: 'brouillon' as const, scenario: c.scenario + '# flash-back\n' } : c)) };
  assert.ok(!analyserContinuite(flash, 'ch-4').some(p => /mort/.test(p.message)));
});

test('une voix hors champ n\'est pas une apparition', () => {
  const { h, go } = serie();
  go(N.modifierChapitre('ch-1', { scenario: `TITRE: Ch1\n${troupe}SCÈNE 1 — EXT. RUE — NUIT\nBRUNO: (voix off) On t'observe.\nALICE: Qui est là ?\n` }, 'voix', T));
  go(N.validerChapitre('ch-1', { maintenant: T }));
  const e = calculerEtat(h.projet.narration).etat;
  assert.equal(e.personnages.alice.premiereApparition, 1);
  assert.equal(e.personnages.bruno.premiereApparition, null, 'Bruno n\'est qu\'une voix');
});
