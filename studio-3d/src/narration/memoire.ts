/*
 * Mémoire narrative et continuité (cœur de la phase N3).
 *
 * L'état du monde n'est jamais saisi à la main : il est CALCULÉ à partir des effets des chapitres validés,
 * dans l'ordre de la saison. Ainsi, rien ne change en silence : pour modifier le passé, il faut modifier
 * (une nouvelle version d') un chapitre.
 *
 * La continuité est vérifiée de façon déterministe sur ces effets structurés. Une contradiction cachée
 * dans un dialogue écrit librement n'est pas détectable ici : elle relève de la relecture de l'auteur
 * (Claude ou l'utilisateur).
 */
import type { Chapitre, Effet, Narration } from './modele.js';

export interface EtatPersonnage {
  vivant: boolean;
  blessures: string[];
  objets: string[];
  connaissances: string[];
  emotion: string | null;
  lieu: string | null;
  objectifs: string[];
  transformations: string[];
  /** Relations modifiées par l'histoire : identifiant → { cumul des variations, dernière note }. */
  relations: Record<string, { delta: number; note: string }>;
  premiereApparition: number | null;
  derniereApparition: number | null;
}

export interface EtatMonde {
  /** Dernier chapitre pris en compte (numéro). */
  jusquAu: number;
  personnages: Record<string, EtatPersonnage>;
  evenements: { chapitre: number; valeur: string }[];
}

export type Gravite = 'critique' | 'important' | 'mineur';

export interface Probleme {
  gravite: Gravite;
  chapitre: number;
  message: string;
  correction: string;
}

function etatVide(): EtatPersonnage {
  return { vivant: true, blessures: [], objets: [], connaissances: [], emotion: null, lieu: null, objectifs: [],
    transformations: [], relations: {}, premiereApparition: null, derniereApparition: null };
}

