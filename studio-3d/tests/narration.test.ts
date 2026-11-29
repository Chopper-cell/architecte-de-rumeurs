// Phase N1 : socle narratif (projet v3, migration, chapitres, personnages, mystères, protection, bible) — npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Projet from '../src/noyau/projet.js';
import { Historique, chargerHistoire, modifierScenario, retoucherTemps } from '../src/noyau/commandes.js';
import * as N from '../src/narration/commandes-narration.js';
import { validerNarration, type Chapitre } from '../src/narration/modele.js';
import { exporterBible } from '../src/narration/export-markdown.js';
import { HISTOIRES } from '../src/scenario/histoires.js';

const T0 = new Date('2026-11-29T10:00:00Z');
const T1 = new Date('2026-11-29T11:00:00Z');

/** Une petite série complète, construite uniquement par des commandes (comme le fera l'interface). */
function serieDeTest() {
  const h = new Historique(Projet.nouveauProjet(HISTOIRES[0].texte, T0));
  let q = 0;
  const go = (c: Parameters<Historique['executer']>[0]) => h.executer(c, (q += 10_000));
  go(N.definirSerie({ titre: 'Les Rumeurs de Valbrume', logline: 'Trois amis enquêtent sur les secrets de leur village.' }, T1));
  go(N.definirUnivers({ nom: 'Valbrume', epoque: 'aujourd\'hui', regles: ['Aucune magie : tout a une explication.'] }, T1));
  go(N.inscrireTroupe(T1));
  go(N.ajouterPersonnage('marcel', 'Marcel', { role: 'antagoniste', maintenant: T1 }));
  go(N.modifierPersonnage('marcel', { secret: { ...h.projet.narration.personnages.find(p => p.id === 'marcel')!.secret!, identiteReelle: 'Le maire' } }, 'secret', T1));
  go(N.modifierPersonnage('alice', { role: 'protagoniste', relations: [{ avec: 'bruno', nature: 'amitié', intensite: 2, note: '' }],
    fiche: { peurs: ['être ridicule'] } as never }, 'fiche', T1));
  go(N.ajouterChapitre('s-1', 'La lettre', { maintenant: T1 }));
  go(N.ajouterMystere('Qui écrit les lettres anonymes ?', T1));
  go(N.modifierMystere('m-1', { introduitAu: 'ch-2', indices: [{ chapitre: 'ch-2', texte: 'Encre verte' }], verite: 'Marcel', savent: ['marcel'] }, T1));
  go(N.ajouterEvenementHistorique({ date: 'il y a 20 ans', titre: 'L\'incendie du moulin', description: 'Jamais élucidé.', consequences: [] }, T1));
  return h;
}

test('un projet v1 ou v2 devient une série « indépendante » d\'un chapitre, sans rien perdre', () => {
  const v2 = { format: 'studio-projet', version: 2, titre: 'Ancien', scenario: 'TITRE: Ancien\nALICE: Bonjour.', creeLe: T0.toISOString(),
    modifieLe: T0.toISOString(), reglages: { format: '9:16', voix: 'piper' }, retouches: { temps: { k: { duree: 3 } }, scenes: { 0: { decor: 'rue' } } } };
  const p = Projet.migrer(v2, T0);
  assert.equal(p.version, 3);
  assert.equal(p.titre, 'Ancien');
  assert.equal(p.narration.mode, 'independant');
  assert.equal(p.narration.chapitres.length, 1);
  assert.equal(Projet.scenarioCourant(p), v2.scenario);
  assert.deepEqual(Projet.retouchesCourantes(p), v2.retouches);
  assert.equal(p.reglages.format, '9:16');
  assert.equal(p.reglages.voix, 'piper');
  assert.equal((p as unknown as Record<string, unknown>).scenario, undefined, 'plus de scénario hors des chapitres');
  assert.ok(Projet.valider(p).ok);
  // Version 0 (texte brut) et v1 aussi.
  assert.equal(Projet.scenarioCourant(Projet.migrer('TITRE: Brut', T0)), 'TITRE: Brut');
});

