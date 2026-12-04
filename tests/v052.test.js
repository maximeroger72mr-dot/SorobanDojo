// 0.52 : corrections de l'audit des exercices 0.51 (voir SPECS.md, 0.52.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avecGraine } from '../src/core/hasard.js';
import { SOUS_PALIERS, genererExercice } from '../src/core/curriculum.js';
import { SORTES } from '../src/core/quotidien.js';
import { genererColonneDecimale } from '../src/core/multiplication.js';
import { localiserErreur, erreurIdentifiee, diagnostiquer } from '../src/core/diagnostic.js';
import { PALIERS_DICTEE, PALIERS_DICTEE_SOROBAN, PALIERS_DICTEE_051, PALIERS_DICTEE_SOROBAN_051, palierMigre, palierFinSerie, dicteeApresReponse } from '../src/core/dicteeAnzan.js';
import { migrerPaliersDictee } from '../src/core/progression.js';
import { catalogueDrills, validationsDrill, chiffresDrill } from '../src/core/drills.js';
import { drillOuvert, drillValide } from '../src/core/parcours.js';
import { tirerDivisionReflexe, dureeEclairSuivante, dureeEclairDepart } from '../src/core/sprints.js';
import { apresLecture, apresDetection, LECTURE } from '../src/core/minaoshi.js';

test('0.52 : une réponse fausse sur une colonne décimale ne plante plus (pd, ticket, planche « Décimaux »)', () => {
  const sources = [
    ...SOUS_PALIERS.filter((s) => /^pd-/.test(s.id)).map((s) => () => genererExercice(s, {}, {})),
    ...Object.values(SORTES).map((x) => x.generer),
    () => genererColonneDecimale(5, 4, 2),
  ];
  avecGraine(5, () => {
    for (const gen of sources) {
      for (let i = 0; i < 60; i++) {
        const ex = gen();
        const r = typeof ex.resultat === 'number' ? ex.resultat : 0;
        for (const rep of [r + 1, Math.round((r + 0.01) * 100) / 100, r + 10, r + 5]) {
          assert.doesNotThrow(() => { localiserErreur(ex, rep); erreurIdentifiee(ex, rep); diagnostiquer(ex, rep); });
        }
      }
    }
  });
  // Et la localisation marche sur les lignes sans la virgule : 12,5 + 3,7 = 16,2 ; une retenue oubliée.
  const ex = { type: 'addsub', decimales: 1, lignes: [{ op: '+', n: 12.5 }, { op: '+', n: 3.7 }], echelles: [125, 37], resultat: 16.2 };
  assert.deepEqual(localiserErreur(ex, 15.2), localiserErreur({ type: 'addsub', lignes: [{ op: '+', n: 125 }, { op: '+', n: 37 }], resultat: 162 }, 152));
});

