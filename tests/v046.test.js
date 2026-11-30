import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { corrigerDirects } from '../src/core/progression.js';
import { evaluer } from '../src/core/maitrise.js';
import { reculs } from '../src/core/parcours.js';

test('0.46 : le temps d\'une colonne ne compte que pour son geste le plus difficile', async () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T10:00:00').getTime() });
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const p = await import('../src/core/progression.js');
  await p.chargerProgression();
  await p.noterGestes(['+1:direct', '+3:direct', '+8:grand'], [], 2.4, { format: '5x2' });
  const d = p.progression();
  assert.equal(d.motifs['+1:direct'].hist.at(-1).t, null, 'direct au milieu d\'un grand ami : justesse seulement');
  assert.equal(d.motifs['+1:direct'].hist.at(-1).ok, 1);
  assert.equal(d.motifs['+8:grand'].hist.at(-1).t, 2.4);
  await p.noterGestes(['+1:direct', '+3:direct'], [], 1.1, { format: '5x2' });
  assert.equal(d.motifs['+1:direct'].hist.at(-1).t, 1.1, 'colonne de gestes directs : le temps compte');
  mock.timers.reset();
});

test('0.46 : correction des gestes directs (mesures seuls) et pas de « réveil » d\'un geste direct', () => {
  const hist = Array.from({ length: 30 }, () => ({ ok: 1, t: 1.6 }));
  const d = { motifs: { '+1:direct': { hist, isole: Array.from({ length: 30 }, () => 1.2), semF: { '5x3': { '2026-11-09': [1, 1] } } }, '+1:petit': { hist: [{ ok: 1, t: 1.4 }] } } };
  assert.equal(evaluer(d.motifs['+1:direct'].hist).niveau.nom, 'Argent');
  corrigerDirects(d);
  assert.equal(evaluer(d.motifs['+1:direct'].hist).niveau.nom, 'Or');
  assert.equal(d.motifs['+1:direct'].semF, undefined);
  assert.equal(d.motifs['+1:petit'].hist[0].t, 1.4, 'les autres gestes ne bougent pas');
  corrigerDirects(d);
  assert.equal(d.correctifs.filter((x) => x === 'directs-0.46').length, 1, 'une seule fois');
  // Recul : jamais pour un geste direct, même si ses semaines ralentissent.
  const sem = { '2026-10-19': Array(12).fill(1), '2026-10-26': Array(12).fill(1), '2026-11-23': Array(12).fill(1.5), '2026-11-30': Array(12).fill(1.5) };
  const r = reculs({ motifs: { '+1:direct': { semF: { '5x3': sem } }, '+8:grand': { semF: { '5x3': sem } } } }, '2026-12-01');
  assert.deepEqual(r.map((x) => x.cle), ['+8:grand']);
});
