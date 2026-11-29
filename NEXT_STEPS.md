# NEXT_STEPS — Reprendre le travail

## 0. Démarrage d'une nouvelle conversation (5 minutes)

1. Lire `CLAUDE.md`, puis `TECHNICAL_REPORT.md` et `TASKS.md`.
2. Se placer sur la branche :
   ```bash
   git fetch origin claude/scenario-to-3d-sequences-giy9ic
   git checkout claude/scenario-to-3d-sequences-giy9ic
   ```
   (Si la nouvelle session impose un autre nom de branche, partir de celle-ci ou de `main` selon ce qui a été fusionné.)
3. Vérifier que tout est vert avant de toucher au code :
   ```bash
   cd studio-3d
   npm ci
   npm run verifier                 # attendu : 63/63, typecheck et build OK
   pip install bpy==5.2.3           # si absent
   python3 -m unittest discover -s blender/tests   # attendu : 14/14
   npm run test:e2e                 # attendu : 33 ok + 1 info
   ```

## 1. Questions à poser d'abord à l'utilisateur (décisions en attente)

> Mise à jour après la phase 2 étape 1 : les points 1 (fusion de 628d52b), 2 (rectification 14 %), 3 (option A) et 5
> (phase 2 lancée) sont **réglés**. Reste : fusion de la phase 2 étape 1 ; Kaito stylisé + textures (point 4) ;
> choix de la suite (phase 2 étape 2, 3b ou 4).

1. **Fusion** : « Fusionne-t-on l'export de Kaito (commit 628d52b) et le dossier de passation dans `main` ? »
   → si oui : `git push origin HEAD:main` (fast-forward ; vérifier d'abord que `origin/main` est un ancêtre).
2. **Rectification** : lui signaler que la planche de Kaito affiche **14 %** (et non « 4 % » comme je l'avais écrit).
3. **Bible / Kaito** : option A (styliser dans Blender, recommandée), B (exception), C (stylisation par le studio, seulement avec accord).
4. **Textures** : lui demander d'empaqueter les ressources (Blender : Fichier → Données externes → Empaqueter les
   ressources, puis enregistrer) et de renvoyer `Kaito_v001.blend` ; idéalement convertir les cheveux en maillage
   et donner à la peau un Principled BSDF simple. Puis réexporter :
   ```bash
   blender -b Kaito_v001.blend --python studio-3d/blender/exporter_personnage.py -- --sortie studio-3d/bibliotheque --armature KAITO_Rig --id kaito
   ```
   (dans le conteneur, Blender n'est pas installé : utiliser le module `bpy` 5.2.3 comme lors de l'export précédent ;
   options exactes : voir `exporter_personnage.py`.) **Ne jamais modifier le `.blend` de l'utilisateur.**
5. **Phase suivante** : confirmer la phase 2 (timeline/interface pro) comme prochaine étape.

## 2. Phase 2 — étape 1 faite (voir `TECHNICAL_REPORT.md` §2). Proposition initiale conservée ci-dessous pour mémoire

Objectif et critère de fin : voir `TASKS.md` (repris de `studio-3d/docs/ETUDE-TECHNIQUE.md`).
Méthode imposée par l'utilisateur, pour la phase : objectifs → fichiers concernés → développement → tests →
corrections → documentation ; ne déclarer terminé que ce qui est testé.

Point de départ concret (proposition, non validée) :
1. Étendre le document projet (`src/noyau/projet.ts`, `VERSION_PROJET` 1 → 2 avec `migrer`) pour stocker
   des **surcharges** du plan généré par `construirePlan` (plans, durées, positions, caméra), au lieu de recalculer seul.
2. Toute édition = nouvelle `Commande` dans `src/noyau/commandes.ts` (annulable).
3. Interface : timeline multipiste dans `index.html` + nouveau module (ex. `src/interface/`), sans casser l'ouverture
   par double-clic (esbuild IIFE). Décider Vite/React seulement si justifié, et le demander.
4. Tests : unitaires sur les surcharges + e2e (« scène modifiée à la main, enregistrée, rouverte, identique ; annulation de chaque type de modification »).
5. Garder le rendu identique au pixel pour un projet sans surcharge (comparaison avec `main`).

## 3. Règles de livraison
- Après modification de `src/` : `npm run build` et commiter `dist/`.
- Après modification de l'extension Blender : `python3 blender/empaqueter.py` et commiter `studio3d_export.zip`.
- Mettre à jour `studio-3d/README.md`, `blender/README.md`, `docs/ETUDE-TECHNIQUE.md` et ce dossier de passation.
- Commit sur la branche de travail ; push `git push -u origin <branche>` ; pas de PR ; fusion dans `main` seulement sur « fusionne ».