test('0.52 : dictées : jamais plus de nombres et plus vite d\'un même pas ; palier gardé migré', () => {
  for (const liste of [PALIERS_DICTEE, PALIERS_DICTEE_SOROBAN]) {
    for (let i = 1; i < liste.length; i++) {
      const [a, b] = [liste[i - 1], liste[i]];
      if (a.chiffres !== b.chiffres) continue;
      const plusVite = b.debit > a.debit || b.pause < a.pause;
      assert.ok(!(b.nombres > a.nombres && plusVite), `palier ${i} : ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
      assert.ok(b.debit / a.debit <= 1.2, `palier ${i} : débit ×${(b.debit / a.debit).toFixed(2)}`);
    }
  }
  // 0.51 : « 10 nombres à 2 chiffres, voix normale, 0,6 s » (indice 7 sur soroban) : même palier en 0.52.
  const d = { reglages: { palierDicteeSoroban: 7, palierDictee: 5 } };
  migrerPaliersDictee(d);
  assert.deepEqual(PALIERS_DICTEE_SOROBAN[d.reglages.palierDicteeSoroban], PALIERS_DICTEE_SOROBAN_051[7]);
  assert.deepEqual(PALIERS_DICTEE[d.reglages.palierDictee], PALIERS_DICTEE_051[5]);
  migrerPaliersDictee(d);
  assert.equal(d.correctifs.filter((c) => c === 'dictee-0.52').length, 1);
  for (const [ancienne, nouvelle] of [[PALIERS_DICTEE_051, PALIERS_DICTEE], [PALIERS_DICTEE_SOROBAN_051, PALIERS_DICTEE_SOROBAN]]) {
    for (const p of ancienne) {
      const n = nouvelle[palierMigre(p, nouvelle)];
      assert.ok(n.chiffres === p.chiffres && n.nombres <= p.nombres && n.debit <= p.debit && n.pause >= p.pause, JSON.stringify(p));
    }
  }
});

test('0.52 : dictée : la voix revient au débit du palier après deux justes ; on ne monte qu\'au débit du palier', () => {
  const base = { debit: 1, pause: 0.6 };
  let e = dicteeApresReponse({ ...base }, false, base);
  e = dicteeApresReponse(e, true, base);
  assert.equal(e.debit, 0.9);
  e = dicteeApresReponse(e, true, base);
  assert.deepEqual([e.debit, e.pause], [1, 0.6]);
  assert.equal(palierFinSerie(3, 4, 5, 10, false, true), 3, '4 sur 5 mais fini voix ralentie : on reste');
  assert.equal(palierFinSerie(3, 4, 5, 10, false, false), 4);
  assert.equal(palierFinSerie(3, 1, 5, 10, false, true), 2, 'la descente, elle, s\'applique');
});

test('0.52 : vitesses automatiques réglées vers 80 % de réussite', () => {
  // Équilibre p : p × ln(accélération) + (1 − p) × ln(ralentissement) = 0.
  const equilibre = (acc, ral) => Math.log(ral) / (Math.log(ral) - Math.log(acc));
  assert.ok(equilibre(0.98, 1.1) > 0.8, 'flash anzan');
  assert.ok(equilibre(0.95 ** (1 / 3), 1 / 0.9) > 0.8, 'lièvre');
  assert.ok(equilibre(LECTURE.accelere, LECTURE.ralentit) > 0.75, 'lecture éclair de la vérification');
  assert.ok(equilibre(0.9 ** (1 / 3), 1.2) > 0.8, 'lecture éclair des jeux');
  assert.equal(apresDetection(10, true), 9.5);
  assert.equal(apresDetection(10, false), 12);
  const d = dureeEclairDepart(5);
  assert.equal(dureeEclairSuivante(d, 5, true, 2), d);
  assert.ok(apresLecture({ duree: 1000, chiffres: 4 }, true).duree === 930);
});

test('0.52 : drills : le tour des petits amis ne ferme plus la chaîne ; grands amis ouverts par la leçon', () => {
  const cat = catalogueDrills();
  const tour = cat.find((x) => x.id === 'tour-petits');
  assert.ok(tour.defi);
  assert.equal(validationsDrill(tour), 1);
  assert.equal(validationsDrill(cat.find((x) => x.id === 'r-4')), 2);
  for (const x of cat) assert.equal(validationsDrill(x), chiffresDrill(x) > 150 ? 1 : 2);
  const appris = Object.fromEntries(SOUS_PALIERS.filter((s) => /^p[1-4]-/.test(s.id)).map((s) => [s.id, { valide: '2026-11-01', reps: 20, justes: 20, hist: [] }]));
  const d = { paliers: appris, drills: { 'pendule-2-1': { validations: 2 } }, reglages: {} };
  assert.ok(drillOuvert(d, cat.find((x) => x.id === '123-2')), 'ouvert par la leçon des grands amis');
  const sansPendule = { ...d, drills: {} };
  assert.ok(drillOuvert(sansPendule, cat.find((x) => x.id === '123-2')), 'sans attendre la chaîne des petits amis');
  assert.ok(!drillOuvert(sansPendule, cat.find((x) => x.id === '123-3')), 'la suite des grands amis reste une chaîne');
  assert.ok(drillValide({ drills: { 'suite-100-a': { validations: 1 } } }, 'suite-100-a'));
});

test('0.52 : division réflexe : la table à l\'envers', () => {
  avecGraine(3, () => {
    let q = null;
    for (let i = 0; i < 500; i++) {
      const n = tirerDivisionReflexe(q);
      assert.equal(n.b * n.attendu, n.produit);
      assert.ok(n.texte.includes(String(n.produit)));
      assert.ok(!(q && q.b === n.b && q.q === n.q));
      q = n;
    }
  });
});
