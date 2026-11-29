/*
 * « Bible de la série » en Markdown : toute la mémoire narrative, lisible hors du logiciel
 * (et transmissible à une nouvelle conversation avec Claude). Les secrets de l'antagoniste
 * ne sont inclus que si `avecSecrets` est vrai.
 */
import type { Projet } from '../noyau/projet.js';
import type { Chapitre, Personnage } from './modele.js';

// Listes courtes sur une ligne, listes longues en puces (plus lisibles).
const liste = (titre: string, items: string[]) => {
  if (!items.length) return '';
  if (items.every(x => x.length < 40)) return `**${titre}** : ${items.join(' ; ')}\n\n`;
  return `**${titre}** :\n${items.map(x => `- ${x}`).join('\n')}\n\n`;
};
const champ = (titre: string, valeur: string) => (valeur ? `**${titre}** : ${valeur}\n\n` : '');
const STATUTS = { idee: 'idée', brouillon: 'brouillon', pret: 'prêt', valide: 'validé' } as const;

function personnage(p: Personnage, nomDe: (id: string) => string, avecSecrets: boolean): string {
  const f = p.fiche;
  let s = `### ${p.nom} (${p.role})\n\n`;
  s += champ('Identité', f.identite) + champ('Âge', f.age) + champ('Apparence', f.apparence) + champ('Personnalité', f.personnalite);
  s += champ('Famille', f.famille) + champ('Enfance', f.enfance) + champ('Milieu', f.milieu);
  s += liste('Qualités', f.qualites) + liste('Défauts', f.defauts) + liste('Peurs', f.peurs) + liste('Faiblesses', f.faiblesses);
  s += liste('Forces', f.forces) + liste('Objectifs', f.objectifs) + liste('Motivations', f.motivations);
  s += liste('Blessures', f.blessures) + champ('Évolution prévue', f.evolutionPrevue);
  if (avecSecrets) s += liste('Secrets', f.secrets);
  if (p.relations.length) s += `**Relations** : ${p.relations.map(r => `${nomDe(r.avec)} — ${r.nature} (${r.intensite > 0 ? '+' : ''}${r.intensite})${r.note ? ', ' + r.note : ''}`).join(' ; ')}\n\n`;
  if (p.visuel) s += `Modèle 3D : \`${p.visuel}\`\n\n`;
  if (p.secret) {
    if (!avecSecrets) s += '_Fiche secrète d\'antagoniste : masquée._\n\n';
    else {
      const x = p.secret;
      s += '#### Fiche secrète\n\n' + champ('Identité réelle', x.identiteReelle) + champ('Origines', x.origines) + champ('Vision du monde', x.vision);
      s += liste('Ressources', x.ressources) + liste('Alliés', x.allies) + champ('Lien avec le protagoniste', x.lienProtagoniste);
      if (x.plan.length) s += `**Plan** :\n${x.plan.map(e => `- ${e.etape} (${e.statut}${e.chapitre ? ', ' + e.chapitre : ''})`).join('\n')}\n\n`;
      s += liste('Actions passées', x.actionsPassees) + liste('Actions futures', x.actionsFutures);
      if (x.revelations.length) s += `**Révélations au spectateur** :\n${x.revelations.map(r => `- ${r.chapitre} : ${r.revele}`).join('\n')}\n\n`;
    }
  }
  return s;
}

