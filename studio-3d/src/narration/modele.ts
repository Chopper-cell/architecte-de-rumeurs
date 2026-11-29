/*
 * Modèle narratif du studio de séries (phase N1).
 *
 * Hiérarchie : UNIVERS → SÉRIE → SAISONS → CHAPITRES → SÉQUENCES → SCÈNES → PLANS.
 * - Un chapitre = un épisode (par défaut une scène, c'est-à-dire un bloc « SCÈNE » du scénario) ;
 *   s'il en contient plusieurs, les séquences les regroupent.
 * - Les scènes et les plans sont ceux du studio existant (scénario texte → plan de tournage).
 *
 * Tout ce qui est ici est stocké dans le projet (fichier .studio.json et enregistrement automatique) :
 * la mémoire de l'histoire ne dépend ni du navigateur ouvert, ni d'une conversation avec Claude.
 */
import type { Retouches } from '../noyau/projet.js';

export type ModeNarration = 'serie' | 'independant';
export type StatutChapitre = 'idee' | 'brouillon' | 'pret' | 'valide';
export const STATUTS_CHAPITRE: readonly StatutChapitre[] = ['idee', 'brouillon', 'pret', 'valide'];
export type RolePersonnage = 'protagoniste' | 'principal' | 'secondaire' | 'antagoniste' | 'figurant';
export const ROLES: readonly RolePersonnage[] = ['protagoniste', 'principal', 'secondaire', 'antagoniste', 'figurant'];

// ---------- Univers ----------

export interface EvenementHistorique {
  id: string;
  /** Date ou époque, libre (« an 1203 », « il y a dix ans »). */
  date: string;
  titre: string;
  description: string;
  consequences: string[];
}

export interface IdentiteSerie {
  directionArtistique: string;
  ambiance: string;
  universSonore: string;
  styleDialogue: string;
  codesVisuels: string[];
  themes: string[];
  musique: string;
}

export interface Univers {
  nom: string;
  epoque: string;
  contexte: string;
  geographie: string;
  societes: string[];
  regles: string[];
  organisations: string[];
  conflits: string[];
  technologies: string[];
  histoire: EvenementHistorique[];
  identite: IdentiteSerie;
}

// ---------- Personnages ----------

export interface Relation {
  avec: string;          // identifiant d'un personnage
  nature: string;        // amitié, rivalité, famille, amour…
  intensite: number;     // -3 (haine) … +3 (lien très fort)
  note: string;
}

export interface FichePersonnage {
  identite: string;
  age: string;
  apparence: string;
  personnalite: string;
  famille: string;
  enfance: string;
  milieu: string;
  qualites: string[];
  defauts: string[];
  peurs: string[];
  faiblesses: string[];
  forces: string[];
  objectifs: string[];
  motivations: string[];
  secrets: string[];
  blessures: string[];
  evolutionPrevue: string;
}

/** Partie cachée d'un antagoniste : visible par l'auteur seulement (masquée par défaut dans l'interface). */
export interface FicheSecrete {
  identiteReelle: string;
  origines: string;
  vision: string;
  ressources: string[];
  allies: string[];
  plan: { etape: string; chapitre: string | null; statut: 'prevu' | 'en_cours' | 'accompli' | 'echoue' }[];
  actionsPassees: string[];
  actionsFutures: string[];
  lienProtagoniste: string;
  /** Ce que le spectateur découvre, et quand. */
  revelations: { chapitre: string; revele: string }[];
}

export interface Personnage {
  /** Identifiant du scénario (« alice » pour « ALICE ») : relie la fiche au personnage joué en 3D. */
  id: string;
  nom: string;
  role: RolePersonnage;
  /** Ligne PERSONNAGE du scénario (attributs visuels de la bible graphique) : le même modèle à chaque chapitre. */
  visuel: string;
  fiche: FichePersonnage;
  relations: Relation[];
  secret?: FicheSecrete;
}

// ---------- Mystères ----------

export interface Mystere {
  id: string;
  question: string;
  introduitAu: string | null;
  indices: { chapitre: string; texte: string }[];
  faussesPistes: { chapitre: string; texte: string }[];
  verite: string;
  /** Personnages qui connaissent la vérité. */
  savent: string[];
  /** Compréhension du spectateur : 0 rien, 1 soupçons, 2 presque, 3 sait. */
  niveauSpectateur: 0 | 1 | 2 | 3;
  resolutionPrevue: string | null;
  resoluAu: string | null;
}

