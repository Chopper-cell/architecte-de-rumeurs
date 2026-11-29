// Test de bout en bout du studio compilé (dist/) dans Chromium.
// Prérequis : Playwright installé (npx playwright install chromium). Lancer : npm run test:e2e
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

const racine = path.resolve(__dirname, '..', '..');
const url = f => 'file://' + path.join(racine, f);
let echecs = 0;
const verifier = (cond, message) => { console.log((cond ? 'ok   ' : 'ÉCHEC') + ' ' + message); if (!cond) echecs++; };

(async () => {
  const navigateur = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await navigateur.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 1000 } });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });

  await page.goto(url('index.html'));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.studio && window.studio.plan, null, { timeout: 30000 });
  const plan = await page.evaluate(() => ({ duree: studio.plan.duree, temps: studio.plan.temps.length, persos: studio.plan.personnages.length }));
  verifier(plan.duree > 30 && plan.persos === 3, `l'exemple est généré (${plan.duree} s, ${plan.temps} plans, ${plan.persos} personnages)`);

  // Le rendu produit une image non uniforme.
  await page.evaluate(() => studio.sauter(10));
  await page.waitForTimeout(500);
  const variance = await page.evaluate(() => {
    const c = document.querySelector('#rendu');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let s = 0, s2 = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { const v = d[i] + d[i + 1] + d[i + 2]; s += v; s2 += v * v; n++; }
    return s2 / n - (s / n) ** 2;
  });
  verifier(variance > 100, `l'image rendue contient une scène (variance ${Math.round(variance)})`);

  // Commandes : réglage puis annulation et rétablissement.
  await page.uncheck('#opt-soustitres');
  verifier(await page.evaluate(() => studio.historique.projet.reglages.sousTitres === false), 'décocher les sous-titres modifie le projet');
  await page.click('#annuler');
  verifier(await page.isChecked('#opt-soustitres'), 'Annuler recoche la case');
  await page.click('#retablir');
  verifier(!(await page.isChecked('#opt-soustitres')), 'Rétablir la décoche à nouveau');

  // Modification du scénario, annulation au clavier.
  const avant = await page.inputValue('#scenario');
  await page.fill('#scenario', avant.replace('TITRE: La Rumeur du boulanger', 'TITRE: Test annulation'));
  await page.click('#generer');
  verifier(await page.evaluate(() => studio.plan.titre === 'Test annulation'), 'le nouveau titre est pris en compte');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  verifier((await page.inputValue('#scenario')) === avant, 'Ctrl+Z restaure le scénario');
  verifier(await page.evaluate(() => studio.plan.titre === 'La Rumeur du boulanger'), 'le plan est régénéré après l\'annulation');

  // Enregistrer le projet, puis le rouvrir.
  const telechargement = page.waitForEvent('download');
  await page.click('#enregistrer');
  const fichier = await telechargement;
  const chemin = path.join(os.tmpdir(), 'studio-e2e.studio.json');
  await fichier.saveAs(chemin);
  const projet = JSON.parse(fs.readFileSync(chemin, 'utf8'));
  verifier(projet.format === 'studio-projet' && projet.version === 1 && projet.reglages.sousTitres === false, `projet enregistré (${fichier.suggestedFilename()})`);
  await page.click('#nouveau');
  verifier(await page.evaluate(() => studio.plan.titre === 'Nouveau projet'), 'Nouveau projet');
  await page.setInputFiles('#importer', chemin);
  await page.waitForFunction(() => studio.plan.titre === 'La Rumeur du boulanger', null, { timeout: 10000 });
  verifier(!(await page.isChecked('#opt-soustitres')), 'le projet rouvert retrouve ses réglages');

  // Enregistrement automatique : la page rechargée retrouve le projet.
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForFunction(() => window.studio && window.studio.plan, null, { timeout: 30000 });
  verifier(!(await page.isChecked('#opt-soustitres')), 'le projet est restauré après rechargement de la page');

  // Format vertical 9:16 : aperçu, résolutions, annulation.
  await page.selectOption('#opt-format', '9:16');
  const vertical = await page.evaluate(() => {
    const c = document.querySelector('#rendu');
    return { l: c.width, h: c.height, classe: document.querySelector('.ecran').classList.contains('vertical'),
             options: [...document.querySelectorAll('#opt-resolution option')].map(o => o.value) };
  });
  verifier(vertical.l === 720 && vertical.h === 1280 && vertical.classe, `passage en 9:16 (aperçu ${vertical.l} × ${vertical.h})`);
  verifier(vertical.options.includes('1080x1920'), 'la résolution 1080 × 1920 est proposée');
  await page.evaluate(() => studio.sauter(10));
  await page.waitForTimeout(400);
  verifier(await page.isDisabled('#opt-cinema'), 'les bandes cinéma sont désactivées en vertical');
  await page.click('#annuler');
  const retour = await page.evaluate(() => [document.querySelector('#rendu').width, studio.historique.projet.reglages.format]);
  verifier(retour[0] === 1280 && retour[1] === '16:9', 'Annuler revient au 16:9 en une seule étape');
  const h264 = await page.evaluate(async () => typeof VideoEncoder !== 'undefined' &&
    (await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 1e7, framerate: 30 })).supported);
  console.log('info  encodeur H.264 1080 × 1920 dans ce navigateur : ' + (h264 ? 'disponible' : 'absent (export WebM de secours)'));

  // Personnage importé de Blender (fichiers produits par l'add-on, tests/fixtures/demo).
  await page.selectOption('#opt-format', '16:9');
  const fixtures = path.join(racine, 'tests', 'fixtures', 'demo');
  await page.setInputFiles('#importer-modeles', [path.join(fixtures, 'demo.glb'), path.join(fixtures, 'demo.studio.json')]);
  await page.waitForFunction(() => document.querySelector('#etat-bibliotheque').textContent.includes('1 personnage prêt'), null, { timeout: 30000 });
  verifier(true, 'le personnage Blender est chargé dans la bibliothèque');
  await page.click('[data-inserer="demo"]');
  await page.waitForTimeout(300);
  verifier((await page.inputValue('#scenario')).includes('PERSONNAGE: DÉMO | modele=demo'), '« Ajouter au scénario » insère la déclaration');
  await page.fill('#scenario', (await page.inputValue('#scenario')) + '\nDÉMO: (joyeuse) Bonjour, je viens de Blender.');
  await page.click('#generer');
  const importe = await page.evaluate(() => {
    const t = document.querySelector('#messages').innerText;
    return { modele: t.includes('modèle Blender « demo »'), conforme: /Bible graphique : (\d+)\/\1 personnages conformes/.test(t) };
  });
  verifier(importe.modele && importe.conforme, 'le personnage joue dans la scène et la bible le déclare conforme');
  await page.click('#ouvrir-atelier');
  await page.selectOption('#atelier-personnage', 'demo');
  await page.waitForFunction(() => /conforme|Impossible/.test(document.querySelector('#atelier-etat').textContent) && !/Rendu/.test(document.querySelector('#atelier-etat').textContent), null, { timeout: 120000 });
  verifier((await page.innerText('#atelier-etat')).includes('conforme à la bible graphique, 100 % cartoon'), 'planche de validation du modèle importé');
  await page.click('#atelier-fermer');

  // Page de diagnostic : chargement sans erreur.
  const diag = await ctx.newPage();
  diag.on('pageerror', e => erreurs.push('diagnostic : ' + e.message));
  await diag.goto(url('diagnostic.html'));
  verifier(await diag.isVisible('#lancer'), 'la page de diagnostic se charge');

  verifier(erreurs.length === 0, 'aucune erreur JavaScript' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await navigateur.close();
  console.log(echecs ? `${echecs} échec(s)` : 'Tous les contrôles de bout en bout sont passés.');
  process.exit(echecs ? 1 : 0);
})();
