import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUS_PALIERS, genererExercice } from '../src/core/curriculum.js';
import { analyserOperation } from '../src/core/generateur.js';

/** Motifs de chaque ligne d'une colonne, recalculés indépendamment. */
function motifsLignes(col) {
  const res = [];
  let v = col.lignes[0].n;
  for (const l of col.lignes.slice(1)) {
    const a = analyserOperation(v, l.op, l.n, 12);
    res.push(a.motifs);
    v = a.resultat;
  }
  return res;
}

test('chaque sous-palier génère des exercices stricts ; ses démos sont valides', () => {
  for (const sp of SOUS_PALIERS) {
    if (sp.type === 'theorie') { assert.ok(sp.sections.length >= 4); continue; }
    for (let i = 0; i < 25; i++) {
      const ex = genererExercice(sp);
      if (sp.type === 'placement') { assert.ok(Number.isInteger(ex.rang) && ex.rang < ex.nbTiges, sp.id); continue; }
      if (ex.type === 'table') { assert.equal(ex.attendu, String(ex.a * ex.b).padStart(2, '0')); continue; }
      if (ex.negatif) {
        assert.ok(ex.resultat < 0 && ex.resultat > -(10 ** sp.chiffres), `${sp.id} ${ex.resultat}`);
        assert.equal(ex.lignes.reduce((v, l) => (l.op === '+' ? v + l.n : v - l.n), 0), ex.resultat);
        continue;
      }
      if (ex.type === 'lire') { assert.equal(ex.resultat, ex.n); assert.ok(ex.n >= 0 && ex.n < 1000); continue; }
      if (ex.type === 'poser') { assert.equal(ex.resultat, Number(String(ex.n).at(-1 - ex.tige))); assert.ok(ex.n >= 10 && ex.n < 1000); continue; }
      if (ex.type === 'complement') { assert.equal(ex.a + ex.resultat, sp.cible); assert.ok(ex.a >= 1 && ex.resultat >= 1); continue; }
      if (ex.type === 'photo' || ex.type === 'tenir') {
        assert.equal(ex.resultat, ex.n);
        assert.ok(String(ex.n).length <= sp.chiffres && ex.n >= 1, `${sp.id} ${ex.n}`);
        continue;
      }
      // Anzan à 1 chiffre : la colonne commence par un seul chiffre.
      // 0.40.12 : sauf grands amis en soustraction (p4-a) : aucun geste visé possible depuis 1 à 9.
      if (sp.type === 'anzan' && sp.chiffres === 1 && !sp.cibles.every((c) => /^-\d:grand$/.test(c))) assert.ok(ex.lignes[0].n <= 9, `${sp.id} départ ${ex.lignes[0].n}`);
      if (ex.echelles) {
        const somme = ex.lignes.reduce((v, l, k) => v + (l.op === '+' ? ex.echelles[k] : -ex.echelles[k]), 0);
        assert.equal(somme / 10 ** ex.decimales, ex.resultat, sp.id);
        continue;
      }
      if (ex.virgules) {
        // Tolérance : une demi-unité du rang d'arrondi (millième, ou unité pour les montants).
        const tol = 0.5 * 10 ** -(ex.arrondi ? ex.decimales : 3) + 1e-9;
        if (ex.type === 'mul') assert.ok(Math.abs(ex.a * ex.b - ex.resultat) <= tol, `${sp.id} ${ex.a}×${ex.b}`);
        else assert.ok(Math.abs(ex.a / ex.b - ex.resultat) <= tol, `${sp.id} ${ex.a}÷${ex.b}`);
        continue;
      }
      if (sp.zeros && ex.type === 'mul') assert.ok(/0/.test(`${ex.a}${ex.b}`), sp.id);
      if (sp.zeros && ex.type === 'div') assert.match(String(ex.resultat), /\d0\d/, sp.id);
      if (sp.type === 'mul') { assert.equal(ex.a * ex.b, ex.resultat); continue; }
      if (sp.type === 'div') { assert.equal(ex.b * ex.resultat, ex.a); continue; }
      // Une ligne de plus est permise pour varier le résultat (anti-répétition).
      // 0.48 : les deux premières leçons (une tige) raccourcissent la colonne quand le geste tiré l'exige
      // (+4 sur une tige vide : plus aucune addition possible ensuite).
      if (sp.directsCourts) assert.ok(ex.lignes.length >= 2 && ex.lignes.length <= sp.lignes, sp.id);
      else assert.ok(ex.lignes.length === sp.lignes || ex.lignes.length === sp.lignes + 1, sp.id);
      const lignes = motifsLignes(ex);
      for (const m of lignes) assert.ok(m.every((x) => sp.autorises.has(x)), `${sp.id} : ${m}`);
      if (sp.zeros) assert.ok(ex.lignes.slice(1).every((l) => String(l.n).slice(1).includes('0')), `${sp.id} zéros`);
      assert.ok(lignes.flat().some((m) => sp.cibles.includes(m)), sp.id);
    }
    if (sp.type === 'addsub') {
      for (const d of sp.demos) {
        const a = analyserOperation(d.depart, d.op, d.n, 14); // assez de tiges pour les colonnes à 10 chiffres
        assert.ok(a && a.motifs.every((m) => sp.autorises.has(m)), `${sp.id} démo ${d.depart}${d.op}${d.n} : ${a?.motifs}`);
      }
    }
  }
});

