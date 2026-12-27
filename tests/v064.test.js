// 0.64 : données fiables (réparation, import, séries interrompues) et suivi juste (justesse estimée, or, plan).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };
const p = await import('../src/core/progression.js');
const { partsColonne, gestesFragiles, estimer, COLONNES_MIN } = await import('../src/core/justesse.js');
const { categorieSession, planMois } = await import('../src/core/semaine.js');
const { SOUS_PALIERS } = await import('../src/core/curriculum.js');
const { bilanHebdo } = await import('../src/core/bilan.js');
const { gestesCibles } = await import('../src/core/cinqBlocs.js');
await p.chargerProgression();
const seance = (n, date = '2026-12-01') => ({ date, horodatage: n, module: 'planches', mode: 'x', total: 10, justes: 9, dureeMs: 1000 });
const save = (o = {}) => ({ version: 2, sessions: [seance(1)], motifs: {}, paliers: {}, records: {}, reglages: {}, ...o });

test('réparation : blocs à null, éléments null, geste inconnu : le reste est gardé', () => {
  const d = p.reparer(save({ motifs: { '+1:petit': { hist: [null, { ok: 1, t: 1 }] }, zz: { hist: [] }, '+2:petit': null }, paliers: null, tables: null, mesures: [null, { a: 1 }], drills: { x: null }, stats: null, seance: 'x' }));
  assert.equal(d.sessions.length, 1);
  assert.deepEqual(Object.keys(d.motifs), ['+1:petit']);
  assert.equal(d.motifs['+1:petit'].hist.length, 1);
  assert.deepEqual(d.mesures, [{ a: 1 }]);
  assert.deepEqual(d.drills, {});
  for (const k of ['paliers', 'tables', 'stats', 'seance']) assert.equal(k in d, false, k);
  assert.equal(d.avis.length, 1);
  assert.equal(p.reparer(save()).avis, undefined, 'une sauvegarde saine n\'est pas annoncée abîmée');
});

test('import : un texte refusé ne change rien ; remplacer se prévoit et s\'annule', async () => {
  await p.importerDonnees(JSON.stringify(save({ sessions: [seance(1), seance(2)] })), 'remplacer');
  const avant = JSON.stringify(p.progression());
  await assert.rejects(p.importerDonnees('{"version":3,"sessions":[]}', 'remplacer'), /plus récente/);
  await assert.rejects(p.importerDonnees('{', 'remplacer'), /JSON illisible/);
  assert.equal(JSON.stringify(p.progression()), avant);
  const autre = JSON.stringify(save({ sessions: [seance(2), null], paliers: null }));
  const a = p.apercuImport(autre);
  assert.deepEqual([a.seances, a.actuelles, a.perdues], [1, 2, 1]);
  await p.importerDonnees(autre, 'remplacer');
  assert.equal(p.progression().sessions.length, 1);
  assert.ok(p.avantImport());
  await p.annulerImport();
  assert.equal(p.progression().sessions.length, 2);
  await p.importerDonnees(JSON.stringify(save({ sessions: [seance(3)] })), 'fusionner');
  assert.equal(p.progression().sessions.length, 3);
});

test('parts d\'erreur : partagées entre les amis, tout sur le geste situé, rien si juste', () => {
  const gestes = ['+1:direct', '+3:petit', '+8:grand', '+3:petit'];
  assert.deepEqual(partsColonne({ juste: true, gestes }), { '+1:direct': 0, '+3:petit': 0, '+8:grand': 0 });
  assert.deepEqual(partsColonne({ juste: false, gestes }), { '+1:direct': 0, '+3:petit': 0.5, '+8:grand': 0.5 });
  assert.deepEqual(partsColonne({ juste: false, gestes, situes: ['+8:grand'] }), { '+1:direct': 0, '+3:petit': 0, '+8:grand': 1 });
  assert.deepEqual(partsColonne({ juste: false, gestes: ['+1:direct'] }), { '+1:direct': 1 });
});

