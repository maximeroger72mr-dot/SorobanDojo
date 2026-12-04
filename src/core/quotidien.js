/**
 * Calcul du quotidien, sur le soroban : des situations d'adulte qui donnent un sens à l'effort.
 *  - ticket de caisse : une colonne de prix à additionner (colonne décimale classique, expliquée
 *    pas à pas comme les autres) ;
 *  - rendu de monnaie : un complément (à 5, 10, 20, 50 ou 100 €), c'est le grand ami en grand ;
 *  - pourcentages : 10 %, 15 %, 25 %… d'un prix, une remise, la TVA ;
 *  - facture : quantités × prix unitaires, puis le total.
 *
 * Tous les montants sont calculés en centimes (entiers), pour des résultats exacts.
 * Exercices de type 'quotidien' : { texte: string[], resultat, decimales, astuce, unites }.
 */

import { alea } from './hasard.js';

const entier = (a, b) => a + Math.floor(alea() * (b - a + 1));
const hasard = (l) => l[Math.floor(alea() * l.length)];
const euros = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const chiffres = (c) => String(c).length;

/** Prix réaliste en centimes (souvent en ,x9 ou ,x5). */
function prix(min, max) {
  const c = entier(min, max);
  const fin = hasard([9, 9, 9, 5, 0, entier(0, 9)]);
  return Math.max(min, c - (c % 10) + fin);
}

/** Articles de courses, avec une fourchette de prix réaliste (en centimes). */
const ARTICLES = [
  ['Pain', 95, 320], ['Lait 1 L', 89, 159], ['Café', 299, 899], ['Fromage', 249, 899], ['Pâtes', 79, 249],
  ['Pommes 1 kg', 199, 399], ['Poulet', 599, 1299], ['Yaourts x8', 189, 449], ['Riz', 129, 349], ['Huile d\'olive', 499, 1199],
  ['Chocolat', 129, 399], ['Lessive', 599, 1499], ['Jus d\'orange', 159, 389], ['Tomates', 199, 449], ['Beurre', 199, 399],
  ['Œufs x12', 249, 499], ['Eau x6', 199, 449], ['Biscuits', 119, 329],
];

/** Ticket de caisse : 4 à 7 articles à additionner (0.54 : niveau 2, 8 à 12 articles, des doublons possibles). */
export function ticket(niveau = 1) {
  const n = niveau >= 2 ? entier(8, 12) : entier(4, 7);
  const articles = n <= ARTICLES.length ? [...ARTICLES].sort(() => alea() - 0.5).slice(0, n) : Array.from({ length: n }, () => hasard(ARTICLES));
  const cents = articles.map(([, min, max]) => prix(min, max));
  const total = cents.reduce((a, b) => a + b, 0);
  return {
    type: 'addsub', decimales: 2, euros: true, ticket: articles.map(([nom]) => nom), consigne: 'Ticket de caisse : quel est le total à payer (en €) ?',
    lignes: cents.map((c) => ({ op: '+', n: c / 100 })), echelles: cents, resultat: total / 100,
  };
}

/** Rendu de monnaie : total payé avec un billet, combien rendre ? */
export function monnaie() {
  const total = prix(120, 9850);
  const billets = [500, 1000, 2000, 5000, 10000].filter((b) => b > total);
  const paye = alea() < 0.75 ? billets[0] : billets[Math.min(1, billets.length - 1)];
  const rendu = paye - total;
  const palier = Math.ceil(total / 100) * 100;
  const etapes = palier === total || palier === paye ? `de ${euros(total)} à ${euros(paye)} : ${euros(rendu)} €`
    : `de ${euros(total)} à ${euros(palier)} il manque ${euros(palier - total)}, puis de ${euros(palier)} à ${euros(paye)} il manque ${euros(paye - palier)} : ${euros(rendu)} €`;
  return {
    type: 'quotidien', decimales: 2, euros: true, resultat: rendu / 100, unites: chiffres(total),
    texte: [`Total : ${euros(total)} €`, `Payé avec un billet de ${euros(paye)} €`, 'Combien rendre (en €) ?'],
    astuce: `Comme un commerçant, on complète : ${etapes}. Sur le soroban : posez ${euros(paye)}, retirez ${euros(total)} (des grands amis à chaque tige).`,
  };
}

