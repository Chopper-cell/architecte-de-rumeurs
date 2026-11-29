/*
 * Manifeste d'un personnage exporté par l'add-on Blender (format « studio-personnage/1 »).
 * Il accompagne le fichier .glb et décrit ce que le studio doit savoir pour l'animer.
 */
import type { ManifestePersonnage } from '../personnages/rig-importe.js';

export const FORMAT_MANIFESTE = 'studio-personnage/1';
export const FORMAT_SQUELETTE = 'studio-humanoide/1';

/** Os indispensables du squelette de référence (miroir de blender/studio3d/squelette.py). */
export const OS_OBLIGATOIRES = ['bassin', 'colonne', 'cou', 'tete', 'bras.L', 'avant_bras.L', 'main.L', 'bras.R', 'avant_bras.R',
  'main.R', 'cuisse.L', 'jambe.L', 'pied.L', 'cuisse.R', 'jambe.R', 'pied.R'];

export function valider(objet: unknown): { ok: boolean; erreurs: string[] } {
  const erreurs: string[] = [];
  const m = objet as Partial<ManifestePersonnage> | null;
  if (!m || typeof m !== 'object') return { ok: false, erreurs: ['le manifeste n\'est pas un objet JSON'] };
  if (m.format !== FORMAT_MANIFESTE) erreurs.push(`format attendu « ${FORMAT_MANIFESTE} », reçu « ${String(m.format)} »`);
  if (typeof m.id !== 'string' || !/^[a-z0-9_]+$/.test(m.id)) erreurs.push('identifiant invalide (lettres minuscules, chiffres, « _ »)');
  if (typeof m.fichier !== 'string' || !/\.glb$/i.test(m.fichier)) erreurs.push('fichier .glb non indiqué');
  if (m.squelette !== FORMAT_SQUELETTE) erreurs.push(`squelette attendu « ${FORMAT_SQUELETTE} »`);
  if (!m.os || typeof m.os !== 'object') erreurs.push('correspondance des os absente');
  else {
    const absents = OS_OBLIGATOIRES.filter(o => !(o in (m.os as Record<string, string>)));
    if (absents.length) erreurs.push('os indispensables absents : ' + absents.join(', '));
  }
  return { ok: erreurs.length === 0, erreurs };
}
