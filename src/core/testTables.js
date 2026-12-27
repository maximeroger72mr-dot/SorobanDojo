/**
 * 0.57 : test des tables, pour voir où l'on en est (proposition de l'élève).
 *
 *  - Contenu : les 36 produits de base (2 × 2 à 9 × 9, sans la table par 1), chacun une fois, dans le
 *    désordre, dans un sens tiré au hasard (7 × 8 ou 8 × 7). Pas de limite de temps globale ; chaque
 *    réponse chronométrée jusqu'à la première touche. Environ 1 min 30.
 *  - Réussi : au plus 2 produits faux ET au plus 5 lents (au-dessus de SEUIL_PRODUIT_S, 2,5 s), comptés à part.
 *    0.64.3 : avant, 2 fautes en tout ; chaque produit n'est mesuré qu'une fois, et quelques hésitations sur 36
 *    faisaient échouer un élève dont les tables sont sues. La porte de la multiplication × 2
 *    (parcours.porteMulDiv) garde son critère : elle juge sur les 6 derniers essais, pas sur un seul.
 *  - Rythme : départ 1 semaine après la leçon des tables (p6-a) ; réussi : encore 1 semaine ; 2 réussites
 *    de suite : contrôle chaque mois. Un échec, à n'importe quelle étape : retour à 1 semaine, compteur à 0.
 *    0.65 (demande de l'élève) : le contrôle mensuel ne s'arrête plus (avant : suivi arrêté après un seul).
 *  - Reprise : après un contrôle réussi, un même produit faux 2 fois de plus, dont 2 sur ses 6 derniers
 *    essais : le test hebdomadaire reprend.
 *
 * Données (donnees.testTables) : { etape: 'hebdo'|'mois' ('arrete' : anciennes sauvegardes, lu comme 'mois'), reussites, dernier, prochain,
 * erreursArret, historique: [{ date, justes, lents, total, rates, lentsListe, reussi }] }.
 */

import { serieCriblage, SEUIL_PRODUIT_S, cleProduit } from './tables.js';
import { ajouterJours } from './revision.js';
import { erreurRepetee } from './memoTables.js';

export const TEST_TABLES = { produits: 36, fautesMax: 2, lentsMax: 5, semaine: 7, mois: 30, reprise: 2, historique: 30 };

/** Le critère, en toutes lettres (test, séance, progression). */
export const CRITERE_TEST = `${TEST_TABLES.fautesMax} produits faux et ${TEST_TABLES.lentsMax} lents au plus`;

/** La série du test : les 36 produits de base, sans aucune exclusion. */
export const serieTestTables = () => serieCriblage();

/**
 * Résultat d'un test.
 * @param {Array<{a:number, b:number, juste:boolean, t:number}>} reponses
 */
export function evaluerTestTables(reponses) {
  const rates = [];
  const lentsListe = [];
  for (const r of reponses) {
    const cle = cleProduit(r.a, r.b);
    if (!r.juste) rates.push(cle);
    else if (r.t > SEUIL_PRODUIT_S) lentsListe.push(cle);
  }
  const fautes = rates.length + lentsListe.length;
  return { total: reponses.length, justes: reponses.length - rates.length, rapides: reponses.length - fautes, lents: lentsListe.length, rates, lentsListe, fautes, reussi: reponses.length >= TEST_TABLES.produits && rates.length <= TEST_TABLES.fautesMax && lentsListe.length <= TEST_TABLES.lentsMax };
}

/** Le suivi démarre-t-il ? (leçon des tables validée) */
const depart = (d) => d.paliers?.['p6-a']?.valide ?? null;

/** Erreurs cumulées par produit (pour la reprise après un contrôle réussi). */
const erreursParProduit = (d) => Object.fromEntries(Object.entries(d.tables ?? {}).map(([c, f]) => [c, f.erreurs ?? 0]));

/** Après un contrôle réussi : un produit faux 2 fois depuis, et encore récemment ? */
export function repriseTablesNecessaire(d) {
  const s = d.testTables;
  if (!s?.erreursArret || s.etape === 'hebdo') return false;
  const avant = s.erreursArret;
  return Object.entries(d.tables ?? {}).some(([c, f]) => (f.erreurs ?? 0) - (avant[c] ?? 0) >= TEST_TABLES.reprise && erreurRepetee(d.tables, c));
}

/**
 * État du suivi à une date : { actif, du (test à faire ce jour-là ou en retard), prochain (date),
 * dernier (dernier résultat), etape }. null : pas encore commencé (leçon des tables non validée).
 */
export function suiviTestTables(d, date) {
  const debut = depart(d);
  if (!debut) return null;
  const s = d.testTables ?? null;
  const dernier = s?.historique?.at(-1) ?? null;
  if (repriseTablesNecessaire(d)) return { actif: true, du: true, prochain: date, dernier, etape: 'hebdo', reprise: true };
  if (s?.etape === 'arrete') {
    const prochain = ajouterJours(s.dernier ?? dernier?.date ?? debut, TEST_TABLES.mois);
    return { actif: true, du: prochain <= date, prochain, dernier, etape: 'mois' };
  }
  const prochain = s?.prochain ?? ajouterJours(debut, TEST_TABLES.semaine);
  return { actif: true, du: prochain <= date, prochain, dernier, etape: s?.etape ?? 'hebdo' };
}

/** Nouveau suivi après un test fait le `date`. */
/** `avant` : l'état d'avant le test (les essais du test sont déjà dans `d.tables`). */
export function apresTestTables(d, resultat, date, avant = d) {
  const s = d.testTables ?? { etape: 'hebdo', reussites: 0, historique: [] };
  const reprise = repriseTablesNecessaire(avant);
  const historique = [...(s.historique ?? []), { date, justes: resultat.justes, rapides: resultat.rapides, lents: resultat.lents, total: resultat.total, rates: resultat.rates, lentsListe: resultat.lentsListe, reussi: resultat.reussi }].slice(-TEST_TABLES.historique);
  if (!resultat.reussi) return { etape: 'hebdo', reussites: 0, dernier: date, prochain: ajouterJours(date, TEST_TABLES.semaine), historique };
  const etape = reprise ? 'hebdo' : s.etape;
  if (etape === 'mois' || etape === 'arrete') return { etape: 'mois', reussites: (s.reussites ?? 0) + 1, dernier: date, prochain: ajouterJours(date, TEST_TABLES.mois), historique, erreursArret: erreursParProduit(d) };
  const reussites = (reprise ? 0 : s.reussites ?? 0) + 1;
  if (reussites >= 2) return { etape: 'mois', reussites, dernier: date, prochain: ajouterJours(date, TEST_TABLES.mois), historique };
  return { etape: 'hebdo', reussites, dernier: date, prochain: ajouterJours(date, TEST_TABLES.semaine), historique };
}
