/**
 * 0.41 : vues « ma semaine » et « mon mois ».
 *  - La semaine : l'équilibre du temps de pratique des 7 derniers jours entre apprendre, consolider,
 *    vitesse et volume, anzan, examens ; et ce qui a manqué.
 *  - Le mois : les 4 prochaines semaines, avec les leçons prévues au rythme des 28 derniers jours
 *    (colonnes et × ÷ en alternance) et l'examen de la semaine (vendredi au dimanche).
 * Fonctions pures.
 */

import { SOUS_PALIERS, sousPalier, pisteDe } from './curriculum.js';
import { porteMulDiv } from './parcours.js';

const CATEGORIES = [
  { id: 'apprendre', nom: 'Apprendre', modules: ['lecons', 'lecture'] },
  { id: 'consolider', nom: 'Consolider', modules: ['revisions', 'erreurs', 'verification', 'minaoshi', 'naoshi'] },
  { id: 'vitesse', nom: 'Vitesse et volume', modules: ['planches', 'rythme', 'drills', 'defis', 'marches', 'muldiv', 'jeux', 'quotidien', 'circuit', 'dictee', 'denpyo'] },
  { id: 'anzan', nom: 'Anzan', modules: ['anzan'] },
  { id: 'examens', nom: 'Examens', modules: ['examen', 'epreuves', 'positionnement'] },
];
/**
 * 0.64 (audit 0.62, B6) : la catégorie d'une séance. Les leçons d'anzan et la dictée de tête comptent en
 * anzan ; la dictée sur soroban, en vitesse et volume.
 */
export function categorieSession(s) {
  if (s.module === 'lecons' && sousPalier(s.reglages?.sousPalier)?.mental) return 'anzan';
  if (s.module === 'dictee' && s.mode === 'anzan') return 'anzan';
  return CATEGORIES.find((x) => x.modules.includes(s.module))?.id ?? null;
}
const ajouter = (date, n) => new Date(new Date(`${date}T12:00`).getTime() + n * 86400000).toISOString().slice(0, 10);

/** Répartition du temps des 7 derniers jours (minutes et parts) et la catégorie qui a manqué. */
export function equilibreSemaine(d, date) {
  const depuis = ajouter(date, -6);
  const min = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
  for (const s of d.sessions ?? []) {
    if (s.date < depuis || s.date > date) continue;
    const c = categorieSession(s);
    if (c) min[c] += (s.dureeMs ?? 0) / 60000;
  }
  const total = Object.values(min).reduce((a, b) => a + b, 0);
  const parts = CATEGORIES.map((c) => ({ ...c, minutes: Math.round(min[c.id]), part: total ? min[c.id] / total : 0 }));
  // Ce qui manque : une catégorie à moins de 5 % (hors examens, hebdomadaires).
  const manque = total >= 30 ? parts.filter((p) => p.id !== 'examens' && p.part < 0.05).map((p) => p.nom) : [];
  return { total: Math.round(total), parts, manque };
}

/**
 * Les 4 prochaines semaines : leçons prévues (au rythme récent, au moins une par semaine) et examen.
 * @param {(sp) => boolean} ouverte  la leçon est-elle ouverte (ou le sera-t-elle dans l'ordre) ?
 */
export function planMois(d, date) {
  const valide = (id) => !!d.paliers?.[id]?.valide;
  const depuis = ajouter(date, -28);
  const recentes = SOUS_PALIERS.filter((sp) => !sp.mental && d.paliers?.[sp.id]?.valide >= depuis).length;
  const rythme = Math.max(1, Math.round(recentes / 4));
  const colonnes = SOUS_PALIERS.filter((sp) => pisteDe(sp) === 'colonnes' && !valide(sp.id) && sp.type !== 'theorie');
  const muldiv = SOUS_PALIERS.filter((sp) => pisteDe(sp) === 'muldiv' && !valide(sp.id));
  // Alternance des deux pistes. 0.64 (audit 0.62, B7) : la porte de × ÷ est celle du reste de l'application
  // (parcours.porteMulDiv) ; les leçons qu'elle attend peuvent être validées, ou placées plus tôt dans ce
  // plan. L'argent et les tables, imprévisibles, sont supposés acquis d'ici là.
  const placees = new Set();
  const ouverte = (sp) => porteMulDiv(d, sp).conditions.every((c) => c.ok || !c.lecon || valide(c.lecon) || placees.has(c.lecon));
  const file = [];
  let ic = 0;
  let im = 0;
  const placer = (x) => { file.push(x); placees.add(x.id); };
  while (file.length < rythme * 4) {
    const avant = file.length;
    if (ic < colonnes.length) placer(colonnes[ic++]);
    if (file.length < rythme * 4 && im < muldiv.length && ouverte(muldiv[im])) placer(muldiv[im++]);
    if (file.length === avant) break;
  }
  const lundi = (x) => { const j = new Date(`${x}T12:00`); j.setDate(j.getDate() - ((j.getDay() + 6) % 7)); return j.toISOString().slice(0, 10); };
  const debut = lundi(date);
  return Array.from({ length: 4 }, (_, k) => {
    const l = ajouter(debut, 7 * k);
    return { du: l, au: ajouter(l, 6), examen: ajouter(l, 4), lecons: file.slice(k * rythme, (k + 1) * rythme) };
  });
}
