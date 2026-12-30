// 0.65.1 : retours de l'élève du 30 décembre.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { SOUS_PALIERS, sousPalier, genererExercice } = await import('../src/core/curriculum.js');
const { avecGraine } = await import('../src/core/hasard.js');
const { PREKYU } = await import('../src/core/examen.js');
const { analyserPerte } = await import('../src/core/diagnostic.js');

test('0.65.1 : la première opération ne tombe plus sur une centaine ronde sans ami (578 − 78)', () => {
  // Poids d'un élève en cours de route : les gestes n'ont pas tous le même retard (c'est là que 500 était le plus tiré).
  const poids = { '-1:grand': 3, '-2:grand': 2, '-9:grand': 0.5 };
  avecGraine(651, () => {
    for (const id of ['p4-4', 'p4-5', 'p5-5']) {
      let rondes = 0;
      let nues = 0;
      let sansAmi = 0;
      let suite = 0;
      let avant = false;
      for (let k = 0; k < 400; k++) {
        const ex = genererExercice(sousPalier(id), poids);
        const [a, b] = ex.lignes;
        const ronde = (a.n + (b.op === '+' ? b.n : -b.n)) % 100 === 0;
        const ami = ex.motifsLignes[1].some((m) => !m.endsWith(':direct'));
        if (ronde) rondes += 1;
        if (ronde && !ami) nues += 1;
        if (!ami) sansAmi += 1;
        if (ronde && avant) suite += 1;
        avant = ronde;
      }
      assert.ok(nues <= 2, `${id} : ${nues} centaines rondes sans ami sur 400`);
      assert.ok(rondes <= 40 && suite <= 1, `${id} : ${rondes} centaines rondes, ${suite} de suite`);
      if (id === 'p4-4') assert.ok(sansAmi <= 4, `${sansAmi} premières opérations sans grand ami`);
    }
  });
});

test('0.65.1 : toutes les leçons de colonnes d\'avant le 10e kyū sont rangées sous leur grade préparatoire', () => {
  const rangees = PREKYU.flatMap((g) => g.lecons);
  assert.equal(new Set(rangees).size, rangees.length, 'aucune leçon deux fois');
  const fin = sousPalier('p5-5').ordre;
  const attendues = SOUS_PALIERS.filter((s) => !s.mental && s.ordre <= fin && s.palier.id !== 'p0').map((s) => s.id);
  assert.deepEqual(rangees, attendues, 'même contenu, même ordre que le parcours');
});

test('0.65.1 : « Tenir une image » et « Photo : 1 tige » ne reviennent plus en révision, même déjà en cours', async () => {
  globalThis.localStorage ??= { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };
  const p = await import('../src/core/progression.js');
  await p.chargerProgression();
  const carte = () => ({ valide: '2026-11-01', carte: { boite: 2, echeance: '2020-01-01' }, hist: [] });
  const d = p.progression();
  Object.assign(d.paliers, { 'pa-1': carte(), 'pa-3': carte(), 'p1-a': carte() });
  assert.deepEqual(p.revisionsDues().sort(), ['p1-a', 'pa-1'], '1 tige reste tant que 2 tiges n\'est pas validée');
  d.paliers['pa-2'] = carte();
  assert.deepEqual(p.revisionsDues().sort(), ['p1-a', 'pa-2']);
});

test('0.65.1 : perdu au lièvre : retard, ligne sautée, geste prouvé, ou rien de sûr', () => {
  const col = (...ns) => ({ type: 'addsub', lignes: ns.map((n) => ({ op: n < 0 ? '-' : '+', n: Math.abs(n) })), resultat: ns.reduce((a, b) => a + b, 0) });
  const c = col(3, 9, 4, 7, -6); // 3, 12, 16, 23, 17
  const t = (l, v) => { const r = analyserPerte(c, l, v); return [r.type, r.ligne]; };
  assert.deepEqual(t(3, 16), ['retard', 2]);
  assert.deepEqual(t(3, 23), ['juste', 3]);
  assert.deepEqual(t(2, 23), ['juste', 2], 'la ligne suivante, déjà visible, a pu être posée');
  assert.deepEqual(t(3, 14), ['oubliee', 1], '23 − 9 : la ligne 2 sautée');
  assert.deepEqual(t(3, NaN), ['inconnu', null]);
  assert.deepEqual(t(3, 0), ['inconnu', null]);
  assert.equal(analyserPerte(c, 3, NaN).attendu, 23);
  // 45 + 27 : 65 après les dizaines, la main n'a pas fini la ligne.
  assert.deepEqual((({ type, ligne }) => [type, ligne])(analyserPerte(col(45, 27, 12), 1, 65)), ['retard', 0]);
  // 8 + 7 = 15 : la dizaine oubliée laisse 5.
  const g = analyserPerte(col(8, 7, 2), 1, 5);
  assert.deepEqual([g.type, g.ligne, g.motifs], ['geste', 1, ['+7:grand']]);
});
