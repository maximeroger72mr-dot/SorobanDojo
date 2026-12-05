// 0.56 : refonte visuelle (audit visuel 0.55 ; voir SPECS.md, 0.56.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vitesseHebdo } from '../src/core/tableauBord.js';
import { prochainJalon } from '../src/core/examen.js';
import { motDuProf } from '../src/core/prof.js';

test('0.56 : la vitesse de l\'accueil compare chaque geste à lui-même (pas de faux recul quand un geste plus lent arrive)', () => {
  const sem = (t, n = 6) => Array(n).fill(t);
  // Semaine 1 : un geste rapide seul. Semaine 2 : le même, un peu plus rapide, et un geste lent qui arrive.
  const d = { motifs: {
    '+4:petit': { semF: { '5x2': { '2026-11-23': sem(1.2), '2026-11-30': sem(1.1) } } },
    '+7:grand': { semF: { '5x2': { '2026-11-30': sem(2.4) } } },
  } };
  const v = vitesseHebdo(d, '2026-12-03');
  assert.equal(v.format, '5x2');
  assert.equal(v.points.length, 2);
  assert.ok(v.points[1].cpm >= v.points[0].cpm, JSON.stringify(v.points));
  assert.equal(vitesseHebdo({ motifs: {} }, '2026-12-03'), null);
});

test('0.56 : le prochain jalon donne le total de ses leçons (barre de l\'accueil)', () => {
  const j = prochainJalon({ paliers: {}, records: {}, sessions: [], reglages: {} }, '2026-12-05');
  assert.ok(j.total >= j.restantes && j.total > 0);
});

test('0.56 : l\'examen blanc à la place de la leçon : la raison de la leçon n\'est plus dite', () => {
  const d = { paliers: {}, records: {}, sessions: [], reglages: {}, motifs: {} };
  const decision = { type: 'automatiser', raison: 'pas de nouvelle leçon aujourd\'hui', sp: { titre: 'x', cibles: [] } };
  assert.ok(motDuProf(d, '2026-12-05', decision, {}).includes(decision.raison));
  assert.ok(!motDuProf(d, '2026-12-05', decision, { examenAuPlan: true }).includes(decision.raison));
});

test('0.56 : rôles des couleurs : l\'action n\'est plus le vermillon de l\'erreur ; le juste est bleu', () => {
  const css = readFileSync(new URL('../src/themes.css', import.meta.url), 'utf8');
  const bloc = css.slice(css.indexOf('0.56 : refonte visuelle'));
  const clair = bloc.slice(bloc.indexOf(':root[data-theme="suisse"] {'), bloc.indexOf('}', bloc.indexOf(':root[data-theme="suisse"] {')));
  const v = (nom) => clair.match(new RegExp(`--${nom}: (#[0-9a-f]{6})`))[1];
  assert.notEqual(v('accent'), v('erreur'));
  assert.equal(v('ok'), '#005ea8');
  assert.equal(v('erreur'), '#b83200');
  assert.equal(v('fond'), '#faf9f6');
});
