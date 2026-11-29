/*
 * Timeline multipiste et inspecteur du plan sélectionné (phase 2).
 * La timeline affiche le plan de tournage (proposition du réalisateur automatique) ; toute modification
 * passe par le rappel `retoucher`, qui crée une commande annulable dans le projet.
 *
 * Pistes : scènes, caméra (un bloc par temps, coupes visibles), une piste par personnage
 * (répliques, actions, déplacements), lumière.
 */
import { TYPES_CADRE } from '../scenario/director.js';

const NOMS_TYPES = { titre: 'Titre', etablissement: 'Établissement', dialogue: 'Réplique', action: 'Action', pause: 'Pause', fin: 'Fin' };

function echapper(x) {
  return String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function arrondi(x) { return Math.round(x * 100) / 100; }

/**
 * @param {object} o
 * @param {HTMLElement} o.conteneur  zone des pistes
 * @param {HTMLElement} o.inspecteur zone de l'inspecteur
 * @param {HTMLSelectElement} o.zoom choix de l'échelle (pixels par seconde)
 * @param {object} o.nomsPlans  type de plan → libellé
 * @param {object} o.couleurs   type de temps → couleur
 * @param {(t:number)=>void} o.sauter
 * @param {()=>number} o.temps   instant courant
 * @param {(cle:string, changements:object, description:string, fusion?:string)=>void} o.retoucher
 */
export function creerTimeline(o) {
  let plan = null;
  let selection = null;   // clé du temps sélectionné
  let echelle = Number(o.zoom.value) || 24;
  const tete = document.createElement('div');
  tete.className = 'tl-tete';

  const nomPerso = id => {
    const p = plan && plan.personnages.find(x => x.id === id);
    return p ? p.nom : id;
  };
  const x = s => (s * echelle).toFixed(1) + 'px';

  function bloc(debut, fin, classe, contenu, titre) {
    const b = document.createElement('div');
    b.className = 'tl-bloc ' + classe;
    b.style.left = x(debut);
    b.style.width = x(Math.max(0.05, fin - debut));
    b.innerHTML = contenu;
    if (titre) b.title = titre;
    return b;
  }

  function piste(nom, classe = '') {
    const ligne = document.createElement('div');
    ligne.className = 'tl-piste ' + classe;
    ligne.innerHTML = `<div class="tl-nom">${echapper(nom)}</div>`;
    const zone = document.createElement('div');
    zone.className = 'tl-zone';
    zone.style.width = x(plan.duree);
    ligne.appendChild(zone);
    o.conteneur.appendChild(ligne);
    return zone;
  }

  function afficher(nouveauPlan) {
    plan = nouveauPlan;
    o.conteneur.innerHTML = '';
    if (!plan) return;
    if (selection && !plan.temps.some(b => b.cle === selection)) selection = null;

    // Règle graduée : un repère toutes les 5 s (toutes les secondes en fort zoom).
    const regle = piste('', 'tl-regle');
    const pas = echelle >= 48 ? 1 : 5;
    for (let s = 0; s <= plan.duree; s += pas) {
      const g = document.createElement('span');
      g.className = 'tl-graduation';
      g.style.left = x(s);
      g.textContent = s % 60 === 0 ? `${s / 60}:00` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      regle.appendChild(g);
    }

    const scenes = piste('Scènes');
    for (const sc of plan.scenes) {
      scenes.appendChild(bloc(sc.debut, sc.fin, 'tl-scene' + (sc.retouche ? ' retouche' : ''),
        `Sc. ${echapper(sc.numero)} · ${echapper(sc.nomDecor)}`, sc.entete));
    }

    const camera = piste('Caméra');
    plan.temps.forEach(b => {
      const coupes = b.coupes && b.coupes.length ? b.coupes : [{ t: b.debut, plan: b.plan }];
      const morceaux = coupes.map((c, i) => {
        const fin = i + 1 < coupes.length ? coupes[i + 1].t : b.fin;
        const largeur = (fin - c.t) / Math.max(0.01, b.fin - b.debut) * 100;
        const sujet = c.plan.sujet ? ' ' + nomPerso(c.plan.sujet) : '';
        return `<span class="tl-coupe${c.plan.reaction ? ' reaction' : ''}" style="width:${largeur.toFixed(2)}%">${echapper((o.nomsPlans[c.plan.type] || c.plan.type) + sujet)}</span>`;
      }).join('');
      const el = bloc(b.debut, b.fin, 'tl-plan' + (b.retouche ? ' retouche' : '') + (b.cle === selection ? ' choisi' : ''),
        morceaux + '<span class="tl-poignee" title="Glisser pour changer la durée"></span>', b.description);
      el.style.setProperty('--couleur', o.couleurs[b.type] || '#666');
      el.dataset.cle = b.cle;
      camera.appendChild(el);
    });

    for (const p of plan.personnages) {
      const zone = piste(p.nom, 'tl-perso');
      for (const d of plan.deplacements.filter(d => d.personnage === p.id)) {
        zone.appendChild(bloc(d.debut, d.fin, 'tl-deplacement', '', `${p.nom} : ${d.mode === 'courir' ? 'court' : 'marche'}`));
      }
      for (const b of plan.temps) {
        const parle = b.type === 'dialogue' && b.personnage === p.id;
        const agit = b.type === 'action' && b.sujets && b.sujets.includes(p.id);
        if (!parle && !agit) continue;
        const el = bloc(b.debut, b.fin, (parle ? 'tl-replique' : 'tl-action') + (b.cle === selection ? ' choisi' : ''),
          echapper(parle ? b.texte : (b.verbe || 'action')), b.description);
        el.dataset.cle = b.cle;
        zone.appendChild(el);
      }
    }

    const lumiere = piste('Lumière');
    for (const e of plan.eclairages) {
      const sc = plan.scenes[e.scene];
      const fin = Math.min(sc ? sc.fin : plan.duree, ...plan.eclairages.filter(f => f.scene === e.scene && f.t > e.t).map(f => f.t));
      lumiere.appendChild(bloc(e.t, fin, 'tl-lumiere', echapper(e.preset), `Éclairage : ${e.preset}`));
    }

    o.conteneur.querySelector('.tl-regle .tl-zone').appendChild(tete);
    tete.style.height = (o.conteneur.scrollHeight) + 'px';
    placerTete(o.temps());
    afficherInspecteur();
  }

  function placerTete(t) {
    tete.style.left = x(t);
    const bouton = o.inspecteur.querySelector('[data-action="couper"]');
    if (bouton) {
      const b = choisi();
      const k = b ? (t - b.debut) / Math.max(0.01, b.fin - b.debut) : 0;
      bouton.disabled = !(k > 0.05 && k < 0.95);
    }
  }

  function choisi() {
    return plan && selection ? plan.temps.find(b => b.cle === selection) || null : null;
  }

  function selectionner(cle) {
    selection = cle;
    o.conteneur.querySelectorAll('.choisi').forEach(e => e.classList.remove('choisi'));
    o.conteneur.querySelectorAll(`[data-cle="${CSS.escape(cle)}"]`).forEach(e => e.classList.add('choisi'));
    afficherInspecteur();
  }

  function optionsPersonnages(valeur, avecAucun) {
    return (avecAucun ? `<option value="">— aucun —</option>` : '') + plan.personnages.map(p =>
      `<option value="${echapper(p.id)}"${p.id === valeur ? ' selected' : ''}>${echapper(p.nom)}</option>`).join('');
  }

  function optionsTypes(valeur) {
    return TYPES_CADRE.map(t => `<option value="${t}"${t === valeur ? ' selected' : ''}>${echapper(o.nomsPlans[t] || t)}</option>`).join('');
  }

  function afficherInspecteur() {
    const b = choisi();
    if (!b) {
      o.inspecteur.innerHTML = '<p class="aide">Clique sur un plan de la timeline (ou du découpage) pour le modifier : cadrage, durée, coupe.</p>';
      return;
    }
    const camera = b.type !== 'titre' && b.type !== 'fin';
    const coupe = b.coupes && b.coupes.length > 1 && b.retouche && b.retouche.includes('coupe') ? b.coupes[1] : null;
    const duree = arrondi(b.fin - b.debut);
    o.inspecteur.innerHTML = `
      <p class="tl-titre"><strong>${NOMS_TYPES[b.type] || b.type}</strong> · ${echapper(b.description)}
        ${b.retouche ? '<span class="badge">retouché</span>' : '<span class="badge auto">automatique</span>'}</p>
      <div class="tl-champs">
        ${camera ? `
        <label>Plan <select data-champ="type">${optionsTypes(b.plan.type)}</select></label>
        <label>Sujet <select data-champ="sujet">${optionsPersonnages(b.plan.sujet, true)}</select></label>
        <label>Avec <select data-champ="cible">${optionsPersonnages(b.plan.cible, true)}</select></label>` : ''}
        <label>Durée (s) <input type="number" data-champ="duree" min="0.5" max="120" step="0.1" value="${duree}"></label>
      </div>
      ${camera ? (coupe ? `
      <div class="tl-champs">
        <span>Coupe à ${arrondi(coupe.t - b.debut)} s :</span>
        <label>Plan <select data-champ="coupe-type">${optionsTypes(coupe.plan.type)}</select></label>
        <label>Sujet <select data-champ="coupe-sujet">${optionsPersonnages(coupe.plan.sujet, true)}</select></label>
        <button type="button" data-action="supprimer-coupe">Supprimer la coupe</button>
      </div>` : `
      <div class="boutons"><button type="button" data-action="couper" title="Place la tête de lecture dans ce plan, puis coupe : la suite passe sur un gros plan, modifiable">✂ Couper à la tête de lecture</button></div>`) : ''}
      <div class="boutons">
        <button type="button" data-action="automatique"${b.retouche ? '' : ' disabled'}>Revenir à l'automatique</button>
      </div>`;
    placerTete(o.temps());
  }

  // ---------- Interactions ----------

  o.inspecteur.addEventListener('change', e => {
    const b = choisi();
    const champ = e.target.dataset.champ;
    if (!b || !champ) return;
    const v = e.target.value;
    if (champ === 'duree') {
      const d = parseFloat(v);
      if (Number.isFinite(d) && d > 0) o.retoucher(b.cle, { duree: arrondi(d) }, `changer la durée (${arrondi(d)} s)`);
      return;
    }
    if (champ.startsWith('coupe-')) {
      const c = b.coupes[1];
      const p = { type: c.plan.type, sujet: c.plan.sujet || null };
      p[champ === 'coupe-type' ? 'type' : 'sujet'] = v || null;
      o.retoucher(b.cle, { coupe: { k: arrondi((c.t - b.debut) / (b.fin - b.debut)), plan: p } }, 'modifier la coupe');
      return;
    }
    const p = { type: b.plan.type, sujet: b.plan.sujet || null, cible: b.plan.cible || null };
    p[champ] = v || null;
    o.retoucher(b.cle, { plan: p }, `changer le plan (${o.nomsPlans[p.type] || p.type})`);
  });

  o.inspecteur.addEventListener('click', e => {
    const b = choisi();
    const action = e.target.dataset && e.target.dataset.action;
    if (!b || !action) return;
    if (action === 'automatique') o.retoucher(b.cle, { duree: null, plan: null, coupe: null }, 'revenir au plan automatique');
    if (action === 'supprimer-coupe') o.retoucher(b.cle, { coupe: null }, 'supprimer la coupe');
    if (action === 'couper') {
      const k = arrondi((o.temps() - b.debut) / (b.fin - b.debut));
      const sujet = (b.plan.cible || b.plan.sujet || (plan.personnages[0] && plan.personnages[0].id)) || null;
      o.retoucher(b.cle, { coupe: { k, plan: { type: 'gros_plan', sujet } } }, 'couper le plan');
    }
  });

  // Glisser la poignée droite d'un plan : aperçu immédiat, une seule commande au relâchement.
  let glisse = null;
  o.conteneur.addEventListener('pointerdown', e => {
    if (!e.target.classList.contains('tl-poignee')) return;
    const el = e.target.parentElement;
    const b = plan.temps.find(t => t.cle === el.dataset.cle);
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    glisse = { el, b, x0: e.clientX, duree: b.fin - b.debut, nouvelle: b.fin - b.debut };
    e.target.setPointerCapture(e.pointerId);
  });
  o.conteneur.addEventListener('pointermove', e => {
    if (!glisse) return;
    glisse.nouvelle = Math.max(0.5, arrondi(glisse.duree + (e.clientX - glisse.x0) / echelle));
    glisse.el.style.width = x(glisse.nouvelle);
    glisse.el.title = `${glisse.nouvelle} s`;
  });
  o.conteneur.addEventListener('pointerup', () => {
    if (!glisse) return;
    const { b, duree, nouvelle } = glisse;
    glisse = null;
    if (Math.abs(nouvelle - duree) >= 0.05) o.retoucher(b.cle, { duree: nouvelle }, `changer la durée (${nouvelle} s)`);
    else afficher(plan);
  });

  o.conteneur.addEventListener('click', e => {
    if (glisse) return;
    const el = e.target.closest('[data-cle]');
    if (el) {
      selectionner(el.dataset.cle);
      const b = choisi();
      // Un clic dans le plan déplace la tête de lecture à cet endroit.
      const zone = el.parentElement.getBoundingClientRect();
      const t = (e.clientX - zone.left) / echelle;
      o.sauter(b && t >= b.debut && t <= b.fin ? t : (b ? b.debut + 0.01 : t));
      return;
    }
    const zone = e.target.closest('.tl-zone');
    if (zone) o.sauter((e.clientX - zone.getBoundingClientRect().left) / echelle);
  });

  o.zoom.addEventListener('change', () => {
    echelle = Number(o.zoom.value) || 24;
    afficher(plan);
  });

  return { afficher, placerTete, selectionner, get selection() { return selection; } };
}
