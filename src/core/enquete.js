/**
 * 0.66 : l'enquête : quel geste est le plus lent, lequel est le moins fiable ?
 *
 * Le temps d'une colonne mêle celui de tous ses gestes. Au lieu d'attendre que le hasard les départage, la
 * planche du jour contient des colonnes où un seul ami revient (2 fois au moins) au milieu de gestes directs :
 * quatre gestes suivis par jour, deux pour la vitesse, deux pour la justesse, mélangés à des colonnes
 * ordinaires. À l'écran, c'est une planche comme les autres : savoir ce qui est mesuré changerait la mesure.
 *
 * Choix des gestes suivis : une pondération (moindres carrés régularisés) donne à chaque geste son effet
 * estimé et son incertitude ; on tire au sort dans cette incertitude. Un geste peu vu a donc sa chance, un
 * suspect revient plus souvent, un geste innocenté laisse la place.
 * Simulé sur des élèves au geste lent connu : trouvé dans 94 % des cas en 4 semaines (20 % avant).
 *
 * L'enquête ne rend AUCUN verdict à l'élève : les données se relisent d'abord (demande de l'élève).
 * Fonctions pures : seuls les jours PRÉCÉDENTS comptent, la planche ne change pas en cours de séance.
 */

import { colonnesChronometrees, colonnesRepondues } from './journal.js';
import { genererColonne, genererColonneVariee, creerMemoire, ErreurGeneration } from './generateur.js';
import { genererColonneGeste, creerMemoirePlanche, gesteTravaillable } from './colonneGeste.js';
import { avecGraine, codeDepuisGraine, alea } from './hasard.js';
import { coutColonne } from './charge.js';
import { famille } from './motifs.js';
import { motifsAppris } from './parcours.js';
import { formatsPlanche } from './propositions.js';

const DIRECTS = famille('direct');
export const PROPOSITION_JOUR = 'jour';
export const SUIVIS = 4;
export const PAR_GESTE = 3;
export const ORDINAIRES = 4;
export const COLONNES_JOUR = SUIVIS * PAR_GESTE + ORDINAIRES;
const LIGNES = 5;
const GESTES_MIN = 8; // en dessous, il n'y a presque rien à départager
const FENETRE = 600;  // colonnes relues

const gestesSuivables = (d) => [...motifsAppris(d)].filter(gesteTravaillable).sort();
/** L'enquête demande assez de gestes appris, et des colonnes à 2 chiffres. */
export const enquetePossible = (d) => d.reglages?.enquete !== false && formatsPlanche(d).vise.chiffres >= 2 && gestesSuivables(d).length >= GESTES_MIN;

const graineDate = (date) => [...date].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const gauss = () => Math.sqrt(-2 * Math.log(1 - alea())) * Math.cos(2 * Math.PI * alea());
const moyenne = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

function resoudre(A, y) {
  const k = y.length;
  for (let i = 0; i < k; i++) {
    for (let n = i + 1; n < k; n++) {
      const q = A[n][i] / A[i][i];
      if (!q) continue;
      for (let j = i; j < k; j++) A[n][j] -= q * A[i][j];
      y[n] -= q * y[i];
    }
  }
  const w = Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let t = y[i];
    for (let j = i + 1; j < k; j++) t -= A[i][j] * w[j];
    w[i] = t / A[i][i];
  }
  return w;
}

/**
 * Effet de chaque geste, toutes choses égales : sur le temps (sorte 'temps') ou sur les erreurs ('erreurs').
 * @returns {{ effet: number[], doute: number[], colonnes: number[] }}  dans l'ordre de `gestes`
 */
export function ponderer(colonnes, gestes, sorte) {
  const temps = sorte === 'temps';
  const lambda = temps ? 0.15 : 25;
  const bruit = temps ? 0.23 : 0.3;
  let z = colonnes.map((c) => (temps ? c.z : c.juste ? 0 : 1));
  const X = colonnes.map((c) => gestes.map((g) => (c.gestes[g] ?? 0) / (temps ? c.u : 1)));
  // Les colonnes longues contiennent plus de gestes ET plus d'erreurs : la longueur est retirée des deux côtés.
  const lg = colonnes.map((c) => Math.log(c.u));
  const ml = moyenne(lg);
  const vl = moyenne(lg.map((v) => (v - ml) ** 2));
  const retirer = (v) => {
    const m = moyenne(v);
    const b = !temps && vl > 1e-9 ? moyenne(v.map((q, i) => (q - m) * (lg[i] - ml))) / vl : 0;
    return v.map((q, i) => q - m - b * (lg[i] - ml));
  };
  const brut = gestes.map((_, j) => X.reduce((t, v) => t + v[j] ** 2, 0));
  z = retirer(z);
  gestes.forEach((_, j) => retirer(X.map((v) => v[j])).forEach((q, n) => { X[n][j] = q; }));
  const A = gestes.map((_, i) => gestes.map((__, j) => (i === j ? lambda : 0)));
  const y = gestes.map(() => 0);
  X.forEach((v, n) => gestes.forEach((_, i) => { y[i] += v[i] * z[n]; for (let j = 0; j < v.length; j++) A[i][j] += v[i] * v[j]; }));
  return { effet: resoudre(A, y), doute: brut.map((s) => bruit / Math.sqrt(s + lambda)), colonnes: gestes.map((g) => colonnes.filter((c) => c.gestes[g]).length) };
}

