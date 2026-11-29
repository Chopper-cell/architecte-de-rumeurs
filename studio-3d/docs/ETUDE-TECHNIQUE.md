# Studio d'animation 3D intelligent — étude technique, architecture et feuille de route

Version 1 — novembre 2026. Ce document précède tout développement. Il ne décrit aucune fonctionnalité comme existante tant qu'elle n'a pas été développée et testée. La section 1 liste ce qui existe déjà.

---

## Décisions prises (29 novembre 2026)

| Sujet | Décision | Conséquence |
|---|---|---|
| Machine | Lenovo Legion Y540-15IRH, Intel Core i5-9300HF (4 cœurs, 8 threads, sans puce graphique intégrée), Windows 10 (version 10.0.19045). Carte graphique NVIDIA et quantité de RAM **à confirmer** | La page `diagnostic.html` mesure la carte graphique vue par le navigateur, les encodeurs et la fluidité en 1080 × 1920 |
| Blender | Version **5.2.3** | L'add-on cible Blender 5.2. Les tests automatiques utilisent `bpy` 5.2.3, la même version, disponible sur PyPI |
| Priorité | **Vidéos TikTok en 9:16** | La production verticale passe avant les autres chantiers (voir la feuille de route révisée) |
| Budget | **100 % gratuit** | Pas d'API Claude. L'IA d'interprétation repose sur les règles, plus un modèle local (Ollama) seulement si le diagnostic le permet |

### Feuille de route révisée pour la priorité TikTok

```text
Phase 0  Fondations (diagnostic ✔, puis TypeScript, document de projet, commandes)
Phase 3a TikTok d'abord : cadrage 9:16 automatique, sous-titres TikTok, export MP4 H.264 1080 × 1920
         sur le moteur actuel (scènes générées, pas encore éditables) ✔
Phase 1  Pont Blender 5.2 → studio ✔
Phase 2  Document de scène, timeline et interface pro (le 9:16 devient éditable)
         étape 1 ✔ (retouches, timeline, inspecteur, scènes, plan au sol) ; suite : voir bilan
Phase 3b Montage, transitions, corrections de cadrage par format
Phase 4+ IA d'interprétation (règles + modèle local facultatif), interactions, séries, R&D
```

**Bilan de la phase 3a (terminée).** Le critère de fin est atteint. Un export de test, contrôlé avec `ffprobe`, contient :
- vidéo H.264 profil High, 1080 × 1920, 30 images/s, 399 images pour 13,3 s ;
- piste audio présente, avec les voix placées à l'image près (6,00 s et 7,35 s, pour 6,00 s et 7,35 s prévues).

Un défaut de traînées fantômes, trouvé sur les images extraites du fichier, a été corrigé et vérifié.

