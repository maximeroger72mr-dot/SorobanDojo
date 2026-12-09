// 0.58 (audit 0.57) : garde-fous permanents sur TOUS les générateurs d'exercices, pour plusieurs élèves
// (progression dans l'ordre, piste × ÷ en avance, cascades apprises). Lancés par `npm run test:masse` (CI).
//  - aucun exercice ne contient un geste hors des acquis de l'élève (plus les cibles de la leçon) ;
//  - aucune génération n'échoue (un point de séance ne peut pas être impossible) ;
//  - le marathon garde le geste visé dans CHAQUE fenêtre de tranches, du début à la fin.
// Les seuils sont des planchers mesurés en 0.58 (voir SPECS.md) avec de la marge : un générateur qui se
// dégrade les fait tomber.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avecGraine } from '../../src/core/hasard.js';
import { SOUS_PALIERS, sousPalier, genererExercice, definirExclusMul, mulInterdite } from '../../src/core/curriculum.js';
import { motifsAppris, defiSemaine } from '../../src/core/parcours.js';
import { genererPlanche, genererPlancheGeste } from '../../src/core/planche.js';
import { gesteTravaillable } from '../../src/core/colonneGeste.js';
import { creerTranchesMarathon } from '../../src/core/marathonTranches.js';
import { gestesPermis, horsAcquis } from '../../src/core/permis.js';
import { examenDeLaSemaine, sectionsExamen } from '../../src/core/examen.js';
import { analyserOperation } from '../../src/core/generateur.js';

const ordre = (id) => sousPalier(id).ordre;
/** Élève synthétique : leçons de colonnes jusqu'à `jusqua`, plus des leçons × ÷ données. */
function eleve(jusqua, muldiv = []) {
  const paliers = {};
  for (const s of SOUS_PALIERS) {
    const colonnes = !s.mental && s.type !== 'anzan' && s.ordre <= ordre(jusqua) && !String(s.id).match(/^p[67]/);
    if (colonnes || muldiv.includes(s.id)) paliers[s.id] = { valide: '2026-11-01', reps: 30, justes: 30, hist: Array.from({ length: 30 }, () => ({ ok: 1, t: 1.4 })) };
  }
  return { paliers, motifs: {}, tables: {}, records: {}, sessions: [], reglages: {}, memoTables: {} };
}
const ELEVES = {
  'gestes directs (p1-4)': eleve('p1-4'),
  'petits amis (p2-7)': eleve('p2-7'),
  'grands amis + (p3-4), × 1 en avance': eleve('p3-4', ['p6-a', 'p6-0', 'p6-1a', 'p6-1b', 'p6-1c', 'p6-1d', 'p6-1', 'p6-2']),
  'tous les grands amis (p4-5)': eleve('p4-5'),
  'révision générale (p5-5)': eleve('p5-5'),
};
const amisDe = (acquis) => [...acquis].filter((c) => !c.endsWith(':direct'));
const echantillon = (liste, n) => liste.filter((_, i) => i % Math.max(1, Math.floor(liste.length / n)) === 0).slice(0, n);
const lignesVisees = (t, cible) => {
  let v = t.depart;
  let n = 0;
  t.lignes.forEach((l, i) => {
    const r = analyserOperation(i === 0 && t.depart === 0 ? 0 : v, i === 0 && t.depart === 0 ? '+' : l.op, l.n, String(Math.max(v, l.n)).length + 4);
    if (r.motifs.includes(cible)) n += 1;
    v = r.resultat;
  });
  return n;
};