/** Les quatre gestes suivis aujourd'hui : deux pour la vitesse, deux pour la justesse. */
export function gestesSuivis(d, date) {
  const gestes = gestesSuivables(d);
  const journal = (d.colonnesJournal ?? []).filter((x) => x.date < date).slice(-FENETRE);
  return avecGraine(graineDate(date), () => {
    const choisis = [];
    for (const [sorte, colonnes] of [['temps', colonnesChronometrees(journal)], ['erreurs', colonnesRepondues(journal)]]) {
      const p = ponderer(colonnes, gestes, sorte);
      const note = gestes.map((g, i) => [g, p.effet[i] + p.doute[i] * gauss()]).sort((a, b) => b[1] - a[1]);
      choisis.push(...note.filter(([g]) => !choisis.includes(g)).slice(0, SUIVIS / 2).map(([g]) => g));
    }
    return choisis;
  });
}

/** Les deux gestes du réveil : tirés au sort, de même sens (ils ne disent rien de l'enquête). */
export function gestesReveil(d, date) {
  return avecGraine(graineDate(date) ^ 1, () => {
    const sens = alea() < 0.5 ? '+' : '-';
    const l = gestesSuivables(d).filter((g) => !g.endsWith(':mixte'));
    const choix = l.filter((g) => g[0] === sens).length >= 2 ? l.filter((g) => g[0] === sens) : l;
    const a = choix[Math.floor(alea() * choix.length)];
    const reste = choix.filter((g) => g !== a);
    return [a, reste[Math.floor(alea() * reste.length)]];
  });
}

const seulAmi = (col, geste) => col.motifs.every((m) => m === geste || m.endsWith(':direct'));
const signature = (c) => c.lignes.map((l) => `${l.op}${l.n}`).join();

/** Une colonne de `chiffres` chiffres où `geste` revient 2 fois au moins, seul ami au milieu de gestes directs. */
function colonneSuivie(geste, chiffres, memoire, deja) {
  let repli = null;
  for (let e = 0; e < 12; e++) {
    let col;
    try {
      col = e < 6 ? genererColonne({ chiffres, lignes: LIGNES, autorises: new Set([...DIRECTS, geste]), cibles: [geste], minVises: 2 })
        : genererColonneGeste({ cible: geste, mode: 'seul', chiffres, lignes: LIGNES }, memoire);
    } catch (err) { if (!(err instanceof ErreurGeneration)) throw err; continue; }
    if (deja.has(signature(col))) continue;
    if (seulAmi(col, geste) && col.motifs.filter((m) => m === geste).length >= 2) return col;
    if (col.motifs.includes(geste)) repli ??= col;
  }
  return repli;
}

/** La planche du jour : 12 colonnes suivies et 4 ordinaires, mélangées (jamais deux fois de suite le même geste suivi). */
export function genererPlancheJour(d, date, graine) {
  const suivis = gestesSuivis(d, date);
  const appris = motifsAppris(d);
  return avecGraine(graine, () => {
    const memoire = creerMemoirePlanche();
    const variee = creerMemoire();
    const deja = new Set();
    const cols = [];
    const ajouter = (col, suivi) => {
      if (!col || deja.has(signature(col))) return;
      deja.add(signature(col));
      cols.push({ ...col, cout: coutColonne(col.lignes), ...(suivi ? { suivi } : {}) });
    };
    for (let k = 0; k < PAR_GESTE; k++) for (const g of suivis) ajouter(colonneSuivie(g, 2, memoire, deja), g);
    const amis = [...appris].filter((c) => !c.endsWith(':direct'));
    for (let e = 0; e < 40 && cols.length < COLONNES_JOUR; e++) {
      try { ajouter(genererColonneVariee({ chiffres: 2, lignes: LIGNES, autorises: appris, cibles: amis, longueurFixe: true }, variee)); } catch (err) { if (!(err instanceof ErreurGeneration)) throw err; }
    }
    let ordre = cols;
    for (let e = 0; e < 200; e++) {
      ordre = cols.map((c) => [alea(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      if (ordre.every((c, i) => !i || !c.suivi || c.suivi !== ordre[i - 1].suivi)) break;
    }
    return ordre.length ? { graine, code: codeDepuisGraine(graine), colonnes: ordre, bilan: null } : null;
  });
}
