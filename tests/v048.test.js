// 0.48 : corrections de l'audit 0.47 (voir SPECS.md, section 0.48.0).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { evaluer, ajouterEssai, FENETRE, detteEffective } from '../src/core/maitrise.js';
import { retimerDirects, reparer } from '../src/core/progression.js';
import { sousPalier, genererExercice, objectifLecon, SOUS_PALIERS } from '../src/core/curriculum.js';
import { fusionner } from '../src/core/sauvegarde.js';
import { placementDuJour } from '../src/core/parcours.js';
import { decisionDuJour } from '../src/core/prof.js';
import { NIVEAUX_DAN } from '../src/core/dan.js';

test('0.48 : un geste direct garde ses mesures (colonnes de directs seuls) : plus de bronze faute de temps', () => {
  // 30 mesures de colonnes de directs seuls, puis 200 essais justes dans des colonnes à amis (sans temps).
  const hist = [];
  for (let i = 0; i < 30; i++) ajouterEssai(hist, true, 1.2);
  for (let i = 0; i < 200; i++) ajouterEssai(hist, true, null);
  assert.equal(hist.length, FENETRE * 2);
  assert.equal(hist.filter((h) => h.t != null).length, FENETRE, 'les mesures ne sont pas chassées par les essais sans temps');
  assert.ok(hist.slice(-FENETRE).every((h) => h.t == null), 'les essais récents (la justesse) restent les derniers');
  assert.equal(evaluer(hist).niveau.nom, 'Or');
  // Un geste chronométré à chaque fois garde la fenêtre habituelle (les plus récents).
  const h2 = [];
  for (let i = 0; i < 100; i++) ajouterEssai(h2, true, i < 70 ? 3 : 1.2);
  assert.equal(evaluer(h2).temps, 1.2);
});

test('0.48 : correction des sauvegardes (directs passés en bronze depuis la 0.46)', () => {
  const d = { motifs: { '+1:direct': { hist: Array.from({ length: 60 }, () => ({ ok: 1, t: null })), isole: Array.from({ length: 20 }, () => 1.15) } } };
  assert.equal(evaluer(d.motifs['+1:direct'].hist).niveau.nom, 'Bronze');
  retimerDirects(d);
  assert.equal(evaluer(d.motifs['+1:direct'].hist).niveau.nom, 'Or');
  assert.ok(d.motifs['+1:direct'].hist.slice(-30).every((h) => h.t == null), 'la justesse récente ne change pas');
  retimerDirects(d);
  assert.equal(d.correctifs.filter((x) => x === 'directs-0.48').length, 1);
});

test('0.48 : « Ajouter 1 à 4 » et « Retirer 1 à 4 » : le +4 est posé, aucun geste pas encore enseigné', () => {
  const p11 = sousPalier('p1-1');
  const p12 = sousPalier('p1-2');
  assert.deepEqual([...p11.autorises].sort(), ['+1:direct', '+2:direct', '+3:direct', '+4:direct']);
  assert.ok([...p12.autorises].every((c) => /^[+-][1-4]:direct$/.test(c)), [...p12.autorises].join(' '));
  for (const sp of [p11, p12]) {
    const n = {};
    const formes = new Set();
    for (let i = 0; i < 2000; i++) {
      const ex = genererExercice(sp);
      assert.equal(ex.lignes.reduce((v, l) => (l.op === '+' ? v + l.n : v - l.n), 0), ex.resultat);
      for (const m of ex.motifs) { assert.ok(sp.autorises.has(m), `${sp.id} : ${m}`); n[m] = (n[m] ?? 0) + 1; }
      formes.add(`${ex.lignes[0].n % 10}|${ex.lignes.slice(1).map((l) => `${l.op}${l.n}`).join(',')}`);
      for (let k = 2; k < ex.lignes.length; k++) assert.notEqual(ex.lignes[k].n, ex.lignes[k - 1].n, 'jamais deux fois le même nombre de suite');
    }
    // Chaque geste visé dans au moins 15 % des colonnes (avant : +4 jamais en p1-1).
    for (const c of sp.cibles) assert.ok((n[c] ?? 0) / 2000 >= 0.15, `${sp.id} : ${c} dans ${n[c] ?? 0} colonnes sur 2000`);
    assert.ok(formes.size >= (sp.id === 'p1-1' ? 10 : 100), `${sp.id} : ${formes.size} formes`);
  }
  // La céleste et la pincée arrivent avec leur leçon.
  assert.ok(sousPalier('p1-3').autorises.has('+7:direct'));
});

