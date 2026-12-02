// 0.49 : repli de l'élève en échec, erreurs de lecture, séance de vérification (voir SPECS.md, 0.49.0).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { sousPalier, genererExercice } from '../src/core/curriculum.js';
import { avecGraine } from '../src/core/hasard.js';
import {
  leconDeFormat, diagnostiquer, debutRemediation, apresColonneRemediation, formatRemediation, poidsRemediation,
  remediationEnCours, valideeAvecDetteJustesse, colonnesPourCinqMinutes, JUSTESSE_DETTE,
} from '../src/core/remediation.js';
import { erreurLecture, lectureRecente } from '../src/core/lectureResultat.js';
import { nombreALire, classerLecture, apresLecture, apresDetection, bilanRelecture, partsVerification, departVerification, LECTURE } from '../src/core/minaoshi.js';

test('0.49 : leçons de format (dette de justesse possible) et leçons de geste (jamais)', () => {
  assert.equal(leconDeFormat(sousPalier('p8-3')), true);
  assert.equal(leconDeFormat(sousPalier('p5-5')), true);
  assert.equal(leconDeFormat(sousPalier('p3-2')), false);
  assert.equal(leconDeFormat(sousPalier('p1-1')), false);
});

test('0.49 : diagnostic d\'un mini-test raté : geste, précision, longueur', () => {
  const sp = sousPalier('p3-2');
  // Colonnes fausses dont le geste le plus dur est toujours le même grand ami : « geste ».
  const faux = avecGraine(3, () => Array.from({ length: 30 }, () => genererExercice(sp))).filter((ex) => ex.motifs.some((m) => m.endsWith(':grand')));
  const cible = faux[0].motifs.find((m) => m.endsWith(':grand'));
  const avec = faux.filter((ex) => ex.motifs.includes(cible)).slice(0, 3);
  const res = avec.map((ex) => ({ ex, juste: false, reponse: null, dureeMs: 9000 }));
  assert.deepEqual(diagnostiquer(sp, res, {}), { type: 'geste', geste: cible });
  // Erreurs dispersées et réponses rapides : « précision ».
  const p85 = sousPalier('p8-3');
  const cols = avecGraine(5, () => Array.from({ length: 4 }, () => genererExercice(p85)));
  const rapides = cols.map((ex) => ({ ex, juste: false, reponse: ex.resultat + 7, dureeMs: 1000 }));
  assert.equal(diagnostiquer({ ...p85, type: 'mul' }, rapides, { seuil: 3, chiffres: 55 }).type, 'precision');
  // Pas rapides, colonnes longues : « longueur ».
  const lents = cols.map((ex) => ({ ex, juste: false, reponse: ex.resultat + 7, dureeMs: 400000 }));
  assert.equal(diagnostiquer({ ...p85, type: 'mul' }, lents, { seuil: 1.5, chiffres: 55 }).type, 'longueur');
});

test('0.49 : remédiations d\'environ 5 minutes, plafonnées, qui rouvrent le mini-test', () => {
  assert.equal(colonnesPourCinqMinutes(5), 20);
  assert.equal(colonnesPourCinqMinutes(55), 5);
  const sp = { id: 'x', lignes: 10 };
  // Geste : n colonnes, poids ×6 pendant la remédiation.
  let r = debutRemediation({ type: 'geste', geste: '+7:grand' }, sp, '2026-12-02', 55);
  assert.equal(r.reste, 5);
  assert.equal(poidsRemediation(r, { '+7:grand': 1, '+8:grand': 1 })['+7:grand'], 6);
  for (let i = 0; i < 5; i++) r = apresColonneRemediation(r, i % 2 === 0, sp);
  assert.equal(r.fini, true);
  assert.equal(poidsRemediation(r, { '+7:grand': 1 })['+7:grand'], 1);
  // Longueur : 8 lignes, +1 ligne toutes les 3 justes de suite, fini à 10 lignes après 3 justes.
  r = debutRemediation({ type: 'longueur' }, sp, '2026-12-02', 55);
  assert.deepEqual(formatRemediation(r), { lignes: 8 });
  for (let i = 0; i < 9; i++) r = apresColonneRemediation(r, true, sp);
  assert.equal(r.fini, true);
  assert.equal(formatRemediation(r), null);
  // Précision : justes d'affilée (3 sur des colonnes longues), mais plafonnée : jamais un mur.
  r = debutRemediation({ type: 'precision' }, sp, '2026-12-02', 55);
  assert.equal(r.objectif, 3);
  for (let i = 0; i < r.max - 1; i++) r = apresColonneRemediation(r, i % 2 === 0, sp);
  assert.equal(r.fini, false);
  r = apresColonneRemediation(r, false, sp);
  assert.equal(r.fini, true, 'plafond atteint');
  assert.equal(remediationEnCours({ remediation: { ...r, fini: false } }), true);
  assert.equal(remediationEnCours({ remediation: { ...r, fini: false }, valide: '2026-12-01' }), false);
});