test('gestes fragiles : seulement celui qui porte bien plus d\'erreurs, et jamais sur peu de colonnes', () => {
  const serie = (n, tous) => Array.from({ length: n }, (_, i) => (i % tous === 0 ? 0.5 : 0));
  const m = { '+3:petit': { estime: serie(80, 3) }, '+8:grand': { estime: serie(80, 20) }, '-7:grand': { estime: serie(80, 20) }, '+6:mixte': { estime: serie(80, 20) }, '+4:petit': { estime: serie(80, 20) } };
  assert.deepEqual(gestesFragiles(m).map((x) => x.cle), ['+3:petit']);
  assert.equal(estimer({ estime: serie(COLONNES_MIN - 1, 2) }), null);
  assert.deepEqual(gestesFragiles(Object.fromEntries(Object.keys(m).map((c) => [c, { estime: serie(80, 10) }]))), []);
});

test('un geste fragile mais rapide entre dans les deux gestes du jour', () => {
  const paliers = Object.fromEntries(SOUS_PALIERS.filter((s) => /^p[1-4]-\d/.test(s.id)).map((s) => [s.id, { reps: 20, justes: 20, valide: '2026-11-01' }]));
  const f = (tous, t) => ({ essais: 80, erreurs: 0, hist: [], sem: { '2026-12-07': [t, t, t, t] }, estime: Array.from({ length: 80 }, (_, i) => (i % tous === 0 ? 0.5 : 0)) });
  const d = { sessions: [], paliers, records: {}, reglages: {}, motifs: { '+3:petit': f(3, 1), '+8:grand': f(20, 3), '+7:grand': f(20, 2.6), '-7:grand': f(20, 1.2), '-2:petit': f(20, 1.2) } };
  assert.deepEqual(gestesCibles(d, '2026-12-16'), ['+3:petit', '+8:grand']);
});

test('noterGestes : la colonne fausse est comptée ; désigner la ligne corrige les parts', async () => {
  const d = p.progression();
  d.motifs = {};
  const col = ['+3:petit', '+8:grand'];
  await p.noterGestes(col, [], 2);
  const b = await p.noterGestes([], [], 2, { colonne: col });
  assert.deepEqual([d.motifs['+3:petit'].estime.at(-1), d.motifs['+8:grand'].estime.at(-1)], [0.5, 0.5]);
  await p.noterGestes([], ['+3:petit'], 2, { confirme: true, corrige: true, retirerProbables: b });
  assert.deepEqual([d.motifs['+3:petit'].estime.at(-1), d.motifs['+8:grand'].estime.at(-1)], [1, 0]);
  const n = d.motifs['+3:petit'].estime.length;
  await p.noterGestes([], [], 2, { colonne: col });
  await p.noterGestes([], [], null, { corrige: true }); // « mon soroban était juste »
  assert.equal(d.motifs['+3:petit'].estime.length, n + 1);
  assert.equal(d.motifs['+3:petit'].estime.at(-1), 0);
  await p.noterGestes([], [], 2, { colonne: ['-9:grand'] });
  assert.equal(d.motifs['-9:grand'].estime, undefined);
});

test('or : daté au premier passage, annoncé une seule semaine', async () => {
  const d = p.progression();
  d.motifs = {};
  for (let i = 0; i < 40; i++) await p.noterGestes(['+3:petit'], [], 1.2);
  const date = p.aujourdhui();
  assert.equal(d.motifs['+3:petit'].orLe, date);
  assert.equal(bilanHebdo(d, date).enOr.length, 1);
  assert.equal(bilanHebdo(d, '2099-01-01').enOr.length, 0);
  const ancien = p.daterOrs({ motifs: { '+4:petit': { hist: Array.from({ length: 30 }, () => ({ ok: 1, t: 1 })) } } });
  assert.equal(ancien.motifs['+4:petit'].orLe, 'avant');
});

