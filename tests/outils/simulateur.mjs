/**
 * 0.47 : simulateur d'élève. Un élève fictif fait de VRAIES séances, jour après jour, avec le vrai
 * planificateur (modules/seance.js) et les vraies fonctions d'enregistrement (core/progression.js).
 * Il fait chaque point de la séance en enregistrant ce que l'écran correspondant enregistrerait, et
 * l'on vérifie à chaque étape les invariants du plan :
 *  - pas d'exception, textes sans « undefined », « NaN », « null » ni « [object » ;
 *  - chaque point a un titre, une durée finie et positive, un module qui existe ;
 *  - pas de point en double ; au début, la séance tient dans l'objectif (avec une marge) ;
 *  - pendant la séance, un point prévu au début ne disparaît pas tant qu'il n'est pas fait ;
 *  - faire un point le marque fait (sinon la séance ne finit jamais) ; la séance finit ;
 *  - un même geste n'est pas rappelé par deux points différents le même jour.
 *
 * Usage : node tests/outils/simulateur.mjs <profil> <depart> <jours> [graine]
 * Sortie : une ligne JSON { profil, depart, jours, anomalies, trajectoire, stats }.
 */
import { mock } from 'node:test';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// URL file:// : sous Windows, import() refuse un chemin absolu (« d: » pris pour un protocole).
const src = (f) => pathToFileURL(path.join(racine, 'src', f)).href;
const MODULES = new Set(readdirSync(path.join(racine, 'src', 'modules')).map((f) => f.replace(/\.js$/, '')));

/** Profils d'élève : justesse, vitesse (part du seuil de vitesse de la leçon), régularité, objectif. */
export const PROFILS = {
  rapide: { justesse: 0.97, vitesse: 0.75, regularite: 1, objectif: 30, abandon: 0, produitsDurs: [] },
  lent: { justesse: 0.88, vitesse: 1.25, regularite: 0.9, objectif: 20, abandon: 0.05, produitsDurs: ['6x8', '7x8', '4x7'] },
  irregulier: { justesse: 0.92, vitesse: 1.0, regularite: 0.5, objectif: 15, abandon: 0.3, produitsDurs: ['7x7', '6x7'] },
};
export const DEPARTS = ['debutant', 'intermediaire', 'avance'];

