/**
 * Tranches du marathon ruban (ui/marathon.js) : une longue colonne, par tranches de T lignes, sans remettre
 * le soroban à zéro. 0.58 (audit 0.57) : la génération sort de l'interface, pour être testée sans écran
 * (tests/invariants), et suit les règles communes :
 *  - gestes permis : core/permis.js (une cascade n'existe pas sans grands amis, ni à 1 chiffre) ;
 *  - un geste seul : tranches par rôles (core/colonneGeste.js : le geste, un piège, des gestes directs),
 *    comme les planches et le lièvre ; le générateur ligne à ligne reste le repli ;
 *  - coincé : on relâche les cibles, jamais les acquis (repliPermis), et le repli est compté.
 */

import { genererColonneVariee, genererTerme, creerMemoire, ErreurGeneration, redondante, ligneDizainesDeblocage } from './generateur.js';
import { genererColonneGeste, creerMemoirePlanche, gesteTravaillable, combinesDe } from './colonneGeste.js';
import { repliPermis } from './permis.js';
import { famille } from './motifs.js';
import { alea } from './hasard.js';

const DIRECTS = new Set(famille('direct'));
export const TRANCHE = 5;

/**
 * @param {object} o
 * @param {{ autorises: Set|null, cibles: string[] }} o.contraintes
 * @param {number} o.chiffres
 * @param {number} [o.chiffresMax]
 * @param {number} [o.tranche]
 * @param {boolean} [o.zeros]
 * @param {boolean} [o.cascade]
 * @param {Set<string>} o.acquis              motifsAppris de l'élève
 * @param {(cibles) => object} [o.poids]      poids adaptatifs des cibles
 * @returns {{ chiffres: number, suivante(valeur: number, premiere: boolean): {lignes, motifs, resultat, depart}, replis: () => number }}
 */
