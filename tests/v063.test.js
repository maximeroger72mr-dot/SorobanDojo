// 0.63 : la séance en 5 blocs : deux gestes gardés jusqu'à l'acquis, paliers de chiffres, rotation.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };
const { SOUS_PALIERS, sousPalier } = await import('../src/core/curriculum.js');
const c = await import('../src/core/cinqBlocs.js');
const DATE = '2026-12-16'; // un mercredi : hors de la fenêtre de l'examen blanc

/** Un élève qui a validé les leçons de colonnes jusqu'aux grands amis en addition. */
function eleve(temps = {}) {
  const fin = sousPalier('p4-5').ordre;
  const paliers = {};
  for (const s of SOUS_PALIERS) if (s.ordre <= fin && !/^p[67]/.test(s.id) && s.type !== 'anzan') paliers[s.id] = { reps: 20, justes: 20, valide: '2026-11-01' };
  const motifs = Object.fromEntries(Object.entries(temps).map(([k, t]) => [k, { essais: 20, erreurs: 0, hist: [], sem: { '2026-12-07': [t, t, t, t] } }]));
  return { sessions: [], paliers, motifs, reglages: { objectifMinutes: 30 }, records: {}, drills: {}, feuilles: [], tables: {} };
}
const planche = (date, proposition, { justes = 10, total = 10, chiffres = 1, allure = 2, cible } = {}) => ({ date, module: 'planches', mode: 'x', total, justes,
  reglages: { proposition, cible: cible ?? proposition.split(':').slice(1, 3).join(':'), chiffres, lignes: 5 }, dureeMs: (allure * total * 5 * chiffres + 1.5 * total) * 1000 });
const TEMPS = { '+8:grand': 2.6, '+7:grand': 2.5, '+5:grand': 2.2, '-9:grand': 1.2 };

test('budgets : 30 minutes = 2 + 8 + 10 + 6 + 4', () => {
  assert.deepEqual(c.budgets(30), { reveil: 2, gestes: 8, lecon: 10, format: 6, rotation: 4 });
});

test('gestes : les deux plus lents, jamais un geste déjà rapide ou sans mesure', () => {
  assert.deepEqual(c.gestesCibles(eleve(TEMPS), DATE), ['+8:grand', '+7:grand']);
  assert.deepEqual(c.gestesCibles(eleve({ '-9:grand': 1.2 }), DATE), []);
});

test('gestes : un geste commencé reste, même si un autre devient plus lent', () => {
  const d = eleve({ ...TEMPS, '+4:grand': 3 });
  d.sessions.push(planche('2026-12-14', 'geste:+8:grand:isoler'), planche('2026-12-14', 'geste:+7:grand:isoler'));
  assert.deepEqual(new Set(c.gestesCibles(d, DATE)), new Set(['+8:grand', '+7:grand']));
});

test('gestes : une étape ne se passe qu\'à 90 % de justes', () => {
  const d = eleve(TEMPS);
  assert.equal(c.suiviGeste(d, '+8:grand', DATE).etape.id, 'isoler');
  d.sessions.push(planche('2026-12-13', 'geste:+8:grand:isoler', { justes: 8 }));
  assert.equal(c.suiviGeste(d, '+8:grand', DATE).etape.id, 'isoler');
  d.sessions.push(planche('2026-12-14', 'geste:+8:grand:isoler', { justes: 9 }));
  assert.equal(c.suiviGeste(d, '+8:grand', DATE).etape.id, 'choisir');
});

test('gestes : acquis = juste et rapide, deux jours différents ; il laisse alors sa place', () => {
  const d = eleve(TEMPS);
  const n = c.etapesGeste(d);
  n.slice(0, -1).forEach((e, i) => d.sessions.push(planche(`2026-12-0${i + 1}`, `geste:+8:grand:${e.id}`, { chiffres: e.chiffres })));
  const vite = (date, allure) => planche(date, 'geste:+8:grand:accelerer', { chiffres: n.at(-1).chiffres, allure });
  d.sessions.push(vite('2026-12-10', 1.4), vite('2026-12-10', 1.4), vite('2026-12-11', 2));
  assert.equal(c.suiviGeste(d, '+8:grand', DATE).acquisLe, null, 'un seul jour rapide ne suffit pas');
  d.sessions.push(vite('2026-12-12', 1.4));
  assert.equal(c.suiviGeste(d, '+8:grand', DATE).acquisLe, '2026-12-12');
  assert.deepEqual(c.gestesCibles(d, DATE), ['+7:grand', '+5:grand']);
});

test('gestes : après 8 jours sans y arriver, le geste se repose', () => {
  const d = eleve(TEMPS);
  for (let j = 1; j <= 8; j++) d.sessions.push(planche(`2026-12-0${j}`, 'geste:+8:grand:isoler', { justes: 5 }));
  assert.ok(!c.gestesCibles(d, DATE).includes('+8:grand'));
});

