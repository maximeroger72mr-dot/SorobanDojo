// 0.66 : journal des colonnes, temps par colonne, planche du jour (enquête sur les gestes).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };
const { SOUS_PALIERS, sousPalier } = await import('../src/core/curriculum.js');
const j = await import('../src/core/journal.js');
const e = await import('../src/core/enquete.js');
const { avecGraine, alea } = await import('../src/core/hasard.js');

function eleve(fin = 'p4-5') {
  const ordre = sousPalier(fin).ordre;
  const paliers = {};
  for (const s of SOUS_PALIERS) if (s.ordre <= ordre && !/^p[67]/.test(s.id) && s.type !== 'anzan') paliers[s.id] = { reps: 20, justes: 20, valide: '2026-11-01' };
  return { sessions: [], paliers, motifs: {}, reglages: { objectifMinutes: 30 }, records: {}, drills: {}, feuilles: [], tables: {} };
}

test('journal : les lignes se relisent telles quelles, avec leurs gestes', () => {
  const lignes = [{ op: '+', n: 578 }, { op: '-', n: 79 }, { op: '+', n: 12 }];
  assert.equal(j.texteLignes(lignes), '578-79+12');
  assert.deepEqual(j.lireLignes('578-79+12'), lignes);
  const c = j.lireColonne({ l: '8+7+2', r: 17 });
  assert.deepEqual([c.juste, c.u, c.format, c.gestes['+7:grand']], [true, 3, '3x1', 1]);
  assert.equal(j.lireColonne({ l: '8+7+2', r: 7 }).juste, false);
  const t = j.lireColonne({ l: '8+7+2', r: 17, d: 1 });
  assert.deepEqual([t.u, t.format], [2, '2x1'], 'la valeur déjà posée ne compte pas');
  assert.ok(!j.journalisable({ type: 'addsub', lignes, decimales: 2 }) && j.journalisable({ type: 'addsub', lignes }));
});

test('temps absurde : une pause de deux minutes sort de la feuille, une colonne difficile y reste', () => {
  const n = { ms: 18000, u: 10 };
  const pause = j.absences([n, n, { ms: 138000, u: 10 }, n, n]);
  assert.deepEqual(pause.ecartes, [2]);
  assert.equal(pause.enTrop, 120000);
  assert.deepEqual(j.absences([n, n, { ms: 42000, u: 10 }, n, n]).ecartes, [], 'hésiter ou recommencer, c\'est du temps de calcul');
  assert.deepEqual(j.absences([{ ms: 2000, u: 1 }, { ms: 2000, u: 1 }, { ms: 9000, u: 1 }, { ms: 2000, u: 1 }]).ecartes, [], 'quelques secondes ne sont pas une absence');
});

test('journal : à la lecture, pauses, fenêtre quittée, feuilles recopiées et lièvre ne comptent pas', () => {
  const x = (o = {}) => ({ date: '2027-01-04', src: 'planche', l: '12+21+11', r: 44, ms: 12000, ...o });
  const l = [...Array(6).fill(0).map(() => x()), x({ ms: 130000 }), x({ ms: 1000 }), x({ abs: 1 }), x({ src: 'lievre', ms: 0 }), x({ r: 45 }), x({ rejeu: 1 })];
  assert.equal(j.colonnesChronometrees(l).length, 6);
  assert.equal(j.colonnesRepondues(l).length, 11, 'la justesse, elle, compte partout (sauf une planche rejouée)');
});

test('planche du jour : 16 colonnes, quatre gestes suivis seuls amis de leur colonne, rien ne les annonce', () => {
  const d = eleve();
  const suivis = e.gestesSuivis(d, '2027-01-04');
  assert.equal(new Set(suivis).size, 4);
  assert.deepEqual(e.gestesSuivis(d, '2027-01-04'), suivis, 'les mêmes toute la journée');
  const vus = new Set();
  for (let k = 1; k <= 12; k++) {
    const date = `2027-01-${String(k).padStart(2, '0')}`;
    const p = e.genererPlancheJour(d, date, 1000 + k);
    assert.equal(p.colonnes.length, e.COLONNES_JOUR);
    assert.equal(p.bilan, null, 'l\'écran ne dit pas quels gestes reviennent');
    const s = p.colonnes.filter((c) => c.suivi);
    assert.equal(s.length, 12);
    for (const c of s) {
      vus.add(c.suivi);
      assert.ok(c.motifs.filter((m) => m === c.suivi).length >= 1, `${c.suivi} absent`);
      assert.equal(c.lignes.length >= 4 && c.lignes.length <= 6, true);
    }
    const purs = s.filter((c) => c.motifs.filter((m) => m === c.suivi).length >= 2 && c.motifs.every((m) => m === c.suivi || m.endsWith(':direct')));
    assert.ok(purs.length >= 11, `${purs.length} colonnes nettes sur 12 (${date})`);
  }
  assert.ok(vus.size >= 15, `sans données, tous les gestes ont leur chance (${vus.size} vus en 12 jours)`);
});

