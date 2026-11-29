/*
 * Document de projet : la source de vérité unique du studio.
 * Tout ce qui définit une production est ici ; le moteur 3D, l'interface et (plus tard) l'IA
 * le lisent, et ne le modifient que par des commandes (voir commandes.ts).
 *
 * Le format est versionné : chaque fichier ancien est migré vers la version courante au chargement.
 *
 * Version 3 (studio de séries) : le projet contient une narration (univers, série, saisons, chapitres,
 * personnages, mystères, mémoire). Chaque chapitre porte son scénario et ses retouches ; le studio 3D
 * travaille sur le « chapitre ouvert » (voir chapitreCourant, scenarioCourant, retouchesCourantes).
 */
import { narrationIndependante, validerNarration, type Chapitre, type Narration } from '../narration/modele.js';

export const FORMAT_PROJET = 'studio-projet';
export const VERSION_PROJET = 3;

export type FormatImage = '16:9' | '9:16';
export type MoteurVoix = 'aucune' | 'navigateur' | 'piper';

export interface ReglagesProjet {
  /** Format de sortie principal (le 9:16 sera pleinement géré en phase 3a). */
  format: FormatImage;
  voix: MoteurVoix;
  sousTitres: boolean;
  cinemascope: boolean;
  vfx: boolean;
  /** Résolution de rendu, « largeurxhauteur ». */
  resolution: string;
}

/** Cadrage choisi à la main pour un temps (types : voir TYPES_CADRE du réalisateur). */
export interface CadreRetouche {
  type: string;
  sujet?: string | null;
  cible?: string | null;
}

/** Retouches d'un temps du plan (réplique, action, pause, établissement, titre, fin), repéré par sa clé stable. */
export interface RetoucheTemps {
  /** Durée imposée en secondes. */
  duree?: number;
  /** Plan de caméra imposé (remplace le choix automatique et ses plans de réaction). */
  plan?: CadreRetouche;
  /** Coupe : à la fraction k (0–1) du temps, on passe sur un second plan. */
  coupe?: { k: number; plan: CadreRetouche };
}

/** Retouches d'une scène, repérée par son numéro d'ordre (0, 1, 2…). */
export interface RetoucheScene {
  decor?: string;
  eclairage?: string;
  /** Positions de départ au sol [x, z] en mètres, par identifiant de personnage. */
  positions?: Record<string, [number, number]>;
}

/** Ce que le réalisateur a changé à la main par rapport au plan automatique. */
export interface Retouches {
  temps: Record<string, RetoucheTemps>;
  scenes: Record<string, RetoucheScene>;
}

export function retouchesVides(): Retouches {
  return { temps: {}, scenes: {} };
}

export interface Projet {
  format: typeof FORMAT_PROJET;
  version: number;
  /** Titre du projet : titre de la série (mode série) ou du scénario (mode indépendant). */
  titre: string;
  reglages: ReglagesProjet;
  /** Version 3 : univers, série, saisons, chapitres (chacun avec son scénario et ses retouches), personnages… */
  narration: Narration;
  creeLe: string;
  modifieLe: string;
}

/** Chapitre ouvert dans le studio 3D. */
export function chapitreCourant(p: Projet): Chapitre {
  return p.narration.chapitres.find(c => c.id === p.narration.chapitreOuvert) || p.narration.chapitres[0];
}

/** Scénario du chapitre ouvert (ce que le studio 3D produit). */
export function scenarioCourant(p: Projet): string {
  return chapitreCourant(p).scenario;
}

/** Retouches du réalisateur du chapitre ouvert. */
export function retouchesCourantes(p: Projet): Retouches {
  return chapitreCourant(p).retouches;
}

export const REGLAGES_PAR_DEFAUT: Readonly<ReglagesProjet> = Object.freeze({
  format: '16:9',
  voix: 'navigateur',
  sousTitres: true,
  cinemascope: true,
  vfx: true,
  resolution: '1280x720'
});

