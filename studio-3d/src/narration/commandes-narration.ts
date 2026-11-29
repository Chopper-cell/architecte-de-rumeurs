/*
 * Commandes de la narration (phase N1) : univers, série, saisons, chapitres, personnages, mystères, histoire.
 * Comme toutes les commandes du studio, ce sont des fonctions pures, donc annulables.
 *
 * Règle de continuité : un chapitre VALIDÉ n'est jamais modifié en silence. Toute commande qui le toucherait
 * lève une ChapitreVerrouille (l'interface l'affiche) ; la création d'une nouvelle version viendra en phase N3.
 */
import type { Commande } from '../noyau/commandes.js';
import type { Projet } from '../noyau/projet.js';
import { titreDuScenario } from '../noyau/projet.js';
import * as Parser from '../scenario/parser.js';
import { analyserContinuite, calculerEtat, type Probleme } from './memoire.js';
import {
  nouveauChapitre, nouveauMystere, nouveauPersonnage, nouvelIdentifiant, nouvelleFicheSecrete, nouvelleSaison, verifierModifiable,
  type Chapitre, type EvenementHistorique, type Mystere, type Narration, type Personnage, type RolePersonnage,
  type Saison, type Serie, type Univers
} from './modele.js';

export { ChapitreVerrouille, verifierModifiable } from './modele.js';

function avecNarration(p: Projet, narration: Narration, maintenant: Date, titre?: string): Projet {
  return { ...p, narration, titre: titre ?? p.titre, modifieLe: maintenant.toISOString() };
}

const remplacer = <T extends { id: string }>(liste: T[], id: string, f: (x: T) => T): T[] => {
  if (!liste.some(x => x.id === id)) throw new Error(`Élément introuvable : ${id}`);
  return liste.map(x => (x.id === id ? f(x) : x));
};

type SansId<T> = Partial<Omit<T, 'id'>>;

// ---------- Univers et série ----------

export function definirUnivers(changements: Partial<Univers>, maintenant = new Date()): Commande {
  return {
    type: 'definir-univers', description: 'modifier l\'univers',
    appliquer: p => avecNarration(p, { ...p.narration, univers: { ...p.narration.univers, ...changements } }, maintenant)
  };
}

/** Titre et logline de la série ; passe le projet en mode série (les chapitres ne sont plus des histoires indépendantes). */
export function definirSerie(changements: Partial<Omit<Serie, 'saisons'>>, maintenant = new Date()): Commande {
  return {
    type: 'definir-serie', description: 'modifier la série',
    appliquer: p => {
      const serie = { ...p.narration.serie, ...changements };
      return avecNarration(p, { ...p.narration, mode: 'serie', serie }, maintenant, serie.titre || p.titre);
    }
  };
}

/** Mode indépendant : réservé à un usage explicite (histoires sans continuité). */
export function changerMode(mode: Narration['mode'], maintenant = new Date()): Commande {
  return {
    type: 'changer-mode', description: mode === 'serie' ? 'passer en mode série' : 'passer en mode indépendant',
    appliquer: p => (p.narration.mode === mode ? p : avecNarration(p, { ...p.narration, mode }, maintenant))
  };
}

// ---------- Saisons ----------

export function ajouterSaison(titre?: string, maintenant = new Date()): Commande {
  return {
    type: 'ajouter-saison', description: 'ajouter une saison',
    appliquer: p => {
      const saisons = p.narration.serie.saisons;
      const s = nouvelleSaison(nouvelIdentifiant('s', saisons.map(x => x.id)), saisons.length + 1, titre);
      return avecNarration(p, { ...p.narration, serie: { ...p.narration.serie, saisons: [...saisons, s] } }, maintenant);
    }
  };
}

export function modifierSaison(id: string, changements: SansId<Omit<Saison, 'chapitres' | 'numero'>>, maintenant = new Date()): Commande {
  return {
    type: 'modifier-saison', description: 'modifier la saison',
    appliquer: p => {
      if (changements.antagoniste && !p.narration.personnages.some(x => x.id === changements.antagoniste)) {
        throw new Error(`Antagoniste inconnu : ${changements.antagoniste}`);
      }
      const saisons = remplacer(p.narration.serie.saisons, id, s => ({ ...s, ...changements }));
      return avecNarration(p, { ...p.narration, serie: { ...p.narration.serie, saisons } }, maintenant);
    }
  };
}

// ---------- Chapitres ----------

