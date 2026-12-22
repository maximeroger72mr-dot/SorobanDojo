// 0.61.1 : plus de quasi-annulations (« +86 −87 ») ; le lièvre à 2 chiffres réglé sur la vitesse à 2 chiffres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quasiAnnulation, colonneValide, genererColonneVariee, creerMemoire } from '../src/core/generateur.js';
import { genererColonneGeste, creerMemoirePlanche } from '../src/core/colonneGeste.js';
import { genererMitori } from '../src/core/epreuves.js';
import { famille } from '../src/core/motifs.js';
import { cadenceAuFormat, creerEscalier } from '../src/core/lievreEscalier.js';
import { creerCircuit, CIRCUIT } from '../src/core/circuit.js';

const L = (...xs) => xs.map(([op, n]) => ({ op, n }));

test('quasi-annulation : deux lignes de suite de sens contraires, même longueur, écart d\'une dizaine au plus', () => {
  assert.equal(quasiAnnulation(L(['+', 40], ['+', 86], ['-', 87])), true);
  assert.equal(quasiAnnulation(L(['+', 89], ['-', 84])), true, 'le départ compte aussi');
  assert.equal(quasiAnnulation(L(['+', 40], ['+', 86], ['-', 76])), true, 'écart de 10');
  assert.equal(quasiAnnulation(L(['+', 40], ['+', 86], ['-', 75])), false, 'écart de 11');
  assert.equal(quasiAnnulation(L(['+', 40], ['+', 86], ['+', 87])), false, 'même sens');
  assert.equal(quasiAnnulation(L(['+', 5], ['+', 3], ['-', 4])), false, '1 chiffre : permis');
  assert.equal(quasiAnnulation(L(['+', 400], ['+', 486], ['-', 512])), true, '3 chiffres : une centaine');
  assert.equal(colonneValide({ lignes: L(['+', 25], ['+', 13], ['+', 46], ['-', 21], ['+', 17]) }, [], true), false);
});

test('aucune quasi-annulation dans les planches, les colonnes « un geste » et les sujets d\'examen', () => {
  const appris = new Set([...famille('direct'), ...famille('petit'), ...famille('grand')]);
  const amis = [...appris].filter((m) => !m.endsWith(':direct'));
  const m = creerMemoire(8);
  const mg = creerMemoirePlanche();
  for (let i = 0; i < 150; i++) {
    assert.equal(quasiAnnulation(genererColonneVariee({ chiffres: 2, lignes: 8, autorises: appris, cibles: amis, longueurFixe: true }, m).lignes), false);
    if (i < 60) assert.equal(quasiAnnulation(genererColonneGeste({ cible: '-9:grand', chiffres: 2, lignes: 6, appris }, mg).lignes), false);
    assert.equal(quasiAnnulation(genererMitori({ lignes: 10, chiffres: 3, min: 3, max: 3, soustractions: true, moins: 3 }).lignes), false);
  }
});

test('lièvre : la cadence à 2 chiffres vient des feuilles à 2 chiffres, jamais de celles à 1 chiffre', () => {
  const d = { mesures: [
    { source: 'entrainement', partie: 'colonnes', format: '5x1', t: 1 },
    { source: 'entrainement', partie: 'colonnes', format: '5x1', t: 1 },
  ] };
  assert.equal(cadenceAuFormat(d, 2), null);
  d.mesures.push({ source: 'entrainement', partie: 'colonnes', format: '5x2', t: 1.9 }, { source: 'entrainement', partie: 'colonnes', format: '7x2', t: 2.1 });
  assert.equal(cadenceAuFormat(d, 2), 4);
  // Escalier : la marche « un chiffre de plus » peut prendre cette cadence.
  const e = creerEscalier({ cadence: 1, lignes: 10, chiffres: 1, chiffresMax: 2, approche: false });
  e.juste(); e.juste(); e.juste();
  assert.equal(e.juste(), 'chiffres');
  e.fixerCadence(4);
  assert.equal(e.etat.cadence, 4);
  assert.equal(e.erreur().annule, 'chiffres');
  assert.equal(e.etat.cadence, 0.93, 'l\'annulation rend la cadence à 1 chiffre');
});

test('circuit : le lièvre accélère de 10 % par colonne juste jusqu\'à la 1re erreur, puis 5 % / −10 %', () => {
  const r = (x) => Math.round(x * 100) / 100;
  const c = creerCircuit({ chiffres: 2, lignes: 5 }, { cadence: 2 });
  assert.equal(c.niveau.chiffresLievre, 1, 'un chiffre sous le format');
  assert.equal(c.niveau.approche, true);
  c.resultat('lievre', true, 4, 1);
  c.resultat('lievre', true, 4, 1);
  assert.equal(c.niveau.cadence, r(2 * CIRCUIT.lievreApproche ** 2));
  c.resultat('lievre', false, 4, 1);
  assert.equal(c.niveau.approche, false);
  assert.equal(c.niveau.cadence, r(2 * CIRCUIT.lievreApproche), 'la 1re erreur annule la dernière accélération');
  c.resultat('lievre', true, 4, 1);
  assert.equal(c.niveau.cadence, r(2 * CIRCUIT.lievreApproche * CIRCUIT.lievreJuste));
  c.resultat('lievre', false, 4, 1);
  assert.equal(c.niveau.cadence, r(2 * CIRCUIT.lievreApproche * CIRCUIT.lievreJuste * CIRCUIT.lievreErreur));
  c.resultat('planche', true, 4, 2);
  assert.equal(c.niveau.cadence, r(2 * CIRCUIT.lievreApproche * CIRCUIT.lievreJuste * CIRCUIT.lievreErreur), 'une planche ne change pas le lièvre');
  assert.equal(creerCircuit({ chiffres: 1, lignes: 5 }, { cadence: 2 }).niveau.chiffresLievre, 1, 'jamais moins de 1 chiffre');
});