const FORMATS: readonly FormatImage[] = ['16:9', '9:16'];
const MOTEURS: readonly MoteurVoix[] = ['aucune', 'navigateur', 'piper'];

export function nouveauProjet(scenario = '', maintenant = new Date()): Projet {
  const date = maintenant.toISOString();
  return {
    format: FORMAT_PROJET,
    version: VERSION_PROJET,
    titre: titreDuScenario(scenario),
    reglages: { ...REGLAGES_PAR_DEFAUT },
    narration: narrationIndependante(scenario, titreDuScenario(scenario)),
    creeLe: date,
    modifieLe: date
  };
}

/** Titre déclaré par « TITRE: … » dans le scénario, sinon « Sans titre ». */
export function titreDuScenario(scenario: string): string {
  const m = /^\s*titre\s*:\s*(.+)$/im.exec(scenario);
  return m ? m[1].trim() : 'Sans titre';
}

export interface ResultatValidation {
  ok: boolean;
  erreurs: string[];
}

/** Vérifie qu'un objet est un projet de la version courante, champ par champ. */
export function valider(objet: unknown): ResultatValidation {
  const erreurs: string[] = [];
  const o = objet as Partial<Projet> | null;
  if (!o || typeof o !== 'object') return { ok: false, erreurs: ['le projet n\'est pas un objet JSON'] };
  if (o.format !== FORMAT_PROJET) erreurs.push(`format attendu « ${FORMAT_PROJET} »`);
  if (o.version !== VERSION_PROJET) erreurs.push(`version attendue ${VERSION_PROJET}, reçue ${String(o.version)}`);
  if (typeof o.titre !== 'string') erreurs.push('titre manquant');
  for (const champ of ['creeLe', 'modifieLe'] as const) {
    if (typeof o[champ] !== 'string' || Number.isNaN(Date.parse(o[champ] as string))) erreurs.push(`date ${champ} invalide`);
  }
  const r = o.reglages as Partial<ReglagesProjet> | undefined;
  if (!r || typeof r !== 'object') erreurs.push('réglages manquants');
  else {
    if (!FORMATS.includes(r.format as FormatImage)) erreurs.push(`format d'image invalide : ${String(r.format)}`);
    if (!MOTEURS.includes(r.voix as MoteurVoix)) erreurs.push(`moteur de voix invalide : ${String(r.voix)}`);
    for (const b of ['sousTitres', 'cinemascope', 'vfx'] as const) if (typeof r[b] !== 'boolean') erreurs.push(`réglage ${b} invalide`);
    if (typeof r.resolution !== 'string' || !/^\d{3,4}x\d{3,4}$/.test(r.resolution)) erreurs.push(`résolution invalide : ${String(r.resolution)}`);
  }
  const n = validerNarration(o.narration);
  erreurs.push(...n);
  if (!n.length) {
    for (const c of (o.narration as Narration).chapitres) {
      erreurs.push(...validerRetouches(c.retouches).map(x => `chapitre ${c.numero} : ${x}`));
    }
  }
  return { ok: erreurs.length === 0, erreurs };
}

const estObjet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const estNombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function validerCadre(c: unknown, ou: string): string[] {
  if (!estObjet(c) || typeof c.type !== 'string') return [`${ou} : plan invalide`];
  for (const k of ['sujet', 'cible'] as const) {
    if (c[k] !== undefined && c[k] !== null && typeof c[k] !== 'string') return [`${ou} : ${k} invalide`];
  }
  return [];
}

