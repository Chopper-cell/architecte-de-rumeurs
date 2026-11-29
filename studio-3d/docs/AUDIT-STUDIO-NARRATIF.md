# Audit technique — vers un studio de séries animées 3D (TikTok)

> Rédigé le 2026-11-29, avant toute modification du code (demande « MISSION GLOBALE »).
> Statut : **proposition en attente de validation par l'utilisateur**. Rien de ce qui suit n'est implémenté.

---

## 1. Architecture actuelle (mesurée dans le code)

Application web locale, ouverte par double-clic (`studio-3d/index.html`, `file://`, sans serveur), 7 251 lignes de source.

```
Texte du scénario ──► parser.js (249) ──► director.js (754) : plan de tournage déterministe
                                              │  + retouches du réalisateur (phase 2)
Document projet v2 (projet.ts 214) ◄── commandes.ts (207) : toute modification est une commande annulable
                                              ▼
stage.js (1534) : rendu Three.js image = f(document, t) ── vfx.js, cadrage.ts (16:9 / 9:16), sous-titres.ts
personnages.js (546) + bible.js (269) : personnages cartoon procéduraux contrôlés par la bible graphique
rig-importe.ts (416) + bibliotheque.ts : personnages importés de Blender (extension Python, glTF)
voix.js (369) : voix navigateur ou Piper ; mp4.ts (125) : export MP4 H.264 hors temps réel
interface/timeline.js, interface/scenes.js : timeline multipiste, inspecteur, scènes, plan au sol
app.js (711) : câblage de l'interface ; histoires.js : 10 histoires (Alice, Bruno, Chloé)
```

| Élément | Constat |
|---|---|
| Technologies | Three.js 0.159.0, Mediabunny 1.66.5 (MP4), WebCodecs, Web Audio, onnxruntime-web 1.18.0 (Piper), TypeScript 5.9.3 + JS, esbuild 0.25.11 ; extension Blender Python (`bpy` 5.2.3) |
| Gestion des scénarios | **Un projet = un scénario texte** (TITRE, PERSONNAGE, SCÈNE, répliques, [actions], directives). Aucune notion de série, de saison ou de chapitre. |
| Structures de données | `Projet` v2 : `{ format, version, titre, scenario, reglages, retouches, creeLe, modifieLe }` |
| Sauvegarde | Fichier `.studio.json` (télécharger / ouvrir) + enregistrement automatique dans `localStorage` (≈ 5 Mo selon les navigateurs, **valeur non mesurée ici**) ; IndexedDB déjà utilisé pour la bibliothèque et les voix |
| Interface | Une seule page : scénario, histoires, bibliothèque Blender, aperçu 3D, options, timeline, plan sélectionné, scènes, découpage, analyse |
| Tests | 72 tests unitaires, 14 tests Python (Blender), 36 contrôles de bout en bout dans Chromium |
| **Intelligence artificielle** | **Aucune dans le logiciel.** L'« analyse » est faite de règles (mots-clés, verbes). Tout le texte est écrit par l'utilisateur ou par moi (Claude, dans la conversation). |

## 2. Fonctionnalités existantes à conserver