test('série interrompue : comptée, sans cocher l\'activité', async () => {
  await p.enregistrerSession({ module: 'quotidien', mode: 'ticket', reglages: { interrompue: true }, total: 4, justes: 3, dureeMs: 9000 });
  assert.equal(p.faitAujourdhui('quotidien'), false);
  assert.equal(p.progression().sessions.at(-1).total, 4);
});

test('catégorie d\'une séance : anzan, dictée, vérification', () => {
  const anzan = SOUS_PALIERS.find((s) => s.type === 'anzan').id;
  assert.equal(categorieSession({ module: 'lecons', reglages: { sousPalier: anzan } }), 'anzan');
  assert.equal(categorieSession({ module: 'lecons', reglages: { sousPalier: 'p3-1' } }), 'apprendre');
  assert.equal(categorieSession({ module: 'dictee', mode: 'yomiage' }), 'vitesse');
  assert.equal(categorieSession({ module: 'dictee', mode: 'anzan' }), 'anzan');
  assert.equal(categorieSession({ module: 'minaoshi' }), 'consolider');
});

test('plan du mois : la multiplication suit la porte de l\'application, dès les grands amis en addition', () => {
  const ids = SOUS_PALIERS.filter((s) => /^p[012]-|^p3-[0-4]$|^p6-a$/.test(s.id)).map((s) => s.id);
  const d = { sessions: [], tables: {}, motifs: {}, records: {}, paliers: Object.fromEntries(ids.map((id) => [id, { valide: '2026-11-01' }])) };
  assert.ok(planMois(d, '2026-12-16').some((s) => s.lecons.some((x) => /^p6-/.test(x.id))));
  delete d.paliers['p6-a'];
  const suite = planMois(d, '2026-12-16').flatMap((s) => s.lecons.map((x) => x.id));
  const mul = suite.findIndex((id) => /^p6-\d/.test(id));
  assert.ok(suite.includes('p6-a') && (mul < 0 || mul > suite.indexOf('p6-a')));
});

test('0.64.1 : avant le 10e kyū, 20 minutes et toujours moins de travail qu\'au 10e', async () => {
  const x = await import('../src/core/examen.js');
  const { GRADES } = await import('../src/core/epreuves.js');
  const g10 = GRADES.find((g) => g.id === '10');
  // Secondes de calcul, à 2,5 s par chiffre et 3 s par problème (2 × 1 chiffre : deux produits de deux chiffres).
  const effort = (g) => g.sujet.colonnes * (g.chiffres * g.lignes * 2.5 + 3);
  const dixieme = g10.mitori.nb * (g10.mitori.lignes * g10.mitori.chiffres * 2.5 + 3) + g10.mul.nb * (4 * 2.5 + 3);
  let avant = 0;
  for (const id of ['17', '15', '14', '13', '12', '11']) {
    const g = x.PREKYU.find((y) => y.id === id);
    assert.ok(effort(g) > avant && effort(g) < dixieme, `${id}e kyū`);
    avant = effort(g);
  }
  const d = { sessions: [], motifs: {}, records: {}, reglages: {}, paliers: Object.fromEntries(SOUS_PALIERS.filter((s) => /^p[0-4]-\d/.test(s.id)).map((s) => [s.id, { valide: '2026-11-01' }])) };
  for (const g of x.PREKYU) {
    for (const date of ['2026-12-18', '2026-12-25']) assert.equal(x.formatSemaine(g, date), 'long');
    assert.equal(x.minutesBlanc('long'), 20);
    const n = x.sectionsBlanc(d, g, 'long').flatMap((s) => s.problemes).length;
    assert.equal(n, g.sujet.colonnes);
    const juste = (k) => x.chiffresVerdict(k, n, x.seuilExamen(g)).reussi;
    assert.deepEqual([juste(g.sujet.justes), juste(g.sujet.justes - 1)], [true, false], g.nom);
  }
});

