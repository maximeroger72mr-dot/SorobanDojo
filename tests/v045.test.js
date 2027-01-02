import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { produitsARetenir, programmeDuJour, apresControle, ASTUCES, PRODUITS_DE_BASE, voisins, reponseFrequente, suiteProgressive, produitsSurs, creerAcharnementMemo, MEMO } from '../src/core/memoTables.js';
import { serieCriblage, piresProduits, produitLent, serieTables, cleProduit } from '../src/core/tables.js';

const essais = (motif) => ({ essais: motif.length, erreurs: [...motif].filter((c) => c === 'x').length, hist: [...motif].map((c) => ({ ok: c === 'o' ? 1 : 0, t: 1.2 })) });

test('0.45 : une astuce pour chacun des 36 produits, et les voisins à ne pas confondre', () => {
  assert.equal(PRODUITS_DE_BASE.length, 36);
  for (const c of PRODUITS_DE_BASE) assert.ok(ASTUCES[c]?.length > 5, c);
  // Chaque astuce qui écrit « a × b = r » ou « x + y = r » dit vrai.
  for (const [c, t] of Object.entries(ASTUCES)) {
    for (const m of t.matchAll(/(?<![×+−] )(?<!\d)(\d+) ([×+−]) (\d+) = (\d+)/g)) {
      const [x, op, y, r] = [Number(m[1]), m[2], Number(m[3]), Number(m[4])];
      assert.equal(op === '×' ? x * y : op === '+' ? x + y : x - y, r, `${c} : ${m[0]}`);
    }
  }
  assert.deepEqual(voisins('7x8').slice(0, 2), ['6x9', '7x7']);
  assert.equal(reponseFrequente([54, 63, 54]), 54);
  assert.equal(voisins('7x8', [63, 63])[0], '7x9', 'la confusion de l\'élève passe en tête');
});

test('0.45 : déclenchement (2 erreurs sur 6), jours à froid, retenu, et retour si les erreurs reviennent', () => {
  const stats = { '6x8': essais('ooxoxx'), '7x8': essais('oooooo'), '3x4': essais('xooooo') };
  assert.deepEqual(produitsARetenir(stats, {}), ['6x8']);
  let memo = {};
  let p = programmeDuJour(stats, memo, '2026-12-01');
  assert.deepEqual(p.apprendre, ['6x8']);
  assert.deepEqual(p.controles, []);
  memo = { '6x8': { debut: '2026-12-01', vu: '2026-12-01', jours: [] } };
  // Le lendemain : un contrôle à froid.
  p = programmeDuJour(stats, memo, '2026-12-02');
  assert.deepEqual(p.controles, ['6x8']);
  assert.deepEqual(p.apprendre, []);
  // Raté : on repart de zéro, et il est à réapprendre le jour même, en premier.
  const rate = apresControle(memo['6x8'], false, '2026-12-02', 6);
  assert.deepEqual(rate.jours, []);
  const memoRate = { '6x8': rate };
  assert.deepEqual(programmeDuJour(stats, memoRate, '2026-12-02').difficiles(memoRate), ['6x8'], 'raté : rabâché le jour même');
  // Trois jours différents justes du premier coup : retenu.
  let m = memo['6x8'];
  for (const j of ['2026-12-02', '2026-12-03', '2026-12-05']) m = apresControle(m, true, j, 6);
  assert.deepEqual(m.retenu, { date: '2026-12-05', essais: 6 });
  assert.deepEqual(produitsARetenir(stats, { '6x8': m }), [], 'retenu : les anciennes erreurs ne comptent plus');
  // Les erreurs reviennent en vitesse : il redevient à retenir.
  const apres = { ...stats, '6x8': { ...essais('ooxoxxoxx'), essais: 9 } };
  assert.deepEqual(produitsARetenir(apres, { '6x8': m }), ['6x8']);
  // 0.46 : un seul nouveau produit par jour, et aucun tant que 3 produits en cours ont moins de 2 jours.
  const beaucoup = Object.fromEntries(['6x8', '7x8', '7x7', '4x7', '3x7'].map((c) => [c, essais('xxoooo')]));
  assert.equal(programmeDuJour(beaucoup, {}, '2026-12-01').apprendre.length, 1);
  assert.equal(programmeDuJour(beaucoup, { '7x7': { debut: '2026-12-01', vu: '2026-12-01', jours: [] } }, '2026-12-01').nouveau, null, 'déjà un nouveau aujourd\'hui');
  const trois = { '7x7': { vu: '2026-11-30', jours: [] }, '7x8': { vu: '2026-11-30', jours: ['2026-11-30'] }, '6x8': { vu: '2026-11-30', jours: [] } };
  assert.equal(programmeDuJour(beaucoup, trois, '2026-12-01').nouveau, null, '3 produits fragiles : pas de nouveau');
  trois['7x8'].jours.push('2026-11-29');
  assert.ok(programmeDuJour(beaucoup, trois, '2026-12-01').nouveau, 'moins de 3 fragiles : un nouveau');
});

