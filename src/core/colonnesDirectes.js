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
  // 0.54 (audit des exercices 0.51) : « Ajouter 1 à 4 » sur une seule tige n'a que quelques colonnes (le
  // résultat valait départ + 4 une fois sur deux) : une colonne sur deux se fait sur DEUX tiges, chacune avec
  // ses gestes directs (21 + 12 + 11), sans rien de nouveau à apprendre.
  if (sp.deuxTiges && alea() < 0.5) {
    const memes = toutes.filter((x) => x.lignes.length === s.lignes.length);
    const d = hasard(memes);
    const lignesD = s.lignes.map((l, i) => ({ op: l.op, n: d.lignes[i].n * 10 + l.n, motifs: [...d.lignes[i].motifs, ...l.motifs] }));
    if (d.lignes.every((l, i) => l.op === s.lignes[i].op) && d.u + s.u > 0) {
      return {
        type: 'addsub',
        lignes: [{ op: '+', n: d.u * 10 + s.u }, ...lignesD.map((l) => ({ op: l.op, n: l.n }))],
        resultat: d.resultat * 10 + s.resultat,
        motifs: lignesD.flatMap((l) => l.motifs),
        motifsLignes: [[], ...lignesD.map((l) => l.motifs)],
      };
    }
  }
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

/**
 * 0.50 (audit 0.47, D3) : leçons d'UN ami à un chiffre (« +4 et +3 », « −9 et −8 »…). Le générateur général,
 * ligne par ligne, ne posait le geste visé que sur 27 à 41 % des lignes (1,1 à 1,6 par colonne) : il
 * faut ramener la tige à une valeur où le geste est possible. Ici, on choisit d'abord les PLACES du geste
 * visé dans la colonne (deux fois sur trois, deux places ; parfois une ou trois), au hasard (pas de places
 * fixes), et le geste de chaque place ; puis une recherche en profondeur trouve une colonne qui les
 * respecte, les autres lignes en gestes directs. En entraînement du cours, les pièges du geste passent
 * devant (comme le générateur général, 0.44).
 */
const pasMemo = new Map();
function pas(v, op, n) {
  const cle = `${v}${op}${n}`;
  if (!pasMemo.has(cle)) {
    const w = op === '+' ? v + n : v - n;
    pasMemo.set(cle, w < 0 || w > 999 ? null : { v: w, motifs: analyserOperation(v, op, n, 4).motifs });
  }
  return pasMemo.get(cle);
}

/** Leçon concernée : un chiffre, une ou deux cibles d'amis, gestes permis = directs + cibles. */
export const leconAmiSimple = (sp) => sp.type === 'addsub' && !sp.mental && sp.chiffres === 1 && !sp.chiffresMax && !sp.directsCourts
  && (sp.cibles?.length ?? 0) >= 1 && sp.cibles.length <= 2 && sp.cibles.every((c) => !c.endsWith(':direct') && !c.startsWith('cascade'));

/**
 * @param {object} sp  la leçon (leconAmiSimple)
 * @param {object} memoire  mémoire de la leçon (champs ajoutés : formesAmi, gestesAmi, secondes)
 * @param {Object<string, number>} [poids]
 * @param {{ lignes?: number, pieges?: boolean, piege?: (op, c, d, regle) => boolean, analyser?: (cle) => object }} [o]
 * @returns {object|null}  null si aucune colonne n'a été trouvée (le générateur général prend le relais)
 */
