// 0.59.1 : verdict d'examen lisible (réussi ou non, pourcentage, seuil).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chiffresVerdict, SEUIL, SOCLE } from '../src/core/examen.js';

test('verdict : justes demandées, manque et marge', () => {
  const v = chiffresVerdict(28, 43);
  assert.equal(v.requis, 31);
  assert.equal(v.reussi, false);
  assert.equal(v.manque, 3);
  assert.equal(v.marge, 0);
  assert.equal(v.seuilPct, 70);
  const ok = chiffresVerdict(38, 43);
  assert.equal(ok.reussi, true);
  assert.equal(ok.pct, 88);
  assert.equal(ok.marge, 7);
});

test('verdict : un échec ne s\'affiche jamais au-dessus du seuil (pourcentage arrondi vers le bas)', () => {
  for (let total = 1; total <= 200; total++) {
    for (let justes = 0; justes <= total; justes++) {
      for (const seuil of [SEUIL, SOCLE.seuil]) {
        const v = chiffresVerdict(justes, total, seuil);
        assert.equal(v.reussi, justes >= Math.ceil(total * seuil));
        if (!v.reussi) assert.ok(v.pct < v.seuilPct, `${justes}/${total} affiché ${v.pct} %`);
        else assert.ok(v.pct >= v.seuilPct, `${justes}/${total} affiché ${v.pct} %`);
      }
    }
  }
  assert.equal(chiffresVerdict(30, 30).pct, 100);
  assert.equal(chiffresVerdict(0, 0).reussi, false);
});
