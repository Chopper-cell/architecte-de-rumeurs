/*
 * Sous-titres façon TikTok : la réplique est découpée en courts morceaux (quelques mots),
 * affichés l'un après l'autre, avec le mot en cours de prononciation mis en valeur.
 * Le minutage des mots suit leur longueur et la ponctuation (pauses) sur la durée de la réplique.
 */

export interface MotMinute {
  mot: string;
  debut: number;
  fin: number;
  segment: number;
}

export interface Minutage {
  segments: string[][];
  mots: MotMinute[];
}

/** Découpe en morceaux de `maxMots` mots ou `maxCaracteres` caractères au plus, en coupant après la ponctuation forte. */
export function segmenter(texte: string, maxCaracteres = 20, maxMots = 4): string[][] {
  const mots = texte.split(/\s+/).filter(Boolean);
  const segments: string[][] = [];
  let courant: string[] = [];
  for (const mot of mots) {
    const longueur = [...courant, mot].join(' ').length;
    if (courant.length && (courant.length >= maxMots || longueur > maxCaracteres)) {
      segments.push(courant);
      courant = [];
    }
    courant.push(mot);
    if (/[.!?…;:]$/.test(mot)) { segments.push(courant); courant = []; }
  }
  if (courant.length) segments.push(courant);
  return segments;
}

function poids(mot: string): number {
  let p = mot.replace(/[^\p{L}\p{N}]/gu, '').length + 1;
  if (/[,;:]$/.test(mot)) p += 3;
  if (/[.!?…]$/.test(mot)) p += 5;
  return p;
}

/** Répartit la durée [debut, fin] entre les mots, proportionnellement à leur poids. */
export function minuter(texte: string, debut: number, fin: number, marge = 0.1): Minutage {
  const segments = segmenter(texte);
  const liste = segments.flatMap((s, i) => s.map(mot => ({ mot, segment: i })));
  const total = liste.reduce((s, x) => s + poids(x.mot), 0) || 1;
  const duree = Math.max(0.1, fin - debut - marge);
  let t = debut;
  const mots = liste.map(x => {
    const d = duree * poids(x.mot) / total;
    const m = { ...x, debut: t, fin: t + d };
    t += d;
    return m;
  });
  return { segments, mots };
}

/** Morceau affiché et index du mot actif (dans le morceau) à l'instant t, ou null hors réplique. */
export function etatA(minutage: Minutage, t: number): { mots: string[]; actif: number } | null {
  const { mots, segments } = minutage;
  if (!mots.length || t < mots[0].debut) return null;
  let i = mots.findIndex(m => t < m.fin);
  if (i < 0) i = mots.length - 1;
  const seg = mots[i].segment;
  const premier = mots.findIndex(m => m.segment === seg);
  return { mots: segments[seg], actif: i - premier };
}
