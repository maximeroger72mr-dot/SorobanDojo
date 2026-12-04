/**
 * 0.49 : séance de vérification (見直し, mi-naoshi), mercredi et samedi. Le but n'est pas de refaire
 * ses erreurs, mais de les DÉTECTER vite, en situation d'examen :
 *  1. lecture éclair : un soroban affiché un instant, à taper ; les pièges de lecture sont dosés (5 et 0
 *     sur une tige, zéros internes, 4 et 9, chiffres répétés). 0.50 (retour de l'élève : « 8-9 chiffres
 *     en 1,2 s, je ne suis pas assez entraîné ») : départ à 3 chiffres affichés 2 s, sur un soroban de 3
 *     tiges de plus que le nombre (13 tiges dès le départ : on cherchait où commençait le nombre) ; un
 *     chiffre de plus après 3 justes de suite à 1,2 s au plus, un de moins après 2 erreurs de suite ;
 *  2. juste ou faux chronométré : une colonne et un résultat, sans refaire le calcul (contrôles des
 *     unités et de l'ordre de grandeur, core/controles.js), un temps par colonne qui raccourcit ; 0.50 :
 *     la méthode expliquée avant, la correction en deux étapes, et un rappel détaillé en fin de séance ;
 *  3. mini-feuille : 0.50, UN seul chrono pour le calcul et la relecture, à l'allure de l'élève sur des
 *     colonnes du même genre (plus 25 % pour relire) ; pour chaque colonne, l'élève juge sa réponse
 *     (« bonne » ou « fausse ») et peut la corriger ; le bilan compte les erreurs détectées, manquées,
 *     les fausses alertes, les corrections réussies et les bonnes réponses cassées.
 * Fonctions pures (le hasard mis à part).
 */

import { alea } from './hasard.js';
import { passeControles } from './controles.js';

export const LECTURE = { chiffresMin: 3, chiffresMax: 10, chiffresDepart: 3, dureeDepart: 2000, dureeMin: 500, dureeMax: 3000, accelere: 0.93, ralentit: 1.3, seuilChiffre: 1200, justesPourChiffre: 3, fautesPourRecul: 2 };
export const DETECTION = { secondesDepart: 20, secondesMin: 5, secondesMax: 25 };
/** Version du format des séances enregistrées : les niveaux d'avant (0.49, trop durs) ne sont pas repris. */
export const VERSION_VERIFICATION = 2;
/** Tiges du soroban de lecture : le nombre et 3 tiges vides devant (13 au plus, comme un soroban courant). */
export const tigesLecture = (chiffres) => Math.min(13, Math.max(5, chiffres + 3));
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
  let { duree, chiffres, suite = 0, fautes = 0 } = etat;
  if (juste) {
    duree = Math.max(LECTURE.dureeMin, Math.round(duree * LECTURE.accelere));
    suite += 1;
    fautes = 0;
    // 3 justes de suite à 1,2 s au plus : un chiffre de plus, avec un peu plus de temps.
    if (suite >= LECTURE.justesPourChiffre && duree <= LECTURE.seuilChiffre && chiffres < LECTURE.chiffresMax) { chiffres += 1; duree = Math.min(LECTURE.dureeMax, duree + 400); suite = 0; }
  } else {
    duree = Math.min(LECTURE.dureeMax, Math.round(duree * LECTURE.ralentit));
    suite = 0;
    fautes += 1;
    // 2 erreurs de suite : un chiffre de moins.
    if (fautes >= LECTURE.fautesPourRecul) { if (chiffres > LECTURE.chiffresMin) chiffres -= 1; fautes = 0; }
  }
  return { duree, chiffres, suite, fautes };
}

/** Détection : secondes par colonne pour la suivante. */
export function apresDetection(secondes, juste) {
  // 0.52 : −0,5 s par bonne réponse (au lieu de −1 s) contre +2 s par erreur : équilibre vers 80 % de justes.
  return juste ? Math.max(DETECTION.secondesMin, secondes - 0.5) : Math.min(DETECTION.secondesMax, secondes + 2);
}

/**
 * Niveau de départ, repris de la dernière séance de vérification (de ce format) ; une lecture ratée (moins
 * de 60 % de justes) repart un chiffre plus bas, avec plus de temps.
 */