Points non vérifiés :
- vitesse d'export sur ta machine ;
- couleurs produites par l'encodeur matériel NVIDIA ;
- traitement par TikTok de la piste Opus (sur ta machine, Chrome propose l'AAC, qui sera choisi en priorité).

**Retour mesuré sur ta machine (29 novembre 2026)** :
- export MP4 en 9:16 réalisé en **environ 1 minute** (durée de la vidéo non précisée) ;
- vidéo **acceptée par TikTok** ;
- voix Piper jugées **bonnes**.

La phase 3a avance une partie de la phase 3 pour obtenir rapidement des vidéos TikTok publiables. Elle est conçue pour être reprise telle quelle par la phase 2 : le solveur de caméra 9:16 et l'export MP4 sont des modules indépendants de l'interface.

## 0. Résumé pour décider

**Verdict.** Le projet est réalisable avec des outils gratuits, à une condition : construire l'« intelligence » comme un **traducteur vers un langage de mise en scène contrôlé**, et non comme une IA qui inventerait librement des animations. L'IA comprend le texte et produit une liste d'événements structurée. Un moteur déterministe exécute ensuite cette liste avec des personnages, objets et animations qui existent réellement dans la bibliothèque. C'est ce qui rend le résultat fiable, modifiable à la main et testable.

**Ce qui est réalisable dès maintenant :**
- import automatique des personnages Blender (glTF) ;
- bibliothèque d'assets ;
- timeline éditable ;
- double format 16:9 / 9:16 à partir d'une même scène ;
- export MP4 H.264 en 1080 × 1920 ;
- compréhension des dialogues sur un vocabulaire d'actions défini, avec ou sans grand modèle de langage.

**Ce qui relève de la recherche et développement :**
- générer n'importe quelle animation à partir de n'importe quelle phrase (text-to-motion) ;
- générer automatiquement les modèles 3D manquants ;
- rigger automatiquement n'importe quel personnage sans intervention ;
- comprendre de façon fiable un récit libre et complexe.

**Première action recommandée :** la phase 0. Elle comprend le diagnostic de ton ordinateur et la migration vers une base de code professionnelle, puis la phase 1 (pont Blender → studio). Tout le reste en dépend.

---

## 1. Point de départ : ce qui existe déjà

Le dépôt contient `studio-3d/`, un prototype web fonctionnel d'environ 4 300 lignes de JavaScript.

| Élément existant | Fichier | Réutilisation dans le futur studio |
|---|---|---|
| Analyse d'un scénario écrit (scènes, répliques, émotions, actions, directives) | `parser.js` | Devient le **moteur de règles v0** de l'interprétation |
| Réalisation automatique : durées, placements, déplacements, découpage caméra, éclairages | `director.js` | Base du **planificateur de mise en scène** et du **module caméra** |
| Rendu Three.js, décors procéduraux, météo, lumière | `stage.js` | Base du **moteur de scène**, à restructurer |
| Post-production HDR (bloom, profondeur de champ, étalonnage) | `vfx.js` | Conservé tel quel, dans le moteur de rendu |
| Bible graphique et personnages cartoon procéduraux, rig facial, planches de validation | `bible.js`, `personnages.js`, `atelier.js` | Les personnages procéduraux deviennent des **doublures** : ils remplacent provisoirement un personnage manquant |
| Voix navigateur et Piper, piste audio synchronisée | `voix.js` | Devient le **module audio** |
| 21 tests automatiques (Node) et tests visuels (Playwright) | `tests/` | Base de la stratégie de test |

**Limites qui imposent une refonte de la structure :**
- Le code est écrit en scripts classiques sans typage : très bien pour un prototype, fragile pour un logiciel qui doit durer des années.
- Les personnages sont générés par le code : on ne peut pas importer de modèles Blender.
- Le « plan de tournage » est recalculé à chaque génération : une modification manuelle serait perdue.
- L'export vidéo se fait en temps réel (WebM), donc dépend de la puissance de la machine. Il n'existe pas en MP4 ni en 9:16.

---

## 2. Analyse des besoins

### 2.1 Reformulation

| Besoin exprimé | Ce que le logiciel doit réellement faire | Difficulté |
|---|---|---|
| Créer les personnages dans Blender et les retrouver dans le studio | Exporter depuis Blender un paquet standard (modèle + manifeste) et le rendre visible automatiquement dans la bibliothèque | Moyenne |
| Rigging automatique ou assisté | Fournir un squelette de référence, un outil d'aide (Rigify) et un **validateur** qui refuse les rigs incompatibles | Moyenne (assisté), élevée (automatique) |
| L'IA transforme les dialogues en scènes | Texte → **graphe d'événements** (qui, quoi, où, quand) → résolution des assets → mise en scène → timeline | Moyenne (vocabulaire défini), très élevée (vocabulaire libre) |
| Signaler les éléments manquants | Comparer le graphe d'événements à la bibliothèque et lister ce qui manque, avec une doublure provisoire | Faible |
| 16:9 et 9:16 sans refaire la scène | Une seule scène 3D, deux **solutions caméra** calculées pour deux formats | Moyenne |
| Export MP4 H.264 1080 × 1920 | Rendu image par image (pas en temps réel) puis encodage H.264 et AAC | Moyenne |
| L'IA assiste, l'humain décide | Tout ce que l'IA produit est une **proposition modifiable** dans la timeline, avec annulation | Structurante |

### 2.2 Exemple de bout en bout

Prenons la phrase d'Alice : *« J'ai vu quelqu'un partir en voiture. »*

1. **Analyse.** C'est un **récit rapporté** (passé composé, « j'ai vu ») et non une action présente. La bonne mise en scène est donc un **plan d'illustration**, comme un flashback, pendant qu'Alice parle. Les acteurs présents ne doivent pas se mettre à bouger. Cette distinction est essentielle et souvent oubliée.
2. **Graphe d'événements** produit par l'IA, dans un format strict (voir 6.3) : une personne indéfinie apparaît, marche vers la porte conducteur d'une voiture, monte dedans, la voiture démarre et sort du champ.
3. **Résolution.**
   - « quelqu'un » → personnage générique de la bibliothèque, ou doublure ;
   - « voiture » → asset `voiture_citadine`, qui déclare ses points d'interaction (`porte_conducteur`, `siege_conducteur`) ;
   - animations requises : `marcher`, `ouvrir_porte`, `entrer_vehicule`.
   - Les animations absentes sont signalées.
4. **Mise en scène.** Le planificateur place la voiture dans une rue, calcule le trajet du personnage jusqu'à la porte, enchaîne les clips et anime la voiture le long d'une courbe. La durée totale est calée sur la réplique d'Alice.
5. **Caméra.** Plan large de la rue, puis plan serré sur la portière, puis la voiture qui s'éloigne. Le 9:16 utilise des cadrages plus serrés, recentrés sur le sujet.
6. **Résultat.** Des pistes dans la timeline (personnages, objets, caméras, sons, sous-titres) que l'utilisateur peut modifier avant l'export.

Ce que l'IA ne fait pas : inventer une animation « monter dans une voiture » qui n'existe nulle part. Si le clip manque, le studio le signale. Il propose alors de l'importer (depuis Blender ou une bibliothèque libre) ou d'utiliser une version simplifiée : fondu, ou personnage qui disparaît derrière la portière.

---

## 3. Contraintes et hypothèses

| Contrainte | Conséquence technique |
|---|---|
| Gratuit et open source autant que possible | Three.js (MIT), Blender (GPL), glTF (standard ouvert), Piper (MIT), FFmpeg (LGPL/GPL), Node.js. Les services payants restent **optionnels** |
| Ordinateur de puissance inconnue | Je ne connais pas ta configuration. La phase 0 commence par une page de diagnostic qui la mesure. Principe retenu : **l'export ne dépend pas de la puissance**, car il est rendu image par image hors temps réel. Seule la fluidité de l'aperçu en dépend |
| Développement avec Claude Code | Langages et outils très bien maîtrisés par Claude Code (TypeScript, Python, Three.js). Tests automatisés partout, pour que chaque étape soit vérifiable |
| Blender comme outil de modélisation | Le pont Blender est un add-on Python. Blender peut aussi être piloté sans interface (`bpy`, disponible sur PyPI en version 5.3), ce qui permet de **tester l'export automatiquement** |

