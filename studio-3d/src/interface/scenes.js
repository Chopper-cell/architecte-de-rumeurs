/*
 * Gestionnaire de scènes (phase 2) : liste des scènes, décor et éclairage imposés,
 * et plan au sol où l'on place les personnages à la souris (positions de départ).
 * Toute modification passe par le rappel `retoucher` (commande annulable).
 */
import { DECORS, ECLAIRAGES } from '../scenario/director.js';

const NOMS_ECLAIRAGES = {
  jour: 'Jour', aube: 'Aube', crepuscule: 'Crépuscule', nuit: 'Nuit', interieur: 'Intérieur', interieur_nuit: 'Intérieur nuit',
  orage: 'Orage', neon: 'Néon', tamise: 'Tamisé'
};
const COULEURS = ['#d1495b', '#2e86ab', '#f2c94c', '#6fcf97', '#bb6bd9', '#f2994a'];

function echapper(x) {
  return String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/**
 * @param {object} o
 * @param {HTMLElement} o.liste
 * @param {HTMLCanvasElement} o.sol
 * @param {HTMLElement} o.etat
 * @param {HTMLButtonElement} o.reinitialiser  bouton « positions automatiques »
 * @param {(t:number)=>void} o.sauter
 * @param {()=>object} o.retouches  retouches courantes du projet
 * @param {(index:number, changements:object, description:string)=>void} o.retoucher
 */
export function creerGestionScenes(o) {
  let plan = null;
  let active = 0;       // scène affichée sur le plan au sol
  let cadre = null;     // transformation monde → pixels du plan au sol
  let glisse = null;

  function afficher(nouveauPlan) {
    plan = nouveauPlan;
    if (!plan || !plan.scenes.length) {
      o.liste.innerHTML = '<li class="aide">Aucune scène.</li>';
      dessiner();
      return;
    }
    active = Math.min(active, plan.scenes.length - 1);
    const r = o.retouches().scenes;
    o.liste.innerHTML = plan.scenes.map(sc => {
      const rs = r[String(sc.index)] || {};
      const eclairage = plan.eclairages.find(e => e.scene === sc.index);
      return `<li data-scene="${sc.index}" class="${sc.index === active ? 'active' : ''}">
        <button type="button" data-voir="${sc.index}" title="Aller au début de la scène">Sc. ${echapper(sc.numero)}</button>
        <span class="entete">${echapper(sc.entete || sc.lieu || '')}</span>
        <label>Décor <select data-champ="decor" data-index="${sc.index}">
          <option value="">Automatique${rs.decor ? '' : ` (${echapper(sc.nomDecor)})`}</option>
          ${Object.entries(DECORS).map(([k, d]) => `<option value="${k}"${rs.decor === k ? ' selected' : ''}>${echapper(d.nom)}</option>`).join('')}
        </select></label>
        <label>Lumière <select data-champ="eclairage" data-index="${sc.index}">
          <option value="">Automatique${rs.eclairage ? '' : ` (${echapper(NOMS_ECLAIRAGES[eclairage && eclairage.preset] || '?')})`}</option>
          ${ECLAIRAGES.map(k => `<option value="${k}"${rs.eclairage === k ? ' selected' : ''}>${NOMS_ECLAIRAGES[k] || k}</option>`).join('')}
        </select></label>
      </li>`;
    }).join('');
    dessiner();
  }

  // Personnages présents au début de la scène (ceux qui entrent plus tard attendent hors champ).
  function placables(sc) {
    return Object.keys(sc.positionsInitiales).filter(id => {
      const v = plan.visibilites.find(x => x.scene === sc.index && x.personnage === id);
      return v && v.visible && v.t <= sc.debut + 0.01;
    });
  }

  function couleur(id) {
    const i = plan.personnages.findIndex(p => p.id === id);
    const p = plan.personnages[i];
    return (p && (p.couleurRendu || (p.attributs && p.attributs.couleur))) || COULEURS[i % COULEURS.length];
  }

  function dessiner() {
    const ctx = o.sol.getContext('2d');
    const L = o.sol.width, H = o.sol.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#100e14';
    ctx.fillRect(0, 0, L, H);
    const sc = plan && plan.scenes[active];
    if (!sc) { cadre = null; o.etat.textContent = ''; return; }
    // Cadre : tous les repères du décor et les personnages, avec une marge.
    const points = [...Object.values(sc.reperes), ...Object.values(sc.positionsInitiales)];
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
    const minX = Math.min(...xs) - 1.5, maxX = Math.max(...xs) + 1.5, minZ = Math.min(...zs) - 1.5, maxZ = Math.max(...zs) + 1.5;
    const k = Math.min(L / (maxX - minX), (H - 24) / (maxZ - minZ));
    const ox = (L - (maxX - minX) * k) / 2 - minX * k, oz = (H - 24 - (maxZ - minZ) * k) / 2 - minZ * k;
    cadre = { k, ox, oz };
    const px = p => [ox + p[0] * k, oz + p[1] * k];

    // Grille d'un mètre.
    ctx.strokeStyle = '#2a2633';
    ctx.lineWidth = 1;
    for (let gx = Math.ceil(minX); gx <= maxX; gx++) { const [a] = px([gx, 0]); ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(a, H - 24); ctx.stroke(); }
    for (let gz = Math.ceil(minZ); gz <= maxZ; gz++) { const [, b] = px([0, gz]); ctx.beginPath(); ctx.moveTo(0, b); ctx.lineTo(L, b); ctx.stroke(); }

    ctx.font = '15px Arial';
    ctx.textAlign = 'center';
    for (const [nom, p] of Object.entries(sc.reperes)) {
      const [a, b] = px(p);
      ctx.fillStyle = '#4a4458';
      ctx.fillRect(a - 4, b - 4, 8, 8);
      ctx.fillStyle = '#a9a1b7';
      ctx.fillText(nom, a, b - 9);
    }
    const mobiles = new Set(placables(sc));
    for (const [id, p] of Object.entries(sc.positionsInitiales)) {
      const [a, b] = px(glisse && glisse.id === id ? glisse.pos : p);
      ctx.globalAlpha = mobiles.has(id) ? 1 : 0.4;
      ctx.fillStyle = couleur(id);
      ctx.beginPath(); ctx.arc(a, b, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ece7f3';
      ctx.font = 'bold 16px Arial';
      const p2 = plan.personnages.find(x => x.id === id);
      ctx.fillText((p2 ? p2.nom : id) + (mobiles.has(id) ? '' : ' (entre)'), a, b + (Object.keys(sc.positionsInitiales).indexOf(id) % 2 ? -18 : 28));
      ctx.font = '15px Arial';
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#a9a1b7';
    ctx.fillText('▼ côté caméra (devant)', L / 2, H - 8);
    const retouche = sc.retouche && sc.retouche.includes('positions');
    o.etat.textContent = `Scène ${sc.numero} — ${sc.nomDecor} : glisse un personnage pour choisir sa place de départ` +
      (retouche ? ' (positions retouchées).' : ' (positions automatiques).');
    o.reinitialiser.disabled = !retouche;
  }

  function versMonde(e) {
    const r = o.sol.getBoundingClientRect();
    const sx = (e.clientX - r.left) * o.sol.width / r.width, sy = (e.clientY - r.top) * o.sol.height / r.height;
    return [(sx - cadre.ox) / cadre.k, (sy - cadre.oz) / cadre.k];
  }

  o.sol.addEventListener('pointerdown', e => {
    const sc = plan && plan.scenes[active];
    if (!sc || !cadre) return;
    const m = versMonde(e);
    let meilleur = null, dMin = 14 / cadre.k;
    for (const id of placables(sc)) {
      const p = sc.positionsInitiales[id];
      const d = Math.hypot(p[0] - m[0], p[1] - m[1]);
      if (d < dMin) { dMin = d; meilleur = id; }
    }
    if (!meilleur) return;
    glisse = { id: meilleur, pos: [...sc.positionsInitiales[meilleur]] };
    o.sol.setPointerCapture(e.pointerId);
  });
  o.sol.addEventListener('pointermove', e => {
    if (!glisse) return;
    const m = versMonde(e);
    glisse.pos = [Math.max(-12, Math.min(12, Math.round(m[0] * 20) / 20)), Math.max(-12, Math.min(12, Math.round(m[1] * 20) / 20))];
    dessiner();
  });
  o.sol.addEventListener('pointerup', () => {
    if (!glisse) return;
    const { id, pos } = glisse;
    glisse = null;
    const sc = plan.scenes[active];
    const depart = sc.positionsInitiales[id];
    if (Math.hypot(pos[0] - depart[0], pos[1] - depart[1]) < 0.05) { dessiner(); return; }
    const avant = (o.retouches().scenes[String(active)] || {}).positions || {};
    const p = plan.personnages.find(x => x.id === id);
    o.retoucher(active, { positions: { ...avant, [id]: pos } }, `placer ${p ? p.nom : id}`);
  });

  o.reinitialiser.addEventListener('click', () => o.retoucher(active, { positions: null }, 'positions automatiques'));

  o.liste.addEventListener('change', e => {
    const champ = e.target.dataset.champ;
    if (!champ) return;
    const index = Number(e.target.dataset.index);
    const v = e.target.value || null;
    o.retoucher(index, { [champ]: v }, champ === 'decor' ? `changer le décor (${v ? DECORS[v].nom : 'automatique'})` : `changer la lumière (${v ? NOMS_ECLAIRAGES[v] : 'automatique'})`);
  });
  o.liste.addEventListener('click', e => {
    const i = e.target.dataset && e.target.dataset.voir;
    if (i === undefined) return;
    active = Number(i);
    o.sauter(plan.scenes[active].debut + 0.01);
    afficher(plan);
  });

  // Suit la lecture : le plan au sol montre la scène en cours.
  function suivre(t) {
    if (!plan || glisse) return;
    let i = 0;
    for (const sc of plan.scenes) if (sc.debut <= t) i = sc.index;
    if (i !== active) {
      active = i;
      o.liste.querySelectorAll('li').forEach(li => li.classList.toggle('active', Number(li.dataset.scene) === i));
      dessiner();
    }
  }

  // Position à l'écran d'un personnage sur le plan au sol (tests automatisés, accessibilité future).
  function pointEcran(id) {
    const sc = plan && plan.scenes[active];
    if (!sc || !cadre || !sc.positionsInitiales[id]) return null;
    const r = o.sol.getBoundingClientRect();
    const p = sc.positionsInitiales[id];
    return { x: r.left + (cadre.ox + p[0] * cadre.k) * r.width / o.sol.width, y: r.top + (cadre.oz + p[1] * cadre.k) * r.height / o.sol.height,
             pixelsParMetre: cadre.k * r.width / o.sol.width };
  }

  return { afficher, suivre, pointEcran, get active() { return active; } };
}
