// 0.65 : la vitesse des tables, une fois les tables maîtrisées.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { creerVitesseTables, ciblesVitesse, etatVitesseTables, suiviVitesseTables, erreursRedondantes, VITESSE_TABLES } = await import('../src/core/vitesseTables.js');
const { cleProduit } = await import('../src/core/tables.js');
const { suiviTestTables } = await import('../src/core/testTables.js');
const { SOUS_PALIERS } = await import('../src/core/curriculum.js');

const hist = (t, faux = []) => Array.from({ length: 10 }, (_, i) => ({ ok: faux.includes(i) ? 0 : 1, t }));
const serie = (date, justes = 50, total = 50, mode = 'tables-vitesse', reglages = undefined) => ({ date, module: 'drills', mode, justes, total, dureeMs: 1, reglages });
const eleve = (sessions = [], t = 1.3) => {
  const d = { paliers: { 'p6-a': { valide: '2026-11-01' } }, sessions, tables: {}, memoTables: {}, reglages: {} };
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) d.tables[cleProduit(a, b)] = { essais: 10, erreurs: 0, hist: hist(t) };
  return d;
};

test('0.65 : vitesse des tables : seulement une fois les tables maîtrisées (2 produits à retravailler au plus)', () => {
  const d = eleve();
  assert.deepEqual(suiviVitesseTables(d, '2026-12-27'), { actif: true, atteint: false, du: true, prochain: '2026-12-27' });
  for (const c of ['5x7', '7x8']) d.tables[c].hist = hist(3);
  assert.ok(suiviVitesseTables(d, '2026-12-27').actif);
  d.tables['4x8'].hist = hist(3);
  assert.ok(!suiviVitesseTables(d, '2026-12-27').actif, '3 produits lents');
  const sans = eleve();
  sans.paliers = {};
  assert.ok(!suiviVitesseTables(sans, '2026-12-27').actif, 'leçon des tables pas validée');
});

test('0.65 : quatre critères : moyenne, chaque produit, justesse sur 100 réponses, erreurs qui reviennent', () => {
  const d = eleve([serie('2026-12-20'), serie('2026-12-22')]);
  assert.ok(etatVitesseTables(d).atteint);
  d.tables['5x7'].hist = hist(2.2);
  let e = etatVitesseTables(d);
  assert.deepEqual([e.atteint, e.lents, e.criteres.moyenne], [false, ['5x7'], true], 'la moyenne ne suffit pas');
  d.tables['5x7'].hist = hist(1.5, [1, 4]);
  e = etatVitesseTables(d);
  assert.deepEqual([e.atteint, e.redondantes], [false, ['5x7']]);
  d.tables['5x7'].hist = hist(1.5, [1]);
  assert.ok(etatVitesseTables(d).atteint, 'une erreur isolée ne bloque pas');
  d.sessions = [serie('2026-12-20', 40, 50), serie('2026-12-22')];
  assert.ok(!etatVitesseTables(d).atteint, '90 % de justes');
  d.sessions = [serie('2026-12-22')];
  assert.ok(!etatVitesseTables(d).atteint, 'moins de 100 réponses');
  d.sessions = [serie('2026-12-20'), serie('2026-12-22'), serie('2026-12-23', 10, 40, 'tables-retenir')];
  assert.ok(etatVitesseTables(d).atteint, '« retenir » ne compte pas');
});

test('0.65 : rythme : 3 fois par semaine, jamais deux jours de suite ; objectif atteint : 1 fois par semaine', () => {
  const jours = (t) => {
    const d = eleve([], t);
    const faits = [];
    for (let j = 1; j <= 28; j++) {
      const date = `2027-02-${String(j).padStart(2, '0')}`;
      if (suiviVitesseTables(d, date).du) { faits.push(j); d.sessions.push(serie(date)); }
    }
    return faits;
  };
  assert.deepEqual(jours(2.2), [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26]);
  assert.deepEqual(jours(1.3), [1, 3, 10, 17, 24]);
  const d = eleve([serie('2027-02-01', 3, 3, 'tables-vitesse', { interrompue: true })]);
  assert.ok(suiviVitesseTables(d, '2027-02-02').du, 'une série interrompue ne compte pas');
});

