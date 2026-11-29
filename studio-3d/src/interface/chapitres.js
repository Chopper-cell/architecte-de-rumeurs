/*
 * Sélecteur de chapitres (première brique du tableau de bord, phase N2).
 * Liste les chapitres de la série, ouvre celui qu'on choisit dans le studio 3D, affiche sa fiche
 * (accroche, fin prévue), et permet de changer son titre, son statut, ou d'ajouter un chapitre.
 * Toutes les actions passent par des commandes annulables.
 */
import { ajouterChapitre, modifierChapitre, ouvrirChapitre, validerChapitre } from '../narration/commandes-narration.ts';
import { analyserContinuite } from '../narration/memoire.ts';

const STATUTS = { idee: 'idée', brouillon: 'brouillon', pret: 'prêt', valide: 'validé' };

function echapper(x) {
  return String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** Un chapitre est « écrit » s'il contient au moins une réplique ou une action. */
export function estEcrit(chapitre) {
  return chapitre.scenario.split('\n').some(l => /^\s*\[.+\]\s*$/.test(l) ||
    (/^\s*[A-ZÀ-Ý][A-ZÀ-Ý' -]*\s*:/.test(l) && !/^\s*(TITRE|PERSONNAGE|SÉRIE|SERIE|OUVERTURE|FIN|SCÈNE|SCENE|CAMÉRA|CAMERA|LUMIÈRE|LUMIERE|AMBIANCE|DÉCOR|DECOR|PAUSE)\s*:/i.test(l)));
}

/**
 * @param {object} o
 * @param {()=>object} o.projet
 * @param {(commande:object)=>void} o.executer
 */
export function creerSelecteurChapitres(o) {
  const choix = document.querySelector('#chapitre');
  const fiche = document.querySelector('#fiche-chapitre');
  const titre = document.querySelector('#titre-chapitre');
  const statut = document.querySelector('#statut-chapitre');
  const ajouter = document.querySelector('#ajouter-chapitre');
  const valider = document.querySelector('#valider-chapitre');
  const continuite = document.querySelector('#continuite');
  const GRAVITES = { critique: 'Critique', important: 'Important', mineur: 'Mineur' };

  function afficher() {
    const n = o.projet().narration;
    const groupes = n.serie.saisons.map(s => {
      const options = s.chapitres.map(id => n.chapitres.find(c => c.id === id)).filter(Boolean).map(c =>
        `<option value="${c.id}"${c.id === n.chapitreOuvert ? ' selected' : ''}>${c.numero}. ${echapper(c.titre)} — ${STATUTS[c.statut]}${estEcrit(c) ? '' : ' (à écrire)'}</option>`).join('');
      return `<optgroup label="${echapper(s.titre)}">${options}</optgroup>`;
    }).join('');
    choix.innerHTML = groupes;
    const c = n.chapitres.find(x => x.id === n.chapitreOuvert);
    if (!c) return;
    if (document.activeElement !== titre) titre.value = c.titre;
    statut.value = c.statut;
    const verrou = c.statut === 'valide';
    titre.disabled = verrou;
    statut.disabled = verrou;
    [...statut.options].forEach(opt => { opt.disabled = opt.value === 'valide'; });
    const f = c.fiche;
    const lignes = [];
    if (f.objectif) lignes.push(`<strong>Objectif</strong> : ${echapper(f.objectif)}`);
    if (f.accroche) lignes.push(`<strong>Accroche</strong> : ${echapper(f.accroche)}`);
    if (f.evenementPrincipal) lignes.push(`<strong>Événement</strong> : ${echapper(f.evenementPrincipal)}`);
    if (f.cliffhanger && f.cliffhanger.texte) lignes.push(`<strong>Fin</strong> (${echapper(f.cliffhanger.type || 'libre')}) : ${echapper(f.cliffhanger.texte)}`);
    if (!estEcrit(c)) lignes.push('<em>Ce chapitre n\'est pas encore écrit : le scénario ne contient que la troupe et la première scène.</em>');
    fiche.innerHTML = lignes.length ? lignes.map(l => `<li>${l}</li>`).join('') : '<li class="aide">Fiche vide.</li>';
    // Analyse de continuité (mémoire des chapitres validés appliquée à ce chapitre).
    valider.disabled = verrou;
    valider.textContent = verrou ? `Validé le ${new Date(c.valideLe).toLocaleDateString('fr-FR')}` : 'Valider le chapitre';
    if (verrou) { continuite.innerHTML = ''; return; }
    const problemes = analyserContinuite(n, c.id);
    continuite.innerHTML = problemes.length
      ? problemes.map(p => `<li><strong>${GRAVITES[p.gravite]}</strong> : ${echapper(p.message)} <em>${echapper(p.correction)}</em></li>`).join('')
      : '<li>Continuité : aucun problème détecté sur les effets déclarés.</li>';
  }

  choix.addEventListener('change', () => o.executer(ouvrirChapitre(choix.value)));
  titre.addEventListener('change', () => {
    const n = o.projet().narration;
    const v = titre.value.trim();
    if (v) o.executer(modifierChapitre(n.chapitreOuvert, { titre: v }, 'renommer le chapitre'));
  });
  statut.addEventListener('change', () => {
    const n = o.projet().narration;
    o.executer(modifierChapitre(n.chapitreOuvert, { statut: statut.value }, `chapitre : statut « ${STATUTS[statut.value]} »`));
  });
  ajouter.addEventListener('click', () => {
    const n = o.projet().narration;
    const courant = n.chapitres.find(c => c.id === n.chapitreOuvert);
    const saison = (courant && courant.saison) || n.serie.saisons[0].id;
    o.executer(ajouterChapitre(saison, 'Nouveau chapitre'));
  });

  valider.addEventListener('click', () => {
    const n = o.projet().narration;
    const c = n.chapitres.find(x => x.id === n.chapitreOuvert);
    const problemes = analyserContinuite(n, c.id);
    if (problemes.some(p => p.gravite === 'critique' && p.message.startsWith('Chapitres précédents'))) {
      o.executer(validerChapitre(c.id));   // refus expliqué par l'interface
      return;
    }
    const critiques = problemes.filter(p => p.gravite === 'critique');
    const question = critiques.length
      ? `${critiques.length} problème(s) critique(s) de continuité :\n- ${critiques.map(p => p.message).join('\n- ')}\n\nValider quand même ? (C'est ta décision ; annulable avec Ctrl + Z.)`
      : `Valider le chapitre ${c.numero} « ${c.titre} » ?\nIl sera verrouillé et la mémoire de l'histoire sera mise à jour (annulable avec Ctrl + Z).`;
    if (!confirm(question)) return;
    o.executer(validerChapitre(c.id, { forcer: critiques.length > 0 }));
  });

  return { afficher };
}
