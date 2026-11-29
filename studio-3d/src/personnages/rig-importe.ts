/*
 * Personnages importés de Blender (glTF) : adaptateur vers le rig du studio.
 *
 * Le studio anime ses personnages par des articulations « canoniques » (bassin, buste, cou, tête,
 * épaules, coudes, hanches, genoux) dont le repos est : debout, bras le long du corps, regard vers +Z.
 * L'adaptateur expose ces mêmes articulations (objets virtuels, hors scène), puis `appliquer()`
 * traduit leurs rotations en rotations des vrais os (reciblage), quelle que soit la pose de repos
 * du modèle (T, A ou bras le long du corps) et l'orientation propre de chaque os.
 *
 * Formes du visage : les shape keys déclarées dans le manifeste (visèmes, expressions, clignement).
 * Matériaux : convertis en toon (règle absolue de la bible : cartoon intégral), contours qui suivent le squelette.
 */
import * as THREE from 'three';
import { clone as clonerAvecSquelette } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type Forme = string | string[];

export interface ManifestePersonnage {
  format: string;
  id: string;
  nom: string;
  fichier: string;
  squelette: string;
  os: Record<string, string>;
  pose_repos?: string | null;
  hauteur_m?: number | null;
  proportion_tete?: number | null;
  triangles?: number | null;
  /** Rôle → nom de shape key, ou liste pour une paire jouée ensemble (gauche/droite). */
  formes?: { visemes?: Record<string, Forme>; expressions?: Record<string, Forme>; yeux?: Record<string, Forme> };
  clips?: string[];
  voix?: { genre?: string | null; timbre?: string | null };
  licence?: string;
  validation?: { conforme: boolean; erreurs: string[]; avertissements: string[] };
}

/** Modèle chargé une fois (gabarit), cloné pour chaque utilisation dans une scène. */
export interface Modele {
  manifeste: ManifestePersonnage;
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

interface OutilsToon {
  toon: (couleur: THREE.ColorRepresentation) => THREE.MeshToonMaterial;
  paliers: THREE.Texture;
}

// Articulation canonique → os du squelette de référence (une rotation répartie sur plusieurs os si besoin), parent.
const ARTICULATIONS: [string, string[], string | null][] = [
  ['bassin', ['bassin'], null],
  ['buste', ['colonne', 'poitrine'], 'bassin'],
  ['cou', ['cou'], 'buste'],
  ['tete', ['tete'], 'cou'],
  ['epauleG', ['bras.L'], 'buste'],
  ['coudeG', ['avant_bras.L'], 'epauleG'],
  ['epauleD', ['bras.R'], 'buste'],
  ['coudeD', ['avant_bras.R'], 'epauleD'],
  ['hancheG', ['cuisse.L'], 'bassin'],
  ['genouG', ['jambe.L'], 'hancheG'],
  ['hancheD', ['cuisse.R'], 'bassin'],
  ['genouD', ['jambe.R'], 'hancheD']
];

/** Os dont la direction de repos canonique est « vers le bas » (bras le long du corps). */
const BRAS = new Set(['bras.L', 'avant_bras.L', 'main.L', 'bras.R', 'avant_bras.R', 'main.R']);

const HAUTEUR_BASSIN_REFERENCE = 0.95; // les poses du studio expriment la hauteur du bassin pour cette référence

export const EMOTIONS_REPLI: Record<string, string> = { inquietude: 'peur', chuchote: 'calme', ironie: 'joie', calme: 'joie' };

/** Convertit tous les matériaux en toon (couleur et texture conservées) : cartoon intégral. */
export function convertirEnToon(racine: THREE.Object3D, outils: OutilsToon): void {
  racine.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const convertir = (source: THREE.Material): THREE.Material => {
      const s = source as THREE.MeshStandardMaterial;
      if (source.type === 'MeshToonMaterial') return source;
      const t = new THREE.MeshToonMaterial({
        color: s.color ? s.color.clone() : new THREE.Color('#ffffff'),
        map: s.map || null,
        gradientMap: outils.paliers,
        transparent: s.transparent,
        opacity: s.opacity,
        alphaTest: s.alphaTest,
        side: s.side,
        emissive: s.emissive ? s.emissive.clone() : new THREE.Color(0),
        emissiveMap: s.emissiveMap || null
      });
      t.name = s.name;
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(convertir) : convertir(m.material);
    m.castShadow = true;
    m.receiveShadow = true;
  });
}

