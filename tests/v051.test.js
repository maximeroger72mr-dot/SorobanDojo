// 0.51 : ce qui demande de la vitesse ralentit après des échecs répétés, hors examens (voir SPECS.md, 0.51.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echecsDeSuite, facteurAllegement, apresBloc } from '../src/core/allegement.js';
import { dicteeApresReponse, reglagesApresDescente, palierFinSerie, PALIERS_DICTEE_SOROBAN, paliersSoroban } from '../src/core/dicteeAnzan.js';

test('0.51 : dictée : chaque erreur ralentit la suivante, deux de suite font redescendre d\'un palier', () => {
  let e = { debit: 1, pause: 0.6, fautes: 0 };
  e = dicteeApresReponse(e, false);
  assert.deepEqual(e, { debit: 0.9, pause: 0.9, fautes: 1, suite: 0, descendre: false });
  const juste = dicteeApresReponse(e, true);
  assert.deepEqual(juste, { debit: 0.9, pause: 0.9, fautes: 0, suite: 1, descendre: false }, 'une réponse juste ne réaccélère pas');
  e = dicteeApresReponse(e, false);
  assert.equal(e.descendre, true);
  assert.equal(e.fautes, 0, 'le compte repart après la descente');
  for (let i = 0; i < 10; i++) e = dicteeApresReponse(e, false);
  assert.equal(e.debit, 0.7, 'jamais plus lent que « lent »');
  assert.equal(e.pause, 2);
  // Descente : les réglages du palier, sans perdre le ralentissement accordé.
  const r = reglagesApresDescente({ chiffres: 2, nombres: 10, debit: 0.81, pause: 1.2, questions: 5 }, { chiffres: 2, nombres: 7, debit: 1, pause: 0.8 });
  assert.deepEqual(r, { chiffres: 2, nombres: 7, debit: 0.81, pause: 1.2, questions: 5 });
  // Fin de série : pas de seconde descente (ni de montée) si l'on est déjà redescendu pendant la série.
  assert.equal(palierFinSerie(4, 0, 5, 8, true), 4);
  assert.equal(palierFinSerie(4, 0, 5, 8, false), 3);
  assert.equal(palierFinSerie(4, 5, 5, 8, false), 5);
});

test('0.51 : dictée sur soroban : un palier à 7 nombres entre 5 et 10, jamais deux marches d\'un coup', () => {
  for (let i = 1; i < PALIERS_DICTEE_SOROBAN.length; i++) {
    const [a, b] = [PALIERS_DICTEE_SOROBAN[i - 1], PALIERS_DICTEE_SOROBAN[i]];
    if (a.chiffres !== b.chiffres) continue;
    assert.ok(b.nombres - a.nombres <= 3, `palier ${i} : ${a.nombres} → ${b.nombres} nombres`);
  }
  // 0.62 : 8 nombres entre 7 et 10.
  assert.deepEqual(paliersSoroban(2).filter((p) => p.chiffres === 2).map((p) => p.nombres), [5, 5, 7, 8, 10, 10]);
});

test('0.51 : sprints et blocs : moins forcés après deux échecs de suite', () => {
  assert.equal(echecsDeSuite([true, false, false]), 2);
  assert.equal(echecsDeSuite([false, true]), 0);
  assert.equal(facteurAllegement(1), 1);
  assert.equal(facteurAllegement(2), 1.04);
  assert.equal(facteurAllegement(9), 1.12);
  let s = apresBloc(undefined, false);
  assert.deepEqual(s, { echecs: 1, facteur: 1, allege: false });
  s = apresBloc(s, false);
  assert.deepEqual(s, { echecs: 2, facteur: 1.05, allege: true });
  s = apresBloc(s, true);
  assert.deepEqual(s, { echecs: 0, facteur: 1.05, allege: false }, 'un bloc réussi garde l\'allure qui passe');
  for (let i = 0; i < 9; i++) s = apresBloc(s, false);
  assert.equal(s.facteur, 1.15);
});