/** Squelette d'un nouveau chapitre : la troupe de la série (lignes PERSONNAGE) et une scène, prête à écrire. */
export function scenarioVierge(titre: string, personnages: Personnage[]): string {
  const troupe = personnages.filter(p => p.visuel).map(p => p.visuel.trim()).join('\n');
  return `TITRE: ${titre}\n\n${troupe}${troupe ? '\n\n' : ''}SCÈNE 1 — EXT. PLACE DU VILLAGE — JOUR\n`;
}

export function ajouterChapitre(saison: string, titre: string, options: { scenario?: string; ouvrir?: boolean; maintenant?: Date } = {}): Commande {
  return {
    type: 'ajouter-chapitre', description: `ajouter le chapitre « ${titre} »`,
    appliquer: p => {
      const n = p.narration;
      const s = n.serie.saisons.find(x => x.id === saison);
      if (!s) throw new Error(`Saison inconnue : ${saison}`);
      const id = nouvelIdentifiant('ch', n.chapitres.map(c => c.id));
      const c = nouveauChapitre(id, saison, s.chapitres.length + 1, titre, options.scenario ?? scenarioVierge(titre, n.personnages));
      c.statut = 'idee';
      const saisons = n.serie.saisons.map(x => (x.id === saison ? { ...x, chapitres: [...x.chapitres, id] } : x));
      return avecNarration(p, {
        ...n, chapitres: [...n.chapitres, c], serie: { ...n.serie, saisons },
        chapitreOuvert: options.ouvrir === false ? n.chapitreOuvert : id
      }, options.maintenant || new Date());
    }
  };
}

/** Modifie un chapitre (fiche, titre, scénario, effets, moments, séquences, statut hors validation). */
export function modifierChapitre(id: string, changements: SansId<Omit<Chapitre, 'saison' | 'numero' | 'version' | 'valideLe'>>,
                                 description = 'modifier le chapitre', maintenant = new Date()): Commande {
  return {
    type: 'modifier-chapitre', description,
    fusion: changements.scenario !== undefined ? `chapitre:${id}:scenario` : undefined,
    appliquer: p => {
      const chapitres = remplacer(p.narration.chapitres, id, c => {
        verifierModifiable(c);
        if (changements.statut === 'valide') throw new Error('La validation d\'un chapitre passe par l\'analyse et la mémoire (phase N3).');
        return { ...c, ...changements };
      });
      const n = { ...p.narration, chapitres };
      const ouvert = chapitres.find(c => c.id === n.chapitreOuvert)!;
      const titre = n.mode === 'independant' && id === ouvert.id && changements.scenario !== undefined ? titreDuScenario(changements.scenario) : undefined;
      return avecNarration(p, n, maintenant, titre);
    }
  };
}

export function ouvrirChapitre(id: string, maintenant = new Date()): Commande {
  return {
    type: 'ouvrir-chapitre', description: 'ouvrir un autre chapitre',
    appliquer: p => {
      const c = p.narration.chapitres.find(x => x.id === id);
      if (!c) throw new Error(`Chapitre inconnu : ${id}`);
      return p.narration.chapitreOuvert === id ? p : avecNarration(p, { ...p.narration, chapitreOuvert: id }, maintenant);
    }
  };
}

/** Change la place d'un chapitre dans sa saison (les numéros suivent l'ordre). */
export function deplacerChapitre(id: string, position: number, maintenant = new Date()): Commande {
  return {
    type: 'deplacer-chapitre', description: 'changer l\'ordre des chapitres',
    appliquer: p => {
      const n = p.narration;
      const c = n.chapitres.find(x => x.id === id);
      if (!c) throw new Error(`Chapitre inconnu : ${id}`);
      const s = n.serie.saisons.find(x => x.id === c.saison)!;
      const ordre = s.chapitres.filter(x => x !== id);
      const cible = Math.max(0, Math.min(ordre.length, position));
      // Un chapitre validé ne change pas de place (la chronologie vue par le spectateur en dépend).
      for (const x of [id, ...ordre]) {
        const ch = n.chapitres.find(y => y.id === x)!;
        const avant = s.chapitres.indexOf(x);
        const apres = [...ordre.slice(0, cible), id, ...ordre.slice(cible)].indexOf(x);
        if (avant !== apres) verifierModifiable(ch);
      }
      ordre.splice(cible, 0, id);
      const saisons = n.serie.saisons.map(x => (x.id === s.id ? { ...x, chapitres: ordre } : x));
      const chapitres = n.chapitres.map(x => (x.saison === s.id ? { ...x, numero: ordre.indexOf(x.id) + 1 } : x));
      return avecNarration(p, { ...n, chapitres, serie: { ...n.serie, saisons } }, maintenant);
    }
  };
}

