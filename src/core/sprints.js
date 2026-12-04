/**
 * Sprints : des réflexes à automatiser à part, hors du calcul complet.
 *
 *  - Division avec reste : « dans 53, combien de fois 7, et combien reste-t-il ? » (7, reste 4).
 *    Le pont entre les tables « à l'endroit » et la division.
 *  - Lecture du complément : un soroban affiche le complément d'un résultat négatif
 *    (99 947 283 après un emprunt imaginaire) ; on tape le résultat (−52 717).
 *  - Arrondi : un nombre avec une décimale de trop, à arrondir au rang demandé (millième, ou
 *    unité pour les montants), sans se tromper de rang.
 *  - Lecture éclair : un grand nombre s'affiche un instant ; on le pose sur le soroban, puis on
 *    le tape. Entraîne la lecture par tranches de 3 chiffres, bien avant les colonnes longues.
 *
 * Fonctions pures de tirage ; les écrans sont dans modules/jeux.js.
 */

import { entier } from './aleatoire.js';
import { alea } from './hasard.js';

const fr = (n, o) => n.toLocaleString('fr-FR', o);

/**
 * Division avec reste par un diviseur à 1 chiffre : quotient 1 à 9, reste 0 à diviseur − 1.
 * 0.54 : niveau 2, diviseur à 2 chiffres (11 à 29) : l'estimation de la division par 2 chiffres.
 */
export function tirerReste(precedent = null, niveau = 1) {
  for (;;) {
    const b = niveau >= 2 ? entier(11, 29) : entier(2, 9);
    const q = entier(1, 9);
    // Un reste nul une fois sur six seulement : c'est le reste qu'on entraîne.
    const r = alea() < 1 / 6 ? 0 : entier(1, b - 1);
    const a = b * q + r;
    if (precedent && precedent.a === a && precedent.b === b) continue;
    return { a, b, q, r, texte: `${a} ÷ ${b}`, attendu: `${q}${r}`, correction: `${b} × ${q} = ${b * q}, reste ${r}` };
  }
}

/**
 * 0.52 (audit des exercices 0.51) : division réflexe, la table à l'envers. « 56 ÷ 7 » ou « 7 × ? = 56 » :
 * c'est le chiffre du quotient, cherché à chaque étape d'une division au soroban.
 */
export function tirerDivisionReflexe(precedent = null) {
  for (;;) {
    const b = entier(2, 9);
    const q = entier(2, 9);
    if (precedent && precedent.b === b && precedent.q === q) continue;
    const trou = alea() < 0.35;
    return { b, q, produit: b * q, texte: trou ? `${b} × ? = ${b * q}` : `${b * q} ÷ ${b}`, attendu: q, correction: `${b} × ${q} = ${b * q}` };
  }
}

/** La réponse tapée (« 74 », « 7 4 », « 7r4 », « 7 reste 4 ») vaut-elle quotient puis reste ? */
export const resteJuste = (q, texte) => String(texte).replace(/\D/g, '') === q.attendu;

/**
 * Complément d'un résultat négatif sur `chiffres` tiges : le soroban affiche 10^chiffres − v.
 * v a entre 1 et `chiffres` chiffres : les 9 de tête (99 947 283) font partie de la lecture.
 */
export function tirerComplement(chiffres, precedent = null) {
  for (;;) {
    const k = entier(Math.max(1, chiffres - 4), chiffres);
    const v = entier(k === 1 ? 1 : 10 ** (k - 1), 10 ** k - 1);
    // Un résultat finissant par 0 change la règle (le « 10 » se prend sur le dernier chiffre non nul) :
    // gardé, mais rare.
    if (v % 10 === 0 && alea() < 0.8) continue;
    if (precedent && precedent.v === v) continue;
    const affiche = 10 ** chiffres - v;
    return { chiffres, v, affiche, resultat: -v,
      correction: `${fr(10 ** chiffres)} − ${fr(affiche)} = ${fr(v)} : le résultat est −${fr(v)} (complément à 9 de chaque chiffre, à 10 pour le dernier chiffre non nul)` };
  }
}