export function genererColonneAmi(sp, memoire, poids = {}, o = {}) {
  const nbOps = Math.max(1, (o.lignes ?? sp.lignes) - 1);
  const ops = sp.ops ?? ['+', '-'];
  const cibles = sp.cibles;
  const permis = (ms) => ms.length > 0 && ms.every((m) => sp.autorises.has(m));
  const sens = cibles.every((c) => c.startsWith('+')) ? '+' : cibles.every((c) => c.startsWith('-')) ? '-' : null;
  memoire.formesAmi ??= [];
  memoire.gestesAmi ??= [];
  memoire.secondes ??= [];
  // Le nombre de places du geste visé, puis les places, puis le geste de chaque place.
  const r = alea();
  let k = nbOps >= 4 ? (r < 0.65 ? 2 : r < 0.85 ? 1 : 3) : nbOps >= 2 ? (r < 0.7 ? 2 : 1) : 1;
  const tirerGeste = () => {
    const w = cibles.map((c) => (poids[c] ?? 1) / (1 + memoire.gestesAmi.filter((g) => g === c).length));
    let x = alea() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < cibles.length; i++) { x -= w[i]; if (x <= 0) return cibles[i]; }
    return cibles.at(-1);
  };
  for (; k >= 1; k--) {
    for (let essai = 0; essai < 12; essai++) {
      const places = new Set();
      while (places.size < k) places.add(Math.floor(alea() * nbOps));
      const voulus = Array.from({ length: nbOps }, (_, i) => (places.has(i) ? tirerGeste() : null));
      // Départ à un chiffre ; à deux chiffres quand le geste en a besoin (un grand ami en soustraction
      // emprunte à la tige de gauche : il faut une dizaine).
      const emprunt = cibles.every((c) => c.startsWith('-') && c.endsWith(':grand'));
      const departs = emprunt ? Array.from({ length: 12 }, () => 10 + Math.floor(alea() * 90)) : [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => alea() - 0.5);
      for (const v0 of departs) {
        const lignes = [];
        const chercher = (v, i) => {
          if (i === nbOps) return true;
          const cands = [];
          for (const op of ops) {
            for (let n = 1; n <= 9; n++) {
              if (lignes.length ? lignes.at(-1).n === n : v0 === n) continue; // jamais deux fois le même nombre de suite
              // Pas d'aller-retour (+a −b +a −b), et, dans une leçon d'un seul sens, jamais deux lignes de
              // l'autre sens de suite (comme le générateur général, voir generateur.redondante, 0.40.7).
              const p2 = lignes.at(-2);
              const p3 = lignes.length >= 3 ? lignes.at(-3) : lignes.length === 2 ? { op: '+', n: v0 } : null;
              if (p2 && p3 && p2.n === n && p2.op === op && p3.n === lignes.at(-1).n && p3.op === lignes.at(-1).op) continue;
              if (sens && op !== sens && lignes.at(-1)?.op === op) continue;
              if (op === '+' && v + n > 99) continue;
              const t = pas(v, op, n);
              if (!t || !permis(t.motifs)) continue;
              const vise = t.motifs.filter((m) => cibles.includes(m));
              if (voulus[i] ? !vise.includes(voulus[i]) : vise.length) continue;
              // Pièges du cours en premier, puis le reste, au hasard ; la 2e ligne évite les récentes.
              let w = 1 + alea();
              if (voulus[i] && o.pieges && o.piege && o.analyser) { const a = o.analyser(voulus[i]); if (a.d !== null && o.piege(op, v % 10, a.d, a.regle)) w += 1.5; }
              if (i === 0 && memoire.secondes.includes(`${op}${n}`)) w -= 1;
              cands.push({ op, n, t, w });
            }
          }
          cands.sort((a, b) => b.w - a.w);
          for (const c of cands) {
            lignes.push({ op: c.op, n: c.n, motifs: c.t.motifs });
            if (chercher(c.t.v, i + 1)) return true;
            lignes.pop();
          }
          return false;
        };
        if (!chercher(v0, 0)) continue;
        const forme = `${v0}|${lignes.map((l) => `${l.op}${l.n}`).join(',')}`;
        if (memoire.formesAmi.includes(forme)) continue;
        memoire.formesAmi.push(forme);
        if (memoire.formesAmi.length > 20) memoire.formesAmi.shift();
        memoire.secondes.push(`${lignes[0].op}${lignes[0].n}`);
        if (memoire.secondes.length > 4) memoire.secondes.shift();
        for (const g of voulus) if (g) { memoire.gestesAmi.push(g); if (memoire.gestesAmi.length > 6) memoire.gestesAmi.shift(); }
        const resultat = lignes.reduce((x, l) => (l.op === '+' ? x + l.n : x - l.n), v0);
        return {
          type: 'addsub',
          lignes: [{ op: '+', n: v0 }, ...lignes.map((l) => ({ op: l.op, n: l.n }))],
          resultat,
          motifs: lignes.flatMap((l) => l.motifs),
          motifsLignes: [[], ...lignes.map((l) => l.motifs)],
        };
      }
    }
  }
  return null;
}
