/**
 * 0.50 (audit 0.47, D4) : ce que COÛTE chaque famille de gestes. Le temps d'une colonne est mesuré, pas
 * celui d'un geste : le « temps par geste » était celui des colonnes où il est le geste le plus dur. Ici, on
 * garde les dernières colonnes justes (chiffres, gestes par famille, secondes) et l'on estime, par moindres
 * carrés positifs :
 *      secondes ≈ a × chiffres + Σ surcoût(famille) × nombre de gestes de cette famille
 * a : le temps d'un chiffre en geste direct (lire, poser) ; surcoût : ce qu'un petit ami, un grand ami, un
 * combiné ou une cascade ajoute à ce chiffre. Une famille vue moins de 15 fois n'est pas estimée.
 * Fonctions pures.
 */

export const FAMILLES_COUT = ['petit', 'grand', 'mixte', 'cascade'];
export const COLONNES_GARDEES = 300;
export const COLONNES_MIN = 40;
export const OCCURRENCES_MIN = 15;

const familleDe = (c) => (c.startsWith('cascade') ? 'cascade' : c.split(':')[1]);

/** Une colonne juste, résumée pour l'estimation. */
export function resumerColonne(motifs, unites, secondes) {
  const n = FAMILLES_COUT.map((f) => motifs.filter((m) => familleDe(m) === f).length);
  return { n, c: unites, s: Math.round(secondes * 100) / 100 };
}

/** Ajoute une colonne (les COLONNES_GARDEES dernières). */
export function ajouterColonne(liste, col) {
  liste.push(col);
  if (liste.length > COLONNES_GARDEES) liste.splice(0, liste.length - COLONNES_GARDEES);
  return liste;
}

/**
 * Estimation : { parChiffre, surcouts: { petit: s|null, … }, colonnes } ou null (trop peu de colonnes).
 * Moindres carrés positifs (descente par coordonnées sur les équations normales, 5 inconnues au plus).
 */
export function estimerCouts(colonnes = []) {
  if (colonnes.length < COLONNES_MIN) return null;
  const occ = FAMILLES_COUT.map((_, j) => colonnes.reduce((t, c) => t + c.n[j], 0));
  const actives = FAMILLES_COUT.map((_, j) => occ[j] >= OCCURRENCES_MIN);
  const ligne = (c) => [c.c, ...c.n.map((v, j) => (actives[j] ? v : 0))];
  const k = 1 + FAMILLES_COUT.length;
  const XtX = Array.from({ length: k }, () => Array(k).fill(0));
  const Xts = Array(k).fill(0);
  for (const c of colonnes) {
    const x = ligne(c);
    for (let i = 0; i < k; i++) {
      Xts[i] += x[i] * c.s;
      for (let j = 0; j < k; j++) XtX[i][j] += x[i] * x[j];
    }
  }
  const sol = Array(k).fill(0);
  sol[0] = Xts[0] / Math.max(1e-9, XtX[0][0]);
  for (let it = 0; it < 500; it++) {
    for (let i = 0; i < k; i++) {
      if (XtX[i][i] < 1e-9) { sol[i] = 0; continue; }
      let g = -Xts[i];
      for (let j = 0; j < k; j++) g += XtX[i][j] * sol[j];
      sol[i] = Math.max(0, sol[i] - g / XtX[i][i]);
    }
  }
  const r = (x) => Math.round(x * 100) / 100;
  return { parChiffre: r(sol[0]), surcouts: Object.fromEntries(FAMILLES_COUT.map((f, j) => [f, actives[j] ? r(sol[j + 1]) : null])), colonnes: colonnes.length };
}

export const NOMS_COUT = { petit: 'un petit ami', grand: 'un grand ami', mixte: 'un combiné', cascade: 'une cascade' };
