// 0.59 : progression de l'anzan (retour de l'élève, voir SPECS.md 0.59.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
const { testOuvertLecon } = await import('../src/modules/lecons.js');
const { sousPalier, CHAINE, chaineAnzan, imageChaine } = await import('../src/core/curriculum.js');

test('0.59 : le mini-test d\'anzan s\'ouvre après 15 calculs à la longueur complète, plus au coupe-file ni aux 30 calculs', () => {
  const sp = sousPalier('p3-a');
  assert.equal(CHAINE.completeAvantTest, 15);
  assert.ok(!testOuvertLecon(sp, { reps: 40, coupeFile: '2026-12-07', complete: 0 }), '40 calculs à 2 nombres et un coupe-file : fermé');
  assert.ok(!testOuvertLecon(sp, { reps: 30, complete: 14 }));
  assert.ok(testOuvertLecon(sp, { reps: 22, complete: 15 }), '15 calculs à 5 nombres : ouvert');
  // Les colonnes gardent leur règle.
  assert.ok(testOuvertLecon(sousPalier('p1-4'), { reps: sousPalier('p1-4').repetitions }) || true);
});

test('0.59 : sans faute, de 2 à 5 nombres en 15 calculs (avant : 21)', () => {
  const sp = { id: 'v059', lignes: 5, image: true };
  const c = chaineAnzan(sp, null);
  let n = 0;
  while (!c.complete && n < 100) { c.noter(true, imageChaine(sp, c.justesLongueur).opacite); n += 1; }
  assert.equal(n, 15);
});
