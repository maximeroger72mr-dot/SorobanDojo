/**
 * 0.49 : repli de l'élève qui échoue au mini-test faute de JUSTESSE (l'échec pour la seule vitesse a sa
 * dette depuis la 0.47). Avant, rien ne changeait : mêmes colonnes, même test, indéfiniment ; la
 * simulation montrait 40 à 60 séances et 30 à 60 mini-tests ratés sur une même leçon de format.
 *
 *  1. Diagnostic, au 2e échec de justesse (puis à chaque échec) : d'où viennent les erreurs ?
 *     - un geste revient dans la moitié au moins des colonnes fausses → « geste » ;
 *     - les réponses sont rapides (85 % du seuil au plus) → « précision » (relire avant de valider) ;
 *     - les colonnes sont longues (15 chiffres et plus) → « longueur » (lecture, tenue de la tige) ;
 *     - sinon « précision ».
 *  2. Remédiation en marches, avant de rouvrir le mini-test, d'environ 5 minutes (le nombre de colonnes
 *     suit leur longueur : 20 colonnes de 3 lignes, 5 de 10 lignes à 6 chiffres), et plafonnée : un
 *     détour, jamais un mur (la simulation 0.49 : sans plafond, « 10 justes d'affilée » à 70 % de
 *     justesse bloquait la leçon des semaines) :
 *     - geste : des colonnes où ce geste revient six fois plus souvent ;
 *     - longueur : colonnes raccourcies de 2 lignes, qui regagnent une ligne toutes les 3 justes de
 *       suite, jusqu'au format de la leçon (3 justes de suite à ce format pour finir) ;
 *     - précision : des colonnes justes d'affilée (10 sur des colonnes courtes, 3 sur des colonnes
 *       longues), en relisant chaque colonne avant de valider (見直し).
 *  3. Dette de justesse, pour les leçons de FORMAT seulement (aucun geste nouveau : révision générale,
 *     endurance, colonnes longues, × et ÷ au format d'examen) : au 5e échec de justesse, si l'élève tient
 *     85 % de colonnes justes à l'entraînement, la leçon est validée ; elle revient en rattrapage jusqu'à
 *     l'argent (voir prof.leconsSousArgent). Jamais pour une leçon qui enseigne un geste.
 * Fonctions pures.
 */

import { TOUS_LES_MOTIFS } from './motifs.js';
import { localiserErreur } from './diagnostic.js';
import { tempsParUnite } from './maitrise.js';

export const ECHECS_AVANT_REMEDIATION = 2;
export const ECHECS_AVANT_DETTE_JUSTESSE = 5;
export const JUSTESSE_DETTE = 0.85;
export const COLONNES_GESTE = 20;
export const JUSTES_PRECISION = 10;
export const SECONDES_REMEDIATION = 300;
/** Colonnes d'environ 5 minutes (1,5 s par chiffre), entre 5 et 20. */
export const colonnesPourCinqMinutes = (chiffres) => Math.max(5, Math.min(COLONNES_GESTE, Math.round(SECONDES_REMEDIATION / (1.5 * Math.max(1, chiffres ?? 5)))));
/** Justes d'affilée en mode précision : 10, ou moins sur des colonnes longues (3 au moins). */
export const justesPrecision = (chiffres) => Math.max(3, Math.min(JUSTES_PRECISION, colonnesPourCinqMinutes(chiffres) / 2 | 0 || 3));
export const JUSTES_PAR_LIGNE = 3;
export const POIDS_GESTE = 6;

/** Leçon de format : elle n'apprend aucun geste nouveau (tous les gestes, ou × ÷ au format d'examen). */
export const leconDeFormat = (sp) => !!sp && !sp.mental
  && ((['addsub', undefined].includes(sp.type) && (sp.cibles?.length ?? 0) >= TOUS_LES_MOTIFS.length) || (['mul', 'div'].includes(sp.type) && !!sp.formes));

const RANGS = ['direct', 'petit', 'grand', 'mixte', 'cascade'];
const rang = (c) => RANGS.indexOf(c.startsWith('cascade') ? 'cascade' : c.split(':')[1]);
const mediane = (xs) => { if (!xs.length) return null; const t = [...xs].sort((a, b) => a - b); const m = Math.floor(t.length / 2); return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };

/**
 * D'où viennent les erreurs d'un mini-test raté ?
 * @param {object} sp  la leçon
 * @param {Array<{ ex, juste, reponse, dureeMs }>} resultats
 * @param {{ seuil?: number|null, chiffres?: number|null }} o  seuil de vitesse (s par chiffre), chiffres par colonne
 * @returns {{ type: 'geste'|'precision'|'longueur', geste?: string }}
 */