---

## 4. Architecture logicielle

### 4.1 Principes directeurs

1. **Une seule source de vérité : le document de projet.** Un fichier JSON versionné décrit personnages, assets, scènes, timeline, caméras, sons et sous-titres. Le moteur 3D, l'IA et l'interface lisent ce document. Personne ne modifie la scène 3D « en direct ».
2. **Toute modification passe par une commande.** Exemples : « ajouter un clip », « déplacer la caméra ». L'IA et l'utilisateur émettent les mêmes commandes. On obtient ainsi l'annulation et le rétablissement, l'historique, et la garantie que l'IA ne contourne jamais l'éditeur.
3. **L'IA propose, l'humain dispose.** Le résultat de l'IA arrive comme une proposition (un ensemble de commandes) affichée dans la timeline, que l'on accepte, modifie ou rejette.
4. **Un pipeline en étapes observables.** Texte → événements → assets résolus → mise en scène → timeline → caméras → rendu → montage → export. Chaque étape produit un résultat intermédiaire visible, testable et modifiable.
5. **Des modules indépendants reliés par des schémas.** Chaque module expose une interface typée. Les échanges passent par des structures JSON validées par des schémas. On peut ainsi remplacer un module sans toucher aux autres : par exemple, passer de l'IA à règles à un grand modèle de langage.
6. **Un rendu déterministe.** Une image dépend uniquement du document et de l'instant `t`. C'est déjà le cas dans le prototype. Cette propriété permet l'export image par image et les tests visuels automatiques.

### 4.2 Vue d'ensemble

```text
 ┌──────────────────────────── BLENDER ─────────────────────────────┐
 │  Add-on « Studio » : validation du rig, export .glb + manifeste    │
 └───────────────┬────────────────────────────────────────────────────┘
                 │ dossier « bibliothèque » (fichiers)
 ┌───────────────▼────────────────────────────────────────────────────┐
 │                       SERVICE LOCAL (Node.js)                       │
 │  Surveillance de la bibliothèque · encodage FFmpeg de secours ·     │
 │  passerelle IA (clé API gardée hors du navigateur) · projets        │
 └───────────────┬────────────────────────────────────────────────────┘
                 │ HTTP / WebSocket (localhost uniquement)
 ┌───────────────▼────────────────────────────────────────────────────┐
 │                    APPLICATION STUDIO (navigateur)                   │
 │                                                                      │
 │  Interface (panneaux) ──commandes──▶ DOCUMENT DE PROJET ◀── IA        │
 │                                         │                            │
 │        ┌────────────────┬───────────────┼───────────────┐            │
 │        ▼                ▼               ▼               ▼            │
 │  Moteur de scène   Animation/rigs   Caméras 16:9/9:16   Audio        │
 │        └────────────────┴───────┬───────┴───────────────┘            │
 │                                 ▼                                    │
 │                     Rendu (temps réel / image par image)             │
 │                                 ▼                                    │
 │                       Montage → Export MP4                           │
 └──────────────────────────────────────────────────────────────────────┘
```

**Pourquoi un service local plutôt qu'une application tout-navigateur ?** Le navigateur ne peut ni surveiller un dossier de façon fiable, ni lancer FFmpeg, ni cacher une clé API. L'API File System Access de Chrome et Edge permet de lire un dossier choisi par l'utilisateur. Elle sert de solution de secours sans serveur, mais ne fonctionne pas dans Firefox. Le service local est un petit programme Node.js qui écoute uniquement sur `localhost`. Plus tard, l'ensemble pourra être emballé en application de bureau (Tauri ou Electron, à décider en phase 6).

### 4.3 Les modules

| Module | Responsabilité | Entrées → sorties | Techno | Existant réutilisé |
|---|---|---|---|---|
| **Projet / document** | Schéma du projet, versions, migrations, commandes, annulation | commandes → document | TypeScript, JSON Schema | — |
| **Personnages** | Fiches, bible graphique, doublures procédurales | manifeste → fiche validée | TS | `bible.js`, `personnages.js` |
| **Intégration Blender** | Add-on : vérifications, export glb, manifeste, mode sans interface | .blend → paquet | Python (`bpy`) | — |
| **Armatures et animations** | Squelette de référence, reciblage, mélange de clips, cinématique inverse, visèmes | clips + rig → pose | Three.js (AnimationMixer, SkeletonUtils, CCDIKSolver) | rig facial de `personnages.js` |
| **Bibliothèque d'assets** | Catalogue des personnages, objets, décors et clips ; points d'interaction ; licences | dossier → index | TS + service local | — |
| **Moteur de scène** | Graphe de scène, évaluation à l'instant t, éclairage, effets visuels | document + t → image | Three.js | `stage.js`, `vfx.js` |
| **IA (passerelle)** | Appel à un grand modèle de langage local ou distant, sortie au format imposé, validation | texte → JSON | Ollama ou API Claude (optionnels) | — |
| **Interprétation des dialogues** | Détection des entités, actions, lieux, chronologie, récit rapporté ou présent, coréférence | texte → graphe d'événements | règles + IA | `parser.js` |
| **Génération des actions** | Résolution des assets, liste des manquants, choix des clips | graphe → actions concrètes | TS | `director.js` (verbes) |
| **Mise en scène** | Placements, trajectoires, enchaînement, synchronisation avec les répliques | actions → pistes de timeline | TS | `director.js` |
| **Caméras** | Grammaire des plans, règle des 180°, solution par format, mouvements | pistes + format → caméras | TS | `director.js`, `stage.js` |
| **Audio** | Voix (Piper et navigateur), synchronisation labiale, musique, bruitages, mixage | texte → pistes audio | Web Audio, Piper, Rhubarb Lip Sync | `voix.js` |
| **Montage** | Séquences de plans, transitions, sous-titres, enchaînement des scènes d'un épisode | timeline → liste de montage | TS | sous-titres de `stage.js` |
| **Export** | Rendu image par image, encodage H.264 et AAC, conteneur MP4, préréglages 16:9 et 9:16 | images + audio → .mp4 | WebCodecs + Mediabunny ; FFmpeg en secours | export WebM actuel |
| **Interface** | Panneaux ancrables, vue 3D, timeline, bibliothèques, inspecteurs | — | React + TypeScript + Vite, gestionnaire de panneaux (dockview, à évaluer) | `index.html` |

