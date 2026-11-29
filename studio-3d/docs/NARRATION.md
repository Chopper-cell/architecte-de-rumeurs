# Studio de séries — documentation technique de la narration

Feuille de route : `docs/AUDIT-STUDIO-NARRATIF.md` (phases N1 → N6, validées par l'utilisateur le 2026-11-29).

| Phase | État |
|---|---|
| **N1 — Socle narratif** | **Fait** : projet v3, migration, chapitres, personnages, antagonistes (fiche secrète), mystères, histoire de l'univers, protection des chapitres validés, IndexedDB et copies de sécurité, bible Markdown |
| N2 — Tableau de bord | Commencé : **sélecteur de chapitres** (`src/interface/chapitres.js` : ouvrir un chapitre, voir sa fiche, titre, statut, ajouter un chapitre ; testé de bout en bout) |
| N3 — Validation, mémoire, continuité | **Cœur fait** : `src/narration/memoire.ts` (état du monde calculé à partir des effets des chapitres validés ; contrôle de continuité classé critique / important / mineur, avec correction proposée) ; commande `validerChapitre` (ordre obligatoire, verrouillage, instantané de mémoire, passer outre possible pour les problèmes critiques hors ordre) ; bouton « Valider le chapitre ». Reste : nouvelles versions d'un chapitre validé, analyse des 12 critères (N4) |
| N4 — Analyse et tableau TikTok | À faire |
| N5 — Production TikTok | À faire |
| N6 — Écriture de la première série (Alice, Bruno, Chloé) | Commence après N1, avec l'utilisateur |

## Décisions de l'utilisateur (2026-11-29)

1. **C'est Claude, dans Claude Code, qui écrit** (univers, personnages, chapitres, dialogues). Le logiciel stocke, vérifie et produit. Il ne contient pas de modèle de langage.
2. **Un chapitre = une scène** : chaque chapitre a son propre scénario. Par défaut, c'est un seul bloc `SCÈNE` ; s'il en contient plusieurs, les séquences les regroupent.
3. La première série utilise **Alice, Bruno et Chloé**.
4. Ordre N1 → N5, avec N6 commencée dès la fin de N1.

## Hiérarchie et correspondance avec le studio existant

```
Univers ─ Série ─ Saisons ─ Chapitres ─ Séquences ─ Scènes ─ Plans ─ Animations
                               │            │          │       │
                               │            │          │       └─ temps du plan de tournage (director.js)
                               │            │          └─ blocs « SCÈNE » du scénario du chapitre
                               │            └─ Chapitre.sequences (indices de scènes)
                               └─ Chapitre.scenario (+ retouches) : produit par le studio 3D, sans changement
```

Le studio 3D (rendu, timeline, retouches, export) travaille sur le **chapitre ouvert** :
`chapitreCourant(projet)`, `scenarioCourant(projet)`, `retouchesCourantes(projet)` (dans `src/noyau/projet.ts`).

## Modules

| Fichier | Rôle |
|---|---|
| `src/narration/modele.ts` | Types (`Narration`, `Univers`, `Serie`, `Saison`, `Chapitre`, `FicheChapitre`, `Personnage`, `FichePersonnage`, `FicheSecrete`, `Mystere`, `Effet`, `Instantane`), fabriques, `validerNarration` (structure **et** références croisées), `ChapitreVerrouille`, `verifierModifiable` |
| `src/narration/commandes-narration.ts` | Commandes annulables : `definirUnivers`, `definirSerie`, `changerMode`, `ajouterSaison`, `modifierSaison`, `ajouterChapitre`, `modifierChapitre`, `ouvrirChapitre`, `deplacerChapitre`, `supprimerChapitre`, `ajouterPersonnage`, `modifierPersonnage`, `supprimerPersonnage`, `inscrireTroupe`, `ajouterMystere`, `modifierMystere`, `supprimerMystere`, `ajouterEvenementHistorique`, `scenarioVierge` |
| `src/narration/export-markdown.ts` | `exporterBible(projet, { avecSecrets })` : toute la mémoire narrative en Markdown, lisible hors du logiciel et transmissible à une nouvelle conversation |
| `src/noyau/projet.ts` | Document v3, `valider`, `migrer` (v0 → v3), accesseurs du chapitre ouvert |
| `src/noyau/commandes.ts` | Commandes du studio 3D, désormais appliquées au chapitre ouvert (`modifierChapitreCourant`) |
| `src/noyau/stockage.ts` | `Stockage` (enregistrement automatique + copies de sécurité), supports `supportIndexedDB` et `supportMemoire` (tests) |

Les modules ne se parlent qu'à travers le document et les commandes : pas d'état caché.

## Structure du projet v3 (fichier `.studio.json`)

```jsonc
{
  "format": "studio-projet", "version": 3,
  "titre": "…",                       // titre de la série (mode série) ou du scénario (mode indépendant)
  "reglages": { "format": "9:16", "voix": "piper", … },
  "narration": {
    "mode": "serie" | "independant",
    "univers": { "nom", "epoque", "contexte", "geographie", "societes": [], "regles": [], "organisations": [],
                 "conflits": [], "technologies": [], "histoire": [{ "id", "date", "titre", "description", "consequences": [] }],
                 "identite": { "directionArtistique", "ambiance", "universSonore", "styleDialogue", "codesVisuels": [], "themes": [], "musique" } },
    "serie": { "titre", "logline", "saisons": [{ "id": "s-1", "numero", "titre", "theme", "conflitCentral", "antagoniste",
               "intriguesSecondaires": [], "mysteres": [], "revelationsPrevues": [], "climax", "conclusion", "ouvertureSuite", "chapitres": ["ch-1", …] }] },
    "personnages": [{ "id": "alice", "nom", "role", "visuel": "PERSONNAGE: ALICE | …", "fiche": { … 17 rubriques … },
                      "relations": [{ "avec", "nature", "intensite": -3…3, "note" }], "secret"?: { fiche secrète d'antagoniste } }],
    "mysteres": [{ "id": "m-1", "question", "introduitAu", "indices": [{ "chapitre", "texte" }], "faussesPistes": [], "verite",
                   "savent": [], "niveauSpectateur": 0…3, "resolutionPrevue", "resoluAu" }],
    "chapitres": [{ "id": "ch-1", "numero", "titre", "saison", "statut": "idee|brouillon|pret|valide",
                    "fiche": { 16 rubriques de la mission, dont accroche et cliffhanger }, "sequences": [],
                    "scenario": "TITRE: …", "retouches": { "temps": {}, "scenes": {} },
                    "effets": [{ "type", "sujet", "valeur", "cible"?, "delta"? }], "moments": [{ "t", "type", "note" }],
                    "version": 1, "valideLe": null }],
    "chapitreOuvert": "ch-1",
    "memoire": { "instantanes": [] }          // rempli à la validation (phase N3)
  },
  "creeLe", "modifieLe"
}
```

Les **effets** sont la base de la mémoire et de la continuité : un chapitre déclare ce qu'il change dans le monde (blessure, mort, objet gagné ou perdu, information apprise, relation, objectif, lieu, émotion, transformation physique). La phase N3 calcule l'état du monde chapitre après chapitre et y cherche les contradictions.

## Règles garanties par le code (et testées)

- **Aucune perte à la migration** : un projet v0 (texte), v1 ou v2 devient une série en mode indépendant, avec un seul chapitre qui reprend le scénario, les retouches, les réglages et le titre.
- **Références vérifiées** : un chapitre, un personnage ou une saison inconnus, ou un identifiant en double, rendent le projet invalide, avec un message précis. Supprimer un personnage ou un chapitre cité ailleurs est refusé.
- **Un chapitre validé n'est jamais modifié en silence** : toute commande qui le toucherait (scénario, retouches, fiche, ordre, suppression) est refusée avec une explication, et rien n'entre dans l'historique. La validation elle-même et les nouvelles versions arrivent en phase N3.
- **Même modèle 3D d'un chapitre à l'autre** : `inscrireTroupe` enregistre les lignes `PERSONNAGE` dans le registre de la série ; `ajouterChapitre` les recopie dans le scénario du nouveau chapitre.

## Chapitres au format TikTok (production)

Directives du scénario d'un chapitre (en tête, avant la première scène) :

| Directive | Effet |
|---|---|
| `SÉRIE: Les Rumeurs de Valbrume` | Nom de la série sous le titre du chapitre |
| `OUVERTURE: froide` | Le chapitre commence directement par l'accroche (pas de carton ni de plan d'ensemble) ; le titre (2,2 s) tombe après l'accroche et ses réactions, juste avant la réplique suivante |
| `FIN: à suivre` | Carton de fin « À SUIVRE » au lieu de « FIN » |