/** Réponse au complément : le nombre, avec ou sans le signe moins. */
export const complementJuste = (q, reponse) => reponse !== null && Math.abs(reponse) === q.v;

/**
 * Arrondi : au millième (nombre montré avec 4 ou 5 décimales) ou à l'unité (1 ou 2 décimales).
 * Un cas sur quatre fait remonter une retenue (… 9 suivi de 5 ou plus).
 */
const RANGS = ['à l\'unité', 'au dixième', 'au centième', 'au millième', 'au dix-millième'];
const NOMS_RANGS = ['l\'unité', 'le dixième', 'le centième', 'le millième', 'le dix-millième'];
/** 0.54 : niveau 2, les autres rangs (dixième, centième, dix-millième), mêlés au millième et à l'unité. */
export function tirerArrondi(precedent = null, niveau = 1) {
  for (;;) {
    const rang = niveau >= 2 ? [0, 1, 2, 3, 4][entier(0, 4)] : alea() < 0.5 ? 3 : 0;
    const d = rang + entier(1, 2);
    let N = entier(10 ** d, 10 ** (d + entier(1, 3)) - 1);
    if (alea() < 0.25) {
      // Retenue : le chiffre du rang vaut 9, le suivant 5 ou plus.
      const coupe = 10 ** (d - rang);
      N = (Math.floor(N / coupe / 10) * 10 + 9) * coupe + entier(5, 9) * (coupe / 10) + (coupe >= 100 ? entier(0, 9) : 0);
    }
    const coupe = 10 ** (d - rang);
    if (N % coupe === 0) continue; // déjà arrondi : rien à faire
    const arrondi = Math.floor(N / coupe) + (N % coupe >= coupe / 2 ? 1 : 0);
    const texte = fr(N / 10 ** d, { minimumFractionDigits: d, maximumFractionDigits: d });
    if (precedent && precedent.texte === texte) continue;
    const suivant = Math.floor((N % coupe) / (coupe / 10));
    return { texte, rang, resultat: arrondi / 10 ** rang, consigne: RANGS[rang],
      correction: `le chiffre qui suit ${NOMS_RANGS[rang]} est ${suivant} : ${suivant >= 5 ? '5 ou plus, on arrondit au-dessus' : 'moins de 5, on garde'} → ${fr(arrondi / 10 ** rang, { minimumFractionDigits: rang, maximumFractionDigits: rang })}` };
  }
}

/** Réponse à l'arrondi, comparée au rang demandé. */
export const arrondiJuste = (q, reponse) => reponse !== null && Math.round(reponse * 10 ** q.rang) === Math.round(q.resultat * 10 ** q.rang);

// ------------------------------------------------------------------ lecture éclair

/** Grand nombre de `chiffres` chiffres, sans 0 en tête ; un zéro interne une fois sur trois dès 4 chiffres. */
export function tirerGrandNombre(chiffres, precedent = null) {
  for (;;) {
    let n = entier(10 ** (chiffres - 1), 10 ** chiffres - 1);
    if (chiffres >= 4 && alea() < 1 / 3) {
      const s = String(n).split('');
      s[entier(1, chiffres - 2)] = '0';
      n = Number(s.join(''));
    }
    if (n !== precedent) return n;
  }
}

/** Tranches de 3 chiffres d'un nombre (ce que l'œil doit prendre d'un bloc). */
export const tranches = (chiffres) => Math.ceil(chiffres / 3);
/** Durée d'affichage de départ (secondes) : 0,9 s par tranche. */
export const dureeEclairDepart = (chiffres) => Math.round(90 * tranches(chiffres)) / 100;
export const dureeEclairMin = (chiffres) => Math.round(25 * tranches(chiffres)) / 100;
/** Durée suivante : −10 % après trois réussites de suite (deux avant la 0.52 : équilibre vers 78 %, désormais 84 %), +20 % après une erreur. */
export function dureeEclairSuivante(duree, chiffres, juste, serie) {
  const d = juste ? (serie > 0 && serie % 3 === 0 ? duree * 0.9 : duree) : duree * 1.2;
  return Math.round(Math.min(dureeEclairDepart(chiffres) * 1.5, Math.max(dureeEclairMin(chiffres), d)) * 100) / 100;
}