test('une série complète s\'enregistre et se rouvre à l\'identique', () => {
  const p = serieDeTest().projet;
  assert.equal(p.narration.mode, 'serie');
  assert.equal(p.titre, 'Les Rumeurs de Valbrume');
  assert.deepEqual(validerNarration(p.narration), []);
  const relu = Projet.charger(Projet.serialiser(p));
  assert.deepEqual(relu, p);
});

test('le studio 3D travaille sur le chapitre ouvert ; changer de chapitre ne mélange rien', () => {
  const h = serieDeTest();
  const n = h.projet.narration;
  assert.equal(n.chapitreOuvert, 'ch-2', 'le nouveau chapitre est ouvert');
  const vierge = Projet.scenarioCourant(h.projet);
  assert.match(vierge, /^TITRE: La lettre/);
  assert.match(vierge, /PERSONNAGE: ALICE/, 'la troupe de la série est reprise (même modèle 3D)');
  h.executer(modifierScenario(vierge + 'ALICE: Une lettre ?\n'), 1e9);
  h.executer(retoucherTemps('x|dialogue|y|0', { duree: 4 }, 'durée'), 1e9 + 10_000);
  h.executer(N.ouvrirChapitre('ch-1'), 1e9 + 20_000);
  assert.equal(Projet.scenarioCourant(h.projet), HISTOIRES[0].texte, 'chapitre 1 intact');
  assert.deepEqual(Projet.retouchesCourantes(h.projet), { temps: {}, scenes: {} });
  h.executer(N.ouvrirChapitre('ch-2'), 1e9 + 30_000);
  assert.match(Projet.scenarioCourant(h.projet), /Une lettre \?/);
  assert.equal(Projet.retouchesCourantes(h.projet).temps['x|dialogue|y|0'].duree, 4);
  // En mode série, le titre du projet reste celui de la série.
  assert.equal(h.projet.titre, 'Les Rumeurs de Valbrume');
});