test('hors révisions, un sous-palier n\'autorise que les gestes directs et ses cibles', () => {
  const sp = SOUS_PALIERS.find((s) => s.id === 'p2-1');
  assert.deepEqual([...sp.autorises].filter((m) => !m.endsWith(':direct')).sort(), ['+3:petit', '+4:petit']);
});

import { imageAnzan, imageChaine, chaineAnzan, sousPalier, PALIERS } from '../src/core/curriculum.js';
import { diagnostiquerPhoto } from '../src/core/diagnostic.js';

test('anzan : piste parallèle qui suit le soroban, chaîne qui s\'allonge, image qui s\'estompe', () => {
  const mentales = SOUS_PALIERS.filter((s) => s.mental);
  assert.ok(mentales.length >= 10);
  // Chaque leçon d'anzan suit une leçon soroban existante, et n'a pas de geste qu'elle n'a pas vu.
  for (const s of mentales) assert.ok(s.apres && !sousPalier(s.apres).mental, s.id);
  assert.ok(!sousPalier('p2-a').autorises.has('+9:grand'));
  assert.ok(sousPalier('p3-a').autorises.has('+9:grand'));
  // L'image : nette, estompée, légère, puis absente ; jamais pour une leçon sans image.
  const sp = sousPalier('p1-a');
  assert.deepEqual([0, 8, 16, 24].map((j) => imageAnzan(sp, j).opacite), [0.45, 0.3, 0.15, 0]);
  assert.equal(imageAnzan({ image: false }, 0).opacite, 0);
  // 0.59 : la chaîne par paliers, plus rapide : 5 calculs par longueur, 4 justes dont 2 sans image ou presque ;
  // une erreur isolée ne fait pas redescendre, deux sur quatre oui ; anti-yoyo : vers une longueur déjà ratée,
  // l'ancienne preuve (6 calculs, 5 justes, 3 sans image).
  const c = chaineAnzan({ id: 'test-chaine', lignes: 4, image: true });
  assert.equal(c.lignes, 2);
  [1, 1, 1, 1].forEach(() => c.noter(true, 0));
  assert.equal(c.lignes, 2, '4 réussites ne suffisent pas');
  c.noter(true, 0);
  assert.equal(c.lignes, 3, '5 justes sans image : on monte');
  assert.equal(c.stable, 2);
  assert.equal(c.reprise, 3, '0.56.4 : montée sans erreur : on reprendra à 3');
  c.noter(true, 0.45); c.noter(false, 0.45);
  assert.equal(c.reprise, 2, 'une erreur à cette longueur : on reprendra à la longueur bien tenue');
  assert.equal(c.lignes, 3, 'une erreur isolée : on reste');
  c.noter(false, 0.45);
  assert.equal(c.lignes, 2, 'deux erreurs sur quatre : on redescend');
  for (let k = 0; k < 5; k++) c.noter(true, 0);
  assert.equal(c.lignes, 2, 'anti-yoyo : vers 3, déjà ratée, 5 calculs ne suffisent plus');
  c.noter(true, 0);
  assert.equal(c.lignes, 3, '6 justes sans image : on remonte');
  const d2 = chaineAnzan({ id: 'test-image', lignes: 5, image: true });
  for (let k = 0; k < 6; k++) d2.noter(true, 0.3);
  assert.equal(d2.lignes, 2, 'justes, mais toutes avec l\'image : on reste');
  for (let k = 0; k < 2; k++) d2.noter(true, 0.15);
  assert.equal(d2.lignes, 3);
  assert.equal(imageChaine({ image: true }, d2.justesLongueur).opacite, 0.45, 'nouvelle longueur : l\'image revient');
  assert.deepEqual([0, 1, 2, 3].map((j) => imageChaine({ image: true }, j).opacite), [0.45, 0.3, 0.15, 0], '0.59 : plus d\'image dès le 4e juste');
  // 0.59 : départ d'une nouvelle leçon : la longueur tenue dans la précédente, moins 1.
  assert.equal(chaineAnzan({ id: 'test-precedente', lignes: 5 }, null, null, { precedente: 5 }).lignes, 4);
  // Reprise : la dernière longueur bien tenue.
  assert.equal(chaineAnzan({ id: 'test-reprise', lignes: 5 }, 4).lignes, 4);
  assert.equal(chaineAnzan({ id: 'test-reprise2', lignes: 5 }, 2).lignes, 2);
  // genererExercice respecte la chaîne et l'image demandées ; sans contexte : chaîne complète, sans image.
  const ex = genererExercice(sp, {}, { lignes: 2, image: 0.5 });
  assert.ok(ex.lignes.length <= 3 && ex.flash.image === 0.5);
  const test = genererExercice(sp);
  assert.ok(test.lignes.length >= sp.lignes && test.flash.image === 0);
  // Le palier anzan est bien marqué comme piste parallèle.
  assert.ok(PALIERS.find((p) => p.id === 'pa').mental);
});