const fmt = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
// 0.42 : un coefficient s'écrit en entier (0,125 ; 0,875 ; 1,055), jamais arrondi au centième.
const coef = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 4 });

/** Méthode de tête pour p % de x euros (et le calcul au soroban). */
function methode(p, x) {
  const dix = x / 10;
  const m = {
    10: `10 % = ${fmt(x)} ÷ 10 = ${fmt(dix)}`,
    5: `10 % = ${fmt(dix)}, et 5 % en est la moitié : ${fmt(dix / 2)}`,
    15: `10 % = ${fmt(dix)}, 5 % = la moitié (${fmt(dix / 2)}), et 15 % = les deux ensemble`,
    20: `10 % = ${fmt(dix)}, doublé`,
    25: `25 % = le quart : la moitié de la moitié de ${fmt(x)}`,
    50: `50 % = la moitié de ${fmt(x)}`,
    30: `10 % = ${fmt(dix)}, triplé`,
    75: `75 % = trois quarts : ${fmt(x)} moins son quart (${fmt(x / 4)})`,
    40: `10 % = ${fmt(dix)}, quadruplé`,
    60: `10 % = ${fmt(dix)}, sextuplé (ou la moitié plus 10 %)`,
    12.5: `12,5 % = le huitième : la moitié de la moitié de la moitié de ${fmt(x)}`,
  }[p];
  return `${m}. Au soroban : ${fmt(x)} × ${coef(p / 100)}.`;
}

/**
 * Pourcentages : p % d'un prix, prix après remise, ou prix TTC.
 * 0.54 (audit des exercices 0.51) : niveau 2, deux remises à la suite (on ne les additionne pas !) et le prix
 * hors taxes retrouvé à partir du TTC, arrondi au centime.
 */
