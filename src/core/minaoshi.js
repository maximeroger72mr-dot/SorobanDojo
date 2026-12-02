/**
 * 0.49 : séance de vérification (見直し, mi-naoshi), mercredi et samedi. Le but n'est pas de refaire
 * ses erreurs, mais de les DÉTECTER vite, en situation d'examen :
 *  1. lecture éclair : un soroban de 5 à 10 chiffres, affiché moins d'une seconde, à taper ; les pièges
 *     de lecture sont dosés (5 et 0 sur une tige, zéros internes, 4 et 9, chiffres répétés) ;
 *  2. juste ou faux chronométré : une colonne et un résultat, sans refaire le calcul (contrôles des
 *     unités et de l'ordre de grandeur, core/controles.js), un temps par colonne qui raccourcit ;
 *  3. mini-feuille avec relecture : quelques colonnes sous le chrono, puis une courte relecture où l'on
 *     peut corriger ses réponses ; le bilan compte les erreurs détectées, manquées, et les bonnes
 *     réponses « corrigées » à tort.
 * Fonctions pures (le hasard mis à part).
 */

import { alea } from './hasard.js';

export const LECTURE = { chiffresMin: 5, chiffresMax: 10, dureeDepart: 1200, dureeMin: 350, dureeMax: 2500, accelere: 0.88, ralentit: 1.2 };
export const DETECTION = { secondesDepart: 12, secondesMin: 4, secondesMax: 20 };
export const JOURS_VERIFICATION = [3, 6]; // mercredi, samedi

const chiffre = () => Math.floor(alea() * 10);

/**
 * Un nombre à lire, avec un piège de lecture une fois sur deux en moyenne (voir l'en-tête).
 * @returns {{ n: number, piege: string|null }}
 */
export function nombreALire(chiffres) {
  const c = Math.max(1, chiffres);
  const t = Array.from({ length: c }, (_, i) => (i === 0 ? 1 + Math.floor(alea() * 9) : chiffre()));
  const pieges = ['celeste', 'zeros', 'quatreNeuf', 'repetes', null, null];
  const piege = c >= 3 ? pieges[Math.floor(alea() * pieges.length)] : null;
  const k = () => 1 + Math.floor(alea() * (c - 1));
  if (piege === 'celeste') { for (let x = 0; x < 2; x++) t[k()] = alea() < 0.5 ? 5 : 0; t[k()] = 5; }
  if (piege === 'zeros') { const i = k(); t[i] = 0; if (i + 1 < c) t[i + 1] = 0; }
  if (piege === 'quatreNeuf') { for (let x = 0; x < 3; x++) t[k()] = alea() < 0.5 ? 4 : 9; }
  if (piege === 'repetes') { const v = chiffre(); const i = k(); for (let j = i; j < Math.min(c, i + 3); j++) t[j] = v; }
  return { n: Number(t.join('')), piege };
}

/** Ce qui a été mal lu : 'celeste' (un chiffre à 5 près), 'zero' (un zéro sauté ou ajouté), 'inversion', 'longueur', 'autre'. */
export function classerLecture(attendu, reponse) {
  if (reponse === attendu) return null;
  if (!Number.isInteger(reponse) || reponse < 0) return 'autre';
  const a = String(attendu);
  const r = String(reponse);
  if (a.length !== r.length) {
    const [long, court] = a.length > r.length ? [a, r] : [r, a];
    if (long.length === court.length + 1) for (let i = 0; i < long.length; i++) if (long[i] === '0' && long.slice(0, i) + long.slice(i + 1) === court) return 'zero';
    return 'longueur';
  }
  const diff = [...a].map((x, i) => (x === r[i] ? -1 : i)).filter((i) => i >= 0);
  if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === r[diff[1]] && a[diff[1]] === r[diff[0]]) return 'inversion';
  if (diff.length === 1 && Math.abs(Number(a[diff[0]]) - Number(r[diff[0]])) === 5) return 'celeste';
  return 'autre';
}

export const CONSEILS_LECTURE = {
  celeste: 'Céleste mal lue (5 pris pour 0, ou l\'inverse) : regardez d\'abord la rangée des célestes, d\'un seul coup d\'œil, puis les terrestres.',
  zero: 'Zéro sauté (ou ajouté) : comptez les chiffres avant de taper ; les points de la barre découpent le nombre par 3 tiges.',
  inversion: 'Deux chiffres inversés : lisez par groupes de 3 tiges, de gauche à droite, et tapez groupe par groupe.',
  longueur: 'Longueur fausse : repérez la tige des unités (un point de la barre), puis comptez les groupes de 3 vers la gauche.',
  autre: 'Lecture fausse : un seul regard, de gauche à droite, par groupes de 3 tiges ; ne relisez pas chiffre par chiffre.',
};

/** Lecture : niveau suivant (durée d'affichage, nombre de chiffres). */
export function apresLecture(etat, juste) {
  let { duree, chiffres, suite = 0 } = etat;
  if (juste) {
    duree = Math.max(LECTURE.dureeMin, Math.round(duree * LECTURE.accelere));
    suite += 1;
    // 3 justes de suite à l'affichage le plus court : un chiffre de plus (et un peu plus de temps).
    if (suite >= 3 && duree <= 600 && chiffres < LECTURE.chiffresMax) { chiffres += 1; duree = Math.min(LECTURE.dureeMax, duree + 250); suite = 0; }
  } else {
    duree = Math.min(LECTURE.dureeMax, Math.round(duree * LECTURE.ralentit));
    suite = 0;
  }
  return { duree, chiffres, suite };
}

/** Détection : secondes par colonne pour la suivante. */
export function apresDetection(secondes, juste) {
  return juste ? Math.max(DETECTION.secondesMin, secondes - 1) : Math.min(DETECTION.secondesMax, secondes + 2);
}

/** Niveau de départ, repris de la dernière séance de vérification. */
export function departVerification(historique = []) {
  const der = historique.at(-1);
  return {
    lecture: der?.lecture?.niveau ?? { duree: LECTURE.dureeDepart, chiffres: LECTURE.chiffresMin + 1, suite: 0 },
    secondes: der?.detection?.secondes ?? DETECTION.secondesDepart,
  };
}

/**
 * Bilan de la relecture d'une feuille : pour chaque colonne, la réponse avant et après relecture.
 * @param {Array<{ attendu: number, avant: number|null, apres: number|null }>} lignes
 */
export function bilanRelecture(lignes) {
  const b = { fautesAvant: 0, detectees: 0, manquees: 0, cassees: 0, justesApres: 0, total: lignes.length };
  for (const l of lignes) {
    const avant = l.avant === l.attendu;
    const apres = l.apres === l.attendu;
    if (!avant) b.fautesAvant += 1;
    if (!avant && apres) b.detectees += 1;
    if (!avant && !apres) b.manquees += 1;
    if (avant && !apres) b.cassees += 1;
    if (apres) b.justesApres += 1;
  }
  b.gain = b.detectees - b.cassees;
  return b;
}

/** Parts de la séance selon le temps prévu (en minutes) et le poids des erreurs de lecture récentes. */
export function partsVerification(minutes, erreursLecture = 0) {
  const lectureForte = erreursLecture >= 3;
  if (minutes < 7) return { lecture: lectureForte ? 12 : 8, detection: lectureForte ? 6 : 10, feuille: 0 };
  return { lecture: lectureForte ? 16 : 10, detection: lectureForte ? 8 : 12, feuille: 5 };
}