---

## 5. Choix technologiques

| Besoin | Choix recommandé | Alternatives écartées (pour l'instant) | Raison |
|---|---|---|---|
| Langage | **TypeScript** | JavaScript seul | Le typage évite des classes entières d'erreurs dans un projet qui grossit, et Claude Code le maîtrise très bien |
| Rendu 3D | **Three.js** (r159 aujourd'hui, à mettre à jour vers une version récente) | Babylon.js, Unity, Godot | Déjà en place, gratuit, prend en charge glTF, les squelettes et les morph targets. Babylon.js est une bonne alternative, mais tout migrer coûterait cher sans gain clair. Unity et Godot imposent une autre chaîne et sortent du navigateur |
| Format d'échange avec Blender | **glTF 2.0 binaire (.glb)** | FBX | Standard ouvert (Khronos). L'exporteur officiel de Blender conserve maillage, matériaux PBR, textures, squelette, poids, shape keys (morph targets) et animations |
| Interface | **React + Vite + panneaux ancrables** | Interface faite main | Interface de type logiciel 3D avec panneaux, et écosystème riche |
| Service local | **Node.js** | Python (Flask) | Même langage que l'application, partage des schémas. Python reste utilisé côté Blender |
| IA d'interprétation | **Moteur de règles** (toujours disponible) **+ grand modèle de langage optionnel** à sortie JSON imposée | IA seule | Les règles fonctionnent hors ligne et gratuitement. Le modèle de langage apporte la souplesse, et sa sortie est **validée** puis recalée sur la bibliothèque |
| Modèle de langage local | **Ollama** + modèle de 7 à 8 milliards de paramètres (par exemple Qwen ou Llama, à comparer sur des tests en français) | — | Gratuit et privé. Mais lent sur un ordinateur modeste et plus imprécis : à valider par le diagnostic |
| Modèle de langage distant | **API Claude** (Haiku ou Sonnet selon la difficulté) | — | Meilleure compréhension, mais payant à l'usage (tarifs à vérifier sur la page officielle d'Anthropic) et texte envoyé à un service externe. Strictement optionnel |
| Export MP4 | **WebCodecs (H.264 + AAC) + Mediabunny** pour le conteneur, en rendu image par image | MediaRecorder (actuel) | Images exactes, indépendant de la puissance, MP4 natif. Support H.264 et AAC selon le navigateur et le système : à vérifier au diagnostic |
| Export de secours | **FFmpeg** via le service local | ffmpeg.wasm | Fiable partout, mais demande une installation. ffmpeg.wasm est trop lent pour des épisodes |
| Synchronisation labiale | **Rhubarb Lip Sync** (MIT) à partir de l'audio | Synchronisation sur les lettres (actuelle) | Formes de bouche calculées sur le vrai son |
| Voix | **Piper** (déjà intégré) + voix du navigateur | Services payants | Gratuit et local |
| Rendu final haute qualité (plus tard) | **Reconstruction de la scène dans Blender** (EEVEE ou Cycles) par script | — | Qualité « film », mais rendu lent : piste de R&D (phase 7) |
| Tests | Node test runner ou Vitest, **Playwright** (tests visuels), **bpy** (Blender sans interface) | — | Chaque phase est vérifiée automatiquement |

---

## 6. Formats et conventions (cœur de l'interopérabilité)

### 6.1 Paquet personnage exporté depuis Blender

```text
bibliotheque/personnages/alice/
  alice.glb              maillage, matériaux, textures, squelette, poids, shape keys, clips
  alice.studio.json      manifeste (ci-dessous)
  vignette.png           aperçu pour la bibliothèque
```

```json
{
  "format": "studio-personnage/1",
  "id": "alice",
  "nom": "Alice",
  "source": { "blender": "5.x", "fichier": "alice.blend", "exporte_le": "2026-11-29T10:00:00Z" },
  "squelette": "studio-humanoide/1",
  "hauteur_m": 1.66,
  "unites": "metre",
  "visemes": { "A": "bouche_A", "E": "bouche_E", "O": "bouche_O", "M": "bouche_MBP", "F": "bouche_FV", "repos": "bouche_repos" },
  "expressions": { "joie": "expr_joie", "colere": "expr_colere", "tristesse": "expr_triste", "surprise": "expr_surprise", "peur": "expr_peur" },
  "points_attache": { "main_droite": "DEF-hand.R", "main_gauche": "DEF-hand.L", "tete": "DEF-head" },
  "clips": ["idle", "marcher", "courir", "s_asseoir"],
  "voix": { "genre": "femme", "timbre": "aigue" },
  "licence": "création personnelle",
  "validation": { "conforme": true, "avertissements": [] }
}
```

### 6.2 Squelette de référence et contrôles automatiques

Un **squelette de référence** (`studio-humanoide/1`) fixe la liste et les noms des os qui déforment le maillage. C'est ce qui permet de **réutiliser une même animation sur tous les personnages** (reciblage). Avant d'exporter, l'add-on Blender vérifie notamment :

- échelle appliquée et unités en mètres ;
- personnage debout, face à l'axe attendu, pieds à l'altitude 0 ;
- pose de repos en T ou en A ;
- noms des os conformes et hiérarchie attendue ;
- au plus 4 influences par sommet, poids normalisés ;
- shape keys de visèmes et d'expressions présentes ou signalées ;
- textures dans des tailles raisonnables, matériaux compatibles glTF (Principled BSDF) ;
- nombre de polygones dans le budget du profil de machine.

Avec Rigify (outil de rigging intégré à Blender), il faut exporter uniquement les os de déformation (préfixe `DEF-`) et non les os de contrôle. C'est une difficulté connue que l'add-on devra traiter.

### 6.3 Graphe d'événements (sortie de l'IA)

```json
{
  "format": "studio-evenements/1",
  "source": { "type": "replique", "locuteur": "alice", "texte": "J'ai vu quelqu'un partir en voiture." },
  "mode": "recit_rapporte",
  "lieu": { "categorie": "rue", "herite_de_la_scene": false },
  "entites": [
    { "id": "p1", "type": "personnage", "designation": "quelqu'un", "indefini": true },
    { "id": "v1", "type": "vehicule", "categorie": "voiture" }
  ],
  "evenements": [
    { "id": "e1", "action": "apparaitre", "sujet": "p1" },
    { "id": "e2", "action": "marcher_vers", "sujet": "p1", "cible": "v1#porte_conducteur", "apres": "e1" },
    { "id": "e3", "action": "entrer_vehicule", "sujet": "p1", "objet": "v1", "apres": "e2" },
    { "id": "e4", "action": "demarrer", "sujet": "v1", "apres": "e3" },
    { "id": "e5", "action": "sortir_du_champ", "sujet": "v1", "apres": "e4" }
  ],
  "synchronisation": { "pendant": "replique" },
  "confiance": 0.86
}
```

**Règles :**
- l'IA ne peut utiliser que des actions du **catalogue d'actions** du studio, transmis dans sa consigne ;
- la sortie est validée par un schéma, et toute sortie invalide est rejetée puis corrigée par les règles ;
- une confiance faible déclenche une demande de confirmation dans l'interface.

Pour le deuxième exemple (*« Soudain, un homme est entré dans la pièce et a sorti une arme »*) : `entrer` (par la porte du décor), puis `sortir_objet` (l'objet catégorie `arme` est attaché à l'os de la main), suivis d'un **plan serré** et d'un **changement de rythme** (« soudain » donne un montage plus rapide).

Note : pour la diffusion sur TikTok ou YouTube, les règles de ces plateformes sur la représentation des armes peuvent restreindre la diffusion. Je ne les connais pas en détail : il faudra les vérifier avant publication.

### 6.4 Points d'interaction des objets

Chaque objet de la bibliothèque déclare **ce qu'on peut faire avec**, et **où** :

```json
{ "id": "voiture_citadine", "categorie": "voiture",
  "points_interaction": { "porte_conducteur": { "position": [0.9, 0, 0.4], "action": "entrer_vehicule", "pivot_porte": "porte_avant_g" },
                          "siege_conducteur": { "position": [0.4, 0.5, 0.2] } },
  "animations": { "demarrer": "proc:vibration+phares", "rouler": "proc:trajectoire" } }
```

C'est ce qui permet au planificateur de chorégraphier « monter dans la voiture » sans intelligence magique : il connaît l'endroit, le clip et la porte à faire pivoter.

### 6.5 Double format 16:9 et 9:16

Une scène contient des **intentions de cadrage** (« gros plan sur Bruno », « plan à deux », « suivre la voiture »), pas des positions de caméra figées. Le module caméra calcule une solution pour chaque format :
- en 9:16, focale plus serrée, sujet centré, plans à deux transformés en champ/contrechamp, mouvements verticaux privilégiés ;
- sous-titres plus grands, centrés, hors des zones masquées par l'interface de TikTok (valeurs exactes à vérifier).

Une correction manuelle peut être enregistrée **par format** : on corrige le 9:16 sans abîmer le 16:9.

---

## 7. Difficultés techniques et risques

| # | Difficulté | Niveau | Atténuation |
|---|---|---|---|
| 1 | Compréhension fiable d'un texte libre : ambiguïtés, pronoms, sous-entendus, récit rapporté ou action présente | Élevé | Vocabulaire d'actions fermé, sortie JSON validée, confiance affichée, validation humaine, corpus de phrases de test |
| 2 | Animation d'interactions (monter en voiture, s'asseoir, prendre un objet) | Élevé | Points d'interaction sur les objets, clips dédiés, cinématique inverse pour ajuster les mains et les pieds, version simplifiée si un clip manque |
| 3 | Reciblage d'animations entre corps aux proportions cartoon très différentes (grosse tête, bras courts) | Moyen à élevé | Squelette de référence strict, corrections par personnage, tests visuels |
| 4 | Rigging « automatique » | Élevé | Viser le rigging **assisté** (Rigify + validateur), pas une automatisation totale. Les outils d'auto-rig en ligne (par exemple Mixamo) existent, mais leurs conditions et leur disponibilité sont à vérifier |
| 5 | Rigify et export glTF (os de contrôle non exportables) | Moyen | L'add-on exporte uniquement les os de déformation, test automatisé avec `bpy` |
| 6 | Encodage H.264 et AAC dans le navigateur selon l'appareil | Moyen | Détection au diagnostic, secours FFmpeg via le service local |
| 7 | Performances sur un ordinateur modeste (personnages riggés, ombres, effets) | Moyen | Profils de qualité, aperçu en basse résolution, export hors temps réel |
| 8 | Animation générée par IA (text-to-motion) | Recherche | Hors périmètre initial. Les modèles de recherche existants demandent en général une carte graphique puissante et ont des licences variables |
| 9 | Création automatique d'assets 3D manquants | Recherche | Signalement, doublure, import depuis des bibliothèques libres (CC0) ou Blender |
| 10 | Licences des assets et des animations importés | Moyen | Champ `licence` et `source` obligatoire dans la bibliothèque, affiché à l'export |
| 11 | Dette technique du prototype | Moyen | Migration progressive (phase 0) avec les mêmes tests avant et après |

