/**
 * 0.45 : retenir un produit de la table (九九), quand la vitesse n'y peut rien.
 *
 * Un produit souvent faux n'est pas « lent » : il n'est pas en mémoire. Le travailler au chrono
 * fait deviner, et chaque mauvaise réponse se répète. Ici, sans chrono et sans erreur :
 *  1. le produit, son repère (une astuce par produit) et ses voisins à ne pas confondre ;
 *  2. le recopier, puis le retrouver caché (« Je ne sais pas » redonne la réponse, sans erreur) ;
 *  3. répétition progressive : le produit revient au milieu de produits sûrs, de plus en plus
 *     espacé (1, puis 2, … jusqu'à 5 produits sûrs entre deux passages) ;
 *  4. les jours suivants, une question à froid : juste du premier coup, sans aide, trois jours
 *     différents, le produit est « retenu » et retourne dans les exercices de vitesse.
 * Tant qu'il n'est pas retenu, il sort des exercices de vitesse (criblage, acharnement, plus lents,
 * tables mélangées).
 */

import { entier } from './aleatoire.js';

export const cleProduit = (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`;
const facteurs = (cle) => cle.split('x').map(Number);

/** Déclenchement : au moins 2 erreurs sur les 6 derniers essais (comptés après un « retenu »). */
export const MEMO = { fenetre: 6, erreurs: 2, jours: 3, parJour: 3, connus: 5 };

/** Le repère de chaque produit (2 × 2 à 9 × 9). */
export const ASTUCES = {
  '2x2': 'Deux et deux, quatre.',
  '2x3': '3 + 3 = 6.',
  '2x4': 'Le double de 4 : 8.',
  '2x5': 'Deux mains de 5 doigts : 10.',
  '2x6': '6 + 6 = 12 : deux demi-douzaines font une douzaine.',
  '2x7': '7 + 7 = 14 : deux semaines, 14 jours.',
  '2x8': '8 + 8 = 16.',
  '2x9': '20 − 2 = 18 (9, c\'est 10 − 1 : deux fois 10, moins deux fois 1).',
  '3x3': '3 + 3 + 3 = 9.',
  '3x4': '« 1, 2… 3, 4 » : 12 = 3 × 4. Une douzaine.',
  '3x5': 'Un quart d\'heure : 3 fois 5 minutes, 15.',
  '3x6': 'Le double de 3 × 3 : 9, puis 18.',
  '3x7': 'Trois semaines : 21 jours.',
  '3x8': 'Trois fois 8 heures : une journée, 24 heures.',
  '3x9': '30 − 3 = 27. En × 9, les chiffres font toujours 9 : 2 + 7.',
  '4x4': 'Le double de 2 × 4 : 8, puis 16.',
  '4x5': 'Quatre pièces de 5 : 20. (× 5, c\'est la moitié de × 10 : 40 ÷ 2.)',
  '4x6': 'Deux douzaines : 24. Ou 2 × 12 heures, une journée.',
  '4x7': 'Quatre semaines : 28 jours, comme février.',
  '4x8': 'On double trois fois : 8, 16, 32.',
  '4x9': '40 − 4 = 36. Les chiffres font 9 : 3 + 6.',
  '5x5': 'Un quart de 100 : 25.',
  '5x6': 'Une demi-heure : 6 fois 5 minutes, 30.',
  '5x7': 'La moitié de 70 : 35.',
  '5x8': 'La moitié de 80 : 40.',
  '5x9': 'Trois quarts d\'heure : 9 fois 5 minutes, 45. Ou la moitié de 90.',
  '6x6': 'Six-six, trente-six : 5 × 6 + 6 = 30 + 6.',
  '6x7': 'Six semaines : 42 jours. Ou 6 × 6 + 6 = 36 + 6.',
  '6x8': '5 × 8 + 8 = 40 + 8 = 48. Et à l\'oreille : « six fois huit, quarante-HUIT ».',
  '6x9': '60 − 6 = 54. En × 9, la dizaine est le nombre moins 1 (6 → 5), et les chiffres font 9 : 5 + 4.',
  '7x7': 'Sept semaines : 49 jours. Juste sous 50.',
  '7x8': '« 5, 6, 7, 8 » : 56 = 7 × 8.',
  '7x9': '70 − 7 = 63. La dizaine : 7 − 1 = 6 ; les chiffres font 9 : 6 + 3.',
  '8x8': 'Les 64 cases d\'un échiquier : 8 × 8.',
  '8x9': '80 − 8 = 72. La dizaine : 8 − 1 = 7 ; les chiffres font 9 : 7 + 2.',
  '9x9': '90 − 9 = 81. La dizaine : 9 − 1 = 8 ; 8 + 1 = 9.',
};

/** Repère d'un produit (les produits par 1 n'en ont pas besoin). */
export const astuce = (cle) => ASTUCES[cle] ?? null;

const PRODUITS = [];
for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) PRODUITS.push(cleProduit(a, b));
export const PRODUITS_DE_BASE = PRODUITS;
const valeur = (cle) => { const [a, b] = facteurs(cle); return a * b; };

/**
 * Les produits à ne pas confondre : le plus proche par le résultat (7 × 8 = 56 et 6 × 9 = 54), et le
 * plus proche dans la même table (7 × 8 et 7 × 7). La réponse fausse la plus fréquente de l'élève,
 * si c'est un produit, passe en tête.
 */
export function voisins(cle, reponsesFausses = []) {
  const v = valeur(cle);
  const [a, b] = facteurs(cle);
  const autres = PRODUITS.filter((c) => c !== cle && valeur(c) !== v);
  const parResultat = [...autres].sort((x, y) => Math.abs(valeur(x) - v) - Math.abs(valeur(y) - v) || valeur(y) - valeur(x))[0];
  const memeTable = autres.filter((c) => { const [x, y] = facteurs(c); return (x === a || y === a || x === b || y === b) && c !== parResultat; })
    .sort((x, y) => Math.abs(valeur(x) - v) - Math.abs(valeur(y) - v))[0];
  const res = [];
  const frequente = reponseFrequente(reponsesFausses);
  const confondu = frequente != null ? PRODUITS.find((c) => valeur(c) === frequente && c !== cle) : null;
  for (const c of [confondu, parResultat, memeTable]) if (c && !res.includes(c)) res.push(c);
  return res.slice(0, 3);
}

/** La mauvaise réponse la plus fréquente (au moins deux fois), ou null. */
export function reponseFrequente(reponses = []) {
  const n = new Map();
  for (const r of reponses) if (Number.isFinite(r)) n.set(r, (n.get(r) ?? 0) + 1);
  const [r, k] = [...n.entries()].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
  return k >= 2 ? r : null;
}

/**
 * Les produits à retenir : en cours d'apprentissage (pas encore retenus), ou trop souvent faux
 * (au moins 2 erreurs sur les 6 derniers essais, comptés depuis le dernier « retenu »).
 * Triés par erreurs récentes (les pires d'abord).
 * @param {Object} stats  donnees.tables
 * @param {Object} memo   donnees.memoTables
 */
export function produitsARetenir(stats = {}, memo = {}) {
  const res = [];
  for (const cle of PRODUITS) {
    const m = memo[cle];
    if (m && !m.retenu) { res.push({ cle, erreurs: erreursRecentes(stats, cle, null) }); continue; }
    const e = erreursRecentes(stats, cle, m?.retenu ?? null);
    if (e >= MEMO.erreurs) res.push({ cle, erreurs: e });
  }
  return res.sort((x, y) => y.erreurs - x.erreurs || valeur(y.cle) - valeur(x.cle)).map((x) => x.cle);
}

/** Erreurs dans les 6 derniers essais (seulement ceux qui suivent `retenu`, s'il y en a un). */
function erreursRecentes(stats, cle, retenu) {
  const f = stats[cle];
  if (!f) return 0;
  let h = f.hist ?? [];
  if (retenu) { const depuis = (f.essais ?? 0) - (retenu.essais ?? 0); h = depuis > 0 ? h.slice(-depuis) : []; }
  return h.slice(-MEMO.fenetre).filter((x) => !x.ok).length;
}

/** Un produit à retenir est-il exclu des exercices de vitesse ? */
export const exclusVitesse = (stats, memo) => new Set(produitsARetenir(stats, memo));

/**
 * Produits sûrs, pour la répétition progressive : justes sur les 3 derniers essais et sous 2,5 s,
 * hors produits à retenir. À défaut, des produits faciles (× 2, × 5, carrés simples).
 */
export function produitsSurs(stats = {}, exclus = new Set()) {
  const surs = PRODUITS.filter((c) => {
    if (exclus.has(c)) return false;
    const h = (stats[c]?.hist ?? []).slice(-3);
    return h.length >= 3 && h.every((x) => x.ok && x.t != null && x.t <= 2.5);
  });
  const faciles = ['2x3', '2x5', '5x5', '3x3', '2x4', '5x6', '2x6', '2x2', '4x5', '2x8', '5x8', '3x5', '4x4'].filter((c) => !exclus.has(c) && !surs.includes(c));
  return [...surs, ...faciles];
}

/**
 * Le programme du jour.
 *  - `controles` : les produits déjà travaillés un AUTRE jour, à retrouver à froid (une question) ;
 *  - `apprendre` : 3 au plus, d'abord ceux ratés au contrôle (ajoutés au fil de l'exercice), puis
 *    ceux jamais travaillés, les pires d'abord.
 */
export function programmeDuJour(stats, memo, date) {
  const liste = produitsARetenir(stats, memo);
  const controles = liste.filter((c) => memo[c]?.vu && memo[c].vu < date);
  // Ratés au contrôle aujourd'hui (vus aujourd'hui, sans jour réussi aujourd'hui) d'abord, puis les jamais vus.
  const rates = liste.filter((c) => memo[c]?.vu === date && !(memo[c].jours ?? []).includes(date) && memo[c].controle === date);
  const neufs = [...rates, ...liste.filter((c) => !rates.includes(c) && (!memo[c]?.vu || (memo[c].vu === date && !(memo[c].jours ?? []).includes(date))))];
  return { controles, apprendre: neufs.slice(0, MEMO.parJour), tous: liste };
}

/** Après un contrôle à froid : juste du premier coup, sans aide → un jour de plus ; sinon on repart. */
export function apresControle(m = {}, juste, date, essais = 0) {
  const jours = juste ? [...new Set([...(m.jours ?? []), date])] : [];
  return { ...m, jours, vu: date, controle: date, ...(juste && jours.length >= MEMO.jours ? { retenu: { date, essais } } : {}) };
}

/**
 * Répétition progressive d'un produit : U K1, U K1 K2, … jusqu'à `n` produits sûrs entre deux
 * passages (incremental rehearsal). Les voisins sûrs passent en premier parmi les produits sûrs :
 * on apprend à les distinguer.
 * @returns {string[]}  suite de clés ; le produit visé revient à chaque palier
 */
export function suiteProgressive(cle, surs, voisinsSurs = [], n = MEMO.connus) {
  const pris = [...new Set([...voisinsSurs.filter((c) => surs.includes(c)), ...melanger(surs)])].filter((c) => c !== cle).slice(0, n);
  const suite = [];
  for (let k = 1; k <= pris.length; k++) suite.push(cle, ...pris.slice(0, k));
  return suite;
}

function melanger(t) {
  const r = [...t];
  for (let i = r.length - 1; i > 0; i--) { const j = entier(0, i); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

/** Une question : le produit dans un sens ou dans l'autre (7 × 8 ou 8 × 7). */
export function question(cle) {
  const [a, b] = facteurs(cle);
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return { cle, a: x, b: y, resultat: a * b };
}

/** La phrase dite à voix haute (九九 : la table s'apprend aussi à l'oreille). */
export const phrase = (a, b) => `${a} fois ${b}, ${a * b}`;
