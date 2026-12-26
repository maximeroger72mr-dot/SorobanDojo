/** Affichage des niveaux d'acquisition (voir core/maitrise.js). */

import { h, formaterPourcent } from './dom.js';
import { formaterVitesse } from '../core/maitrise.js';

/** Pastille colorée du niveau. */
export function badgeNiveau(ev) {
  return h('span', { class: `niveau niveau-${ev.niveau.id}`, title: ev.niveau.nom }, ev.niveau.nom);
}

/** Résumé : réussite, vitesse et ce qui manque pour le niveau suivant. */
export function texteEvaluation(ev, famille = 'addsub', { flash = false } = {}) {
  const parts = [];
  if (ev.essais) parts.push(`réussite ${formaterPourcent(Math.round(ev.reussite * ev.essais), ev.essais)}`);
  // 0.64 (B8) : au flash, le temps de réponse n'est pas une vitesse de calcul.
  const manque = flash ? ev.manque.filter((m) => /essai|réussite/.test(m)) : ev.manque;
  if (ev.temps !== null && !flash) parts.push(formaterVitesse(ev.temps, famille));
  if (ev.prochain && manque.length) parts.push(`pour « ${ev.prochain.nom} » : ${manque.join(', ')}`);
  return parts.join(' · ');
}
