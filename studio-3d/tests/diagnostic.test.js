// Tests du profil de machine : node --test studio-3d/tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { profiler } = require('../src/diagnostic.js');

const mesures = (ips3vfx, ips3, extra = {}) => ({
  gpu: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)', webgl2: true, voixFr: 2, memoireGo: 8,
  bancs: [{ personnages: 3, vfx: true, ips: ips3vfx }, { personnages: 3, vfx: false, ips: ips3 }],
  encodeurs: [{ codec: 'avc1.640028', materiel: true, pris: true }, { codec: 'mp4a.40.2', materiel: false, pris: true }],
  ...extra
});

test('profil confortable, standard ou modeste selon la fluidité mesurée', () => {
  assert.equal(profiler(mesures(45, 90)).profil, 'confortable');
  assert.equal(profiler(mesures(20, 40)).profil, 'standard');
  assert.equal(profiler(mesures(8, 15)).profil, 'modeste');
});

test('un rendu logiciel est toujours classé modeste et signalé', () => {
  const r = profiler(mesures(60, 90, { gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))' }));
  assert.equal(r.profil, 'modeste');
  assert.ok(r.remarques.some(x => x.includes('logiciel')));
});

test('sans encodeur H.264, l\'export MP4 passe par FFmpeg', () => {
  const r = profiler(mesures(45, 90, { encodeurs: [] }));
  assert.equal(r.exportMp4, 'FFmpeg requis');
  assert.ok(r.remarques.some(x => x.includes('FFmpeg')));
  assert.equal(profiler(mesures(45, 90)).exportMp4, 'H.264 matériel dans le navigateur');
});
