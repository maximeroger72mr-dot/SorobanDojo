// 0.62 : dictée : « Je suis perdu », départ en pleine dictée qui compte, échauffement, palier de 8 nombres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALIERS_DICTEE_SOROBAN, PALIERS_DICTEE_SOROBAN_052, palierEchauffement, paliersSoroban } from '../src/core/dicteeAnzan.js';
import { migrerPaliersDictee } from '../src/core/progression.js';

test('dictée : un palier de 8 nombres entre 7 et 10, de 1 à 4 chiffres', () => {
  for (const c of [1, 2, 3, 4]) {
    const l = PALIERS_DICTEE_SOROBAN.filter((p) => p.chiffres === c).map((p) => p.nombres);
    assert.ok(l.indexOf(8) > l.indexOf(7) && l.indexOf(8) < l.indexOf(10), `${c} chiffre(s) : ${l}`);
  }
  assert.equal(PALIERS_DICTEE_SOROBAN.length - PALIERS_DICTEE_SOROBAN_052.length, 4);
  assert.deepEqual(paliersSoroban(1).map((p) => p.nombres), [5, 5, 5, 7, 8, 10, 10]);
});

test('dictée : le palier gardé garde son contenu après l\'ajout des paliers de 8 nombres (une fois)', () => {
  for (let i = 0; i < PALIERS_DICTEE_SOROBAN_052.length; i++) {
    const d = { reglages: { palierDicteeSoroban: i }, correctifs: ['dictee-0.52'] };
    migrerPaliersDictee(d);
    assert.deepEqual(PALIERS_DICTEE_SOROBAN[d.reglages.palierDicteeSoroban], PALIERS_DICTEE_SOROBAN_052[i]);
    migrerPaliersDictee(d);
    assert.deepEqual(PALIERS_DICTEE_SOROBAN[d.reglages.palierDicteeSoroban], PALIERS_DICTEE_SOROBAN_052[i], 'pas deux fois');
    assert.equal(d.correctifs.filter((c) => c === 'dictee-0.62').length, 1);
  }
  // Une sauvegarde d'avant la 0.52 : migrée une seule fois, directement vers la liste actuelle.
  const v = { reglages: { palierDicteeSoroban: 3 } };
  migrerPaliersDictee(v);
  assert.ok(v.correctifs.includes('dictee-0.52') && v.correctifs.includes('dictee-0.62'));
});

test('dictée : échauffement après plus de 3 jours sans dictée (un palier en dessous)', () => {
  assert.equal(palierEchauffement(5, '2026-12-15', '2026-12-20'), 4);
  assert.equal(palierEchauffement(5, '2026-12-17', '2026-12-20'), 5, '3 jours : pas d\'échauffement');
  assert.equal(palierEchauffement(5, null, '2026-12-20'), 5, 'première dictée');
  assert.equal(palierEchauffement(0, '2026-11-01', '2026-12-20'), 0, 'jamais sous le premier palier');
});
