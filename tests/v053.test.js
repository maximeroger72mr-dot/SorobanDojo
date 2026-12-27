// 0.53 : équilibre du parcours (audit des exercices 0.51 ; voir SPECS.md, 0.53.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avecGraine, alea } from '../src/core/hasard.js';
import { SOUS_PALIERS, sousPalier, pisteDe } from '../src/core/curriculum.js';
import { kyuDeLecon, plafondColonnes, PREREQUIS } from '../src/core/parcours.js';
import { proposerResultat, passeControles } from '../src/core/controles.js';
import { bilanFeuille } from '../src/core/minaoshi.js';

const valides = (ids) => Object.fromEntries(ids.map((id) => [id, { valide: '2026-11-01', reps: 20, justes: 20, hist: [] }]));

test('0.53 : la piste colonnes ne prend pas plus de deux kyū d\'avance sur la piste × ÷', () => {
  assert.equal(kyuDeLecon('p8-t1'), 6);
  assert.equal(kyuDeLecon('p8-3'), 4);
  assert.equal(kyuDeLecon('p9-1'), 2);
  assert.equal(kyuDeLecon('p5-5'), 10);
  // Toutes les colonnes jusqu'au 7e kyū, aucune leçon × ÷ : p8-t1 (6e kyū) attend les × ÷ du 8e.
  const colonnes7 = PREREQUIS[7].filter((id) => pisteDe(sousPalier(id)) === 'colonnes');
  const d = { paliers: valides(colonnes7), reglages: {} };
  const p = plafondColonnes(d, sousPalier('p8-t1'));
  assert.equal(p.ok, false);
  assert.equal(p.kyu, 8);
  assert.match(p.raison, /× ÷ du 8e kyū/);
  assert.ok(plafondColonnes(d, sousPalier('p5-5')).ok, 'avant le 6e kyū, pas de plafond');
  // Les × ÷ du 8e kyū faits : p8-t1 s'ouvre ; p8-3 (4e kyū) attend encore ceux du 6e.
  // (tables prêtes : les 81 produits justes et rapides, sinon le plafond se lève, voir 0.58 ci-dessous)
  const tables = {};
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) tables[`${a}x${b}`] = { essais: 3, erreurs: 0, hist: [{ ok: 1, t: 1.2 }, { ok: 1, t: 1.1 }, { ok: 1, t: 1.3 }] };
  const d8 = { paliers: valides(PREREQUIS[8]), reglages: {}, tables };
  assert.ok(plafondColonnes(d8, sousPalier('p8-t1')).ok);
  assert.equal(plafondColonnes(d8, sousPalier('p8-3')).kyu, 6);
  // 0.58 (audit 0.57 A4-02) : × ÷ retenues par les SEULES tables (4 produits à revoir) : les colonnes avancent.
  const lents = { ...tables };
  for (const c of ['6x7', '7x8', '6x8', '4x7']) lents[c] = { essais: 3, erreurs: 0, hist: [{ ok: 1, t: 3 }, { ok: 1, t: 3.2 }, { ok: 1, t: 2.9 }] };
  const p8 = plafondColonnes({ ...d8, tables: lents }, sousPalier('p8-3'));
  assert.ok(p8.ok && p8.tablesSeules, JSON.stringify(p8));
  assert.ok(plafondColonnes({ ...d, reglages: { decouverte: true } }, sousPalier('p9-2')).ok, 'mode découverte : tout ouvert');
  assert.ok(plafondColonnes(d, sousPalier('p6-1')).ok, 'la piste × ÷ n\'est pas plafonnée');
});

test('0.53 : anzan à 2 et 3 chiffres rattaché aux chiffres maîtrisés ; pa-5 à 2 s', () => {
  const sp = (id) => SOUS_PALIERS.find((s) => s.id === id);
  assert.equal(sp('pa-5').duree, 2);
  assert.equal(sp('pa-7').apres, 'p5-5');
  assert.equal(sp('pa-8').apres, 'p5-5');
  for (const id of ['pa-9', 'pa-10']) {
    assert.equal(sp(id).apres, 'p8-t1');
    assert.ok(sousPalier(sp(id).apres).chiffres >= sp(id).chiffres, `${id} : pas plus de chiffres qu'au soroban`);
  }
});

test('0.53 : « juste ou faux » montre des fautes que les contrôles ne voient pas ; la mini-feuille ne les reproche pas', () => {
  avecGraine(9, () => {
    let invisibles = 0;
    let faux = 0;
    for (let i = 0; i < 2000; i++) {
      const lignes = [{ op: '+', n: 300 + Math.floor(alea() * 600) }, { op: '+', n: 100 + Math.floor(alea() * 800) }, { op: '-', n: 100 + Math.floor(alea() * 200) }];
      const r = lignes[0].n + lignes[1].n - lignes[2].n;
      const p = proposerResultat(lignes, r, alea, { invisibles: 0.2 });
      if (p.juste) { assert.equal(p.propose, r); continue; }
      faux += 1;
      assert.notEqual(p.propose, r);
      if (p.defaut === 'invisible') { invisibles += 1; assert.ok(passeControles(lignes, p.propose).ok); } else assert.ok(!passeControles(lignes, p.propose).ok);
    }
    assert.ok(invisibles / faux > 0.12 && invisibles / faux < 0.28, `${invisibles} sur ${faux}`);
  });
  const lignes = [{ op: '+', n: 432 }, { op: '+', n: 251 }];
  const b = bilanFeuille([
    { lignes, attendu: 683, premiere: 693, finale: 693, jugement: null }, // tige des dizaines : invisible
    { lignes, attendu: 683, premiere: 684, finale: 684, jugement: null }, // unités : visible, manquée
  ]);
  assert.equal(b.invisibles, 1);
  assert.equal(b.manquees, 1);
});

test('0.53 : acharnement : seuil relatif au produit, 3 rapides sur 4, gain affiché', async () => {
  const { seuilAcharnement, creerAcharnement } = await import('../src/core/tables.js');
  const st = (t) => ({ hist: Array(6).fill({ ok: true, t }) });
  assert.equal(seuilAcharnement({ '7x8': st(2.3) }, '7x8'), 1.85, '80 % de 2,3 s');
  assert.equal(seuilAcharnement({ '7x8': st(4) }, '7x8'), 2, 'jamais au-dessus de 2 s');
  assert.equal(seuilAcharnement({ '7x8': st(1.2) }, '7x8'), 1.5, 'jamais sous 1,5 s');
  assert.equal(seuilAcharnement({}, '7x8'), 2, 'jamais vu : 2 s');
  const a = creerAcharnement([[7, 8]], undefined, { '7x8': st(2.3) });
  for (const t of [1.7, 2.1, 1.8, 1.6]) { a.suivant(); a.repondre(true, t); }
  const e = a.etat();
  assert.equal(e.fini, true, '3 sous 1,85 s sur les 4 dernières, malgré une hésitation');
  assert.deepEqual(e.gains['7x8'], { avant: 2.3, apres: 1.75 });
});