// ---------- Chapitres ----------

export type TypeEffet = 'evenement' | 'blessure' | 'guerison' | 'mort' | 'objet_gagne' | 'objet_perdu' | 'apprend' |
  'relation' | 'objectif' | 'lieu' | 'emotion' | 'transformation_physique';
export const TYPES_EFFET: readonly TypeEffet[] = ['evenement', 'blessure', 'guerison', 'mort', 'objet_gagne', 'objet_perdu',
  'apprend', 'relation', 'objectif', 'lieu', 'emotion', 'transformation_physique'];

/** Ce qu'un chapitre change dans le monde : la mémoire narrative est la somme des effets des chapitres validés. */
export interface Effet {
  type: TypeEffet;
  /** Personnage concerné (identifiant), ou null pour un événement général. */
  sujet: string | null;
  /** Texte : la blessure, l'objet, l'information apprise, le lieu… */
  valeur: string;
  /** Second personnage (relation : « avec qui »). */
  cible?: string | null;
  /** Variation de relation (-3…+3) pour le type « relation ». */
  delta?: number;
}

export type TypeMoment = 'accroche' | 'humour' | 'emotion' | 'revelation' | 'tension' | 'partageable' | 'cliffhanger';
export const TYPES_MOMENT: readonly TypeMoment[] = ['accroche', 'humour', 'emotion', 'revelation', 'tension', 'partageable', 'cliffhanger'];

export interface FicheChapitre {
  objectif: string;
  resume: string;
  lienPrecedent: string;
  situationInitiale: string;
  accroche: string;
  evenementPrincipal: string;
  conflit: string;
  obstacles: string[];
  evolutionPersonnages: string[];
  informations: string[];
  indices: string[];
  climax: string;
  conclusion: string;
  cliffhanger: { type: string; texte: string };
  consequences: string[];
}

export interface Chapitre {
  id: string;
  numero: number;
  titre: string;
  saison: string;
  statut: StatutChapitre;
  fiche: FicheChapitre;
  /** Séquences : regroupent les scènes du scénario (indices des blocs « SCÈNE », à partir de 0). */
  sequences: { id: string; titre: string; scenes: number[] }[];
  /** Scénario du chapitre (syntaxe existante) : c'est lui que le studio 3D produit. */
  scenario: string;
  retouches: Retouches;
  effets: Effet[];
  moments: { t: number; type: TypeMoment; note: string }[];
  /** Version du chapitre : un chapitre validé n'est jamais modifié en silence (phase N3). */
  version: number;
  valideLe: string | null;
}

export interface Saison {
  id: string;
  numero: number;
  titre: string;
  theme: string;
  conflitCentral: string;
  antagoniste: string | null;
  intriguesSecondaires: string[];
  mysteres: string[];
  revelationsPrevues: string[];
  climax: string;
  conclusion: string;
  ouvertureSuite: string;
  /** Chapitres dans l'ordre. */
  chapitres: string[];
}

export interface Serie {
  titre: string;
  logline: string;
  saisons: Saison[];
}

/** Photographie de la mémoire narrative au moment où un chapitre est validé (remplie en phase N3). */
export interface Instantane {
  chapitre: string;
  version: number;
  date: string;
  donnees: Record<string, unknown>;
}

export interface Narration {
  mode: ModeNarration;
  univers: Univers;
  serie: Serie;
  personnages: Personnage[];
  mysteres: Mystere[];
  chapitres: Chapitre[];
  chapitreOuvert: string;
  memoire: { instantanes: Instantane[] };
}

// ---------- Protection des chapitres validés ----------

export class ChapitreVerrouille extends Error {
  constructor(chapitre: Chapitre) {
    super(`Le chapitre ${chapitre.numero} « ${chapitre.titre} » est validé : il ne peut plus être modifié directement. ` +
      'Crée une nouvelle version du chapitre (phase N3) pour le changer.');
    this.name = 'ChapitreVerrouille';
  }
}

/** Refuse toute modification d'un chapitre validé (règle : ne jamais modifier en silence un événement validé). */
export function verifierModifiable(c: Chapitre): void {
  if (c.statut === 'valide') throw new ChapitreVerrouille(c);
}

// ---------- Fabriques ----------

const vide = (): string[] => [];

