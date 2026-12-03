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
  { chiffres: 1, nombres: 3, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 1, nombres: 3, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 1, nombres: 5, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 1, nombres: 7, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 1, nombres: 10, debit: 1.2, pause: 0.3, soustractions: true },
  { chiffres: 2, nombres: 3, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 2, nombres: 3, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 2, nombres: 7, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 3, nombres: 3, debit: 0.85, pause: 1.2, soustractions: true },
  // 0.40.4 : au-delà de 3 chiffres × 3 nombres (avancés et dan).
  { chiffres: 3, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 3, nombres: 7, debit: 0.85, pause: 1, soustractions: true },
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
  // 0.51 : un palier à 7 nombres entre 5 et 10 (le saut de 5 à 10 nombres, pause raccourcie, était trop brutal).
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 1.2, soustractions: false },
  { chiffres: 1, nombres: 5, debit: 0.85, pause: 0.8, soustractions: true },
  { chiffres: 1, nombres: 7, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 1, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 2, nombres: 5, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 7, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 2, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 3, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 3, nombres: 5, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 3, nombres: 7, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 3, nombres: 10, debit: 1, pause: 0.6, soustractions: true },
  { chiffres: 4, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
  { chiffres: 4, nombres: 7, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 4, nombres: 10, debit: 1, pause: 0.8, soustractions: true },
  { chiffres: 4, nombres: 10, debit: 1.2, pause: 0.6, soustractions: true },
  // 0.40.2 : au-delà de 4 chiffres (l'examen lit jusqu'à 10 chiffres).
  ...[5, 6, 8, 10].flatMap((chiffres) => [
    { chiffres, nombres: 5, debit: 0.85, pause: 1.2, soustractions: true },
    { chiffres, nombres: 7, debit: 0.85, pause: 1, soustractions: true },
    { chiffres, nombres: 10, debit: 1, pause: 0.8, soustractions: true },
  ]),
];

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
 * palier tout de suite, sans attendre la fin de la série. Une réponse juste ne réaccélère pas :
 * la montée se fait par palier, en fin de série.
 * @returns {{ debit:number, pause:number, fautes:number, descendre:boolean }}  fautes : erreurs de suite
 */
export function dicteeApresReponse({ debit, pause, fautes = 0 }, juste) {
  if (juste) return { debit, pause, fautes: 0, descendre: false };
  const f = fautes + 1;
  const descendre = f >= DICTEE_ALLEGEE.fautesPalier;
  return {
    debit: Math.max(DICTEE_ALLEGEE.debitMin, Math.round(debit * DICTEE_ALLEGEE.debit * 100) / 100),
    pause: Math.min(DICTEE_ALLEGEE.pauseMax, Math.round((pause + DICTEE_ALLEGEE.pause) * 10) / 10),
    fautes: descendre ? 0 : f,
    descendre,
  };
}

/**
 * Réglages après une descente de palier en cours de série : ceux du palier, sans perdre le
 * ralentissement déjà accordé (la voix la plus lente, la pause la plus longue des deux).
 */
export const reglagesApresDescente = (courant, p) => ({ ...courant, ...p, debit: Math.min(courant.debit, p.debit), pause: Math.max(courant.pause, p.pause) });

/** Palier en fin de série : celui de palierSuivant, sauf si l'on est déjà redescendu pendant la série. */
export const palierFinSerie = (palier, justes, total, nombre, descenduPendant) => (descenduPendant ? palier : palierSuivant(palier, justes, total, nombre));

/** Description courte d'un palier, pour l'écran. */
export function libellePalier(i, liste = PALIERS_DICTEE) {
  const p = liste[i];
  const debit = p.debit < 1 ? 'voix posée' : p.debit === 1 ? 'voix normale' : 'voix rapide';
  return `${p.nombres} nombres à ${p.chiffres} chiffre${p.chiffres > 1 ? 's' : ''}, ${debit}, ${p.soustractions ? 'avec soustractions' : 'additions seules'}`;
}
