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
  verifier(projet.format === 'studio-projet' && projet.version === 3 && projet.reglages.sousTitres === false, `projet enregistré (${fichier.suggestedFilename()})`);
  await page.click('#nouveau');
  verifier(await page.evaluate(() => studio.plan.titre === 'Nouveau projet'), 'Nouveau projet');
  await page.setInputFiles('#importer', chemin);
  await page.waitForFunction(() => studio.plan.titre === 'La Rumeur du boulanger', null, { timeout: 10000 });
  verifier(!(await page.isChecked('#opt-soustitres')), 'le projet rouvert retrouve ses réglages');

  // Enregistrement automatique : la page rechargée retrouve le projet.
  await page.evaluate(() => studio.enregistrerMaintenant());
  await page.reload();
  await page.waitForFunction(() => window.studio && window.studio.plan, null, { timeout: 30000 });
  verifier(!(await page.isChecked('#opt-soustitres')), 'le projet est restauré après rechargement de la page');

  // Phase N1 : enregistrement dans IndexedDB, copies de sécurité, bible de la série.
  const n1 = await page.evaluate(async () => {
    await studio.copieDeSecurite(studio.historique.projet, 'test');
    await studio.afficherCopies();
    return { version: studio.historique.projet.version, copies: document.querySelectorAll('#copies option').length,
             etat: document.querySelector('#etat-narration').textContent, idb: !!studio.stockage };
  });
  verifier(n1.idb && n1.version === 3 && n1.copies >= 1, `projet v3 enregistré dans IndexedDB, ${n1.copies} copie(s) de sécurité`);
  verifier(/Mode indépendant/.test(n1.etat), 'état de la narration affiché (mode indépendant)');
  const titreAvant = await page.evaluate(() => studio.historique.projet.titre);
  await page.fill('#scenario', 'TITRE: Brouillon perdu\n');
  await page.click('#generer');
  await page.click('#restaurer-copie');
  await page.waitForFunction(t => studio.historique.projet.titre === t, titreAvant, { timeout: 10000 });
  verifier(true, `copie de sécurité restaurée (« ${titreAvant} »)`);
  const telechBible = page.waitForEvent('download');
  await page.click('#exporter-bible');
  const bible = await telechBible;
  const cheminBible = path.join(os.tmpdir(), 'studio-e2e-bible.md');
  await bible.saveAs(cheminBible);
  verifier(fs.readFileSync(cheminBible, 'utf8').includes('bible de la série'), `bible exportée (${bible.suggestedFilename()})`);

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

  // Phase 2 : timeline, inspecteur et scènes. Critère de fin : une scène générée, modifiée à la main
  // (chaque type de retouche), enregistrée puis rouverte est identique ; l'annulation défait chaque modification.
  const signature = () => page.evaluate(() => JSON.stringify([
    studio.plan.temps.map(x => [x.cle, x.debut, x.fin, x.plan.type, x.plan.sujet, (x.coupes || []).map(c => [c.t, c.plan.type, c.plan.sujet])]),
    studio.plan.scenes.map(s => [s.decor, s.positionsInitiales]), studio.plan.eclairages.map(e => [e.scene, e.preset])]));
  const etats = [await signature()];
  const cible = await page.evaluate(() => {
    const d = studio.plan.temps.find(x => x.type === 'dialogue' && x.coupes.length > 1);
    const a = studio.plan.temps.find(x => x.type === 'action');
    return { d: d.cle, duree: d.fin - d.debut, milieu: (d.debut + d.fin) / 2, a: a.cle, dureeA: a.fin - a.debut };
  });
  const temps = cle => page.evaluate(c => { const x = studio.plan.temps.find(y => y.cle === c); return { ...x, duree: x.fin - x.debut }; }, cle);
  await page.click(`.tl-plan[data-cle="${cible.d}"]`);
  await page.selectOption('#inspecteur [data-champ="type"]', 'plongee');
  let x = await temps(cible.d);
  verifier(x.plan.type === 'plongee' && x.coupes.length === 1, 'inspecteur : plan imposé (plongée), réaction automatique retirée');
  etats.push(await signature());
  await page.fill('#inspecteur [data-champ="duree"]', String(Math.round((cible.duree + 2) * 10) / 10));
  await page.dispatchEvent('#inspecteur [data-champ="duree"]', 'change');
  x = await temps(cible.d);
  verifier(Math.abs(x.duree - (cible.duree + 2)) < 0.1, `inspecteur : durée changée (${x.duree.toFixed(2)} s)`);
  etats.push(await signature());
  await page.evaluate(m => studio.sauter(m), cible.milieu + 1);
  await page.waitForTimeout(100);
  await page.click('#inspecteur [data-action="couper"]');
  x = await temps(cible.d);
  verifier(x.coupes.length === 2 && x.coupes[1].plan.type === 'gros_plan', 'coupe à la tête de lecture : deux plans');
  etats.push(await signature());
  const poignee = await page.locator(`.tl-plan[data-cle="${cible.a}"] .tl-poignee`).boundingBox();
  await page.mouse.move(poignee.x + 3, poignee.y + 5);
  await page.mouse.down();
  await page.mouse.move(poignee.x + 30, poignee.y + 5, { steps: 4 });
  await page.mouse.move(poignee.x + 51, poignee.y + 5, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  x = await temps(cible.a);
  verifier(Math.abs(x.duree - (cible.dureeA + 2)) < 0.15, `timeline : bord du plan glissé (${cible.dureeA.toFixed(2)} → ${x.duree.toFixed(2)} s)`);
  etats.push(await signature());
  await page.selectOption('[data-champ="decor"][data-index="0"]', 'foret');
  verifier(await page.evaluate(() => studio.plan.scenes[0].decor === 'foret'), 'scènes : décor imposé (forêt)');
  etats.push(await signature());
  await page.selectOption('[data-champ="eclairage"][data-index="1"]', 'neon');
  verifier(await page.evaluate(() => studio.plan.eclairages.find(e => e.scene === 1).preset === 'neon'), 'scènes : éclairage imposé (néon)');
  etats.push(await signature());
  await page.evaluate(() => studio.sauter(5));
  await page.waitForTimeout(100);
  await page.locator('#plan-sol').scrollIntoViewIfNeeded();
  const pt = await page.evaluate(() => studio.scenes.pointEcran('alice'));
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + pt.pixelsParMetre, pt.y + pt.pixelsParMetre, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const deplace = await page.evaluate(() => [studio.plan.scenes[0].positionsInitiales.alice, (n => n.chapitres.find(c => c.id === n.chapitreOuvert))(studio.historique.projet.narration).retouches.scenes['0'].positions.alice]);
  verifier(!!deplace[1] && JSON.stringify(deplace[0]) === JSON.stringify(deplace[1]), `plan au sol : Alice déplacée en [${deplace[0]}]`);
  etats.push(await signature());
  await page.waitForTimeout(300);
  verifier(await page.evaluate(() => document.querySelectorAll('.tl-bloc.retouche').length >= 4), 'les plans retouchés sont signalés dans la timeline');

  const telech2 = page.waitForEvent('download');
  await page.click('#enregistrer');
  const chemin2 = path.join(os.tmpdir(), 'studio-e2e-retouches.studio.json');
  await (await telech2).saveAs(chemin2);
  // Annulation : chaque clic défait exactement une modification, jusqu'au plan automatique.
  let annulations = 0;
  for (let i = etats.length - 2; i >= 0; i--) {
    await page.click('#annuler');
    await page.waitForTimeout(150);
    if ((await signature()) === etats[i]) annulations++;
  }
  verifier(annulations === etats.length - 1, `annulation de chaque type de retouche (${annulations}/${etats.length - 1})`);
  await page.click('#nouveau');
  await page.setInputFiles('#importer', chemin2);
  await page.waitForFunction(() => studio.plan.titre === 'La Rumeur du boulanger', null, { timeout: 10000 });
  verifier((await signature()) === etats[etats.length - 1], 'la scène modifiée, enregistrée puis rouverte, est identique');
  await page.click('#tout-automatique');
  verifier((await signature()) === etats[0], '« Tout remettre en automatique » redonne le plan automatique');

  // Dix histoires prêtes à jouer : chacune se charge depuis l'interface, se joue et se rend sans erreur.
  const histoires = await page.evaluate(() => [...document.querySelectorAll('#histoire option')].map(o => [o.value, o.textContent]));
  verifier(histoires.length === 10, `10 histoires proposées (${histoires.length})`);
  let jouees = 0;
  for (const [id, libelle] of histoires) {
    await page.selectOption('#histoire', id);
    await page.click('#charger-histoire');
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const actions = studio.plan.temps.filter(t => t.type === 'action');
      const a = actions[Math.floor(actions.length / 2)];
      studio.sauter((a.debut + a.fin) / 2);
      return { titre: studio.plan.titre, actions: actions.length, inconnues: actions.filter(x => !x.verbe).length, avert: studio.plan.avertissements.length };
    });
    await page.waitForTimeout(250);
    if (libelle.endsWith(r.titre) && r.actions >= 6 && r.inconnues === 0 && r.avert === 0) jouees++;
    else console.log('      ' + libelle + ' : ' + JSON.stringify(r));
  }
  verifier(jouees === 10, `les 10 histoires se chargent et se jouent, toutes leurs actions reconnues (${jouees}/10)`);
  await page.click('#annuler');
  await page.waitForTimeout(150);
  const avantDerniere = histoires[histoires.length - 2][1].replace(/^\d+\. /, '');
  verifier((await page.evaluate(() => studio.plan.titre)) === avantDerniere, `Annuler revient à l'histoire précédente (« ${avantDerniere} »)`);
  await page.selectOption('#histoire', 'rumeur');
  await page.click('#charger-histoire');
  await page.waitForTimeout(150);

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

  // Série : ouvrir le projet de la série et naviguer entre ses chapitres.
  await page.setInputFiles('#importer', path.join(racine, 'series', 'les-rumeurs-de-valbrume.studio.json'));
  await page.waitForFunction(() => studio.plan.titre.startsWith('Chapitre 1'), null, { timeout: 15000 });
  const nbChapitres = await page.evaluate(() => document.querySelectorAll('#chapitre option').length);
  verifier(nbChapitres === 20, `série ouverte : ${nbChapitres} chapitres dans le sélecteur`);
  const ch5 = await page.evaluate(() => [...document.querySelectorAll('#chapitre option')].find(o => o.textContent.startsWith('5.')).value);
  await page.selectOption('#chapitre', ch5);
  await page.waitForFunction(() => document.querySelector('#scenario').value.includes('Chapitre 5 — Fausse voix'), null, { timeout: 10000 });
  verifier((await page.innerText('#fiche-chapitre')).includes('il ne respire jamais'), 'chapitre 5 ouvert : scénario et fiche (accroche) affichés');
  await page.selectOption('#statut-chapitre', 'brouillon');
  verifier(await page.evaluate(() => studio.historique.projet.narration.chapitres.find(c => c.numero === 5).statut === 'brouillon'), 'statut du chapitre modifié');
  await page.click('#ajouter-chapitre');
  verifier(await page.evaluate(() => document.querySelectorAll('#chapitre option').length === 21 && document.querySelector('#titre-chapitre').value === 'Nouveau chapitre'), 'chapitre ajouté et ouvert');
  await page.click('#annuler');
  await page.click('#annuler');
  await page.click('#annuler');
  await page.waitForTimeout(200);
  const retourSerie = await page.evaluate(() => [document.querySelectorAll('#chapitre option').length, studio.plan.titre]);
  verifier(retourSerie[0] === 20 && retourSerie[1].startsWith('Chapitre 1'), 'Annuler : retour à 20 chapitres et au chapitre 1');
  // Validation du chapitre 1 : verrouillage, mémoire, refus de modification, annulation.
  const dejaValide = await page.evaluate(() => studio.historique.projet.narration.chapitres[0].statut === 'valide');
  if (!dejaValide) {
    page.once('dialog', d => d.accept());
    await page.click('#valider-chapitre');
    await page.waitForTimeout(200);
  }
  const v = await page.evaluate(() => ({ statut: studio.historique.projet.narration.chapitres[0].statut, memoire: studio.historique.projet.narration.memoire.instantanes.length, bouton: document.querySelector('#valider-chapitre').disabled }));
  verifier(v.statut === 'valide' && v.memoire >= 1 && v.bouton, `chapitre 1 validé : verrouillé, ${v.memoire} instantané(s) de mémoire`);
  await page.fill('#scenario', 'TITRE: Modification interdite\n');
  await page.waitForTimeout(150);
  verifier((await page.innerText('#etat-export')).includes('validé') && (await page.inputValue('#scenario')).startsWith('TITRE: Chapitre 1'), 'modifier un chapitre validé est refusé et expliqué')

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