1. Le pipeline scénario → plan de tournage → rendu 3D **déterministe** (base fiable de l'export).
2. Le document versionné, ses migrations et l'**annulation par commandes** (sert directement la règle « ne jamais modifier silencieusement »).
3. La phase 2 : retouches du réalisateur, timeline, inspecteur, scènes et plan au sol.
4. Les personnages cartoon de la bible graphique, les planches de validation, le pont Blender.
5. Le 9:16, les sous-titres karaoké et l'**export MP4 H.264 1080 × 1920** (déjà conforme à la partie 9.1).
6. Les voix (navigateur et Piper), l'attribution homme / femme.
7. Le contrôle « action réalisable » des 10 histoires, à étendre à tous les chapitres.

## 3. Fonctionnalités manquantes (par rapport à la mission)

| Partie de la mission | Existant | Manque |
|---|---|---|
| 1. Hiérarchie Univers → … → Plans | Scène → plans | Univers, série, saisons, chapitres, séquences |
| 2. Origin story, univers | — | Fiches d'univers (époque, règles, sociétés, organisations, conflits, histoire) |
| 3. Antagoniste secret | — | Fiche secrète, plan caché, calendrier de révélation |
| 4. Mémoire narrative | — | Événements, états des personnages, objets, connaissances, mystères ; enregistrement à la validation ; contrôle de continuité |
| 5. Gestionnaire de personnages | Attributs visuels dans `PERSONNAGE:` | Fiches profondes, relations, évolution, apparitions, état courant |
| 6. Fiche de chapitre (16 rubriques) | — | Tout |
| 7. Mystères et révélations | — | Tout |
| 8. Optimisation TikTok | 9:16, sous-titres | Repérage de l'accroche, structure de rythme, cliffhangers, moments forts, identité de série |
| 9. Production 3D TikTok | MP4 1080 × 1920, cadrage vertical | Zones de sécurité (valeurs exactes inconnues), transitions, **musique et bruitages (aucun)**, carton « à suivre », export par lots |
| 9.4 Réutilisation | Personnages procéduraux réutilisables, 6 décors | Registre des personnages et décors au niveau de la série ; suivi des changements physiques ; **pas d'objets** (arme, téléphone, voiture…) |
| 10. Saison | — | Architecture de saison, arc, climax, conclusion |
| 11. Analyse avant validation | Avertissements techniques | Grille de 12 critères, classement critique / important / mineur, corrections proposées |
| 12. Tableau de bord | — | Vue générale, personnages, antagonistes, mystères, chronologie, tableau TikTok |
| 13. Méthode en 11 étapes | — | Flux de travail guidé, avec validation à chaque étape |

## 4. Modifications nécessaires et points de vérité

1. **Qui écrit ?** Le logiciel ne contient pas de modèle de langage. Trois options :

   | Option | Gratuit | Qualité d'écriture | Fonctionne hors conversation | Risque |
   |---|---|---|---|---|
   | **A. Claude (moi) écrit dans Claude Code**, le logiciel stocke, vérifie et produit | Oui (outil déjà utilisé) | La meilleure des trois, selon moi | Non : l'écriture se fait en conversation ; la mémoire reste dans le projet | Dépend de mes sessions |
   | B. Modèle local (Ollama + modèle libre) intégré | Oui | **Je ne sais pas** sur 8 Go de RAM : à mesurer avant de décider | Oui | Lenteur, qualité incertaine ; appel depuis `file://` à vérifier (CORS) |
   | C. API Claude intégrée | **Non** (payant) | Bonne | Oui | Contraire à la règle « 100 % gratuit » |

   **Recommandation : A tout de suite**, B en option plus tard, après un banc d'essai. Le logiciel est conçu pour que **toute la mémoire narrative vive dans le projet** et non dans ma conversation.
2. **Notes sur 10 (partie 11)** : une partie est mesurable automatiquement et le logiciel la calcule (accroche dans les 3 premières secondes, durée, cliffhanger présent, continuité, lisibilité 9:16, rythme des plans). Une autre partie est un **jugement éditorial** (originalité, qualité des dialogues, attachement) : sans modèle de langage, le logiciel ne peut pas la noter. Ces notes seront donc saisies, avec leur justification, par moi ou par vous, et clairement marquées « éditoriales ». Aucune prédiction de vues, aucun blocage automatique.
3. **Continuité (partie 4.4)** : vérifiable de façon fiable **sur des données structurées**. Chaque chapitre déclare ses effets : « Bruno est blessé au bras », « Chloé possède la clé », « Alice apprend que… ». Une contradiction cachée dans un dialogue en texte libre n'est pas détectable par des règles. Elle le sera par ma relecture (option A) ou par un modèle (option B).
4. **Ce que la 3D peut jouer limite ce qu'on écrit.** Aujourd'hui : 19 actions, 6 décors, aucun objet. Une scène « sort une arme » ou « monte en voiture » n'est pas productible. Le contrôle « action réalisable » sera étendu à chaque chapitre, et les besoins en objets ou décors seront listés comme des manques de production, sans être maquillés.
5. **Correspondance avec l'existant** (à valider) : **un chapitre = un scénario actuel** (un épisode TikTok d'environ 60 s). La `SCÈNE` actuelle devient une scène. La **séquence** est un nouveau regroupement de scènes. Les **plans** sont les temps du plan de tournage. Votre texte dit « une scène narrative actuelle devient un chapitre » : je le comprends comme « un scénario actuel devient un chapitre ». Merci de confirmer.

## 5. Nouvelle architecture proposée

Modules séparés (dossier `src/narration/`, TypeScript strict), qui communiquent uniquement par le document et ses commandes :

