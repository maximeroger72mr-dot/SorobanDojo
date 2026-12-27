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
import { alea } from './hasard.js';

export const cleProduit = (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`;
const facteurs = (cle) => cle.split('x').map(Number);

/** Déclenchement : au moins 2 erreurs sur les 6 derniers essais (comptés après un « retenu »). */
export const MEMO = { fenetre: 6, erreurs: 2, jours: 3, parJour: 1, connus: 5, fragilesMax: 3, ecart: 3, series: 5, apparitionsV: 2, plafond: 80 };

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
    // 0.64.3 : envoyé ici par une seule erreur au test des tables (ancienne règle), jamais commencé : il en sort.
    if (m?.relance && !m.vu && !m.retenu && erreursRecentes(stats, cle, null) < MEMO.erreurs) continue;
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

/** Faux au test des tables : à retenir seulement si l'erreur se répète (2 sur les 6 derniers essais, test compris). */
export const erreurRepetee = (stats, cle) => erreursRecentes(stats, cle, null) >= MEMO.erreurs;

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
 * Le programme du jour (0.46).
 *  - `controles` : les produits en cours, travaillés un AUTRE jour : une question à froid d'abord ;
 *  - `nouveau` : UN produit nouveau au plus par jour, et aucun tant que 3 produits en cours ont
 *    moins de 2 jours réussis (on ne fait pas arriver le suivant avant que les premiers tiennent) ;
 *  - `difficiles(memoApres)` : les produits à rabâcher aujourd'hui : ratés au contrôle, appris
 *    aujourd'hui sans jour réussi, et le nouveau ;
 *  - `aValider` : les autres produits en cours (déjà réussis à froid) : ils reviennent au milieu.
 */
export function programmeDuJour(stats, memo, date) {
  const liste = produitsARetenir(stats, memo);
  const enCours = liste.filter((c) => memo[c]?.vu);
  const controles = enCours.filter((c) => memo[c].vu < date);
  const fragiles = enCours.filter((c) => (memo[c].jours ?? []).length < 2).length;
  const dejaNouveau = Object.values(memo).some((m) => m?.debut === date);
  const neufs = liste.filter((c) => !memo[c]?.vu);
  const nouveau = !dejaNouveau && fragiles < MEMO.fragilesMax ? neufs[0] ?? null : null;
  const difficiles = (m) => [...liste.filter((c) => m[c]?.vu === date && !(m[c].jours ?? []).includes(date)), ...(nouveau ? [nouveau] : [])];
  const aValider = (m) => liste.filter((c) => m[c]?.vu && !difficiles(m).includes(c));
  return { controles, nouveau, enCours, tous: liste, difficiles, aValider, apprendre: nouveau ? [nouveau] : [] };
}

/**
 * Acharnement de mémoire (0.46) : un produit difficile au milieu de produits qui vont bien.
 *  - un difficile revient après 3 autres questions, puis 4, 5, 6, 7 à chaque réussite ; raté (ou
 *    « Je ne sais pas »), il est revu et revient après 3 : il est acquis pour aujourd'hui après
 *    5 réussites d'affilée ;
 *  - les produits à valider (en cours, déjà réussis à froid) reviennent régulièrement entre eux,
 *    2 réussites chacun ; les produits sûrs remplissent le reste ;
 *  - 80 questions au plus.
 * @returns {{ suivant(): {cle, role}|null, repondre(cle, juste): void, etat(): object }}
 */
export function creerAcharnementMemo({ difficiles = [], aValider = [], surs = [] }, r = MEMO) {
  const d = Object.fromEntries(difficiles.map((c, i) => [c, { serie: 0, prochain: i * 2 }]));
  const v = Object.fromEntries(aValider.map((c, i) => [c, { justes: 0, prochain: 1 + i * 2 + (difficiles.length ? 1 : 0) }]));
  let pile = [];
  let n = 0;
  let dernier = null;
  const remplissage = surs.filter((c) => !d[c] && !v[c]);
  const fini = () => n >= r.plafond || (Object.values(d).every((x) => x.serie >= r.series) && Object.values(v).every((x) => x.justes >= r.apparitionsV));
  const role = (c) => (d[c] ? 'difficile' : v[c] ? 'valider' : 'sur');
  return {
    suivant() {
      if (fini()) return null;
      const dus = Object.entries(d).filter(([, x]) => x.serie < r.series && x.prochain <= n).sort((a, b) => a[1].prochain - b[1].prochain);
      let cle = dus[0]?.[0] ?? null;
      if (!cle) {
        const vus = Object.entries(v).filter(([c, x]) => x.justes < r.apparitionsV && x.prochain <= n && c !== dernier).sort((a, b) => a[1].prochain - b[1].prochain);
        cle = vus[0]?.[0] ?? null;
      }
      if (!cle) {
        if (!pile.length) pile = melanger(remplissage.length ? remplissage : Object.keys(v).length ? Object.keys(v) : Object.keys(d));
        cle = pile.shift();
        if (cle === dernier && pile.length) { pile.push(cle); cle = pile.shift(); }
      }
      // Deux difficiles dus en même temps : le second attend au moins une question.
      if (d[cle]) for (const [c, x] of Object.entries(d)) if (c !== cle && x.prochain <= n + 1) x.prochain = n + 2;
      dernier = cle;
      return { cle, role: role(cle) };
    },
    repondre(cle, juste) {
      if (d[cle]) {
        const x = d[cle];
        x.serie = juste ? x.serie + 1 : 0;
        x.prochain = n + 1 + (juste ? r.ecart + x.serie - 1 : r.ecart);
      } else if (v[cle]) {
        const x = v[cle];
        if (juste) x.justes += 1;
        x.prochain = n + 1 + (juste ? 5 : r.ecart);
      }
      n += 1;
    },
    etat: () => ({ questions: n, fini: fini(), difficiles: Object.fromEntries(Object.entries(d).map(([c, x]) => [c, x.serie])), aValider: Object.fromEntries(Object.entries(v).map(([c, x]) => [c, x.justes])) }),
  };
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
  const [x, y] = alea() < 0.5 ? [a, b] : [b, a];
  return { cle, a: x, b: y, resultat: a * b };
}

/** La phrase dite à voix haute (九九 : la table s'apprend aussi à l'oreille). */
export const phrase = (a, b) => `${a} fois ${b}, ${a * b}`;
