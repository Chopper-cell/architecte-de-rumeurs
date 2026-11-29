/*
 * Atelier de validation des personnages.
 * Produit, pour chaque personnage, la planche exigée par le département character design :
 * vues de face, profil, trois-quarts et dos, corps entier, planche d'expressions faciales,
 * présentation en éclairage cinématographique, et contrôle de conformité à la bible graphique
 * (règles de proportions + audit des matériaux : 100 % du corps doit être cartoon).
 */
import * as Bible from './bible.js';
import * as Personnages from './personnages.js';
import * as RigImporte from './rig-importe.ts';


const P = () => Personnages;

function creerAtelier(THREE) {
  const L = 360, H = 450;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(L, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const outils = P().creerOutils(THREE);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, L / H, 0.05, 50);

  // Studio photo : fond arrondi, sol, éclairage trois points.
  const fond = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 16), new THREE.MeshBasicMaterial({ color: '#efe9f5', side: THREE.BackSide }));
  scene.add(fond);
  const sol = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshToonMaterial({ color: '#ddd3e8', gradientMap: outils.paliers }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);
  const hemi = new THREE.HemisphereLight('#ffffff', '#b7a9c9', 1.6); scene.add(hemi);
  const cle = new THREE.DirectionalLight('#fff4e6', 2.4); cle.position.set(2, 4, 3); cle.castShadow = true;
  cle.shadow.mapSize.set(1024, 1024); scene.add(cle);
  const contre = new THREE.DirectionalLight('#cfe0ff', 1.6); contre.position.set(-2, 3, -3); scene.add(contre);
  const remplissage = new THREE.DirectionalLight('#ffffff', 0.6); remplissage.position.set(-3, 1.5, 2); scene.add(remplissage);

  function vue(rig, angle, cadrage, emotion, poseCorps) {
    P().reinitialiser(rig);
    if (poseCorps) P().appliquerPose(rig, poseCorps, 1);
    if (emotion) P().expression(rig, emotion, 1);
    if (emotion === 'surprise' || emotion === 'peur') P().parler(rig, 0.4);
    P().finaliser(rig);
    rig.groupe.rotation.y = angle;
    rig.groupe.updateMatrixWorld(true);
    const yeux = P().hauteurYeux(THREE, rig);
    const taille = rig.fiche.taille;
    if (cadrage === 'visage') {
      camera.fov = 24;
      camera.position.set(0, yeux + 0.03, 1.55);
      camera.lookAt(0, yeux - 0.03, 0);
    } else {
      camera.fov = 30;
      const d = taille * 2.25 + 0.6;
      camera.position.set(0, taille * 0.58, d);
      camera.lookAt(0, taille * 0.5, 0);
    }
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return renderer.domElement;
  }

  function texte(ctx, t, x, y, taille, couleur = '#2a2233', gras = false, align = 'left') {
    ctx.font = `${gras ? 'bold ' : ''}${taille}px Arial, sans-serif`;
    ctx.fillStyle = couleur;
    ctx.textAlign = align;
    ctx.fillText(t, x, y);
  }

  /*
   * Dessine la planche complète d'un personnage dans un canvas 2D (1800 × 1320).
   * Renvoie le rapport de conformité.
   */
  // `modele` : personnage importé de Blender (bibliothèque), sinon personnage procédural de la bible.
  function rendrePlanche(def, canvas, modele = null) {
    const { fiche, rapport: rapportBible } = Bible.normaliser(def);
    const rig = modele ? RigImporte.creerRigImporte(modele, outils, def.taille || null) : P().construire(THREE, outils, fiche);
    if (modele) rig.fiche = { ...fiche, taille: modele.manifeste.hauteur_m && !def.taille ? modele.manifeste.hauteur_m : (def.taille || fiche.taille) };
    const groupe = new THREE.Group();
    groupe.add(rig.racine);
    rig.groupe = groupe;
    scene.add(groupe);
    const audit = P().audit(rig);
    const rapport = modele ? RigImporte.verifierModele(modele.manifeste, audit.ratio, audit.contours) : rapportBible;

    canvas.width = 1800; canvas.height = 1320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#faf7fc'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    // En-tête.
    texte(ctx, `${fiche.nom.toUpperCase()} — planche de validation`, 40, 58, 34, '#2a2233', true);
    if (modele) {
      const m = modele.manifeste;
      texte(ctx, `Modèle importé de Blender ${m.source && m.source.blender ? m.source.blender + ' ' : ''}· « ${m.id} » · ${m.triangles || '?'} triangles · ` +
                 `pose de repos ${m.pose_repos || '?'} · ${(rig.fiche.taille || 0).toFixed(2)} m · ${m.licence || ''}`, 40, 92, 17, '#6a5f78');
    } else {
      texte(ctx, `Bible graphique v${fiche.version} · ${fiche.age} · silhouette ${fiche.silhouette} (${fiche.forme}) · coiffure ${fiche.coiffure}` +
                 `${fiche.accessoires.length ? ' · ' + fiche.accessoires.join(', ') : ''} · ${fiche.taille.toFixed(2)} m · stylisation ${fiche.niveau}`, 40, 92, 17, '#6a5f78');
    }

    // 1-4 et 6 : vues de face, profil, trois-quarts, dos, corps complet (vues orthogonales du corps entier).
    const vues = [['Face', 0], ['Profil', Math.PI / 2], ['Trois-quarts', Math.PI / 4], ['Dos', Math.PI]];
    vues.forEach(([nom, angle], i) => {
      const x = 40 + i * 290, y = 120;
      ctx.drawImage(vue(rig, angle, 'corps', 'neutre'), x, y, 270, 338);
      texte(ctx, `${i + 1}. ${nom}`, x + 135, y + 362, 16, '#2a2233', true, 'center');
    });
    // Corps complet en action (pose expressive).
    ctx.drawImage(vue(rig, -0.35, 'corps', 'joie', { epauleG: [-0.4, 0, 1.1], coudeG: [-0.6, 0, 0], epauleD: [-0.4, 0, -1.1], coudeD: [-0.6, 0, 0],
                                                       mainG: 'ouverte', mainD: 'ouverte', buste: [-0.08, 0, 0] }), 1200, 120, 270, 338);
    texte(ctx, '6. Corps complet (pose)', 1335, 482, 16, '#2a2233', true, 'center');

    // 7 : présentation en éclairage cinématographique.
    fond.material.color.set('#17131f'); sol.material.color.set('#2a2236');
    hemi.intensity = 0.35; cle.color.set('#ffc98a'); cle.intensity = 3.2; cle.position.set(3, 3, 1.5);
    contre.color.set('#6fa8ff'); contre.intensity = 3.5; remplissage.intensity = 0.15;
    ctx.drawImage(vue(rig, 0.45, 'corps', 'calme', { epauleD: [-0.3, 0, -0.5], coudeD: [-1.4, 0, 0], mainD: 'tenir', tete: [-0.05, 0.2, 0.05] }), 1500, 120, 270, 338);
    texte(ctx, '7. Éclairage cinéma', 1635, 482, 16, '#2a2233', true, 'center');
    fond.material.color.set('#efe9f5'); sol.material.color.set('#ddd3e8');
    hemi.intensity = 1.6; cle.color.set('#fff4e6'); cle.intensity = 2.4; cle.position.set(2, 4, 3);
    contre.color.set('#cfe0ff'); contre.intensity = 1.6; remplissage.intensity = 0.6;

    // 5 : planche d'expressions faciales.
    texte(ctx, '5. Expressions faciales', 40, 540, 22, '#2a2233', true);
    const expressions = [['neutre', 'Neutre'], ['joie', 'Joie / sourire'], ['colere', 'Colère'], ['tristesse', 'Tristesse'],
                         ['surprise', 'Surprise'], ['peur', 'Peur'], ['inquietude', 'Inquiétude'], ['ironie', 'Ironie']];
    expressions.forEach(([e, nom], i) => {
      const x = 40 + (i % 4) * 230, y = 560 + Math.floor(i / 4) * 330;
      ctx.drawImage(vue(rig, 0.25, 'visage', e), x, y, 210, 262);
      texte(ctx, nom, x + 105, y + 288, 16, '#2a2233', false, 'center');
    });

    // Contrôle de conformité.
    const x0 = 990;
    texte(ctx, 'Conformité à la bible graphique', x0, 540, 22, '#2a2233', true);
    let y = 580;
    const ligne = (ok, t, d) => {
      texte(ctx, ok ? '✔' : '✘', x0, y, 18, ok ? '#2e8b57' : '#c0392b', true);
      texte(ctx, t, x0 + 28, y, 17, '#2a2233');
      if (d) texte(ctx, d, x0 + 380, y, 16, '#6a5f78');
      y += 30;
    };
    for (const r of rapport.regles) ligne(r.ok, r.regle, r.detail);
    if (!modele) {
      // Pour un modèle importé, ces deux contrôles font déjà partie de son rapport.
      const pourcent = Math.round(audit.ratio * 100);
      ligne(audit.ratio === 1, 'Corps cartoon à 100 % (matériaux toon)', `${pourcent} % (${audit.cartoon}/${audit.total} volumes)`);
      ligne(audit.contours > 0, 'Contours encrés', `${audit.contours} contours`);
    }
    ligne(true, 'Vues produites', 'face, profil, 3/4, dos, corps, expressions, cinéma');
    if (rapport.corrections.length) {
      y += 6;
      texte(ctx, modele ? 'Avertissements de la vérification dans Blender :' : 'Corrections appliquées automatiquement :', x0, y, 16, '#8a5a00', true); y += 26;
      for (const c of rapport.corrections) { texte(ctx, '• ' + c, x0 + 10, y, 15, '#8a5a00'); y += 22; }
    }
    const conforme = rapport.conforme && audit.ratio === 1;
    ctx.fillStyle = conforme ? '#2e8b57' : '#c0392b';
    ctx.fillRect(x0, 1220, 760, 56);
    texte(ctx, conforme ? 'PERSONNAGE VALIDÉ — CARTOON INTÉGRAL' : 'NON CONFORME — À CORRIGER', x0 + 380, 1257, 22, '#ffffff', true, 'center');

    // Palette (personnages de la bible ; un modèle importé garde les couleurs choisies dans Blender).
    if (!modele) {
      texte(ctx, 'Palette', x0, 1180, 16, '#2a2233', true);
      Object.entries(fiche.palette).forEach(([nom, c], i) => {
        ctx.fillStyle = c; ctx.fillRect(x0 + 80 + i * 95, 1162, 26, 26);
        ctx.strokeStyle = '#1d1424'; ctx.lineWidth = 2; ctx.strokeRect(x0 + 80 + i * 95, 1162, 26, 26);
        texte(ctx, nom, x0 + 110 + i * 95, 1181, 12, '#6a5f78');
      });
    }

    scene.remove(groupe);
    // La géométrie d'un modèle importé est partagée avec son gabarit : on ne la libère pas.
    if (!modele) groupe.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    return { fiche, rapport, audit, conforme };
  }

  return { rendrePlanche };
}

export { creerAtelier };