test('0.48 : objectif de la jauge indépendant des colonnes déjà tirées', () => {
  const sp = sousPalier('p3-4');
  // 0.61.1 : comparé à l'objectif d'avant les tirages (la valeur exacte suit le générateur).
  const avant = objectifLecon(sp);
  for (let i = 0; i < 13; i++) genererExercice(sp);
  assert.equal(objectifLecon(sp), avant);
  assert.ok(avant >= 150 && avant <= 300, `objectif ${avant}`);
});

test('0.48 : erreurs probables (colonne fausse sans erreur localisable) : le geste le plus dur est suspect', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T10:00:00').getTime() });
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const p = await import('../src/core/progression.js');
  await p.chargerProgression();
  const d = p.progression();
  const bilan = await p.noterGestes([], [], 2, { colonne: ['+3:direct', '+7:grand', '-4:petit', '+9:grand'] });
  assert.deepEqual(bilan.map((b) => [b.cle, b.part]), [['+7:grand', 0.5], ['+9:grand', 0.5]]);
  assert.equal(d.motifs['+3:direct'], undefined, 'le geste direct n\'est pas accusé');
  assert.equal(d.motifs['-4:petit'], undefined);
  // La justesse et la médaille ne bougent pas : aucun essai ajouté.
  assert.equal(d.motifs['+7:grand'].essais, 0);
  assert.equal(d.motifs['+7:grand'].hist.length, 0);
  // Assez d'erreurs probables : « à retravailler », et tiré deux fois plus.
  for (let i = 0; i < 9; i++) await p.noterGestes([], [], 2, { colonne: ['+7:grand'] });
  assert.equal(d.motifs['+7:grand'].probables, 9.5);
  assert.ok(detteEffective(d.motifs['+7:grand']) > p.SEUIL_DIFFICULTE);
  assert.ok(p.motifsEnDifficulte().some((m) => m.cle === '+7:grand'));
  assert.equal(p.poidsAdaptatifs(['+7:grand', '+9:grand'])['+7:grand'] / p.poidsAdaptatifs(['+7:grand', '+9:grand'])['+9:grand'] > 1.5, true);
  // Les colonnes justes l'effacent peu à peu.
  for (let i = 0; i < 20; i++) await p.noterGestes(['+7:grand'], [], 1.8);
  assert.equal(d.motifs['+7:grand'].probables, 6.5);
  // L'élève désigne la ligne : l'erreur probable de la colonne est annulée, l'erreur est notée.
  const b2 = await p.noterGestes([], [], 2, { colonne: ['-6:grand'] });
  await p.noterGestes([], ['-6:grand'], 2, { confirme: true, retirerProbables: b2.filter((b) => b.statut === 'probable') });
  assert.equal(d.motifs['-6:grand'].probables, 0);
  assert.equal(d.motifs['-6:grand'].erreurs, 1);
  mock.timers.reset();
});

