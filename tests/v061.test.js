// 0.61 : le circuit (planches, lièvre et marathon mêlés, 7 minutes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUIT, creerCircuit, paliersCircuit, pointsColonne, cleCircuit } from '../src/core/circuit.js';

test('circuit : ordre tournant, jamais deux fois le même mode de suite', () => {
  const c = creerCircuit({ chiffres: 2, lignes: 5 }, { cadence: 2 });
  const types = Array.from({ length: 12 }, () => c.prochain().type);
  assert.deepEqual(types.slice(0, 4), ['planche', 'lievre', 'planche', 'marathon']);
  for (let i = 1; i < types.length; i++) assert.notEqual(types[i], types[i - 1]);
});

test('circuit : barème au temps prévu (lignes × chiffres), 0 point sur une erreur', () => {
  assert.equal(pointsColonne(5, 2), 10);
  const c = creerCircuit({ chiffres: 2, lignes: 5 }, { cadence: 2 });
  assert.equal(c.resultat('planche', true, 4, 2).points, 8);
  assert.equal(c.resultat('lievre', false, 5, 2).points, 0);
  assert.equal(c.bilan.points, 8);
  assert.deepEqual(c.bilan.parType.lievre, { justes: 0, total: 1, points: 0 });
});

test('circuit : escalier (départ une marche sous le format, 2 justes pour monter, une erreur pour descendre, 10 lignes au plus)', () => {
  assert.deepEqual(paliersCircuit({ chiffres: 2, lignes: 5 }), [4, 5, 6, 7, 8, 9, 10]);
  const c = creerCircuit({ chiffres: 2, lignes: 5 }, { cadence: 2 });
  assert.equal(c.niveau.lignes, 4);
  c.resultat('planche', true, 4, 2);
  assert.equal(c.niveau.lignes, 4);
  assert.equal(c.resultat('lievre', true, 4, 2).monte, true);
  assert.equal(c.niveau.lignes, 5);
  assert.ok(c.niveau.cadence < 2);
  assert.equal(c.resultat('planche', false, 5, 2).descend, true);
  assert.equal(c.niveau.lignes, 4);
  for (let i = 0; i < 40; i++) c.resultat('planche', true, 4, 2);
  assert.equal(c.niveau.lignes, CIRCUIT.lignesMax);
  assert.equal(c.bilan.lignesMax, CIRCUIT.lignesMax);
});

test('circuit : nombres plafonnés à 2 chiffres (format du 10e kyū), record par format', () => {
  assert.equal(CIRCUIT.chiffresMax, 2);
  assert.equal(cleCircuit({ chiffres: 2, lignes: 5 }), 'circuit-2-5');
});
