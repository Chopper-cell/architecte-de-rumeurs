/*
 * Commandes et historique.
 * Toute modification du projet passe par une commande : l'interface aujourd'hui, l'IA demain.
 * Une commande est une fonction pure (projet → nouveau projet), ce qui donne gratuitement
 * l'annulation, le rétablissement et la garantie que personne ne modifie le projet « en douce ».
 */
import { titreDuScenario, type FormatImage, type Projet, type ReglagesProjet } from './projet.js';

export interface Commande {
  /** Identifiant du type, pour le journal et les tests. */
  type: string;
  /** Texte affiché dans l'interface (« Annuler : modifier le scénario »). */
  description: string;
  /** Deux commandes successives de même clé de fusion (frappe continue) ne font qu'une étape d'annulation. */
  fusion?: string;
  appliquer(projet: Projet): Projet;
}

function touche(projet: Projet, changements: Partial<Projet>, maintenant: Date): Projet {
  return { ...projet, ...changements, modifieLe: maintenant.toISOString() };
}

export function modifierScenario(texte: string, maintenant = new Date()): Commande {
  return {
    type: 'modifier-scenario',
    description: 'modifier le scénario',
    fusion: 'scenario',
    appliquer: p => touche(p, { scenario: texte, titre: titreDuScenario(texte) }, maintenant)
  };
}

export function reglerOption<K extends keyof ReglagesProjet>(cle: K, valeur: ReglagesProjet[K], maintenant = new Date()): Commande {
  return {
    type: 'regler-option',
    description: `régler « ${String(cle)} »`,
    appliquer: p => touche(p, { reglages: { ...p.reglages, [cle]: valeur } }, maintenant)
  };
}

/** Change le format de sortie et la résolution associée en une seule commande (une seule annulation). */
export function changerFormat(format: FormatImage, resolution: string, maintenant = new Date()): Commande {
  return {
    type: 'changer-format',
    description: `passer en ${format}`,
    appliquer: p => touche(p, { reglages: { ...p.reglages, format, resolution } }, maintenant)
  };
}

export function remplacerProjet(projet: Projet, description = 'ouvrir un projet'): Commande {
  return { type: 'remplacer-projet', description, appliquer: () => projet };
}

export type Ecouteur = (projet: Projet, origine: 'execution' | 'annulation' | 'retablissement') => void;

export class Historique {
  private passe: { projet: Projet; commande: Commande; quand: number }[] = [];
  private futur: { projet: Projet; commande: Commande }[] = [];
  private ecouteurs = new Set<Ecouteur>();

  constructor(private courant: Projet, private readonly limite = 200, private readonly delaiFusionMs = 1500) {}

  get projet(): Projet {
    return this.courant;
  }

  executer(commande: Commande, quand = Date.now()): Projet {
    const suivant = commande.appliquer(this.courant);
    if (suivant === this.courant) return this.courant;
    const dernier = this.passe[this.passe.length - 1];
    const fusionner = !!commande.fusion && !!dernier && dernier.commande.fusion === commande.fusion &&
      quand - dernier.quand <= this.delaiFusionMs && this.futur.length === 0;
    if (fusionner) {
      // On garde l'état d'avant la première frappe : une seule annulation défait toute la saisie.
      dernier.quand = quand;
    } else {
      this.passe.push({ projet: this.courant, commande, quand });
      if (this.passe.length > this.limite) this.passe.shift();
    }
    this.futur = [];
    this.courant = suivant;
    this.notifier('execution');
    return suivant;
  }

  peutAnnuler(): boolean { return this.passe.length > 0; }
  peutRetablir(): boolean { return this.futur.length > 0; }

  /** Description de la prochaine action annulable, pour l'interface. */
  prochaineAnnulation(): string | null {
    const d = this.passe[this.passe.length - 1];
    return d ? d.commande.description : null;
  }

  prochainRetablissement(): string | null {
    const f = this.futur[this.futur.length - 1];
    return f ? f.commande.description : null;
  }

  annuler(): Projet {
    const d = this.passe.pop();
    if (!d) return this.courant;
    this.futur.push({ projet: this.courant, commande: d.commande });
    this.courant = d.projet;
    this.notifier('annulation');
    return this.courant;
  }

  retablir(): Projet {
    const f = this.futur.pop();
    if (!f) return this.courant;
    this.passe.push({ projet: this.courant, commande: f.commande, quand: 0 });
    this.courant = f.projet;
    this.notifier('retablissement');
    return this.courant;
  }

  /** Remet l'historique à zéro (nouveau projet ouvert). */
  reinitialiser(projet: Projet): void {
    this.passe = [];
    this.futur = [];
    this.courant = projet;
    this.notifier('execution');
  }

  abonner(ecouteur: Ecouteur): () => void {
    this.ecouteurs.add(ecouteur);
    return () => this.ecouteurs.delete(ecouteur);
  }

  private notifier(origine: 'execution' | 'annulation' | 'retablissement'): void {
    for (const e of this.ecouteurs) e(this.courant, origine);
  }
}