test('0.64.1 : l\'examen de la semaine sans grade en jeu est allégé lui aussi avant le 10e kyū', async () => {
  const x = await import('../src/core/examen.js');
  const ids = SOUS_PALIERS.filter((s) => /^p[0-3]-\d/.test(s.id)).map((s) => s.id);
  const d = { sessions: [], motifs: {}, records: { 'prekyu-15': { reussi: true } }, reglages: {}, paliers: Object.fromEntries(ids.map((id) => [id, { valide: '2026-11-01' }])) };
  const g = x.examenDeLaSemaine(d);
  assert.equal(g.id, 'hebdo');
  assert.ok(x.sectionsBlanc(d, g, 'long').flatMap((s) => s.problemes).length <= 20);
});

test('0.64.1 : une réussite au sujet court remplace un échec à l\'ancien format', async () => {
  await p.proposerMeilleurScore('kyu-semaine-essai', 25, { total: 43, reussi: false });
  assert.equal(await p.proposerMeilleurScore('kyu-semaine-essai', 9, { total: 14, reussi: true }), true);
  assert.equal(p.progression().records['kyu-semaine-essai'].points, 9);
  assert.equal(await p.proposerMeilleurScore('kyu-semaine-essai', 8, { total: 14, reussi: true }), false);
});

// ------------------------------------------------------------------ 0.64.2 : les gestes combinés
const apprisJusqua = async (re) => (await import('../src/core/parcours.js')).motifsAppris({ paliers: Object.fromEntries(SOUS_PALIERS.filter((s) => re.test(s.id)).map((s) => [s.id, { valide: '2026-12-01' }])) });

test('0.64.2 : planche « +8 grand ami » : 16 + 8 dans la moitié des colonnes au moins une fois la leçon vue, jamais avant', async () => {
  const { genererPlancheGeste } = await import('../src/core/planche.js');
  for (const [re, vue] of [[/^p[1-4]-/, false], [/^p([1-4]-|5-[12]$)/, true]]) {
    const appris = await apprisJusqua(re);
    for (const cible of ['+8:grand', '-8:grand']) {
      const cols = [1, 2, 3, 4, 5].flatMap((g) => genererPlancheGeste({ cible, mode: 'seul', chiffres: 1, lignes: 5, colonnes: 12, appris }, g).colonnes);
      const avec = cols.filter((c) => c.motifs.includes(cible.replace('grand', 'mixte'))).length;
      assert.ok(vue ? avec >= cols.length / 2 : avec === 0, `${cible} ${vue} : ${avec} / ${cols.length}`);
      assert.ok(cols.every((c) => c.motifs.includes(cible)), 'le geste travaillé reste dans chaque colonne');
    }
  }
});

test('0.64.2 : marathon +5 et +8 : les cas combinés s\'y ajoutent une fois appris', async () => {
  const { creerTranchesMarathon } = await import('../src/core/marathonTranches.js');
  const { famille } = await import('../src/core/motifs.js');
  const cibles = ['+5:grand', '+8:grand'];
  for (const [re, vue] of [[/^p[1-4]-/, false], [/^p([1-4]-|5-[12]$)/, true]]) {
    const acquis = await apprisJusqua(re);
    let n = 0;
    for (let k = 0; k < 15; k++) {
      const t = creerTranchesMarathon({ contraintes: { cibles, autorises: new Set([...famille('direct'), ...cibles]) }, chiffres: 1, tranche: 5, acquis });
      let v = 0;
      for (let i = 0; i < 4; i++) { const x = t.suivante(v, i === 0); v = x.resultat; n += x.motifs.filter((m) => m === '+8:mixte').length; }
    }
    assert.ok(vue ? n >= 12 : n === 0, `${vue} : ${n}`);
  }
  assert.deepEqual(cibles, ['+5:grand', '+8:grand'], 'les cibles de la séance ne changent pas');
});

