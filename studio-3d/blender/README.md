# Pont Blender → Studio 3D

Crée tes personnages dans Blender, exporte-les en un clic, et retrouve-les dans la bibliothèque du studio, prêts à jouer.

## 1. Installer l'extension (une fois)

1. Dans Blender 5.2 : **Édition → Préférences → Extensions**.
2. Menu **⌄** en haut à droite → **Installer depuis le disque…**
3. Choisis `studio-3d/blender/studio3d_export.zip`.

Le panneau apparaît dans la vue 3D : **barre latérale (touche N) → onglet « Studio 3D »**.

Vérifié dans Blender 5.2.3 (en mode sans interface) : l'installation, l'activation, ainsi que les boutons « Vérifier » et « Exporter ».

## 2. Préparer le personnage

| Règle | Pourquoi |
|---|---|
| Debout, **face à la vue de face (-Y)**, pieds à z = 0, unités en mètres | Le studio place et oriente le personnage sans correction |
| **Échelle et rotation appliquées** (Ctrl + A) | Sinon les os et le maillage ne correspondent plus après l'export |
| Pose de repos en **T, en A ou bras le long du corps** | Les trois sont reconnues : le studio recale les bras automatiquement |
| Squelette avec les os du studio, de **Rigify** ou de **Mixamo** | Le studio sait alors animer le personnage (voir la liste ci-dessous) |
| Maillage relié à l'armature (**Ctrl + P → Avec poids automatiques**) | Chaque sommet doit avoir un poids d'os ; 4 os au plus par sommet |
| Matériaux **Principled BSDF** (couleur, texture) | Ce sont ceux que le format glTF exporte ; le studio les convertit en cartoon |
| Tête cartoon : **au moins 16 % de la hauteur** | Règle de la bible graphique du studio (avertissement sinon) |

### Os reconnus (squelette « studio-humanoide/1 »)

Indispensables :
- `bassin`, `colonne`, `cou`, `tete` ;
- `bras.L`, `avant_bras.L`, `main.L` et leurs équivalents `.R` ;
- `cuisse.L`, `jambe.L`, `pied.L` et leurs équivalents `.R`.

Facultatifs : `poitrine`, `epaule.L/.R`, `orteils.L/.R`.

`.L` désigne la gauche du personnage, du côté +X.

Les noms de **Rigify** (`DEF-spine`, `DEF-upper_arm.L`…) et de **Mixamo** (`mixamorig:Hips`, `mixamorig:LeftArm`…) sont reconnus automatiquement, ainsi que les noms anglais courants (`hips`, `upperarm_l`, `calf_r`…). Avec Rigify, seuls les os de déformation (`DEF-`) sont exportés.

### Formes du visage (shape keys)

| Rôle | Noms reconnus |
|---|---|
| Bouche ouverte (parole) | `bouche_ouvert`, `bouche_A`, `jawOpen`, `mouthOpen` |
| Expressions | `expr_joie`, `expr_colere`, `expr_triste`, `expr_surprise`, `expr_peur`, `expr_inquietude` (et `smile`, `angry`, `sad`…) |
| Clignement | `clignement`, `blink`, `eyesClosed` |