/** Contour encré qui suit le squelette et les formes du visage (coque inversée gonflée après le skinning). */
export function encrerAnime(racine: THREE.Object3D, epaisseur = 0.008): number {
  const materiau = new THREE.MeshBasicMaterial({ color: '#1d1424', side: THREE.BackSide });
  materiau.onBeforeCompile = shader => {
    shader.uniforms.epaisseur = { value: epaisseur };
    shader.vertexShader = 'uniform float epaisseur;\n' + shader.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      #if defined( USE_SKINNING ) || defined( USE_ENVMAP )
        transformed += normalize( objectNormal ) * epaisseur;
      #else
        transformed += normalize( normal ) * epaisseur;
      #endif`
    );
  };
  const cibles: THREE.Mesh[] = [];
  racine.traverse(o => { if ((o as THREE.Mesh).isMesh && !o.userData.encre) cibles.push(o as THREE.Mesh); });
  for (const m of cibles) {
    let contour: THREE.Mesh;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      const s = m as THREE.SkinnedMesh;
      const c = new THREE.SkinnedMesh(s.geometry, materiau);
      c.bind(s.skeleton, s.bindMatrix);
      contour = c;
    } else {
      contour = new THREE.Mesh(m.geometry, materiau);
    }
    // Mêmes poids de formes que le maillage d'origine (tableau partagé).
    if (m.morphTargetInfluences) contour.morphTargetInfluences = m.morphTargetInfluences;
    contour.morphTargetDictionary = m.morphTargetDictionary;
    contour.position.copy(m.position); contour.quaternion.copy(m.quaternion); contour.scale.copy(m.scale);
    contour.userData.encre = true;
    contour.castShadow = false;
    contour.frustumCulled = false;
    m.frustumCulled = false; // la boîte englobante de repos ne suit pas l'animation
    (m.parent || racine).add(contour);
  }
  return cibles.length;
}

/** Contrôles de conformité d'un personnage importé, au format des rapports de la bible. */
export function verifierModele(manifeste: ManifestePersonnage, ratioCartoon: number, contours: number) {
  const v = manifeste.validation;
  const tete = manifeste.proportion_tete ?? 0;
  const formes = manifeste.formes || {};
  const regles = [
    { regle: 'Squelette studio-humanoide/1 complet', ok: !!v && v.conforme, detail: v ? `${Object.keys(manifeste.os).length} os reconnus` : 'non vérifié dans Blender' },
    { regle: 'Tête cartoon (≥ 16 % de la hauteur)', ok: tete >= 0.16, detail: tete ? `${Math.round(tete * 100)} %` : 'inconnue' },
    { regle: 'Bouche animable (shape key)', ok: !!formes.visemes?.ouvert, detail: [formes.visemes?.ouvert].flat().join(' + ') || 'absente' },
    { regle: 'Clignement des yeux (shape key)', ok: !!formes.yeux?.clignement, detail: [formes.yeux?.clignement].flat().join(' + ') || 'absent' },
    { regle: 'Expressions (shape keys)', ok: !!formes.expressions && Object.keys(formes.expressions).length > 0, detail: Object.keys(formes.expressions || {}).join(', ') || 'aucune' },
    { regle: 'Corps cartoon à 100 % (matériaux toon)', ok: ratioCartoon === 1, detail: `${Math.round(ratioCartoon * 100)} %` },
    { regle: 'Contours encrés', ok: contours > 0, detail: `${contours} maillage(s)` }
  ];
  // Seuls le squelette et le cartoon intégral sont bloquants ; les formes manquantes appauvrissent le jeu d'acteur.
  const conforme = regles[0].ok && regles.find(r => r.regle.startsWith('Corps cartoon'))!.ok;
  const corrections = (v?.avertissements || []).slice(0, 4);
  return { conforme, regles, corrections };
}

export interface RigImporte {
  importe: true;
  manifeste: ManifestePersonnage;
  racine: THREE.Group;
  echelle: number;
  hauteurBassin: number;
  bassin: THREE.Object3D; buste: THREE.Object3D; cou: THREE.Object3D; tete: THREE.Object3D;
  brasG: { epaule: THREE.Object3D; coude: THREE.Object3D; doigts: THREE.Object3D[]; pouce: THREE.Object3D; cote: number };
  brasD: { epaule: THREE.Object3D; coude: THREE.Object3D; doigts: THREE.Object3D[]; pouce: THREE.Object3D; cote: number };
  jambeG: { hanche: THREE.Object3D; genou: THREE.Object3D };
  jambeD: { hanche: THREE.Object3D; genou: THREE.Object3D };
  secondaires: never[];
  ancreYeux: THREE.Object3D;
  posture: { buste: number; tete: number };
  adaptateur: Adaptateur;
}