test('0.45 : répétition progressive (le produit revient entre 1, puis 2… produits sûrs)', () => {
  const surs = ['2x3', '2x5', '5x5', '3x3', '2x4', '5x6'];
  const s = suiteProgressive('7x8', surs, ['6x9', '5x6']);
  assert.equal(s.filter((c) => c === '7x8').length, MEMO.connus);
  assert.equal(s.length, MEMO.connus + (MEMO.connus * (MEMO.connus + 1)) / 2);
  assert.equal(s[1], '5x6', 'un voisin sûr d\'abord');
  assert.ok(!produitsSurs({}, new Set(['2x3'])).includes('2x3'));
});

test('0.45 : les produits à retenir sortent des exercices de vitesse', () => {
  const exclus = new Set(['6x8', '7x8']);
  const c = serieCriblage(exclus);
  assert.equal(c.length, 34);
  assert.ok(!c.some((e) => exclus.has(cleProduit(e.a, e.b))));
  const stats = { '6x8': essais('xxxxxx'), '7x8': essais('xxxxxx'), '4x4': essais('xooooo') };
  assert.ok(!piresProduits(stats, 4, exclus).some(([a, b]) => exclus.has(cleProduit(a, b))));
  for (let k = 0; k < 50; k++) assert.ok(!exclus.has(cleProduit(...Object.values(produitLent(stats, null, exclus)).slice(1, 3))));
  assert.ok(!serieTables([6, 7, 8], exclus).some((e) => exclus.has(cleProduit(e.a, e.b))));
});

test('0.45 : séance en cours : un point fait en plus ne chasse pas le bloc de volume prévu', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-26T09:00:00').getTime() });
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const p = await import('../src/core/progression.js');
  await p.chargerProgression();
  const { SOUS_PALIERS } = await import('../src/core/curriculum.js');
  const { plan } = await import('../src/modules/seance.js');
  const d = p.progression();
  const fin = SOUS_PALIERS.find((s) => s.id === 'p3-3').ordre;
  for (const s of SOUS_PALIERS) if (!s.mental && s.ordre <= fin) d.paliers[s.id] = { valide: '2026-11-01', hist: [] };
  Object.assign(d.reglages, { objectifMinutes: 30, enquete: false }); // 0.66 : la séance classique (sans planche du jour)
  const t = Date.now();
  const p0 = plan(d, t, null);
  const volume0 = p0.essentiel.filter((it) => it.blocSeance === 'volume').map((it) => it.titre);
  assert.ok(volume0.length, 'un bloc de volume au début');
  const seance = { debut: t, date: '2026-11-26', decision: { ...p0.decision, sp: p0.decision.sp?.id }, gesteBloc: p0.gesteBloc, blocIds: p0.blocIds, prevus: p0.prevus, minutesPrevues: p0.minutesPrevues, partie: p0.partie };
  // Deux révisions faites en plus, longues : avant la 0.45, elles prenaient le temps du bloc de volume.
  d.sessions.push({ date: '2026-11-26', horodatage: t + 1000, module: 'revisions', mode: 'revision', dureeMs: 600000, total: 20, justes: 20 },
    { date: '2026-11-26', horodatage: t + 2000, module: 'revisions', mode: 'melange', dureeMs: 600000, total: 20, justes: 20 });
  const p1 = plan(d, t, seance);
  assert.deepEqual(p1.essentiel.filter((it) => it.blocSeance === 'volume').map((it) => it.titre), volume0);
  mock.timers.reset();
});

test('0.46 : acharnement de mémoire : le difficile revient après 3, 4, 5… questions ; raté, il repart à 3 ; 5 réussites d\'affilée', () => {
  const a = creerAcharnementMemo({ difficiles: ['6x8'], aValider: ['7x8', '7x7'], surs: ['2x3', '2x5', '5x5', '3x3', '2x4', '5x6', '4x5'] });
  const pos = [];
  let q;
  let k = 0;
  let rate = false;
  while ((q = a.suivant())) {
    const ok = !(q.cle === '6x8' && pos.length === 3 && !rate);
    if (q.cle === '6x8') { pos.push(k); if (!ok) rate = true; }
    a.repondre(q.cle, ok);
    k += 1;
  }
  const ecarts = pos.slice(1).map((p, i) => p - pos[i] - 1);
  assert.deepEqual(ecarts, [3, 4, 5, 3, 3, 4, 5, 6], `écarts ${ecarts}`);
  const e = a.etat();
  assert.equal(e.difficiles['6x8'], MEMO.series);
  assert.ok(e.aValider['7x8'] >= MEMO.apparitionsV && e.aValider['7x7'] >= MEMO.apparitionsV);
});