test('les références sont vérifiées : chapitre, personnage, saison inconnus → erreur explicite', () => {
  const p = serieDeTest().projet;
  const casse = (f: (n: typeof p.narration) => void) => {
    const n = JSON.parse(JSON.stringify(p.narration));
    f(n);
    return validerNarration(n);
  };
  assert.match(casse(n => { n.chapitreOuvert = 'ch-99'; }).join(), /chapitre ouvert inconnu/);
  assert.match(casse(n => { n.chapitres[0].effets.push({ type: 'blessure', sujet: 'fantome', valeur: 'bras' }); }).join(), /personnage inconnu fantome/);
  assert.match(casse(n => { n.mysteres[0].indices.push({ chapitre: 'ch-42', texte: '?' }); }).join(), /chapitre inconnu ch-42/);
  assert.match(casse(n => { n.chapitres[1].saison = 's-9'; }).join(), /saison inconnue/);
  assert.match(casse(n => { n.personnages.push({ ...n.personnages[0] }); }).join(), /personnage en double/);
  assert.throws(() => N.modifierPersonnage('alice', { relations: [{ avec: 'zoe', nature: '', intensite: 0, note: '' }] }).appliquer(p), /inconnu : zoe/);
  assert.throws(() => N.supprimerPersonnage('marcel').appliquer(p), /cité dans l'histoire/);
  assert.throws(() => N.supprimerChapitre('ch-2').appliquer(p), /cité par 1 mystère/);
});

test('un chapitre validé ne peut plus être modifié en silence, ni par le studio ni par la narration', () => {
  const h = serieDeTest();
  // Simule une validation (la procédure complète arrive en phase N3).
  const n = h.projet.narration;
  const valide: Chapitre = { ...n.chapitres[1], statut: 'valide', valideLe: T1.toISOString() };
  const p = { ...h.projet, narration: { ...n, chapitres: [n.chapitres[0], valide] } };
  assert.throws(() => modifierScenario('autre').appliquer(p), N.ChapitreVerrouille);
  assert.throws(() => retoucherTemps('k', { duree: 2 }, 'd').appliquer(p), /validé/);
  assert.throws(() => chargerHistoire('TITRE: X', 'X').appliquer(p), /validé/);
  assert.throws(() => N.modifierChapitre('ch-2', { titre: 'Autre' }).appliquer(p), /validé/);
  assert.throws(() => N.supprimerChapitre('ch-2').appliquer(p), /validé/);
  assert.throws(() => N.modifierChapitre('ch-1', { statut: 'valide' }).appliquer(p), /phase N3/);
  // L'historique n'a pas bougé après un refus.
  const hist = new Historique(p);
  assert.throws(() => hist.executer(modifierScenario('autre')));
  assert.equal(hist.projet, p);
  assert.equal(hist.peutAnnuler(), false);
});

test('ordre des chapitres, suppression et annulation', () => {
  const h = serieDeTest();
  h.executer(N.ajouterChapitre('s-1', 'Le moulin'), 2e9);
  assert.deepEqual(h.projet.narration.serie.saisons[0].chapitres, ['ch-1', 'ch-2', 'ch-3']);
  h.executer(N.deplacerChapitre('ch-3', 1), 2e9 + 10_000);
  assert.deepEqual(h.projet.narration.serie.saisons[0].chapitres, ['ch-1', 'ch-3', 'ch-2']);
  assert.deepEqual(h.projet.narration.chapitres.map(c => [c.id, c.numero]), [['ch-1', 1], ['ch-2', 3], ['ch-3', 2]]);
  h.executer(N.supprimerChapitre('ch-3'), 2e9 + 20_000);
  assert.deepEqual(h.projet.narration.chapitres.map(c => [c.id, c.numero]), [['ch-1', 1], ['ch-2', 2]]);
  h.annuler();
  h.annuler();
  assert.deepEqual(h.projet.narration.serie.saisons[0].chapitres, ['ch-1', 'ch-2', 'ch-3']);
  assert.deepEqual(validerNarration(h.projet.narration), []);
});

test('registre des personnages : la troupe du scénario est inscrite une seule fois, fiches conservées', () => {
  const h = serieDeTest();
  const n = h.projet.narration;
  assert.deepEqual(n.personnages.map(p => p.id), ['alice', 'bruno', 'chloe', 'marcel']);
  assert.equal(n.personnages[0].nom, 'Alice');
  assert.match(n.personnages[0].visuel, /^PERSONNAGE: ALICE \| couleur=#d1495b/);
  assert.deepEqual(n.personnages[0].fiche.peurs, ['être ridicule']);
  const avant = h.projet;
  h.executer(N.inscrireTroupe(), 3e9);
  assert.equal(h.projet, avant, 'rien de nouveau : aucune étape d\'annulation');
  assert.ok(n.personnages.find(p => p.id === 'marcel')!.secret, 'un antagoniste a une fiche secrète');
});

test('bible de la série en Markdown : tout est là, les secrets seulement sur demande', () => {
  const p = serieDeTest().projet;
  const md = exporterBible(p);
  for (const attendu of ['Les Rumeurs de Valbrume', 'Valbrume', 'Aucune magie', 'Alice (protagoniste)', 'être ridicule',
    'Bruno — amitié (+2)', 'Qui écrit les lettres anonymes ?', 'Encre verte', 'Chapitre 2 — La lettre', 'L\'incendie du moulin']) {
    assert.ok(md.includes(attendu), `absent : ${attendu}`);
  }
  assert.ok(!md.includes('Le maire'), 'identité secrète masquée par défaut');
  assert.ok(md.includes('masquée'));
  const complet = exporterBible(p, { avecSecrets: true });
  assert.ok(complet.includes('Le maire') && complet.includes('**Vérité** : Marcel'));
});