/** Générateur pseudo-aléatoire à graine (mulberry32) : la simulation est reproductible. */
function rng(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const INTERDITS = /\bundefined\b|\bNaN\b|\bnull\b|\[object /;

export async function simuler({ profil = 'rapide', depart = 'debutant', jours = 30, graine = 1, debut = '2026-12-07' } = {}) {
  const P = PROFILS[profil];
  const alea = rng(graine);
  Math.random = rng(graine * 7 + 3); // le code de l'application tire aussi : reproductible
  let maintenant = new Date(`${debut}T08:00:00`).getTime();
  mock.timers.enable({ apis: ['Date'], now: maintenant });
  const avancer = (minutes) => { maintenant += minutes * 60000; mock.timers.setTime(maintenant); };
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };

  const pr = await import(src('core/progression.js'));
  const { SOUS_PALIERS, sousPalier, genererExercice, familleLecon } = await import(src('core/curriculum.js'));
  const { PREREQUIS } = await import(src('core/parcours.js'));
  const { verdictMiniTest, seuilVitesseLecon, valideeAvecDette } = await import(src('core/minitest.js'));
  const { unites } = await import(src('core/maitrise.js'));
  const { programmeDuJour, apresControle, produitsARetenir } = await import(src('core/memoTables.js'));
  const { cleProduit } = await import(src('core/tables.js'));
  const { cleSemaine, PREKYU } = await import(src('core/examen.js'));
  const { prochainSousPalier } = await import(src('modules/lecons.js'));
  const { plan, planSur } = await import(src('modules/seance.js'));

  await pr.chargerProgression();
  const d = pr.progression();
  d.reglages.objectifMinutes = P.objectif;
  d.reglages.objectif25Vu = true;
  d.reglages.decouverte = false;
  // Niveau de départ : leçons déjà validées il y a un mois, avec un historique correct.
  const valider = (filtre) => {
    const il = new Date(maintenant - 30 * 86400000).toISOString().slice(0, 10);
    for (const s of SOUS_PALIERS) if (filtre(s)) d.paliers[s.id] = { reps: s.repetitions ?? 20, justes: s.repetitions ?? 20, valide: il, carte: s.type === 'theorie' || s.sansRevision ? null : { boite: 4, echeance: il }, hist: Array.from({ length: 30 }, () => ({ ok: 1, t: 1.4 })) };
  };
  if (depart === 'intermediaire') { const fin = sousPalier('p4-5').ordre; valider((s) => s.ordre <= fin && !s.id.startsWith('p6') && !s.id.startsWith('p7') && s.type !== 'anzan'); }
  if (depart === 'avance') valider((s) => (PREREQUIS[5] ?? []).includes(s.id));

  const anomalies = [];
  const trajectoire = [];
  const stats = { jours: 0, seances: 0, points: 0, minutes: 0, abandons: 0, rappelsDoubles: 0 };
  const signaler = (jour, quoi, detail) => { if (anomalies.length < 60) anomalies.push({ jour, quoi, detail: String(detail).slice(0, 300) }); };
  const aujourdhui = () => new Date(maintenant).toISOString().slice(0, 10);
  const tirer = (p) => alea() < p;

  // ---- faire un exercice de leçon : juste ou non, et son temps (part du seuil de vitesse)
  const progres = () => Math.max(0.7, 1 - 0.004 * stats.jours); // l'élève progresse un peu chaque jour
  async function faireLecon(sp, { test = null } = {}) {
    if (!sp) return;
    const e = pr.etatPalier(sp.id);
    if (sp.type === 'theorie') { await pr.validerPalier(sp.id, false); await pr.enregistrerSession({ module: 'lecons', mode: 'quiz', reglages: { sousPalier: sp.id }, total: sp.quiz?.length ?? 1, justes: sp.quiz?.length ?? 1, dureeMs: 120000 }); return; }
    if (sp.type === 'addsub' && !e.reconnu && !sp.mental) await pr.noterReconnu(sp.id);
    const seuil = (() => { try { return seuilVitesseLecon(sp).seuil ?? 3; } catch { return 3; } })();
    const exo = () => {
      const ex = genererExercice(sp, {}, sp.type === 'addsub' ? { pieges: true } : undefined);
      verifierExercice(sp, ex);
      const juste = tirer(P.justesse);
      const parUnite = seuil * P.vitesse * progres() * (0.85 + 0.3 * alea());
      let u = 1;
      try { u = unites(ex) || 1; } catch { u = 1; }
      return { ex, juste, dureeMs: parUnite * u * 1000, t: parUnite };
    };
    // Entraînement : 10 calculs.
    const lot = Array.from({ length: 10 }, exo);
    for (const r of lot) {
      await pr.compterRepetition(sp.id, r.juste, r.t);
      if (r.ex?.motifs?.length) await pr.noterGestes(r.juste ? r.ex.motifs : [], r.juste ? [] : [r.ex.motifs[0]], r.t, { format: `${r.ex.lignes?.length ?? 0}x${sp.chiffres ?? 1}` });
      if (!r.juste && r.ex?.type === 'addsub') await pr.noterErreurColonne(r.ex);
    }
    await pr.enregistrerSession({ module: 'lecons', mode: 'entrainement', reglages: { sousPalier: sp.id }, total: lot.length, justes: lot.filter((r) => r.juste).length, dureeMs: lot.reduce((t, r) => t + r.dureeMs, 0) });
    if (sp.type === 'anzan') await pr.memoriserChaine(sp.id, Math.min(sp.lignes, (e.chaine ?? 2) + (tirer(0.5) ? 1 : 0)));
    // Mini-test quand l'entraînement est fait (ou demandé).
    const e2 = pr.etatPalier(sp.id);
    if (!e2.valide && (test || e2.reps >= (sp.repetitions ?? 20))) {
      const n = sp.testNombre ?? 15;
      const res = Array.from({ length: n }, exo);
      const bilan = { justes: res.filter((r) => r.juste).length, total: n, resultats: res.map((r) => ({ ex: r.ex, juste: r.juste, dureeMs: r.dureeMs })), dureeMs: sp.testSecondes ? n * 2500 : res.reduce((t, r) => t + r.dureeMs, 0) };
      let v;
      try { v = verdictMiniTest(sp, bilan); } catch (err) { signaler(aujourdhui(), 'verdict', `${sp.id} : ${err.message}`); return; }
      await pr.enregistrerSession({ module: 'lecons', mode: 'test', reglages: { sousPalier: sp.id }, total: n, justes: bilan.justes, dureeMs: bilan.dureeMs });
      if (v.reussi) await pr.validerPalier(sp.id, !sp.sansRevision);
      else if (valideeAvecDette(pr.etatPalier(sp.id), v)) { await pr.validerAvecDette(sp.id, !sp.sansRevision); stats.dettes = (stats.dettes ?? 0) + 1; }
      else await pr.noterEchecTest(sp.id, { temps: v.temps, seuil: v.seuil, lent: v.justesOk && !v.vitesseOk });
    }
  }

  /** Un exercice doit être juste par construction : lignes, résultat, gestes permis. */
  const vus = new Set();
  function verifierExercice(sp, ex) {
    const cle = `${sp.id}`;
    const err = (m) => { if (!vus.has(cle + m)) { vus.add(cle + m); signaler(aujourdhui(), 'exercice', `${sp.id} : ${m} ${JSON.stringify(ex).slice(0, 160)}`); } };
    if (!ex) return err('exercice vide');
    if (ex.type === 'addsub' && ex.lignes && !ex.decimales) {
      const v = ex.lignes.reduce((s, l, i) => (i === 0 ? l.n : l.op === '+' ? s + l.n : s - l.n), 0);
      if (v !== ex.resultat) err(`résultat ${ex.resultat} au lieu de ${v}`);
      if (ex.lignes.some((l) => !Number.isFinite(l.n) || l.n < 0)) err('ligne invalide');
    }
    if (ex.type === 'mul' && Number.isInteger(ex.a) && Number.isInteger(ex.b) && ex.resultat !== ex.a * ex.b && !ex.decimales && !ex.arrondi) err('produit faux');
    if (ex.type === 'div' && Number.isInteger(ex.a) && Number.isInteger(ex.b) && !ex.decimales && !ex.arrondi && ex.resultat !== Math.floor(ex.a / ex.b) && ex.reste == null) err('quotient faux');
    if (ex.resultat != null && typeof ex.resultat === 'number' && !Number.isFinite(ex.resultat)) err('résultat non fini');
  }

  // ---- faire un point de la séance : ce que l'écran visé enregistrerait
  async function faire(it) {
    const [mod, p = {}] = it.aller ?? [];
    const session = (s) => pr.enregistrerSession({ total: 10, justes: 9, dureeMs: (it.minutes ?? 3) * 60000, reglages: {}, ...s });
    switch (mod) {
      case 'lecons': {
        const sp = sousPalier(p.sousPalier) ?? prochainSousPalier();
        await faireLecon(sp, { test: p.onglet === 'test' });
        break;
      }
      case 'revisions': {
        const dues = pr.revisionsDues();
        for (const id of dues.slice(0, p.melange ? 4 : 1)) await pr.enregistrerRevision(id, tirer(P.justesse));
        await session(p.melange ? { module: 'revisions', mode: 'melange', reglages: { lecons: dues.slice(0, 4) } } : { module: 'revisions', mode: 'flash', reglages: { sousPalier: dues[0] ?? null } });
        break;
      }
      case 'erreurs': {
        const { erreursARejouer } = pr;
        for (const ex of erreursARejouer()) await pr.retirerErreurColonne(ex);
        await session({ module: 'erreurs', mode: 'rejouer' });
        break;
      }
      case 'drills': {
        if (p.tables === 'retenir') await faireRetenir();
        else if (p.tables) {
          for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) {
            const c = cleProduit(a, b);
            if (p.tables !== '81' && produitsARetenir(pr.statsTables(), pr.memoTables()).includes(c)) continue;
            const dur = P.produitsDurs.includes(c) && !pr.memoTables()[c]?.retenu;
            await pr.noterProduit(c, !(dur ? tirer(0.4) : tirer(0.03)), dur ? 3.5 : 1.2 * P.vitesse, null);
          }
          await session({ module: 'drills', mode: `tables-${p.tables}` });
        } else if (p.quotient) await session({ module: 'drills', mode: 'quotient' });
        else if (p.drill) { await pr.noterDrill?.(p.drill, true, 30000); await session({ module: 'drills', mode: p.drill, total: 1, justes: 1, reglages: { priorite: false } }); }
        else await session({ module: 'drills', mode: 'directs' });
        break;
      }
      case 'anzan': await session({ module: 'anzan', mode: p.mode ?? 'adapte', reglages: { ...p, palierAnzan: p.mode === 'grade' ? null : 1 } }); break;
      case 'jeux': await session({ module: 'jeux', mode: p.jeu === 'complement' ? `complement-${p.cible}` : p.jeu }); break;
      case 'rythme': await session({ module: 'rythme', mode: p.surcharge ? 'surcharge' : p.jeu, reglages: { cibles: p.cibles ?? [], ...(p.format ? { format: 'grade', proposition: p.format.proposition } : {}) } }); break;
      case 'planches': await session({ module: 'planches', mode: p.ancrage ? 'ancrage' : p.genre ? `genre:${p.genre}` : p.cible ?? 'appris', reglages: { ...p } }); break;
      case 'marches': await session(p.surcharge ? { module: 'marches', mode: 'surcharge', reglages: { partie: p.surcharge.type } } : { module: 'marches', mode: 'feuille', reglages: {} }); break;
      case 'muldiv': await session({ module: 'muldiv', mode: p.type, reglages: { ...p } }); break;
      case 'verification': await session({ module: 'verification', mode: p.geste ?? `famille:${p.famille}` }); break;
      case 'defis': await session({ module: 'defis', mode: p.semaine ? 'semaine' : 'echelle', reglages: {} }); break;
      case 'dictee': await session({ module: 'dictee', mode: 'yomiage' }); break;
      case 'examen': {
        const reussi = tirer(P.justesse);
        await session({ module: 'examen', mode: 'socle', reglages: { format: 'socle' } });
        await pr.proposerMeilleurScore(cleSemaine(aujourdhui()), reussi ? 9 : 6, { total: 10, reussi, socle: true });
        if (reussi) for (const x of PREKYU) if (!d.records[`prekyu-${x.id}`]) { await pr.proposerMeilleurScore(`prekyu-${x.id}`, 9, { reussi: true, socle: true }); break; }
        break;
      }
      case 'epreuves': await session({ module: 'epreuves', mode: p.grade ?? 'dan', reglages: { ...p } }); break;
      default: signaler(aujourdhui(), 'module inconnu', `${mod} (${it.titre})`);
    }
    avancer(it.minutes ?? 3);
  }

  async function faireRetenir() {
    const date = aujourdhui();
    const prog = programmeDuJour(pr.statsTables(), pr.memoTables(), date);
    for (const c of prog.controles) {
      const m = pr.memoTables()[c];
      const ok = tirer(Math.min(0.95, 0.55 + 0.15 * (m.jours?.length ?? 0) + 0.1));
      await pr.noterMemo(c, apresControle(m, ok, date, pr.statsTables()[c]?.essais ?? 0));
    }
    for (const c of prog.difficiles(pr.memoTables())) { const m = pr.memoTables()[c] ?? {}; await pr.noterMemo(c, { ...m, debut: m.debut ?? date, vu: date, jours: m.jours ?? [] }); }
    await pr.enregistrerSession({ module: 'drills', mode: 'tables-retenir', total: 30, justes: 28, dureeMs: 240000 });
  }

  /** Invariants d'un plan. */
  function controlerPlan(p, jour, quand) {
    const tous = [...p.essentiel, ...p.bonus];
    for (const it of tous) {
      if (!it.titre) signaler(jour, 'point sans titre', JSON.stringify(it).slice(0, 120));
      const texte = `${it.titre} ${it.detail ?? ''} ${it.pourquoi ?? ''}`;
      if (INTERDITS.test(texte)) signaler(jour, 'texte parasite', `${quand} : ${texte.match(new RegExp(`.{0,50}(${INTERDITS.source}).{0,30}`))?.[0]}`);
      if (it.aller && !MODULES.has(it.aller[0])) signaler(jour, 'module inexistant', `${it.titre} → ${it.aller[0]}`);
    }
    for (const it of p.essentiel) if (!(Number.isFinite(it.minutes) && it.minutes > 0)) signaler(jour, 'durée invalide', `${quand} : ${it.titre} (${it.minutes})`);
    const cles = p.essentiel.map((it) => `${it.titre}|${JSON.stringify(it.aller)}`);
    const doubles = cles.filter((c, i) => cles.indexOf(c) !== i);
    if (doubles.length) signaler(jour, 'point en double', `${quand} : ${doubles.join(' ; ')}`);
    if (INTERDITS.test(p.mot?.texte ?? p.mot ?? '')) signaler(jour, 'texte parasite', `mot du prof : ${String(p.mot?.texte ?? p.mot).slice(0, 120)}`);
  }

  /** Gestes visés par un point (rappels ciblés : réveil, vérification, planche ou lièvre sur un geste). */
  const gestesVises = (it) => {
    const p = it.aller?.[1] ?? {};
    const g = [];
    if (Array.isArray(p.cibles) && p.cibles.length === 1) g.push(p.cibles[0]);
    if (p.geste) g.push(p.geste);
    if (p.cible && /:/.test(p.cible) && p.mode === 'seul') g.push(p.cible);
    return g;
  };

  for (let j = 0; j < jours; j++) {
    const date = aujourdhui();
    stats.jours = j;
    if (j > 0 && !tirer(P.regularite)) { avancer(24 * 60); continue; }
    let p0;
    const debutSeance = maintenant;
    try { p0 = plan(d, debutSeance, null); } catch (err) { signaler(date, 'exception plan', err.stack?.split('\n').slice(0, 3).join(' | ')); avancer(24 * 60); continue; }
    controlerPlan(p0, date, 'début');
    if (globalThis.__trace === date) console.log('DÉBUT', p0.essentiel.map((it) => `[${it.blocSeance}] ${it.id ?? '-'} ${it.titre} ${it.fait ? 'FAIT' : ''}`).join('\n'));
    const objectif = pr.reglagesUtilisateur().objectifMinutes ?? P.objectif;
    if (p0.minutes > objectif + 12 && !p0.essentiel.some((it) => it.examen)) signaler(date, 'séance trop longue', `${p0.minutes} min pour ${objectif} : ${p0.essentiel.map((it) => `${it.titre} ${it.minutes}`).join(', ')}`);
    // Un même geste visé par deux points le même jour.
    const g = p0.essentiel.flatMap((it) => gestesVises(it).map((c) => [c, it.titre]));
    const parGeste = new Map();
    for (const [c, t] of g) parGeste.set(c, [...(parGeste.get(c) ?? []), t]);
    for (const [c, t] of parGeste) if (t.length > 1) { stats.rappelsDoubles += 1; signaler(date, 'geste rappelé deux fois', `${c} : ${t.join(' / ')}`); }

    await pr.commencerSeance({ decision: p0.decision, gesteBloc: p0.gesteBloc, blocIds: p0.blocIds, prevus: p0.prevus, minutesPrevues: p0.minutesPrevues, pointsPrevus: p0.pointsPrevus, partie: p0.partie });
    stats.seances += 1;
    let cur = p0;
    const prevus = new Set(p0.essentiel.filter((it) => !it.fait).map((it) => it.titre));
    let etapes = 0;
    const essais = new Map();
    const abandon = tirer(P.abandon);
    for (;;) {
      const restants = cur.essentiel.filter((it) => !it.fait);
      if (!restants.length) break;
      if (abandon && etapes >= Math.ceil(cur.essentiel.length / 2)) { stats.abandons += 1; break; }
      if (etapes > 25) { signaler(date, 'séance sans fin', restants.map((it) => it.titre).join(', ')); break; }
      const it = restants[0];
      try { await faire(it); } catch (err) { signaler(date, 'exception en faisant', `${it.titre} : ${err.stack?.split('\n').slice(0, 2).join(' | ')}`); break; }
      etapes += 1;
      stats.points += 1;
      let suivant;
      try { suivant = planSur(d, debutSeance, pr.seanceEnCours()); } catch (err) { signaler(date, 'exception plan en cours', err.message); break; }
      controlerPlan(suivant, date, `après « ${it.titre} »`);
      if (globalThis.__trace === date) console.log(`APRÈS ${it.titre}\n`, suivant.essentiel.map((x) => `[${x.blocSeance}] ${x.id ?? '-'} ${x.titre} ${x.fait ? 'FAIT' : ''}`).join('\n'));
      const meme = suivant.essentiel.find((x) => x.titre === it.titre && JSON.stringify(x.aller) === JSON.stringify(it.aller));
      // Une leçon est faite quand son temps prévu est passé : on la reprend (6 fois au plus).
      const cleIt = `${it.titre}|${JSON.stringify(it.aller)}`;
      essais.set(cleIt, (essais.get(cleIt) ?? 0) + 1);
      if (meme && !meme.fait && (it.aller?.[0] !== 'lecons' || essais.get(cleIt) >= 6)) signaler(date, 'point non marqué fait', `${it.titre} → ${JSON.stringify(it.aller)} (${essais.get(cleIt)} fois)`);
      const base = (t) => t.split(' · ')[0];
      for (const t of prevus) if (!suivant.essentiel.some((x) => x.titre === t || (x.examen && base(x.titre) === base(t))) && !cur.essentiel.find((x) => x.titre === t)?.fait && t !== it.titre) signaler(date, 'point prévu disparu', `${t} (après « ${it.titre} »)`);
      cur = suivant;
    }
    stats.minutes += Math.round((maintenant - debutSeance) / 60000);
    await pr.finirSeance?.();
    const valides = Object.values(d.paliers).filter((x) => x.valide).length;
    trajectoire.push({ j, date, minutes: p0.minutes, points: p0.essentiel.length, decision: p0.decision?.titre ?? p0.decision?.type ?? null, lecon: prochainSousPalier()?.id ?? null, valides, aRetenir: produitsARetenir(pr.statsTables(), pr.memoTables()).length });
    // Jour suivant, 8 h.
    const demain = new Date(`${date}T08:00:00`).getTime() + 86400000;
    maintenant = demain; mock.timers.setTime(maintenant);
  }
  if (process.env.SIM_SORTIE) (await import('node:fs')).writeFileSync(process.env.SIM_SORTIE, localStorage.getItem('soroban-progression'));
  return { profil, depart, jours, anomalies, trajectoire, stats };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [profil = 'rapide', depart = 'debutant', jours = '30', graine = '1', debut] = process.argv.slice(2);
  const r = await simuler({ profil, depart, jours: Number(jours), graine: Number(graine), ...(debut ? { debut } : {}) });
  process.stdout.write(`${JSON.stringify(r)}\n`);
  process.exit(0);
}
