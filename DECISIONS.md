# DECISIONS — Choix techniques

Statuts : **VALIDÉ (utilisateur)** = choisi ou confirmé explicitement par l'utilisateur ;
**ADOPTÉ (technique)** = choix d'implémentation fait par l'assistant, en place et testé, non contesté ;
**EN ATTENTE** = proposition non tranchée — ne pas la traiter comme une décision.

## Décisions validées par l'utilisateur

| # | Décision | Origine |
|---|---|---|
| U1 | Style **cartoon intégral**, jamais photoréaliste ; décors cartoon | Demandes « cartoon » et cahier « Character Design » |
| U2 | Bible graphique + **planches de validation 7 vues obligatoires** ; vérifier la bible avant chaque création | Cahier « Character Design » |
| U3 | Voix : **Navigateur + Piper** | Choix dans la question posée |
| U4 | Priorité de production : **TikTok 9:16** (MP4 H.264 1080×1920), mode série 16:9 conservé | Réponse à l'étude |
| U5 | **100 % gratuit** (logiciels libres/gratuits uniquement) | « On reste 100pourcent gratuit » |
| U6 | Blender **5.2.3** | Réponse à l'étude |
| U7 | Pas de pull request ; fusion dans `main` uniquement quand l'utilisateur dit « fusionne » | « non » à la PR ; « fusionne… » répétés |
| U8 | Ordre des phases : 0 → 3a → 1 → (2, 3b, 4…) | « Oui fusionne et lance la phase 3a », puis phase 1 |
| U9 | Export MP4 actuel (~1 min) et voix Piper jugés satisfaisants | « Temps d'export: 1 minute, oui et les voix Piper sont bien » |
| U10 | Kaito est le personnage de l'utilisateur ; l'assistant l'exporte lui-même | Demande d'export de Kaito |

## Choix techniques adoptés (en place, testés)

| # | Choix | Raison |
|---|---|---|
| T1 | Application web ouverte par double-clic (`file://`), bundle IIFE esbuild, `dist/` versionné | Aucune installation pour l'utilisateur |
| T2 | Three.js 0.159.0 | Moteur 3D libre, glTF, SkinnedMesh |
| T3 | TypeScript pour les nouveaux modules, JS existant conservé (allowJs, checkJs:false) | Migration progressive sans réécriture |
| T4 | Rendu **déterministe** `image = f(document, t)` ; export image par image hors temps réel | MP4 fiable, indépendant des performances |
| T5 | Mediabunny 1.66.5 (MPL-2.0) + WebCodecs pour le MP4 ; repli WebM temps réel | Libre, sans ffmpeg côté utilisateur |
| T6 | Document projet `.studio.json` v1 + commandes pures + `Historique` | Annuler/rétablir, sauvegarde, migration |
| T7 | Format 9:16 par adaptation du cadrage (`cadrage.ts`), pas par recadrage d'image | Mêmes scènes en 16:9 et 9:16 |
| T8 | Sous-titres karaoké 2–4 mots à y = 0,66 H, Arial Black | Style Shorts ; la position exacte des zones TikTok n'est pas connue |
| T9 | Piper : pipeline propre (onnxruntime-web 1.18.0 + phonémiseur piper-wasm 1.0.0) avec cache **IndexedDB** | vits-web retéléchargeait les modèles en `file://` (OPFS indisponible) |
| T10 | Toon : MeshToonMaterial + gradient [0,0,120,215] + contours en coque inversée | Corrige la surexposition des visages |
| T11 | Pont Blender par **extension Python** (GPL-3.0-or-later) + **glTF GLB** + manifeste `studio-personnage/1` | Format ouvert, lisible par Three.js |
| T12 | Squelette de référence `studio-humanoide/1`, alias Rigify `DEF-`, Mixamo `mixamorig:`, noms anglais | Accepter les rigs courants |
| T13 | Export sur **copies temporaires** (`_Preparation`) ; le `.blend` de l'utilisateur n'est jamais modifié | Sécurité des données (SHA-256 vérifié inchangé) |
| T14 | Reciblage dans le studio (articulations virtuelles → os), animations du studio appliquées aux importés | Les gestes du studio fonctionnent sur tout personnage |
| T15 | Os orphelins Rigify rattachés dans le studio : zone tête (y ≥ base − 0,06·H et |x| ≤ 0,12·H) → tête ; sinon segment le plus proche | Corrige manches « ailes » et visage qui ne suivait pas la tête |
| T16 | Seules erreurs bloquantes à l'import : squelette + 100 % cartoon ; le reste en avertissements | Ne pas bloquer l'utilisateur |
| T17 | Tests : node:test via tsx, Playwright e2e (Chromium swiftshader), unittest Python avec `bpy==5.2.3` | Vérification automatisée sans Blender graphique |
| T18 | Langue : français partout (UI, identifiants, docs) | Cohérence avec l'existant |

## Propositions EN ATTENTE (ne pas considérer comme décidées)

| # | Sujet | Options | Ma recommandation |
|---|---|---|---|
| P1 | Kaito ne respecte pas la bible (tête 14 % < 16 %, proportions réalistes MPFB) | **A** styliser dans Blender (recommandé) ; **B** exception à la bible pour Kaito ; **C** stylisation automatique par le studio (uniquement avec accord explicite) | A |
| P2 | Fusion de 628d52b (+ passation) dans `main` | Fusionner / attendre | Fusionner après accord |
| P3 | Textures de Kaito | L'utilisateur empaquette (Fichier → Données externes → Empaqueter les ressources) et renvoie le `.blend` | — action utilisateur |
| P4 | Cheveux de Kaito (courbes non exportables) | Convertir en maillage dans Blender | — action utilisateur |
| P5 | Phase 4 (IA d'interprétation) : règles + LLM local facultatif | Faisabilité LLM local seulement estimée (8 Go RAM) | Commencer par des règles ; tester un LLM local avant de décider |
| P6 | Phase suivante | Phase 2 (timeline/UI) prévue en premier dans la feuille de route de `docs/ETUDE-TECHNIQUE.md` | Phase 2, sauf avis contraire de l'utilisateur |
