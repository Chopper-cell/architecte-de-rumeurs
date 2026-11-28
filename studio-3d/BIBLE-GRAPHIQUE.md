# Bible graphique — personnages cartoon 3D

Version 1.0. Source de vérité : `src/bible.js`. Les tableaux ci-dessous en reprennent les valeurs.

## Règle absolue

Tous les personnages du studio sont en **cartoon 3D intégral** : tête, visage, cou, torse, bras, mains, jambes, pieds, vêtements, cheveux et accessoires suivent la même direction artistique. Aucun personnage photoréaliste n'est jamais créé.

Le code applique cette règle à chaque création : chaque personnage du scénario passe par `Bible.normaliser()` **avant** sa construction. Cette étape choisit des valeurs conformes, corrige celles qui sortent des règles et produit un rapport. Après la construction, un audit vérifie que 100 % des volumes du corps utilisent un matériau cartoon. Le panneau « Analyse » et les planches de validation affichent le résultat.

## Niveaux de stylisation

| Niveau | Multiplicateur d'exagération |
|---|---|
| modere | ×1,00 |
| marque (par défaut) | ×1,15 |
| extreme | ×1,30 |

## Règles de proportions

| Règle | Valeur |
|---|---|
| Tête agrandie | ×1,25 minimum, ×1,75 maximum (1 = humain réaliste, interdit) |
| Yeux | ×0,9 minimum |
| Mains légèrement exagérées | ×1,15 à ×1,45 |
| Chaussures stylisées | ×1,1 minimum |
| Taille | 0,9 m à 2,2 m |

## Âges

| Âge | Tête | Yeux | Jambes | Taille par défaut | Particularité |
|---|---|---|---|---|---|
| enfant | ×1.6 | ×1.3 | ×0.78 | 1.15 m | Grosse tête, très grands yeux, jambes courtes. |
| ado | ×1.45 | ×1.15 | ×0.95 | 1.6 m | Tête encore grande, silhouette élancée. |
| adulte | ×1.35 | ×1 | ×1 | 1.72 m | Proportions de référence du studio. |
| senior | ×1.35 | ×0.92 | ×0.92 | 1.65 m | Dos légèrement voûté, yeux plus petits. |

## Silhouettes et formes dominantes

| Silhouette | Forme dominante | Torse (l × h × p) | Hanches | Épaules | Membres | Lecture |
|---|---|---|---|---|---|---|
| equilibree | ovale | 1.2 × 1 × 0.85 | ×1 | ×1 | ×1 | Silhouette neutre et sympathique. |
| fine | rectangle étiré | 1 × 1.08 × 0.75 | ×0.88 | ×0.92 | ×0.82 | Lignes verticales, membres fins. |
| ronde | cercle | 1.5 × 0.95 × 1.25 | ×1.3 | ×0.95 | ×1.08 | Formes rondes, perçues comme douces et chaleureuses. |
| costaud | triangle inversé | 1.55 × 1.1 × 1 | ×0.95 | ×1.35 | ×1.3 | Épaules larges, buste massif, perçu comme fort. |
| grande | rectangle | 1.05 × 1.18 × 0.82 | ×0.95 | ×1 | ×0.92 | Tronc et jambes allongés. |

Les formes guident la lecture du personnage : le cercle paraît doux, le triangle inversé paraît fort, le rectangle étiré paraît vif ou réservé.

## Palettes

- **Peaux stylisées** : #ffd9b8, #f6c39a, #e8a87c, #c98a5e, #a86b43, #7d4b2e. Ce sont des aplats unis, sans pores ni texture photographique.
- **Cheveux** : #2d1b12, #5b3423, #9c4f22, #d9a441, #f2d27a, #c94f3a, #3a3a52, #d8d8d8.
- **Iris** : #5b8fd6, #3f9a6e, #8a5a2b, #5c4033, #7d5fb8, #2f7f8f.
- **Tenues** (couleur principale + accent complémentaire) : #e4572e + #2e86ab, #2e86ab + #f6ae2d, #76b041 + #7d3c98, #f6ae2d + #3d5a80, #9b5de5 + #f15bb5, #00a6a6 + #ef8354, #d1495b + #00798c, #5c6bc0 + #ffb74d.
- **Gamme autorisée pour les vêtements** : saturation de 0,35 à 0,9, luminosité de 0,3 à 0,72. Une couleur hors gamme est ramenée automatiquement dans ces limites.
- Le bas du corps et les chaussures sont dérivés de la tenue et de l'accent, en plus sombre.

## Matériaux