export function diagnostiquer(sp, resultats, { seuil = null, chiffres = null } = {}) {
  const faux = (resultats ?? []).filter((r) => !r.juste && r.ex);
  if (sp.type === 'addsub' || sp.type === undefined) {
    const compte = {};
    for (const r of faux) {
      const loc = r.reponse == null ? null : localiserErreur(r.ex, r.reponse);
      const ms = r.ex.motifs ?? [];
      const max = Math.max(-1, ...ms.map(rang));
      const suspects = loc ? loc.motifs : ms.filter((m) => rang(m) === max && max > 0);
      for (const g of new Set(suspects)) if (!g.endsWith(':direct')) compte[g] = (compte[g] ?? 0) + 1;
    }
    const [geste, n] = Object.entries(compte).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    if (geste && n >= 2 && n >= faux.length / 2) return { type: 'geste', geste };
  }
  const temps = mediane((resultats ?? []).filter((r) => r.ex && Number.isFinite(r.dureeMs)).map((r) => tempsParUnite(r.ex, r.dureeMs)));
  if (seuil && temps != null && temps <= 0.85 * seuil) return { type: 'precision' };
  if ((chiffres ?? 0) >= 15) return { type: 'longueur' };
  return { type: 'precision' };
}

/**
 * État de départ d'une remédiation.
 * @param {number|null} chiffres  chiffres par colonne (durée et objectifs à la longueur des colonnes)
 */
export function debutRemediation(diag, sp, date, chiffres = null) {
  const n = colonnesPourCinqMinutes(chiffres);
  // Plafond : trois fois la durée prévue, puis le mini-test rouvre quoi qu'il arrive.
  const base = { ...diag, date, fini: false, faites: 0, max: 3 * n };
  if (diag.type === 'geste') return { ...base, reste: n };
  if (diag.type === 'longueur') return { ...base, lignes: Math.max(3, (sp.lignes ?? 5) - 2), suite: 0 };
  return { ...base, suite: 0, objectif: justesPrecision(chiffres) };
}

/** Après une colonne d'entraînement. */
export function apresColonneRemediation(rem, juste, sp) {
  if (!rem || rem.fini) return rem;
  const faites = (rem.faites ?? 0) + 1;
  const plafond = faites >= (rem.max ?? Infinity);
  const r = ((x) => (plafond ? { ...x, faites, fini: true } : { ...x, faites }));
  if (rem.type === 'geste') { const reste = rem.reste - 1; return r({ ...rem, reste, fini: reste <= 0 }); }
  if (rem.type === 'precision') { const suite = juste ? rem.suite + 1 : 0; return r({ ...rem, suite, fini: suite >= (rem.objectif ?? JUSTES_PRECISION) }); }
  // longueur
  const L = sp.lignes ?? 5;
  if (!juste) return r({ ...rem, suite: 0 });
  const suite = rem.suite + 1;
  if (suite < JUSTES_PAR_LIGNE) return r({ ...rem, suite });
  if (rem.lignes >= L) return r({ ...rem, suite, fini: true });
  return r({ ...rem, lignes: rem.lignes + 1, suite: 0 });
}

/** Format imposé par la remédiation (longueur : moins de lignes), à fusionner avec le format du moment. */
export const formatRemediation = (rem) => (rem && !rem.fini && rem.type === 'longueur' ? { lignes: rem.lignes } : null);

/** Poids de tirage : le geste en cause revient six fois plus souvent. */
export function poidsRemediation(rem, poids = {}) {
  if (!rem || rem.fini || rem.type !== 'geste') return poids;
  return { ...poids, [rem.geste]: (poids[rem.geste] ?? 1) * POIDS_GESTE };
}

/** Le mini-test attend-il la fin de la remédiation ? */
export const remediationEnCours = (e) => !!e?.remediation && !e.remediation.fini && !e.valide;

/**
 * Dette de justesse : leçon de format, 5e échec de justesse (celui-ci compris), 85 % de colonnes justes
 * sur les 30 dernières de l'entraînement.
 */
export function valideeAvecDetteJustesse(sp, etat, verdict) {
  if (!leconDeFormat(sp) || !verdict || verdict.reussi || verdict.justesOk) return false;
  if ((etat?.echecsJustesse ?? 0) + 1 < ECHECS_AVANT_DETTE_JUSTESSE) return false;
  const recents = (etat?.hist ?? []).slice(-30);
  return recents.length >= 20 && recents.filter((h) => h.ok).length / recents.length >= JUSTESSE_DETTE - 1e-9;
}

/** Texte de la remédiation en cours, pour l'élève. */
export function texteRemediation(rem, nomMotif = (c) => c, sp = null) {
  if (!rem || rem.fini) return null;
  if (rem.type === 'geste') return `Les erreurs du mini-test viennent surtout de ${nomMotif(rem.geste)} : il revient plus souvent dans les prochaines colonnes (encore ${rem.reste}). Le mini-test rouvre ensuite.`;
  if (rem.type === 'longueur') return `Les erreurs viennent de la longueur des colonnes (lecture, tenue de la tige) : colonnes de ${rem.lignes} lignes, une ligne de plus toutes les ${JUSTES_PAR_LIGNE} justes de suite, jusqu'à ${sp?.lignes ?? 'la longueur de la leçon'}. Le mini-test rouvre ensuite.`;
  return `Vous allez vite, mais les erreurs coûtent le mini-test : relisez chaque colonne avant de valider (見直し, mi-naoshi). Objectif : ${rem.objectif ?? JUSTES_PRECISION} colonnes justes d'affilée (${rem.suite} pour l'instant). Le mini-test rouvre ensuite, au plus tard après ${rem.max ?? 30} colonnes.`;
}
