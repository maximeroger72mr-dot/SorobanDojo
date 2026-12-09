// Lancée à part (npm run test:masse, étape dédiée de la CI) : ses 9 processus en parallèle
// prenaient le processeur aux tests de vitesse de « npm test ».
// 0.47 : simulation de parcours. 3 profils d'élève (rapide, lent, irrégulier) × 3 niveaux de départ
// (débutant, intermédiaire, avancé), 45 jours de vraies séances avec le vrai planificateur. Chaque
// élève tourne dans son propre processus (l'application garde son état en mémoire). Aucune anomalie
// tolérée : voir tests/outils/simulateur.mjs pour la liste des invariants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'simulateur.mjs');
const lancer = (profil, depart, jours, graine) => new Promise((ok, ko) => execFile(process.execPath, [script, profil, depart, String(jours), String(graine)], { maxBuffer: 1 << 26, timeout: 600000 }, (err, sortie) => {
  if (err) { ko(err); return; }
  ok(JSON.parse(sortie.trim().split('\n').pop()));
}));

test('simulation : 9 élèves, 45 jours, aucune anomalie de séance', { timeout: 900000 }, async () => {
  const cas = [];
  for (const p of ['rapide', 'lent', 'irregulier']) for (const d of ['debutant', 'intermediaire', 'avance']) cas.push([p, d]);
  const res = await Promise.all(cas.map(([p, d]) => lancer(p, d, 45, 11)));
  const anomalies = res.flatMap((r) => r.anomalies.map((a) => `${r.profil}/${r.depart} ${a.jour} ${a.quoi} : ${a.detail}`));
  assert.deepEqual(anomalies.slice(0, 20), []);
  for (const r of res) {
    const t = r.trajectoire;
    // Tout élève qui pratique avance : au moins une leçon de plus en 45 jours (sauf parcours fini).
    assert.ok(t.at(-1).valides > t[0].valides || t.at(-1).lecon === null, `${r.profil}/${r.depart} n'avance pas`);
    // Les séances durent à peu près l'objectif (pas de séance vide, pas de séance démesurée).
    const moy = t.reduce((s, x) => s + x.minutes, 0) / t.length;
    assert.ok(moy >= 5 && moy <= 45, `${r.profil}/${r.depart} : séances de ${Math.round(moy)} min en moyenne`);
  }
});

// 0.58 (audit 0.57 A4-02) : sur 6 mois, le parcours ne se fige pas (avant : 34 à 44 jours pratiqués d'affilée
// sans nouvelle leçon, plafond des colonnes + porte des tables) ; aucun point de séance impossible.
test('simulation : 6 mois, le parcours ne se fige jamais plus de 3 semaines', { timeout: 900000 }, async () => {
  const res = await Promise.all([['rapide', 'debutant'], ['lent', 'debutant']].map(([p, d]) => lancer(p, d, 182, 1)));
  for (const r of res) {
    assert.deepEqual(r.anomalies.slice(0, 10).map((a) => `${a.jour} ${a.quoi} : ${a.detail}`), [], `${r.profil}/${r.depart}`);
    const t = r.trajectoire;
    let serie = 0;
    let pire = 0;
    for (let i = 1; i < t.length; i++) { serie = t[i].valides === t[i - 1].valides && t[i].lecon !== null ? serie + 1 : 0; pire = Math.max(pire, serie); }
    assert.ok(pire <= 21, `${r.profil}/${r.depart} : ${pire} jours pratiqués d'affilée sans nouvelle leçon`);
  }
});