| Élément | Règle |
|---|---|
| Ombrage | Toon shading : 2 paliers de lumière nets, faces opposées à la lumière dans l'ombre |
| Contour | Encre violet-noir #1d1424 : 1,1 cm sur le corps, plus fin sur le visage, 2 cm sur les décors |
| Peau | Aplat uni, sans pores, sans texture photographique |
| Cheveux | Volumes simples (calottes, sphères, cônes), une seule couleur |
| Vêtements | Couleur principale + accent : col, ceinture, manchettes, boutons et semelles |
| Yeux | Blanc cassé, iris coloré, pupille sombre, deux reflets ; paupières couleur peau |
| Interdits | Matériau réaliste (MeshStandardMaterial) sur un personnage, texture de peau photographique, pores, proportions humaines réalistes |

## Coiffures

| Coiffure | Description |
|---|---|
| courte | Calotte arrondie et mèche rebelle. |
| herissee | Pointes coniques dressées, silhouette dynamique. |
| couettes | Deux couettes rondes de part et d'autre. |
| chignon | Calotte et chignon rond au sommet. |
| longue | Calotte et masse arrondie tombant dans le dos. |
| frange | Calotte et frange épaisse sur le front. |
| bouclee | Couronne de boucles sphériques. |
| chauve | Crâne nu avec deux touffes sur les côtés. |

## Accessoires

| Accessoire | Description |
|---|---|
| lunettes | Grosses montures rondes. |
| chapeau | Chapeau à bord rond. |
| echarpe | Écharpe épaisse enroulée autour du cou. |
| tablier | Tablier de travail sur le devant. |
| cravate | Cravate triangulaire. |
| noeud | Nœud papillon. |
| casquette | Casquette avec visière. |

## Visage et rig facial

- **Yeux** : blanc, iris, pupille et deux reflets. La paupière supérieure est articulée : œil ouvert, plissé, fermé ou écarquillé. Les pupilles se dilatent ou se contractent, et le regard bouge par petites saccades.
- **Sourcils** articulés : inclinaison (froncés ou relevés au centre) et hauteur, de façon indépendante à gauche et à droite.
- **Bouche déformable par blend shapes** (morph targets) : `ouvert`, `sourire`, `triste`, `o`, `large`. Les expressions et la parole combinent ces formes.
- **Joues** qui gonflent quand le personnage sourit, et pommettes dont la rougeur varie avec l'émotion.
- **Nez stylisé** : bouton, pointu ou « patate », selon l'identité du personnage.
- **Expressions de référence** : neutre, joie, colère, tristesse, surprise, peur, inquiétude, chuchote, ironie, calme.

## Mains

Trois doigts et un pouce (convention cartoon), chacun articulé. Positions disponibles : `repos`, `ouverte`, `poing`, `pointe`, `tenir`. Les gestes et les émotions les pilotent : poings serrés pour la colère, index tendu pour pointer, main ouverte pour saluer.

## Animation

| Principe | Application |
|---|---|
| Anticipation | Le personnage se ramasse avant de marcher ; léger contre-mouvement avant chaque geste |
| Squash and stretch | Étirement au départ, rebond à chaque pas, écrasement à l'arrêt, saut de surprise, rires, syllabes appuyées. Le volume est conservé |
| Follow-through | Le buste dépasse puis se stabilise à l'arrêt ; les gestes et les expressions dépassent légèrement leur pose (easeOutBack) |
| Overlapping action | Cheveux, couettes, écharpe et cravate suivent avec retard ; la tête précède le corps dans les virages |
| Exagération | Expressions et poses dépassent la pose cible à l'attaque |
| Timing / spacing | Entrées et sorties amorties, rythme de parole calé sur les lettres |
| Arcs | Gestes construits par rotations d'articulations, donc tracés en arcs |

## Validation obligatoire

Avant d'utiliser un personnage, ouvre « Planches personnages » dans le studio. La planche montre :

1. la vue de face ;
2. la vue de profil ;
3. la vue de trois-quarts ;
4. la vue de dos ;
5. la planche d'expressions faciales (8 expressions) ;
6. le corps complet en pose ;
7. la présentation en éclairage cinématographique.

Elle affiche aussi le contrôle de conformité (chaque règle et l'audit « 100 % cartoon ») et la palette. Le bandeau final indique « PERSONNAGE VALIDÉ » ou « NON CONFORME ». La planche s'exporte en PNG.

## Voix

Chaque fiche contient une voix : genre (`homme`, `femme` ou `neutre`), timbre (`grave`, `aigue`) et hauteur et débit de base selon l'âge. Un enfant parle plus haut, un senior plus posément. Si `genre=` n'est pas précisé, le timbre sert d'indice (`grave` donne une voix d'homme, `aigue` une voix de femme). Sinon la voix reste neutre, et la bible le signale.

## Déclarer un personnage

```text
PERSONNAGE: LÉA | genre=femme | couleur=#9b5de5 | taille=1.20 | age=enfant | silhouette=ronde | coiffure=bouclee | accessoire=casquette | stylisation=extreme
```

Tous les attributs sont facultatifs. Quand un attribut manque, la bible choisit une valeur conforme. Elle part du nom du personnage, donc le même nom donne toujours la même apparence.
