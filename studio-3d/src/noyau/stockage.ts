/*
 * Enregistrement automatique et copies de sécurité (phase N1).
 *
 * - « courant » : le projet en cours, réécrit à chaque modification (après un court délai, côté interface).
 * - « copie:<date ISO> » : copies horodatées, au plus une toutes les `intervalleCopieMs`, et à la demande
 *   (avant une opération risquée : ouverture d'un autre projet, validation d'un chapitre…). Les plus anciennes
 *   sont supprimées au-delà de `copiesMax`.
 *
 * Le support est interchangeable : IndexedDB dans le navigateur (bien plus de place que localStorage),
 * mémoire pour les tests. Le fichier .studio.json téléchargé reste la sauvegarde de référence.
 */
import { charger, serialiser, type Projet } from './projet.js';

export interface Support {
  lire(cle: string): Promise<string | null>;
  ecrire(cle: string, valeur: string): Promise<void>;
  supprimer(cle: string): Promise<void>;
  cles(): Promise<string[]>;
}

export function supportMemoire(): Support {
  const m = new Map<string, string>();
  return {
    async lire(cle) { return m.has(cle) ? m.get(cle)! : null; },
    async ecrire(cle, valeur) { m.set(cle, valeur); },
    async supprimer(cle) { m.delete(cle); },
    async cles() { return [...m.keys()]; }
  };
}

export function supportIndexedDB(nomBase = 'studio3d-projets'): Support {
  const ouvrir = () => new Promise<IDBDatabase>((resoudre, rejeter) => {
    const r = indexedDB.open(nomBase, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('projets');
    r.onsuccess = () => resoudre(r.result);
    r.onerror = () => rejeter(r.error);
  });
  let base: Promise<IDBDatabase> | null = null;
  const transaction = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
    base = base || ouvrir();
    const db = await base;
    return new Promise<T>((resoudre, rejeter) => {
      const req = f(db.transaction('projets', mode).objectStore('projets'));
      req.onsuccess = () => resoudre(req.result);
      req.onerror = () => rejeter(req.error);
    });
  };
  return {
    async lire(cle) { return (await transaction<string | undefined>('readonly', s => s.get(cle))) ?? null; },
    async ecrire(cle, valeur) { await transaction('readwrite', s => s.put(valeur, cle)); },
    async supprimer(cle) { await transaction('readwrite', s => s.delete(cle)); },
    async cles() { return (await transaction<IDBValidKey[]>('readonly', s => s.getAllKeys())).map(String); }
  };
}

export interface Copie {
  cle: string;
  date: string;
  titre: string;
  chapitres: number;
  raison: string;
}

const COURANT = 'courant';
const PREFIXE = 'copie:';

export class Stockage {
  private derniereCopie = 0;

  constructor(private readonly support: Support,
              private readonly options: { copiesMax?: number; intervalleCopieMs?: number } = {}) {}

  get copiesMax() { return this.options.copiesMax ?? 30; }
  get intervalleCopieMs() { return this.options.intervalleCopieMs ?? 10 * 60 * 1000; }

  /** Projet en cours, migré vers la version courante ; null s'il n'y en a pas ou s'il est illisible. */
  async chargerCourant(): Promise<{ projet: Projet | null; erreur: string | null }> {
    const texte = await this.support.lire(COURANT);
    if (!texte) return { projet: null, erreur: null };
    try { return { projet: charger(texte), erreur: null }; } catch (e) { return { projet: null, erreur: (e as Error).message }; }
  }

  /** Enregistre le projet ; crée une copie horodatée si la dernière date de plus de l'intervalle (ou si `raison` est donnée). */
  async enregistrer(projet: Projet, maintenant = new Date(), raison?: string): Promise<Copie | null> {
    const texte = serialiser(projet);
    await this.support.ecrire(COURANT, texte);
    if (!raison && maintenant.getTime() - this.derniereCopie < this.intervalleCopieMs) return null;
    return this.copier(projet, maintenant, raison || 'automatique', texte);
  }

  async copier(projet: Projet, maintenant = new Date(), raison = 'manuelle', texte = serialiser(projet)): Promise<Copie> {
    let date = maintenant.toISOString();
    const existantes = new Set(await this.support.cles());
    while (existantes.has(PREFIXE + date)) date = new Date(Date.parse(date) + 1).toISOString();
    const enveloppe = JSON.stringify({ raison, projet: JSON.parse(texte) });
    await this.support.ecrire(PREFIXE + date, enveloppe);
    this.derniereCopie = maintenant.getTime();
    // On ne garde que les copiesMax plus récentes.
    const copies = (await this.support.cles()).filter(c => c.startsWith(PREFIXE)).sort();
    for (const c of copies.slice(0, Math.max(0, copies.length - this.copiesMax))) await this.support.supprimer(c);
    return { cle: PREFIXE + date, date, titre: projet.titre, chapitres: projet.narration.chapitres.length, raison };
  }

  /** Copies, de la plus récente à la plus ancienne. */
  async copies(): Promise<Copie[]> {
    const cles = (await this.support.cles()).filter(c => c.startsWith(PREFIXE)).sort().reverse();
    const liste: Copie[] = [];
    for (const cle of cles) {
      try {
        const e = JSON.parse((await this.support.lire(cle)) || '{}');
        const p = e.projet || {};
        const chapitres = p.narration && Array.isArray(p.narration.chapitres) ? p.narration.chapitres.length : 1;
        liste.push({ cle, date: cle.slice(PREFIXE.length), titre: String(p.titre || 'Sans titre'), chapitres, raison: String(e.raison || '') });
      } catch { /* copie illisible : ignorée */ }
    }
    return liste;
  }

  /** Projet contenu dans une copie (migré vers la version courante). */
  async lireCopie(cle: string): Promise<Projet> {
    const texte = await this.support.lire(cle);
    if (!texte) throw new Error('Copie introuvable.');
    return charger(JSON.stringify(JSON.parse(texte).projet));
  }
}