function validerRetouches(r: unknown): string[] {
  if (!estObjet(r) || !estObjet(r.temps) || !estObjet(r.scenes)) return ['retouches manquantes ou invalides'];
  const erreurs: string[] = [];
  for (const [cle, x] of Object.entries(r.temps)) {
    const ou = `retouche « ${cle} »`;
    if (!estObjet(x)) { erreurs.push(`${ou} invalide`); continue; }
    if (x.duree !== undefined && (!estNombre(x.duree) || x.duree <= 0)) erreurs.push(`${ou} : durée invalide`);
    if (x.plan !== undefined) erreurs.push(...validerCadre(x.plan, ou));
    if (x.coupe !== undefined) {
      if (!estObjet(x.coupe) || !estNombre(x.coupe.k) || x.coupe.k <= 0 || x.coupe.k >= 1) erreurs.push(`${ou} : coupe invalide`);
      else erreurs.push(...validerCadre(x.coupe.plan, ou));
    }
  }
  for (const [cle, x] of Object.entries(r.scenes)) {
    const ou = `retouche de la scène ${cle}`;
    if (!/^\d+$/.test(cle) || !estObjet(x)) { erreurs.push(`${ou} invalide`); continue; }
    for (const k of ['decor', 'eclairage'] as const) if (x[k] !== undefined && typeof x[k] !== 'string') erreurs.push(`${ou} : ${k} invalide`);
    if (x.positions !== undefined) {
      if (!estObjet(x.positions)) erreurs.push(`${ou} : positions invalides`);
      else for (const [id, p] of Object.entries(x.positions)) {
        if (!Array.isArray(p) || p.length !== 2 || !p.every(estNombre)) erreurs.push(`${ou} : position de ${id} invalide`);
      }
    }
  }
  return erreurs;
}

/**
 * Migre n'importe quelle version connue vers la version courante.
 * Version 0 : simple texte de scénario (ancien enregistrement automatique du prototype).
 */
export function migrer(donnees: unknown, maintenant = new Date()): Projet {
  if (typeof donnees === 'string') return nouveauProjet(donnees, maintenant);
  const o = donnees as Partial<Projet> | null;
  if (!o || typeof o !== 'object' || o.format !== FORMAT_PROJET) {
    throw new Error('Ce fichier n\'est pas un projet du studio.');
  }
  if (typeof o.version !== 'number' || o.version > VERSION_PROJET) {
    throw new Error(`Version de projet non prise en charge (${String(o.version)}) : mets le studio à jour.`);
  }
  let projet: Projet;
  if (o.version < 3) {
    // Versions 1 et 2 : un scénario unique (et ses retouches en v2) → une série en mode indépendant,
    // avec un seul chapitre qui reprend tout. Rien n'est perdu.
    const ancien = o as Partial<Projet> & { scenario?: unknown; retouches?: Partial<Retouches> };
    const scenario = typeof ancien.scenario === 'string' ? ancien.scenario : '';
    const r = ancien.retouches;
    const retouches = { temps: { ...((r && r.temps) || {}) }, scenes: { ...((r && r.scenes) || {}) } };
    const titre = typeof o.titre === 'string' ? o.titre : titreDuScenario(scenario);
    const { scenario: _s, retouches: _r, ...reste } = ancien;
    projet = {
      ...nouveauProjet(scenario, maintenant),
      ...reste,
      titre,
      reglages: { ...REGLAGES_PAR_DEFAUT, ...(o.reglages || {}) },
      narration: narrationIndependante(scenario, titre, retouches),
      version: VERSION_PROJET,
      format: FORMAT_PROJET
    } as Projet;
  } else {
    // Version 3 : on complète seulement les réglages absents (tolérance aux fichiers édités à la main).
    projet = { ...o, reglages: { ...REGLAGES_PAR_DEFAUT, ...(o.reglages || {}) }, format: FORMAT_PROJET } as Projet;
  }
  const v = valider(projet);
  if (!v.ok) throw new Error('Projet invalide : ' + v.erreurs.join(' ; '));
  return projet;
}

export function serialiser(projet: Projet): string {
  return JSON.stringify(projet, null, 2);
}

export function charger(texte: string, maintenant = new Date()): Projet {
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    throw new Error('Le fichier n\'est pas du JSON valide.');
  }
  return migrer(donnees, maintenant);
}