const normal = (x: string) => x.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[«»"'’.,!?]/g, '');

/** Chapitres d'une saison, dans l'ordre de la saison. */
export function chapitresDansLOrdre(n: Narration): Chapitre[] {
  return n.serie.saisons.flatMap(s => s.chapitres.map(id => n.chapitres.find(c => c.id === id)).filter((c): c is Chapitre => !!c));
}

/** Personnages qui apparaissent dans un chapitre (lignes PERSONNAGE et répliques). */
function presents(c: Chapitre, ids: Set<string>): string[] {
  const vus = new Set<string>();
  for (const ligne of c.scenario.split('\n')) {
    const m = /^\s*([A-ZÀ-Ý][A-ZÀ-Ý' -]*)\s*:/.exec(ligne);
    if (!m) continue;
    // Une voix hors champ (voix off, haut-parleur, fausse voix) n'est pas une apparition du personnage.
    if (/^\s*[^:]+:\s*\([^)]*(voix off|\boff\b|hors.champ|haut.parleur|au loin)/i.test(ligne)) continue;
    const id = m[1].trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (ids.has(id)) vus.add(id);
  }
  return [...vus];
}

/**
 * Applique les effets d'un chapitre à l'état du monde et renvoie les problèmes de continuité rencontrés.
 * (Fonction pure : l'état reçu n'est pas modifié.)
 */
export function appliquerChapitre(etat: EtatMonde, c: Chapitre, ids: Set<string>): { etat: EtatMonde; problemes: Probleme[] } {
  const e: EtatMonde = JSON.parse(JSON.stringify(etat));
  const problemes: Probleme[] = [];
  const p = (id: string) => (e.personnages[id] = e.personnages[id] || etatVide());
  const signaler = (gravite: Gravite, message: string, correction: string) => problemes.push({ gravite, chapitre: c.numero, message, correction });

  // Un personnage mort ne peut ni parler ni agir (sauf flash-back : à indiquer explicitement).
  for (const id of presents(c, ids)) {
    const x = p(id);
    if (!x.vivant && !/flash.?back|souvenir/i.test(c.scenario)) {
      signaler('critique', `${id} apparaît alors qu'il est mort (chapitre précédent).`, 'Retirer le personnage, ou indiquer un flash-back / souvenir dans le scénario.');
    }
    if (x.premiereApparition === null) x.premiereApparition = c.numero;
    x.derniereApparition = c.numero;
  }

  for (const f of c.effets as Effet[]) {
    if (f.sujet && !ids.has(f.sujet)) { signaler('critique', `Effet sur un personnage inconnu : ${f.sujet}.`, 'Créer le personnage ou corriger l\'effet.'); continue; }
    const x = f.sujet ? p(f.sujet) : null;
    if (x && !x.vivant && f.type !== 'evenement') {
      signaler('critique', `${f.sujet} est mort : l'effet « ${f.type} : ${f.valeur} » est impossible.`, 'Supprimer l\'effet ou revoir la mort du personnage.');
      continue;
    }
    switch (f.type) {
      case 'evenement': e.evenements.push({ chapitre: c.numero, valeur: f.valeur }); break;
      case 'mort': if (x) { x.vivant = false; e.evenements.push({ chapitre: c.numero, valeur: `Mort de ${f.sujet} : ${f.valeur}` }); } break;
      case 'blessure': x?.blessures.push(f.valeur); break;
      case 'guerison': if (x) {
        const i = x.blessures.findIndex(b => normal(b) === normal(f.valeur));
        if (i < 0) signaler('important', `${f.sujet} guérit de « ${f.valeur} », blessure jamais subie.`, 'Ajouter la blessure dans un chapitre précédent, ou corriger le texte de la guérison.');
        else x.blessures.splice(i, 1);
      } break;
      case 'objet_gagne': if (x) {
        if (x.objets.some(o => normal(o) === normal(f.valeur))) signaler('mineur', `${f.sujet} possède déjà « ${f.valeur} ».`, 'Vérifier s\'il s\'agit d\'un second exemplaire.');
        x.objets.push(f.valeur);
      } break;
      case 'objet_perdu': if (x) {
        const i = x.objets.findIndex(o => normal(o) === normal(f.valeur));
        if (i < 0) signaler('important', `${f.sujet} perd « ${f.valeur} », qu'il n'a jamais eu.`, 'Ajouter l\'objet gagné plus tôt, ou corriger le nom de l\'objet (il doit être identique).');
        else x.objets.splice(i, 1);
      } break;
      case 'apprend': if (x && !x.connaissances.some(k => normal(k) === normal(f.valeur))) x.connaissances.push(f.valeur); break;
      case 'emotion': if (x) x.emotion = f.valeur; break;
      case 'lieu': if (x) x.lieu = f.valeur; break;
      case 'objectif': if (x) x.objectifs.push(f.valeur); break;
      case 'transformation_physique': if (x) x.transformations.push(f.valeur); break;
      case 'relation': if (x) {
        if (!f.cible || !ids.has(f.cible)) { signaler('critique', `Relation de ${f.sujet} avec un personnage inconnu.`, 'Indiquer la cible de la relation.'); break; }
        const r = x.relations[f.cible] || { delta: 0, note: '' };
        x.relations[f.cible] = { delta: r.delta + (f.delta ?? 0), note: f.valeur };
        if (Math.abs(f.delta ?? 0) >= 3) signaler('mineur', `Changement brutal de relation ${f.sujet} → ${f.cible} (${f.delta}).`, 'Vérifier que le chapitre justifie un tel retournement.');
      } break;
    }
  }
  e.jusquAu = c.numero;
  return { etat: e, problemes };
}

/** État du monde après les chapitres validés précédant `avant` (ou tous les chapitres validés). */
export function calculerEtat(n: Narration, avant?: string): { etat: EtatMonde; problemes: Probleme[] } {
  const ids = new Set(n.personnages.map(p => p.id));
  let etat: EtatMonde = { jusquAu: 0, personnages: {}, evenements: [] };
  const problemes: Probleme[] = [];
  for (const c of chapitresDansLOrdre(n)) {
    if (c.id === avant) break;
    if (c.statut !== 'valide') continue;
    const r = appliquerChapitre(etat, c, ids);
    etat = r.etat;
    problemes.push(...r.problemes);
  }
  return { etat, problemes };
}

/**
 * Analyse de continuité d'un chapitre avant validation : on lui applique la mémoire des chapitres validés
 * qui le précèdent. Renvoie aussi les manques de structure (fiche, effets, chapitres précédents non validés).
 */
export function analyserContinuite(n: Narration, id: string): Probleme[] {
  const ordre = chapitresDansLOrdre(n);
  const c = ordre.find(x => x.id === id);
  if (!c) return [{ gravite: 'critique', chapitre: 0, message: `Chapitre inconnu : ${id}`, correction: '' }];
  const problemes: Probleme[] = [];
  const precedents = ordre.slice(0, ordre.indexOf(c)).filter(x => x.saison === c.saison);
  const nonValides = precedents.filter(x => x.statut !== 'valide');
  if (n.mode === 'serie' && nonValides.length) {
    problemes.push({ gravite: 'critique', chapitre: c.numero, message: `Chapitres précédents non validés : ${nonValides.map(x => x.numero).join(', ')}.`,
      correction: 'Valider les chapitres dans l\'ordre : chaque chapitre doit respecter les événements des précédents.' });
  }
  const { etat } = calculerEtat(n, id);
  problemes.push(...appliquerChapitre(etat, c, new Set(n.personnages.map(p => p.id))).problemes);
  if (!c.effets.length) problemes.push({ gravite: 'important', chapitre: c.numero, message: 'Aucun effet déclaré : la mémoire ne saura pas ce que ce chapitre change.', correction: 'Déclarer au moins les événements et ce que les personnages apprennent.' });
  if (!c.fiche.accroche) problemes.push({ gravite: 'important', chapitre: c.numero, message: 'Pas d\'accroche dans la fiche.', correction: 'Décrire les 3 premières secondes.' });
  if (!c.fiche.cliffhanger.texte) problemes.push({ gravite: 'mineur', chapitre: c.numero, message: 'Pas de fin (cliffhanger) dans la fiche.', correction: 'Décrire la fin du chapitre.' });
  return problemes;
}
