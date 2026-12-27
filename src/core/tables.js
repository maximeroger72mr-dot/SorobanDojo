/**
 * Tables de multiplication (九九) : drills de vitesse.
 *
 *  - « 81 produits » : tous les produits de 1 × 1 à 9 × 9, dans le désordre, une seule fois chacun ;
 *  - « mes plus lents » : tirage pondéré par la lenteur et les erreurs de chaque produit ;
 *  - « table de N » : N × 1 à N × 9 dans le désordre (N peut être un diviseur à 2 chiffres, 12 à 19,
 *    utile pour la division).
 * Les produits sont notés dans la progression (temps et erreurs), pour cibler les plus lents.
 */

import { entier } from './aleatoire.js';
import { alea } from './hasard.js';

export const melanger = (t) => {
  const r = [...t];
  for (let i = r.length - 1; i > 0; i--) {
    const j = entier(0, i);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/**
 * 0.64.3 : la vraie médiane d'une liste TRIÉE (moyenne des deux temps du milieu si leur nombre est pair). Avant,
 * le plus lent des deux : avec 6 temps, 3 rapides et 3 lents, le produit passait pour lent.
 */
const medianeTriee = (t) => (t.length ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : null);

export const cleProduit = (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`;
const exercice = (a, b) => ({ type: 'mul', a, b, resultat: a * b, table: true });

/** Les 81 produits dans le désordre. */
export function serie81() {
  const t = [];
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) t.push(exercice(a, b));
  return melanger(t);
}

/**
 * Plusieurs tables mélangées (ex. 7, 8 et 9) : chaque produit une fois, dans le désordre.
 * Mélanger oblige à retrouver le produit sans savoir d'avance dans quelle table on est.
 */
export function serieTables(liste, exclus = new Set()) {
  const vus = new Set();
  const t = [];
  for (const n of liste) {
    for (let i = 1; i <= 9; i++) {
      const cle = cleProduit(n, i);
      if (n < 10 && vus.has(cle)) continue; // 7 × 8 et 8 × 7 : une seule fois
      if (exclus.has(cle)) continue; // 0.45 : à retenir d'abord (sans chrono)
      vus.add(cle);
      t.push(alea() < 0.5 ? exercice(n, i) : exercice(i, n));
    }
  }
  return melanger(t);
}

/** Table d'un nombre (N × 1 à N × 9) dans le désordre. */
export function serieTable(n) {
  return melanger(Array.from({ length: 9 }, (_, i) => (alea() < 0.5 ? exercice(n, i + 1) : exercice(i + 1, n))));
}

/** Seuil du diagnostic : un produit plus lent que 2,5 s (ou raté récemment) est à retravailler. */
export const SEUIL_PRODUIT_S = 2.5;
/**
 * 0.57 : un temps lent du test des tables (essai marqué `test: 1`) ne compte que s'il n'est pas seul :
 * le produit était déjà lent avant, ou le redevient ensuite (le test ne mesure chaque produit qu'une fois).
 */
export function tempsComptes(recents) {
  const lent = (x) => x.ok && x.t != null && x.t > SEUIL_PRODUIT_S;
  const autresLents = (x) => recents.some((y) => y !== x && lent(y));
  return recents.filter((x) => x.ok && !(x.test && lent(x) && !autresLents(x))).map((x) => x.t);
}
const etatProduit = (stats, a, b) => {
  const recents = (stats[cleProduit(a, b)]?.hist ?? []).slice(-6);
  const temps = tempsComptes(recents).sort((x, y) => x - y);
  // Seul temps juste : un temps lent du test, écarté : ni lent, ni « jamais juste ».
  const mediane = temps.length ? medianeTriee(temps) : recents.some((x) => x.ok) ? SEUIL_PRODUIT_S : null;
  // 0.58 (audit 0.57 A4-02) : « faux récemment » = la dernière réponse fausse, ou 2 erreurs sur les 6 dernières.
  // Avant : une seule erreur dans les 3 dernières ; avec 3 % d'erreurs d'inattention, 4 produits en moyenne
  // restaient « à revoir », et la porte du « × 2 » (2 au plus) restait fermée des semaines.
  const fauxRecent = !!recents.length && (!recents.at(-1).ok || recents.filter((x) => !x.ok).length >= 2);
  return { vu: recents.length > 0, mediane, erreurs: fauxRecent ? 1 : 0 };
};

/**
 * Produits à retravailler (diagnostic des 81) : faux récemment (dernière réponse fausse, ou 2 erreurs sur
 * les 6 dernières) ou plus lents que 2,5 s. Ils
 * restent dans « Mes produits les plus lents » jusqu'à repasser sous 2,5 s, sans erreur.
 */
export function produitsARetravailler(stats) {
  const r = [];
  for (let a = 1; a <= 9; a++) {
    for (let b = a; b <= 9; b++) {
      const e = etatProduit(stats, a, b);
      if (e.vu && (e.erreurs > 0 || e.mediane === null || e.mediane > SEUIL_PRODUIT_S)) r.push(cleProduit(a, b));
    }
  }
  return r;
}

/** Le diagnostic des 81 produits est-il fait (tous les produits vus au moins une fois) ? */
export function diagnosticTablesFait(stats) {
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (!etatProduit(stats, a, b).vu) return false;
  return true;
}

/**
 * Produits les plus lents ou les plus ratés : poids = temps médian récent (2 s par défaut) ×
 * (1 + erreurs récentes). Évite de reposer le même produit deux fois de suite.
 */
export function produitLent(stats, precedent, exclus = new Set()) {
  const candidats = [];
  // Après le diagnostic : seulement les produits à retravailler, tant qu'il y en a au moins 3.
  const cibles = new Set(produitsARetravailler(stats).filter((c) => !exclus.has(c)));
  const filtrer = cibles.size >= 3;
  for (let a = filtrer ? 1 : 2; a <= 9; a++) {
    for (let b = a; b <= 9; b++) {
      if (filtrer && !cibles.has(cleProduit(a, b))) continue;
      if (exclus.has(cleProduit(a, b))) continue;
      const h = stats[cleProduit(a, b)]?.hist ?? [];
      const recents = h.slice(-6);
      const temps = recents.filter((x) => x.ok).map((x) => x.t).sort((x, y) => x - y);
      const mediane = medianeTriee(temps) ?? 2;
      const erreurs = recents.filter((x) => !x.ok).length;
      candidats.push({ a, b, poids: mediane * (1 + erreurs) ** 2 });
    }
  }
  if (!candidats.length) return produitLent(stats, precedent); // tout est à retenir : on ne filtre plus
  for (;;) {
    const total = candidats.reduce((s, c) => s + c.poids, 0);
    let x = alea() * total;
    const c = candidats.find((k) => (x -= k.poids) < 0) ?? candidats.at(-1);
    if (cleProduit(c.a, c.b) === precedent && candidats.length > 1) continue;
    return alea() < 0.5 ? exercice(c.a, c.b) : exercice(c.b, c.a);
  }
}

// ------------------------------------------------------------------ criblage et acharnement

/** Durée du criblage, et seuils de l'acharnement (secondes, jusqu'à la PREMIÈRE touche). */
export const CRIBLAGE_S = 60;
export const ACHARNEMENT = { produits: 4, lent: 2, rapide: 1.5, suite: 3, retour: 3, plafond: 80 };

/** Criblage : les 36 produits de base (2 × 2 à 9 × 9, chacun une fois), dans le désordre. */
export function serieCriblage(exclus = new Set()) {
  const t = [];
  for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) if (!exclus.has(cleProduit(a, b))) t.push(alea() < 0.5 ? exercice(a, b) : exercice(b, a));
  return melanger(t);
}

/**
 * Les `n` pires produits (2 × 2 à 9 × 9) : poids = temps médian récent × (1 + erreurs récentes)²,
 * le même que pour « mes produits les plus lents ». Un produit jamais vu compte pour 2 s.
 * @returns {Array<[number, number]>}
 */
export function piresProduits(stats, n = ACHARNEMENT.produits, exclus = new Set()) {
  const liste = [];
  for (let a = 2; a <= 9; a++) {
    for (let b = a; b <= 9; b++) {
      if (exclus.has(cleProduit(a, b))) continue;
      const recents = (stats[cleProduit(a, b)]?.hist ?? []).slice(-6);
      const temps = recents.filter((x) => x.ok).map((x) => x.t).sort((x, y) => x - y);
      const mediane = medianeTriee(temps) ?? 2;
      const erreurs = recents.filter((x) => !x.ok).length;
      // À poids égal, les grands produits d'abord (7 × 8 avant 2 × 3).
      liste.push({ a, b, poids: mediane * (1 + erreurs) ** 2 + (a * b) / 1000 });
    }
  }
  return liste.sort((x, y) => y.poids - x.poids).slice(0, n).map((x) => [x.a, x.b]);
}

/**
 * Acharnement : on ne travaille que quelques « bêtes noires ». Un produit faux ou lent (plus de
 * 2 s) revient exactement 3 questions plus tard ; l'exercice se termine quand CHAQUE produit a
 * été réussi 3 fois de suite en moins de 1,5 s (temps jusqu'à la première touche).
 * @param {Array<[number, number]>} produits
 * @returns {{ suivant: () => object|null, repondre: (juste:boolean, t:number) => void, etat: () => object }}
 */
/**
 * 0.53 (retour de l'élève) : le seuil de l'acharnement est RELATIF au produit : 80 % de son temps médian
 * récent, jamais sous 1,5 s (l'objectif final, sur plusieurs jours) ni au-dessus de 2 s. Le produit doit
 * progresser dans la séance, pas atteindre l'or d'un coup. Avant : 1,5 s pour tous, dès la première séance.
 */
export function seuilAcharnement(stats, cle) {
  const [a, b] = cle.split('x').map(Number);
  const m = etatProduit(stats, a, b).mediane;
  if (m == null) return ACHARNEMENT.lent;
  return Math.round(Math.min(ACHARNEMENT.lent, Math.max(ACHARNEMENT.rapide, 0.8 * m)) * 20) / 20;
}
/** Temps médian récent d'un produit (s), null s'il n'a jamais été réussi. */
export const medianeProduit = (stats, cle) => { const [a, b] = cle.split('x').map(Number); return etatProduit(stats, a, b).mediane; };

/**
 * Acharnement : un produit est acquis quand 3 des 4 dernières réponses sont justes sous SON seuil
 * (0.53 : avant, 3 de suite ; une hésitation remettait tout à zéro). `stats` : les statistiques des tables
 * AVANT la séance (seuils et temps de départ).
 */
export function creerAcharnement(produits, regles = ACHARNEMENT, stats = {}) {
  const cles = produits.map(([a, b]) => cleProduit(a, b));
  const fenetres = Object.fromEntries(cles.map((c) => [c, []]));
  const temps = Object.fromEntries(cles.map((c) => [c, []]));
  const seuils = Object.fromEntries(cles.map((c) => [c, seuilAcharnement(stats, c)]));
  const avant = Object.fromEntries(cles.map((c) => [c, medianeProduit(stats, c)]));
  const rapides = (c) => fenetres[c].slice(-4).filter(Boolean).length;
  const acquis = (c) => rapides(c) >= regles.suite;
  let file = melanger([...cles]);
  let courant = null;
  let questions = 0;
  const fini = () => cles.every(acquis) || questions >= regles.plafond;
  return {
    suivant() {
      if (fini()) return null;
      if (!file.length) file = melanger(cles.filter((c) => !acquis(c)));
      courant = file.shift();
      const [a, b] = courant.split('x').map(Number);
      return alea() < 0.5 ? exercice(a, b) : exercice(b, a);
    },
    repondre(juste, t) {
      questions += 1;
      const rapide = juste && t <= seuils[courant];
      fenetres[courant].push(rapide);
      if (juste) temps[courant].push(t);
      if (acquis(courant)) return;
      // Faux ou plus lent que son seuil : il revient exactement `retour` questions plus tard. Sinon, en fin de file.
      if (!juste || t > seuils[courant]) file.splice(Math.min(regles.retour - 1, file.length), 0, courant);
      else file.push(courant);
    },
    seuil: (c) => seuils[c],
    etat: () => ({
      suites: Object.fromEntries(cles.map((c) => [c, rapides(c)])),
      seuils: { ...seuils },
      // Le gain de la séance : temps médian avant, et médiane des 4 dernières réponses justes.
      gains: Object.fromEntries(cles.map((c) => { const t4 = temps[c].slice(-4).sort((x, y) => x - y); return [c, { avant: avant[c], apres: medianeTriee(t4) }]; })),
      questions,
      fini: fini(),
      abandon: questions >= regles.plafond && !cles.every(acquis),
    }),
  };
}