test('photo du soroban : diagnostic par tige (céleste ou terrestres)', () => {
  assert.deepEqual(diagnostiquerPhoto({ n: 7, resultat: 7 }, 7), []);
  assert.match(diagnostiquerPhoto({ n: 7, resultat: 7 }, 2)[0], /céleste/);
  assert.match(diagnostiquerPhoto({ n: 8, resultat: 8 }, 7)[0], /terrestre/);
  const d = diagnostiquerPhoto({ n: 36, resultat: 36 }, 86);
  assert.equal(d.length, 1);
  assert.match(d[0], /dizaines.*céleste/);
});

test('mini-test équilibré : chaque geste de la leçon y est posé (révision générale comprise)', async () => {
  const { fluxEquilibre, TEST } = await import('../src/core/curriculum.js');
  const { mulberry32 } = await import('../src/core/hasard.js');
  const normal = Math.random;
  Math.random = mulberry32(31);
  try {
    for (const id of ['p1-1', 'p4-5', 'p5-5', 'p8-t1']) {
      const sp = SOUS_PALIERS.find((s) => s.id === id);
      const n = sp.testNombre ?? TEST.exercices;
      for (let t = 0; t < 5; t++) {
        const suivant = fluxEquilibre(sp, n);
        const vus = new Set();
        for (let i = 0; i < n; i++) suivant().motifs.forEach((m) => vus.add(m));
        assert.deepEqual(sp.cibles.filter((c) => !vus.has(c)), [], `${id} : gestes absents du mini-test`);
      }
    }
  } finally { Math.random = normal; }
});