test('enquête : un geste lent et un geste peu fiable ressortent ; le lent est suivi plus souvent', () => {
  const d = eleve();
  d.colonnesJournal = [];
  avecGraine(66, () => {
    for (let k = 1; k <= 20; k++) {
      const date = `2027-01-${String(k).padStart(2, '0')}`;
      for (const c of e.genererPlancheJour(d, date, 500 + k).colonnes) {
        const n = (g) => c.motifs.filter((m) => m === g).length;
        const u = c.lignes.reduce((t, l) => t + String(l.n).length, 0);
        const amis = c.motifs.filter((m) => !m.endsWith(':direct')).length;
        const s = (u * 1.04 + amis * 2 + n('+7:grand') * 2) * (0.85 + 0.3 * alea());
        const faux = alea() < 0.04 + 0.12 * n('-4:grand');
        d.colonnesJournal.push({ date, src: 'planche', l: j.texteLignes(c.lignes), r: c.resultat + (faux ? 1 : 0), ms: s * 1000 });
      }
    }
  });
  const gestes = [...new Set(d.colonnesJournal.flatMap((x) => Object.keys(j.lireColonne(x).gestes)))].filter((g) => !g.endsWith(':direct'));
  const premier = (sorte, l) => { const p = e.ponderer(l, gestes, sorte); return gestes[p.effet.indexOf(Math.max(...p.effet))]; };
  assert.equal(premier('temps', j.colonnesChronometrees(d.colonnesJournal)), '+7:grand');
  assert.equal(premier('erreurs', j.colonnesRepondues(d.colonnesJournal)), '-4:grand');
  const jours = Array.from({ length: 8 }, (_, k) => e.gestesSuivis(d, `2027-02-0${k + 1}`));
  assert.ok(jours.filter((s) => s.includes('+7:grand')).length >= 6, 'le geste lent est suivi presque chaque jour');
});

test('séance : la planche du jour remplace les deux gestes et se coche ; trop peu de gestes : comme avant', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-04T10:00:00').getTime() });
  localStorage.setItem('soroban-progression', JSON.stringify({ ...eleve(), version: 2 }));
  const pr = await import('../src/core/progression.js');
  await pr.chargerProgression();
  const { plan, planSur } = await import('../src/modules/seance.js');
  const d = pr.progression();
  const p = plan(d, Date.now());
  const it = p.essentiel.filter((x) => x.blocSeance === 'gestes');
  assert.deepEqual(it.map((x) => x.titre), ['Planche du jour']);
  assert.ok(!/suspect|lent|enquête|fiable/i.test(JSON.stringify(it)), 'présentée comme une planche ordinaire');
  await pr.commencerSeance({ decision: p.decision, gesteBloc: p.gesteBloc, gestesCibles: p.gestesCibles, blocIds: p.blocIds, prevus: p.prevus, minutesPrevues: p.minutesPrevues, pointsPrevus: p.pointsPrevus, partie: p.partie });
  t.mock.timers.tick(60000);
  await pr.noterColonnes('planche', [{ ex: { type: 'addsub', lignes: j.lireLignes('12+21') }, reponse: 33, ms: 9000.4, e: '+1:direct', v: null, abs: false }, { ex: { type: 'mul', a: 2, b: 3 }, reponse: 6, ms: 1 }]);
  assert.deepEqual(d.colonnesJournal.map(({ horodatage, ...x }) => x), [{ date: '2027-01-04', src: 'planche', l: '12+21', r: 33, ms: 9000, e: '+1:direct' }]);
  await pr.enregistrerSession({ module: 'planches', mode: 'appris', reglages: { ...it[0].aller[1] }, total: 16, justes: 15, dureeMs: 300000 });
  const s = pr.seanceEnCours();
  const suite = planSur(d, s.debut, s);
  assert.deepEqual(suite.essentiel.map((x) => x.titre), p.essentiel.map((x) => x.titre));
  assert.ok(suite.essentiel.find((x) => x.titre === 'Planche du jour').fait);
  assert.equal(e.enquetePossible(eleve('p2-1')), false);
});