export function pourcentage(niveau = 1) {
  if (niveau >= 2 && alea() < 0.6) {
    if (alea() < 0.5) {
      const [p1, p2] = [hasard([10, 20, 25, 30, 40, 50]), hasard([5, 10, 20])];
      const x = entier(8, 120) * 5;
      const c = Math.round(x * (100 - p1) * (100 - p2) / 100); // centimes
      return {
        type: 'quotidien', decimales: 2, euros: true, resultat: c / 100, unites: chiffres(x) + 2,
        texte: [`Prix affiché : ${x} €`, `Remise de ${fmt(p1)} %, puis ${fmt(p2)} % de plus sur le prix remisé`, 'Prix payé (en €) ?'],
        astuce: `Les remises ne s'additionnent pas : ${x} × ${coef((100 - p1) / 100)} = ${fmt(x * (100 - p1) / 100)}, puis × ${coef((100 - p2) / 100)} = ${fmt(c / 100)}. (${fmt(p1 + p2)} % d'un coup donnerait ${fmt(x * (100 - p1 - p2) / 100)} : faux.)`,
      };
    }
    const taux = hasard([20, 20, 10, 5.5]);
    const htC = entier(500, 40000);
    const ttc = Math.round(htC * (100 + taux) / 100) / 100;
    const ht = Math.round(ttc * 100 * 100 / (100 + taux)) / 100;
    return {
      type: 'quotidien', decimales: 2, euros: true, resultat: ht, unites: chiffres(Math.round(ttc)) + 3,
      texte: [`Prix TTC : ${fmt(ttc)} €`, `TVA de ${fmt(taux)} %`, 'Prix hors taxes (en €, au centime) ?'],
      astuce: `On ne retire pas ${fmt(taux)} % du TTC : on divise par ${coef((100 + taux) / 100)}. ${fmt(ttc)} ÷ ${coef((100 + taux) / 100)} = ${fmt(ht)} (arrondi au centime).`,
    };
  }
  const sorte = hasard(['part', 'part', 'remise', 'tva']);
  // 0.41 : plus de variété (459 énoncés distincts sur 5 000 avant) : bases non rondes, taux de 12,5,
  // 40 et 60 %, TVA à 10 % et 5,5 %.
  if (sorte === 'tva') {
    const taux = hasard([20, 20, 10, 5.5]);
    const ht = alea() < 0.5 ? entier(2, 60) * 5 : entier(120, 4800) / 10;
    const ttc = Math.round(ht * (100 + taux)) / 100;
    const tvaM = Math.round(ht * taux) / 100;
    return {
      type: 'quotidien', decimales: 2, euros: true, resultat: ttc, unites: chiffres(Math.round(ht)) + 2,
      texte: [`Prix hors taxes : ${fmt(ht)} €`, `TVA de ${fmt(taux)} %`, 'Prix TTC (en €) ?'],
      astuce: `${fmt(taux)} % de ${fmt(ht)} = ${fmt(tvaM)}, donc ${fmt(ht)} + ${fmt(tvaM)} = ${fmt(ttc)}. Ou en un calcul : ${fmt(ht)} × ${coef((100 + taux) / 100)}.`,
    };
  }
  const p = hasard([10, 20, 25, 50, 5, 15, 30, 75, 40, 60, 12.5]);
  const x = alea() < 0.5 ? entier(1, 25) * 20 : p === 12.5 ? entier(2, 60) * 8 : entier(12, 480);
  const part = (x * p) / 100;
  if (sorte === 'remise') {
    return {
      type: 'quotidien', decimales: 2, euros: true, resultat: x - part, unites: chiffres(x) + 1,
      texte: [`Prix affiché : ${x} €`, `Remise de ${fmt(p)} %`, 'Prix payé (en €) ?'],
      astuce: `La remise vaut ${fmt(p)} % de ${x} = ${fmt(part)} (${methode(p, x).split('. Au')[0]}), donc ${x} − ${fmt(part)} = ${fmt(x - part)}. Ou directement : ${x} × ${coef((100 - p) / 100)}.`,
    };
  }
  return {
    type: 'quotidien', decimales: 2, euros: true, resultat: part, unites: chiffres(x) + 1,
    texte: [`${fmt(p)} % de ${x} €`, 'Combien (en €) ?'],
    astuce: methode(p, x),
  };
}

/** Facture : 2 à 4 lignes « quantité × prix unitaire », puis le total (0.54 : niveau 2, 4 à 6 lignes, jusqu'à 12 pièces). */
export function facture(niveau = 1) {
  const lignes = Array.from({ length: niveau >= 2 ? entier(4, 6) : entier(2, 4) }, () => ({ q: niveau >= 2 ? entier(2, 12) : entier(2, 6), c: prix(50, 3000) }));
  const total = lignes.reduce((t, l) => t + l.q * l.c, 0);
  return {
    type: 'quotidien', decimales: 2, euros: true, resultat: total / 100, unites: lignes.length * 3,
    texte: ['Facture :', ...lignes.map((l) => `${l.q} × ${euros(l.c)} €`), 'Total (en €) ?'],
    astuce: `Chaque ligne est une multiplication : ${lignes.map((l) => `${l.q} × ${euros(l.c)} = ${euros(l.q * l.c)}`).join(' ; ')}. Au soroban, posez chaque produit à la suite du précédent : le total se fait tout seul.`,
  };
}

export const SORTES = {
  ticket: { titre: 'Ticket de caisse', generer: ticket },
  monnaie: { titre: 'Rendre la monnaie', generer: monnaie },
  pourcentage: { titre: 'Pourcentages, remises, TVA', generer: pourcentage },
  facture: { titre: 'Vérifier une facture', generer: facture },
  melange: { titre: 'Tout mélangé', generer: (niveau) => hasard([ticket, monnaie, pourcentage, facture])(niveau) },
};