export function nouvelUnivers(nom = ''): Univers {
  return {
    nom, epoque: '', contexte: '', geographie: '', societes: vide(), regles: vide(), organisations: vide(),
    conflits: vide(), technologies: vide(), histoire: [],
    identite: { directionArtistique: '', ambiance: '', universSonore: '', styleDialogue: '', codesVisuels: vide(), themes: vide(), musique: '' }
  };
}

export function nouvelleFichePersonnage(): FichePersonnage {
  return {
    identite: '', age: '', apparence: '', personnalite: '', famille: '', enfance: '', milieu: '',
    qualites: vide(), defauts: vide(), peurs: vide(), faiblesses: vide(), forces: vide(), objectifs: vide(),
    motivations: vide(), secrets: vide(), blessures: vide(), evolutionPrevue: ''
  };
}

export function nouvelleFicheSecrete(): FicheSecrete {
  return { identiteReelle: '', origines: '', vision: '', ressources: vide(), allies: vide(), plan: [], actionsPassees: vide(),
    actionsFutures: vide(), lienProtagoniste: '', revelations: [] };
}

export function nouvelleFicheChapitre(): FicheChapitre {
  return {
    objectif: '', resume: '', lienPrecedent: '', situationInitiale: '', accroche: '', evenementPrincipal: '', conflit: '',
    obstacles: vide(), evolutionPersonnages: vide(), informations: vide(), indices: vide(), climax: '', conclusion: '',
    cliffhanger: { type: '', texte: '' }, consequences: vide()
  };
}

export function nouvelleSaison(id: string, numero: number, titre = `Saison ${numero}`): Saison {
  return { id, numero, titre, theme: '', conflitCentral: '', antagoniste: null, intriguesSecondaires: vide(), mysteres: vide(),
    revelationsPrevues: vide(), climax: '', conclusion: '', ouvertureSuite: '', chapitres: vide() };
}

export function nouveauChapitre(id: string, saison: string, numero: number, titre: string, scenario: string, retouches?: Retouches): Chapitre {
  return {
    id, numero, titre, saison, statut: 'brouillon', fiche: nouvelleFicheChapitre(), sequences: [], scenario,
    retouches: retouches || { temps: {}, scenes: {} }, effets: [], moments: [], version: 1, valideLe: null
  };
}

export function nouveauPersonnage(id: string, nom: string, visuel = '', role: RolePersonnage = 'secondaire'): Personnage {
  return { id, nom, role, visuel, fiche: nouvelleFichePersonnage(), relations: [] };
}

export function nouveauMystere(id: string, question: string): Mystere {
  return { id, question, introduitAu: null, indices: [], faussesPistes: [], verite: '', savent: [], niveauSpectateur: 0,
    resolutionPrevue: null, resoluAu: null };
}

/** Identifiant court et stable, unique dans une liste existante (« ch-3 », « m-2 »…). */
export function nouvelIdentifiant(prefixe: string, existants: Iterable<string>): string {
  const pris = new Set(existants);
  let n = 1;
  while (pris.has(`${prefixe}-${n}`)) n++;
  return `${prefixe}-${n}`;
}

/** Une narration minimale autour d'un scénario existant (mode indépendant : comportement historique du studio). */
export function narrationIndependante(scenario: string, titre: string, retouches?: Retouches): Narration {
  const saison = nouvelleSaison('s-1', 1);
  const chapitre = nouveauChapitre('ch-1', saison.id, 1, titre, scenario, retouches);
  saison.chapitres.push(chapitre.id);
  return {
    mode: 'independant', univers: nouvelUnivers(), serie: { titre, logline: '', saisons: [saison] },
    personnages: [], mysteres: [], chapitres: [chapitre], chapitreOuvert: chapitre.id, memoire: { instantanes: [] }
  };
}

// ---------- Validation (structure et références) ----------

const estObjet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const estTexte = (x: unknown): x is string => typeof x === 'string';
const listeDeTextes = (x: unknown) => Array.isArray(x) && x.every(estTexte);

