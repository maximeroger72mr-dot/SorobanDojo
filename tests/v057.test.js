import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// Lundi 14 décembre 2026.
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-14T10:00:00').getTime() });
globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };

const p = await import('../src/core/progression.js');
await p.chargerProgression();
const { SOUS_PALIERS } = await import('../src/core/curriculum.js');
const { evaluerTestTables, apresTestTables, suiviTestTables, serieTestTables, TEST_TABLES } = await import('../src/core/testTables.js');
const { produitsARetravailler, cleProduit } = await import('../src/core/tables.js');

/** 36 réponses : `faux` fausses, `lents` justes mais en 3 s, le reste juste en 1,2 s. */
const reponses = (faux = 0, lents = 0) => serieTestTables().map((ex, i) => ({ a: ex.a, b: ex.b, juste: i >= faux, t: i >= faux && i < faux + lents ? 3 : 1.2 }));

test('0.57 : le test : les 36 produits de base, chacun une fois', () => {
  const s = serieTestTables();
  assert.equal(s.length, 36);
  assert.equal(new Set(s.map((x) => cleProduit(x.a, x.b))).size, 36);
  assert.ok(s.every((x) => x.a >= 2 && x.b >= 2));
});

test('0.57, 0.64.3 : réussi avec 2 faux et 5 lents au plus, comptés à part', () => {
  assert.ok(evaluerTestTables(reponses(1, 1)).reussi);
  assert.ok(evaluerTestTables(reponses(2, 5)).reussi);
  assert.ok(!evaluerTestTables(reponses(3, 0)).reussi);
  assert.ok(!evaluerTestTables(reponses(0, 6)).reussi);
  const r = evaluerTestTables(reponses(1, 1));
  assert.equal(r.rapides, 34);
  assert.equal(r.justes, 35);
  assert.equal(r.lents, 1);
});

test('0.57 : le rythme : 1 semaine, 2 réussites → 1 mois, contrôle réussi → encore 1 mois (0.65) ; un échec → 1 semaine', () => {
  const d = { paliers: { 'p6-a': { valide: '2026-12-01' } }, tables: {} };
  assert.equal(suiviTestTables({ paliers: {} }, '2026-12-14'), null, 'pas avant la leçon des tables');
  assert.equal(suiviTestTables(d, '2026-12-05').prochain, '2026-12-08', 'premier test une semaine après p6-a');
  assert.ok(suiviTestTables(d, '2026-12-08').du);
  const ok = evaluerTestTables(reponses());
  const ko = evaluerTestTables(reponses(3));
  d.testTables = apresTestTables(d, ok, '2026-12-08');
  assert.deepEqual([d.testTables.etape, d.testTables.reussites, d.testTables.prochain], ['hebdo', 1, '2026-12-15']);
  d.testTables = apresTestTables(d, ok, '2026-12-15');
  assert.deepEqual([d.testTables.etape, d.testTables.prochain], ['mois', '2027-01-14']);
  // Un échec au contrôle à un mois : retour à la semaine, compteur à 0.
  const enMois = structuredClone(d.testTables);
  d.testTables = apresTestTables(d, ko, '2027-01-14');
  assert.deepEqual([d.testTables.etape, d.testTables.reussites, d.testTables.prochain], ['hebdo', 0, '2027-01-21']);
  // Un échec après une seule réussite : idem.
  d.testTables = apresTestTables(d, ok, '2027-01-21');
  d.testTables = apresTestTables(d, ko, '2027-01-28');
  assert.deepEqual([d.testTables.etape, d.testTables.reussites], ['hebdo', 0]);
  // Contrôle à un mois réussi : encore un mois plus tard (0.65 : le suivi ne s'arrête plus).
  d.testTables = { ...enMois, historique: d.testTables.historique };
  d.testTables = apresTestTables(d, ok, '2027-01-14');
  assert.deepEqual([d.testTables.etape, d.testTables.prochain], ['mois', '2027-02-13']);
  assert.deepEqual([suiviTestTables(d, '2027-02-12').du, suiviTestTables(d, '2027-02-13').du], [false, true]);
  assert.ok(d.testTables.historique.length >= 4);
});

