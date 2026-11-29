# ERRORS_AND_SOLUTIONS

| # | Symptôme | Cause | Correction |
|---|---|---|---|
| 1 | Push GitHub refusé (403) | Application Claude en lecture seule sur le dépôt | L'utilisateur a reconnecté GitHub / accordé l'écriture |
| 2 | Café / éclairage tamisé trop rouge et sombre, brouillard laiteux, tache bleue au sol en plan large | Réglages de presets ; rim light sur tous les plans | Presets retouchés ; rim limité aux plans serrés |
| 3 | Visages toon surexposés | Gradient toon lu comme N·L·0,5+0,5 ; faces arrière éclairées par le rim | Gradient [0,0,120,215] (faces arrière sombres) |
| 4 | Tests de la bible : couleur par défaut #00a6a6 hors gamme, erreurs d'arrondi | Palette par défaut non harmonisée | `harmoniser` sur les défauts ; tolérance 0,01 |
| 5 | Paupières trop fermées, contour du nez épais, écharpe et sourcils cachés | Réglages géométriques | Ajustements dans `personnages.js` |
| 6 | Piper retéléchargeait les modèles à chaque réplique en `file://` | OPFS indisponible en `file://` (vits-web) | Pipeline propre + cache IndexedDB `studio3d-voix` |
| 7 | MP4 phase 3a : image fantôme / teinte bleue cumulée | Carton de lieu : `ctx.save()` après `globalAlpha` → alpha ≈ 0 restauré, les images s'accumulaient | Ordre save/alpha corrigé + réinitialisation complète de l'état du contexte à chaque image |
| 8 | Espaces entre mots TikTok « mangés » | Contour épais des lettres | `espace = taille * 0.34` |
| 9 | Diagnostic affirmait mémoire plafonnée à 8 Go | Interprétation erronée de `navigator.deviceMemory` | Libellé « valeur arrondie » |
| 10 | Python : import de `bmesh` avant `bpy` échoue | Ordre d'import | Importer `bpy` d'abord |
| 11 | Identifiant « Démo » → « d_mo » | Accents non décomposés | Normalisation NFD |
| 12 | `matrix_world` périmée après déplacement par script | Pas de mise à jour du view layer | `bpy.context.view_layer.update()` |
| 13 | `use_nodes` déprécié (Blender 6) | API | Tester `node_tree` avant |
| 14 | Erreur TS `isMeshToonMaterial` | Propriété absente des types | `source.type === 'MeshToonMaterial'` |
| 15 | Lignes en double sur la planche ; libellé « Corrections appliquées » pour des avertissements Blender ; pieds du démo sous le sol | Bugs d'atelier / démo | Corrigés |
| 16 | Kaito : 16 sommets « sans poids » | Cubes d'aide MakeHuman masqués | Vérification tenant compte des modificateurs MASK (`sommets_gardes`) |
| 17 | Kaito : masques, 175 shape keys, modificateurs, Surface Deform, accessoires non gérés | Export direct | `_Preparation` sur copies |
| 18 | Avertissements glTF « mesh not valid » | Géométrie dégénérée après application des modificateurs | `mesh.validate(clean_customdata=False)` |
| 19 | Kaito : manches en « ailes », visage ne suivant pas la tête | 74 os DEF Rigify sans parent après export glTF ; puis chaînage glouton rattachant le visage au cou | `rattacherOsOrphelins` + règle de zone tête |
| 20 | Ratio de tête faux (4 %, puis 21 %) | Mauvaise référence (os) | Menton géométrique `_menton` → 14 % |
| 21 | **Message erroné** : j'ai dit que la planche de Kaito affichait « 4 % » | Erreur de légende de ma part | La planche affiche **14 %** — rectifié auprès de l'utilisateur |
| 22 | Kaito v002 : tache sombre au front | Sourcils collés par Surface Deform : la liaison « explose » quand le visage change ; sans texture, la carte entière se voit | Figer le modificateur sur la peau d'origine au début du script, puis suivre le squelette ; amincir la carte |
| 23 | Kaito v002 : visage déformé jusqu'à 53 cm quand Blender évalue la pose (le .glb, exporté au repos, n'était pas touché) | (a) en mode édition, déplacer la queue d'un os déplace la tête des enfants connectés → double déplacement ; (b) longueurs de repos mémorisées par « Stretch To » / « Limit Distance » | Lire toutes les positions avant d'écrire ; remettre `rest_length` / `distance` à 0. Écart restant ≤ 1,6 mm |
| 28 | Après rechargement, l'ancien projet revenait au lieu de celui qu'on venait d'ouvrir | La copie « avant ouverture » réécrivait aussi le projet courant enregistré (course entre deux écritures) | Copie seule (`copieDeSecurite`) ; écritures enchaînées ; enregistrement immédiat à la fermeture (`pagehide`) |
| 26 | Personnages qui « marchent vers la fontaine » finissent dans le bassin ; Chloé finit dans la table du café | Le repère d'un objet est son centre | `ECARTS_REPERES` (distance d'arrêt par objet) + `horsObstacles` |
| 27 | « se retourne » joué comme une marche ; « recule d'un pas » comme un déplacement | Ordre des motifs de `VERBES` (« retourne », « recule » dans « marcher ») | `retourner` et `sursauter` avant `marcher` |
| 25 | Bouts des doigts tournés jusqu'à 2 rad dans Blender après agrandissement des mains | Os de Rigify à suffixe numéroté (`f_index.01.R.001`) exclus par un filtre « finit par .R » | Filtre `\.R(\.\d+)?$` |
| 24 | Repères du visage incohérents (yeux « au sommet du crâne ») | Lecture du maillage de base au lieu de la forme réelle : 175 formes MakeHuman actives | Mesurer sur le mélange des shape keys (`positions_reelles`) |

## Pièges à connaître
- Dans le conteneur cloud, `df` est trompeur (quota d'écriture par session) : en cas de « no space left », supprimer des fichiers inutiles.
- Le proxy du conteneur bloque huggingface.co : les tests Piper réels se font sur la machine de l'utilisateur.
- `dist/` doit être reconstruit (`npm run build`) et commité après toute modification de `src/`.
- Reconstruire `blender/studio3d_export.zip` (`python3 blender/empaqueter.py`) après toute modification de l'extension.
