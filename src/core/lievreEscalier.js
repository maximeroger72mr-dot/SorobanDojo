/**
 * L'escalier du lièvre (0.60) : aller plus vite ET plus long, un seul réglage à la fois.
 *
 *  1. Approche : le départ reste prudent (un geste neuf peut être lent), mais chaque colonne
 *     juste raccourcit le temps par ligne de 10 %, jusqu'à la première erreur, qui annule la
 *     dernière accélération : le point de travail est trouvé.
 *  2. Escalier : 2 colonnes justes d'affilée, une marche, sur un axe à la fois, en alternance :
 *     la vitesse (−7 % de temps par ligne), puis la longueur (+1 ligne). Une erreur annule la
 *     DERNIÈRE marche seulement (raté juste après avoir allongé : on retire la ligne, la vitesse
 *     reste) ; la marche suivante essaie l'autre axe.
 *  3. Les nombres : la longueur au plafond (10 lignes), la marche suivante ajoute un chiffre ; la
 *     colonne repart à 6 lignes, avec plus de temps par ligne (×1,6 de 1 à 2 chiffres).
 *
 * « 2 justes pour monter, 1 erreur pour descendre » se stabilise vers 70 % de colonnes justes :
 * on travaille au bord de ses moyens, sans jamais tout perdre sur une erreur.
 * Fonctions pures, sans DOM.
 */

import { mesuresAuFormat, medianeRecente } from './mesures.js';

/**
 * 0.61.1 : cadence du lièvre (secondes par ligne) pour des nombres de `chiffres` chiffres, d'après
 * la vitesse MESURÉE sur les feuilles à ce nombre de chiffres au moins (5 lignes et plus : médiane
 * des 5 dernières, lecture et écriture retirées), ou null. Un lièvre à 2 chiffres ne se règle pas
 * sur la vitesse à 1 chiffre.
 */
export function cadenceAuFormat(d, chiffres) {
  const t = medianeRecente(mesuresAuFormat(d, 'colonnes', { lignes: 5, chiffres }));
  return t ? Math.round(t * chiffres * 100) / 100 : null;
}

export const ESCALIER = {
  approche: 0.9, // ×0,9 du temps par ligne à chaque colonne juste, jusqu'à la 1re erreur
  vitesse: 0.93, // une marche de vitesse : −7 % de temps par ligne
  justesPourMonter: 2,
  lignesMax: 10,
  lignesApresChiffre: 6,
  repli: 1.08, // erreur sans marche à annuler : +8 % de temps par ligne
};
const CADENCE_MIN = 0.5;
const CADENCE_MAX = 6;
const borne = (x) => Math.min(CADENCE_MAX, Math.max(CADENCE_MIN, Math.round(x * 100) / 100));
/** Temps par ligne en passant de c à c+1 chiffres (1 → 2 : ×1,6 ; 2 → 3 : ×1,2…). */
export const facteurChiffre = (c) => ((c + 1) / c) * 0.8;

/**
 * @param {{ cadence: number, lignes: number, chiffres: number, lignesMax?: number, chiffresMax?: number, approche?: boolean }} o
 *   chiffresMax : plafond des nombres (o.chiffres pour ne jamais les grandir)
 */
export function creerEscalier(o) {
  const e = {
    cadence: borne(o.cadence),
    lignes: o.lignes,
    chiffres: o.chiffres,
    phase: o.approche === false ? 'escalier' : 'approche',
    serie: 0,
    axe: 'vitesse', // le prochain axe à durcir
    pile: [], // marches montées, pour annuler la dernière
  };
  const lignesMax = Math.max(o.lignesMax ?? ESCALIER.lignesMax, o.lignes);
  const chiffresMax = o.chiffresMax ?? o.chiffres;
  const etat = () => ({ cadence: e.cadence, lignes: e.lignes, chiffres: e.chiffres, phase: e.phase });

  /** Une marche sur l'axe demandé (la longueur au plafond devient un chiffre de plus, ou la vitesse). */
  function monter(axe) {
    const avant = etat();
    let type = axe;
    if (axe === 'longueur' && e.lignes >= lignesMax) type = e.chiffres < chiffresMax ? 'chiffres' : 'vitesse';
    if (type === 'vitesse') e.cadence = borne(e.cadence * ESCALIER.vitesse);
    else if (type === 'longueur') e.lignes += 1;
    else {
      e.chiffres += 1;
      e.lignes = Math.min(e.lignes, ESCALIER.lignesApresChiffre);
      e.cadence = borne(e.cadence * facteurChiffre(avant.chiffres));
    }
    e.pile.push({ type, avant });
    return type;
  }

  return {
    get etat() { return etat(); },
    /** 0.61.1 : cadence imposée (nombres plus grands : la vitesse mesurée à ce nombre de chiffres). */
    fixerCadence(c) { e.cadence = borne(c); },
    /** Une colonne juste. @returns {null|'vitesse'|'longueur'|'chiffres'} la marche montée */
    juste() {
      if (e.phase === 'approche') {
        const avant = etat();
        e.cadence = borne(e.cadence * ESCALIER.approche);
        e.pile.push({ type: 'vitesse', avant });
        return 'vitesse';
      }
      e.serie += 1;
      if (e.serie % ESCALIER.justesPourMonter !== 0) return null;
      const type = monter(e.axe);
      e.axe = e.axe === 'vitesse' ? 'longueur' : 'vitesse';
      return type;
    },
    /** Une erreur. @returns {{ annule: null|'vitesse'|'longueur'|'chiffres', finApproche: boolean }} */
    erreur() {
      const finApproche = e.phase === 'approche';
      e.phase = 'escalier';
      e.serie = 0;
      const derniere = e.pile.pop();
      if (derniere) {
        Object.assign(e, { cadence: derniere.avant.cadence, lignes: derniere.avant.lignes, chiffres: derniere.avant.chiffres });
        // La marche suivante essaie l'autre axe (fin d'approche : la longueur, la vitesse est trouvée).
        e.axe = derniere.type === 'vitesse' ? 'longueur' : 'vitesse';
        return { annule: derniere.type, finApproche };
      }
      e.cadence = borne(e.cadence * ESCALIER.repli);
      return { annule: null, finApproche };
    },
  };
}

/**
 * Niveau de reprise d'après le niveau gardé : une marche sous le niveau atteint (une ligne de moins
 * si la colonne avait été allongée, sinon 5 % de temps en plus), les chiffres gardés.
 * @param {{ cadence: number, lignes?: number, chiffres?: number }} garde
 * @param {{ lignes: number, chiffres: number }} base  le réglage de départ
 */
export function repriseEscalier(garde, base) {
  const chiffres = Math.max(base.chiffres, garde.chiffres ?? base.chiffres);
  const lignes = chiffres === base.chiffres ? Math.max(base.lignes, garde.lignes ?? base.lignes) : garde.lignes ?? base.lignes;
  const allongee = lignes > base.lignes && (chiffres === base.chiffres || lignes > ESCALIER.lignesApresChiffre);
  return { cadence: borne(garde.cadence * (allongee ? 1 : 1.05)), lignes: allongee ? lignes - 1 : lignes, chiffres };
}
