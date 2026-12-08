import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ligneDizainesDeblocage } from '../src/core/generateur.js';
import { famille } from '../src/core/motifs.js';

const directs = famille('direct');
const plus = famille('grand').filter((c) => c.startsWith('+'));
const moins = famille('grand').filter((c) => c.startsWith('-'));
const dizaines = (v) => Math.floor(v / 10) % 10;

test('0.56.5 : marathon de grands amis en addition, dizaines à 4 (+1 = petit ami, non permis) : ligne de déblocage', () => {
  const autorises = new Set([...directs, ...plus]);
  for (let k = 0; k < 30; k++) {
    const t = ligneDizainesDeblocage(247, [], { chiffres: 1, cibles: plus, autorises });
    assert.ok(t && t.deblocage, 'la tige à 4 bloque les retenues');
    assert.ok(![4, 9].includes(dizaines(t.resultat)), `jamais vers une autre tige bloquée (${t.resultat})`);
    assert.ok(t.motifs.every((m) => autorises.has(m)));
  }
  assert.equal(ligneDizainesDeblocage(237, [], { chiffres: 1, cibles: plus, autorises }), null, 'tige à 3 : rien à débloquer');
});

test('0.56.5 : grands amis en soustraction, total épuisé (sous 10) : on recharge les dizaines', () => {
  const autorises = new Set([...directs, ...moins]);
  const t = ligneDizainesDeblocage(7, [], { chiffres: 1, cibles: moins, autorises });
  assert.ok(t && t.op === '+' && dizaines(t.resultat) !== 0 && dizaines(t.resultat) !== 5);
  assert.ok(ligneDizainesDeblocage(257, [], { chiffres: 1, cibles: moins, autorises }), 'tige à 5 : −1 = petit ami, bloquée');
  assert.equal(ligneDizainesDeblocage(237, [], { chiffres: 1, cibles: moins, autorises }), null);
});
