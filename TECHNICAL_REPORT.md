# TECHNICAL_REPORT — État actuel (2026-11-29, mis à jour après la phase 2 étape 1)

## 1. État du dépôt

| Élément | Valeur |
|---|---|
| Branche de travail | `claude/scenario-to-3d-sequences-giy9ic` |
| HEAD de la branche | `628d52b` « Export de Kaito (MPFB + Rigify) et prise en charge des personnages MPFB » (+ commit de ce dossier de passation) |
| `origin/main` | `4e051e3` « Add files via upload » (dépôt de `Kaito_v001.blend` par l'utilisateur) |
| `main` | `52d5dab` (export Kaito + dossier de passation, fusionnés le 2026-11-29 sur demande de l'utilisateur) |
| Non fusionné dans main | Commit **phase 2 étape 1** (timeline et retouches) — en attente de « fusionne » |

Historique : e8d8cbf, f76cf5b, 7df11c3, 8b107e7 (jeu, 2026-07-23) → ccaaedc (Studio 3D, 2026-10-30) → 1b353d1 VFX →
8556f5b contre-jour → 2df308c cartoon → d656071 character design → d11ddfe voix → 9fd399f étude technique →
9e266bb phase 0 diagnostic → 50d969f phase 0 outillage → 582b2bc phase 3a → 8ee73dc phase 1 → 4e051e3 upload Kaito →
628d52b export Kaito (2026-11-29).

## 2. Dernier travail effectué (précisément)

**Studio de séries — audit puis phase N1 (socle narratif)**, demande « MISSION GLOBALE » de l'utilisateur :
- Audit : `studio-3d/docs/AUDIT-STUDIO-NARRATIF.md`. Décisions de l'utilisateur : Claude Code écrit ; un chapitre = une
  scène ; série avec Alice, Bruno, Chloé ; ordre N1 → N5, N6 (écriture) après N1.
- N1 : projet **v3** (`src/narration/modele.ts`, `commandes-narration.ts`, `export-markdown.ts`, `src/noyau/stockage.ts`),
  migration v0/v1/v2 → v3 sans perte, studio sur le chapitre ouvert, chapitres validés protégés, IndexedDB + copies de
  sécurité, bible Markdown. Détails : `studio-3d/docs/NARRATION.md`.
- Tests : 84 unitaires (dont `narration.test.ts` 8, `stockage.test.ts` 4) ; e2e : IndexedDB, copie, restauration, bible.
- Bogue trouvé par l'e2e et corrigé : la copie « avant ouverture » écrasait aussi le projet courant enregistré.
- `main` = `109add0` (fusionné avant l'audit) ; l'audit et N1 sont sur la branche, non fusionnés.


**Dix histoires prêtes à jouer** (demande : « Avec les personnages que tu avais faits au tout départ, refais le logiciel
séquence 3D, avec 10 histoires différentes … et qu'il y ait de l'action réalisable ») :
- Interprétation (signalée à l'utilisateur) : troupe d'origine **Alice, Bruno, Chloé** (personnages procéduraux cartoon) ;
  logiciel existant conservé et enrichi, pas réécrit.
- `src/scenario/histoires.js` : `HISTOIRES` (10 × {id, titre, resume, texte}) ; la n° 1 est `exemple.js` (ligne « discutent »,
  verbe inconnu, remplacée par « marchent vers la fontaine »).
- Interface : liste `#histoire`, bouton `#charger-histoire`, résumé `#resume-histoire` ; commande `chargerHistoire` (annulable,
  retouches remises à zéro).
- Moteur (`director.js`) : ordre des verbes corrigé (« se retourne » et « recule d'un pas » n'étaient pas reconnus) ;
  `ECARTS_REPERES` + `horsObstacles` : on s'arrête devant fontaine, arbre, comptoir, bureau, table, lampadaire, fenêtre
  (avant : les personnages finissaient dans la fontaine ou dans la table).
- Tests : `tests/histoires.test.js` (14) — toutes les actions des 10 histoires reconnues, aucun avertissement, 6 décors,
  **19 actions sur 19**, aucun personnage dans un objet ; e2e : chargement et lecture des 10 histoires, annulation.
- Vérification visuelle : une image d'action par histoire (planche contact envoyée à l'utilisateur).
- **Kaito retiré** du studio (bibliothèque, `Kaito_v002.blend`, `styliser_kaito.py`, `tests/kaito.test.ts`) ;
  `Kaito_v001.blend` (fichier de l'utilisateur) laissé en place. Travail Léo / Lila (personnages Blender) interrompu par
  l'utilisateur, non commité (copie hors dépôt, dans le dossier temporaire de la session : non durable).


**Kaito stylisé (option A), fait par l'assistant à la demande de l'utilisateur** : `Kaito_v002.blend` (copie ; `Kaito_v001.blend`
inchangé, SHA-256 ce438f49… vérifié avant et après), produit par `studio-3d/blender/exemples/styliser_kaito.py`, réexporté dans
`studio-3d/bibliotheque/kaito/`. Mesures (extension Blender) : tête sans cheveux 0,139 → **0,169** ; avec cheveux 0,25 ;
hauteur 1,912 m (cheveux compris) ; **56 664 triangles ; 0 erreur, 0 avertissement** ; planche du studio : conforme, 100 % cartoon (vérif. manuelle de la planche).
Puis, à la demande « refais le visage … naturel dans un style cartoon, puis donne-lui une voix d'homme » : yeux ×1,3, nez ×0,8,
sourcils figés puis amincis, peau (0.60, 0.36, 0.24) et lèvres (0.45, 0.19, 0.15) linéaires, `studio_genre = homme` (studio : Piper Tom).
Rig vérifié cohérent dans Blender (écart pose/repos ≤ 1,6 mm, tous les os DEF à 0). Réexport : 0 avertissement, 56 856 triangles.
Puis option A (« remodelage par script », choisi par l'utilisateur après explication des limites : pas d'interface Blender, pas de sculpture) :
tête ×1,30, yeux ×1,4, nez ×0,7, mâchoire (1,08 ; 0,86 ; 0,84), joues +7 mm, mains ×1,2, pieds ×1,15. Tête sans cheveux 16,7 %.
Rig dans Blender : écart pose/repos ≤ 2,9 mm (peau), ≤ 3,5° (lèvres). Réexport : 0 avertissement, 56 856 triangles.
Limites : textures d'origine absentes (aplats) ; visage stylisé par déformation, pas re-sculpté ; validation visuelle par l'utilisateur à faire.
L'environnement n'a pas l'interface de Blender : seulement le module `bpy` (pas de vue 3D, pas de sculpture) ; contrôle par mesures et rendus du studio.

**Phase 2, étape 1** (après la passation) : retouches du réalisateur et timeline.
- `src/noyau/projet.ts` : `VERSION_PROJET = 2`, types `CadreRetouche`, `RetoucheTemps`, `RetoucheScene`, `Retouches`,
  `retouchesVides()`, validation `validerRetouches`, migration v1 → v2.
- `src/noyau/commandes.ts` : `retoucherTemps(cle, changements, description, {fusion, maintenant})`,
  `retoucherScene(index, …)`, `effacerRetouches()`, type `Changements` (null = retour à l'automatique ; une retouche sans effet ne crée pas d'étape d'annulation).
- `src/scenario/director.js` : `construirePlan(scenario, { durees, retouches })` ; chaque temps reçoit `cle`
  (`<scène>|<type>|<contenu>|<occurrence>`, titre et fin : scène `*`) et `retouche` (champs retouchés) ; `cadreValide`,
  `positionValide`, export `TYPES_CADRE` ; `plan.retouchesOrphelines` + avertissement ; scènes : `decor`, `eclairage`, `positions`, `entree`.
- `src/interface/timeline.js` (`creerTimeline`) et `src/interface/scenes.js` (`creerGestionScenes`, `pointEcran`).
- `src/app/app.js` + `index.html` : panneaux Timeline, Plan sélectionné, Scènes ; `window.studio.timeline` / `.scenes`.
- Tests : `tests/retouches.test.ts` (10), e2e +11 contrôles.

Travail précédent :

Commit **628d52b** : export du personnage **Kaito** depuis `Kaito_v001.blend` (armature `KAITO_Rig`) et
prise en charge des personnages **MPFB (MakeHuman) + Rigify** :
- `_Preparation` dans `blender/studio3d/export.py` (copies, masques, formes, modificateurs, matériaux) ;
- vérification tenant compte des masques, ratio tête par menton géométrique (`_menton`) ;
- `rattacherOsOrphelins` dans `src/personnages/rig-importe.ts` (74 os DEF de Rigify laissés sans parent par l'export glTF) ;
- produit : `studio-3d/bibliotheque/kaito/kaito.glb` (5,3 Mo) + `kaito.studio.json`.

Manifeste Kaito : pose de repos **A**, hauteur **1,685 m**, proportion tête **0,139 (14 %)**, 41 968 triangles,
clip `KAITO_TestAnim_Body`, voix non renseignée (`genre: null`), licence « création personnelle »,
0 erreur bloquante, 28 avertissements. Formes : visèmes ouvert=jawOpen, O=viseme_O, M=viseme_PP, E=viseme_E,
F=viseme_FF ; expressions joie=EXPR_Sourire, colere=EXPR_Colere, tristesse=EXPR_Tristesse, surprise=EXPR_Surprise,
peur=EXPR_Peur, inquietude=EXPR_Concentration ; clignement eyeBlinkLeft + eyeBlinkRight.

Avertissements Kaito (résumé) : tête 14 % < 16 % (bible) ; sommets > 4 influences sur 9 maillages (Body 2353,
Outfit 2180…) ; `KAITO_Hair_Guides` en courbes (non exporté → Kaito apparaît **chauve**) ; 7 matériaux de peau
MPFB en groupe de nœuds → couleur d'affichage (0,72 ; 0,57 ; 0,43) ; **10 textures non empaquetées**
introuvables (chemins `C:/Users/...` de la machine de l'utilisateur) : eyebrow012.png (×2), eyelashes02.png,
blue_eye.png, male_casualsuit06_diffuse/ao/normal.png, KAITO_Shoes_diffuse_nologo, teeth.png, tongue01_diffuse.png.
Vérifié : le SHA-256 du `.blend` original est inchangé après l'export.

⚠️ **Erreur de communication à corriger** : en envoyant la planche de validation de Kaito, j'ai écrit qu'elle
affichait « 4 % » pour la tête. C'est faux : la planche affiche **14 %**. Le signaler à l'utilisateur.

## 3. Fonctionnalités opérationnelles et niveau de preuve

Légende : **A** = testé automatiquement (unitaire/e2e) ; **M** = vérifié manuellement par moi (ffprobe, images,
comparaison de pixels) ; **U** = confirmé par l'utilisateur sur sa machine ; **N** = non testé.

| Fonctionnalité | Preuve |
|---|---|
| Analyse du scénario, plan de tournage, cadres, positions | A (studio.test.js) |
| Rendu 3D de l'exemple (24 plans, 85,17 s, 3 personnages) | A (e2e) |
| VFX, décors, éclairages | M (captures) ; rendu identique au pixel à main après migrations 16:9 : M |
| Personnages cartoon + bible + audit 100 % toon | A (bible.test.js, e2e) |
| Planches de validation (procédural et importé) | A (e2e) + M |
| Projet .studio.json, annuler/rétablir, migration, rechargement | A (projet.test.ts, e2e) |
| Phase 2 : plan imposé, durée (saisie et glisser), coupe, décor, éclairage, position au sol, annulation 7/7, enregistrer/rouvrir identique | A (retouches.test.ts, e2e) ; **non testé sur la machine de l'utilisateur** |
| Sans retouche, plan identique à l'automatique | A (test unitaire, comparaison du plan) ; rendu au pixel non recomparé à main pour cette étape |
| 9:16 : aperçu 720×1280, résolution 1080×1920, cinéma désactivé, annulation en une étape | A (tiktok.test.ts, e2e) |
| Sous-titres karaoké 2–4 mots | A + M |
| Export MP4 : H.264 High 1080×1920, 30 i/s, 399 images / 13,3 s, audio Opus (conteneur cloud) | M (ffprobe) |
| Export MP4 chez l'utilisateur : ~1 min, audio AAC, accepté par TikTok | U (durée de la vidéo exportée non précisée) |
| Voix navigateur | A (attribution) ; rendu réel : U |
| Voix Piper | Pipeline testé avec modèles ONNX factices (HuggingFace bloqué ici) ; **U : « les voix Piper sont bien »** |
| Diagnostic machine (profil confortable / standard / modeste) | A (diagnostic.test.js, e2e) |
| Extension Blender : installation, activation, Vérifier, Exporter | A (bpy 5.2.3 sans interface, 14 tests Python) ; **interface graphique de Blender non testée par moi** |
| Export du personnage démo | A |
| Import dans le studio, reciblage, jeu en scène, conformité | A (rig-importe.test.ts, e2e avec fixture demo) |
| Kaito : chargement, os orphelins rattachés, bras, visage suit la tête | A (kaito.test.ts, 5 tests) + M (planche) |
| Rigify | Testé sur Kaito uniquement |
| Mixamo | **N** (reconnu par les noms, jamais testé sur un vrai fichier) |
| Clips d'animation Blender joués dans le studio | **N** (exportés et listés, pas joués — non implémenté) |
| Doigts / yeux par os | **N** (non implémenté) |
| Encodage matériel H.264 chez l'utilisateur | **N** — plage de couleurs `yuvj420p` observée avec l'encodeur logiciel du conteneur ; comportement matériel non vérifié |
| Chrome/Edge OK ; Firefox/Safari | Firefox/Safari **N** (cibles de build seulement) |

## 4. Résultats des tests (exécutés le 2026-11-29 juste avant la rédaction)

| Commande (depuis `studio-3d/`) | Résultat |
|---|---|
| `npm run verifier` (typecheck + test + build) | typecheck OK ; **84/84** tests (après N1) ; build OK |
| `python3 -m unittest discover -s blender/tests` | **14/14** OK (1,7 s) |
| `npm run test:e2e` | **40 contrôles OK** + 1 info (après N1) ; « Tous les contrôles de bout en bout sont passés. » |

Répartition des 84 tests : bible 5, diagnostic 3, histoires 14, narration 8, projet 10, retouches 10, rig-importe 8, stockage 4, studio 11, tiktok 6, voix 5.

## 5. Limites connues et incertitudes

- Tailles réelles des modèles Piper : **je ne sais pas** (non mesurées). Identifiants de locuteurs upmc
  (jessica/pierre) : non vérifiés sur le vrai modèle.
- Zone de sécurité TikTok (marges exactes de l'interface) : valeurs exactes inconnues ; sous-titres placés à y = 0,66 H par choix.
- Faisabilité d'un LLM local (phase 4) : seulement estimée (8 Go RAM) — non testée.
- Reciblage : suppose un personnage debout, jambes et colonne à peu près verticales au repos.
- `dist/studio.js` 1,1 Mo (esbuild signale la taille) — pas de découpage.
- Observé pendant la phase 2 : un plan en **contre-plongée** dans un décor extérieur à l'aube est très surexposé (contre-jour du soleil) ; défaut antérieur, à corriger.
- Kaito : textures manquantes, cheveux absents, peau en couleur unie, tête 14 % (décision bible en attente).