interface Adaptateur {
  reinitialiser(): void;
  expression(emotion: string, w: number): void;
  parler(ouverture: number): void;
  cligner(k: number): void;
  appliquer(): void;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Crée une instance animable d'un modèle importé, à la taille demandée (ou à sa taille d'origine). */
export function creerRigImporte(modele: Modele, outils: OutilsToon, taille?: number | null): RigImporte {
  const scene = clonerAvecSquelette(modele.scene);
  convertirEnToon(scene, outils);
  const racine = new THREE.Group();
  racine.add(scene);
  racine.updateMatrixWorld(true);

  const os = new Map<string, THREE.Bone>();
  const parNom = new Map<string, THREE.Bone>();
  scene.traverse(o => { if ((o as THREE.Bone).isBone) parNom.set(o.name, o as THREE.Bone); });
  for (const [studio, reel] of Object.entries(modele.manifeste.os)) {
    // Three.js nettoie les noms de nœuds glTF (retire « . », « : », « / »…) : « bras.L » devient « brasL ».
    const b = parNom.get(reel) || parNom.get(THREE.PropertyBinding.sanitizeNodeName(reel));
    if (b) os.set(studio, b);
  }

  const orphelins = rattacherOsOrphelins(os.get('bassin') || null, os.get('tete') || null);

  // Repos : orientations et positions des os dans l'espace de la racine du personnage.
  const qRacineInv = new THREE.Quaternion();
  const repos = new Map<string, { local: THREE.Quaternion; position: THREE.Vector3; canonique: THREE.Quaternion }>();
  const monde = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(qRacineInv);
  const position = (o: THREE.Object3D) => racine.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  for (const [studio, b] of os) {
    const w0 = monde(b);
    let canonique = w0.clone();
    if (BRAS.has(studio)) {
      // Direction de repos de l'os (vers son premier enfant, sinon son axe Y) ramenée vers le bas.
      const enfant = b.children.find(c => (c as THREE.Bone).isBone);
      const dir = enfant ? position(enfant).sub(position(b)) : new THREE.Vector3(0, 1, 0).applyQuaternion(w0);
      if (dir.lengthSq() > 1e-10) {
        const alignement = new THREE.Quaternion().setFromUnitVectors(dir.normalize(), new THREE.Vector3(0, -1, 0));
        canonique = alignement.multiply(w0);
      }
    }
    repos.set(studio, { local: b.quaternion.clone(), position: b.position.clone(), canonique });
  }

  // Hauteur d'origine et ancre des yeux (entre la base de la tête et le sommet du modèle).
  const boite = new THREE.Box3().setFromObject(scene);
  const hauteurOrigine = Math.max(0.1, boite.max.y - Math.min(0, boite.min.y));
  const echelle = taille ? taille / hauteurOrigine : 1;
  racine.scale.setScalar(echelle);
  const ancreYeux = new THREE.Object3D();
  const teteOs = os.get('tete');
  if (teteOs) {
    const base = position(teteOs);
    const yeux = new THREE.Vector3(base.x, base.y + (boite.max.y - base.y) * 0.4, base.z);
    teteOs.add(ancreYeux);
    racine.updateMatrixWorld(true);
    ancreYeux.position.copy(teteOs.worldToLocal(racine.localToWorld(yeux)));
  } else racine.add(ancreYeux);

  const hanches = os.get('bassin');
  const hauteurBassinReelle = hanches ? position(hanches).y : 0.9;

  // Articulations virtuelles (même structure que les personnages procéduraux).
  const v = () => new THREE.Object3D();
  const art: Record<string, THREE.Object3D> = {};
  for (const [cle] of ARTICULATIONS) art[cle] = v();
  art.bassin.position.y = HAUTEUR_BASSIN_REFERENCE;

  // Formes du visage.
  const maillagesFormes: THREE.Mesh[] = [];
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.morphTargetDictionary && !o.userData.encre) maillagesFormes.push(m); });
  const formes = modele.manifeste.formes || {};
  const poidsFormes = new Map<string, number>();
  const noms = (f: Forme | undefined): string[] => (f === undefined ? [] : Array.isArray(f) ? f : [f]);
  const regler = (f: Forme | undefined, valeur: number) => { for (const n of noms(f)) poidsFormes.set(n, valeur); };
  const lire = (f: Forme | undefined) => { const n = noms(f)[0]; return n ? poidsFormes.get(n) ?? 0 : 0; };

  const contours = encrerAnime(scene);

  const adaptateur: Adaptateur = {
    reinitialiser() {
      for (const cle in art) art[cle].rotation.set(0, 0, 0);
      art.bassin.position.set(0, HAUTEUR_BASSIN_REFERENCE, 0);
      poidsFormes.clear();
    },
    expression(emotion, w) {
      if (w <= 0) return;
      const e = formes.expressions || {};
      const role = e[emotion] ? emotion : EMOTIONS_REPLI[emotion];
      for (const [r, nom] of Object.entries(e)) regler(nom, lerp(lire(nom), r === role ? 1 : 0, Math.min(1, w)));
    },
    parler(ouverture) {
      const nom = formes.visemes?.ouvert;
      regler(nom, Math.max(lire(nom), Math.min(1, ouverture)));
    },
    cligner(k) {
      const nom = formes.yeux?.clignement;
      regler(nom, lerp(lire(nom), 1, k));
    },
    appliquer() {
      racine.updateMatrixWorld(true);
      qRacineInv.copy(racine.getWorldQuaternion(new THREE.Quaternion())).invert();
      // Rotations canoniques accumulées le long de la hiérarchie des articulations.
      const canon = new Map<string, THREE.Quaternion>();
      for (const [cle, nomsOs, parent] of ARTICULATIONS) {
        const qParent = parent ? canon.get(parent)! : new THREE.Quaternion();
        const r = new THREE.Quaternion().setFromEuler(art[cle].rotation);
        const presents = nomsOs.filter(n => os.has(n));
        // Rotation répartie sur les os de la chaîne (colonne + poitrine : moitié chacun).
        const part = presents.length > 1 ? new THREE.Quaternion().slerp(r, 1 / presents.length) : r;
        let c = qParent.clone();
        for (const n of presents) {
          c = c.clone().multiply(part);
          const b = os.get(n)!;
          const cible = c.clone().multiply(repos.get(n)!.canonique);
          b.parent!.updateWorldMatrix(true, false);
          const parentMonde = monde(b.parent!);
          b.quaternion.copy(parentMonde.invert().multiply(cible));
        }
        if (!presents.length) c = qParent.clone().multiply(r);
        canon.set(cle, c);
      }
      // Hauteur du bassin (accroupi, assis, rebonds de marche), proportionnelle à la taille du modèle.
      if (hanches) {
        const r = repos.get('bassin')!;
        const dy = (art.bassin.position.y - HAUTEUR_BASSIN_REFERENCE) * hauteurBassinReelle / HAUTEUR_BASSIN_REFERENCE;
        hanches.position.copy(r.position);
        if (dy !== 0 && hanches.parent) {
          hanches.parent.updateWorldMatrix(true, false);
          const cible = racine.localToWorld(position(hanches).add(new THREE.Vector3(0, dy, 0)));
          hanches.position.copy(hanches.parent.worldToLocal(cible));
        }
      }
      for (const m of maillagesFormes) {
        const dico = m.morphTargetDictionary!;
        const inf = m.morphTargetInfluences!;
        inf.fill(0);
        for (const [nom, valeur] of poidsFormes) if (nom in dico) inf[dico[nom]] = valeur;
      }
    }
  };

  const brasVirtuel = (epaule: string, coude: string, cote: number) =>
    ({ epaule: art[epaule], coude: art[coude], doigts: [] as THREE.Object3D[], pouce: v(), cote });

  const rig: RigImporte = {
    importe: true,
    manifeste: modele.manifeste,
    racine, echelle,
    hauteurBassin: HAUTEUR_BASSIN_REFERENCE,
    bassin: art.bassin, buste: art.buste, cou: art.cou, tete: art.tete,
    brasG: brasVirtuel('epauleG', 'coudeG', 1), brasD: brasVirtuel('epauleD', 'coudeD', -1),
    jambeG: { hanche: art.hancheG, genou: art.genouG }, jambeD: { hanche: art.hancheD, genou: art.genouD },
    secondaires: [],
    ancreYeux,
    posture: { buste: 0, tete: 0 },
    adaptateur
  };
  rig.racine.userData.contours = contours;
  rig.racine.userData.osRattaches = orphelins;
  adaptateur.reinitialiser();
  adaptateur.appliquer();
  return rig;
}

