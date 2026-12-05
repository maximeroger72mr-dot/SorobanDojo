// 0.55 : le badge (argent, 90 %) et la porte (avancer sans danger) séparés (voir SPECS.md, 0.55.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUS_PALIERS, sousPalier } from '../src/core/curriculum.js';
import { PREREQUIS } from '../src/core/parcours.js';
import { decisionDuJour, leconsSousArgent, reussitePorte, kyuPorte, porteLecon, COLONNES_PORTE } from '../src/core/prof.js';
import { famille } from '../src/core/motifs.js';

const hist = (n, ko, t) => Array.from({ length: n }, (_, i) => ({ ok: i < ko ? 0 : 1, t }));
const valides = (ids) => Object.fromEntries(ids.map((id) => [id, { valide: '2026-11-01', hist: hist(30, 0, 1.2) }]));

test('0.55 : la justesse de la porte suit le grade préparé, avec une marge (colonnes de 15 chiffres)', () => {
  const sp = sousPalier('p2-7');
  const d0 = { paliers: valides(['p0-1']), reglages: {} };
  assert.equal(kyuPorte(d0), 7, 'au début : le 7e kyū');
  assert.equal(Math.round(100 * reussitePorte(d0, sp)), 75);
  const d6 = { paliers: valides(PREREQUIS[7]), reglages: {} };
  assert.equal(kyuPorte(d6), 6);
  assert.equal(Math.round(100 * reussitePorte(d6, sp)), 87);
  const d4 = { paliers: valides(PREREQUIS[5]), reglages: {} };
  assert.equal(kyuPorte(d4), 4);
  assert.equal(reussitePorte(d4, sp), 0.9, 'jamais plus que l\'argent');
  assert.ok(reussitePorte(d0, sousPalier('p1-1')) > reussitePorte(d0, sp), 'colonnes courtes : plus juste');
});

function eleve(koP27) {
  const paliers = valides(SOUS_PALIERS.filter((x) => ['p0', 'p1', 'p2', 'p3'].includes(x.palier.id) && !x.mental && x.type !== 'theorie').map((x) => x.id));
  paliers['p2-7'].hist = hist(30, koP27, 1.4);
  for (const id of Object.keys(paliers).filter((x) => x.startsWith('p3'))) paliers[id].valide = '2026-12-01';
  const motifs = Object.fromEntries([...famille('petit'), ...famille('grand')].map((c) => [c, { hist: hist(30, 0, 1.1), dette: 0 }]));
  return { paliers, motifs, sessions: [], records: {}, reglages: {}, drills: {} };
}
const P41 = () => sousPalier('p4-1');

test('0.55 : erreurs diffuses : la porte s\'ouvre au seuil du grade, l\'argent reste à travailler', () => {
  const d = eleve(6); // 80 % : sous l'argent, au-dessus de la porte (75 %)
  assert.deepEqual(leconsSousArgent(d).map((s) => s.id), ['p2-7']);
  const dec = decisionDuJour(d, '2026-12-02', P41());
  assert.equal(dec.type, 'lecon');
  assert.equal(dec.sp.id, 'p4-1');
  const bas = eleve(9); // 70 %
  const b = decisionDuJour(bas, '2026-12-02', P41());
  assert.equal(b.type, 'automatiser');
  assert.equal(b.sp.id, 'p2-7');
  assert.deepEqual(b.aller, ['lecons', { sousPalier: 'p2-7', onglet: 'entrainement' }]);
  assert.match(b.raison, /70 % de justes, il en faut 75/);
  assert.match(b.raison, /après 20 colonnes de plus/);
  assert.doesNotMatch(b.raison, /porte|argent/);
});

test('0.55 : on compte les colonnes faites pendant la porte, pas les jours', () => {
  const d = eleve(9);
  d.sessions.push({ date: '2026-12-01', module: 'lecons', total: 15, reglages: { sousPalier: 'p2-7' } }); // le jour même : avant la porte
  d.sessions.push({ date: '2026-12-02', module: 'lecons', total: 12, reglages: { sousPalier: 'p2-7' } });
  assert.match(decisionDuJour(d, '2026-12-03', P41()).raison, /après 8 colonnes de plus/);
  d.sessions.push({ date: '2026-12-03', module: 'lecons', total: 8, reglages: { sousPalier: 'p2-7' } });
  assert.equal(porteLecon(d, sousPalier('p2-7'), '2026-12-01').par, 'colonnes');
  assert.equal(COLONNES_PORTE, 20);
  assert.equal(decisionDuJour(d, '2026-12-04', P41()).sp.id, 'p4-1');
});

test('0.55 : un geste qui accroche garde la porte fermée, et se travaille seul', () => {
  const d = eleve(6);
  d.motifs['-3:petit'] = { hist: hist(30, 6, 1.4), dette: 3 };
  const dec = decisionDuJour(d, '2026-12-02', P41());
  assert.equal(dec.sp.id, 'p2-7');
  assert.equal(dec.geste, '-3:petit');
  assert.equal(dec.aller[0], 'rythme');
  assert.deepEqual(dec.aller[1].cibles, ['-3:petit']);
  assert.match(dec.raison, /accroche/);
  // même avec 20 colonnes faites : le geste d'abord (le filet de 7 jours de pratique reste)
  d.sessions.push({ date: '2026-12-02', module: 'lecons', total: 25, reglages: { sousPalier: 'p2-7' } });
  assert.equal(decisionDuJour(d, '2026-12-03', P41()).sp.id, 'p2-7');
});
