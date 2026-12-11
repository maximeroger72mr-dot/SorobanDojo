/**
 * Verdict d'un examen (0.59.1) : RÉUSSI ou PAS ENCORE en grand, le score avec son pourcentage,
 * une jauge avec le trait du seuil, et ce qui manquait (ou la marge). Pour les sprints, une
 * ligne par sprint : chacun doit atteindre le seuil.
 */

import { chiffresVerdict } from '../core/examen.js';
import { h, formaterDuree } from './dom.js';

/** 10 min 54 s plutôt que 654,4 s. */
const duree = (ms) => (ms < 60000 ? formaterDuree(ms) : `${Math.floor(ms / 60000)} min ${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')} s`);

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function jauge(v) {
  return h('div', { class: 'verdict-jauge', role: 'img', 'aria-label': `${v.pct} % de justes, seuil à ${v.seuilPct} %` },
    h('div', { class: 'verdict-rempli', style: `width:${Math.min(100, v.pct)}%` }),
    h('div', { class: 'verdict-seuil', style: `left:${v.seuilPct}%` }, h('span', {}, `${v.seuilPct} %`)));
}

/**
 * @param {object} o
 * @param {number} o.justes
 * @param {number} o.total
 * @param {number} [o.seuil]  fraction de justes demandée (0,7 par défaut)
 * @param {boolean} [o.reussi]  verdict imposé (sprints : chacun doit passer le seuil)
 * @param {{titre?: string, justes: number, total: number}[]} [o.parties]  les sprints
 * @param {number} [o.vides]  réponses laissées vides
 * @param {number} [o.dureeMs]
 * @param {number} [o.minutes]  temps imparti
 */
export function verdictExamen(o) {
  const v = chiffresVerdict(o.justes, o.total, o.seuil);
  const parties = (o.parties ?? []).map((x, i) => ({ titre: x.titre ?? `Partie ${i + 1}`, ...chiffresVerdict(x.justes, x.total, o.seuil) }));
  const reussi = o.reussi ?? (parties.length ? parties.every((x) => x.reussi) : v.reussi);
  // Ce qui a manqué : sur l'ensemble, ou dans le sprint le plus loin du seuil.
  const ratee = parties.filter((x) => !x.reussi).sort((a, b) => b.manque - a.manque)[0];
  const explication = reussi && parties.length
    ? `Chaque sprint devait atteindre ${v.seuilPct} % : ${parties.length > 2 ? 'tous sont réussis' : 'les deux sont réussis'}.`
    : reussi ? (v.marge ? `Il fallait ${v.requis} justes sur ${v.total} (${v.seuilPct} %) : ${pluriel(v.marge, 'juste')} de marge.` : `Il fallait ${v.requis} justes sur ${v.total} (${v.seuilPct} %) : réussi tout juste.`)
    : ratee
      ? `Chaque sprint doit atteindre ${v.seuilPct} % : « ${ratee.titre} » est à ${ratee.justes} / ${ratee.total}, il fallait ${ratee.requis} justes (${pluriel(ratee.manque, 'manquante')}).`
      : `Il fallait ${v.requis} justes sur ${v.total} (${v.seuilPct} %) : il en manquait ${v.manque}.`;
  return h('div', { class: `verdict ${reussi ? 'verdict-ok' : 'verdict-ko'}`, role: 'status' },
    h('div', { class: 'verdict-titre' }, reussi ? 'Réussi' : 'Pas encore réussi'),
    h('div', { class: 'verdict-score' }, h('span', { class: 'verdict-points' }, `${v.justes} / ${v.total}`), h('span', { class: 'verdict-pct' }, `${v.pct} %`)),
    jauge(v),
    h('p', { class: 'verdict-explication' }, explication),
    parties.length ? h('table', { class: 'verdict-parties' }, parties.map((x) => h('tr', { class: x.reussi ? 'ok' : 'ko' },
      h('td', {}, x.titre), h('td', {}, `${x.justes} / ${x.total}`), h('td', {}, `${x.pct} %`), h('td', {}, x.reussi ? '✓ réussi' : `✗ ${x.manque} de moins que le seuil`)))) : null,
    o.dureeMs != null || o.vides ? h('p', { class: 'discret verdict-detail' }, [
      o.dureeMs != null ? `Temps : ${duree(o.dureeMs)}${o.minutes ? ` sur ${o.minutes} min` : ''}` : null,
      o.vides ? `${pluriel(o.vides, 'case')} sans réponse` : null,
    ].filter(Boolean).join(' · ')) : null);
}
