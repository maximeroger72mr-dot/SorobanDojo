/**
 * 0.51 : ce qui demande de la vitesse RALENTIT après des échecs répétés (hors examens et tests).
 * Le but est de pousser un peu au-dessus de son allure, pas de faire échouer en boucle.
 *
 * Déjà en place avant la 0.51 : le flash d'anzan (vitesse automatique, +10 % de temps à chaque
 * erreur), le lièvre (−10 % de cadence à chaque erreur), la lecture éclair (+20 % d'affichage),
 * la vérification (0.50). Ajouté ici : la dictée (dicteeAnzan.js), le sprint de surcharge du
 * lièvre et les blocs de 90 s des marches (fractionné, surcharge × ÷).
 * Fonctions pures.
 */

/** Échecs de suite à partir desquels on ralentit. */
export const ECHECS_ALLEGEMENT = 2;

/** Nombre d'échecs à la fin d'une suite de résultats (true : réussi), du plus ancien au plus récent. */
export function echecsDeSuite(resultats) {
  let n = 0;
  for (let i = resultats.length - 1; i >= 0 && !resultats[i]; i--) n += 1;
  return n;
}

/**
 * Facteur de temps (≥ 1) d'un exercice d'une seule pièce (sprint de surcharge) : 1 tant qu'il y a
 * moins de 2 échecs de suite, puis `pas` de temps en plus par échec, au plus `max`.
 */
export function facteurAllegement(echecs, { pas = 0.04, max = 0.12 } = {}) {
  if (echecs < ECHECS_ALLEGEMENT) return 1;
  return Math.round((1 + Math.min(max, pas * (echecs - ECHECS_ALLEGEMENT + 1))) * 100) / 100;
}

/**
 * Blocs enchaînés (4 × 90 s des marches) : après 2 blocs ratés de suite, et à chaque bloc raté
 * ensuite, le bloc suivant laisse `pas` de temps en plus (au plus `max`). Un bloc réussi remet le
 * compte d'échecs à zéro, sans réaccélérer : on garde l'allure qui passe.
 * @returns {{ echecs:number, facteur:number, allege:boolean }}
 */
export function apresBloc({ echecs = 0, facteur = 1 } = {}, reussi, { pas = 0.05, max = 0.15 } = {}) {
  const e = reussi ? 0 : echecs + 1;
  const f = e >= ECHECS_ALLEGEMENT ? Math.min(Math.round((1 + max) * 100) / 100, Math.round((facteur + pas) * 100) / 100) : facteur;
  return { echecs: e, facteur: f, allege: f > facteur };
}