test('0.65 : la série : 4 visés, 5 fois chacun, jamais deux fois de suite ; un faux revient une fois ; fin garantie', () => {
  const d = eleve();
  for (const [c, t] of [['5x7', 2.3], ['7x9', 2.2], ['5x9', 2.1], ['3x8', 1.9]]) d.tables[c].hist = hist(t);
  d.tables['4x7'].hist = hist(1.2, [2, 7]);
  assert.deepEqual(erreursRedondantes(d.tables), ['4x7']);
  assert.deepEqual(ciblesVitesse(d.tables), ['4x7', '5x7', '7x9', '5x9']);
  const exclus = new Set(['7x8', '5x7']);
  assert.deepEqual(ciblesVitesse(d.tables, exclus), ['4x7', '7x9', '5x9', '3x8']);
  for (let k = 0; k < 200; k++) {
    const s = creerVitesseTables(d.tables, exclus);
    const n = {};
    let avant = null;
    for (let ex = s.suivant(); ex; ex = s.suivant()) {
      const c = cleProduit(ex.a, ex.b);
      assert.notEqual(c, avant);
      assert.ok(!exclus.has(c) && ex.resultat === ex.a * ex.b);
      n[c] = (n[c] ?? 0) + 1;
      avant = c;
      s.repondre(ex, k % 2 === 0 || c !== '6x6');
    }
    assert.equal(Object.keys(n).length, 34, 'tous les produits, sauf ceux à retenir');
    for (const c of s.cibles) assert.equal(n[c], VITESSE_TABLES.passages);
    if (k % 2) assert.ok(n['6x6'] === 2);
  }
});

test('0.65 : dans la séance : « Vitesse des tables » à la place de « Tables (réflexe) », même avec un produit à retenir', async () => {
  const p = await import('../src/core/progression.js');
  await p.chargerProgression();
  const { plan } = await import('../src/modules/seance.js');
  const d = p.progression();
  const date = p.aujourdhui();
  const fin = SOUS_PALIERS.find((s) => s.id === 'p6-a').ordre;
  for (const s of SOUS_PALIERS.filter((x) => !x.mental && x.ordre <= fin)) d.paliers[s.id] = { valide: '2026-11-01', hist: [] };
  Object.assign(d, { tables: eleve().tables, memoTables: { '7x8': { debut: '2026-11-01', vu: '2026-11-01', jours: [] } }, testTables: { etape: 'mois', reussites: 2, prochain: '2099-01-01', historique: [] } });
  d.reglages.enquete = false; // séance classique : un jour d'examen blanc, la séance en 5 blocs n'a que lui
  const titres = () => { const r = plan(d, Date.now()); return [...r.essentiel, ...(r.bonus)].map((x) => x.titre); };
  const t = titres();
  assert.ok(t.includes('Vitesse des tables') && t.includes('Tables · retenir') && !t.includes('Tables (réflexe)'), t.join(' | '));
  assert.ok(plan(d, 0).essentiel.some((x) => x.titre === 'Vitesse des tables'), 'dans l\'essentiel, pas en bonus');
  d.sessions.push({ ...serie(date), horodatage: Date.now() - 86400000, date: new Date(new Date(`${date}T12:00`) - 86400000).toISOString().slice(0, 10) });
  const u = titres();
  assert.ok(!u.includes('Vitesse des tables') && u.includes('Tables · retenir'), u.join(' | '));
});

test('0.65 : le test des tables ne s\'arrête plus : un suivi arrêté (ancienne sauvegarde) reprend chaque mois', () => {
  const d = eleve();
  d.testTables = { etape: 'arrete', reussites: 3, dernier: '2026-12-01', prochain: null, historique: [], erreursArret: {} };
  assert.deepEqual([suiviTestTables(d, '2026-12-20').du, suiviTestTables(d, '2026-12-31').du], [false, true]);
});
