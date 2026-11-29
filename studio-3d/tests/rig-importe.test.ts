// Tests du reciblage des personnages importés de Blender, sur le fichier réellement exporté par l'add-on
// (tests/fixtures/demo, produit par blender/exemples/creer_personnage_demo.py) : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// GLTFLoader attend un environnement navigateur : `self` suffit pour lire la géométrie, les os et les formes
// (la texture, elle, ne peut pas être décodée dans Node : avertissement attendu).
(globalThis as Record<string, unknown>).self = globalThis;
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { creerRigImporte, positionOs, verifierModele } = await import('../src/personnages/rig-importe.js');
const P = await import('../src/personnages/personnages.js');
const { valider } = await import('../src/bibliotheque/manifeste.js');

const dossier = new URL('./fixtures/demo/', import.meta.url);
const manifeste = JSON.parse(readFileSync(new URL('demo.studio.json', dossier), 'utf8'));
const octets = readFileSync(new URL('demo.glb', dossier));
const erreurConsole = console.error;
console.error = () => {}; // « Couldn't load texture » : attendu hors navigateur
const gltf = await new GLTFLoader().parseAsync(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength), '');
console.error = erreurConsole;
const outils = P.creerOutils(THREE);
const modele = { manifeste, scene: gltf.scene, animations: gltf.animations };
const nouveau = (taille?: number) => creerRigImporte(modele, outils, taille);

test('le manifeste exporté par Blender est valide', () => {
  assert.deepEqual(valider(manifeste), { ok: true, erreurs: [] });
  assert.equal(manifeste.pose_repos, 'T');
});

test('au repos, les bras du modèle exporté en pose T retombent le long du corps', () => {
  const r = nouveau();
  P.reinitialiser(r); P.finaliser(r);
  const epaule = positionOs(r, 'bras.L')!, main = positionOs(r, 'main.L')!;
  assert.ok(main.y < epaule.y - 0.35, `main ${main.y.toFixed(2)} sous l'épaule ${epaule.y.toFixed(2)}`);
  assert.ok(Math.abs(main.x - epaule.x) < 0.1, 'la main est à l\'aplomb de l\'épaule');
  // Le reste du corps garde sa pose de repos : la tête au-dessus du cou, les pieds en bas.
  assert.ok(positionOs(r, 'tete')!.y > positionOs(r, 'cou')!.y);
  assert.ok(positionOs(r, 'pied.L')!.y < 0.2);
});

test('le geste « saluer » lève la main droite au-dessus de l\'épaule, côté droit du personnage', () => {
  const r = nouveau();
  P.reinitialiser(r);
  P.appliquerPose(r, { epauleD: [0, 0, -2.6], coudeD: [0, 0, -0.4] }, 1);
  P.finaliser(r);
  const epaule = positionOs(r, 'bras.R')!, main = positionOs(r, 'main.R')!;
  assert.ok(main.y > epaule.y + 0.2, `main ${main.y.toFixed(2)} au-dessus de l'épaule ${epaule.y.toFixed(2)}`);
  assert.ok(main.x < 0, 'la main droite reste du côté droit (x négatif)');
});

test('pointer vers l\'avant et s\'asseoir : bras et genoux vers +Z (regard du personnage)', () => {
  const r = nouveau();
  P.reinitialiser(r);
  P.appliquerPose(r, { epauleD: [-1.5, 0, 0], hancheG: [-1.5, 0, 0], genouG: [1.5, 0, 0], hauteur: 0.52 }, 1);
  P.finaliser(r);
  assert.ok(positionOs(r, 'main.R')!.z > positionOs(r, 'bras.R')!.z + 0.3, 'bras tendu vers l\'avant');
  const genou = positionOs(r, 'jambe.L')!, hanche = positionOs(r, 'cuisse.L')!;
  assert.ok(genou.z > hanche.z + 0.25, 'genou devant la hanche');
  assert.ok(Math.abs(genou.y - hanche.y) < 0.15, 'cuisse à l\'horizontale');
  assert.ok(positionOs(r, 'pied.L')!.y < genou.y - 0.2, 'tibia vers le bas');
  assert.ok(hanche.y < 0.6, `bassin abaissé (${hanche.y.toFixed(2)} m)`);
});

test('le buste se répartit sur colonne et poitrine, et la tête suit', () => {
  const r = nouveau();
  P.reinitialiser(r);
  P.appliquerPose(r, { buste: [0.4, 0, 0] }, 1);
  P.finaliser(r);
  assert.ok(positionOs(r, 'tete')!.z > 0.1, 'le haut du corps penche vers l\'avant');
});

test('expressions, parole et clignement pilotent les shape keys du manifeste', () => {
  const r = nouveau();
  P.reinitialiser(r);
  P.expression(r, 'joie', 1);
  P.parler(r, 0.7);
  P.cligner(r, 1);
  P.finaliser(r);
  let corps: { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] } | null = null;
  r.racine.traverse(o => { const m = o as unknown as typeof corps & { isSkinnedMesh?: boolean; userData: Record<string, unknown> }; if (m && m.isSkinnedMesh && !m.userData.encre) corps = m; });
  assert.ok(corps);
  const c = corps as unknown as { morphTargetDictionary: Record<string, number>; morphTargetInfluences: number[] };
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.expr_joie], 1);
  assert.ok(Math.abs(c.morphTargetInfluences[c.morphTargetDictionary.bouche_ouvert] - 0.7) < 1e-9);
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.clignement], 1);
  // Une émotion sans forme dédiée se replie sur la plus proche (ironie → joie), sans erreur.
  P.reinitialiser(r); P.expression(r, 'ironie', 1); P.finaliser(r);
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.expr_joie], 1);
});

test('matériaux toon à 100 %, contours encrés, taille et hauteur des yeux', () => {
  const r = nouveau(1.2);
  const audit = P.audit(r);
  assert.equal(audit.ratio, 1, JSON.stringify(audit.nonConformes));
  assert.ok(audit.contours >= 1);
  r.racine.updateMatrixWorld(true);
  const boite = new THREE.Box3().setFromObject(r.racine.children[0]);
  assert.ok(Math.abs(boite.max.y - boite.min.y - 1.2) < 0.05, `taille ${(boite.max.y - boite.min.y).toFixed(2)} m`);
  const yeux = P.hauteurYeux(THREE, r);
  assert.ok(yeux > 0.9 && yeux < 1.2, `yeux à ${yeux.toFixed(2)} m`);
  const rapport = verifierModele(manifeste, audit.ratio, audit.contours);
  assert.equal(rapport.conforme, true);
});

test('deux instances du même modèle s\'animent indépendamment', () => {
  const a = nouveau(), b = nouveau();
  P.reinitialiser(a); P.appliquerPose(a, { epauleD: [0, 0, -2.6] }, 1); P.finaliser(a);
  P.reinitialiser(b); P.finaliser(b);
  assert.ok(positionOs(a, 'main.R')!.y > positionOs(b, 'main.R')!.y + 0.5);
});
