/**
 * Le circuit (0.61) : planches, lièvre et marathon MÊLÉS, le plus de points possible en 7 minutes.
 *
 * Pratique mélangée (entrelacée) : changer de mode à chaque exercice oblige à se réadapter (autre
 * rythme, autre lecture), comme dans un sujet d'examen ; on retient et on transfère mieux qu'en
 * blocs (Rohrer et Taylor, 2007).
 *
 *  - Format : celui de l'examen de votre niveau (`examenDeLaSemaine`), nombres plafonnés à
 *    2 chiffres (format du 10e kyū) et aux chiffres des leçons validées ; les gestes sont ceux des
 *    leçons validées, jamais d'autres.
 *  - Ordre tournant : planche, lièvre, planche, marathon… (jamais deux fois le même mode de suite).
 *  - Barème au temps prévu : un exercice vaut le nombre de chiffres à poser (lignes × chiffres) ;
 *    une colonne de lièvre, une tranche de marathon : de même. Fixe, il ne dépend pas de la vitesse
 *    du jour : les scores restent comparables. Une erreur : 0 point pour cet exercice.
 *  - Escalier : départ une marche sous le format, 2 justes d'affilée font monter d'une marche
 *    (une ligne de plus, jusqu'à 10), une erreur fait redescendre.
 *  - Lièvre (0.61.2) : UN CHIFFRE SOUS LE FORMAT (1 chiffre pour un examen à 2 chiffres) : il
 *    travaille la vitesse et la lecture anticipée, les planches et le marathon portent le format.
 *    Départ prudent (cadence gardée du circuit + 10 %, sinon vitesse mesurée à ce nombre de
 *    chiffres + 20 %) ; approche : 10 % plus vite à chaque colonne juste jusqu'à la 1re erreur, qui
 *    annule la dernière accélération ; ensuite 5 % plus vite par colonne juste, 10 % plus lent sur
 *    une erreur. Ses points : lignes × ses chiffres.
 * Fonctions pures.
 */

import { examenDeLaSemaine } from './examen.js';
import { chiffresAppris } from './parcours.js';

export const CIRCUIT = {
  minutes: 7,
  ordre: ['planche', 'lievre', 'planche', 'marathon'],
  justesPourMonter: 2,
  lignesMax: 10,
  chiffresMax: 2, // format du 10e kyū : des nombres de 2 chiffres au plus
  colonnesLievre: 2,
  tranchesMarathon: 2,
  lievreApproche: 0.9,
  lievreJuste: 0.95,
  lievreErreur: 1.1,
  margeLievre: 1.2, // départ sur la vitesse mesurée : 20 % plus lent (une médiane ne se tient qu'une fois sur deux)
  repriseLievre: 1.1, // départ sur la cadence gardée : 10 % plus lent, l'approche la retrouve vite
};

/** Format de base (chiffres, lignes) d'après le niveau de l'élève ; null avant le premier examen. */
export function formatCircuit(d) {
  const g = examenDeLaSemaine(d);
  if (!g) return null;
  return { chiffres: Math.max(1, Math.min(CIRCUIT.chiffresMax, g.chiffres, chiffresAppris(d))), lignes: Math.min(CIRCUIT.lignesMax, g.lignes) };
}

/** Longueurs de colonne de l'escalier : une marche sous le format, le format, puis +1 ligne jusqu'à 10. */
export function paliersCircuit(format) {
  const p = [Math.max(3, format.lignes - 1)];
  for (let l = Math.max(p[0] + 1, format.lignes); l <= Math.max(CIRCUIT.lignesMax, format.lignes); l++) p.push(l);
  return p;
}

/** 0.61.2 : chiffres du lièvre du circuit : un de moins que le format, 1 au moins. */
export const chiffresLievre = (format) => Math.max(1, format.chiffres - 1);

/** Points d'une colonne (ou d'une tranche) juste : les chiffres à poser. */
export const pointsColonne = (lignes, chiffres) => lignes * chiffres;

/**
 * @param {{ chiffres: number, lignes: number }} format
 * @param {{ cadence: number }} o  cadence du lièvre à la marche 0 (secondes par ligne)
 */
export function creerCircuit(format, { cadence }) {
  const paliers = paliersCircuit(format);
  let marche = 0;
  let cadenceLievre = cadence;
  let approche = true; // 0.61.2 : le lièvre cherche l'allure jusqu'à sa 1re erreur
  let marcheMax = 0;
  let serie = 0;
  let k = 0;
  const st = { points: 0, justes: 0, total: 0, parType: {} };
  const niveau = () => ({ marche, lignes: paliers[marche], chiffres: format.chiffres, chiffresLievre: chiffresLievre(format), cadence: Math.round(cadenceLievre * 100) / 100, approche });
  return {
    get niveau() { return niveau(); },
    get paliers() { return paliers; },
    /** Le prochain exercice : son type et son niveau. */
    prochain() {
      const type = CIRCUIT.ordre[k % CIRCUIT.ordre.length];
      k += 1;
      return { type, ...niveau() };
    },
    /**
     * Une colonne (planche, lièvre) ou une tranche (marathon) corrigée.
     * @returns {{ points: number, monte: boolean, descend: boolean }}
     */
    resultat(type, juste, lignes, chiffres) {
      const t = (st.parType[type] ??= { justes: 0, total: 0, points: 0 });
      if (type === 'lievre') {
        // Approche : −10 % par colonne juste ; la 1re erreur annule la dernière accélération.
        const f = approche ? (juste ? CIRCUIT.lievreApproche : 1 / CIRCUIT.lievreApproche) : juste ? CIRCUIT.lievreJuste : CIRCUIT.lievreErreur;
        if (!juste) approche = false;
        cadenceLievre = Math.min(6, Math.max(0.5, cadenceLievre * f));
      }
      st.total += 1;
      t.total += 1;
      if (juste) {
        const p = pointsColonne(lignes, chiffres);
        st.justes += 1;
        st.points += p;
        t.justes += 1;
        t.points += p;
        serie += 1;
        const monte = serie % CIRCUIT.justesPourMonter === 0 && marche < paliers.length - 1;
        if (monte) marche += 1;
        marcheMax = Math.max(marcheMax, marche);
        return { points: p, monte, descend: false };
      }
      serie = 0;
      const descend = marche > 0;
      if (descend) marche -= 1;
      return { points: 0, monte: false, descend };
    },
    get bilan() { return { ...st, marcheMax, lignesMax: paliers[marcheMax], niveau: niveau() }; },
  };
}

/** Clé du record : un record par format (chiffres et lignes de base). */
export const cleCircuit = (format) => `circuit-${format.chiffres}-${format.lignes}`;
/** Clé de la cadence du lièvre du circuit (mémoire du lièvre), par nombre de chiffres. */
export const cleLievreCircuit = (chiffres) => `circuit|${chiffres}`;