---

## 8. Ce qui est gratuit et ce qui ne l'est pas

| Élément | Gratuit ? | Remarque |
|---|---|---|
| Blender, Three.js, Node.js, React, Vite, Piper, Rhubarb, FFmpeg, Playwright | Oui | Open source |
| Bibliothèques d'assets CC0 (par exemple Poly Haven, Kenney, Quaternius) | Oui | Licences à enregistrer dans la bibliothèque |
| Modèle de langage local (Ollama) | Oui | Coût : la puissance de ton ordinateur |
| API Claude pour l'interprétation | **Non**, payant à l'usage | Optionnel. Tarifs à vérifier sur la page officielle |
| Claude Code | Selon ton abonnement Anthropic | Déjà utilisé |
| Auto-rig en ligne (Mixamo, AccuRIG…) | Gratuits à ma connaissance, avec compte | Conditions d'utilisation à vérifier avant usage |
| Hébergement | Non nécessaire | Tout tourne sur ton ordinateur |

---

## 9. Ton ordinateur : ce qu'il faut mesurer

Je ne connais pas ta configuration et je ne vais pas la deviner. La **phase 0** livre une page de diagnostic qui mesure dans ton navigateur :
- processeur (cœurs) et mémoire (approximative) ;
- carte graphique ;
- WebGL 2, WebGPU, textures flottantes ;
- encodeurs H.264 et AAC disponibles (WebCodecs) ;
- fluidité d'une scène de test avec 1, 3 et 6 personnages riggés.