export function departVerification(historique = []) {
  const der = [...historique].reverse().find((v) => (v.v ?? 1) >= VERSION_VERIFICATION);
  const n = der?.lecture?.niveau;
  let lecture = n ? { duree: n.duree, chiffres: n.chiffres, suite: 0, fautes: 0 } : { duree: LECTURE.dureeDepart, chiffres: LECTURE.chiffresDepart, suite: 0, fautes: 0 };
  if (n && der.lecture.total && der.lecture.justes / der.lecture.total < 0.6) {
    lecture = { ...lecture, chiffres: Math.max(LECTURE.chiffresMin, lecture.chiffres - 1), duree: Math.min(LECTURE.dureeMax, lecture.duree + 400) };
  }
  return { lecture, secondes: der?.detection?.secondes ?? DETECTION.secondesDepart };
}

/**
 * Allure de l'élève (s par chiffre) sur des colonnes du même genre que la mini-feuille : médiane de ses 5
 * dernières mesures d'entraînement au même nombre de chiffres et à 2 lignes près ; sinon de toutes ses
 * colonnes ; sinon de ses colonnes par famille de gestes ; sinon 2,2 s.
 */
export function allureColonnes(d, { lignes, chiffres }) {
  const med = (xs) => { if (!xs.length) return null; const t = [...xs].sort((a, b) => a - b); const m = Math.floor(t.length / 2); return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };
  const lire = (f) => { const m = /^(\d+)x(\d+)$/.exec(f ?? ''); return m ? { lignes: Number(m[1]), chiffres: Number(m[2]) } : null; };
  const cols = (d?.mesures ?? []).filter((m) => m.partie === 'colonnes' && m.source !== 'examen' && Number.isFinite(m.t));
  const proches = cols.filter((m) => { const f = lire(m.format); return f && f.chiffres === chiffres && Math.abs(f.lignes - lignes) <= 2; });
  const t = med(proches.slice(-5).map((m) => m.t)) ?? med(cols.slice(-5).map((m) => m.t))
    ?? med(Object.values(d?.vitesseFamilles ?? {}).flatMap((v) => v.slice(-10)));
  return t ? Math.round(t * 100) / 100 : 2.2;
}

/** Chrono UNIQUE de la mini-feuille (calcul et relecture) : chiffres × allure, plus 25 % pour relire, plus 10 s. */
export function chronoFeuille(colonnes, allure) {
  const chiffres = colonnes.reduce((t, c) => t + c.lignes.reduce((u, l) => u + String(Math.abs(l.n)).length, 0), 0);
  return Math.round(chiffres * allure * 1.25 + 10);
}

/**
 * Bilan de la mini-feuille : pour chaque colonne, la première réponse, la réponse finale et le jugement de
 * l'élève (« bonne », « fausse » ou rien).
 * @param {Array<{ attendu: number, premiere: number|null, finale: number|null, jugement: 'bonne'|'fausse'|null }>} lignes
 */
export function bilanFeuille(lignes) {
  const b = { total: lignes.length, faussesAuDepart: 0, detectees: 0, manquees: 0, invisibles: 0, faussesAlertes: 0, corrigees: 0, cassees: 0, justesALaFin: 0, nonJugees: 0 };
  for (const l of lignes) {
    const premiereJuste = l.premiere === l.attendu;
    const finaleJuste = l.finale === l.attendu;
    if (!l.jugement) b.nonJugees += 1;
    if (!premiereJuste) {
      b.faussesAuDepart += 1;
      // 0.53 : une réponse fausse qui passe les deux contrôles n'était pas détectable sans refaire la colonne :
      // comptée à part, pas reprochée.
      if (l.jugement === 'fausse' || finaleJuste) b.detectees += 1;
      else if (l.lignes && l.premiere != null && passeControles(l.lignes, l.premiere).ok) b.invisibles += 1;
      else b.manquees += 1;
    } else if (l.jugement === 'fausse') b.faussesAlertes += 1;
    if (!premiereJuste && finaleJuste) b.corrigees += 1;
    if (premiereJuste && !finaleJuste) b.cassees += 1;
    if (finaleJuste) b.justesALaFin += 1;
  }
  return b;
}

/** Parts de la séance selon le temps prévu (en minutes) et le poids des erreurs de lecture récentes. */
export function partsVerification(minutes, erreursLecture = 0) {
  const lectureForte = erreursLecture >= 3;
  if (minutes < 7) return { lecture: lectureForte ? 12 : 8, detection: lectureForte ? 6 : 10, feuille: 0 };
  return { lecture: lectureForte ? 16 : 10, detection: lectureForte ? 8 : 12, feuille: 5 };
}
