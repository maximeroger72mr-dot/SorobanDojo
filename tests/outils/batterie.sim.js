// 0.47 : batterie de tests en masse. Chaque leçon, chaque grade, chaque mécanisme adaptatif est tiré
// des centaines de fois ; on vérifie ce qui doit être vrai À CHAQUE FOIS (justesse des énoncés,
// formats, bornes), pas un exemple choisi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUS_PALIERS, PALIERS, genererExercice, chaineAnzan, imageChaine, sousPalier } from '../../src/core/curriculum.js';
import { TOUS_LES_MOTIFS } from '../../src/core/motifs.js';
import { PIEGES_LECON } from '../../src/core/piegesCours.js';
import { GRADES, GRADES_ZENKOREN, genererSujet } from '../../src/core/epreuves.js';
import { creerAcharnementMemo, produitsARetenir, apresControle, MEMO, ASTUCES } from '../../src/core/memoTables.js';
import { verdictMiniTest, valideeAvecDette, testMin } from '../../src/core/minitest.js';
import { PREREQUIS } from '../../src/core/parcours.js';

const PARASITE = /\bundefined\b|\bNaN\b|\bnull\b|\[object /;
const N = 150;

test('batterie : intégrité du parcours (identifiants, renvois, ordre, quiz)', () => {
  const ids = SOUS_PALIERS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants uniques');
  const ordres = SOUS_PALIERS.map((s) => s.ordre);
  assert.equal(new Set(ordres).size, ordres.length, 'ordres uniques');
  for (const s of SOUS_PALIERS) {
    assert.ok(s.titre && !PARASITE.test(s.titre), `${s.id} : titre`);
    for (const champ of ['apres', 'marcheDe']) if (s[champ]) assert.ok(ids.includes(s[champ]), `${s.id}.${champ} → ${s[champ]} inexistant`);
    if (s.type === 'addsub') for (const c of s.cibles ?? []) assert.ok(TOUS_LES_MOTIFS.includes(c) || c.endsWith(':direct'), `${s.id} : cible ${c}`);
    if (s.type === 'theorie') assert.ok(s.sections?.length, `${s.id} : sections`);
    for (const q of s.quiz ?? []) assert.ok(q.bonne >= 0 && q.bonne < q.choix.length && q.pourquoi, `${s.id} : quiz « ${q.q} »`);
    for (const t of [s.pourquoi, ...(s.sections ?? []).flat()]) if (t) assert.ok(!PARASITE.test(t), `${s.id} : texte parasite`);
  }
  for (const id of Object.keys(PIEGES_LECON)) assert.ok(ids.includes(id), `pièges : ${id}`);
  for (const [g, liste] of Object.entries(PREREQUIS)) for (const id of liste) assert.ok(ids.includes(id), `prérequis du grade ${g} : ${id}`);
  assert.ok(PALIERS.every((p) => p.sousPaliers.length), 'aucune étape vide');
});

test('batterie : chaque leçon, 150 exercices : énoncés justes, formats tenus, gestes permis', () => {
  const problemes = [];
  for (const sp of SOUS_PALIERS) {
    if (['theorie'].includes(sp.type)) continue;
    for (let k = 0; k < N; k++) {
      let ex;
      try { ex = genererExercice(sp, {}, k % 2 && sp.type === 'addsub' && !sp.mental ? { pieges: true } : undefined); } catch (e) { problemes.push(`${sp.id} : exception ${e.message}`); break; }
      if (!ex) { problemes.push(`${sp.id} : exercice vide`); break; }
      const err = (m) => problemes.push(`${sp.id} : ${m} · ${JSON.stringify(ex).slice(0, 140)}`);
      if (typeof ex.resultat === 'number' && !Number.isFinite(ex.resultat)) { err('résultat non fini'); break; }
      for (const champ of ['astuce', 'consigne', 'texte']) if (typeof ex[champ] === 'string' && PARASITE.test(ex[champ])) { err(`${champ} parasite`); break; }
      if (ex.type === 'addsub' && Array.isArray(ex.lignes) && !ex.decimales && !ex.ticket) {
        let v = 0;
        let negatif = false;
        ex.lignes.forEach((l, i) => { v = i === 0 ? l.n : l.op === '+' ? v + l.n : v - l.n; if (v < 0) negatif = true; });
        if (v !== ex.resultat) { err(`total ${v} ≠ résultat ${ex.resultat}`); break; }
        if (negatif && !ex.negatif && sp.type !== 'negatif') { err('total partiel négatif'); break; }
        if (ex.lignes.some((l) => !Number.isInteger(l.n) || l.n < 0)) { err('ligne invalide'); break; }
        if (sp.type === 'addsub' && sp.lignes && !ex.flash) {
          const max = sp.lignesMax ?? sp.lignes;
          if (ex.lignes.length < Math.min(2, sp.lignes) || ex.lignes.length > max + 1) { err(`${ex.lignes.length} lignes (attendu ${sp.lignes}${sp.lignesMax ? `-${sp.lignesMax}` : ''})`); break; }
        }
        if (sp.type === 'addsub' && sp.chiffres && !ex.flash) {
          // Leçons à phases (0.40) : la « montée » prend un chiffre de plus que la référence.
          const cmax = Math.max(sp.chiffresMax ?? sp.chiffres, sp.departChiffres ?? 0) + 1;
          if (ex.lignes.slice(1).some((l) => String(l.n).length > cmax)) { err(`ligne de plus de ${cmax} chiffres`); break; }
        }
        if (sp.autorises && ex.motifs && !sp.cumul) {
          const hors = ex.motifs.filter((m) => !m.endsWith(':direct') && !sp.autorises.has(m));
          if (hors.length) { err(`gestes hors leçon : ${hors.join(', ')}`); break; }
        }
      }
      if (ex.type === 'mul' && Number.isInteger(ex.a) && Number.isInteger(ex.b) && !ex.decimales && ex.resultat !== ex.a * ex.b && !ex.attendu) { err('produit faux'); break; }
      if (ex.type === 'div' && Number.isInteger(ex.a) && Number.isInteger(ex.b) && ex.decimales == null && !ex.arrondi && ex.reste == null && ex.a !== ex.b * ex.resultat) { err('division fausse'); break; }
    }
  }
  assert.deepEqual(problemes.slice(0, 15), []);
});

test('batterie : chaque grade (Nisshō, Zenkoren, dan), 40 sujets : formats et justesse', () => {
  const problemes = [];
  for (const g of [...GRADES, ...GRADES_ZENKOREN]) {
    for (let k = 0; k < 40; k++) {
      let s;
      try { s = genererSujet(g, { options: ['denpyo', 'anzan'] }); } catch (e) { problemes.push(`${g.id} : exception ${e.message}`); break; }
      for (const sec of s.sections) {
        const f = g[sec.cle];
        if (f?.nb && sec.problemes.length !== f.nb) problemes.push(`${g.id} ${sec.cle} : ${sec.problemes.length} problèmes au lieu de ${f.nb}`);
        for (const p of sec.problemes) {
          if (p.type === 'addsub' && p.lignes) {
            let v = 0;
            p.lignes.forEach((l, i) => { v = i === 0 ? l.n : l.op === '+' ? v + l.n : v - l.n; });
            if (!p.decimales && v !== p.resultat) problemes.push(`${g.id} ${sec.cle} : total faux`);
            if (f?.lignes && !f.gabarits && p.lignes.length !== f.lignes && sec.cle !== 'anzan') problemes.push(`${g.id} ${sec.cle} : ${p.lignes.length} lignes au lieu de ${f.lignes}`);
            if (f?.chiffres && !f.chiffresParProbleme && p.lignes.some((l) => String(l.n).length !== f.chiffres)) problemes.push(`${g.id} ${sec.cle} : une ligne n'a pas ${f.chiffres} chiffres`);
          }
          const arrondi = p.arrondi || p.decimales != null;
          if (p.type === 'mul' && !arrondi && Number.isInteger(p.a) && p.resultat !== p.a * p.b) problemes.push(`${g.id} : produit faux`);
          if (p.type === 'div' && !arrondi && Number.isInteger(p.a) && p.a !== p.b * p.resultat) problemes.push(`${g.id} : division fausse ${p.a} ÷ ${p.b} = ${p.resultat}`);
          // Sujets modèles : un problème arrondi a au moins un opérande à virgule ; les divisions entières tombent juste.
          if ((p.type === 'mul' || p.type === 'div') && arrondi && Array.isArray(p.virgules) && !p.virgules.some((v) => v > 0)) problemes.push(`${g.id} ${p.type} : arrondi sans virgule`);
          if (typeof p.resultat === 'number' && !Number.isFinite(p.resultat)) problemes.push(`${g.id} : résultat non fini`);
        }
      }
      if (problemes.length > 15) break;
    }
  }
  assert.deepEqual([...new Set(problemes)].slice(0, 15), []);
});

test('batterie : décimaux du 1er au 3e kyū : exactement la moitié des × et des ÷ (sujets modèles officiels)', () => {
  for (const id of ['1', 'j1', '2', 'j2', '3', 'j3']) {
    const g = GRADES.find((x) => x.id === id);
    if (!g) continue;
    for (let k = 0; k < 20; k++) {
      const s = genererSujet(g);
      for (const cle of ['mul', 'div']) {
        const sec = s.sections.find((x) => x.cle === cle);
        if (!sec || g[cle]?.decimales == null) continue;
        const places = sec.problemes.map((p, i) => (!Number.isInteger(p.a) || !Number.isInteger(p.b) ? i : -1)).filter((i) => i >= 0);
        assert.equal(places.length, sec.problemes.length / 2, `${id} ${cle} : ${places.length} décimaux sur ${sec.problemes.length}`);
        assert.ok(!places.some((i) => i % 10 < 2), `${id} ${cle} : décimal en tête de groupe (${places})`);
        assert.equal(places.filter((i) => i < 10).length, 5);
      }
    }
  }
});

test('batterie : chaîne d\'anzan, 2 000 calculs au hasard : toujours dans ses bornes, jamais de yo-yo', () => {
  for (const sp of SOUS_PALIERS.filter((s) => s.type === 'anzan')) {
    for (const p of [0.6, 0.85, 0.97]) {
      const c = chaineAnzan({ ...sp, id: `batt-${sp.id}-${p}` }, null);
      const min = Math.min(sp.lignesDepart ?? 2, sp.lignes);
      let avant = c.lignes;
      let changements = 0;
      for (let k = 0; k < 2000; k++) {
        const img = imageChaine(sp, c.justesLongueur).opacite;
        c.noter(Math.random() < p, img);
        assert.ok(c.lignes >= min && c.lignes <= sp.lignes, `${sp.id} : ${c.lignes} hors [${min}, ${sp.lignes}]`);
        if (c.lignes !== avant) { changements += 1; avant = c.lignes; }
      }
      assert.ok(changements <= 2000 / 6 + 1, `${sp.id} à ${p} : ${changements} changements`);
    }
  }
});

test('batterie : acharnement de mémoire, 500 séances au hasard : fin garantie, difficile toujours espacé', () => {
  const surs = ['2x3', '2x5', '5x5', '3x3', '2x4', '5x6', '4x5', '2x6'];
  for (let k = 0; k < 500; k++) {
    const nd = Math.floor(Math.random() * 3);
    const difficiles = ['6x8', '7x8', '4x7'].slice(0, nd);
    const aValider = ['7x7', '6x7', '3x8'].slice(0, Math.floor(Math.random() * 4));
    const a = creerAcharnementMemo({ difficiles, aValider, surs });
    const derniere = {};
    let q;
    let n = 0;
    const p = Math.random();
    while ((q = a.suivant())) {
      if (q.role === 'difficile' && derniere[q.cle] != null && nd === 1) assert.ok(n - derniere[q.cle] - 1 >= MEMO.ecart, `écart ${n - derniere[q.cle] - 1}`);
      if (q.role === 'difficile') derniere[q.cle] = n;
      a.repondre(q.cle, Math.random() < p + 0.3);
      n += 1;
      assert.ok(n <= MEMO.plafond, 'plafond');
    }
    assert.ok(a.etat().fini);
  }
});

test('batterie : tables, 36 repères et retenu en 3 jours au plus tôt', () => {
  assert.equal(Object.keys(ASTUCES).length, 36);
  let m = {};
  for (const [i, j] of ['2026-01-01', '2026-01-02', '2026-01-03'].entries()) { m = apresControle(m, true, j, 10); assert.equal(!!m.retenu, i === 2); }
  assert.deepEqual(produitsARetenir({}, {}), []);
});

test('batterie : verdict du mini-test et dette de vitesse, 3 000 bilans au hasard', () => {
  const leçons = SOUS_PALIERS.filter((s) => ['addsub', 'mul', 'div'].includes(s.type)).slice(0, 40);
  for (let k = 0; k < 3000; k++) {
    const sp = leçons[k % leçons.length];
    const n = sp.testNombre ?? 15;
    const justes = Math.floor(Math.random() * (n + 1));
    const resultats = Array.from({ length: n }, (_, i) => ({ ex: genererExercice(sp), juste: i < justes, dureeMs: 500 + Math.random() * 20000 }));
    const v = verdictMiniTest(sp, { justes, total: n, resultats, dureeMs: 60000 });
    assert.equal(v.justesOk, justes >= testMin(sp));
    assert.equal(v.reussi, v.justesOk && v.vitesseOk);
    if (!v.reussi) assert.ok(v.raison && !PARASITE.test(v.raison), `${sp.id} : raison « ${v.raison} »`);
    const lents = Math.floor(Math.random() * 4);
    const dette = valideeAvecDette({ essaisTest: Array.from({ length: lents }, () => ({ lent: true })) }, v);
    assert.equal(dette, !v.reussi && v.justesOk && !v.vitesseOk && lents >= 2);
  }
});

test('batterie : la leçon des anzan et des pièges existe bien dans le parcours', () => {
  assert.ok(sousPalier('p2-a') && sousPalier('p5-v'));
});