function chapitre(c: Chapitre, nomDe: (id: string) => string): string {
  const f = c.fiche;
  let s = `### Chapitre ${c.numero} — ${c.titre} (${STATUTS[c.statut]}${c.statut === 'valide' ? `, v${c.version}` : ''})\n\n`;
  s += champ('Objectif', f.objectif) + champ('Résumé', f.resume) + champ('Lien avec le précédent', f.lienPrecedent);
  s += champ('Accroche', f.accroche) + champ('Événement principal', f.evenementPrincipal) + champ('Conflit', f.conflit);
  s += liste('Obstacles', f.obstacles) + liste('Évolution des personnages', f.evolutionPersonnages) + liste('Informations', f.informations);
  s += liste('Indices', f.indices) + champ('Climax', f.climax) + champ('Conclusion', f.conclusion);
  if (f.cliffhanger.texte) s += `**Cliffhanger** (${f.cliffhanger.type || 'type libre'}) : ${f.cliffhanger.texte}\n\n`;
  s += liste('Conséquences', f.consequences);
  if (c.effets.length) s += `**Effets sur le monde** :\n${c.effets.map(e => `- ${e.type}${e.sujet ? ' — ' + nomDe(e.sujet) : ''} : ${e.valeur}${e.cible ? ' (avec ' + nomDe(e.cible) + ')' : ''}`).join('\n')}\n\n`;
  return s;
}

export function exporterBible(projet: Projet, options: { avecSecrets?: boolean } = {}): string {
  const n = projet.narration;
  const nomDe = (id: string) => n.personnages.find(p => p.id === id)?.nom || id;
  const u = n.univers;
  let s = `# ${n.serie.titre || projet.titre} — bible de la série\n\n`;
  s += `_Exportée le ${projet.modifieLe.slice(0, 10)} · mode ${n.mode === 'serie' ? 'série' : 'indépendant'} · ${n.chapitres.length} chapitre(s)._\n\n`;
  s += champ('Logline', n.serie.logline);
  s += '## Univers\n\n' + champ('Nom', u.nom) + champ('Époque', u.epoque) + champ('Contexte', u.contexte) + champ('Géographie', u.geographie);
  s += liste('Sociétés', u.societes) + liste('Règles du monde', u.regles) + liste('Organisations', u.organisations);
  s += liste('Conflits', u.conflits) + liste('Technologies et pouvoirs', u.technologies);
  if (u.histoire.length) s += `**Histoire** :\n${u.histoire.map(h => `- ${h.date} — ${h.titre} : ${h.description}`).join('\n')}\n\n`;
  const id = u.identite;
  s += '## Identité de la série\n\n' + champ('Direction artistique', id.directionArtistique) + champ('Ambiance', id.ambiance);
  s += champ('Univers sonore', id.universSonore) + champ('Style de dialogue', id.styleDialogue) + liste('Codes visuels', id.codesVisuels);
  s += liste('Thèmes', id.themes) + champ('Musique', id.musique);
  s += '## Personnages\n\n' + (n.personnages.map(p => personnage(p, nomDe, !!options.avecSecrets)).join('') || '_Aucun._\n\n');
  s += '## Mystères\n\n';
  s += n.mysteres.map(m => {
    let x = `### ${m.question}\n\n`;
    x += `Compréhension du spectateur : ${['aucune', 'soupçons', 'presque', 'il sait'][m.niveauSpectateur]}${m.resoluAu ? ` · résolu au ${m.resoluAu}` : ''}\n\n`;
    x += liste('Indices', m.indices.map(i => `${i.chapitre} : ${i.texte}`)) + liste('Fausses pistes', m.faussesPistes.map(i => `${i.chapitre} : ${i.texte}`));
    if (options.avecSecrets) x += champ('Vérité', m.verite) + liste('Savent', m.savent.map(nomDe));
    return x;
  }).join('') || '_Aucun._\n\n';
  for (const saison of n.serie.saisons) {
    s += `## ${saison.titre}\n\n` + champ('Thème', saison.theme) + champ('Conflit central', saison.conflitCentral);
    if (saison.antagoniste) s += champ('Antagoniste', nomDe(saison.antagoniste));
    s += liste('Intrigues secondaires', saison.intriguesSecondaires) + champ('Climax', saison.climax) + champ('Conclusion', saison.conclusion);
    s += saison.chapitres.map(cid => n.chapitres.find(c => c.id === cid)).filter((c): c is Chapitre => !!c).map(c => chapitre(c, nomDe)).join('');
  }
  return s;
}
