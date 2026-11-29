# PROJECT_CONTEXT — Studio 3D (dépôt `chopper-cell/architecte-de-rumeurs`)

> Dossier de passation, rédigé le 2026-11-29. Fichiers liés : `ARCHITECTURE.md`, `TECHNICAL_REPORT.md`,
> `DECISIONS.md`, `TASKS.md`, `ERRORS_AND_SOLUTIONS.md`, `NEXT_STEPS.md`, `CLAUDE.md`.

## 1. Présentation

Le dépôt contient deux choses :

| Élément | Emplacement | État |
|---|---|---|
| Jeu d'origine « L'Architecte de Rumeurs » (HTML) | `index.html` à la racine | Antérieur au studio, non modifié par ce travail |
| **Studio 3D** : logiciel qui transforme un scénario écrit en séquences 3D jouées (dialogues, voix, animation, éclairage, caméra, rendu, export vidéo) | `studio-3d/` | Projet principal, en développement |
| Personnage de l'utilisateur, fichier source Blender | `Kaito_v001.blend` à la racine (8,3 Mo, Blender 5.2) | Fichier de l'utilisateur : **ne jamais le modifier** |

Le studio est une **application web locale** : on l'ouvre par double-clic sur `studio-3d/index.html`
(protocole `file://`, aucun serveur). Navigateur conseillé : Chrome ou Edge (export MP4 et dossier de
bibliothèque). Il est 100 % gratuit et open source (exigence de l'utilisateur).

## 2. Historique des demandes de l'utilisateur (dans l'ordre)

1. « Créer un logiciel qui transforme un scénario en séquences 3D avec dialogues, animations, éclairages et rendu. »
2. Rendre le tout plus cinématographique avec de la VFX.
3. Passer les personnages en style **cartoon**.
4. Cahier des charges « Département Character Design — Cartoon 3D intégral » : bible graphique, morphologie,
   visage, matériaux, rig, principes d'animation, cohérence, **planches de validation obligatoires (7 vues)**,
   règle absolue : jamais de photoréalisme ; décors également cartoon.
5. Voix naturelles homme et femme → choix de l'utilisateur : **« Navigateur + Piper »**.
6. Cahier des charges **« PROJET : STUDIO D'ANIMATION 3D INTELLIGENT »** (objectif de long terme, voir §3).
   Première mission : étude technique sans code → `studio-3d/docs/ETUDE-TECHNIQUE.md`.
7. Réponses de l'utilisateur à l'étude : (1) photo de la config fournie, (2) Blender **5.2.3**,
   (3) priorité **vidéos TikTok en 9:16**, (4) **« On reste 100 pour cent gratuit »**.
   Machine : 8 Go de RAM (7,92 utilisables, ~1,25 libre lors de la capture), GPU NVIDIA RTX 2060, Chrome 158.
8. Phase 0 (diagnostic + outillage), phase 3a (TikTok/MP4), phase 1 (pont Blender) : faites et fusionnées.
9. « Peux-tu exporter toi-même le personnage Kaito déjà fait sur Blender ? » → fait (commit 628d52b, **non fusionné**).
10. Dernière demande : ce dossier de passation (ne pas reprendre le développement).

## 3. Vision et objectifs initiaux (à préserver)

Cahier des charges « Studio d'animation 3D intelligent » — objectifs :

1. **Import automatique de personnages Blender** : géométrie, textures/matériaux, squelette, poids, animations.
2. **IA d'interprétation** : transformer dialogues et narration en événements réels de scène.
   Exemples donnés par l'utilisateur : « J'ai vu quelqu'un partir en voiture », « Soudain, un homme est entré
   dans la pièce et a sorti une arme ». L'IA doit **signaler les assets manquants**.
3. **Production TikTok / Shorts** : MP4 H.264 1080×1920 (9:16), et un **mode série 16:9** sans reconstruire les scènes.
4. **Architecture modulaire** : gestion des personnages, intégration Blender, armatures/animations, bibliothèque
   d'assets, moteur de scène, IA, interprétation des dialogues, génération d'actions, mise en scène automatique,
   caméras, montage, export 16:9 / 9:16.
5. **Interface professionnelle** : vue 3D, bibliothèques, dialogues, timeline, panneau caméra, aperçu,
   gestionnaire de scènes, import/export. L'IA assiste, **le réalisateur garde le contrôle**.
6. Outils : Claude Code, Blender, logiciels libres et gratuits, code maintenable ; analyser la machine d'abord.
7. Méthode : travailler comme directeur technique — analyse → architecture → phases ; pour chaque phase :
   objectifs, fichiers, développement, tests, corrections, documentation. **Ne jamais annoncer une
   fonctionnalité non testée.**

## 4. Fonctionnalités existantes (résumé — détails dans `TECHNICAL_REPORT.md`)

- Éditeur de scénario (syntaxe texte maison), génération d'un **plan de tournage** automatique.
- Rendu 3D Three.js : décors cartoon (place, rue, forêt, salon, café, bureau), 9 éclairages, caméra
  « réalisateur » (grammaire de plans, règle des 180°, caméra émotionnelle), VFX (bloom, god rays, DoF, etc.).
- Personnages cartoon procéduraux conformes à une **bible graphique**, avec rig, expressions, lèvres, clignements.
- Atelier de validation : **planche 7 vues** + expressions + rapport de conformité.
- Voix : synthèse du navigateur ou **Piper** (voix neuronales FR téléchargées puis mises en cache).
- Projet `.studio.json` versionné, annuler/rétablir.
- Format 16:9 et **9:16** (cadrage adapté, sous-titres karaoké TikTok), **export MP4** H.264 hors temps réel.
- **Pont Blender** : extension Blender (Vérifier / Exporter) → `.glb` + manifeste ; bibliothèque dans le studio ;
  personnages importés animés par reciblage.
- Personnage **Kaito** (MPFB + Rigify) exporté dans `studio-3d/bibliotheque/kaito/`.

## 5. Ce qui n'existe pas encore (rappel des objectifs non atteints)

Timeline/montage éditable, panneau caméra manuel, gestionnaire de scènes, IA d'interprétation des phrases
narratives (aujourd'hui : règles par mots-clés sur les actions entre crochets), détection d'assets manquants,
props/véhicules, lecture des clips d'animation Blender, animation des doigts/yeux par os. Voir `TASKS.md`.

## 6. Contraintes permanentes

- 100 % gratuit, open source ; licences compatibles (Mediabunny MPL-2.0, extension Blender GPL-3.0-or-later).
- Machine cible modeste (8 Go RAM, RTX 2060 6 Go VRAM « à ma connaissance » — VRAM non mesurée).
- Français pour l'interface, le code (identifiants) et la documentation.
- Persona de l'assistant demandé par l'utilisateur : J.A.R.V.I.S., vérité avant style (voir `CLAUDE.md`).