```
                 ┌──────────── Document « studio-projet » v3 (source de vérité) ─────────────┐
                 │ univers · série · saisons · chapitres · personnages · antagonistes ·        │
                 │ mystères · chronologie · mémoire (instantanés validés) · production          │
                 └──────────────▲───────────────────────────────▲───────────────────────────────┘
                        commandes annulables               lecture seule
 ┌───────────────┬──────────────┼──────────────┬─────────────────┼──────────────┬────────────────┐
 moteur-narratif  memoire        personnages    antagonistes     mysteres       chronologie
 (hiérarchie,     (effets des    (fiches,       (fiche secrète,  (questions,    (événements
  statuts,        chapitres,     relations,     plan, calendrier indices, fausses  historiques et
  validation)     instantanés)   états)         des révélations) pistes, savoirs) de chapitres)
        │               │
 continuite (règles : chronologie, morts, blessures, objets, savoirs, relations) ──► rapport critique / important / mineur
 analyse (indicateurs mesurés + notes éditoriales justifiées) ──► rapport de validation
 production (chapitre → scénario texte → plan de tournage existant → rendu → MP4 ; manques de production)
 tiktok (accroche, rythme, cliffhangers, moments forts, zones de sécurité, carton « à suivre », export par lots)
 interface/tableau-de-bord (onglets : Vue générale, Personnages, Antagonistes, Mystères, Chronologie, TikTok, Chapitre)
```

Le **studio actuel devient l'éditeur d'un chapitre** : il reste intact, alimenté par le chapitre ouvert.

## 6. Structures de données (projet v3, résumé)

```ts
Projet v3 {
  format: 'studio-projet', version: 3, reglages,             // inchangés
  mode: 'serie' | 'independant',                             // « indépendant » = comportement actuel
  univers: { nom, epoque, contexte, geographie, societes[], regles[], organisations[], conflits[],
             technologies[], histoire: EvenementHistorique[], identite: { direction_artistique, ambiance,
             univers_sonore, style_dialogue, codes_visuels[], themes[], musique } },
  serie: { titre, logline, saisons: Saison[] },
  Saison { id, numero, theme, conflit_central, antagoniste, intrigues_secondaires[], mysteres[],
           revelations_prevues[], climax, conclusion, ouverture_suite, chapitres: id[] },
  Chapitre { id, numero, titre, statut: 'idee'|'brouillon'|'pret'|'valide',
             fiche: { objectif, resume, lien_precedent, situation_initiale, accroche, evenement_principal,
                      conflit, obstacles[], evolution_personnages[], informations[], indices[], climax,
                      conclusion, cliffhanger: { type, texte }, consequences[] },
             sequences: { id, titre, scenes: id-de-SCÈNE[] }[],
             scenario: string,           // le texte actuel, inchangé (production)
             retouches,                  // phase 2, par chapitre
             effets: Effet[],            // ce que le chapitre change dans le monde (base de la mémoire)
             moments: { t, type: 'accroche'|'humour'|'emotion'|'revelation'|'partageable', note }[],
             analyse?: RapportAnalyse, valide_le?: date },
  Personnage { id, nom, role, visuel (attributs de la bible), identite, age, apparence, personnalite,
               famille, enfance, milieu, qualites[], defauts[], peurs[], forces[], faiblesses[], objectifs[],
               motivations[], secrets[], blessures_psy[], arc_prevu, relations: { avec, nature, intensite }[] },
  Antagoniste extends Personnage { secret: true, identite_reelle, vision, ressources[], allies[],
               plan: Etape[], actions_passees[], actions_futures[], calendrier_revelations: { chapitre, revele }[] },
  Mystere { id, question, introduit_au, indices: { chapitre, texte }[], fausses_pistes[], verite,
            savent: personnage-id[], niveau_spectateur: 0..3, resolution_prevue, resolu_au? },
  Effet = { type: 'evenement'|'blessure'|'guerison'|'mort'|'objet_gagne'|'objet_perdu'|'apprend'|
            'relation'|'objectif'|'lieu'|'transformation_physique', sujet, valeur, moment },
  Memoire { instantanes: { chapitre, date, etats: EtatPersonnage[], mysteres, chronologie }[] }
}
```

- **Migration v2 → v3** : un projet existant devient une série en mode `independant`, avec un seul chapitre qui reprend le scénario, les retouches et les réglages. **Aucune perte** ; test d'aller-retour obligatoire.
- **Sauvegarde** : le fichier `.studio.json` (complet) reste la référence. L'enregistrement automatique passe de `localStorage` à **IndexedDB** (plus de place), avec des **copies de sécurité horodatées** et un export de la mémoire en clair (Markdown) pour la relire hors du logiciel.

