// 0.50 : vérification plus progressive, divisions au compte officiel, densité du geste visé, coût des
// gestes, équivalences de kyū honnêtes (voir SPECS.md, 0.50.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avecGraine } from '../src/core/hasard.js';
import { sousPalier, genererExercice } from '../src/core/curriculum.js';
import { GRADES, genererSujet, chiffresEcrits } from '../src/core/epreuves.js';
import { leconAmiSimple } from '../src/core/colonnesDirectes.js';
import { estimerCouts, resumerColonne, ajouterColonne, COLONNES_GARDEES } from '../src/core/coutGestes.js';
import { equivalenceKyuAuFormat } from '../src/core/allure.js';
import { NIVEAUX } from '../src/core/maitrise.js';
import { dedoublerVerifications } from '../src/core/progression.js';
import { apresLecture, departVerification, tigesLecture, allureColonnes, chronoFeuille, bilanFeuille, LECTURE, VERSION_VERIFICATION } from '../src/core/minaoshi.js';
import { expliquerControles } from '../src/core/controles.js';

test('0.50 : lecture éclair progressive (3 chiffres, 2 s ; recul après 2 erreurs ; soroban à la taille du nombre)', () => {
  const d = departVerification([]);
  assert.deepEqual(d.lecture, { duree: LECTURE.dureeDepart, chiffres: 3, suite: 0, fautes: 0 });
  assert.equal(d.secondes, 20);
  assert.equal(tigesLecture(3), 6);
  assert.equal(tigesLecture(10), 13);
  let e = d.lecture;
  for (let i = 0; i < 3; i++) e = apresLecture(e, true);
  assert.equal(e.chiffres, 3, 'pas de chiffre de plus tant que l\'affichage dépasse 1,2 s');
  for (let i = 0; i < 5; i++) e = apresLecture(e, true);
  assert.equal(e.chiffres, 4, '3 justes de suite à 1,2 s au plus : un chiffre de plus');
  e = apresLecture(apresLecture(e, false), false);
  assert.equal(e.chiffres, 3, 'deux erreurs de suite : un chiffre de moins');
  // Le niveau de la 0.49 (trop dur) n'est pas repris ; une lecture ratée repart un cran plus bas.
  assert.equal(departVerification([{ lecture: { niveau: { duree: 2500, chiffres: 6 } } }]).lecture.chiffres, 3);
  const v2 = { v: VERSION_VERIFICATION, lecture: { justes: 4, total: 10, niveau: { duree: 900, chiffres: 6 } }, detection: { secondes: 9 } };
  assert.deepEqual(departVerification([v2]).lecture, { duree: 1300, chiffres: 5, suite: 0, fautes: 0 });
  assert.equal(departVerification([v2]).secondes, 9);
});

test('0.50 : juste ou faux : les deux contrôles expliqués pas à pas', () => {
  const lignes = [{ op: '+', n: 34 }, { op: '+', n: 42 }, { op: '-', n: 51 }, { op: '+', n: 31 }, { op: '-', n: 55 }];
  // Résultat : 1. Proposé 101 : les unités collent, l'ordre de grandeur non.
  const x = expliquerControles(lignes, 101);
  assert.equal(x.unites.calcul, '4 + 2 − 1 + 1 − 5 = 1');
  assert.equal(x.unites.finit, 1);
  assert.equal(x.unites.ok, true);
  assert.equal(x.grandeur.arrondis, '30 + 40 − 50 + 30 − 60');
  assert.equal(x.grandeur.ok, false, '101 est loin de −10 ± 13');
  assert.equal(x.ok, false);
  assert.equal(expliquerControles(lignes, 1).ok, true);
  assert.equal(expliquerControles(lignes, 4).unites.ok, false);
});

test('0.50 : mini-feuille : un seul chrono à l\'allure de l\'élève, jugement « bonne » ou « fausse »', () => {
  const d = { mesures: [{ partie: 'colonnes', source: 'entrainement', format: '6x2', t: 1.4 }, { partie: 'colonnes', source: 'entrainement', format: '6x2', t: 1.2 }, { partie: 'colonnes', source: 'entrainement', format: '10x5', t: 3 }] };
  assert.equal(allureColonnes(d, { lignes: 6, chiffres: 2 }), 1.3, 'colonnes du même genre');
  assert.equal(allureColonnes({}, { lignes: 6, chiffres: 2 }), 2.2);
  const cols = [{ lignes: [{ n: 12 }, { n: 34 }, { n: 5 }] }];
  assert.equal(chronoFeuille(cols, 2), Math.round(5 * 2 * 1.25 + 10));
  const b = bilanFeuille([
    { attendu: 10, premiere: 11, finale: 11, jugement: 'fausse' }, // détectée
    { attendu: 20, premiere: 21, finale: 20, jugement: null }, // corrigée : détectée
    { attendu: 30, premiere: 31, finale: 31, jugement: null }, // non jugée : manquée
    { attendu: 40, premiere: 40, finale: 40, jugement: 'fausse' }, // fausse alerte
    { attendu: 50, premiere: 50, finale: 51, jugement: 'bonne' }, // cassée
  ]);
  assert.deepEqual(b, { total: 5, faussesAuDepart: 3, detectees: 2, manquees: 1, invisibles: 0, faussesAlertes: 1, corrigees: 1, cassees: 1, justesALaFin: 2, nonJugees: 2 });
});

