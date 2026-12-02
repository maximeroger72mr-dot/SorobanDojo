/**
 * Hasard reproductible : exécute un générateur avec une graine fixe, pour que le même
 * « défi de la semaine » soit tiré à chaque essai de la semaine.
 */

/** Générateur pseudo-aléatoire mulberry32 (rapide, suffisant pour des exercices). */
export function mulberry32(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 0.49 : point d'entrée UNIQUE du hasard de l'application. Hors graine, c'est Math.random (lu à chaque
 * tirage : les simulations qui le remplacent restent reproductibles) ; dans avecGraine, la suite à
 * graine fixe. Avant, avecGraine remplaçait Math.random pour TOUT le programme pendant le tirage : un
 * tirage interrompu (attente, son) aurait fait piocher d'autres exercices dans la suite à graine.
 */
let source = null;
export const alea = () => (source ? source() : Math.random());

/** Exécute fn() avec le hasard de l'application tiré d'une graine fixe (mêmes suites qu'avant la 0.49). */
export function avecGraine(graine, fn) {
  const avant = source;
  source = mulberry32(graine);
  try {
    return fn();
  } finally {
    source = avant;
  }
}

/** Semaine ISO d'une date 'AAAA-MM-JJ' : { annee, semaine, cle: 'AAAA-Sxx' }. */
export function semaineISO(date) {
  const [a, m, j] = date.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  const jour = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - jour);
  const debutAnnee = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semaine = Math.ceil(((d - debutAnnee) / 86400000 + 1) / 7);
  return { annee: d.getUTCFullYear(), semaine, cle: `${d.getUTCFullYear()}-S${String(semaine).padStart(2, '0')}` };
}

// ------------------------------------------------------------------ graines et codes de planche

/** Alphabet des codes : 32 signes, sans 0, O, 1 ni I (trop faciles à confondre sur papier). */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Graine tirée au hasard (30 bits : elle tient dans un code de 6 signes). */
export function graineAleatoire() {
  return Math.floor(Math.random() * 2 ** 30);
}

/** Code de 6 signes d'une graine (affiché sur la planche, imprimé avec elle). */
export function codeDepuisGraine(graine) {
  let g = graine >>> 0;
  let code = '';
  for (let i = 0; i < 6; i++) {
    code = ALPHABET[g % 32] + code;
    g = Math.floor(g / 32);
  }
  return code;
}

/** Graine d'un code tapé (majuscules ou minuscules, espaces tolérés) ; null si le code est invalide. */
export function graineDepuisCode(code) {
  const c = String(code ?? '').toUpperCase().replace(/\s/g, '');
  if (c.length !== 6) return null;
  let g = 0;
  for (const s of c) {
    const v = ALPHABET.indexOf(s);
    if (v < 0) return null;
    g = g * 32 + v;
  }
  return g;
}