export function creerTranchesMarathon(o) {
  // 0.64.2 : plusieurs gestes (+5 et +8 grands amis) : leurs cas combinés déjà appris (16 + 8) s'y ajoutent.
  // Un geste seul : c'est le piège de la colonne (colonneGeste.js).
  const combines = o.contraintes.cibles?.length > 1 ? combinesDe(o.contraintes.cibles, o.acquis ?? new Set()) : [];
  const c = combines.length
    ? { ...o.contraintes, cibles: [...o.contraintes.cibles, ...combines], autorises: o.contraintes.autorises && new Set([...o.contraintes.autorises, ...combines]) }
    : o.contraintes;
  // Une cascade ne se forme pas à 1 chiffre.
  const cascades = c.cibles?.length && c.cibles.every((x) => String(x).startsWith('cascade'));
  const chiffres = cascades ? Math.max(2, o.chiffres) : o.chiffres;
  const T = o.tranche ?? TRANCHE;
  const acquis = o.acquis ?? new Set();
  const poidsDe = o.poids ?? (() => ({}));
  const repli = repliPermis(acquis, c.cibles ?? []);
  const gesteSeul = c.cibles?.length === 1 && gesteTravaillable(c.cibles[0]) && !(o.chiffresMax > chiffres) && !o.cascade && !o.zeros;
  const ch = () => (o.chiffresMax > chiffres ? chiffres + Math.floor(alea() * (o.chiffresMax - chiffres + 1)) : chiffres);
  const tiges = (v) => Math.max(String(Math.abs(v)).length, o.chiffresMax ?? chiffres) + 2;
  const extra = (v) => ({ nbTiges: tiges(v), zeros: !!o.zeros });
  const memoire = creerMemoire(6);
  const vus = {};
  let replis = 0;
  let precedente = null;
  let tranchesGeste = 0;
  const cible = (t) => t.motifs.some((m) => c.cibles.includes(m));

  // Anti-répétition : une tranche ne doit pas reproduire les précédentes, ni leur sous-total.
  const recents = { signatures: [], resultats: [] };
  const signature = (lignes) => lignes.map((l) => `${l.op}${l.n}`).join(',');
  const nouvelle = (t) => !recents.signatures.includes(signature(t.lignes)) && !recents.resultats.includes(t.resultat);
  const retenir = (t) => {
    recents.signatures.push(signature(t.lignes));
    recents.resultats.push(t.resultat);
    if (recents.signatures.length > 3) recents.signatures.shift();
    if (recents.resultats.length > 3) recents.resultats.shift();
    t.motifs.forEach((m) => { vus[m] = (vus[m] ?? 0) + 1; });
    precedente = t;
    return t;
  };

  /** Tige au-dessus des lignes bloquée : une ligne de dizaines la débloque (generateur.ligneDizainesDeblocage). */
  const ligneDeblocage = (v, precedents) => (o.chiffresMax > chiffres || o.cascade ? null
    : ligneDizainesDeblocage(v, precedents, { chiffres, cibles: c.cibles, autorises: c.autorises, nbTiges: tiges(v) + 1 }));

  /** Le geste visé est-il réellement faisable depuis v (une ligne qui le contient) ? */
  function vise(v) {
    for (let k = 0; k < 2; k++) {
      try { if (cible(genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: c.cibles }))) return true; } catch (e) { if (!(e instanceof ErreurGeneration)) throw e; }
    }
    return false;
  }

  /**
   * 0.58 (audit 0.57 axe 2) : le geste visé n'est plus faisable (cascade : aucun zéro à traverser ; le total a
   * dérivé) : une ligne PERMISE qui ramène le soroban là où il l'est. Avant, le marathon de cascades n'en
   * contenait plus aucune après la 2e tranche.
   */
  function preparation(v, precedents) {
    for (let k = 0; k < 24; k++) {
      let t;
      try { t = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: null, precedents }); } catch (e) { if (!(e instanceof ErreurGeneration)) throw e; continue; }
      if (t.resultat >= 0 && !redondante(precedents, t) && vise(t.resultat)) return t;
    }
    return null;
  }

  /** Une ligne du geste visé ; coincé : une ligne avec les acquis (jamais au-delà). */
  function ligne(v, precedents = [], sansGeste = 0) {
    const deblocage = ligneDeblocage(v, precedents);
    if (deblocage) return deblocage;
    // Deux lignes de suite sans le geste : on vérifie qu'il est encore faisable, sinon on prépare.
    if (sansGeste >= 2 && !vise(v)) { const p = preparation(v, precedents); if (p) return p; }
    const poids = poidsDe(c.cibles);
    const poidsLigne = Object.fromEntries(c.cibles.map((k) => [k, (poids[k] ?? 1) / (1 + (vus[k] ?? 0) % 6) ** 2]));
    let t;
    try {
      t = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: c.cibles, poids: poidsLigne, precedents });
    } catch (e) {
      if (!(e instanceof ErreurGeneration)) throw e;
      replis += 1;
      let r = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: repli, cibles: null, precedents });
      for (let k = 0; k < 6 && redondante(precedents, r); k++) r = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: repli, cibles: null, precedents });
      return r;
    }
    // Ligne redondante (même nombre, ping-pong) : d'autres essais, puis avec les acquis (0.58 : avant, tout geste).
    for (let k = 0; k < 8 && redondante(precedents, t); k++) {
      try {
        const autre = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: k < 6 ? c.autorises : repli, cibles: c.cibles, viser: false, poids: poidsLigne, precedents });
        if (!redondante(precedents, autre)) t = autre;
      } catch (e) {
        if (!(e instanceof ErreurGeneration)) throw e;
      }
    }
    return t;
  }

  /** Le geste visé peut-il partir de cette valeur ? */
  function possible(v) {
    try { genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: c.cibles }); return true; } catch (e) {
      if (!(e instanceof ErreurGeneration)) throw e;
      return false;
    }
  }

  /** Tranche ligne à ligne à partir de v0 ; `relance` : 1re ligne directe qui déplace le soroban. */
  function construire(v0, relance) {
    const lignes = [];
    const motifs = [];
    let v = v0;
    if (relance) {
      for (let k = 0; k < 30; k++) {
        const t = genererTerme(v0, { ...extra(v0), chiffres: ch(), autorises: DIRECTS, cibles: null });
        if (t.resultat === v0 || !possible(t.resultat)) continue;
        lignes.push({ op: t.op, n: t.n, relance: true });
        motifs.push(...t.motifs);
        v = t.resultat;
        break;
      }
    }
    const avant = precedente?.lignes?.at(-1);
    let sansGeste = 0;
    while (lignes.length < T) {
      const t = ligne(v, [{ op: '+', n: v0 }, ...(avant && !lignes.length ? [avant] : []), ...lignes], sansGeste);
      sansGeste = cible(t) ? 0 : sansGeste + 1;
      lignes.push(t.deblocage ? { op: t.op, n: t.n, deblocage: true } : { op: t.op, n: t.n });
      motifs.push(...t.motifs);
      v = t.resultat;
    }
    return { lignes, motifs, resultat: v, depart: v0 };
  }

  /** Tranche par rôles (geste seul) à partir de v0 (null : soroban à zéro) ; null si impossible. */
  function parRoles(v0) {
    // Le geste 2 et 3 fois en alternance : la moitié des lignes, comme les planches sur un geste (3 trop
    // contraint depuis cette valeur : on retente à 2). Mémoire neuve à chaque tranche : celle d'une planche
    // (même résultat au plus deux fois…) bloquait une tranche sur deux, le total d'un marathon revenant
    // forcément sur les mêmes valeurs ; l'anti-répétition du marathon (3 dernières tranches) suffit.
    const voulu = T >= 5 ? 2 + (tranchesGeste % 2) : null;
    for (const nGeste of voulu === 3 ? [3, 2] : [voulu]) {
      try {
        const col = genererColonneGeste({ cible: c.cibles[0], mode: 'seul', chiffres, lignes: v0 === null ? T : T + 1, appris: acquis, depart: v0, nGeste }, creerMemoirePlanche());
        tranchesGeste += 1;
        const debut = v0 === null ? 0 : 1;
        return { lignes: col.lignes.slice(debut).map((l) => ({ op: l.op, n: l.n })), motifs: col.motifsLignes.slice(debut).flat(), resultat: col.resultat, depart: v0 ?? 0 };
      } catch (e) {
        if (!(e instanceof ErreurGeneration)) throw e;
      }
    }
    return null;
  }

  return {
    chiffres,
    replis: () => replis,
    /** La tranche suivante ; `premiere` : soroban à zéro. Lève ErreurGeneration si rien ne se forme. */
    suivante(valeur, premiere) {
      if (premiere) {
        const r = gesteSeul ? parRoles(null) : null;
        if (r) return retenir(r);
        const col = genererColonneVariee({ chiffres, lignes: T, zeros: !!o.zeros, autorises: c.autorises, cibles: c.cibles, poids: poidsDe(c.cibles) }, memoire);
        return retenir({ lignes: col.lignes, motifs: col.motifs, resultat: col.resultat, depart: 0 });
      }
      let t = null;
      for (let essai = 0; essai < 32; essai++) {
        t = (gesteSeul && essai < 12 ? parRoles(valeur) : null) ?? construire(valeur, gesteSeul ? essai >= 16 : essai >= 8);
        if (nouvelle(t)) break;
      }
      return retenir(t);
    },
  };
}
