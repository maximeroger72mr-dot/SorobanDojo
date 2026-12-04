/**
 * 0.44 : contrôles rapides d'une colonne (見直し, mi-naoshi), sans la refaire :
 *  - les unités : la somme des chiffres des unités, avec leurs signes, finit par le même chiffre que
 *    le résultat (attrape une ligne oubliée, un geste raté sur les unités) ;
 *  - l'ordre de grandeur : les nombres arrondis à leur premier chiffre donnent le début du résultat
 *    (attrape une retenue perdue, une tige décalée).
 * Et le jeu « Juste ou faux ? » : une colonne, un résultat proposé, juste une fois sur deux ; quand il
 * est faux, il l'est d'une façon que ces contrôles détectent.
 */

import { alea as aleaCommun } from './hasard.js';

const signe = (l) => (l.op === '-' ? -1 : 1);

/** Chiffre des unités que doit avoir le résultat d'une colonne. */
export function chiffreUnites(lignes) {
  const s = lignes.reduce((t, l) => t + signe(l) * (Math.abs(l.n) % 10), 0);
  return ((s % 10) + 10) % 10;
}
/** La somme des unités, écrite comme on la fait de tête (« 7 + 8 − 5 + 1 = 11 »). */
export function calculUnites(lignes) {
  const termes = lignes.map((l, i) => `${i === 0 ? '' : l.op === '-' ? ' − ' : ' + '}${Math.abs(l.n) % 10}`).join('');
  return `${termes} = ${lignes.reduce((t, l) => t + signe(l) * (Math.abs(l.n) % 10), 0)}`;
}

/** Arrondi d'un nombre à son premier chiffre (472 → 500, 38 → 40). */
const arrondiPremier = (n) => { const p = 10 ** (String(Math.abs(n)).length - 1); return Math.round(n / p) * p; };
/** Ordre de grandeur d'une colonne : la somme des nombres arrondis à leur premier chiffre. */
export const estimation = (lignes) => lignes.reduce((t, l) => t + signe(l) * arrondiPremier(Math.abs(l.n)), 0);

/** Le résultat proposé passe-t-il les deux contrôles ? */
export function passeControles(lignes, propose) {
  const unites = ((Math.abs(propose) % 10) === chiffreUnites(lignes) && propose >= 0) || (propose < 0 && (10 - (Math.abs(propose) % 10)) % 10 === chiffreUnites(lignes));
  const e = estimation(lignes);
  const ecartMax = lignes.reduce((t, l) => t + Math.abs(Math.abs(l.n) - arrondiPremier(Math.abs(l.n))), 0);
  return { unites, grandeur: Math.abs(propose - e) <= ecartMax, ok: unites && Math.abs(propose - e) <= ecartMax };
}

/**
 * 0.50 : les deux contrôles, expliqués pas à pas (pour l'élève) : la somme des unités et le chiffre attendu,
 * l'ordre de grandeur et l'écart toléré, et le verdict de chacun.
 */
export function expliquerControles(lignes, propose) {
  const c = passeControles(lignes, propose);
  const e = estimation(lignes);
  const finit = chiffreUnites(lignes);
  return {
    unites: { calcul: calculUnites(lignes), finit, finitPropose: ((Math.abs(propose) % 10) + 10) % 10, ok: c.unites },
    grandeur: { estimation: e, arrondis: lignes.map((l, i) => `${i === 0 ? '' : l.op === '-' ? ' − ' : ' + '}${arrondiPremier(Math.abs(l.n))}`).join(''), ok: c.grandeur },
    ok: c.ok,
  };
}

/**
 * Résultat à proposer pour une colonne : juste une fois sur deux ; sinon faux d'une façon que les
 * contrôles rapides attrapent : chiffre des unités raté, ligne oubliée (qui ne finit pas par 0), ou
 * premier chiffre décalé (une retenue perdue sur la tige la plus haute).
 * @returns {{ propose: number, juste: boolean, defaut: null|'unites'|'ligne'|'grandeur' }}
 */
export function proposerResultat(lignes, resultat, alea = aleaCommun, { invisibles = 0 } = {}) {
  if (alea() < 0.5) return { propose: resultat, juste: true, defaut: null };
  // 0.53 (audit des exercices 0.51) : une part de fautes INVISIBLES aux deux contrôles (une tige du milieu
  // fausse de 1 ou de 5) : la faute la plus courante au soroban, que ni les unités ni l'ordre de grandeur ne
  // voient (72 % des cas). Montrées pour apprendre que « contrôles passés » ne veut pas dire « juste ».
  if (invisibles && alea() < invisibles) {
    const tiges = String(Math.abs(resultat)).length;
    for (let essai = 0; tiges >= 3 && essai < 20; essai++) {
      const k = 1 + Math.floor(alea() * (tiges - 2));
      const p = resultat + (alea() < 0.5 ? -1 : 1) * (alea() < 0.7 ? 1 : 5) * 10 ** k;
      if (p > 0 && p !== resultat && passeControles(lignes, p).ok) return { propose: p, juste: false, defaut: 'invisible' };
    }
  }
  const choix = [];
  const oubliables = lignes.slice(1).filter((l) => Math.abs(l.n) % 10 !== 0);
  if (oubliables.length) choix.push('ligne');
  choix.push('unites', 'grandeur');
  for (let essai = 0; essai < 20; essai++) {
    const defaut = choix[Math.floor(alea() * choix.length)];
    let p;
    if (defaut === 'unites') p = resultat + (alea() < 0.5 ? -1 : 1) * (1 + Math.floor(alea() * 4));
    else if (defaut === 'ligne') { const l = oubliables[Math.floor(alea() * oubliables.length)]; p = resultat - signe(l) * l.n; }
    else { const puiss = 10 ** Math.max(1, String(Math.abs(resultat)).length - 1); p = resultat + (alea() < 0.5 && resultat - puiss > 0 ? -puiss : puiss); }
    if (p >= 0 && p !== resultat && !passeControles(lignes, p).ok) return { propose: p, juste: false, defaut };
  }
  return { propose: resultat, juste: true, defaut: null };
}
