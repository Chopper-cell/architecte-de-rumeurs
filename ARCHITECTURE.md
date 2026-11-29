# ARCHITECTURE — Studio 3D

## 1. Vue d'ensemble

```
Scénario (texte) ──► parser.js ──► director.js (plan de tournage, déterministe)
                                      │
     projet.ts / commandes.ts ◄───────┤ (document .studio.json + historique annuler/rétablir)
                                      ▼
                       stage.js  rendre(t) = f(document, t)
         ┌──────────────┬────────────┼─────────────┬──────────────┐
   personnages.js   rig-importe.ts  vfx.js     cadrage.ts     sous-titres.ts
   (procéduraux)    (Blender .glb)  (post-prod) (16:9 / 9:16)  (karaoké TikTok)
         ▲                ▲
      bible.js     bibliotheque.ts ◄── dossier choisi (File System Access) ◄── extension Blender
                                                                               (blender/studio3d/)
   voix.js (navigateur | Piper) ──► mp4.ts (Mediabunny, WebCodecs) ──► .mp4
```

Principe clé : **rendu déterministe** — l'image dépend uniquement du document et du temps `t`.
L'export MP4 rend donc image par image (hors temps réel) et la bande son est mixée hors ligne.

## 2. Technologies et versions

| Composant | Version | Rôle | Source |
|---|---|---|---|
| Three.js | 0.159.0 (npm) | Rendu 3D | `package.json` |
| Mediabunny | 1.66.5 (MPL-2.0) | Multiplexage MP4 | `package.json` |
| esbuild | 0.25.11 | Bundle IIFE → `dist/` | devDep |
| TypeScript | 5.9.3 | Vérification de types (`tsc --noEmit`) | devDep |
| tsx | 4.20.6 | Exécution des tests TS sous `node:test` | devDep |
| @types/three | 0.159.0 ; @types/node 22.18.12 | Types | devDep |
| onnxruntime-web | 1.18.0 | Piper (chargé depuis cdnjs à l'exécution) | `src/audio/voix.js` `ORT_URL` |
| @diffusionstudio/piper-wasm | 1.0.0 | Phonémiseur (jsDelivr) | `PHONEMISEUR` |
| Modèles Piper | — | `https://huggingface.co/diffusionstudio/piper-voices/resolve/main` | `PIPER_HF` |
| Blender / bpy | 5.2.3 LTS (pip `bpy==5.2.3` pour les tests) | Extension, export glTF | `blender/` |
| Node.js (environnement de dev) | v22.23.5 | Outillage | mesuré |
| Python (environnement de dev) | 3.13.18 | Tests Blender | mesuré |
| Playwright + Chromium | préinstallés dans le conteneur cloud (version non relevée) | e2e | — |

API navigateur : WebGL2, WebCodecs (H.264 / AAC / Opus), Web Audio (OfflineAudioContext 48 kHz),
Web Speech API, IndexedDB, File System Access API (Chrome/Edge uniquement), localStorage.

Cibles de build (`outils/build.mjs`) : chrome110, edge110, firefox115, safari16 ; minify ; `legalComments: linked`.
Points d'entrée : `studio: src/app/app.js`, `diagnostic: src/outils/diagnostic-page.js`.
**`dist/` est versionné** (nécessaire pour l'ouverture par double-clic).

## 3. Arborescence `studio-3d/`

```
index.html               UI du studio (charge dist/studio.js)
diagnostic.html          Page de diagnostic machine (charge dist/diagnostic.js)
package.json, tsconfig.json (strict, allowJs, checkJs:false, moduleResolution Bundler, noEmit)
outils/build.mjs         esbuild
dist/                    studio.js (~1,1 Mo), diagnostic.js (~685 Ko), *.LEGAL.txt
src/
  app/app.js             Câblage UI, projet, voix, export, bibliothèque ; debug window.studio
  scenario/parser.js     analyser, normaliser, identifiant, detecterEmotion, analyserEntete
  scenario/director.js   construirePlan, cleReplique, tempsA, cadreA, sceneA, positionA, visibleA,
                         postureA, eclairageA, analyserAction, choisirDecor, choisirEclairage,
                         dureeReplique, DECORS, ECLAIRAGES
  scenario/exemple.js    Scénario d'exemple « La Rumeur du boulanger »
  scene/stage.js         creerPlateau(THREE, {canvas, largeur, hauteur}), PRESETS
  scene/vfx.js           creerPostProd(THREE, renderer, l, h)
  scene/cadrage.ts       Format, RATIO, FOCALE_MAX_VERTICALE=62, adapterIntention, convertirOptique,
                         RESOLUTIONS, RESOLUTION_EXPORT
  montage/sous-titres.ts segmenter, minuter, etatA
  export/mp4.ts          capacitesMp4, debitVideo, nombreImages, exporterMp4, ExportAnnule, mixerBandeSon
  noyau/projet.ts        FORMAT_PROJET 'studio-projet', VERSION_PROJET 1, REGLAGES_PAR_DEFAUT,
                         nouveauProjet, titreDuScenario, valider, migrer, serialiser, charger
  noyau/commandes.ts     Commande, modifierScenario, reglerOption, changerFormat, remplacerProjet, Historique
  personnages/bible.js   Bible graphique : normaliser, verifier, harmoniser, REGLES…
  personnages/personnages.js  creerOutils(THREE) {toon, encrer, paliers}, construire, expression,
                         parler, cligner, regard, mains, squash, balancer, appliquerPose, audit, finaliser…
  personnages/atelier.js creerAtelier(THREE) → rendrePlanche(def, canvas, modele=null)
  personnages/rig-importe.ts  convertirEnToon, encrerAnime, verifierModele, creerRigImporte,
                         rattacherOsOrphelins, positionOs, EMOTIONS_REPLI
  bibliotheque/bibliotheque.ts  classe Bibliotheque (IndexedDB 'studio3d-bibliotheque')
  bibliotheque/manifeste.ts     FORMAT_MANIFESTE 'studio-personnage/1', FORMAT_SQUELETTE 'studio-humanoide/1',
                         OS_OBLIGATOIRES, valider
  interface/timeline.js  creerTimeline (timeline multipiste + inspecteur du plan) — phase 2
  interface/scenes.js    creerGestionScenes (liste des scènes, décor/lumière, plan au sol, pointEcran) — phase 2
  audio/voix.js          PROSODIE, PIPER_VOIX, attribuer, creerMoteurNavigateur, creerMoteurPiper, creerPiste
  outils/diagnostic.js   profiler, lancer ; outils/diagnostic-page.js
blender/
  studio3d/              Extension Blender (GPL-3.0-or-later) : __init__.py, blender_manifest.toml,
                         squelette.py, verification.py, export.py
  studio3d_export.zip    Paquet installable (reconstruit par empaqueter.py)
  exporter_personnage.py CLI sans interface ; empaqueter.py
  exemples/              creer_personnage_demo.py, personnage_demo.blend
  tests/                 test_squelette.py (7), test_export_blender.py (7)
bibliotheque/kaito/      kaito.glb (5,3 Mo), kaito.studio.json
tests/                   *.test.ts|js (53 tests), e2e/fumee.cjs, fixtures/demo/demo.glb|.studio.json
docs/ETUDE-TECHNIQUE.md  Étude technique + décisions + feuille de route
README.md, BIBLE-GRAPHIQUE.md, blender/README.md
```

Tailles indicatives (lignes) : app.js 673, parser.js 249, director.js 617, stage.js 1534, vfx.js 232,
cadrage.ts 70, sous-titres.ts 69, mp4.ts 125, projet.ts 134, commandes.ts 133, bible.js 269,
personnages.js 546, atelier.js 182, rig-importe.ts 416, bibliotheque.ts 185, voix.js 369, diagnostic.js 218.

## 4. Composants et interactions

### 4.1 Scénario → plan
- Syntaxe (`parser.js`) : `TITRE:`, `PERSONNAGE: NOM | clé=valeur …` (attributs conservés, ex. `modele=kaito`),
  `SCÈNE n — INT./EXT. LIEU — MOMENT`, `NOM: (indication) réplique` ou format deux lignes, `[action]`,
  `CAMÉRA:`, `LUMIÈRE:`, `AMBIANCE:`, `DÉCOR:`, `PAUSE:`, `# commentaire`.
- Émotions : colere, peur, inquietude, tristesse, joie, surprise, chuchote, ironie, calme.
- `director.js` : beats, plans (types : large, deux, amorce, moyen, gros_plan, plongee, contre_plongee,
  travelling, grue, titre), coupes de réaction (gros plan à 55 % si réplique ≥ 4,2 s, retour à 80 % si ≥ 6 s),
  durées : titre 3,2 s, établissement 2,8 s, fin 4 s (grue) ; marche 1,35 m/s, course 3,6 m/s.
- Verbes d'action reconnus : entrer, sortir, courir, marcher, assis, debout, saluer, pointer, acquiescer,
  refuser, bras_croises, retourner, sursauter, rire, pleurer, reflechir, danser, regarder, chuchoter.

### 4.2 Document et commandes
- `.studio.json` : `{format:'studio-projet', version:1, scenario, reglages{format, voix, sousTitres,
  cinemascope, vfx, resolution}}`. Défaut : 16:9, navigateur, true, true, true, 1280x720.
- Toute modification passe par une `Commande` pure exécutée par `Historique` (limite 200, fusion des frappes
  à 1500 ms). Sauvegarde auto localStorage `studio3d.projet` (migration depuis `studio3d.scenario`).

### 4.2 bis Retouches (phase 2)
- Projet v2 : `retouches.temps[cle]` = `{duree?, plan?, coupe?{k, plan}}`, `retouches.scenes["<index>"]` = `{decor?, eclairage?, positions?}`.
- `construirePlan(scenario, {durees, retouches})` les applique ; clé d'un temps : `<scène|*>|<type>|<contenu>|<occurrence>`.
- Interface → `retoucherTemps` / `retoucherScene` / `effacerRetouches` → `Historique` → `generer()` (tête de lecture conservée).

### 4.3 Rendu (`stage.js`)
- API : `charger`, `rendre(t, dt)`, `redimensionner`, `reglerOptions({sousTitres, cinemascope, nomsLocuteurs,
  vfx, format})`, `definirModeles(map)`, `vfxDisponible`, `plan`, `conformite()`.
- Chaque image : réinitialise l'état du contexte 2D (setTransform, globalAlpha=1, source-over) — corrige
  l'image fantôme (voir `ERRORS_AND_SOLUTIONS.md`). `echelle = min(W,H)/720`.
- VFX (`vfx.js`) : cible HDR HalfFloat MSAA 4 + texture de profondeur, bloom 3 niveaux, streak anamorphique,
  god rays, DoF avec rack focus, aberration chromatique, ACES, étalonnage par preset et par émotion, vignette, grain.
- Décor : dôme de ciel (shader), étoiles, cônes volumétriques, pluie, sol mouillé, poussière, brouillard,
  éclairage 3 points (key ×0,55 en toon ; rim limité aux plans serrés).

### 4.4 Personnages
- Procéduraux (`personnages.js`) : MeshToonMaterial, gradient 4 texels [0,0,120,215], contours en coque
  inversée ; articulations bassin/buste/cou/tete/brasG|D(epaule, coude, main, doigts, pouce)/jambeG|D(hanche, genou) ;
  bouche par morph targets (ouvert, sourire, triste, o, large), paupières, sourcils, pupilles, joues ;
  principes d'animation (anticipation, squash & stretch, follow-through `enveloppeRebond`, overlap, saccades).
- Bible (`bible.js`, voir `BIBLE-GRAPHIQUE.md`) : tête 1,25–1,75 (facteur), yeux ≥ 0,9, mains 1,15–1,45,
  pieds ≥ 1,1, taille 0,9–2,2 ; palettes harmonisées (saturation 0,35–0,9, luminosité 0,3–0,72).
- Importés (`rig-importe.ts`) : clone SkeletonUtils, conversion toon, contour skinné (onBeforeCompile après
  `#include <skinning_vertex>`, épaisseur 0,008), articulations virtuelles → os, alignement des bras au repos vers
  (0,-1,0), hauteur bassin de référence 0,95, `rattacherOsOrphelins`, adaptateur
  `{reinitialiser, expression, parler, cligner, appliquer}` ; les fonctions de `personnages.js` délèguent si `r.adaptateur`.

### 4.5 Pont Blender
- Extension : opérateurs `studio3d.verifier`, `studio3d.exporter`, panneau `STUDIO3D_PT_panneau` (onglet « Studio 3D »),
  propriétés de scène `studio3d_dossier`, `studio3d_id`, `studio3d_rapport`. Manifeste extension : id
  `studio3d_export` v0.1.0, Blender ≥ 4.2.0.
- `verification.py` : unités, transformations, os, orientation -Y, pose de repos (T/A/bras le long du corps),
  hauteur, ratio tête (menton géométrique `_menton`), ≤ 4 influences, sommets sans poids (masques pris en compte),
  ≤ 60 000 triangles, textures ≤ 2048, formes, accessoires, cheveux en courbes, matériaux.
- `export.py` : `exporter(armature, dossier, ident, nom, forcer)` → `<dossier>/<id>/<id>.glb` + `<id>.studio.json`.
  `_Preparation` travaille sur **copies** (collection `_studio3d_export`) : formes non faciales intégrées,
  sommets masqués supprimés, modificateurs appliqués, Surface Deform rattaché, matériaux illisibles → couleur
  d'affichage, textures introuvables retirées ; `nettoyer()` supprime tout.
  glTF : GLB, Y-up, skins, 4 influences, `export_def_bones=True`, morph + normales, animations mode ACTIONS,
  position de repos.
- Studio : `Bibliotheque` relit le dossier toutes les 4000 ms ; bouton « Ajouter au scénario » insère
  `PERSONNAGE: NOM | modele=id` ; un personnage dont l'identifiant égale celui d'un modèle l'utilise.

### 4.6 Voix et export
- `voix.js` : moteur navigateur (Web Speech) ou Piper (IndexedDB `studio3d-voix`, numThreads 1 sans
  crossOriginIsolated). Voix Piper : femme fr_FR-siwis-medium, fr_FR-upmc-medium (jessica) ; homme
  fr_FR-tom-medium, fr_FR-upmc-medium (pierre), fr_FR-gilles-low. Attribution par genre de la fiche.
- `mp4.ts` : Mediabunny `Output` + `Mp4OutputFormat` (fastStart in-memory), `BufferTarget`, `CanvasSource`
  avc (keyFrameInterval 2 s), `AudioBufferSource` AAC ou Opus 192 kbit/s ; débit vidéo 10 Mbit/s à 1080×1920,
  proportionnel ailleurs ; 30 i/s. Repli : WebM temps réel (`exporterVideo`) si WebCodecs indisponible.

## 5. Stockage local
localStorage : `studio3d.projet`, `studio3d.scenario` (ancien), `studio3d.diagnostic`.
IndexedDB : `studio3d-bibliotheque`, `studio3d-voix`.