Réplique hors champ : `GÉRARD: (voix off) …` (aussi « hors champ », « haut-parleur », « au loin ») — on entend le personnage sans qu'il soit en scène ; la caméra filme ceux qui écoutent. Tests : `tests/chapitre-tiktok.test.js`.

## Sauvegarde

| Niveau | Où | Quand |
|---|---|---|
| Fichier `.studio.json` | Téléchargé (« Enregistrer le projet ») | À la demande : **sauvegarde de référence** |
| Projet courant | IndexedDB `studio3d-projets`, clé `courant` | 400 ms après chaque modification |
| Copies de sécurité | IndexedDB, clés `copie:<date ISO>` | Au plus une toutes les 10 min, et avant d'ouvrir un autre projet, de repartir de zéro ou de restaurer ; les 30 plus récentes sont gardées |
| Bible Markdown | Téléchargée (« Exporter la bible ») | À la demande ; secrets inclus seulement si la case est cochée |

Ancien enregistrement `localStorage` (`studio3d.projet`, `studio3d.scenario`) : relu une fois au démarrage si IndexedDB est vide, puis migré. Sans IndexedDB, le studio revient à `localStorage`.

**Limite** : IndexedDB appartient au navigateur et à la page. Vider les données du site, changer de navigateur ou d'ordinateur les efface. Le fichier `.studio.json` reste la seule sauvegarde portable.

## Tests

| Fichier | Ce qui est vérifié |
|---|---|
| `tests/narration.test.ts` (8) | Migration v2 → v3 sans perte ; une série complète s'enregistre et se rouvre à l'identique ; le studio suit le chapitre ouvert sans mélange ; références cassées détectées ; chapitre validé protégé (et historique intact) ; ordre, suppression, annulation ; registre de la troupe ; bible Markdown avec ou sans secrets |
| `tests/stockage.test.ts` (4) | Relecture identique ; rythme et nombre maximal de copies ; enregistrement illisible signalé ; copie v2 migrée à la restauration |
| `tests/e2e/fumee.cjs` | Projet v3 dans IndexedDB, copie créée puis restaurée, bible téléchargée, rechargement de la page |