test('0.49 : dette de justesse : leçon de format, 5e échec de justesse, 85 % à l\'entraînement', () => {
  const sp = sousPalier('p8-3');
  const verdict = { reussi: false, justesOk: false };
  const hist = (taux) => Array.from({ length: 30 }, (_, i) => ({ ok: i < Math.round(30 * taux) ? 1 : 0, t: 2 }));
  assert.equal(valideeAvecDetteJustesse(sp, { echecsJustesse: 4, hist: hist(0.9) }, verdict), true);
  assert.equal(valideeAvecDetteJustesse(sp, { echecsJustesse: 3, hist: hist(0.9) }, verdict), false, 'avant le 5e échec');
  assert.equal(valideeAvecDetteJustesse(sp, { echecsJustesse: 4, hist: hist(JUSTESSE_DETTE - 0.1) }, verdict), false, 'sous 85 %');
  assert.equal(valideeAvecDetteJustesse(sousPalier('p3-2'), { echecsJustesse: 9, hist: hist(1) }, verdict), false, 'jamais pour une leçon de geste');
  assert.equal(valideeAvecDetteJustesse(sp, { echecsJustesse: 9, hist: hist(1) }, { reussi: false, justesOk: true }), false, 'échec de vitesse : dette de vitesse');
});

test('0.49 : erreurs de lecture du résultat (aucun geste ne les explique)', () => {
  assert.equal(erreurLecture(1234, 1324), 'inversion');
  assert.equal(erreurLecture(10507, 1057), 'zero-saute');
  assert.equal(erreurLecture(1057, 10507), 'zero-ajoute');
  assert.equal(erreurLecture(1234, 1239), null, 'un chiffre faux : peut être un geste');
  assert.equal(erreurLecture(1234, 1234), null);
  const l = [{ date: '2026-11-01', type: 'eleve' }, { date: '2026-11-30', type: 'inversion' }, { date: '2026-12-01', type: 'eleve' }];
  assert.deepEqual(lectureRecente(l, '2026-12-02'), { total: 2, parType: { inversion: 1, eleve: 1 } });
});

test('0.49 : lecture éclair : pièges dosés, erreurs classées, affichage qui raccourcit', () => {
  const pieges = {};
  avecGraine(9, () => { for (let i = 0; i < 600; i++) { const { n, piege } = nombreALire(8); assert.equal(String(n).length, 8); pieges[piege] = (pieges[piege] ?? 0) + 1; } });
  for (const p of ['celeste', 'zeros', 'quatreNeuf', 'repetes', 'null']) assert.ok(pieges[p] > 50, `${p} : ${pieges[p]}`);
  assert.equal(classerLecture(305201, 305201), null);
  assert.equal(classerLecture(305201, 355201), 'celeste');
  assert.equal(classerLecture(305201, 35201), 'zero');
  assert.equal(classerLecture(305201, 302501), 'inversion');
  assert.equal(classerLecture(305201, 3052011), 'longueur');
  let e = { duree: LECTURE.dureeDepart, chiffres: 6, suite: 0 };
  for (let i = 0; i < 12; i++) e = apresLecture(e, true);
  assert.ok(e.chiffres > 6, 'un chiffre de plus après 3 justes de suite à l\'affichage court');
  const avant = e.duree;
  e = apresLecture(e, false);
  assert.ok(e.duree > avant);
  assert.equal(apresDetection(12, true), 11);
  assert.equal(apresDetection(4, true), 4);
  assert.equal(apresDetection(12, false), 14);
  assert.deepEqual(departVerification([{ lecture: { niveau: { duree: 700, chiffres: 8, suite: 0 } }, detection: { secondes: 6 } }]), { lecture: { duree: 700, chiffres: 8, suite: 0 }, secondes: 6 });
});

test('0.49 : bilan de la relecture et parts de la séance', () => {
  const b = bilanRelecture([
    { attendu: 10, avant: 10, apres: 10 }, { attendu: 20, avant: 21, apres: 20 }, { attendu: 30, avant: 31, apres: 31 }, { attendu: 40, avant: 40, apres: 41 }, { attendu: 50, avant: null, apres: 50 },
  ]);
  assert.deepEqual(b, { fautesAvant: 3, detectees: 2, manquees: 1, cassees: 1, justesApres: 3, total: 5, gain: 1 });
  assert.deepEqual(partsVerification(9, 0), { lecture: 10, detection: 12, feuille: 5 });
  assert.equal(partsVerification(9, 4).lecture, 16, 'plus de lecture quand les erreurs de lecture dominent');
  assert.equal(partsVerification(5, 0).feuille, 0, 'séance courte : pas de mini-feuille');
});

test('0.49 : la séance propose la vérification le mercredi et le samedi', async () => {
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); } };
  const p = await import('../src/core/progression.js');
  const { plan } = await import('../src/modules/seance.js');
  const jours = { '2026-12-02': true, '2026-12-03': false, '2026-12-05': true, '2026-12-06': false };
  for (const [date, attendu] of Object.entries(jours)) {
    mock.timers.enable({ apis: ['Date'], now: new Date(`${date}T08:00:00`).getTime() });
    await p.chargerProgression();
    const d = p.progression();
    for (const id of ['p0-1', 'p0-2', 'p1-1', 'p1-2', 'p1-3', 'p1-4']) d.paliers[id] = { valide: '2026-11-01', reps: 20, hist: [] };
    d.reglages.objectifMinutes = 25;
    const pl = plan(d, Date.now(), null);
    const v = pl.essentiel.find((it) => it.aller?.[0] === 'minaoshi');
    assert.equal(!!v, attendu, date);
    if (v) assert.equal(v.blocSeance, 'revision');
    mock.timers.reset();
  }
});