export function validerNarration(n: unknown): string[] {
  if (!estObjet(n)) return ['narration manquante'];
  const e: string[] = [];
  if (n.mode !== 'serie' && n.mode !== 'independant') e.push(`mode de narration invalide : ${String(n.mode)}`);
  if (!estObjet(n.univers)) e.push('univers manquant');
  else {
    for (const k of ['societes', 'regles', 'organisations', 'conflits', 'technologies'] as const) {
      if (!listeDeTextes(n.univers[k])) e.push(`univers : ${k} invalide`);
    }
    if (!Array.isArray(n.univers.histoire)) e.push('univers : histoire invalide');
  }
  const serie = n.serie as Partial<Serie> | undefined;
  const saisons = estObjet(serie) && Array.isArray(serie.saisons) ? serie.saisons : null;
  if (!saisons || !saisons.length) e.push('série sans saison');
  const chapitres = Array.isArray(n.chapitres) ? (n.chapitres as Chapitre[]) : null;
  if (!chapitres || !chapitres.length) { e.push('aucun chapitre'); return e; }
  const personnages = Array.isArray(n.personnages) ? (n.personnages as Personnage[]) : null;
  if (!personnages) e.push('personnages invalides');
  const mysteres = Array.isArray(n.mysteres) ? (n.mysteres as Mystere[]) : null;
  if (!mysteres) e.push('mystères invalides');

  const doublons = (ids: string[], quoi: string) => {
    const vus = new Set<string>();
    for (const id of ids) { if (vus.has(id)) e.push(`${quoi} en double : ${id}`); vus.add(id); }
    return vus;
  };
  const idsChapitres = doublons(chapitres.map(c => c.id), 'chapitre');
  const idsSaisons = doublons((saisons || []).map(s => s.id), 'saison');
  const idsPersonnages = doublons((personnages || []).map(p => p.id), 'personnage');
  doublons((mysteres || []).map(m => m.id), 'mystère');

  if (!idsChapitres.has(n.chapitreOuvert as string)) e.push(`chapitre ouvert inconnu : ${String(n.chapitreOuvert)}`);
  for (const s of saisons || []) {
    for (const c of s.chapitres) if (!idsChapitres.has(c)) e.push(`saison ${s.numero} : chapitre inconnu ${c}`);
    if (s.antagoniste && !idsPersonnages.has(s.antagoniste)) e.push(`saison ${s.numero} : antagoniste inconnu ${s.antagoniste}`);
  }
  for (const c of chapitres) {
    const ou = `chapitre ${c.numero ?? '?'} (${c.id})`;
    if (!estTexte(c.scenario)) e.push(`${ou} : scénario manquant`);
    if (!idsSaisons.has(c.saison)) e.push(`${ou} : saison inconnue ${c.saison}`);
    if (!STATUTS_CHAPITRE.includes(c.statut)) e.push(`${ou} : statut invalide ${String(c.statut)}`);
    if (!estObjet(c.fiche)) e.push(`${ou} : fiche manquante`);
    if (!estObjet(c.retouches)) e.push(`${ou} : retouches manquantes`);
    for (const f of c.effets || []) {
      if (!TYPES_EFFET.includes(f.type)) e.push(`${ou} : effet de type inconnu ${String(f.type)}`);
      if (f.sujet && !idsPersonnages.has(f.sujet)) e.push(`${ou} : effet sur un personnage inconnu ${f.sujet}`);
      if (f.cible && !idsPersonnages.has(f.cible)) e.push(`${ou} : effet vers un personnage inconnu ${f.cible}`);
    }
    for (const m of c.moments || []) if (!TYPES_MOMENT.includes(m.type)) e.push(`${ou} : moment de type inconnu ${String(m.type)}`);
  }
  for (const p of personnages || []) {
    if (!ROLES.includes(p.role)) e.push(`personnage ${p.id} : rôle invalide ${String(p.role)}`);
    if (!estObjet(p.fiche)) e.push(`personnage ${p.id} : fiche manquante`);
    for (const r of p.relations || []) if (!idsPersonnages.has(r.avec)) e.push(`personnage ${p.id} : relation avec un inconnu ${r.avec}`);
  }
  for (const m of mysteres || []) {
    const ou = `mystère ${m.id}`;
    for (const c of [m.introduitAu, m.resoluAu, ...m.indices.map(i => i.chapitre), ...m.faussesPistes.map(i => i.chapitre)]) {
      if (c && !idsChapitres.has(c)) e.push(`${ou} : chapitre inconnu ${c}`);
    }
    for (const p of m.savent) if (!idsPersonnages.has(p)) e.push(`${ou} : personnage inconnu ${p}`);
    if (![0, 1, 2, 3].includes(m.niveauSpectateur)) e.push(`${ou} : niveau du spectateur invalide`);
  }
  return e;
}