Une émotion sans forme dédiée se rabat sur la plus proche (par exemple, l'ironie utilise la joie). Sans forme du tout, le personnage joue avec le corps seulement.

### Propriétés facultatives (sur l'armature → Propriétés de l'objet → Propriétés personnalisées)

`studio_nom`, `studio_genre` (homme / femme : choisit la voix), `studio_voix` (grave / aigue), `studio_licence`.

### Personnages faits avec MPFB (MakeHuman) et Rigify

Ils sont pris en charge : l'export travaille sur des **copies temporaires**, sans jamais modifier ton fichier.
- **Masques** (peau sous les vêtements, cubes d'aide de MakeHuman) : les sommets masqués sont supprimés de l'export.
- **Formes morphologiques** de MakeHuman : elles sont intégrées au maillage. Seules les formes du visage utiles au studio restent des shape keys : bouche, visèmes, clignement, expressions, ARKit compris.
- **Épaisseur, biseau, décalage** : ces modificateurs sont appliqués. Un maillage collé par **Surface Deform** (sourcils) est appliqué puis rattaché au squelette.
- **Accessoires attachés à un os** (épée, fourreau…) : ils sont exportés.
- **Matériau sans Principled BSDF au premier niveau** (peau MPFB en groupe de nœuds) : il est remplacé par sa **couleur d'affichage** (Propriétés du matériau → Affichage dans la vue).
- **Texture introuvable** (non empaquetée) : elle est retirée, et la couleur d'affichage la remplace.

Dans le studio, les os de déformation de Rigify que l'export glTF laisse sans parent (bras, cuisses, yeux, mâchoire, os d'aide des coudes et du bassin) sont rattachés automatiquement au corps et à la tête.

Ce qui reste impossible :
- **les cheveux en courbes** (Hair Curves), que le format glTF n'exporte pas : il faut des cheveux en maillage ;
- **la peau texturée d'un groupe de nœuds MPFB**, qui n'est pas lisible par l'exporteur.

## 3. Exporter

1. Dans le panneau Studio 3D, choisis le dossier **Bibliothèque** une fois. Prends-en un simple, par exemple `Documents/Studio3D/bibliotheque`.
2. Sélectionne l'armature (ou le maillage), puis clique sur **Vérifier**. Les erreurs bloquantes et les avertissements s'affichent dans le panneau, avec la manière de les corriger.
3. Clique sur **Exporter vers le studio**. Le dossier `<bibliothèque>/<identifiant>/` reçoit `<identifiant>.glb` (géométrie, matériaux, textures, squelette, poids, shape keys, actions) et `<identifiant>.studio.json`, le manifeste.

Pour exporter **sans interface**, par lots :

```bash
blender -b mon_personnage.blend --python blender/exporter_personnage.py -- --sortie DOSSIER_BIBLIOTHEQUE
```

## 4. Dans le studio

Panneau **Bibliothèque Blender** :
- **Choisir le dossier…** (Chrome, Edge) : désigne une fois le dossier de la bibliothèque. Le studio le relit toutes les 4 secondes, donc un personnage exporté depuis Blender apparaît tout seul. Au lancement suivant, le navigateur peut demander ton accord : bouton « Rouvrir le dossier ».
- **Importer .glb + .studio.json** : pour les autres navigateurs.
- **Ajouter au scénario** : insère la ligne `PERSONNAGE: NOM | modele=identifiant`. Un personnage du scénario qui porte le même identifiant qu'un modèle l'utilise automatiquement.

Le personnage importé :
- joue les mêmes gestes, déplacements, postures et émotions que les personnages du studio ;
- parle avec la shape key de bouche ;
- passe par les planches de validation.

## Exemple

`exemples/creer_personnage_demo.py` fabrique `exemples/personnage_demo.blend`, un personnage minimal conforme : squelette du studio en pose T, poids, 5 shape keys, texture, clip « salut ». Ouvre-le dans Blender pour voir les conventions appliquées.

## Kaito : stylisation cartoon (option A)

`exemples/styliser_kaito.py` produit `Kaito_v002.blend` à partir de `Kaito_v001.blend`, **sans modifier l'original** :

```bash
python3 blender/exemples/styliser_kaito.py ../Kaito_v001.blend ../Kaito_v002.blend [facteur_tete=1.30]
```

- **Tête ×1,30** : maillages, 175 shape keys, os du visage, yeux, dents, langue, cuir chevelu ; le raccord au cou suit les poids de peau. Tête (menton → sommet du crâne) : **13,9 % → 16,7 %** de la hauteur (mâchoire raccourcie comprise) ; 25 % avec les cheveux.
- **Visage cartoon naturel** : yeux ×1,4 (globes, paupières, cils, os des yeux et clignements compris), petit nez ×0,7, mâchoire raccourcie et menton reculé (visage plus rond), joues rebondies, sourcils figés sur la peau puis amincis, peau et lèvres chaleureuses. Réglages en tête du script : `YEUX`, `NEZ`, `MACHOIRE`, `JOUES`, `MAINS`, `PIEDS`.
- **Mains ×1,2, pieds ×1,15** (bible) : poignets et chevilles fixes, semelles au sol. Les déformations sont mesurées sur la forme réelle (mélange des formes MakeHuman actives) et appliquées à toutes les shape keys.
- **Rig Rigify cohérent dans Blender** : os lus avant d'être écrits (les enfants connectés ne bougent pas deux fois), longueurs de repos des contraintes « Stretch To » et « Limit Distance » recalculées. Écart pose/repos dans Blender : 2,9 mm au plus sur la peau ; lèvres : 3,5° de rotation au plus.
- **Voix d'homme** : `studio_genre = homme` sur l'armature.
- **Cheveux cartoon** : une mèche effilée en maillage par courbe guide (334 mèches).
- **Aplats de couleur** repris des nœuds du fichier ; sourcils et cils de la couleur des cheveux ; iris bleus (la texture d'origine s'appelait `blue_eye.png`) et pupilles.
- **Au plus 4 os par sommet**.

Résultat exporté : 0 erreur, 0 avertissement, 56 856 triangles, 1,93 m cheveux compris, planche de validation conforme, voix « homme » (Piper Tom).
Ce que le script ne peut pas faire : retrouver les textures d'origine (absentes du fichier). Le visage est stylisé par déformations (proportions), pas re-sculpté : la topologie et les traits de base restent ceux de MakeHuman.

## Tests

```bash
python3 -m unittest discover -s blender/tests      # 14 tests ; ceux qui utilisent Blender demandent : pip install bpy==5.2.3
python3 blender/empaqueter.py                       # reconstruit studio3d_export.zip
```

## Limites actuelles

- Les **actions** (clips) sont exportées et listées, mais le studio ne les joue pas encore : il anime avec ses propres gestes.
- **Doigts, yeux par os et os de visage** ne sont pas encore animés : les mains restent dans leur pose de repos, et seules les shape keys animent le visage.
- **Rigify** : testé sur un vrai personnage (Kaito, MPFB + Rigify, Blender 5.2). **Mixamo** : reconnu par les noms, pas encore testé sur un vrai fichier.
- Le reciblage suppose un personnage debout, avec des jambes et une colonne à peu près verticales au repos.

## Licence

L'extension utilise l'API Python de Blender : elle est sous licence **GPL-3.0-or-later**, comme l'exige Blender pour ses extensions. Le reste du studio n'est pas concerné.
