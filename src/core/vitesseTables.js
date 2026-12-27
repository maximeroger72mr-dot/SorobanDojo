/**
 * 0.65 : la vitesse des tables, une fois les tables maîtrisées (demande de l'élève).
 *
 * Avant, plus rien n'entretenait la vitesse : le test passait à un mois, puis s'arrêtait. Or la moyenne seule
 * cache les produits qui freinent (1,6 s de moyenne, mais 5 × 7 et 7 × 9 au-dessus de 2,2 s).
 *
 *  - Commence quand la leçon des tables est validée, le diagnostic fait, et qu'il reste au plus 2 produits à
 *    retravailler (le critère de la porte du « × 2 »).
 *  - Objectif, quatre critères ensemble : moyenne à 2 s au plus ; CHAQUE produit à 2 s au plus (temps habituel) ;
 *    95 % de justes sur les 100 dernières réponses ; aucun produit faux 2 fois sur ses 10 derniers essais.
 *  - Rythme : 3 fois par semaine, jamais deux jours de suite ; objectif atteint : une fois par semaine. S'il est
 *    reperdu, le rythme remonte de lui-même (rien n'est mémorisé : tout se relit dans les statistiques).
 *  - Série (3 min environ) : 4 produits visés, 5 fois chacun, au milieu de tous les autres, une fois chacun.
 *    Un produit faux revient une fois, un peu plus tard. Les produits « à retenir » n'y sont pas.
 */

import { alea } from './hasard.js';
import { ajouterJours } from './revision.js';
import { cleProduit, diagnosticTablesFait, medianeProduit, melanger, produitsARetravailler, tempsComptes } from './tables.js';
import { PRODUITS_DE_BASE } from './memoTables.js';

export const VITESSE_TABLES = {
  seuil: 2, justes: 0.95, reponses: 100, erreurs: 2, fenetre: 10, entree: 2,
  parSemaine: 3, ecart: 2, entretien: 7, cibles: 4, passages: 5, retour: 4, minutes: 3,
};
const V = VITESSE_TABLES;

/** Exercices de tables chronométrés (« retenir » se fait sans chrono, et répète les produits difficiles). */
const seriesChronometrees = (d) => (d.sessions ?? []).filter((s) => s.module === 'drills' && /^tables-/.test(s.mode) && s.mode !== 'tables-retenir' && s.total > 0);

/** Produits faux au moins 2 fois sur leurs 10 derniers essais, les pires d'abord. */
export function erreursRedondantes(stats = {}) {
  const n = (c) => (stats[c]?.hist ?? []).slice(-V.fenetre).filter((x) => !x.ok).length;
  return PRODUITS_DE_BASE.filter((c) => n(c) >= V.erreurs).sort((a, b) => n(b) - n(a));
}

/** Où en est-on des quatre critères ? */
export function etatVitesseTables(d) {
  const stats = d.tables ?? {};
  const temps = PRODUITS_DE_BASE.flatMap((c) => tempsComptes((stats[c]?.hist ?? []).slice(-6))).filter((t) => t != null);
  const moyenne = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
  const m = (c) => medianeProduit(stats, c) ?? Infinity;
  const lents = PRODUITS_DE_BASE.filter((c) => m(c) > V.seuil).sort((a, b) => m(b) - m(a));
  let total = 0;
  let justes = 0;
  for (const s of seriesChronometrees(d).reverse()) {
    if (total >= V.reponses) break;
    total += s.total;
    justes += s.justes;
  }
  const part = total ? justes / total : null;
  const redondantes = erreursRedondantes(stats);
  const criteres = {
    moyenne: moyenne != null && moyenne <= V.seuil,
    produits: lents.length === 0,
    justes: total >= V.reponses && part >= V.justes,
    redondantes: redondantes.length === 0,
  };
  return { moyenne, lents, part, reponses: total, redondantes, criteres, atteint: Object.values(criteres).every(Boolean) };
}

/** { actif, atteint, du, prochain } à une date ; actif : false tant que les tables ne sont pas maîtrisées. */
export function suiviVitesseTables(d, date) {
  const stats = d.tables ?? {};
  if (!d.paliers?.['p6-a']?.valide || !diagnosticTablesFait(stats) || produitsARetravailler(stats).length > V.entree) return { actif: false, atteint: false, du: false, prochain: null };
  const { atteint } = etatVitesseTables(d);
  const faites = [...new Set((d.sessions ?? []).filter((s) => s.module === 'drills' && s.mode === 'tables-vitesse' && !s.reglages?.interrompue && s.date <= date).map((s) => s.date))].sort();
  if (!faites.length) return { actif: true, atteint, du: true, prochain: date };
  let prochain = ajouterJours(faites.at(-1), atteint ? V.entretien : V.ecart);
  // 3 par semaine : la 4e attend que la première des trois ait 7 jours.
  const premiere = faites.at(-V.parSemaine);
  if (!atteint && premiere && ajouterJours(premiere, 7) > prochain) prochain = ajouterJours(premiere, 7);
  return { actif: true, atteint, du: prochain <= date, prochain };
}

/** Les 4 produits visés : 2 au plus pour leurs erreurs qui reviennent, les autres parce qu'ils sont les plus lents. */
export function ciblesVitesse(stats = {}, exclus = new Set()) {
  const permis = PRODUITS_DE_BASE.filter((c) => !exclus.has(c));
  const cibles = erreursRedondantes(stats).filter((c) => !exclus.has(c)).slice(0, 2);
  const m = (c) => medianeProduit(stats, c) ?? V.seuil;
  const lents = permis.filter((c) => !cibles.includes(c)).sort((a, b) => m(b) - m(a));
  return [...cibles, ...lents].slice(0, V.cibles);
}

/**
 * La série : un produit visé, un autre, un visé… ; un même produit n'est jamais posé deux fois de suite.
 */
export function creerVitesseTables(stats = {}, exclus = new Set()) {
  const cibles = ciblesVitesse(stats, exclus);
  const autres = melanger(PRODUITS_DE_BASE.filter((c) => !exclus.has(c) && !cibles.includes(c)));
  const reste = [...autres];
  const file = [];
  for (let k = 0; k < V.passages; k++) {
    const place = autres.splice(0, Math.ceil(autres.length / (V.passages - k)));
    for (const c of melanger(cibles)) file.push(...place.splice(0, 1), c);
    file.push(...place);
  }
  const revenus = new Set();
  return {
    cibles,
    restantes: () => file.length,
    suivant() {
      if (!file.length) return null;
      const [x, y] = file.shift().split('x').map(Number);
      const [a, b] = alea() < 0.5 ? [x, y] : [y, x];
      return { type: 'mul', a, b, resultat: a * b, table: true };
    },
    repondre(ex, juste) {
      const c = cleProduit(ex.a, ex.b);
      if (juste || revenus.has(c)) return;
      revenus.add(c);
      // Environ 4 questions plus tard, jamais collé à lui-même ; en fin de série, d'autres produits l'en séparent.
      const libre = () => file.map((_, i) => i).concat(file.length).filter((i) => i >= 2 && file[i - 1] !== c && file[i] !== c).sort((i, j) => Math.abs(i - V.retour) - Math.abs(j - V.retour))[0];
      while (libre() == null) file.push(melanger(reste.filter((x) => x !== c && x !== file.at(-1)))[0]);
      file.splice(libre(), 0, c);
    },
  };
}
