// Tests du choix des voix : node --test studio-3d/tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Voix = require('../src/voix.js');

const voixAppareil = [
  { name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR', localService: false },
  { name: 'Microsoft Henri Online (Natural) - French (France)', lang: 'fr-FR', localService: false },
  { name: 'Microsoft Hortense - French (France)', lang: 'fr-FR', localService: true },
  { name: 'Microsoft Paul - French (France)', lang: 'fr-FR', localService: true },
  { name: 'Google français', lang: 'fr-FR', localService: false },
  { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true }
];

test('reconnaît le genre des voix du système d\'après leur nom', () => {
  assert.equal(Voix.genreVoixNavigateur('Microsoft Denise Online (Natural) - French (France)'), 'femme');
  assert.equal(Voix.genreVoixNavigateur('Thomas'), 'homme');
  assert.equal(Voix.genreVoixNavigateur('Amélie'), 'femme');
  assert.equal(Voix.genreVoixNavigateur('Microsoft Paul - French (France)'), 'homme');
  assert.equal(Voix.genreVoixNavigateur('Google français'), 'femme');
  assert.equal(Voix.genreVoixNavigateur('Voix inconnue 3'), 'inconnu');
});

test('les voix naturelles passent avant les voix standard', () => {
  assert.ok(Voix.naturelVoixNavigateur(voixAppareil[0]) > Voix.naturelVoixNavigateur(voixAppareil[2]));
});

test('chaque personnage reçoit une voix de son genre, distincte tant que possible', () => {
  const persos = [
    { id: 'alice', voix: { genre: 'femme' } }, { id: 'bruno', voix: { genre: 'homme' } },
    { id: 'chloe', voix: { genre: 'femme' } }, { id: 'dan', voix: { genre: 'homme' } }
  ];
  const a = Voix.attribuer(persos, voixAppareil);
  assert.equal(a.get('alice').navigateur.voix.name, voixAppareil[0].name, 'la plus naturelle d\'abord');
  assert.equal(a.get('bruno').navigateur.voix.name, voixAppareil[1].name);
  assert.notEqual(a.get('chloe').navigateur.voix.name, a.get('alice').navigateur.voix.name);
  assert.notEqual(a.get('dan').navigateur.voix.name, a.get('bruno').navigateur.voix.name);
  for (const id of ['alice', 'chloe']) assert.ok(Voix.PIPER_VOIX.femme.includes(a.get(id).piper));
  for (const id of ['bruno', 'dan']) assert.ok(Voix.PIPER_VOIX.homme.includes(a.get(id).piper));
  assert.notEqual(a.get('alice').piper, a.get('chloe').piper);
});

test('sans voix du bon genre sur l\'appareil, la hauteur est compensée', () => {
  const a = Voix.attribuer([{ id: 'x', voix: { genre: 'homme' } }], [voixAppareil[0]]);
  assert.ok(a.get('x').navigateur.hauteurCompensee < 1);
});

test('intonation : la tristesse ralentit, le chuchotement baisse le volume', () => {
  const triste = Voix.prosodie({ hauteur: 1, debit: 1 }, 'tristesse');
  const chuchote = Voix.prosodie({ hauteur: 1, debit: 1 }, 'chuchote');
  assert.ok(triste.debit < 1);
  assert.ok(chuchote.volume < 0.6);
  assert.ok(Voix.prosodie({ hauteur: 1.2, debit: 1 }, 'neutre').hauteur > 1.1, 'timbre du personnage conservé');
});
