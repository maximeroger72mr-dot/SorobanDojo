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

test('0.58 : plus de rattrapage depuis une autre piste ; sur la même piste, il reste', () => {
  const d = rattraperLecons(lecons(['p5-5', 'p6-a']));
  assert.ok(!d.paliers['p5-e']?.valide, 'p5-5 et 1 × 1 validées : l\'endurance reste à faire (audit 0.57 A1-01)');
  const faux = rattraperLecons(lecons(['p5-5', 'p6-a'], { 'p5-e': { valide: '2026-12-06', rattrape: true, reps: 0, hist: [] } }));
  assert.ok(!faux.paliers['p5-e'].valide, 'rattrapée à tort : rouverte');
  const fait = rattraperLecons(lecons(['p5-5', 'p5-e']));
  assert.ok(fait.paliers['p5-e7'].valide && fait.paliers['p5-e7'].rattrape, 'endurance 10 lignes faite : 7 et 8 lignes suivent');
});