test('0.48 : l\'import « fusionner » garde toutes les données', () => {
  const vide = { version: 2, sessions: [], records: {}, motifs: {}, paliers: {}, reglages: { a: 1 }, stats: { suite: 0, meilleureSuite: 0 }, succes: {} };
  const importe = {
    ...vide, reglages: { a: 2 }, stats: { suite: 4, meilleureSuite: 9 },
    tables: { '6x8': { essais: 12 } }, memoTables: { '6x8': { jours: ['2026-11-30'] } }, drills: { directs: '2026-11-01' },
    erreursColonnes: [{ lignes: [1], date: '2026-11-30' }], planches: [{ code: 'A', date: '2026-11-02' }], mesures: [{ date: '2026-11-03', t: 1.2 }],
    lievre: { niveau: 3 }, volume: { '2026-11-30': 120 }, correctifs: ['directs-0.46'],
  };
  const r = fusionner(vide, importe);
  for (const k of ['tables', 'memoTables', 'drills', 'erreursColonnes', 'planches', 'mesures', 'lievre', 'volume', 'correctifs']) assert.deepEqual(r[k], importe[k], k);
  assert.deepEqual(r.reglages, { a: 1 }, 'réglages de l\'appareil actuel');
  assert.equal(r.stats.suite, 4);
  // Des deux côtés : réunies sans doublon ; pour un dictionnaire, l'entrée la plus fournie.
  const a = { ...vide, tables: { '6x8': { essais: 30, hist: [1, 2, 3] }, '7x7': { essais: 2 } }, planches: [{ code: 'A', date: '2026-11-02' }, { code: 'B', date: '2026-11-01' }] };
  const r2 = fusionner(a, importe);
  assert.deepEqual(r2.tables['6x8'], { essais: 30, hist: [1, 2, 3] });
  assert.ok(r2.tables['7x7']);
  assert.deepEqual(r2.planches.map((x) => x.code), ['B', 'A']);
});

test('0.48 : une sauvegarde aux types faux ne donne plus d\'écran blanc', () => {
  const lu = { version: 2, sessions: 'texte', motifs: { '+1:direct': 3, '+2:direct': { hist: 'x', essais: 2 } }, paliers: [], tables: { '6x8': {} }, reglages: {} };
  reparer(lu);
  assert.equal(lu.sessions, undefined);
  assert.equal(lu.paliers, undefined);
  assert.equal(lu.motifs['+1:direct'], undefined);
  assert.deepEqual(lu.motifs['+2:direct'].hist, []);
  assert.deepEqual(lu.tables, { '6x8': {} }, 'le reste est gardé');
  assert.match(lu.avis.at(-1), /abîmée \(sessions, paliers, \+1:direct, \+2:direct\)/);
  const ok = { version: 2, sessions: [{ date: '2026-11-30', module: 'lecons' }, { date: 12 }], motifs: {} };
  reparer(ok);
  assert.equal(ok.sessions.length, 1);
});

test('0.48 : pas de réflexe de placement d\'une leçon dont la porte × ÷ est fermée', () => {
  const d = { paliers: {}, motifs: {}, sessions: [], tables: {}, records: {} };
  // La piste des colonnes est loin devant (p8-1), la multiplication n'est pas ouverte.
  assert.equal(placementDuJour(d, '2026-12-02', sousPalier('p8-1')), null);
  // Sur la piste × ÷ elle-même, le réflexe reste proposé comme avant.
  assert.equal(placementDuJour(d, '2026-12-02', sousPalier('p6-1')).id, 'p6-0');
});

test('0.48 : première leçon de la multiplication : la raison ne dit plus « On commence le parcours »', () => {
  const d = { paliers: { 'p1-1': { valide: '2026-11-01', reps: 20, hist: [] } }, motifs: {}, sessions: [{ date: '2026-12-01', module: 'lecons' }], records: {}, reglages: {} };
  const dec = decisionDuJour(d, '2026-12-02', sousPalier('p6-a'));
  assert.equal(dec.type, 'lecon');
  assert.doesNotMatch(dec.raison, /On commence le parcours/);
  assert.match(dec.raison, /multiplication/);
  const debut = decisionDuJour({ paliers: {}, motifs: {}, sessions: [], records: {}, reglages: {} }, '2026-12-02', sousPalier('p0-1'));
  assert.equal(debut.raison, 'On commence le parcours.');
});

test('0.48 : barème des dan Nisshō sans grades inventés', () => {
  const jun = NIVEAUX_DAN.filter((x) => x.jun).map((x) => x.japonais);
  assert.deepEqual(jun, ['準初段', '準二段', '準三段']);
  assert.ok(SOUS_PALIERS.length > 0);
});