Elle en déduit un **profil** : modeste, standard ou confortable. Ce profil règle la qualité de l'aperçu et dit si un modèle de langage local est envisageable.

Repères indicatifs (estimations, à confirmer par le diagnostic) :

| Usage | Ordinateur modeste (8 Go de RAM, graphique intégré) | Ordinateur confortable (16 Go et plus, carte graphique dédiée) |
|---|---|---|
| Aperçu 3D du studio | Possible en qualité réduite | Fluide avec effets |
| Export MP4 1080p | Possible, plus lent (hors temps réel) | Rapide |
| Blender (modélisation cartoon) | Possible | Confortable |
| Modèle de langage local de 7 à 8 milliards de paramètres | Probablement trop lent ou impossible | Envisageable |

---

## 10. Feuille de route

Légende de faisabilité : **[R]** réalisable dès maintenant · **[E]** réalisable avec prototypage et effort · **[RD]** recherche et développement.
Taille relative (estimation) : S < M < L < XL.

### Phase 0 — Fondations [R] · taille M
**Objectifs :** mesurer la machine, donner au code une structure professionnelle, sans perdre ce qui marche.
- Page de **diagnostic** et profils de qualité. **Fait** : `diagnostic.html` et `src/diagnostic.js`, testés (voir le README).
- Passage en **TypeScript**, découpage en paquets (`noyau`, `scene`, `ia`, `export`, `interface`, `blender`). **Fait**, avec un changement d'outil décidé pendant la phase 0 : **esbuild** au lieu de Vite. esbuild produit un script classique unique (`dist/studio.js`) qui fonctionne en double-cliquant sur `index.html`, sans serveur. Vite ne sera ajouté que si l'interface React de la phase 2 le justifie. Les modules hérités sont devenus des modules ES. Ils passeront en TypeScript strict un par un, au fil des phases qui les touchent.
- **Schéma du document de projet** (version 1), système de **commandes** avec annulation et rétablissement. **Fait** : `src/noyau/projet.ts` et `src/noyau/commandes.ts`, 10 tests, intégrés à l'interface (Annuler, Rétablir, Nouveau, Ouvrir, Enregistrer le projet).
- Portage du prototype actuel sur cette base : mêmes fonctionnalités, mêmes tests. **Fait** : les 24 tests d'origine passent, et le rendu est identique au pixel près avant et après la migration (comparaison automatique sur deux plans).
- Mise en place des tests : unitaires (`npm test`, 34 tests), de bout en bout (`npm run test:e2e`, 14 contrôles dans Chromium). **Fait**. Il n'y a pas encore d'exécution automatique sur GitHub : elle est à ajouter si tu le souhaites.

**Critère de fin :** les 21 tests actuels passent sur la nouvelle base, le diagnostic tourne sur ton ordinateur, l'exemple « La Rumeur du boulanger » s'affiche à l'identique.

