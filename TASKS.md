# TASKS

## ✅ Terminé (fusionné dans `main` sauf mention)

- Logiciel scénario → séquences 3D (parser, réalisateur, rendu, dialogues).
- Version cinématographique avec VFX ; correctif contre-jour.
- Personnages et décors cartoon ; département character design (bible, planches 7 vues, atelier).
- Voix naturelles homme/femme (navigateur + Piper).
- Étude technique `studio-3d/docs/ETUDE-TECHNIQUE.md`.
- **Phase 0** : diagnostic machine (`diagnostic.html`), outillage (TypeScript, esbuild, tests, e2e).
- **Phase 3a** : 9:16, sous-titres karaoké, export MP4 H.264/AAC hors temps réel, document projet + annuler/rétablir.
- **Phase 1** : pont Blender (extension, vérification, export glTF + manifeste, bibliothèque, reciblage, planches).
- Export de Kaito + prise en charge MPFB/Rigify — commit `628d52b`, fusionné dans `main`.
- Dossier de passation (8 fichiers à la racine du dépôt) — fusionné dans `main` (52d5dab).
- **Studio de séries : audit** (`docs/AUDIT-STUDIO-NARRATIF.md`) et **phase N1** (socle narratif v3, sauvegarde, bible) — sur la branche, non fusionné. Suivant : N6 (écriture de la série avec l'utilisateur, étape 1 : univers) puis N2.
- **Dix histoires prêtes à jouer** avec Alice, Bruno, Chloé (actions vérifiées jouables) ; Kaito retiré du studio — sur la branche, non fusionné.
- **Phase 2, étape 1** : retouches du réalisateur (document v2), timeline multipiste, inspecteur, gestionnaire de scènes,
  plan au sol — **sur la branche, non fusionné**.

## 🔄 En cours / en attente de l'utilisateur

| Tâche | Bloquée par |
|---|---|
| Fusion de la phase 2 étape 1 dans `main` | Accord de l'utilisateur (« fusionne ») |
| Kaito : validation visuelle de `Kaito_v002.blend` (stylisé par l'assistant) | Avis de l'utilisateur ; genre de voix de Kaito à renseigner (`studio_genre`) ; textures d'origine toujours absentes |
| Textures de Kaito | L'utilisateur doit empaqueter les ressources dans Blender et renvoyer le `.blend` |
| Cheveux de Kaito | Conversion des courbes en maillage (dans Blender) |
| Peau de Kaito | Groupe de nœuds MPFB illisible par glTF → Principled BSDF simple ou texture cuite (méthode à choisir) |
| Contre-plongée extérieure à l'aube surexposée (observé en phase 2) | À corriger (réglage du contre-jour selon l'angle) |

## ⛔ Bloqué (environnement)
- Téléchargement réel des modèles Piper depuis le conteneur cloud (HuggingFace refusé par le proxy) : tests Piper
  faits avec modèles factices. Non bloquant pour l'utilisateur (confirmé fonctionnel chez lui).

## 📋 Restant (feuille de route — `docs/ETUDE-TECHNIQUE.md`)

Résumé fidèle de `studio-3d/docs/ETUDE-TECHNIQUE.md` (§ phases) :

- **Phase 2 — reste après l'étape 1** : bibliothèques de décors et d'objets ; déplacer/réordonner répliques et
  actions dans la timeline ; retoucher les déplacements en cours de scène ; manipulation directe dans la vue 3D ;
  cadrages retouchés séparément par format. Rappel de la définition complète :
- **Phase 2 — Document de scène, timeline et interface pro** (taille XL) : interface en panneaux (vue 3D ;
  bibliothèques personnages/décors/objets ; dialogues ; **timeline multipiste** ; caméras ; aperçu ; gestionnaire
  de scènes ; import/export). Le réalisateur actuel devient un **générateur de propositions** dans la timeline.
  Manipulations directes (déplacer un personnage, changer un plan, couper un clip). Le 9:16 devient éditable.
  *Critère de fin* : une scène générée, modifiée à la main, enregistrée puis rouverte est identique, et
  l'annulation fonctionne sur chaque type de modification. (L'étude évoque Vite/React « si l'interface de la
  phase 2 le justifie » — non décidé.)
- **Phase 3b — Montage, transitions, corrections de cadrage par format** ; zones de sécurité TikTok ; secours FFmpeg ;
  *critère de la phase 3* : même scène exportée dans les deux formats, contrôle `ffprobe` (H.264, 1080×1920,
  durée exacte, audio). Une partie (3a) est déjà faite.
- **Phase 4 — IA d'interprétation v1** : catalogue d'actions + graphe d'événements ; règles (chronologie
  « puis », « soudain » ; récit rapporté vs action présente ; coréférence « il/elle » ; lieux, objets) ;
  passerelle LLM **optionnelle** (Ollama ou API Claude, sortie au schéma imposé, repli sur les règles —
  attention : l'utilisateur exige le 100 % gratuit) ; **rapport des manquants** ; banc d'essai chiffré.
  *Critère* : les exemples « voiture » et « homme armé » produisent une scène animée + liste exacte des manquants.
- **Phase 5 — Mise en scène avancée et interactions** : portes, véhicules, sièges, objets tenus, IK, trajectoires,
  flashbacks. *Critère* : « monter dans une voiture et partir » sans traverser la carrosserie.
- **Phase 6 — Production de séries** : multi-épisodes, continuité, synchro labiale Rhubarb sur Piper, musique et
  bruitages CC0, application de bureau (Tauri ou Electron, à décider).
- **Phase 7 — R&D** : text-to-motion, aide à la création d'assets, rigging automatisé, rendu final dans Blender
  (EEVEE/Cycles).

Dépendances (étude) : phase 4 a besoin des phases 1 et 2 ; phase 5 a besoin des phases 4 et 1.
- Pont Blender, améliorations : lire les clips (actions) dans le studio ; animer doigts et yeux par os ;
  tester un vrai fichier Mixamo ; vérifier l'interface graphique de l'extension dans Blender 5.2.3.
- Vérifier l'encodage matériel H.264 (plage de couleurs) sur la machine de l'utilisateur.
