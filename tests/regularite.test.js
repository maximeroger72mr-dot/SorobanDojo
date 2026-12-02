import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serieJours } from '../src/core/regularite.js';
import { semaineISO, avecGraine, alea } from '../src/core/hasard.js';

test('série : jours d\'affilée, repos toléré une fois par semaine', () => {
  assert.equal(serieJours(['2026-11-01', '2026-11-02', '2026-11-03'], '2026-11-03').jours, 3);
  // Aujourd'hui pas encore fait : la série d'hier tient
  assert.deepEqual(serieJours(['2026-11-01', '2026-11-02'], '2026-11-03'), { jours: 2, aujourdhuiFait: false, reposUtilise: false });
  // Un jour de repos au milieu : toléré
  assert.equal(serieJours(['2026-11-01', '2026-11-02', '2026-11-04', '2026-11-05'], '2026-11-05').jours, 4);
  // Deux jours manqués d'affilée : cassée
  assert.equal(serieJours(['2026-11-01', '2026-11-04', '2026-11-05'], '2026-11-05').jours, 2);
  // Deux repos à moins de 7 jours d'écart : le second casse
  assert.equal(serieJours(['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-06'], '2026-11-06').jours, 3);
  assert.equal(serieJours([], '2026-11-06').jours, 0);
});

test('semaine ISO et hasard reproductible', () => {
  assert.equal(semaineISO('2026-11-02').cle, '2026-S45');
  assert.equal(semaineISO('2027-01-01').cle, '2026-S53');
  const a = avecGraine(42, () => [alea(), alea()]);
  const b = avecGraine(42, () => [alea(), alea()]);
  assert.deepEqual(a, b);
  // 0.49 : la graine ne touche plus Math.random (le reste du programme garde son hasard).
  const m = Math.random;
  avecGraine(1, () => assert.equal(Math.random, m));
});

test('0.49 : tout le hasard de l\'application passe par hasard.alea (aucun Math.random ailleurs)', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const path = await import('node:path');
  const fichiers = [];
  const parcourir = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) parcourir(p); else if (p.endsWith('.js')) fichiers.push(p); } };
  parcourir(path.join(import.meta.dirname, '..', 'src'));
  const fautifs = fichiers.filter((f) => !f.endsWith(`core${path.sep}hasard.js`) && /Math\.random/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(fautifs, []);
});
