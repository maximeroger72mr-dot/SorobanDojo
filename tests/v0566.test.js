import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sousPalier, genererExercice, gestesMultiplication, mulInterdite, definirExclusMul } from '../src/core/curriculum.js';

test('0.56.6 : gestes d\'une multiplication (produits ajoutés sur le soroban)', () => {
  // 3 × 4 = 12 : un seul ajout, direct
  assert.ok([...gestesMultiplication(3, 4)].every((m) => m.endsWith(':direct')));
  // 48 × 7 : 28 puis 56 → un grand ami ; 79 × 8 : 56 puis 72 → un combiné (+7 sur un 5)
  assert.ok(gestesMultiplication(48, 7).has('+5:grand'));
  assert.ok(mulInterdite({ type: 'mul', a: 79, b: 8 }, { mixte: true, cascade: false }));
  assert.ok(!mulInterdite({ type: 'mul', a: 48, b: 7 }, { mixte: true, cascade: true }));
});

test('0.56.6 : « × 1 » avant les combinés et les cascades : leurs exercices sont écartés', () => {
  definirExclusMul(() => ({ mixte: true, cascade: true }));
  for (const id of ['p6-1b', 'p6-1', 'p6-2']) {
    for (let k = 0; k < 300; k++) {
      const ex = genererExercice(sousPalier(id));
      assert.ok(!mulInterdite(ex, { mixte: true, cascade: true }), `${id} : ${ex.a} × ${ex.b}`);
    }
  }
  // Combinés et cascades appris : plus rien d'écarté.
  definirExclusMul(() => ({ mixte: false, cascade: false }));
  let avec = 0;
  for (let k = 0; k < 2000; k++) if (mulInterdite(genererExercice(sousPalier('p6-2')), { mixte: true, cascade: true })) avec += 1;
  assert.ok(avec > 0, 'les combinés reviennent une fois appris');
});