test('0.50 : une séance de vérification enregistrée deux fois (0.49) : le doublon est retiré, une fois', () => {
  const v = { date: '2026-12-02', lecture: { justes: 3 }, detection: { justes: 4 } };
  const s = (dureeMs) => ({ date: '2026-12-02', module: 'minaoshi', mode: 'seance', total: 27, justes: 11, dureeMs });
  const d = { verifications: [v, { ...v }], sessions: [{ date: '2026-12-02', module: 'lecons' }, s(500000), s(509000)] };
  dedoublerVerifications(d);
  assert.equal(d.verifications.length, 1);
  assert.deepEqual(d.sessions.filter((x) => x.module === 'minaoshi').map((x) => x.dureeMs), [500000]);
  assert.equal(d.sessions.length, 2);
  dedoublerVerifications(d);
  assert.equal(d.correctifs.filter((c) => c === 'verif-0.50').length, 1);
});

test('0.50 : divisions à virgule : diviseur et quotient au compte officiel (法商合わせて)', () => {
  // Sujet modèle officiel du 2e kyū : 8 chiffres à chaque fois.
  for (const [b, q] of [[0.0817, 471.9], [0.291, 19.327], [43.28, 580.3], [0.78462, 0.962], [9516, 304.6], [0.0625, 9072]]) assert.equal(chiffresEcrits(b) + chiffresEcrits(q), 8, `${b} et ${q}`);
  avecGraine(12, () => {
    for (const g of GRADES.filter((x) => x.div?.decimales != null)) {
      for (let k = 0; k < 30; k++) {
        for (const p of genererSujet(g).sections.find((s) => s.cle === 'div').problemes) {
          assert.equal(chiffresEcrits(p.b) + chiffresEcrits(p.resultat), g.div.total, `${g.id} : ${p.a} ÷ ${p.b} = ${p.resultat}`);
        }
      }
    }
  });
});

test('0.50 : leçons d\'un ami à un chiffre : le geste visé plus souvent, sans places fixes', () => {
  for (const id of ['p2-1', 'p3-1', 'p3-2', 'p4-1', 'p4-2']) {
    const sp = sousPalier(id);
    assert.ok(leconAmiSimple(sp), id);
    let vises = 0;
    const places = Array(4).fill(0);
    avecGraine(31, () => {
      for (let i = 0; i < 400; i++) {
        const ex = genererExercice(sp, {}, { pieges: true });
        assert.equal(ex.lignes.reduce((v, l) => (l.op === '+' ? v + l.n : v - l.n), 0), ex.resultat);
        let v = 0;
        for (const l of ex.lignes) { v += l.op === '+' ? l.n : -l.n; assert.ok(v >= 0); }
        ex.motifsLignes.forEach((ms, k) => { if (k && ms.some((m) => sp.cibles.includes(m))) { vises += 1; places[k - 1] += 1; } });
        for (const ms of ex.motifsLignes) for (const m of ms) assert.ok(sp.autorises.has(m), `${id} : ${m}`);
      }
    });
    assert.ok(vises / 400 >= 1.6, `${id} : ${(vises / 400).toFixed(2)} gestes visés par colonne`);
    assert.ok(Math.min(...places) / Math.max(...places) > 0.4, `${id} : places ${places}`);
  }
});

test('0.50 : coût estimé de chaque famille de gestes', () => {
  const L = [];
  let a = 7;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 120; i++) {
    const motifs = [...Array(Math.floor(r() * 3)).fill('+2:petit'), ...Array(Math.floor(r() * 3)).fill('-7:grand'), '+1:direct'];
    const c = 5 + Math.floor(r() * 10);
    ajouterColonne(L, resumerColonne(motifs, c, c * 1.1 + motifs.filter((m) => m.endsWith('petit')).length * 0.6 + motifs.filter((m) => m.endsWith('grand')).length * 1.2));
  }
  const e = estimerCouts(L);
  assert.equal(e.parChiffre, 1.1);
  assert.equal(e.surcouts.petit, 0.6);
  assert.equal(e.surcouts.grand, 1.2);
  assert.equal(e.surcouts.mixte, null, 'famille jamais vue : pas d\'estimation');
  assert.equal(estimerCouts(L.slice(0, 10)), null);
  for (let i = 0; i < 400; i++) ajouterColonne(L, L[0]);
  assert.equal(L.length, COLONNES_GARDEES);
});

test('0.50 : le kyū d\'une médaille n\'est dit que sur des colonnes à son format', () => {
  const or = NIVEAUX.find((n) => n.id === 'confirme');
  const courte = { type: 'addsub', lignes: Array.from({ length: 5 }, () => ({ op: '+', n: 12 })) };
  const longue = { type: 'addsub', lignes: Array.from({ length: 10 }, () => ({ op: '+', n: 12345 })) };
  assert.equal(equivalenceKyuAuFormat(or, [courte]), null);
  assert.equal(equivalenceKyuAuFormat(or, [longue])?.id, '4');
});
