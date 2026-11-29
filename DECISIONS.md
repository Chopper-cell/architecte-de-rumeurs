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
| U11 | Kaito : **option A** — l'utilisateur stylise Kaito dans Blender (tête ≥ 16 %), pas d'exception ni de stylisation automatique | « Option A et lance la phase 2 » |
| U12 | Fusion de 628d52b + passation dans `main` | « Oui fusionne dans main » |
| U13 | Phase 2 lancée (après la phase 1) | « lance la phase 2 » |
| U18 | Studio de séries : **Claude Code écrit** ; **un chapitre = une scène** (chaque chapitre a son scénario, une `SCÈNE` par défaut) ; série avec Alice, Bruno, Chloé ; phases N1 → N5, N6 après N1 | Réponse à l'audit : « 1. Claude Code 2. Un chapitre = Une scène 3. Elle les utilise 4. Oui » |
| T23 | Projet v3 : la narration est dans le document ; chaque chapitre porte scénario + retouches ; accesseurs du chapitre ouvert | Une seule source de vérité, pas de copie à synchroniser |
| T24 | Sauvegarde : IndexedDB (`courant` + copies horodatées, 30 max, une / 10 min + avant opérations risquées) ; fichier `.studio.json` = référence | Plus de place que localStorage, retour en arrière possible |
| U17 | Kaito retiré du studio ; travail Léo/Lila abandonné ; **10 histoires** avec la troupe d'origine (Alice, Bruno, Chloé) et actions réellement jouables | « Enlève Kaito… » puis « Avec les personnages que tu avais faits au tout départ… 10 histoires… action réalisable » |
| U16 | Kaito : poursuite de la stylisation **par script** (option A : proportions visage, mains, pieds), après explication que l'assistant n'a pas l'interface de Blender ni la sculpture | « Choix A » |
| U15 | Visage de Kaito refait « naturel, style cartoon » ; voix d'homme | « refais le visage en le rendant naturelle dans un style cartoon, puis donne-lui une voix d'homme » |
| U14 | L'assistant stylise lui-même Kaito (option A) | « Peux-tu modifier toi-même Kaito » → fait sur une copie `Kaito_v002.blend` (règle : ne jamais modifier v001) |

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
| T19 | Phase 2 : le plan automatique reste la base ; les corrections manuelles sont des **retouches** stockées dans le projet (v2) et appliquées par `construirePlan` | Le réalisateur garde le contrôle sans perdre la génération automatique |
| T20 | Clé d'un temps tirée de son contenu (`scène|type|contenu|occurrence`), pas du numéro de ligne ; retouches orphelines conservées et signalées | Éditer le scénario ailleurs ne casse pas les retouches |
| T21 | Interface phase 2 en DOM direct (pas de React/Vite) ; glisser = aperçu immédiat puis **une** commande au relâchement | Double-clic conservé ; une étape d'annulation par geste |
| T22 | Une réplique ne peut pas être plus courte que sa voix Piper | Éviter le chevauchement des voix |

## Propositions EN ATTENTE (ne pas considérer comme décidées)

| # | Sujet | Options | Ma recommandation |
|---|---|---|---|
| P1 | ~~Kaito et la bible~~ → **tranché : option A (U11)** | — | — |
| P2 | Fusion de la phase 2 étape 1 dans `main` | Fusionner / attendre | Fusionner après accord |
| P3 | Textures de Kaito | L'utilisateur empaquette (Fichier → Données externes → Empaqueter les ressources) et renvoie le `.blend` | — action utilisateur |
| P4 | Cheveux de Kaito (courbes non exportables) | Convertir en maillage dans Blender | — action utilisateur |
| P5 | Phase 4 (IA d'interprétation) : règles + LLM local facultatif | Faisabilité LLM local seulement estimée (8 Go RAM) | Commencer par des règles ; tester un LLM local avant de décider |
| P6 | Suite de la phase 2 | Étape 2 (réordonner répliques/actions, déplacements en cours de scène, cadrages par format) ou phase 3b / 4 | Non tranché |
