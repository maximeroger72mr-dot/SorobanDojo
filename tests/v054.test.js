// 0.54 : rampes, leçons et exercices manquants (audit des exercices 0.51 ; voir SPECS.md, 0.54.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avecGraine } from '../src/core/hasard.js';
import { sousPalier, genererExercice } from '../src/core/curriculum.js';
import { seuilVitesseLecon } from '../src/core/minitest.js';
import { kyuDeLecon } from '../src/core/parcours.js';
import { tirerReste, resteJuste, tirerArrondi, arrondiJuste } from '../src/core/sprints.js';
import { ticket, pourcentage, facture } from '../src/core/quotidien.js';
import { genererDenpyo } from '../src/core/denpyo.js';

test('0.54 : l\'allure monte par marches en p9, et la piste × ÷ passe par l\'allure du 3e kyū', () => {
  const s = (id) => seuilVitesseLecon(sousPalier(id)).seuil;
  const colonnes = ['p8-3c', 'p9-t1', 'p9-t2', 'p9-1', 'p9-t3', 'p9-2'].map(s);
  for (let i = 1; i < colonnes.length; i++) assert.ok(colonnes[i - 1] / colonnes[i] <= 1.3, `colonnes : ${colonnes.join(' → ')}`);
  for (const [a, b, c] of [['p8-5', 'p8-5c', 'p9-3'], ['p8-8', 'p8-8c', 'p9-5']]) {
    assert.ok(s(a) > s(b) && s(b) > s(c), `${a} ${s(a)} → ${b} ${s(b)} → ${c} ${s(c)}`);
    assert.equal(kyuDeLecon(b), 3);
  }
  for (const id of ['p9-t1', 'p9-t2', 'p4-5a', 'p5-3a']) {
    const ex = avecGraine(1, () => genererExercice(sousPalier(id), {}, {}));
    assert.equal(ex.lignes.reduce((v, l) => (l.op === '+' ? v + l.n : v - l.n), 0), ex.resultat, id);
  }
});

test('0.54 : p1-1 sur une ou deux tiges ; plus de total net qui revient sans cesse', () => {
  avecGraine(4, () => {
    for (const id of ['p1-1', 'p2-2', 'p2-5']) {
      const nets = {};
      let deux = 0;
      for (let i = 0; i < 300; i++) {
        const ex = genererExercice(sousPalier(id), {}, {});
        nets[ex.resultat - ex.lignes[0].n] = (nets[ex.resultat - ex.lignes[0].n] ?? 0) + 1;
        if (ex.lignes.slice(1).some((l) => l.n >= 10)) deux += 1;
        if (id === 'p1-1') for (const m of ex.motifs) assert.ok(m.endsWith(':direct') && m.startsWith('+'), m);
      }
      assert.ok(Math.max(...Object.values(nets)) / 300 <= 0.22, `${id} : ${JSON.stringify(nets)}`);
      if (id === 'p1-1') assert.ok(deux > 90, `p1-1 : ${deux} colonnes sur deux tiges`);
    }
  });
});

test('0.54 : reste et arrondi, niveau 2', () => {
  avecGraine(6, () => {
    for (let i = 0; i < 300; i++) {
      const q = tirerReste(null, 2);
      assert.ok(q.b >= 11 && q.b <= 29 && q.r < q.b && q.a === q.b * q.q + q.r);
      assert.ok(resteJuste(q, `${q.q} ${q.r}`));
      const a = tirerArrondi(null, 2);
      assert.ok(a.rang >= 0 && a.rang <= 4);
      assert.ok(arrondiJuste(a, a.resultat));
      assert.ok(!arrondiJuste(a, a.resultat + 10 ** -a.rang));
    }
  });
});

test('0.54 : au quotidien, niveau 2 exact au centime', () => {
  avecGraine(8, () => {
    for (let i = 0; i < 500; i++) {
      const t = ticket(2);
      assert.ok(t.lignes.length >= 8 && t.lignes.length <= 12);
      assert.equal(Math.round(t.resultat * 100), t.echelles.reduce((a, b) => a + b, 0));
      const p = pourcentage(2);
      assert.ok(Math.abs(p.resultat * 100 - Math.round(p.resultat * 100)) < 1e-6, p.texte.join(' '));
      const f = facture(2);
      assert.ok(f.texte.length - 2 >= 4);
    }
  });
});

test('0.54 : denpyō : chaque problème additionne une ligne sur 10 bordereaux', () => {
  avecGraine(2, () => {
    const { liasse, problemes } = genererDenpyo({ nb: 15, min: 3, max: 4 });
    assert.equal(problemes.length, 15);
    for (const p of problemes) {
      const { debut, fin, ligne } = p.denpyo;
      assert.equal(fin - debut + 1, 10);
      assert.equal(p.resultat, liasse.slice(debut - 1, fin).reduce((t, b) => t + b[ligne - 1], 0));
    }
  });
});
