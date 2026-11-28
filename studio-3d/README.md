# Studio 3D — du scénario à la séquence

Logiciel web qui transforme un scénario écrit en séquences 3D jouables et exportables : décors, personnages animés, dialogues sous-titrés (et voix de synthèse en aperçu), éclairages, découpage caméra et rendu vidéo.

![Aperçu d'un plan à deux généré automatiquement](apercu.png)

## Lancer

Ouvre `studio-3d/index.html` dans un navigateur récent (Chrome, Edge, Firefox). Aucun serveur, aucune installation, aucune connexion : Three.js est fourni dans `vendor/`.

## Chaîne de fabrication

```text
texte du scénario
  → parser.js     analyse : titre, personnages, scènes, répliques, actions, directives
  → director.js   réalisation automatique : durées, placements, déplacements, gestes,
                  postures, découpage caméra, éclairages  →  « plan de tournage » (JSON)
  → stage.js      plateau 3D : évalue le plan à l'instant t (décor, animation, lumière,
                  météo, caméra) puis compose l'image (sous-titres, cartons, fondus)
  → bible.js      bible graphique : normalise et contrôle chaque personnage (cartoon obligatoire)
  → personnages.js modélisation cartoon, rig facial, mains, squash and stretch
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
| `PERSONNAGE: NOM \| couleur=… \| taille=… \| age=… \| silhouette=… \| coiffure=… \| accessoire=…` | Fiche de personnage. Âges : enfant, ado, adulte, senior. Silhouettes : equilibree, fine, ronde, costaud, grande. Coiffures : courte, herissee, couettes, chignon, longue, frange, bouclee, chauve. Accessoires : lunettes, chapeau, casquette, echarpe, tablier, cravate, noeud. Autres attributs : `cheveux`, `peau`, `iris`, `accent`, `voix`, `stylisation` (modere, marque, extreme). |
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

## Exports

- **Vidéo WebM** : enregistrement du rendu (image, sous-titres, cartons) via `MediaRecorder`. L'enregistrement se fait en temps réel.
- **Capture PNG** de l'image courante.
- **Plan de tournage JSON** : tout le découpage, réutilisable dans un autre outil (Blender, moteur de jeu…).

## Limites actuelles

- La voix de synthèse utilise l'API du navigateur : elle sert à l'aperçu, mais elle n'est **pas** enregistrée dans la vidéo exportée, qui est muette.
- Les personnages et les décors sont modélisés par le code, à partir de formes simples (sphères, capsules, cônes). On ne peut pas importer de modèles faits dans Blender ou Maya, et le niveau de détail reste celui d'une figurine, loin d'un film de grand studio.
- Les déformations sont celles d'un rig articulé : articulations rigides, squash and stretch appliqué à tout le corps, blend shapes sur la bouche. Il n'y a pas de peau déformée par un squelette (skinning) : les coudes et genoux sont des volumes qui pivotent.
- L'analyse des actions repose sur une liste de verbes : une phrase non reconnue devient un plan d'ambiance, et le panneau « Analyse » l'indique.
- Sur une machine lente, l'export vidéo garde le bon rythme mais peut sauter des images. La post-production demande une carte graphique correcte : sur un ordinateur modeste, décoche « Post-production cinéma (VFX) » pour retrouver de la fluidité.
- La post-production exige WebGL 2 ; sans lui, le studio bascule automatiquement sur le rendu standard.

## Tests

```bash
node --test studio-3d/tests/*.test.js
```
