# Studio 3D — du scénario à la séquence

Logiciel web qui transforme un scénario écrit en séquences 3D jouables et exportables : décors, personnages animés, dialogues sous-titrés (et voix de synthèse en aperçu), éclairages, découpage caméra et rendu vidéo.

![Aperçu d'un plan à deux généré automatiquement](apercu.png)

> Évolution prévue vers un studio d'animation 3D intelligent (import Blender, IA de mise en scène, 16:9 et 9:16, export MP4) : voir l'[étude technique et la feuille de route](docs/ETUDE-TECHNIQUE.md).

## Lancer

Ouvre `studio-3d/index.html` dans un navigateur récent (Chrome, Edge, Firefox). Aucun serveur, aucune installation, aucune connexion : la page charge `dist/studio.js`, un script unique déjà compilé qui contient Three.js.

## Développer

Le code source est dans `src/`, organisé par module :

| Dossier | Contenu |
|---|---|
| `src/noyau/` | Fichier de projet versionné et commandes avec annulation (TypeScript strict) |
| `src/scenario/` | Analyse du scénario, réalisation automatique, exemple |
| `src/personnages/` | Bible graphique, personnages cartoon, planches de validation |
| `src/scene/` | Plateau 3D et post-production |
| `src/audio/` | Voix |
| `src/outils/` | Diagnostic de la machine |
| `src/bibliotheque/` | Bibliothèque des personnages Blender (dossier surveillé, manifeste) |
| `blender/` | Extension Blender (Python) : vérification et export des personnages |
| `src/interface/` | Timeline multipiste, inspecteur de plan, gestionnaire de scènes et plan au sol (phase 2) |
| `src/app/` | Interface du studio |

Il faut [Node.js](https://nodejs.org) (gratuit). Dans `studio-3d/` :

```bash
npm install          # une seule fois
npm run build        # recompile dist/ après chaque modification de src/
npm run watch        # recompile automatiquement pendant le développement
npm run verifier     # vérification TypeScript, tests, compilation
npm run test:e2e     # test de bout en bout dans Chromium (Playwright requis)
```

Le dossier `dist/` est versionné : le studio reste utilisable par un simple double-clic, sans rien installer. Les modules hérités du prototype sont des modules ES en JavaScript. Ils passeront en TypeScript strict un par un. Le nouveau code est écrit directement en TypeScript strict.

## Projets

Un projet (`.studio.json`) contient le scénario et les réglages. Il est versionné : un fichier ancien est migré automatiquement à l'ouverture. Chaque modification passe par une commande, ce qui permet de l'annuler (↶, `Ctrl + Z`) et de la rétablir (↷, `Ctrl + Y`). Le projet en cours est enregistré automatiquement dans le navigateur. « Enregistrer le projet » le télécharge, « Ouvrir… » accepte un projet `.studio.json` ou un scénario `.txt`.

## Dix histoires prêtes à jouer

Panneau Scénario → **Histoires prêtes à jouer** → **Charger l'histoire** (annulable avec `Ctrl + Z`). Toutes mettent en scène la troupe d'origine du studio : **Alice, Bruno et Chloé**, personnages cartoon conformes à la bible graphique.

1. **La Rumeur du boulanger** — Une rumeur enfle sur la place du village ; Bruno et Chloé décident de vérifier les faits.
2. **Le Chat de Madame Pruneau** — Le chat de la voisine a disparu : course-poursuite sur la place, jusqu'à la fontaine.
3. **La Panne de courant** — Un soir d'orage, la lumière s'éteint chez Alice : chacun croit entendre un fantôme.
4. **Le Concours de danse** — Soirée néon au café : Chloé s'est inscrite au concours, Bruno refuse de danser… pour l'instant.
5. **Perdus dans la forêt** — Une randonnée tourne mal au crépuscule ; Chloé retrouve le chemin grâce à un arbre marqué.
6. **L'Entretien d'embauche** — Alice passe un entretien… et découvre que le recruteur est Bruno, son voisin bavard.
7. **Sous la pluie** — Un soir de pluie, Bruno attend sous le lampadaire ; Alice arrive avec une nouvelle qui change tout.
8. **La Lettre anonyme** — Une lettre mystérieuse au café met Chloé sur une piste… qui mène droit à Bruno.
9. **La Fête du village** — Le jour de la fête, tout va de travers… jusqu'au feu d'artifice sur la place.
10. **Le Défi de la course** — Bruno parie qu'il bat Chloé à la course autour de la place : la revanche ne tourne pas comme prévu.

**Action réalisable** : chaque ligne d'action de chaque histoire utilise un verbe que le moteur joue (entrer, sortir, courir, marcher vers un personnage ou un repère du décor, s'asseoir, se lever, saluer, pointer, hocher ou secouer la tête, croiser les bras, se retourner, sursauter, rire, pleurer, réfléchir, danser, regarder, chuchoter), avec un personnage nommé. `tests/histoires.test.js` le vérifie : aucune action ignorée, aucun avertissement, les six décors utilisés, et les 19 actions du répertoire au total. Les histoires servent aussi de modèles pour écrire les vôtres.

## Timeline et retouches du réalisateur (phase 2)

Le réalisateur automatique **propose** un plan de tournage ; tu le corriges à la main, sans toucher au scénario :

| Où | Ce que tu peux faire |
|---|---|
| **Timeline** | Pistes Scènes, Caméra, une piste par personnage (répliques, actions, déplacements), Lumière. Clique un plan pour le sélectionner ; **glisse son bord droit** pour changer sa durée. Trois niveaux de zoom. |
| **Plan sélectionné** | Type de plan (large, à deux, champ/contrechamp, moyen, gros plan, plongée, contre-plongée, travelling), sujet, second personnage, durée exacte, **coupe** à la tête de lecture (la suite du plan passe sur un second cadrage), retour à l'automatique. |
| **Scènes** | Décor et lumière de chaque scène (ou automatique), **plan au sol** : glisse un personnage pour choisir sa place de départ. |

Les retouches sont enregistrées dans le projet (`.studio.json` version 2, champ `retouches`), annulables une par une et signalées (pointillés jaunes, ✎ dans le découpage). Elles sont repérées par le **contenu** du plan, pas par son numéro de ligne : ajouter une réplique ailleurs ne les déplace pas. Si tu réécris une réplique retouchée, sa retouche est conservée mais signalée comme sans effet dans « Analyse ». « Tout remettre en automatique » efface toutes les retouches (annulable aussi).

Une réplique ne peut pas devenir plus courte que sa voix neuronale. Les personnages qui entrent en cours de scène ne se placent pas sur le plan au sol : leur trajet vient de l'action « entre ».

## Chaîne de fabrication

```text
texte du scénario
  → parser.js     analyse : titre, personnages, scènes, répliques, actions, directives
  → director.js   réalisation automatique : durées, placements, déplacements, gestes,
                  postures, découpage caméra, éclairages  →  « plan de tournage » (JSON)
  → stage.js      plateau 3D : évalue le plan à l'instant t (décor, animation, lumière,
                  météo, caméra) puis compose l'image (sous-titres, cartons, fondus)
  → rig-importe.ts personnages Blender : reciblage, formes du visage, cartoon
  → bible.js      bible graphique : normalise et contrôle chaque personnage (cartoon obligatoire)
  → personnages.js modélisation cartoon, rig facial, mains, squash and stretch
  → voix.js       voix homme / femme : navigateur ou Piper, intonation par émotion, piste audio
  → atelier.js    planches de validation des personnages
  → vfx.js        post-production HDR : bloom, flares, rayons, profondeur de champ, étalonnage
  → app.js        interface : lecture, frise, découpage, voix, exports
```

Le plan de tournage est entièrement déterministe : chaque image ne dépend que de l'instant `t`. On peut donc sauter n'importe où dans la séquence, et l'export reproduit exactement l'aperçu.

## Écrire un scénario

```text
TITRE: La Rumeur du boulanger
PERSONNAGE: ALICE | couleur=#d1495b | taille=1.66 | cheveux=#3b2418 | voix=aigue

SCÈNE 1 — EXT. PLACE DU VILLAGE — AUBE
AMBIANCE: brouillard
ALICE: (inquiète) Tu as entendu ?
[Bruno marche vers Alice.]
CAMÉRA: gros plan BRUNO
BRUNO: (surpris) Encore ?
LUMIÈRE: orage
```

| Élément | Effet |
|---|---|
| `SCÈNE n — INT./EXT. LIEU — MOMENT` | Nouveau décor. Le lieu choisit le décor (place, rue, forêt, salon, café, bureau), INT/EXT et le moment (jour, aube, soir, nuit) choisissent l'éclairage. |
| `PERSONNAGE: NOM \| genre=homme ou femme \| couleur=… \| taille=… \| age=… \| silhouette=… \| coiffure=… \| accessoire=…` | Fiche de personnage. Âges : enfant, ado, adulte, senior. Silhouettes : equilibree, fine, ronde, costaud, grande. Coiffures : courte, herissee, couettes, chignon, longue, frange, bouclee, chauve. Accessoires : lunettes, chapeau, casquette, echarpe, tablier, cravate, noeud. Autres attributs : `cheveux`, `peau`, `iris`, `accent`, `voix`, `stylisation` (modere, marque, extreme). |
| `NOM: (indication) réplique` | Dialogue. L'indication fixe l'émotion jouée : colère, peur, inquiétude, tristesse, joie, surprise, chuchote, ironie, calme. Le format classique (nom seul sur une ligne, réplique dessous) est aussi accepté. |
| `[action]` | Verbes reconnus : entre, sort, marche/va/rejoint, court, s'assoit, se lève, salue, pointe, hoche la tête, secoue la tête, croise les bras, se retourne, sursaute, rit, pleure, réfléchit, danse, regarde, chuchote. Destinations : un personnage ou un repère du décor (porte, banc, table, fontaine, comptoir, gauche, droite, centre, fond…). |
| `CAMÉRA:` | Impose le cadrage du plan suivant : large, plan moyen, plan à deux, amorce, gros plan, plongée, contre-plongée, travelling. |
| `LUMIÈRE:` | jour, aube, crépuscule, nuit, intérieur, tamisée, néon, orage (avec éclairs). Avant la première ligne de la scène, elle remplace l'éclairage par défaut ; ensuite, elle produit un fondu lumineux. |
| `AMBIANCE:` | pluie, neige, brouillard. |
| `DÉCOR:` | Force un décor. |
| `PAUSE: 2` | Plan muet de 2 s. |

Sans directive, le réalisateur choisit seul : plan d'ensemble à l'ouverture de chaque scène, plan à deux au premier échange, champ/contrechamp en amorce ensuite, gros plan pour les répliques longues, tristes ou chuchotées, contre-plongée pour la colère, travelling pour les déplacements, plan de réaction au milieu des longues répliques, avec la règle des 180° respectée.

## Rendu cinématographique (VFX)

L'image passe par une post-production en temps réel (`src/vfx.js`), désactivable avec la case « Post-production cinéma (VFX) » :

| Effet | Rôle |
|---|---|
| Rendu HDR + tone mapping ACES | Hautes lumières qui saturent en douceur, comme sur pellicule. |
| Bloom sur 3 niveaux | Halo autour des lampes, fenêtres, éclairs et reflets. |
| Flare anamorphique | Traînées horizontales bleutées sur les sources très lumineuses. |
| Rayons crépusculaires | Faisceaux de lumière quand le soleil est dans le champ (aube, crépuscule). |
| Profondeur de champ | Arrière-plan flou sur les plans serrés, avec bascule de point en champ/contrechamp. |
| Étalonnage par ambiance | Contraste, saturation, ombres bleutées et hautes lumières chaudes, selon la lumière et l'émotion. |
| Vignettage, grain, aberration chromatique | Texture d'objectif et de pellicule. |

Sur le plateau :
- ciel en dégradé avec halo solaire, étoiles la nuit, cônes de lumière volumétriques sous les lampes ;
- pluie en traits, sol mouillé et brillant, neige, nappes de brume, poussière en suspension ;
- éclairage « trois points » qui suit chaque plan : lumière principale de trois quarts et contre-jour qui détache la silhouette.

## Personnages et décors cartoon 3D

Tout le plateau est en cartoon : les personnages comme les décors utilisent un ombrage en aplats (toon shading) et des contours encrés. Les arbres sont en boules et les volumes arrondis.

Chaque personnage suit la **[bible graphique](BIBLE-GRAPHIQUE.md)** du studio (`src/bible.js`). Elle fixe les proportions selon l'âge et la silhouette, les formes dominantes, les palettes, les matériaux, les coiffures, les accessoires et les niveaux de stylisation. Avant chaque création, la bible normalise le personnage et vérifie sa conformité. Après la construction, un audit contrôle que 100 % du corps est cartoon.

Le module `src/personnages.js` construit le corps entier : tête, visage, cou, torse, bras, mains à trois doigts et un pouce, jambes, chaussures, vêtements, cheveux et accessoires. Il fournit aussi le rig :
- sourcils et paupières articulés, regard, pupilles ;
- bouche déformable par blend shapes ;
- joues, doigts ;
- squash and stretch et éléments souples pour le follow-through.

Le bouton **Planches personnages** produit la planche de validation de chaque personnage : face, profil, trois-quarts, dos, corps complet, expressions, éclairage cinéma et contrôle de conformité. La planche s'exporte en PNG.


Mise en scène :
- **visages** : sourcils et bouche expressifs selon l'émotion, reflets dans les yeux, synchronisation labiale calée sur les lettres de la réplique ;
- **écoute** : l'interlocuteur réagit (hochements, expression en écho) et les longues répliques sont coupées par un plan de réaction ;
- **corps** : report du poids d'une jambe sur l'autre, rotation des hanches et des épaules à la marche ;
- **caméra selon l'émotion** : caméra à l'épaule nerveuse pour la colère, effet « Vertigo » (travelling compensé) pour la peur, zoom éclair pour la surprise, profondeur de champ plus courte pour la tristesse et les chuchotements ;
- **montage** : ouverture sur plan de grue avec titre en surimpression, incrustation du lieu à chaque scène, format 2.39:1 par défaut, plan final de grue sur le carton « FIN ».

## Voix des personnages

Chaque personnage a une voix d'homme ou de femme, déclarée avec `genre=homme` ou `genre=femme` dans sa ligne `PERSONNAGE:`. Le timbre (`voix=grave` ou `voix=aigue`) et l'âge ajustent la hauteur et le débit. L'émotion de chaque réplique règle l'intonation : la tristesse ralentit et baisse la voix, la peur accélère et la monte, le chuchotement baisse le volume, etc. Deux moteurs sont disponibles, au choix dans le menu « Voix » :

| Moteur | Qualité | Dans la vidéo exportée | Contraintes |
|---|---|---|---|
| **Voix du navigateur** | Dépend de l'appareil : très naturelle sur Microsoft Edge (voix « Online (Natural) »), correcte sur Chrome et macOS | Non, aperçu seulement | Aucune. Le studio choisit la voix la plus naturelle du bon genre, différente pour chaque personnage tant que l'appareil en propose assez |
| **Voix neuronales (Piper)** | Voix de synthèse neuronales, calculées sur l'ordinateur : femmes Siwis et Jessica, hommes Tom, Pierre et Gilles | **Oui**, mixées et synchronisées | Le bouton « Préparer les voix » télécharge d'abord les modèles depuis Hugging Face (plusieurs dizaines de Mo par voix) et les bibliothèques ONNX Runtime et espeak-ng depuis cdnjs et jsDelivr. Les modèles restent ensuite en cache dans le navigateur |

Avec Piper, la durée de chaque réplique s'aligne sur la durée réelle de la voix, et l'image suit l'horloge audio : les lèvres et le son ne se décalent pas.

## Personnages créés dans Blender

L'extension Blender (`blender/`) vérifie et exporte un personnage :
- **vérification** : squelette, poids, formes du visage, matériaux, proportions cartoon ;
- **export** : fichier `.glb` et son manifeste `.studio.json`.

Le panneau **Bibliothèque Blender** du studio les charge :
- en relisant automatiquement le dossier de la bibliothèque (Chrome, Edge) ;
- ou par import de fichiers.

Le personnage importé :
- est converti en cartoon : matériaux toon, contours qui suivent le squelette ;
- est **reciblé** sur les gestes du studio, quelle que soit sa pose de repos (T, A, bras le long du corps) ;
- parle et exprime ses émotions par ses shape keys ;
- passe par les planches de validation.

Guide complet : [`blender/README.md`](blender/README.md).

Le dossier `bibliotheque/` reçoit les personnages exportés (il est vide pour l'instant). Dans le studio, choisis-le avec « Choisir le dossier… », ou importe les deux fichiers d'un personnage.

## Vidéos TikTok et Shorts (9:16)

Le menu **Format** passe la même scène en vertical, sans rien reconstruire :
- **Cadrage adapté** (`src/scene/cadrage.ts`) :
  - pendant un dialogue, le plan à deux devient un champ/contrechamp en amorce ;
  - les plans larges élargissent la focale (62° au plus), puis reculent la caméra pour garder 72 à 85 % du champ du 16:9 ;
  - les plans serrés gardent leur focale.
- **Sous-titres façon TikTok** (`src/montage/sous-titres.ts`) : morceaux de 2 à 4 mots en gros caractères gras avec contour, et le mot prononcé en jaune. Ils sont placés aux deux tiers de la hauteur, hors du bas et de la droite de l'écran, que l'interface de TikTok recouvre. Les dimensions exactes de ces zones varient selon l'appareil.
- **Habillage :** titre sur plusieurs lignes, lieu sous la barre d'onglets, pas de bandes cinéma.

Chaque changement de format est une commande : on l'annule en une étape.

## Exports

- **Vidéo MP4** (`src/export/mp4.ts`) : H.264 en **1080 × 1920** (9:16) ou **1920 × 1080** (16:9), 30 images/s, rendu **image par image**. La vidéo a toujours la bonne durée et toutes ses images, quelle que soit la puissance de l'ordinateur ; seul le temps d'export varie. Le son des voix neuronales est mixé hors temps réel et placé à l'image près : AAC si le navigateur sait l'encoder, sinon Opus. L'assemblage du fichier MP4 est fait par [Mediabunny](https://mediabunny.dev) (MPL-2.0). Un bouton permet d'annuler l'export.
- **Vidéo WebM en temps réel** : solution de secours, automatique si le navigateur ne sait pas encoder en H.264.
- **Capture PNG** de l'image courante.
- **Plan de tournage JSON** : tout le découpage, réutilisable dans un autre outil (Blender, moteur de jeu…).

## Limites actuelles

- Les voix du navigateur ne peuvent pas être enregistrées dans la vidéo : pour une vidéo avec son, utilise les voix neuronales Piper.
- Dans mon environnement de test, l'encodeur H.264 logiciel de Chromium marque la vidéo en couleurs « pleine plage » (`yuvj420p`). Ce format est valide, mais je n'ai pas vérifié ce que produit l'encodeur matériel de ta carte graphique, ni comment TikTok le traite.
- Les voix neuronales demandent une connexion Internet pour le premier téléchargement, et quelques secondes de calcul par réplique. Piper ne règle pas directement la hauteur de voix : le studio la module légèrement par la vitesse de lecture.
- Il n'y a ni musique ni bruitages.
- Les personnages et décors **intégrés** sont modélisés par le code, à partir de formes simples (sphères, capsules, cônes), avec un rig articulé (articulations rigides, pas de skinning). Les personnages **importés de Blender** ont un vrai squelette avec skinning (voir « Personnages créés dans Blender »). Les décors ne s'importent pas encore.
- Timeline (phase 2, première étape) : on ne peut pas encore déplacer ou réordonner une réplique ou une action dans la timeline (on le fait dans le scénario), ni manipuler directement la vue 3D, ni retoucher les déplacements en cours de scène. Il n'y a pas encore de bibliothèque de décors et d'objets.
- L'analyse des actions repose sur une liste de verbes : une phrase non reconnue devient un plan d'ambiance, et le panneau « Analyse » l'indique.
- L'export MP4 se fait image par image, donc sans saut d'image. Sa durée dépend de la machine : il est rapide avec une carte graphique, lent sans (environ 6 minutes pour 13 secondes de vidéo dans mon environnement de test, qui n'a pas de carte graphique). La post-production demande une carte graphique correcte : sur un ordinateur modeste, décoche « Post-production cinéma (VFX) » pour retrouver de la fluidité.
- La post-production exige WebGL 2 ; sans lui, le studio bascule automatiquement sur le rendu standard.

## Diagnostic de la machine

`diagnostic.html` mesure, dans ton navigateur et sans rien envoyer sur Internet :
- la carte graphique et WebGL 2, WebGPU ;
- les encodeurs vidéo et audio disponibles (H.264, AAC, Opus, en matériel ou en logiciel) ;
- les voix françaises du système ;
- la fluidité réelle du rendu en 1080 × 1920, avec 1, 3 et 6 personnages, avec et sans post-production.

Il en déduit un profil (modeste, standard ou confortable) et des réglages conseillés. Le rapport se copie ou se télécharge en JSON.

## Tests

```bash
cd studio-3d && npm test
python3 -m unittest discover -s blender/tests   # extension Blender (pip install bpy==5.2.3)
```