export function supprimerChapitre(id: string, maintenant = new Date()): Commande {
  return {
    type: 'supprimer-chapitre', description: 'supprimer le chapitre',
    appliquer: p => {
      const n = p.narration;
      const c = n.chapitres.find(x => x.id === id);
      if (!c) throw new Error(`Chapitre inconnu : ${id}`);
      verifierModifiable(c);
      if (n.chapitres.length === 1) throw new Error('Le projet doit garder au moins un chapitre.');
      const references = n.mysteres.filter(m => [m.introduitAu, m.resoluAu, ...m.indices.map(i => i.chapitre), ...m.faussesPistes.map(i => i.chapitre)].includes(id));
      if (references.length) throw new Error(`Ce chapitre est cité par ${references.length} mystère(s) : retire d'abord ces références.`);
      const saisons = n.serie.saisons.map(s => ({ ...s, chapitres: s.chapitres.filter(x => x !== id) }));
      const chapitres = n.chapitres.filter(x => x.id !== id).map(x => {
        const s = saisons.find(y => y.id === x.saison)!;
        return { ...x, numero: s.chapitres.indexOf(x.id) + 1 };
      });
      const chapitreOuvert = n.chapitreOuvert === id ? chapitres[0].id : n.chapitreOuvert;
      return avecNarration(p, { ...n, chapitres, chapitreOuvert, serie: { ...n.serie, saisons } }, maintenant);
    }
  };
}

// ---------- Validation et mémoire (étapes 10 et 11 de la méthode) ----------

export class ValidationRefusee extends Error {
  constructor(message: string, readonly problemes: Probleme[]) {
    super(message);
    this.name = 'ValidationRefusee';
  }
}

/**
 * Valide un chapitre : il est verrouillé, et la mémoire narrative (état du monde après lui) est enregistrée.
 * - Les chapitres précédents de la saison doivent être validés (mode série) : non contournable.
 * - Les autres problèmes critiques de continuité bloquent, sauf si l'utilisateur décide de passer outre (`forcer`).
 * La note éditoriale ne bloque jamais : c'est l'utilisateur qui décide.
 */
export function validerChapitre(id: string, options: { forcer?: boolean; maintenant?: Date } = {}): Commande {
  return {
    type: 'valider-chapitre', description: 'valider le chapitre',
    appliquer: p => {
      const n = p.narration;
      const c = n.chapitres.find(x => x.id === id);
      if (!c) throw new Error(`Chapitre inconnu : ${id}`);
      verifierModifiable(c);
      const problemes = analyserContinuite(n, id);
      const ordre = problemes.filter(x => x.gravite === 'critique' && x.message.startsWith('Chapitres précédents non validés'));
      if (ordre.length) throw new ValidationRefusee(ordre[0].message + ' ' + ordre[0].correction, ordre);
      const critiques = problemes.filter(x => x.gravite === 'critique');
      if (critiques.length && !options.forcer) {
        throw new ValidationRefusee(`${critiques.length} problème(s) critique(s) de continuité : ${critiques.map(x => x.message).join(' ')}`, critiques);
      }
      const maintenant = options.maintenant || new Date();
      const valide: Chapitre = { ...c, statut: 'valide', valideLe: maintenant.toISOString() };
      const chapitres = n.chapitres.map(x => (x.id === id ? valide : x));
      const apres = { ...n, chapitres };
      const { etat } = calculerEtat(apres);
      const instantane = { chapitre: id, version: c.version, date: maintenant.toISOString(), donnees: { etat, problemes } as Record<string, unknown> };
      return avecNarration(p, { ...apres, memoire: { instantanes: [...n.memoire.instantanes, instantane] } }, maintenant);
    }
  };
}

// ---------- Personnages (et antagonistes) ----------

export function ajouterPersonnage(id: string, nom: string, options: { visuel?: string; role?: RolePersonnage; maintenant?: Date } = {}): Commande {
  return {
    type: 'ajouter-personnage', description: `ajouter ${nom}`,
    appliquer: p => {
      if (p.narration.personnages.some(x => x.id === id)) throw new Error(`Personnage déjà présent : ${id}`);
      const perso = nouveauPersonnage(id, nom, options.visuel || '', options.role || 'secondaire');
      if (perso.role === 'antagoniste') perso.secret = nouvelleFicheSecrete();
      return avecNarration(p, { ...p.narration, personnages: [...p.narration.personnages, perso] }, options.maintenant || new Date());
    }
  };
}

