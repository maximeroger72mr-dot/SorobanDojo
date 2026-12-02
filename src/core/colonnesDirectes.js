/**
 * 0.48 : colonnes des toutes premières leçons (« Ajouter 1 à 4 », « Retirer 1 à 4 »).
 *
 * Sur une seule tige, avec les seuls gestes +1 à +4 (et −1 à −4), les colonnes possibles sont très peu
 * nombreuses : le générateur général, qui marche ligne par ligne, ne posait JAMAIS +4 en p1-1 (il faut
 * une tige vide, après quoi plus aucune addition n'est possible : 0 sur 5 000 colonnes), mettait « +1 »
 * en 2e ligne dans 87 à 99 % des colonnes et ne produisait que 7 formes (audit 0.47).
 *
 * Ici, on ÉNUMÈRE toutes les suites possibles sur la tige des unités, on choisit d'abord le geste à
 * travailler (à parts égales, corrigées par les poids adaptatifs et par ce qui vient d'être vu), puis
 * une colonne qui le contient, la plus longue possible, en évitant les formes récentes. Le premier
 * nombre (posé, leçon « Lire et poser un nombre ») a une ou deux tiges : seule celle des unités bouge.
 * Fonctions pures (le hasard mis à part).
 */

import { analyserOperation } from './generateur.js';
import { alea } from './hasard.js';

const hasard = (xs) => xs[Math.floor(alea() * xs.length)];

/** Toutes les suites d'opérations (1 à `ops` lignes) sur une tige de valeur u, gestes permis seulement. */
function suites(autorises, opsPermises, maxOps) {
  const res = [];
  const pas = (u, op, n) => {
    if (!opsPermises.includes(op)) return null;
    const v = op === '+' ? u + n : u - n;
    if (v < 0 || v > 9) return null;
    const motifs = analyserOperation(u, op, n, 2).motifs;
    return motifs.length && motifs.every((m) => autorises.has(m)) ? { op, n, v, motifs } : null;
  };
  const etendre = (u0, u, lignes) => {
    if (lignes.length) res.push({ u: u0, lignes, resultat: u });
    if (lignes.length >= maxOps) return;
    for (const op of ['+', '-']) {
      for (let n = 1; n <= 9; n++) {
        const t = pas(u, op, n);
        if (!t) continue;
        const prec = lignes.at(-1);
        // Jamais deux fois le même nombre de suite (+1 +1, ou +2 −2 qui défait la ligne d'avant).
        if (prec && prec.n === n) continue;
        etendre(u0, t.v, [...lignes, t]);
      }
    }
  };
  for (let u = 0; u <= 9; u++) etendre(u, u, []);
  return res;
}

const cache = new Map();

/**
 * @param {object} sp  sous-palier (cibles, autorises, ops, lignes)
 * @param {object} memoire  mémoire de la leçon (champs ajoutés : formes, gestes)
 * @param {Object<string, number>} [poids]  poids adaptatifs des gestes
 * @param {number} [lignes]  nombre de lignes, premier nombre compris (phase de la leçon)
 */
export function genererColonneDirecte(sp, memoire, poids = {}, lignes = sp.lignes) {
  const maxOps = Math.max(1, lignes - 1);
  const ops = sp.ops ?? ['+', '-'];
  const cle = `${sp.id}|${maxOps}`;
  if (!cache.has(cle)) cache.set(cle, suites(sp.autorises, ops, maxOps));
  const toutes = cache.get(cle);
  memoire.formes ??= [];
  memoire.gestes ??= [];
  // Le geste à travailler : le moins vu récemment, pondéré par les poids adaptatifs.
  const cibles = sp.cibles.filter((c) => toutes.some((s) => s.lignes.some((l) => l.motifs.includes(c))));
  const w = cibles.map((c) => (poids[c] ?? 1) / (1 + memoire.gestes.filter((g) => g === c).length));
  let x = alea() * w.reduce((a, b) => a + b, 0);
  let cible = cibles.at(-1);
  for (let i = 0; i < cibles.length; i++) { x -= w[i]; if (x <= 0) { cible = cibles[i]; break; } }
  // La colonne : la plus longue qui contient ce geste, hors des formes vues récemment.
  const avec = toutes.filter((s) => s.lignes.some((l) => l.motifs.includes(cible)));
  const long = Math.max(...avec.map((s) => s.lignes.length));
  const forme = (s) => `${s.u}|${s.lignes.map((l) => `${l.op}${l.n}`).join(',')}`;
  // Une colonne qui revient à son départ (+2 −1 −1) se répond sans calculer : seulement faute d'autre.
  const toutesPleines = avec.filter((s) => s.lignes.length === long);
  const pleines = toutesPleines.some((s) => s.resultat !== s.u) ? toutesPleines.filter((s) => s.resultat !== s.u) : toutesPleines;
  const neuves = pleines.filter((s) => !memoire.formes.includes(forme(s)));
  const s = hasard(neuves.length ? neuves : pleines);
  memoire.formes.push(forme(s));
  if (memoire.formes.length > 12) memoire.formes.shift();
  memoire.gestes.push(cible);
  if (memoire.gestes.length > 2 * sp.cibles.length) memoire.gestes.shift();
  // Le premier nombre : la tige des unités, et une fois sur deux une dizaine devant (jamais 0 seul).
  const dizaine = s.u === 0 || alea() < 0.5 ? 1 + Math.floor(alea() * 9) : 0;
  const pose = dizaine * 10 + s.u;
  return {
    type: 'addsub',
    lignes: [{ op: '+', n: pose }, ...s.lignes.map((l) => ({ op: l.op, n: l.n }))],
    resultat: dizaine * 10 + s.resultat,
    motifs: s.lignes.flatMap((l) => l.motifs),
    motifsLignes: [[], ...s.lignes.map((l) => l.motifs)],
  };
}
