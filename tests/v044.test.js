import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUS_PALIERS, genererExercice } from '../src/core/curriculum.js';
import { allureDepart, allureApres, lectureVoix, debitPour } from '../src/core/voixLecon.js';
import { chiffreUnites, calculUnites, estimation, passeControles, proposerResultat } from '../src/core/controles.js';
import { estPiege, piegesLigne, avecCasLimites, casLimitesActifs, cleDe, analyserOperation } from '../src/core/generateur.js';
import { analyserMotif } from '../src/core/motifs.js';
import { PREREQUIS } from '../src/core/parcours.js';

const sp = (id) => SOUS_PALIERS.find((s) => s.id === id);

test('0.44 : allure de la voix : un peu devant l\'élève, plafond à l\'or, plancher à son allure', () => {
  assert.equal(allureDepart(null, 1.0, { argent: 3, or: 0.8 }), 0.95, '5 % plus vite que l\'allure habituelle');
  assert.equal(allureDepart(0.9, 1.0, { or: 0.8 }), 0.95, 'reprise de l\'allure gardée, 5 % plus lente');
  assert.equal(allureDepart(null, 1.0, { or: 1.5 }), 1, 'déjà plus vite que l\'or : on reste à l\'allure habituelle');
  let s = 1.0;
  for (let k = 0; k < 30; k++) s = allureApres(s, true, { habituelle: 1.0, or: 0.8 });
  assert.equal(s, 0.8, 'jamais plus vite que l\'or');
  assert.equal(allureApres(0.85, false, { habituelle: 1, or: 0.8, erreursSuite: 1 }), 0.92, 'une erreur : 8 % moins vite');
  assert.equal(allureApres(0.85, false, { habituelle: 1, or: 0.8, erreursSuite: 2 }), 1, 'deux erreurs : retour à l\'allure habituelle');
  assert.equal(allureApres(0.99, false, { habituelle: 1, or: 0.8, erreursSuite: 1 }), 1, 'jamais plus lent que l\'allure habituelle');
  const plan = lectureVoix([{ op: '+', n: 1234 }, { op: '-', n: 56 }], 0.9);
  assert.match(plan[1].texte, /^moins /);
  assert.equal(plan[0].ms, 3900);
  assert.ok(debitPour(0.5) > debitPour(2.5));
});

test('0.44 : contrôles rapides (見直し) : unités et ordre de grandeur', () => {
  const lignes = [{ op: '+', n: 47 }, { op: '+', n: 38 }, { op: '-', n: 25 }, { op: '+', n: 61 }];
  assert.equal(chiffreUnites(lignes), 1);
  assert.equal(calculUnites(lignes), '7 + 8 − 5 + 1 = 11');
  assert.equal(estimation([{ op: '+', n: 472 }, { op: '+', n: 385 }, { op: '-', n: 251 }, { op: '+', n: 618 }]), 1200);
  assert.ok(passeControles(lignes, 121).ok);
  assert.ok(!passeControles(lignes, 124).ok, 'unités fausses');
  assert.ok(!passeControles(lignes, 1121).ok, 'ordre de grandeur faux');
  // Un résultat proposé faux l'est toujours d'une façon que les contrôles attrapent.
  let faux = 0;
  for (let k = 0; k < 400; k++) {
    const p = proposerResultat(lignes, 121);
    if (!p.juste) { faux += 1; assert.ok(!passeControles(lignes, p.propose).ok, JSON.stringify(p)); } else assert.equal(p.propose, 121);
  }
  assert.ok(faux > 120 && faux < 280, `${faux} faux sur 400`);
});

test('0.44 : la leçon « Vérifier vite » : à lire, après la révision générale, hors des prérequis d\'examen', () => {
  const l = sp('p5-v');
  assert.ok(l && l.type === 'theorie' && l.quiz.length >= 4);
  assert.equal(l.ordre, sp('p5-5').ordre + 1);
  assert.ok(!PREREQUIS[10].includes('p5-v'));
});

