/**
 * 0.58 (audit 0.57) : UNE seule source pour les gestes permis et pour le contrôle des acquis.
 *
 * Avant, chaque activité construisait sa liste : les planches de cascades ajoutaient les grands amis (sans
 * eux, pas de cascade), le marathon de cascades non (aucune colonne possible, écran vide) ; le filtre des
 * multiplications existait dans les leçons, pas dans le défi ; les replis du marathon, de l'anzan et de la
 * dictée retombaient sur « tout est permis ».
 *
 *  - gestesPermis(acquis, cibles) : ce qu'un exercice ciblé peut contenir ;
 *  - repliPermis(acquis, cibles) : ce qu'un repli peut contenir (jamais au-delà des acquis) ;
 *  - horsAcquis(ex, acquis) : les gestes d'un exercice qui sortent des acquis (contrôle en sortie) ;
 *  - gestesDemontres(resultats) : les gestes réussis dans une épreuve (équivalence, examen.js).
 */

import { famille, analyserMotif } from './motifs.js';
import { analyserOperation } from './generateur.js';
import { gestesMultiplication } from './curriculum.js';

const DIRECTS = famille('direct');
const estCascade = (c) => String(c).startsWith('cascade');

/**
 * Gestes permis pour des cibles : les gestes directs et les cibles ; pour une cascade, en plus les acquis
 * et les grands amis (une cascade naît d'un grand ami ou d'un combiné qui tombe sur une tige à 9 ou à 0 :
 * sans eux, aucune colonne ne se forme).
 * @param {Set<string>|string[]} acquis  motifsAppris de l'élève
 * @param {string[]} cibles
 */
export function gestesPermis(acquis, cibles) {
  const s = new Set([...DIRECTS, ...cibles]);
  if (cibles.some(estCascade)) for (const c of [...acquis, ...famille('grand')]) s.add(c);
  return s;
}

/** Repli d'un générateur coincé : les acquis et les cibles, jamais « tout est permis ». */
export const repliPermis = (acquis, cibles = []) => new Set([...DIRECTS, ...acquis, ...cibles]);

/** Gestes (motifs) d'une colonne d'addition/soustraction, recalculés ligne à ligne. */
export function gestesColonne(ex) {
  if (ex?.motifs) return ex.motifs;
  if (!ex?.lignes) return [];
  const motifs = [];
  let v = 0;
  const tiges = Math.max(...ex.lignes.map((l) => String(l.n).length)) + 4;
  for (const [i, l] of ex.lignes.entries()) {
    const a = analyserOperation(v, i === 0 ? '+' : l.op, l.n, tiges);
    if (!a) return motifs;
    motifs.push(...a.motifs);
    v = a.resultat;
  }
  return motifs;
}

/** Gestes d'un exercice (colonne ou multiplication) ; [] pour les autres types. */
export function gestesExercice(ex) {
  if (!ex || ex.decimales || ex.negatif) return [];
  if (ex.type === 'addsub') return gestesColonne(ex);
  if (ex.type === 'mul' && Number.isInteger(ex.a) && Number.isInteger(ex.b)) return [...gestesMultiplication(ex.a, ex.b)];
  return [];
}

/** Gestes d'un exercice qui sortent des acquis (contrôle en sortie). */
export function horsAcquis(ex, acquis) {
  const a = acquis instanceof Set ? acquis : new Set(acquis);
  return gestesExercice(ex).filter((m) => !a.has(m));
}

/** Gestes réussis dans une épreuve : ceux des problèmes justes (colonnes et multiplications). */
export function gestesDemontres(resultats = []) {
  const s = new Set();
  for (const r of resultats) if (r?.juste) for (const m of gestesExercice(r.ex)) s.add(m);
  return [...s];
}

/**
 * Une leçon est-elle démontrée par les gestes réussis ? Chaque famille de ses cibles (sens et règle :
 * « + grand ami », « − combiné », « cascade »…) doit avoir été réussie au moins une fois.
 */
export function leconDemontree(sp, gestes) {
  const g = new Set(gestes);
  const familles = (liste) => new Set(liste.filter((c) => !String(c).endsWith(':direct')).map((c) => (estCascade(c) ? c : (({ op, regle }) => `${op}${regle}`)(analyserMotif(c)))));
  const vues = familles([...g]);
  return [...familles(sp.cibles ?? [])].every((f) => vues.has(f));
}

/** Ce qu'une épreuve démontre : gestes réussis et types d'opérations réussies (colonnes, ×, ÷). */
export function epreuveDemontree(resultats = []) {
  const types = new Set();
  for (const r of resultats) if (r?.juste && r.ex?.type) types.add(String(r.ex.type).startsWith('div') ? 'div' : String(r.ex.type).startsWith('mul') ? 'mul' : r.ex.type);
  return { gestes: gestesDemontres(resultats), types: [...types] };
}

/**
 * Une leçon est-elle démontrée par une épreuve ? Colonnes : chaque famille de ses gestes réussie au moins
 * une fois ; × et ÷ (et leurs placements, la leçon des tables) : au moins une opération de ce type juste ;
 * les autres (lecture, paires, photo…) : oui.
 */
export function leconDemontreeParEpreuve(sp, demontre) {
  if (!sp) return false;
  if (sp.type === 'addsub') return leconDemontree(sp, demontre.gestes ?? []);
  const t = new Set(demontre.types ?? []);
  if (['mul', 'table', 'muldec'].includes(sp.type) || (sp.type === 'placement' && sp.op !== 'div')) return t.has('mul');
  if (['div', 'divdec', 'divarrondi'].includes(sp.type) || (sp.type === 'placement' && sp.op === 'div')) return t.has('div');
  return true;
}
