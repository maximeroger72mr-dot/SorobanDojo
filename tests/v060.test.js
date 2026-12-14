// 0.60 : le lièvre en escalier (approche, vitesse / longueur / nombres) et ses colonnes sans lignes creuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerEscalier, repriseEscalier, ESCALIER } from '../src/core/lievreEscalier.js';
import { genererColonneGeste, creerMemoirePlanche } from '../src/core/colonneGeste.js';
import { famille } from '../src/core/motifs.js';

test('approche : 10 % plus vite à chaque colonne juste, la 1re erreur annule la dernière accélération', () => {
  const e = creerEscalier({ cadence: 2.4, lignes: 5, chiffres: 1, chiffresMax: 2 });
  assert.equal(e.etat.phase, 'approche');
  e.juste(); e.juste(); e.juste();
  assert.equal(e.etat.cadence, 1.75); // 2,4 → 2,16 → 1,94 → 1,75
  const r = e.erreur();
  assert.deepEqual(r, { annule: 'vitesse', finApproche: true });
  assert.equal(e.etat.cadence, 1.94);
  assert.equal(e.etat.phase, 'escalier');
});

test('escalier : 2 justes pour une marche, sur l\'autre axe après la fin d\'approche, puis en alternance', () => {
  const e = creerEscalier({ cadence: 1, lignes: 5, chiffres: 1, chiffresMax: 2 });
  e.juste(); e.erreur(); // allure trouvée : 1 s
  assert.equal(e.juste(), null);
  assert.equal(e.juste(), 'longueur');
  assert.equal(e.etat.lignes, 6);
  e.juste();
  assert.equal(e.juste(), 'vitesse');
  assert.equal(e.etat.cadence, 0.93);
  assert.equal(e.etat.lignes, 6);
});

test('escalier : une erreur annule SEULEMENT la dernière marche (la longueur si on venait d\'allonger)', () => {
  const e = creerEscalier({ cadence: 1, lignes: 5, chiffres: 1, approche: false });
  e.juste(); e.juste(); // vitesse : 0,93
  e.juste(); e.juste(); // longueur : 6 lignes
  assert.deepEqual([e.etat.cadence, e.etat.lignes], [0.93, 6]);
  assert.equal(e.erreur().annule, 'longueur');
  assert.deepEqual([e.etat.cadence, e.etat.lignes], [0.93, 5]);
  // La marche suivante essaie l'autre axe : la vitesse.
  e.juste();
  assert.equal(e.juste(), 'vitesse');
});

test('escalier : à 10 lignes, les nombres prennent un chiffre (6 lignes, plus de temps par ligne), jusqu\'au plafond', () => {
  const e = creerEscalier({ cadence: 1, lignes: 10, chiffres: 1, chiffresMax: 2, approche: false });
  e.juste(); e.juste(); // vitesse
  e.juste();
  assert.equal(e.juste(), 'chiffres');
  assert.deepEqual([e.etat.chiffres, e.etat.lignes, e.etat.cadence], [2, ESCALIER.lignesApresChiffre, 1.49]);
  assert.equal(e.erreur().annule, 'chiffres');
  assert.deepEqual([e.etat.chiffres, e.etat.lignes, e.etat.cadence], [1, 10, 0.93]);
  // Plafond de chiffres atteint (1 seul permis) : la longueur au plafond devient une marche de vitesse.
  const f = creerEscalier({ cadence: 1, lignes: 10, chiffres: 1, approche: false });
  f.juste(); f.juste(); f.juste();
  assert.equal(f.juste(), 'vitesse');
});

test('escalier : se stabilise autour de 70 % de colonnes justes (2 pour monter, 1 pour descendre)', () => {
  // Élève simulé : réussite qui baisse avec la difficulté (vitesse et longueur).
  let graine = 7;
  const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  const e = creerEscalier({ cadence: 2.5, lignes: 5, chiffres: 1, chiffresMax: 1 });
  let justes = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) {
    const { cadence, lignes } = e.etat;
    const p = Math.max(0.02, Math.min(0.99, 1 - Math.exp(-(cadence - 0.6) * 4) * (lignes / 5) ** 0.5 - (lignes - 5) * 0.03));
    if (alea() < p) { justes++; e.juste(); } else e.erreur();
  }
  const taux = justes / n;
  assert.ok(taux > 0.62 && taux < 0.78, `taux ${taux}`);
  assert.ok(e.etat.cadence < 2.5);
});

test('reprise : une marche sous le niveau gardé', () => {
  assert.deepEqual(repriseEscalier({ cadence: 0.9, lignes: 7, chiffres: 1 }, { lignes: 5, chiffres: 1 }), { cadence: 0.9, lignes: 6, chiffres: 1 });
  assert.deepEqual(repriseEscalier({ cadence: 1 }, { lignes: 5, chiffres: 1 }), { cadence: 1.05, lignes: 5, chiffres: 1 });
  assert.deepEqual(repriseEscalier({ cadence: 1.5, lignes: 6, chiffres: 2 }, { lignes: 5, chiffres: 1 }), { cadence: 1.58, lignes: 6, chiffres: 2 });
});

test('lièvre sur un geste à 1 chiffre : des gestes appris à la place des lignes creuses (+10, +20, +1)', () => {
  const directs = new Set(famille('direct'));
  const appris = new Set([...directs, ...famille('petit'), '+9:grand', '+8:grand', '+7:grand', '+6:grand', '+5:grand', '-9:grand', '-8:grand']);
  for (const [acquis, max] of [[false, 1], [true, 0.2]]) {
    const m = creerMemoirePlanche();
    let creuses = 0;
    let lignes = 0;
    for (let i = 0; i < 40; i++) {
      const col = genererColonneGeste({ cible: '-9:grand', mode: 'seul', chiffres: 1, lignes: 5, appris, acquis }, m);
      for (const ms of col.motifsLignes.slice(1)) {
        lignes++;
        assert.ok(ms.every((x) => appris.has(x)), `geste hors acquis : ${ms}`);
        if (ms.every((x) => directs.has(x))) creuses++;
      }
      assert.equal(col.motifs.filter((x) => x === '-9:grand').length >= 2, true);
    }
    if (acquis) assert.ok(creuses / lignes <= max, `${creuses} / ${lignes} lignes creuses`);
    else assert.ok(creuses / lignes >= 0.4, `sans acquis : ${creuses} / ${lignes}`);
  }
});

test('0.60.1 : la séance lance le lièvre chronométré, le lièvre libre ne l\'est pas', async () => {
  const fs = await import('node:fs');
  const blocs = fs.readFileSync(new URL('../src/core/blocs.js', import.meta.url), 'utf8');
  assert.match(blocs, /accelere: true, chrono: true/);
  const rythme = fs.readFileSync(new URL('../src/modules/rythme.js', import.meta.url), 'utf8');
  assert.match(rythme, /r\.chrono \? \{ duree: SECONDES_RYTHME \}/);
  const lievre = fs.readFileSync(new URL('../src/ui/lievre.js', import.meta.url), 'utf8');
  assert.match(lievre, /o\.duree \? Infinity : o\.erreursMax \?\? 3/);
});
