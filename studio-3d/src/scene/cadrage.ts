/*
 * Cadrage par format.
 * Une scène stocke des intentions de cadrage (« gros plan sur Bruno », « plan à deux »…) ; ce module
 * adapte ces intentions et l'optique de la caméra au format de sortie, pour produire une vidéo
 * verticale 9:16 à partir de la même scène que la version 16:9, sans la reconstruire.
 */

export type Format = '16:9' | '9:16';

export interface Cadre {
  type: string;
  sujet?: string | null;
  cible?: string | null;
  [cle: string]: unknown;
}

export const RATIO: Record<Format, number> = { '16:9': 16 / 9, '9:16': 9 / 16 };

/**
 * Part de la largeur de champ du plan 16:9 que l'on conserve en vertical, par type de plan.
 * Les plans serrés (null) gardent leur focale : un visage tient naturellement dans un cadre vertical.
 */
const COUVERTURE_VERTICALE: Record<string, number | null> = {
  titre: 0.72, large: 0.72, grue: 0.72, travelling: 0.75, deux: 0.85,
  moyen: null, gros_plan: null, amorce: null, plongee: null, contre_plongee: null
};

/** Focale verticale maximale (degrés) : au-delà, on recule la caméra plutôt que d'élargir (déformations). */
export const FOCALE_MAX_VERTICALE = 62;

/**
 * Adapte l'intention de cadrage au format.
 * En 9:16, deux personnages côte à côte ne tiennent pas lisiblement : pendant un dialogue, le plan à
 * deux devient un champ/contrechamp en amorce sur le locuteur.
 */
export function adapterIntention(cadre: Cadre, format: Format, contexte: { dialogue: boolean }): Cadre {
  if (format !== '9:16') return cadre;
  if (cadre.type === 'deux' && contexte.dialogue && cadre.sujet && cadre.cible) {
    return { ...cadre, type: 'amorce', vertical: true };
  }
  return cadre;
}

const rad = (d: number) => d * Math.PI / 180;
const deg = (r: number) => r * 180 / Math.PI;

/**
 * Convertit la focale verticale d'un plan conçu en 16:9 vers le format cible.
 * Renvoie la nouvelle focale verticale et le facteur de recul de la caméra (distance multipliée).
 */
export function convertirOptique(type: string, focale: number, format: Format): { focale: number; recul: number } {
  if (format === '16:9') return { focale, recul: 1 };
  const couverture = COUVERTURE_VERTICALE[type];
  if (couverture == null) return { focale, recul: 1 };
  const champ169 = 2 * Math.atan(Math.tan(rad(focale) / 2) * RATIO['16:9']);
  const champCible = champ169 * couverture;
  const focaleCible = deg(2 * Math.atan(Math.tan(champCible / 2) / RATIO['9:16']));
  if (focaleCible <= FOCALE_MAX_VERTICALE) return { focale: focaleCible, recul: 1 };
  const champPlafonne = 2 * Math.atan(Math.tan(rad(FOCALE_MAX_VERTICALE) / 2) * RATIO['9:16']);
  return { focale: FOCALE_MAX_VERTICALE, recul: Math.tan(champCible / 2) / Math.tan(champPlafonne / 2) };
}

/** Résolutions proposées par format (aperçu et export). */
export const RESOLUTIONS: Record<Format, { valeur: string; nom: string }[]> = {
  '16:9': [{ valeur: '1280x720', nom: '1280 × 720' }, { valeur: '1920x1080', nom: '1920 × 1080' }, { valeur: '854x480', nom: '854 × 480' }],
  '9:16': [{ valeur: '720x1280', nom: '720 × 1280' }, { valeur: '1080x1920', nom: '1080 × 1920' }, { valeur: '540x960', nom: '540 × 960' }]
};

/** Résolution d'export finale de chaque format (TikTok / YouTube Shorts : 1080 × 1920). */
export const RESOLUTION_EXPORT: Record<Format, [number, number]> = { '16:9': [1920, 1080], '9:16': [1080, 1920] };
