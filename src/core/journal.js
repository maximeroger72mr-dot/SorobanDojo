/**
 * 0.66 : le journal des colonnes : chaque colonne faite, avec son temps et sa réponse.
 *
 * Avant, on ne gardait que des moyennes par geste : impossible de savoir, après coup, quel geste ralentissait
 * une colonne. Ici, rien n'est interprété : les lignes, la réponse tapée, le temps. Les temps absurdes restent
 * dans le journal, et sont écartés à la LECTURE (la règle pourra changer, la donnée est là).
 *
 * Une entrée : { horodatage, date, src, l, r, ms, … }
 *   src : 'planche', 'feuille', 'examen', 'serie', 'marathon', 'lievre' ; l : « 578-78+12 » ; r : la réponse, ou null ;
 *   ms  : feuilles : d'une Entrée à la suivante ; séries : de l'affichage à Entrée (ms1 : à la première touche) ;
 *   options : i (rang sur la feuille), v (revenu v fois sur la colonne), abs (fenêtre quittée), rejeu, e (geste
 *   suivi par l'enquête, voir enquete.js), p (proposition), c (cadence du lièvre), perdu (ligne d'abandon), d (1 : la 1re
 *   ligne était déjà sur le soroban), aide.
 * Fonctions pures.
 */

import { occurrencesColonne, sousTotaux } from './generateur.js';
import { mediane } from './maitrise.js';

export const JOURNAL_MAX = 4000;
/** Trop long : plus de 3 fois le temps habituel, ET 15 s de plus (on a quitté l'ordinateur). */
export const FOIS_TROP_LONG = 3;
export const MARGE_MS = 15000;
/** Trop court : réponses recopiées d'une feuille imprimée, Entrée appuyée par erreur. */
export const PART_TROP_COURT = 0.3;

/** Temps absurde par rapport au temps habituel (les deux en ms, pour la même colonne). */
export const tropLong = (ms, habituel) => habituel > 0 && ms > FOIS_TROP_LONG * habituel && ms - habituel > MARGE_MS;

export const texteLignes = (lignes) => lignes.map((l, i) => `${i === 0 && l.op === '+' ? '' : l.op}${l.n}`).join('');
export const lireLignes = (texte) => (String(texte).match(/[+-]?\d+/g) ?? []).map((x) => ({ op: x[0] === '-' ? '-' : '+', n: Number(x.replace(/^[+-]/, '')) }));

/** Une colonne que le journal garde : entière, positive, affichée (ni voix ni flash). */
export const journalisable = (ex) => ex?.type === 'addsub' && Array.isArray(ex.lignes) && ex.lignes.length > 1 && !ex.negatif && !ex.decimales && !ex.voix && !ex.flash && !ex.denpyo && !ex.mental;

/**
 * Durée d'une feuille sans ses absences : un temps absurde compte pour le temps habituel de la feuille.
 * @param {Array<{ ms: number, u: number }>} temps  temps et nombre de chiffres de chaque colonne
 * @returns {{ enTrop: number, ecartes: number[] }}  ms à retirer, et rangs écartés
 */
export function absences(temps) {
  const utiles = temps.filter((t) => t.ms > 0 && t.u > 0);
  if (utiles.length < 3) return { enTrop: 0, ecartes: [] };
  const m = mediane(utiles.map((t) => t.ms / t.u));
  const ecartes = temps.map((t, i) => (t.u > 0 && tropLong(t.ms, m * t.u) ? i : -1)).filter((i) => i >= 0);
  return { enTrop: ecartes.reduce((s, i) => s + temps[i].ms - m * temps[i].u, 0), ecartes };
}

const memo = new Map();
/** Ce que contient une entrée : gestes (par clé), chiffres, format, juste ou non. Mis en mémoire : le calcul est lourd. */
export function lireColonne(x) {
  const cle = `${x.d ? 1 : 0}${x.l}`;
  let c = memo.get(cle);
  if (!c) {
    const lignes = lireLignes(x.l);
    const gestes = {};
    try { occurrencesColonne(lignes).slice(x.d ? 1 : 0).flat().forEach(({ cle: k }) => { gestes[k] = (gestes[k] ?? 0) + 1; }); } catch { /* entrée abîmée : sans geste, elle ne compte pas */ }
    const faites = x.d ? lignes.slice(1) : lignes;
    // Le format ne regarde pas le premier nombre : une soustraction part souvent d'un chiffre de plus (919 − 72),
    // et l'effet des emprunts disparaîtrait si ces colonnes n'étaient comparées qu'entre elles.
    const taille = Math.max(0, ...lignes.slice(1).map((l) => String(l.n).length));
    c = { gestes, u: faites.reduce((t, l) => t + String(l.n).length, 0), format: `${faites.length}x${taille}`, resultat: lignes.length ? sousTotaux(lignes).at(-1) : null };
    if (memo.size > 2 * JOURNAL_MAX) memo.clear();
    memo.set(cle, c);
  }
  return { ...c, juste: x.r === c.resultat };
}

/** Sources où l'élève tape son propre temps (au lièvre, la cadence est imposée). */
const CHRONOMETREES = ['planche', 'feuille', 'examen', 'serie', 'marathon'];

/**
 * Colonnes dont le temps veut dire quelque chose : justes, chronométrées, sans absence, ni trop longues ni trop
 * courtes pour leur format. `z` : temps par chiffre rapporté au temps habituel du format (logarithme).
 */
export function colonnesChronometrees(journal) {
  const l = journal.filter((x) => CHRONOMETREES.includes(x.src) && x.ms > 0 && !x.abs && !x.rejeu && !x.aide && !(x.v > 1)).map((x) => ({ x, ...lireColonne(x) })).filter((c) => c.juste && c.u);
  const groupes = {};
  for (const c of l) {
    c.t = c.x.ms / c.u;
    c.groupe = `${c.x.src === 'serie' || c.x.src === 'marathon' ? c.x.src : 'feuille'}|${c.format}`;
    (groupes[c.groupe] ??= []).push(c.t);
  }
  const tous = mediane(l.map((c) => c.t));
  return l.filter((c) => {
    const m = groupes[c.groupe].length >= 4 ? mediane(groupes[c.groupe]) : tous;
    if (tropLong(c.x.ms, m * c.u) || c.t < PART_TROP_COURT * m) return false;
    c.z = Math.max(-0.7, Math.min(0.7, Math.log(c.t / m)));
    return true;
  });
}

/** Colonnes répondues, justes ou fausses (une colonne rejouée ou aidée ne dit rien). */
export const colonnesRepondues = (journal) => journal.filter((x) => x.r !== null && x.r !== undefined && !x.rejeu && !x.aide).map((x) => ({ x, ...lireColonne(x) })).filter((c) => c.u);
