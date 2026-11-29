/*
 * Document de projet : la source de vérité unique du studio.
 * Tout ce qui définit une production est ici ; le moteur 3D, l'interface et (plus tard) l'IA
 * le lisent, et ne le modifient que par des commandes (voir commandes.ts).
 *
 * Le format est versionné : chaque fichier ancien est migré vers la version courante au chargement.
 */

export const FORMAT_PROJET = 'studio-projet';
export const VERSION_PROJET = 1;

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

export interface Projet {
  format: typeof FORMAT_PROJET;
  version: number;
  titre: string;
  /** Texte du scénario (syntaxe décrite dans le README). */
  scenario: string;
  reglages: ReglagesProjet;
  creeLe: string;
  modifieLe: string;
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
    scenario,
    reglages: { ...REGLAGES_PAR_DEFAUT },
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
  if (typeof o.scenario !== 'string') erreurs.push('scénario manquant');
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
  return { ok: erreurs.length === 0, erreurs };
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
  // Version 1 : on complète les réglages absents par les valeurs par défaut (tolérance aux fichiers édités à la main).
  const projet: Projet = {
    ...nouveauProjet(typeof o.scenario === 'string' ? o.scenario : '', maintenant),
    ...o,
    reglages: { ...REGLAGES_PAR_DEFAUT, ...(o.reglages || {}) },
    version: VERSION_PROJET,
    format: FORMAT_PROJET
  } as Projet;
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