test('0.57 : reprise : après un contrôle réussi, 2 fautes sur le même produit relancent le test hebdomadaire', () => {
  const d = { paliers: { 'p6-a': { valide: '2026-11-01' } }, tables: { '7x8': { essais: 10, erreurs: 1, hist: [] }, '6x7': { essais: 10, erreurs: 0, hist: [] } } };
  d.testTables = { etape: 'mois', reussites: 2, prochain: '2026-12-01', historique: [] };
  d.testTables = apresTestTables(d, evaluerTestTables(reponses()), '2026-12-01');
  assert.deepEqual([d.testTables.etape, d.testTables.prochain], ['mois', '2026-12-31']);
  d.tables['7x8'].erreurs += 1; d.tables['6x7'].erreurs += 1;
  assert.ok(!suiviTestTables(d, '2026-12-10').du, 'une faute sur chacun : rien');
  d.tables['7x8'].erreurs += 1;
  assert.ok(!suiviTestTables(d, '2026-12-10').du, '2 fautes anciennes, justes depuis : rien');
  d.tables['7x8'].hist = [{ ok: 0, t: 1 }, { ok: 1, t: 1 }, { ok: 0, t: 1 }];
  const s = suiviTestTables(d, '2026-12-10');
  assert.ok(s.du && s.actif && s.reprise, '2 fautes sur 7 × 8 : le test reprend');
  d.testTables = apresTestTables(d, evaluerTestTables(reponses()), '2026-12-10');
  assert.deepEqual([d.testTables.etape, d.testTables.reussites, d.testTables.prochain], ['hebdo', 1, '2026-12-17']);
});

test('0.57 : un produit lent une seule fois (au test) ne part pas à retravailler ; lent deux fois, oui', () => {
  const stats = { '7x8': { hist: [{ ok: 1, t: 1.4 }, { ok: 1, t: 1.6 }, { ok: 1, t: 3.1, test: 1 }] }, '6x9': { hist: [{ ok: 1, t: 3.1, test: 1 }] } };
  assert.ok(!produitsARetravailler(stats).includes('7x8'));
  assert.ok(!produitsARetravailler(stats).includes('6x9'), 'seul essai : le test, lent : pas encore');
  stats['7x8'].hist.push({ ok: 1, t: 2.9 });
  stats['7x8'].hist.push({ ok: 1, t: 3 });
  assert.ok(produitsARetravailler(stats).includes('7x8'), 'redevenu lent ensuite');
  // Hors test (diagnostic, exercices), un temps lent compte comme avant.
  assert.ok(produitsARetravailler({ '4x7': { hist: [{ ok: 1, t: 3.2 }] } }).includes('4x7'));
});

test('0.57 : enregistré : faux → « à retenir », temps dans les statistiques, suivi avancé', async () => {
  const d = p.progression();
  d.paliers['p6-a'] = { valide: '2026-12-01' };
  const rep = reponses(1, 1);
  const faux = cleProduit(rep[0].a, rep[0].b);
  const { resultat, suivi } = await p.enregistrerTestTables(rep, '2026-12-08');
  assert.ok(resultat.reussi);
  assert.equal(suivi.reussites, 1);
  assert.ok(!d.memoTables[faux], '0.64.3 : une erreur isolée au test : pas à retenir');
  await p.enregistrerTestTables(rep, '2026-12-15');
  assert.ok(d.memoTables[faux] && !d.memoTables[faux].retenu, 'la même erreur deux fois : à retenir');
  assert.ok(Object.values(d.tables).every((f) => f.hist.at(-1).test === 1));
});

test('0.57 : le jour du test, il remplace l\'étape « Tables » de la séance, sans l\'allonger', async () => {
  const { plan } = await import('../src/modules/seance.js');
  const d = p.progression();
  const fin = SOUS_PALIERS.find((s) => s.id === 'p6-a').ordre;
  for (const s of SOUS_PALIERS.filter((x) => !x.mental && x.ordre <= fin)) d.paliers[s.id] = { valide: '2026-11-01', hist: [] };
  d.tables = {};
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) d.tables[cleProduit(a, b)] = { essais: 3, erreurs: 0, hist: [{ ok: 1, t: 1.2 }, { ok: 1, t: 1.3 }, { ok: 1, t: 1.1 }] };
  for (const c of ['6x7', '7x8', '6x8']) d.tables[c].hist = [{ ok: 1, t: 3 }, { ok: 1, t: 3.2 }, { ok: 1, t: 2.9 }];
  d.memoTables = {};
  d.reglages.objectifMinutes = 25;
  d.testTables = { etape: 'hebdo', reussites: 0, prochain: '2026-12-20', historique: [] };
  const avant = plan(d, 0);
  const tables = avant.essentiel.find((x) => /^Tables/.test(x.titre));
  assert.ok(tables, avant.essentiel.map((x) => x.titre).join(' | '));
  d.testTables.prochain = '2026-12-14';
  const jour = plan(d, 0);
  assert.ok(jour.essentiel.some((x) => x.titre === 'Test des tables'));
  assert.ok(!jour.essentiel.some((x) => /^Tables/.test(x.titre)), 'l\'étape « Tables » est remplacée');
  const total = (r) => r.essentiel.reduce((s, x) => s + (x.minutes ?? 0), 0);
  assert.equal(total(jour), total(avant));
  assert.equal(TEST_TABLES.fautesMax, 2);
});