## 7. Plan de développement par phases

Chaque phase suit la méthode : objectifs → fichiers → développement → tests → corrections → documentation, et s'arrête sur votre validation.

| Phase | Contenu | Critère de fin (testé) |
|---|---|---|
| **N1. Socle narratif** | Projet v3, hiérarchie, personnages, antagonistes, mystères, effets, migration v2 → v3, IndexedDB et copies de sécurité | Un projet v2 s'ouvre sans perte ; une série complète s'enregistre, se rouvre et reste identique ; tests unitaires |
| **N2. Tableau de bord** | Onglets Vue générale, Personnages, Antagonistes (secret masquable), Mystères, Chronologie interactive ; ouverture d'un chapitre dans le studio actuel | Chaque bouton est testé de bout en bout ; le studio actuel fonctionne à l'identique |
| **N3. Validation et mémoire** | Statuts de chapitre ; un chapitre validé est figé (modification seulement par une nouvelle version explicite) ; instantané de mémoire ; contrôle de continuité (chronologie, morts, blessures, objets, savoirs, relations) | Contradictions-pièges détectées et classées ; rien n'est modifié sans votre accord |
| **N4. Analyse et TikTok** | Indicateurs mesurés (accroche ≤ 3 s, durée, rythme, cliffhanger, lisibilité 9:16), grille des 12 critères avec notes éditoriales justifiées, tableau de bord TikTok | Rapport généré sur les chapitres de test ; aucune prédiction de vues |
| **N5. Production TikTok** | Zones de sécurité, carton « à suivre » et titre de chapitre, transitions, musique et bruitages libres (CC0, licences vérifiées), export d'une saison par lots | MP4 contrôlés par `ffprobe` (H.264, 1080 × 1920, durée, audio) |
| **N6. Première série** (en parallèle dès N1) | Méthode en 11 étapes avec vous : univers → personnages → antagoniste → intrigue → arc → chapitres, chacun validé avant le suivant | Saison 1 conçue, premier chapitre produit et validé par vous |
| N7. Option | Assistant d'écriture local (Ollama), **après un banc d'essai** sur votre machine | Décision fondée sur des mesures |
| Production 3D (feuille de route existante) | Objets (téléphone, lettre, arme, véhicule…), nouveaux décors, interactions : selon les besoins réels de la série | Chaque manque listé par un chapitre est soit produit, soit réécrit |

## 8. Risques techniques et solutions

| Risque | Gravité | Solution |
|---|---|---|
| Pas de modèle de langage dans le logiciel (gratuit oblige) | Élevée | Option A ; tout le récit stocké dans le projet ; option B mesurée plus tard |
| Contradictions en texte libre invisibles pour des règles | Moyenne | Effets structurés obligatoires à la validation ; relecture de continuité par Claude |
| Perte de données (navigateur vidé, fichier écrasé) | Élevée | IndexedDB + copies horodatées + fichier `.studio.json` + export Markdown ; un chapitre validé n'est jamais modifié en silence |
| Migration qui casse les projets existants | Élevée | Migrations versionnées et testées (aller-retour), projets v1 et v2 de test |
| Divulgation (spoilers) de l'antagoniste dans l'interface | Moyenne | Champs secrets masqués par défaut, affichage sur demande |
| Histoires impossibles à produire en 3D (objets, décors manquants) | Élevée | Contrôle « action réalisable » par chapitre ; liste des manques de production |
| Interface qui devient lourde (une seule page) | Moyenne | Onglets ; le studio actuel reste un onglet « Chapitre » inchangé |
| Taille du fichier JS (1,1 Mo) et performances | Faible | Modules narratifs légers (données et règles) ; découpage du build seulement si nécessaire |
| Zones de sécurité TikTok : valeurs officielles inconnues | Faible | Marges prudentes et réglables, signalées comme estimations |
| Ampleur du projet (XL) | Élevée | Livraisons par phases testées, validation entre chaque phase |

## 9. Décisions demandées à l'utilisateur

1. **Qui écrit** : option A (Claude dans Claude Code, recommandée), B (modèle local, à mesurer) ou C (payant, contraire à la règle) ?
2. **Correspondance** : un chapitre = un scénario actuel (épisode d'environ 60 s) ?
3. **Distribution** : la première série utilise-t-elle Alice, Bruno et Chloé, ou de nouveaux personnages créés à l'étape 2 ?
4. **Ordre** : N1 → N2 → N3 → N4 → N5, avec N6 (écriture de la saison avec vous) commencée dès la fin de N1 ?
