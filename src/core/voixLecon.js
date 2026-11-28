/**
 * 0.44 : lecture à voix haute des colonnes pendant l'entraînement d'une leçon (読上算, yomiage) : les
 * yeux restent sur le soroban. Fonctions pures : le plan de lecture d'une colonne et l'allure, qui suit
 * l'élève en restant un peu devant lui.
 *
 * Allure (secondes par chiffre) :
 *  - départ : 5 % plus vite que l'allure habituelle de l'élève sur la leçon (médiane de ses 30 derniers
 *    exercices ; sinon le seuil de l'argent de la leçon) ; ou, déjà lue, l'allure gardée 5 % plus lente ;
 *  - colonne juste : 3 % plus vite ; erreur : 8 % moins vite ; deux erreurs de suite : retour à l'allure
 *    habituelle ;
 *  - plafond : le seuil de l'or de la leçon (inutile d'aller au-delà) ; plancher : l'allure habituelle.
 * Le temps de ces colonnes n'entre ni dans les vitesses ni dans les gestes : la voix impose son rythme
 * (la justesse et le volume, eux, comptent).
 */

import { nombreEnMots } from './motsNombre.js';

export const ALLURE_DEPART = 0.95;
export const PLUS_VITE = 0.97;
export const MOINS_VITE = 1.08;
export const REPRISE = 1.05;
export const SPC_MIN = 0.3;
export const SPC_MAX = 6;
const arrondi = (x) => Math.round(x * 100) / 100;
/** Entre le plafond (l'allure la plus rapide visée) et le plancher (la plus lente admise), en s par chiffre. */
const borner = (x, { plafond = SPC_MIN, plancher = SPC_MAX } = {}) => {
  const haut = Math.min(SPC_MAX, plancher);
  const bas = Math.max(SPC_MIN, Math.min(plafond, haut));
  return arrondi(Math.min(haut, Math.max(bas, x)));
};

/**
 * Allure de départ, en secondes par chiffre.
 * @param {number|null} memorisee  allure atteinte la dernière fois sur cette leçon
 * @param {number|null} habituelle  médiane de l'élève sur la leçon (s par chiffre)
 * @param {{ argent?: number, or?: number }} seuils  seuils de la leçon
 */
export function allureDepart(memorisee, habituelle, { argent = 3, or = 1.5 } = {}) {
  const plancher = habituelle ?? argent;
  if (memorisee >= SPC_MIN) return borner(memorisee * REPRISE, { plafond: or, plancher });
  return borner(plancher * ALLURE_DEPART, { plafond: or, plancher });
}
/**
 * Allure après une colonne.
 * @param {{ habituelle?: number, or?: number, erreursSuite?: number }} o  erreursSuite : erreurs de suite,
 *   celle-ci comprise
 */
export function allureApres(spc, juste, { habituelle = null, or = SPC_MIN, erreursSuite = 0 } = {}) {
  const plancher = habituelle ?? SPC_MAX;
  if (!juste && erreursSuite >= 2 && habituelle) return borner(habituelle, { plafond: or, plancher });
  return borner(spc * (juste ? PLUS_VITE : MOINS_VITE), { plafond: or, plancher });
}

/** Débit de la voix : plus rapide quand l'allure l'est (0,9 à 1,6). */
export const debitPour = (spc) => (spc >= 2 ? 0.95 : spc >= 1.3 ? 1.15 : spc >= 0.9 ? 1.35 : 1.6);

const chiffres = (n) => String(Math.abs(n)).length;
/**
 * Plan de lecture : pour chaque ligne, le texte dit (« moins » devant une soustraction), le débit et la
 * durée de la ligne (allure × chiffres + 0,3 s pour l'enchaînement).
 * @param {{op:string, n:number}[]} lignes
 */
export function lectureVoix(lignes, spc) {
  const debit = debitPour(spc);
  return lignes.map((l, k) => ({
    texte: `${k > 0 && l.op === '-' ? 'moins ' : ''}${nombreEnMots(l.n)}`,
    debit,
    ms: Math.round((spc * chiffres(l.n) + 0.3) * 1000),
  }));
}
