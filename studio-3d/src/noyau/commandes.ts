/*
 * Commandes et historique.
 * Toute modification du projet passe par une commande : l'interface aujourd'hui, l'IA demain.
 * Une commande est une fonction pure (projet → nouveau projet), ce qui donne gratuitement
 * l'annulation, le rétablissement et la garantie que personne ne modifie le projet « en douce ».
 */
import { chapitreCourant, titreDuScenario, type FormatImage, type Projet, type ReglagesProjet, type Retouches, type RetoucheScene, type RetoucheTemps } from './projet.js';
import { verifierModifiable, type Chapitre } from '../narration/modele.js';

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

/** Modifie le chapitre ouvert (scénario, retouches…). En mode indépendant, le titre du projet suit celui du scénario. */
export function modifierChapitreCourant(p: Projet, changements: Partial<Chapitre>, maintenant: Date): Projet {
  const courant = chapitreCourant(p);
  verifierModifiable(courant);
  const chapitre = { ...courant, ...changements };
  if (changements.scenario !== undefined && p.narration.mode === 'independant') chapitre.titre = titreDuScenario(changements.scenario);
  const narration = { ...p.narration, chapitres: p.narration.chapitres.map(c => (c.id === courant.id ? chapitre : c)) };
  const titre = p.narration.mode === 'independant' ? chapitre.titre : p.titre;
  return touche(p, { narration, titre }, maintenant);
}

export function modifierScenario(texte: string, maintenant = new Date()): Commande {
  return {
    type: 'modifier-scenario',
    description: 'modifier le scénario',
    fusion: 'scenario',
    appliquer: p => modifierChapitreCourant(p, { scenario: texte }, maintenant)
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

/** Changements de retouche : une valeur null retire le champ (retour au choix automatique). */
export type Changements<T> = { [K in keyof T]?: T[K] | null };

function fusionner<T extends object>(avant: T | undefined, changements: Changements<T>): T | undefined {
  const suivant: Record<string, unknown> = { ...(avant || {}) };
  for (const [k, v] of Object.entries(changements)) {
    if (v === null || v === undefined) delete suivant[k];
    else suivant[k] = v;
  }
  return Object.keys(suivant).length ? (suivant as T) : undefined;
}

function avecEntree<T>(table: Record<string, T>, cle: string, valeur: T | undefined): Record<string, T> {
  const copie = { ...table };
  if (valeur === undefined) delete copie[cle];
  else copie[cle] = valeur;
  return copie;
}

/**
 * Retouche un temps du plan (durée, plan de caméra, coupe), repéré par sa clé stable.
 * Une retouche qui ne change rien ne crée pas d'étape d'annulation.
 */
export function retoucherTemps(cle: string, changements: Changements<RetoucheTemps>, description: string,
                               options: { fusion?: string; maintenant?: Date } = {}): Commande {
  return {
    type: 'retoucher-temps',
    description,
    fusion: options.fusion,
    appliquer: p => {
      const r: Retouches = chapitreCourant(p).retouches;
      const avant = r.temps[cle];
      const apres = fusionner(avant, changements);
      if (JSON.stringify(avant) === JSON.stringify(apres)) return p;
      return modifierChapitreCourant(p, { retouches: { ...r, temps: avecEntree(r.temps, cle, apres) } }, options.maintenant || new Date());
    }
  };
}

/** Retouche une scène (décor, éclairage, positions de départ), repérée par son numéro d'ordre. */
export function retoucherScene(index: number, changements: Changements<RetoucheScene>, description: string,
                               options: { fusion?: string; maintenant?: Date } = {}): Commande {
  const cle = String(index);
  return {
    type: 'retoucher-scene',
    description,
    fusion: options.fusion,
    appliquer: p => {
      const r: Retouches = chapitreCourant(p).retouches;
      const avant = r.scenes[cle];
      const apres = fusionner(avant, changements);
      if (JSON.stringify(avant) === JSON.stringify(apres)) return p;
      return modifierChapitreCourant(p, { retouches: { ...r, scenes: avecEntree(r.scenes, cle, apres) } }, options.maintenant || new Date());
    }
  };
}

/** Efface toutes les retouches : on revient au plan entièrement automatique. */
export function effacerRetouches(maintenant = new Date()): Commande {
  return {
    type: 'effacer-retouches',
    description: 'revenir au plan automatique',
    appliquer: p => {
      const r = chapitreCourant(p).retouches;
      return (Object.keys(r.temps).length || Object.keys(r.scenes).length)
        ? modifierChapitreCourant(p, { retouches: { temps: {}, scenes: {} } }, maintenant) : p;
    }
  };
}

/** Charge une histoire toute prête : nouveau scénario, retouches remises à zéro (réglages conservés), une seule annulation. */
export function chargerHistoire(texte: string, titre: string, maintenant = new Date()): Commande {
  return {
    type: 'charger-histoire',
    description: `charger « ${titre} »`,
    appliquer: p => modifierChapitreCourant(p, { scenario: texte, retouches: { temps: {}, scenes: {} } }, maintenant)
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