test('0.64.2 : exercices mélangés : à essais égaux, un geste combiné passe devant ; une leçon de combinés seuls ne change pas', async () => {
  const { poidsEquilibre } = await import('../src/core/maitrise.js');
  const fiche = () => ({ essais: 100 });
  const w = poidsEquilibre(['+8:grand', '+3:petit', '+8:mixte'], fiche);
  assert.ok(w['+8:mixte'] > 1.5 * w['+8:grand']);
  const seuls = poidsEquilibre(['+8:mixte', '+7:mixte'], fiche);
  assert.deepEqual(Object.values(seuls), [1, 1]);
});

test('0.64.2 : placement : en or et validé, il quitte la séance (une erreur ne le ramène pas), et jamais en double avec sa révision', async () => {
  const { placementDuJour } = await import('../src/core/parcours.js');
  const mul = SOUS_PALIERS.find((s) => s.id === 'p6-1b');
  const hist = (faux, t = 1) => Array.from({ length: 30 }, (_, i) => ({ ok: i < faux ? 0 : 1, t }));
  const d = (h, extra = {}) => ({ paliers: { 'p6-a': { valide: '2026-12-01' }, 'p6-0': { valide: '2026-12-10', hist: h, carte: { boite: 2, echeance: '2026-12-30' }, ...extra } }, sessions: [], motifs: {}, records: {}, tables: {} });
  assert.equal(placementDuJour(d(hist(1)), '2026-12-26', mul), null, 'une erreur sur 30');
  assert.equal(placementDuJour(d(hist(4)), '2026-12-26', mul)?.id, 'p6-0', '4 erreurs sur 30');
  assert.equal(placementDuJour(d(hist(0, 3)), '2026-12-26', mul)?.id, 'p6-0', 'juste mais lent');
  assert.equal(placementDuJour(d(hist(1), { valide: null }), '2026-12-26', mul)?.id, 'p6-0', 'leçon pas encore validée');
  assert.equal(placementDuJour(d(hist(4)), '2026-12-30', mul), null, 'révision due ce jour-là');
});

test('0.64.3 : tables : vraie médiane (3 rapides et 3 lents ne font pas un produit lent), et sortie des « à retenir » nés d\'une seule erreur', async () => {
  const { produitsARetravailler, medianeProduit } = await import('../src/core/tables.js');
  const { produitsARetenir } = await import('../src/core/memoTables.js');
  const hist = (...t) => ({ essais: t.length, hist: t.map((x) => ({ ok: 1, t: x })) });
  const stats = { '5x7': hist(3.2, 1.4, 2.6, 1.8, 3, 1.6), '7x9': hist(3.2, 1.4, 2.9, 2.6, 3, 1.6), '6x8': hist(2, 3, 1) };
  assert.ok(Math.abs(medianeProduit(stats, '5x7') - 2.2) < 1e-9);
  assert.equal(medianeProduit(stats, '6x8'), 2, 'nombre impair : le temps du milieu');
  assert.deepEqual(produitsARetravailler(stats), ['7x9'], 'un produit vraiment lent le reste');
  const avec = (k) => ({ essais: 6, hist: Array.from({ length: 6 }, (_, i) => ({ ok: i < k ? 0 : 1, t: 1 })) });
  const relance = { '2x6': { relance: '2026-12-27' } };
  assert.deepEqual(produitsARetenir({ '2x6': avec(1) }, relance), []);
  assert.deepEqual(produitsARetenir({ '2x6': avec(2) }, relance), ['2x6']);
  assert.deepEqual(produitsARetenir({ '2x6': avec(1) }, { '2x6': { ...relance['2x6'], debut: '2026-12-27', vu: '2026-12-27' } }), ['2x6'], 'déjà commencé : on finit');
});

test('0.64.3 : la révision mélangée tient dans la séance, même pour un élève lent', async () => {
  const { leconsMelange, calculsMelange } = await import('../src/core/revision.js');
  assert.equal(leconsMelange(12, 20, 20), 8, 'vitesse courante : rien ne change');
  assert.equal(leconsMelange(2, 90, 10), 2);
  const n = leconsMelange(8, 57, 20);
  assert.ok(n >= 4 && (calculsMelange(n) * 57) / 60 <= 15, String(n));
});
