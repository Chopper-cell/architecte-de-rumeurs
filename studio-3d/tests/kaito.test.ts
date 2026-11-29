// Tests sur un vrai personnage : Kaito (MPFB + Rigify, exporté de Kaito_v002.blend — copie stylisée de Kaito_v001.blend — par l'add-on) : npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

(globalThis as Record<string, unknown>).self = globalThis;
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { creerRigImporte, positionOs } = await import('../src/personnages/rig-importe.js');
const P = await import('../src/personnages/personnages.js');
const { valider } = await import('../src/bibliotheque/manifeste.js');

const dossier = new URL('../bibliotheque/kaito/', import.meta.url);
const manifeste = JSON.parse(readFileSync(new URL('kaito.studio.json', dossier), 'utf8'));
const octets = readFileSync(new URL('kaito.glb', dossier));
const erreurConsole = console.error;
console.error = () => {};
const gltf = await new GLTFLoader().parseAsync(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength), '');
console.error = erreurConsole;
const outils = P.creerOutils(THREE);
const modele = { manifeste, scene: gltf.scene, animations: gltf.animations };

const os = (rig: ReturnType<typeof creerRigImporte>, nom: string) => {
  let b: InstanceType<typeof THREE.Object3D> | null = null;
  const n = THREE.PropertyBinding.sanitizeNodeName(nom);
  rig.racine.traverse(o => { if ((o as { isBone?: boolean }).isBone && o.name === n) b = o; });
  rig.racine.updateMatrixWorld(true);
  return rig.racine.worldToLocal((b as unknown as InstanceType<typeof THREE.Object3D>).getWorldPosition(new THREE.Vector3()));
};

test('manifeste de Kaito valide, squelette Rigify reconnu, 13 formes du visage', () => {
  assert.deepEqual(valider(manifeste), { ok: true, erreurs: [] });
  assert.equal(manifeste.os.bras_L ?? manifeste.os['bras.L'], 'DEF-upper_arm.L');
  assert.deepEqual(manifeste.formes.yeux.clignement, ['eyeBlinkLeft', 'eyeBlinkRight']);
  assert.equal(manifeste.formes.expressions.joie, 'EXPR_Sourire');
});

test('les os orphelins de Rigify (bras, yeux, mâchoire, os d\'aide) sont rattachés au corps', () => {
  const r = creerRigImporte(modele, outils);
  assert.ok(r.racine.userData.osRattaches > 50, `${r.racine.userData.osRattaches} os rattachés`);
  P.reinitialiser(r); P.finaliser(r);
  const coudeAide = os(r, 'DEF-elbow-helper.L'), coude = positionOs(r, 'avant_bras.L')!;
  // Bras levé : l'os d'aide du coude suit le coude (avant, il restait près de la hanche et étirait la manche).
  P.reinitialiser(r); P.appliquerPose(r, { epauleG: [0, 0, 2.6] }, 1); P.finaliser(r);
  const coudeAideLeve = os(r, 'DEF-elbow-helper.L'), coudeLeve = positionOs(r, 'avant_bras.L')!;
  assert.ok(coudeAide.distanceTo(coude) < 0.12);
  assert.ok(coudeAideLeve.distanceTo(coudeLeve) < 0.12, `aide du coude à ${coudeAideLeve.distanceTo(coudeLeve).toFixed(2)} m du coude`);
  // La tête tourne : les yeux et la mâchoire suivent.
  P.reinitialiser(r); P.finaliser(r);
  const oeil = os(r, 'DEF-eye.L'), machoire = os(r, 'DEF-jaw');
  P.reinitialiser(r); P.appliquerPose(r, { tete: [0, 0.8, 0] }, 1); P.finaliser(r);
  assert.ok(os(r, 'DEF-eye.L').distanceTo(oeil) > 0.04, 'l\'œil a bougé avec la tête');
  assert.ok(os(r, 'DEF-jaw').distanceTo(machoire) > 0.02, 'la mâchoire a bougé avec la tête');
});

test('pose A recalée : au repos les mains de Kaito pendent le long du corps', () => {
  const r = creerRigImporte(modele, outils);
  P.reinitialiser(r); P.finaliser(r);
  for (const c of ['L', 'R']) {
    const epaule = positionOs(r, `bras.${c}`)!, main = positionOs(r, `main.${c}`)!;
    assert.ok(main.y < epaule.y - 0.4, `main ${c} sous l'épaule`);
    assert.ok(Math.abs(main.x - epaule.x) < 0.12, `main ${c} à l'aplomb de l'épaule (écart ${(main.x - epaule.x).toFixed(2)})`);
  }
});

test('l\'épée et le fourreau suivent le buste', () => {
  const r = creerRigImporte(modele, outils);
  const epee = () => { let o: InstanceType<typeof THREE.Object3D> | null = null; r.racine.traverse(x => { if (x.name.startsWith('KAITO_Sword_Blade')) o = x; }); r.racine.updateMatrixWorld(true); return (o as unknown as InstanceType<typeof THREE.Object3D>).getWorldPosition(new THREE.Vector3()); };
  P.reinitialiser(r); P.finaliser(r);
  const avant = epee();
  P.reinitialiser(r); P.appliquerPose(r, { buste: [0.5, 0, 0] }, 1); P.finaliser(r);
  assert.ok(epee().distanceTo(avant) > 0.05);
});

test('Kaito est 100 % cartoon après conversion, et ses formes du visage répondent', () => {
  const r = creerRigImporte(modele, outils);
  assert.equal(P.audit(r).ratio, 1);
  P.reinitialiser(r); P.expression(r, 'joie', 1); P.cligner(r, 1); P.parler(r, 0.6); P.finaliser(r);
  let corps: { morphTargetDictionary: Record<string, number>; morphTargetInfluences: number[] } | null = null;
  r.racine.traverse(o => { const m = o as unknown as { morphTargetDictionary?: Record<string, number>; userData: Record<string, unknown> }; if (m.morphTargetDictionary && 'EXPR_Sourire' in m.morphTargetDictionary && !m.userData.encre) corps = m as never; });
  const c = corps!;
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.EXPR_Sourire], 1);
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.eyeBlinkLeft], 1);
  assert.equal(c.morphTargetInfluences[c.morphTargetDictionary.eyeBlinkRight], 1);
  assert.ok(Math.abs(c.morphTargetInfluences[c.morphTargetDictionary.jawOpen] - 0.6) < 1e-9);
});
