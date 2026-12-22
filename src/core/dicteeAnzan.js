/**
 * Dictée anzan : les nombres sont lus à voix haute, soroban rangé ; on calcule de tête sur le
 * soroban imaginaire, puis on tape le résultat. Elle avance par PALIERS : d'abord peu de nombres,
 * lentement, puis plus de nombres, puis plus vite, puis deux chiffres.
 *
 * Une série fait 5 dictées. 4 justes ou plus : palier suivant. 2 justes ou moins : palier
 * précédent. Le palier atteint est gardé d'une séance à l'autre.
 */

export const DICTEES_PAR_SERIE = 5;

/** chiffres, nombres dictés, débit de la voix, pause entre deux nombres (s), soustractions. */
export const PALIERS_DICTEE = [
  // 0.52 (audit des exercices 0.51) : jamais plus de nombres ET une voix plus rapide (ou une pause plus
  // courte) d'un même pas ; le saut « 7 nombres → 10 nombres, voix rapide, 0,3 s » est coupé en trois.
  { chiffres: 1, nombres: 3, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 1, nombres: 3, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 1, nombres: 5, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 1, nombres: 7, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 1, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 1, nombres: 10, debit: 1.1, pause: 0.45, soustractions: true },
  { chiffres: 1, nombres: 10, debit: 1.2, pause: 0.3, soustractions: true },
  { chiffres: 2, nombres: 3, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 2, nombres: 3, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 2, nombres: 7, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 2, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 3, nombres: 3, debit: 0.85, pause: 1.2, soustractions: true },
  // 0.40.4 : au-delà de 3 chiffres × 3 nombres (avancés et dan).
  { chiffres: 3, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 3, nombres: 7, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 3, nombres: 7, debit: 0.85, pause: 1, soustractions: true },
  { chiffres: 3, nombres: 10, debit: 0.85, pause: 1, soustractions: true },
  { chiffres: 3, nombres: 10, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 4, nombres: 3, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 4, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
];

/**
 * Dictée SUR LE SOROBAN, à son niveau : mêmes règles, mais on va plus loin en chiffres (les
 * mains portent le calcul). Les paliers qui dépassent le nombre de chiffres déjà appris dans
 * les leçons sont retirés (voir paliersSoroban).
 */
export const PALIERS_DICTEE_SOROBAN = [
  // 0.52 : comme la dictée anzan, jamais plus de nombres et plus vite d'un même pas (le palier de la
  // 0.51, « 5 nombres voix posée → 7 nombres voix normale », changeait encore les deux).
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  ...[1, 2, 3, 4].flatMap((chiffres) => [
    ...(chiffres > 1 ? [{ chiffres, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true }] : []),
    { chiffres, nombres: 5, debit: 1, pause: 0.8, soustractions: true },
    { chiffres, nombres: 7, debit: 1, pause: 0.8, soustractions: true },
    // 0.62 : 8 nombres entre 7 et 10 (le saut de 7 à 10 nombres était trop grand : on perdait le fil).
    { chiffres, nombres: 8, debit: 1, pause: 0.8, soustractions: true },
    { chiffres, nombres: 10, debit: 1, pause: 0.8, soustractions: true },
    { chiffres, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
    ...(chiffres === 4 ? [{ chiffres, nombres: 10, debit: 1.2, pause: 0.6, soustractions: true }] : []),
  ]),
  // 0.40.2 : au-delà de 4 chiffres (l'examen lit jusqu'à 10 chiffres).
  ...[5, 6, 8, 10].flatMap((chiffres) => [
    { chiffres, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
    { chiffres, nombres: 7, debit: 0.85, pause: 1.2, soustractions: true },
    { chiffres, nombres: 10, debit: 0.85, pause: 1.2, soustractions: true },
    { chiffres, nombres: 10, debit: 1, pause: 0.8, soustractions: true },
  ]),
];

/** Liste de la 0.52 à la 0.61 (sans le palier de 8 nombres), pour la migration. */
export const PALIERS_DICTEE_SOROBAN_052 = PALIERS_DICTEE_SOROBAN.filter((p) => p.nombres !== 8);

/**
 * 0.62 : échauffement. Une dictée reprise après plus de 3 jours commence un palier en dessous
 * (sans échauffement, on retombait sur le palier le plus dur de la dernière fois, et l'on perdait le fil).
 * @returns {number} le palier où commencer
 */
export const DICTEE_ECHAUFFEMENT_JOURS = 3;
export function palierEchauffement(palier, derniere, date) {
  if (!derniere || palier <= 0) return palier;
  const jours = Math.round((new Date(`${date}T12:00`) - new Date(`${derniere}T12:00`)) / 86400000);
  return jours > DICTEE_ECHAUFFEMENT_JOURS ? palier - 1 : palier;
}

/** Paliers de la dictée sur soroban ouverts à l'élève : pas plus de chiffres que dans ses leçons validées. */
export const paliersSoroban = (chiffresAppris) => PALIERS_DICTEE_SOROBAN.filter((p) => p.chiffres <= Math.max(1, chiffresAppris));

/** Palier après une série : +1 à 4 justes sur 5, −1 à 2 justes ou moins, sinon inchangé. */
export function palierSuivant(palier, justes, total = DICTEES_PAR_SERIE, nombre = PALIERS_DICTEE.length) {
  const taux = total ? justes / total : 0;
  if (taux >= 0.8) return Math.min(nombre - 1, palier + 1);
  if (taux <= 0.4) return Math.max(0, palier - 1);
  return palier;
}

export const DICTEE_ALLEGEE = { debitMin: 0.7, debit: 0.9, pause: 0.3, pauseMax: 2, fautesPalier: 2 };
/**
 * 0.51 : pendant la série, chaque erreur ralentit la dictée suivante (voix 10 % plus lente, jusqu'à
 * « lent », et 0,3 s de pause en plus, jusqu'à 2 s). Deux erreurs de suite : on redescend d'un
 * palier tout de suite, sans attendre la fin de la série.
 * 0.52 : deux justes de suite ramènent la voix au débit du palier (`base`) : le ralentissement est une
 * aide passagère, et l'on ne monte de palier que si la série finit au débit du palier (palierFinSerie).
 * @returns {{ debit:number, pause:number, fautes:number, suite:number, descendre:boolean }}
 */
export function dicteeApresReponse({ debit, pause, fautes = 0, suite = 0 }, juste, base = null) {
  if (juste) {
    const s = suite + 1;
    if (base && s >= 2) return { debit: base.debit, pause: base.pause, fautes: 0, suite: s, descendre: false };
    return { debit, pause, fautes: 0, suite: s, descendre: false };
  }
  const f = fautes + 1;
  const descendre = f >= DICTEE_ALLEGEE.fautesPalier;
  return {
    debit: Math.max(DICTEE_ALLEGEE.debitMin, Math.round(debit * DICTEE_ALLEGEE.debit * 100) / 100),
    pause: Math.min(DICTEE_ALLEGEE.pauseMax, Math.round((pause + DICTEE_ALLEGEE.pause) * 10) / 10),
    fautes: descendre ? 0 : f,
    suite: 0,
    descendre,
  };
}

/**
 * Réglages après une descente de palier en cours de série : ceux du palier, sans perdre le
 * ralentissement déjà accordé (la voix la plus lente, la pause la plus longue des deux).
 */
export const reglagesApresDescente = (courant, p) => ({ ...courant, ...p, debit: Math.min(courant.debit, p.debit), pause: Math.max(courant.pause, p.pause) });

/**
 * Palier en fin de série : celui de palierSuivant, sauf si l'on est déjà redescendu pendant la série ;
 * 0.52 : et pas de montée si la série a été ralentie (une erreur ralentit la voix jusqu'à la fin de la
 * série) : on monte quand on a tenu le débit du palier.
 */
export const palierFinSerie = (palier, justes, total, nombre, descenduPendant, ralentie = false) => {
  if (descenduPendant) return palier;
  const p = palierSuivant(palier, justes, total, nombre);
  return ralentie && p > palier ? palier : p;
};

/**
 * 0.52 : les listes de paliers ont changé ; un palier gardé (indice) est ramené au palier le plus dur de
 * la nouvelle liste qui ne l'est pas plus que l'ancien (mêmes chiffres, pas plus de nombres, pas plus
 * vite, pas moins de pause). Personne ne perd son niveau, personne ne saute une marche.
 */
export function palierMigre(ancien, nouvelle) {
  if (!ancien) return 0;
  let k = 0;
  nouvelle.forEach((p, i) => { if (p.chiffres === ancien.chiffres && (!p.soustractions || ancien.soustractions) && p.nombres <= ancien.nombres && p.debit <= ancien.debit && p.pause >= ancien.pause) k = i; });
  if (!nouvelle.some((p) => p.chiffres === ancien.chiffres)) k = nouvelle.reduce((m, p, i) => (p.chiffres <= ancien.chiffres ? i : m), 0);
  return k;
}
/** Listes de la 0.51, pour la migration. */
export const PALIERS_DICTEE_051 = [
  [1, 3, 0.85, 1.2, false], [1, 3, 0.85, 1.2], [1, 5, 0.85, 0.8], [1, 5, 1, 0.6], [1, 7, 1, 0.6], [1, 10, 1.2, 0.3], [2, 3, 0.85, 1.2, false], [2, 3, 0.85, 0.8],
  [2, 5, 0.85, 0.8], [2, 5, 1, 0.6], [2, 7, 1, 0.6], [3, 3, 0.85, 1.2], [3, 5, 0.85, 1.2], [3, 7, 0.85, 1], [3, 10, 1, 0.8], [4, 3, 0.85, 1.2], [4, 5, 0.85, 1.2],
].map(([chiffres, nombres, debit, pause, soustractions = true]) => ({ chiffres, nombres, debit, pause, soustractions }));
export const PALIERS_DICTEE_SOROBAN_051 = [
  [1, 5, 0.85, 1.2, false], [1, 5, 0.85, 0.8], [1, 7, 1, 0.8], [1, 10, 1, 0.6], [2, 5, 0.85, 1.2], [2, 5, 1, 0.8], [2, 7, 1, 0.8], [2, 10, 1, 0.6],
  [3, 5, 0.85, 1.2], [3, 5, 1, 0.8], [3, 7, 1, 0.8], [3, 10, 1, 0.6], [4, 5, 0.85, 1.2], [4, 7, 1, 0.8], [4, 10, 1, 0.8], [4, 10, 1.2, 0.6],
  ...[5, 6, 8, 10].flatMap((c) => [[c, 5, 0.85, 1.2], [c, 7, 0.85, 1], [c, 10, 1, 0.8]]),
].map(([chiffres, nombres, debit, pause, soustractions = true]) => ({ chiffres, nombres, debit, pause, soustractions }));

/** Description courte d'un palier, pour l'écran. */
export function libellePalier(i, liste = PALIERS_DICTEE) {
  const p = liste[i];
  const debit = p.debit < 1 ? 'voix posée' : p.debit === 1 ? 'voix normale' : 'voix rapide';
  return `${p.nombres} nombres à ${p.chiffres} chiffre${p.chiffres > 1 ? 's' : ''}, ${debit}, ${p.soustractions ? 'avec soustractions' : 'additions seules'}`;
}
