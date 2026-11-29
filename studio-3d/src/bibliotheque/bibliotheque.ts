/*
 * Bibliothèque de personnages importés de Blender.
 *
 * Deux sources :
 * - un dossier choisi une fois (API File System Access de Chrome et Edge) : le studio le relit
 *   régulièrement, donc un personnage exporté depuis Blender apparaît tout seul ;
 * - des fichiers importés à la main (.glb + .studio.json), pour les autres navigateurs.
 * Chaque paire est validée, puis le .glb est décodé une fois (gabarit cloné à chaque utilisation).
 */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ManifestePersonnage, Modele } from '../personnages/rig-importe.js';
import { valider } from './manifeste.js';

export interface Entree {
  id: string;
  nom: string;
  source: 'dossier' | 'fichiers';
  manifeste: ManifestePersonnage | null;
  modele: Modele | null;
  erreur: string | null;
  signature: string;
}

// API File System Access : typée à la main (absente de certaines versions des définitions DOM).
interface Poignee { kind: 'file' | 'directory'; name: string }
interface PoigneeFichier extends Poignee { kind: 'file'; getFile(): Promise<File> }
interface PoigneeDossier extends Poignee {
  kind: 'directory';
  values(): AsyncIterable<PoigneeFichier | PoigneeDossier>;
  queryPermission(o: { mode: 'read' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'read' }): Promise<PermissionState>;
}

const BASE = 'studio3d-bibliotheque';

function stockage<T>(action: (magasin: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = 'readonly'): Promise<T | null> {
  return new Promise(ok => {
    try {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('poignees');
      r.onerror = () => ok(null);
      r.onsuccess = () => {
        try {
          const req = action(r.result.transaction('poignees', mode).objectStore('poignees'));
          req.onsuccess = () => ok(req.result ?? null);
          req.onerror = () => ok(null);
        } catch { ok(null); }
      };
    } catch { ok(null); }
  });
}

export class Bibliotheque {
  private entrees = new Map<string, Entree>();
  private dossier: PoigneeDossier | null = null;
  private ecouteurs = new Set<() => void>();
  private lecture: Promise<void> | null = null;
  private minuteur: ReturnType<typeof setInterval> | null = null;

  static get dossierPossible(): boolean {
    return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  }

  get nomDossier(): string | null { return this.dossier ? this.dossier.name : null; }

  get liste(): Entree[] { return [...this.entrees.values()].sort((a, b) => a.nom.localeCompare(b.nom)); }

  /** Modèles prêts à l'emploi, par identifiant. */
  get modeles(): Map<string, Modele> {
    const m = new Map<string, Modele>();
    for (const e of this.entrees.values()) if (e.modele) m.set(e.id, e.modele);
    return m;
  }

  abonner(f: () => void): () => void {
    this.ecouteurs.add(f);
    return () => this.ecouteurs.delete(f);
  }

  private notifier(): void { for (const f of this.ecouteurs) f(); }

  async choisirDossier(): Promise<void> {
    const choisir = (window as unknown as { showDirectoryPicker(o: object): Promise<PoigneeDossier> }).showDirectoryPicker;
    this.dossier = await choisir({ id: 'studio3d-bibliotheque', mode: 'read' });
    await stockage(m => m.put(this.dossier, 'dossier'), 'readwrite');
    await this.relire();
    this.surveiller();
  }

  /** Au démarrage : retrouve le dossier choisi la dernière fois. « permission » : il faut un clic pour le rouvrir. */
  async restaurer(): Promise<'ok' | 'permission' | 'aucun'> {
    if (!Bibliotheque.dossierPossible) return 'aucun';
    const poignee = await stockage<PoigneeDossier>(m => m.get('dossier'));
    if (!poignee) return 'aucun';
    this.dossier = poignee;
    const etat = await poignee.queryPermission({ mode: 'read' });
    if (etat !== 'granted') return 'permission';
    await this.relire();
    this.surveiller();
    return 'ok';
  }

  async reconnecter(): Promise<boolean> {
    if (!this.dossier) return false;
    const etat = await this.dossier.requestPermission({ mode: 'read' });
    if (etat !== 'granted') return false;
    await this.relire();
    this.surveiller();
    return true;
  }

  /** Relit le dossier toutes les quelques secondes quand la page est visible. */
  surveiller(intervalleMs = 4000): void {
    if (this.minuteur) return;
    this.minuteur = setInterval(() => {
      if (document.visibilityState === 'visible') this.relire().catch(() => {});
    }, intervalleMs);
  }

  relire(): Promise<void> {
    if (!this.dossier) return Promise.resolve();
    // Une seule lecture à la fois.
    this.lecture = this.lecture || this.lireDossier().finally(() => { this.lecture = null; });
    return this.lecture;
  }

  private async lireDossier(): Promise<void> {
    const fichiers: File[] = [];
    const parcourir = async (d: PoigneeDossier, profondeur: number) => {
      for await (const p of d.values()) {
        if (p.kind === 'file' && /\.(glb|studio\.json)$/i.test(p.name)) fichiers.push(await p.getFile());
        else if (p.kind === 'directory' && profondeur < 2) await parcourir(p, profondeur + 1);
      }
    };
    await parcourir(this.dossier!, 0);
    const vus = await this.integrer(fichiers, 'dossier');
    let change = vus.change;
    for (const [id, e] of this.entrees) {
      if (e.source === 'dossier' && !vus.ids.has(id)) { this.entrees.delete(id); change = true; }
    }
    if (change) this.notifier();
  }

  async importerFichiers(liste: FileList | File[]): Promise<void> {
    const r = await this.integrer([...liste], 'fichiers');
    if (r.change) this.notifier();
  }

  /** Associe chaque manifeste à son .glb, puis décode les paires nouvelles ou modifiées. */
  private async integrer(fichiers: File[], source: Entree['source']): Promise<{ ids: Set<string>; change: boolean }> {
    const ids = new Set<string>();
    let change = false;
    const glbs = new Map(fichiers.filter(f => /\.glb$/i.test(f.name)).map(f => [f.name, f]));
    for (const f of fichiers.filter(x => /\.studio\.json$/i.test(x.name))) {
      let manifeste: ManifestePersonnage | null = null;
      let erreur: string | null = null;
      try {
        manifeste = JSON.parse(await f.text());
        const v = valider(manifeste);
        if (!v.ok) erreur = v.erreurs.join(' ; ');
      } catch {
        erreur = 'manifeste illisible (JSON invalide)';
      }
      const id = manifeste && typeof manifeste.id === 'string' ? manifeste.id : f.name.replace(/\.studio\.json$/i, '');
      ids.add(id);
      const glb = manifeste ? glbs.get(manifeste.fichier) : undefined;
      if (!erreur && !glb) erreur = `fichier ${manifeste!.fichier} introuvable à côté du manifeste`;
      const signature = `${f.lastModified}:${f.size}|${glb ? `${glb.lastModified}:${glb.size}` : '-'}`;
      const ancienne = this.entrees.get(id);
      if (ancienne && ancienne.signature === signature) continue;
      let modele: Modele | null = null;
      if (!erreur && manifeste && glb) {
        try {
          const gltf = await new GLTFLoader().parseAsync(await glb.arrayBuffer(), '');
          modele = { manifeste, scene: gltf.scene, animations: gltf.animations };
        } catch (e) {
          erreur = 'modèle .glb illisible : ' + (e as Error).message;
        }
      }
      this.entrees.set(id, { id, nom: manifeste?.nom || id, source, manifeste, modele, erreur, signature });
      change = true;
    }
    return { ids, change };
  }
}
