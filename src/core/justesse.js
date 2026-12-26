/**
 * 0.64 : justesse ESTIMÉE de chaque geste (audit 0.62, B1).
 *
 * Une colonne fausse ne dit presque jamais quel geste a lâché : le diagnostic, prudent, n'en situe qu'une
 * sur dix. Les autres n'entraient dans aucun compte, et un geste raté souvent restait à 100 %.
 * Ici, chaque colonne laisse une trace pour chacun de ses gestes : 0 si elle est juste, et sinon une PART de
 * l'erreur (1 / nombre d'amis de la colonne ; 1 pour le geste situé, 0 pour les autres). Un geste innocent
 * reçoit des parts partout, comme ses voisins ; un geste fragile en reçoit nettement plus que la moyenne.
 *
 * Séparé des médailles (f.hist) : c'est une estimation, elle sert à choisir quoi travailler, jamais à punir.
 * Fonctions pures.
 */

export const FENETRE_ESTIME = 80;
/** En dessous de ce nombre de colonnes, on ne dit rien. */
export const COLONNES_MIN = 30;
/** Fragile : au moins cette part d'erreurs, ET au-dessus de la moyenne des amis, bien plus que le hasard. */
export const PART_MIN = 0.05;
export const FOIS_MOYENNE = 1.5;
export const ECARTS_TYPES = 2.5;

const estDirect = (c) => String(c).endsWith(':direct');
const arrondi = (x) => Math.round(x * 100) / 100;

/**
 * Parts d'erreur d'une colonne, par geste.
 * @param {{ juste: boolean, gestes: string[], situes?: string[] }} o
 * @returns {Record<string, number>}
 */
export function partsColonne({ juste, gestes, situes = [] }) {
  const uniques = [...new Set(gestes)];
  if (juste) return Object.fromEntries(uniques.map((c) => [c, 0]));
  if (situes.length) return Object.fromEntries([...new Set([...uniques, ...situes])].map((c) => [c, situes.includes(c) ? 1 / new Set(situes).size : 0]));
  const amis = uniques.filter((c) => !estDirect(c));
  const suspects = amis.length ? amis : uniques;
  return Object.fromEntries(uniques.map((c) => [c, suspects.includes(c) ? 1 / suspects.length : 0]));
}

/** Ajoute une part à l'historique d'un geste (borné). */
export function ajouterPart(liste, part) {
  liste.push(arrondi(part));
  while (liste.length > FENETRE_ESTIME) liste.shift();
  return liste;
}

/** Part d'erreurs estimée d'un geste : { colonnes, erreur, justesse } ou null (trop peu de colonnes). */
export function estimer(f) {
  const l = f?.estime ?? [];
  if (l.length < COLONNES_MIN) return null;
  const erreur = l.reduce((a, b) => a + b, 0) / l.length;
  return { colonnes: l.length, erreur, justesse: 1 - erreur, carres: l.reduce((a, b) => a + b * b, 0) / l.length };
}

/** Les amis qui portent nettement plus d'erreurs que les autres, du plus fragile au moins fragile. */
export function gestesFragiles(motifs = {}) {
  const l = Object.entries(motifs).filter(([c]) => !estDirect(c)).map(([cle, f]) => ({ cle, ...estimer(f) })).filter((x) => x.colonnes);
  if (l.length < 3) return [];
  const n = l.reduce((t, x) => t + x.colonnes, 0);
  const moyenne = l.reduce((t, x) => t + x.erreur * x.colonnes, 0) / n;
  const variance = l.reduce((t, x) => t + x.carres * x.colonnes, 0) / n - moyenne ** 2;
  return l.filter((x) => x.erreur >= Math.max(PART_MIN, FOIS_MOYENNE * moyenne, moyenne + ECARTS_TYPES * Math.sqrt(variance / x.colonnes)))
    .sort((a, b) => b.erreur - a.erreur);
}
