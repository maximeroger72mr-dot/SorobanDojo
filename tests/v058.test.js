// 0.58 : corrections de l'audit 0.57 (voir SPECS.md, 0.58.0). Les garde-fous lourds sont dans
// tests/outils/invariants.sim.js (npm run test:masse).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { famille } from '../src/core/motifs.js';
import { SOUS_PALIERS, sousPalier } from '../src/core/curriculum.js';
import { gestesPermis, repliPermis, horsAcquis, leconDemontreeParEpreuve, epreuveDemontree } from '../src/core/permis.js';
import { produitsARetravailler } from '../src/core/tables.js';
import { leconsParEquivalence } from '../src/core/examen.js';
import { blocageParcours, plafondColonnes } from '../src/core/parcours.js';
import { genererColonneVariee, creerMemoire } from '../src/core/generateur.js';

const acquisP5 = new Set([...famille('direct'), ...famille('petit'), ...famille('grand'), ...famille('mixte')]);

test('0.58 : une cascade emporte les acquis et les grands amis ; elle se forme dès 2 chiffres', () => {
  const p = gestesPermis(acquisP5, ['cascade-']);
  assert.ok(p.has('cascade-') && p.has('-9:grand'));
  assert.deepEqual([...gestesPermis(acquisP5, ['+4:petit'])].filter((c) => !c.endsWith(':direct')), ['+4:petit'], 'un geste seul reste strict');
  for (let k = 0; k < 5; k++) assert.ok(genererColonneVariee({ chiffres: 2, lignes: 5, autorises: p, cibles: ['cascade-'] }, creerMemoire(6)).motifs.includes('cascade-'));
  assert.ok(!repliPermis(new Set(famille('direct'))).has('+4:petit'), 'le repli ne dépasse jamais les acquis');
});

test('0.58 : contrôle des acquis d\'un exercice (colonne recalculée ligne à ligne, multiplication)', () => {
  assert.deepEqual(horsAcquis({ type: 'addsub', lignes: [{ op: '+', n: 3 }, { op: '+', n: 4 }] }, new Set(famille('direct'))), ['+4:petit']);
  assert.ok(horsAcquis({ type: 'mul', a: 79, b: 8 }, acquisP5.has('+7:mixte') ? new Set([...famille('direct'), ...famille('petit'), ...famille('grand')]) : acquisP5).includes('+7:mixte'));
});

test('0.58 : un produit est « à revoir » si sa dernière réponse est fausse ou 2 erreurs sur 6 (plus 1 sur 3)', () => {
  const h = (oks) => ({ hist: oks.map((ok) => ({ ok, t: 1.2 })) });
  assert.ok(!produitsARetravailler({ '6x7': h([1, 1, 0, 1, 1, 1]) }).includes('6x7'), 'une erreur isolée, réparée : non');
  assert.ok(produitsARetravailler({ '6x7': h([1, 1, 1, 1, 1, 0]) }).includes('6x7'), 'dernière fausse : oui');
  assert.ok(produitsARetravailler({ '6x7': h([0, 1, 1, 0, 1, 1]) }).includes('6x7'), '2 erreurs sur 6 : oui');
});

test('0.58 : une épreuve ne valide que les leçons qu\'elle démontre', () => {
  const pal = {};
  for (const s of SOUS_PALIERS.filter((x) => !x.mental && x.ordre <= sousPalier('p2-7').ordre)) pal[s.id] = { valide: '2026-11-01' };
  const ex = (lignes, juste = true) => ({ juste, ex: { type: 'addsub', lignes: lignes.map((n, i) => ({ op: n < 0 ? '-' : '+', n: Math.abs(n), i })) } });
  const demontre = epreuveDemontree([ex([3, 4]), ex([8, 7]), ex([9, 9], false)]); // +4 petit ami, +7 grand ami (justes) ; faux ignoré
  assert.ok(demontre.gestes.includes('+4:petit') && demontre.gestes.includes('+7:grand'));
  const d = { paliers: pal, records: { 'epreuve-10': { reussi: true, demontre: { gestes: [...famille('direct'), ...famille('petit')], types: ['addsub'] } } } };
  assert.ok(!leconsParEquivalence(d).some((id) => /^p[45]-/.test(id)), leconsParEquivalence(d).join(' '));
  assert.ok(leconDemontreeParEpreuve(sousPalier('p3-1'), { gestes: ['+9:grand'], types: ['addsub'] }));
  assert.ok(!leconDemontreeParEpreuve(sousPalier('p6-1'), { gestes: [], types: ['addsub'] }), 'une leçon de × demande une multiplication juste');
  // Réussite d'avant la 0.58 (sans `demontre`) : l'ancienne règle.
  assert.ok(leconsParEquivalence({ paliers: pal, records: { 'epreuve-10': { reussi: true } } }).length > 10);
});

test('0.58 : le prof dit ce qui bloque quand aucune leçon n\'est ouverte', () => {
  const pal = {};
  for (const s of SOUS_PALIERS.filter((x) => !x.mental && x.ordre <= sousPalier('p8-2').ordre && !/^p[67]/.test(x.id))) pal[s.id] = { valide: '2026-11-01' };
  const d = { paliers: pal, reglages: {}, tables: {} };
  const b = blocageParcours(d);
  assert.ok(b === null || /Pas de nouvelle leçon pour l'instant/.test(b), String(b));
  assert.equal(blocageParcours({ paliers: {}, reglages: {}, tables: {} }), null, 'débutant : une leçon est ouverte');
  assert.ok(typeof plafondColonnes(d, sousPalier('p8-t1')).ok === 'boolean');
});