test('0.44 : les pièges, famille par famille', () => {
  const p = (op, c, d) => { const k = cleDe(op, c, d); return estPiege(op, c, d, analyserMotif(k).regle); };
  assert.ok(p('+', 4, 1) && p('-', 5, 1), '+1 sur 4, −1 sur 5');
  assert.ok([1, 2, 3, 4].every((c) => p('+', c, 4)), '+4 sur 1 à 4');
  assert.ok(!p('+', 3, 2), '+2 petit ami : pas un piège de la liste');
  assert.ok([5, 6, 7, 8, 9].every((c) => p('+', c, 5)) && [0, 1, 2, 3, 4].every((c) => p('-', c, 5)), '±5 grand ami');
  assert.ok(p('+', 9, 1) && p('-', 0, 1), '+1 sur 9, −1 sur 0');
  assert.ok(p('+', 4, 6) && p('+', 3, 7) && p('+', 2, 8) && p('+', 1, 9), '+6 à +9 sous 5');
  assert.ok(!p('+', 7, 8) && !p('+', 9, 9), '+8 sur 7, +9 sur 9 : grand ami ordinaire');
  assert.ok(p('-', 5, 6) && p('-', 6, 7) && p('-', 7, 8) && p('-', 8, 9) && !p('-', 2, 8), 'miroir : −6 à −9 à partir de 5');
  assert.ok(p('+', 6, 8) && p('+', 5, 8), 'combinés : tous');
  assert.ok(!p('+', 1, 3), 'direct : jamais');
  // Pièges sur la tige de gauche et doubles pièges.
  const n = (v, op, x) => piegesLigne(v, op, x, analyserOperation(v, op, x, 8).motifs);
  assert.equal(n(46, '+', 7), 2, 'combiné + retenue sur un 4');
  assert.equal(n(53, '-', 7), 2, 'combiné + emprunt sur un 5');
  assert.equal(n(93, '+', 8), 2, '+8 sous 5 + retenue sur un 9 (cascade)');
  assert.equal(n(102, '-', 4), 1, 'emprunt sur un 0 (cascade) ; −4 sur 2 n\'est pas de la liste');
  assert.equal(n(45, '+', 6), 2, 'double piège');
  assert.equal(n(7, '+', 5), 1);
  assert.equal(n(23, '+', 4), 1, '3 + 4 : +4 petit ami (+5 −1), un piège de la liste');
  assert.equal(n(21, '+', 23), 0, 'gestes directs, pas de retenue');
});

test('0.44 : surpondération pendant l\'entraînement des cours seulement', () => {
  assert.equal(casLimitesActifs(), false);
  assert.equal(avecCasLimites(() => casLimitesActifs()), true);
  assert.equal(casLimitesActifs(), false, 'rétabli après');
  const part = (ctx) => {
    let l = 0; let pg = 0;
    for (let k = 0; k < 150; k++) {
      const ex = genererExercice(sp('p4-5'), {}, ctx);
      let v = ex.lignes[0].n;
      ex.lignes.slice(1).forEach((x, j) => { l += 1; if (piegesLigne(v, x.op, x.n, ex.motifsLignes[j + 1])) pg += 1; v = x.op === '+' ? v + x.n : v - x.n; });
    }
    return pg / l;
  };
  const avec = part({ pieges: true });
  const sans = part({});
  assert.ok(avec > sans + 0.04, `cours ${Math.round(avec * 100)} % ; ailleurs ${Math.round(sans * 100)} %`);
});

test('0.44.1 : les cas qui piègent, expliqués dans chaque leçon avec un exemple juste et possible dans la leçon', async () => {
  const { PIEGES_LECON } = await import('../src/core/piegesCours.js');
  const num = (s) => Number(s.replace(/\s/g, ''));
  for (const id of ['p2-1', 'p2-2', 'p2-5', 'p3-1', 'p3-2', 'p3-3', 'p4-1', 'p4-2', 'p4-3', 'p5-1', 'p5-2', 'p5-4', 'p5-5']) assert.ok(PIEGES_LECON[id]?.length, id);
  for (const [id, cas] of Object.entries(PIEGES_LECON)) {
    const l = sp(id);
    assert.ok(l && l.type === 'addsub', id);
    const vus = new Set();
    for (let k = 0; k < 300; k++) genererExercice(l, {}, { pieges: true }).motifsLignes.forEach((m) => (m ?? []).forEach((x) => vus.add(x)));
    for (const c of cas) {
      for (const m of c.texte.matchAll(/(\d[\d ]*?) ([+−]) (\d[\d ]*?) = (\d[\d ]*\d|\d)/g)) {
        assert.equal(m[2] === '+' ? num(m[1]) + num(m[3]) : num(m[1]) - num(m[3]), num(m[4]), `${id} : ${m[0]}`);
      }
      if (!c.demo) continue;
      const { depart, op, n } = c.demo;
      const an = analyserOperation(depart, op, n, 8);
      assert.ok(piegesLigne(depart, op, n, an.motifs) >= 1, `${id} : ${depart} ${op} ${n} est un piège`);
      assert.deepEqual(an.motifs.filter((x) => !x.includes('direct') && !vus.has(x)), [], `${id} : ${depart} ${op} ${n} possible dans la leçon`);
    }
  }
});