test('chiffres : un de plus après deux planches justes, un de moins quand ça lâche', () => {
  const d = eleve(TEMPS);
  const { chiffres: c0, max } = c.palierChiffres(d, DATE);
  assert.equal(c0, Math.max(1, max - 1));
  assert.ok(max > c0);
  const f = (date, chiffres, o) => planche(date, 'format:juste', { chiffres, ...o });
  d.sessions.push(f('2026-12-01', c0));
  assert.equal(c.palierChiffres(d, DATE).chiffres, c0, 'une seule planche ne suffit pas');
  d.sessions.push(f('2026-12-02', c0));
  assert.equal(c.palierChiffres(d, DATE).chiffres, c0 + 1);
  d.sessions.push(f('2026-12-03', c0 + 1, { justes: 6 }), f('2026-12-04', c0 + 1, { justes: 6 }));
  assert.equal(c.palierChiffres(d, DATE).chiffres, c0);
});

test('rotation : la mémoire un jour sur deux, sinon ce qui attend depuis le plus longtemps', () => {
  const points = [{ titre: 'À revoir', minutes: 3, aller: ['erreurs'] }, { titre: 'Tables', minutes: 3, aller: ['drills', { tables: 'lents' }] }, { titre: 'Anzan', minutes: 4, aller: ['anzan', {}] }];
  const d = eleve();
  assert.equal(c.choisirRotation(d, DATE, points, 4)[0].titre, 'À revoir');
  d.sessions.push({ date: '2026-12-12', module: 'anzan', mode: 'x' }, { date: '2026-12-13', module: 'drills', mode: 'tables-lents' }, { date: '2026-12-15', module: 'erreurs', mode: 'rejouer' });
  assert.equal(c.choisirRotation(d, DATE, points, 4)[0].titre, 'Anzan');
});

test('répartition : une grosse révision prend la place des colonnes, pas du temps en plus', () => {
  const d = eleve(TEMPS);
  const g = ['+8:grand', '+7:grand'];
  const points = [{ titre: 'Leçon', decision: true, minutes: 10, aller: ['lecons', {}] }, { titre: 'Révision', minutes: 20, aller: ['revisions'] }];
  const x = c.repartir(d, DATE, { points, reveil: c.pointReveil(g, []), gestes: c.pointsGestes(d, DATE, g, 8, []), format: c.pointFormat(d, DATE, 6, []), objectif: 30, estLecon: (it) => !!it.decision });
  assert.ok(x.garde.reduce((t, it) => t + it.minutes, 0) <= 36);
  assert.ok(x.garde.some((it) => it.titre === 'Révision') && !x.garde.some((it) => it.blocSeance === 'format'));
  assert.ok(x.reportes.some((it) => it.id === 'format'), 'les colonnes passent dans « Pour compléter »');
});

test('plan : cinq blocs dans l\'ordre, stables pendant la séance ; classique sur demande', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${DATE}T10:00:00`).getTime() });
  // 0.66 : sans la planche du jour (peu de gestes appris, ou séance commencée avant la mise à jour).
  localStorage.setItem('soroban-progression', JSON.stringify({ ...eleve(TEMPS), reglages: { objectifMinutes: 30, enquete: false }, version: 2 }));
  const pr = await import('../src/core/progression.js');
  await pr.chargerProgression();
  const { plan, planSur, ORDRE_CINQ_BLOCS } = await import('../src/modules/seance.js');
  const d = pr.progression();
  const p = plan(d, Date.now());
  assert.deepEqual(p.gestesCibles, ['+8:grand', '+7:grand']);
  assert.deepEqual([...new Set(p.essentiel.map((it) => it.blocSeance))], ORDRE_CINQ_BLOCS);
  assert.ok(p.minutes >= 20 && p.minutes <= 36, `${p.minutes} min`);
  await pr.commencerSeance({ decision: p.decision, gesteBloc: p.gesteBloc, gestesCibles: p.gestesCibles, blocIds: p.blocIds, prevus: p.prevus, minutesPrevues: p.minutesPrevues, pointsPrevus: p.pointsPrevus, partie: p.partie });
  for (const it of p.essentiel.filter((x) => ['reveil', 'gestes', 'format'].includes(x.blocSeance))) {
    t.mock.timers.tick(60000);
    const [module, q] = it.aller;
    await pr.enregistrerSession({ module, mode: q.jeu ?? q.cible, reglages: { ...q }, total: 10, justes: 10, dureeMs: 60000 });
    const s = pr.seanceEnCours();
    const suivant = planSur(d, s.debut, s);
    assert.deepEqual(suivant.essentiel.map((x) => x.titre), p.essentiel.map((x) => x.titre), 'la liste ne bouge pas');
    assert.ok(suivant.essentiel.find((x) => x.titre === it.titre).fait, `« ${it.titre} » se coche`);
  }
  await pr.finirSeance();
  await pr.modifierReglages({ formatSeance: 'classique' });
  assert.equal(plan(d, Date.now()).gestesCibles, null);
});