/**
 * Os « orphelins » : avec Rigify, beaucoup d'os de déformation (bras, cuisses, yeux, mâchoire, os d'aide
 * des coudes et du bassin) suivent des os de contrôle par contraintes ; l'export glTF, qui ne garde que les
 * os de déformation, les rattache alors à la racine du squelette. Ils ne suivraient plus le corps.
 * On rattache chacun, sans changer sa position de repos :
 * - les os situés dans la tête (yeux, paupières, mâchoire, lèvres…) directement à l'os de la tête, pour
 *   qu'ils suivent ses mouvements (de proche en proche, ils finiraient accrochés au cou) ;
 * - les autres à l'os le plus proche de la chaîne du corps (celle qui part du bassin), de proche en proche.
 * Renvoie le nombre d'os rattachés.
 */
export function rattacherOsOrphelins(bassin: THREE.Bone | null, osTete: THREE.Bone | null = null): number {
  if (!bassin || !bassin.parent) return 0;
  const racine = bassin.parent;
  const orphelins = racine.children.filter(o => (o as THREE.Bone).isBone && o !== bassin) as THREE.Bone[];
  if (!orphelins.length) return 0;
  racine.updateWorldMatrix(true, true);
  const tete = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
  // Zone de la tête : au-dessus d'une marge sous la base de l'os de tête (≈ 6 % de la hauteur), près de l'axe.
  const boite = new THREE.Box3().setFromObject(racine);
  const hauteur = Math.max(0.1, boite.max.y - boite.min.y);
  const base = osTete ? tete(osTete) : null;
  const dansLaTete = (p: THREE.Vector3) => !!base && p.y >= base.y - 0.06 * hauteur && Math.abs(p.x - base.x) <= 0.12 * hauteur;
  const restantsCorps: THREE.Bone[] = [];
  for (const o of orphelins) {
    if (osTete && osTete !== o && dansLaTete(tete(o))) osTete.attach(o);
    else restantsCorps.push(o);
  }
  const segment = (b: THREE.Bone): [THREE.Vector3, THREE.Vector3] => {
    const a = tete(b);
    const enfant = b.children.find(c => (c as THREE.Bone).isBone);
    return [a, enfant ? tete(enfant) : a.clone()];
  };
  const distance = (p: THREE.Vector3, [a, b]: [THREE.Vector3, THREE.Vector3]) => {
    const ab = b.clone().sub(a), l2 = ab.lengthSq();
    const t = l2 > 0 ? Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / l2)) : 0;
    return p.distanceTo(a.clone().addScaledVector(ab, t));
  };
  // Les os du visage ne servent pas de parent aux os du corps.
  const visage = new Set<THREE.Object3D>();
  for (const o of orphelins) if (!restantsCorps.includes(o)) o.traverse(x => visage.add(x));
  const arbre: THREE.Bone[] = [];
  const ajouterArbre = (b: THREE.Object3D) => b.traverse(o => { if ((o as THREE.Bone).isBone && !visage.has(o)) arbre.push(o as THREE.Bone); });
  ajouterArbre(bassin);
  const restants = new Set(restantsCorps);
  while (restants.size) {
    let meilleur: { o: THREE.Bone; parent: THREE.Bone; d: number } | null = null;
    for (const o of restants) {
      const p = tete(o);
      for (const b of arbre) {
        const d = distance(p, segment(b));
        if (!meilleur || d < meilleur.d) meilleur = { o, parent: b, d };
      }
    }
    meilleur!.parent.attach(meilleur!.o); // conserve la transformation dans le monde
    restants.delete(meilleur!.o);
    ajouterArbre(meilleur!.o);
  }
  return orphelins.length;
}

/** Position d'un os réel dans l'espace de la racine (utile aux tests). */
export function positionOs(rig: RigImporte, studio: string): THREE.Vector3 | null {
  const reel = rig.manifeste.os[studio];
  let trouve: THREE.Object3D | null = null;
  const nettoye = THREE.PropertyBinding.sanitizeNodeName(reel);
  rig.racine.traverse(o => { if ((o as THREE.Bone).isBone && (o.name === reel || o.name === nettoye)) trouve = o; });
  if (!trouve) return null;
  rig.racine.updateMatrixWorld(true);
  return rig.racine.worldToLocal((trouve as THREE.Object3D).getWorldPosition(new THREE.Vector3()));
}