### Phase 1 — Pont Blender → studio [R] · taille L
**Objectifs :** créer un personnage dans Blender et l'utiliser dans le studio sans manipulation.
- **Add-on Blender** : panneau « Studio », vérifications (6.2), export `.glb` + manifeste + vignette, mode sans interface (`blender -b`).
- **Bibliothèque** : surveillance du dossier, index, vignettes, erreurs lisibles.
- **Chargement glTF** : squelettes, poids, morph targets, clips (AnimationMixer).
- **Squelette de référence**, reciblage, raccordement des visèmes et expressions au contrôleur facial existant.
- Personnage de test de référence (CC0 ou créé pour l'occasion).

**Critère de fin :** un test automatique ouvre un `.blend` avec `bpy`, l'exporte, le studio le charge, joue un clip et affiche une expression. Le test vérifie la géométrie, le nombre d'os, les poids et les shape keys.

**Bilan de la phase 1 (terminée).** Le critère de fin est atteint, vérifié automatiquement avec Blender 5.2.3 (module `bpy`).

Côté Blender, un personnage est créé par script, vérifié puis exporté. Son réimport retrouve :
- 17 os ;
- des poids sur 100 % des sommets ;
- les shape keys ;
- le clip ;
- la texture.

L'extension s'installe, s'active, et ses boutons fonctionnent.

Côté studio, le même fichier est chargé et reciblé. 8 tests vérifient :
- les bras de la pose T qui retombent au repos ;
- le salut, le bras pointé vers l'avant, la pose assise ;
- les expressions par shape keys ;
- les matériaux 100 % toon ;
- les instances indépendantes.

Un test de bout en bout couvre l'import, l'ajout au scénario, la scène et la planche validée. Au total : 12 tests Python, 48 tests JavaScript, 23 contrôles de bout en bout.

Reste à faire :
- jouer les actions exportées ;
- animer les doigts et les os des yeux ;
- tester de vrais fichiers Rigify et Mixamo.

### Phase 2 — Document de scène, timeline et interface pro [R] · taille XL
**Objectifs :** passer d'un plan recalculé à chaque génération à une **scène éditable**.
- Interface en panneaux :
  - vue 3D ;
  - bibliothèques de personnages, de décors et d'objets ;
  - dialogues ;
  - **timeline** multipiste ;
  - caméras ;
  - aperçu ;
  - gestionnaire de scènes ;
  - import et export.
- Le réalisateur actuel devient un **générateur de propositions** dans la timeline.
- Manipulations directes : déplacer un personnage, changer un plan, couper un clip.

**Critère de fin :** une scène générée, modifiée à la main, enregistrée puis rouverte, est identique, et l'annulation fonctionne sur chaque type de modification.

**Bilan de la phase 2, étape 1 (terminée le 2026-11-29).** Le critère de fin est atteint pour les retouches livrées, vérifié par le test de bout en bout (`tests/e2e/fumee.cjs`) : 7 types de modification (plan imposé, durée saisie, coupe, durée glissée dans la timeline, décor, éclairage, position au sol), annulation une à une 7/7, projet enregistré puis rouvert identique, retour à l'automatique.
- Document **version 2** : champ `retouches` (`temps` par clé stable tirée du contenu, `scenes` par numéro d'ordre), migration automatique des fichiers v1.
- Le réalisateur automatique est devenu un **générateur de propositions** : `construirePlan(scenario, { retouches })` applique les corrections ; sans retouche, le plan est strictement identique (test unitaire).
- Interface : timeline multipiste (scènes, caméra, une piste par personnage, lumière, 3 zooms), inspecteur du plan sélectionné, gestionnaire de scènes avec plan au sol.
- Choix techniques : pas de React ni de Vite (le DOM direct suffit, l'ouverture par double-clic est conservée) ; modules d'interface en JavaScript (`src/interface/`), logique du document en TypeScript strict.

**Reste à faire pour clore toute la phase 2 :** bibliothèques de décors et d'objets (aucun objet n'existe encore) ; déplacer ou réordonner une réplique ou une action dans la timeline ; retoucher les déplacements en cours de scène ; manipulation directe dans la vue 3D ; cadrages retouchés séparément en 16:9 et 9:16 (aujourd'hui, une retouche vaut pour les deux formats, adaptée automatiquement).

### Phase 3 — Double format et export MP4 [R / E] · taille L
- **Solveur de caméra par format** (16:9 et 9:16) à partir des intentions de cadrage, avec corrections par format.
- Sous-titres adaptés à TikTok, zones de sécurité, transitions courtes.
- **Rendu image par image** puis encodage H.264 et AAC (WebCodecs + Mediabunny), conteneur MP4 1080 × 1920 et 1920 × 1080. Secours FFmpeg.

**Critère de fin :** la même scène exportée dans les deux formats. Un contrôle automatique avec `ffprobe` vérifie le codec H.264, la résolution 1080 × 1920, la durée exacte et la présence de l'audio.

### Phase 4 — IA d'interprétation v1 [E] · taille L
- **Catalogue d'actions** (actions, paramètres, clips requis) et schéma du graphe d'événements.
- Moteur de règles amélioré :
  - chronologie (« puis », « soudain ») ;
  - **récit rapporté ou action présente** ;
  - coréférence simple (« il », « elle ») ;
  - lieux, objets.
- Passerelle de modèle de langage **optionnelle** : Ollama ou API Claude, sortie au schéma imposé, validation, repli sur les règles.
- **Rapport des manquants** et doublures, propositions d'import.
- Banc d'essai : un corpus de phrases avec leurs graphes attendus, et un taux de réussite mesuré pour comparer règles et modèles.

**Critère de fin :** les deux exemples de ta demande (voiture, homme armé) produisent une scène animée visible, avec la liste exacte des éléments manquants. Le taux de réussite du corpus est publié.

### Phase 5 — Mise en scène avancée et interactions [E] · taille XL
- Points d'interaction : portes, véhicules, sièges, objets tenus (attachés aux os des mains).
- Cinématique inverse (mains sur une poignée, pieds au sol), trajectoires évitant les obstacles, véhicules sur courbes.
- Plans d'illustration (flashbacks) pour les récits rapportés.

**Critère de fin :** « monter dans une voiture et partir » joué sans traverser la carrosserie, vérifié par des tests visuels de référence.

### Phase 6 — Production de séries [E] · taille L
- Projets multi-épisodes, continuité (mêmes personnages, décors et costumes), montage de plusieurs scènes.
- Audio : synchronisation labiale **Rhubarb** sur les voix Piper, musique et bruitages CC0, mixage.
- Application de bureau (Tauri ou Electron, choix argumenté à ce moment-là).

### Phase 7 — Recherche et développement [RD]
- Génération d'animations par IA (text-to-motion), si un modèle libre adapté et une machine suffisante sont disponibles.
- Assistance à la création d'assets manquants.
- Rigging davantage automatisé.
- **Rendu final dans Blender** (reconstruction de la scène par script, rendu EEVEE ou Cycles) pour une qualité « film ».

### Dépendances

```text
Phase 0 ──▶ Phase 1 ──┐
   │                  ├──▶ Phase 4 ──▶ Phase 5 ──▶ Phase 6 ──▶ Phase 7
   └──────▶ Phase 2 ──┤
                      └──▶ Phase 3 ───────────────────▲
```

- La phase 1 (assets Blender) et la phase 2 (document et timeline) peuvent avancer en parallèle après la phase 0.
- La phase 3 (formats et export) a besoin de la phase 2 (scène éditable et caméras par intention).
- La phase 4 (IA) a besoin des phases 1 et 2 : il faut une bibliothèque et une timeline à piloter.
- La phase 5 a besoin de la phase 4 (graphe d'événements) et de la phase 1 (clips et rigs).

---

## 11. Méthode de travail et qualité

Pour chaque phase, dans cet ordre :
1. objectifs et critère de fin écrits **avant** de coder ;
2. liste des fichiers à créer ou modifier ;
3. développement par petites étapes, chacune livrée avec ses tests ;
4. tests unitaires, tests Blender sans interface (`bpy`), tests visuels (Playwright), contrôles d'export (`ffprobe`) ;
5. correction des écarts, puis compte rendu honnête : ce qui marche, ce qui est seulement partiellement testé, ce qui ne l'est pas ;
6. documentation (README de chaque module, journal des décisions d'architecture).

Rien n'est annoncé comme fonctionnel sans test. Ce qui ne peut pas être testé dans mon environnement est signalé comme tel, par exemple un service bloqué par le réseau ou une performance qui dépend de ta machine.

---

## 12. Décisions à prendre avec toi

| Question | Pourquoi elle compte | Recommandation |
|---|---|---|
| Quelle est ta configuration (processeur, mémoire, carte graphique, système, navigateur) ? | Choix du profil de qualité et de l'IA locale ou distante | Lancer le diagnostic de la phase 0 |
| Quelle version de Blender utilises-tu ? | Compatibilité de l'add-on | Blender 4.x ou 5.x récent |
| Priorité de départ : séries 16:9 ou vidéos TikTok ? | Ordre des phases 2 et 3 | Fondations communes d'abord, puis la priorité de ton choix |
| Budget pour une IA distante (API Claude) ? | Qualité de compréhension des textes libres | Commencer gratuitement (règles + modèle local si ta machine le permet), décider sur la base du banc d'essai de la phase 4 |
| Application web avec service local, ou application de bureau dès le départ ? | Complexité et installation | Web + service local d'abord, application de bureau en phase 6 |

---

## 13. Références (non consultées pendant cette étude)

Je n'avais pas d'accès web pendant la rédaction. Les références ci-dessous sont des documentations officielles que je connais. Elles sont à consulter pour confirmer les détails, notamment les versions, les codecs pris en charge et les conditions d'utilisation.

- Spécification glTF 2.0 — Khronos Group : https://registry.khronos.org/glTF/
- Exporteur glTF de Blender — manuel officiel : https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html
- Module Python de Blender `bpy` — PyPI : https://pypi.org/project/bpy/ (version 5.3.0 constatée pendant l'étude)
- Rigify — manuel Blender : https://docs.blender.org/manual/en/latest/addons/rigging/rigify/
- Three.js — GLTFLoader, AnimationMixer, SkeletonUtils : https://threejs.org/docs/
- WebCodecs — MDN : https://developer.mozilla.org/docs/Web/API/WebCodecs_API
- Mediabunny (conteneurs MP4 et WebM dans le navigateur) : https://mediabunny.dev (version npm 1.66.5 constatée pendant l'étude)
- Piper (voix neuronales) : https://github.com/rhasspy/piper
- Rhubarb Lip Sync : https://github.com/DanielSWolf/rhubarb-lip-sync
- Ollama : https://ollama.com
- API Claude, documentation et tarifs : https://docs.anthropic.com
