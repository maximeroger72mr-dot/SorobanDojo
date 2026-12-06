import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rattraperLecons, leconAvantAjout } from '../src/core/progression.js';
import { motifsAppris } from '../src/core/parcours.js';

const lecons = (ids, extra = {}) => ({ paliers: Object.fromEntries([...ids.map((id) => [id, { reps: 10, hist: [{ ok: true, t: 5 }], valide: '2026-12-01' }]), ...Object.entries(extra)]) });

test('0.56.2 : valider 1 × 1 (p6-a) avant la fin des colonnes ne valide plus l\'endurance (tous les gestes)', () => {
  assert.equal(leconAvantAjout('p5-e'), 'p5-5');
  const d = rattraperLecons(lecons(['p1-1', 'p3-4', 'p6-a']));
  assert.ok(!d.paliers['p5-e']?.valide);
  assert.ok(![...motifsAppris(d)].some((c) => c.startsWith('-') && c.endsWith(':grand')));
});

test('0.56.2 : une endurance rattrapée à tort (jamais pratiquée) se rouvre ; pratiquée, elle reste', () => {
  const faux = { valide: '2026-12-06', rattrape: true, reps: 0, hist: [] };
  const d = rattraperLecons(lecons(['p3-4', 'p6-a'], { 'p5-e': { ...faux }, 'p5-e7': { ...faux }, 'p5-e8': { ...faux } }));
  for (const id of ['p5-e', 'p5-e7', 'p5-e8']) assert.ok(!d.paliers[id].valide, id);
  const fait = rattraperLecons(lecons(['p3-4', 'p6-a'], { 'p5-e': { ...faux, reps: 30, hist: [{ ok: true, t: 9 }] } }));
  assert.ok(fait.paliers['p5-e'].valide);
});

test('0.56.2 : le rattrapage reste pour qui a fini la piste (p5-5 et p6-a validées)', () => {
  const d = rattraperLecons(lecons(['p5-5', 'p6-a']));
  assert.ok(d.paliers['p5-e'].valide && d.paliers['p5-e'].rattrape);
});