export function modifierPersonnage(id: string, changements: SansId<Personnage>, description = 'modifier le personnage', maintenant = new Date()): Commande {
  return {
    type: 'modifier-personnage', description,
    appliquer: p => {
      const personnages = remplacer(p.narration.personnages, id, x => {
        const y = { ...x, ...changements, fiche: { ...x.fiche, ...(changements.fiche || {}) } };
        if (y.role === 'antagoniste' && !y.secret) y.secret = nouvelleFicheSecrete();
        for (const r of y.relations) {
          if (!p.narration.personnages.some(z => z.id === r.avec)) throw new Error(`Relation avec un personnage inconnu : ${r.avec}`);
        }
        return y;
      });
      return avecNarration(p, { ...p.narration, personnages }, maintenant);
    }
  };
}

export function supprimerPersonnage(id: string, maintenant = new Date()): Commande {
  return {
    type: 'supprimer-personnage', description: 'supprimer le personnage',
    appliquer: p => {
      const n = p.narration;
      const cite = n.chapitres.some(c => c.effets.some(e => e.sujet === id || e.cible === id)) ||
        n.mysteres.some(m => m.savent.includes(id)) || n.personnages.some(x => x.relations.some(r => r.avec === id)) ||
        n.serie.saisons.some(s => s.antagoniste === id);
      if (cite) throw new Error('Ce personnage est cité dans l\'histoire (effets, mystères, relations ou saison) : retire d\'abord ces références.');
      return avecNarration(p, { ...n, personnages: n.personnages.filter(x => x.id !== id) }, maintenant);
    }
  };
}

/**
 * Inscrit dans le registre de la série les personnages déclarés par le scénario du chapitre ouvert
 * (lignes PERSONNAGE) : chaque chapitre suivant réutilise le même modèle 3D. Les fiches existantes sont conservées.
 */
export function inscrireTroupe(maintenant = new Date()): Commande {
  return {
    type: 'inscrire-troupe', description: 'inscrire les personnages du chapitre dans la série',
    appliquer: p => {
      const n = p.narration;
      const ouvert = n.chapitres.find(c => c.id === n.chapitreOuvert)!;
      const lignes = ouvert.scenario.split('\n').filter(l => /^\s*personnage\s*:/i.test(l));
      const nouveaux: Personnage[] = [];
      for (const ligne of lignes) {
        const nom = ligne.replace(/^\s*personnage\s*:\s*/i, '').split('|')[0].trim();
        const id = Parser.identifiant(nom);
        if (!id || n.personnages.some(x => x.id === id) || nouveaux.some(x => x.id === id)) continue;
        const affiche = nom.charAt(0) + nom.slice(1).toLowerCase();
        nouveaux.push(nouveauPersonnage(id, affiche, ligne.trim(), 'principal'));
      }
      return nouveaux.length ? avecNarration(p, { ...n, personnages: [...n.personnages, ...nouveaux] }, maintenant) : p;
    }
  };
}

// ---------- Mystères ----------

export function ajouterMystere(question: string, maintenant = new Date()): Commande {
  return {
    type: 'ajouter-mystere', description: 'ajouter un mystère',
    appliquer: p => {
      const m = nouveauMystere(nouvelIdentifiant('m', p.narration.mysteres.map(x => x.id)), question);
      return avecNarration(p, { ...p.narration, mysteres: [...p.narration.mysteres, m] }, maintenant);
    }
  };
}

export function modifierMystere(id: string, changements: SansId<Mystere>, maintenant = new Date()): Commande {
  return {
    type: 'modifier-mystere', description: 'modifier le mystère',
    appliquer: p => {
      const mysteres = remplacer(p.narration.mysteres, id, m => ({ ...m, ...changements }));
      return avecNarration(p, { ...p.narration, mysteres }, maintenant);
    }
  };
}

export function supprimerMystere(id: string, maintenant = new Date()): Commande {
  return {
    type: 'supprimer-mystere', description: 'supprimer le mystère',
    appliquer: p => {
      if (p.narration.serie.saisons.some(s => s.mysteres.includes(id))) throw new Error('Ce mystère est rattaché à une saison : retire-le d\'abord de la saison.');
      return avecNarration(p, { ...p.narration, mysteres: p.narration.mysteres.filter(m => m.id !== id) }, maintenant);
    }
  };
}

// ---------- Histoire de l'univers ----------

export function ajouterEvenementHistorique(evenement: Omit<EvenementHistorique, 'id'>, maintenant = new Date()): Commande {
  return {
    type: 'ajouter-evenement-historique', description: 'ajouter un événement historique',
    appliquer: p => {
      const u = p.narration.univers;
      const e = { ...evenement, id: nouvelIdentifiant('h', u.histoire.map(x => x.id)) };
      return avecNarration(p, { ...p.narration, univers: { ...u, histoire: [...u.histoire, e] } }, maintenant);
    }
  };
}