for (const [nom, d] of Object.entries(ELEVES)) {
  const acquis = motifsAppris(d);
  const amis = amisDe(acquis);

  test(`invariants · ${nom} : leçons ouvertes, planches, examen et défi de la semaine sans geste hors acquis`, () => avecGraine(58, () => {
    definirExclusMul(() => ({ mixte: !d.paliers['p5-1'], cascade: !d.paliers['p5-4'] }));
    const ecarts = [];
    // Leçons validées et la suivante : acquis + cibles de la leçon.
    const suivante = SOUS_PALIERS.find((s) => !s.mental && s.type === 'addsub' && !d.paliers[s.id]);
    for (const sp of [...SOUS_PALIERS.filter((s) => d.paliers[s.id] && ['addsub', 'mul'].includes(s.type) && !s.mental), suivante].filter(Boolean)) {
      const permis = new Set([...acquis, ...(sp.cibles ?? [])]);
      for (let k = 0; k < 40; k++) {
        const ex = genererExercice(sp, {}, {});
        const h = horsAcquis(ex, permis);
        if (h.length) ecarts.push(`${sp.id} : ${h.join(',')}`);
        if (ex.type === 'mul' && mulInterdite(ex)) ecarts.push(`${sp.id} : multiplication interdite ${ex.a} × ${ex.b}`);
      }
    }
    // Planches : « tout ce que j'ai appris » et sur un geste (seul et famille).
    for (const chiffres of [1, 2]) {
      const p = genererPlanche({ chiffres, lignes: 5, colonnes: 10, autorises: acquis, cibles: amis.length ? amis : [...acquis] }, 7 + chiffres);
      for (const c of p.colonnes) { const h = horsAcquis({ type: 'addsub', lignes: c.lignes }, acquis); if (h.length) ecarts.push(`planche : ${h.join(',')}`); }
    }
    for (const g of echantillon(amis.filter(gesteTravaillable), 4)) {
      for (const mode of ['seul', 'famille']) {
        const p = genererPlancheGeste({ cible: g, mode, chiffres: 2, lignes: 5, colonnes: 6, appris: acquis }, 11);
        for (const c of p?.colonnes ?? []) { const h = horsAcquis({ type: 'addsub', lignes: c.lignes }, acquis); if (h.length) ecarts.push(`planche ${g} ${mode} : ${h.join(',')}`); }
      }
    }
    // Examen de la semaine et défi de la semaine.
    const g = examenDeLaSemaine(d);
    if (g) for (const s of sectionsExamen(d, g)) for (const ex of s.problemes) { const h = horsAcquis(ex, acquis); if (h.length) ecarts.push(`examen : ${h.join(',')}`); }
    for (const s of defiSemaine(d, '2026-12-14')?.sections ?? []) for (const ex of s.problemes ?? []) { const h = horsAcquis(ex, acquis); if (h.length) ecarts.push(`défi ${s.titre} : ${h.join(',')}`); }
    assert.deepEqual(ecarts.slice(0, 10), []);
  }));

  test(`invariants · ${nom} : marathons possibles, dans les acquis, le geste visé jusqu'au bout`, () => avecGraine(59, () => {
    const cas = [['appris', amis.length ? amis : [...acquis].slice(0, 4)], ...echantillon(amis.filter(gesteTravaillable), 4).map((g) => [g, [g]])];
    if (d.paliers['p5-4']) cas.push(['cascades −', ['cascade-']], ['cascades +', ['cascade+']]);
    const ecarts = [];
    for (const [libelle, cibles] of cas) {
      for (const chiffres of [1, 2]) {
        const seul = cibles.length === 1;
        const gen = creerTranchesMarathon({ contraintes: { autorises: seul || libelle.startsWith('cascades') ? gestesPermis(acquis, cibles) : acquis, cibles }, chiffres, tranche: 5, acquis });
        let v = 0;
        const parTranche = [];
        try {
          for (let k = 0; k < 40; k++) {
            const t = gen.suivante(v, k === 0);
            const h = horsAcquis({ type: 'addsub', lignes: k === 0 ? t.lignes : [{ op: '+', n: t.depart }, ...t.lignes] }, new Set([...acquis, ...cibles]));
            if (h.length) ecarts.push(`${libelle} ${chiffres} ch. : hors acquis ${h.join(',')}`);
            if (seul) parTranche.push(lignesVisees(t, cibles[0]) / t.lignes.length);
            v = t.resultat;
          }
        } catch (e) { ecarts.push(`${libelle} ${chiffres} ch. : impossible (${e.message})`); continue; }
        if (seul) {
          // Chaque fenêtre de 10 tranches garde le geste sur au moins 20 % des lignes (mesuré : 30 à 60 %) ;
          // une cascade, qui demande des lignes de préparation, sur au moins 12 % (mesuré : 15 à 25 %).
          const plancher = cibles[0].startsWith('cascade') ? 0.12 : 0.2;
          for (let i = 0; i + 10 <= parTranche.length; i += 10) {
            const m = parTranche.slice(i, i + 10).reduce((a, b) => a + b, 0) / 10;
            if (m < plancher) ecarts.push(`${libelle} ${chiffres} ch. : geste visé sur ${Math.round(m * 100)} % des lignes, tranches ${i + 1} à ${i + 10}`);
          }
        }
      }
    }
    assert.deepEqual(ecarts.slice(0, 10), []);
  }));
}

test('invariants : un marathon de cascades (comme la séance le propose) se forme toujours, cascades jusqu\'au bout', () => avecGraine(60, () => {
  const acquis = motifsAppris(ELEVES['révision générale (p5-5)']);
  for (const cible of ['cascade-', 'cascade+']) for (const chiffres of [1, 2, 3]) {
    const gen = creerTranchesMarathon({ contraintes: { autorises: gestesPermis(acquis, [cible]), cibles: [cible] }, chiffres, tranche: 5, acquis });
    let v = 0;
    let avec = 0;
    for (let k = 0; k < 30; k++) { const t = gen.suivante(v, k === 0); if (t.motifs.includes(cible)) avec += 1; v = t.resultat; }
    assert.ok(avec >= 10, `${cible} ${chiffres} ch. : ${avec} tranches sur 30 avec une cascade`);
  }
}));
