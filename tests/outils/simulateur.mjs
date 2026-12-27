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

/**
 * Profils d'élève. 0.48 (audit 0.47) : erreurs et vitesse PAR FAMILLE de gestes, en valeur absolue,
 * avec apprentissage (avant : une justesse et une vitesse relatives au seuil de la leçon, si bien que
 * l'élève « lent » était lent partout de la même façon, et jamais bloqué par un geste).
 *   erreur : multiplicateur des erreurs par geste ; vitesse : multiplicateur des temps par chiffre ;
 *   regularite : part des jours pratiqués ; abandon : part des séances arrêtées à mi-chemin.
 */
export const PROFILS = {
  rapide: { erreur: 0.5, vitesse: 0.75, regularite: 1, objectif: 30, abandon: 0, produitsDurs: [] },
  lent: { erreur: 0.8, vitesse: 1.45, regularite: 0.9, objectif: 20, abandon: 0.05, produitsDurs: ['6x8', '7x8', '4x7'] },
  irregulier: { erreur: 1.4, vitesse: 1.0, regularite: 0.5, objectif: 15, abandon: 0.3, produitsDurs: ['7x7', '6x7'] },
};
/** Erreur par geste (probabilité de rater ce geste dans une colonne) et temps par chiffre, au départ. */
const ERREUR0 = { direct: 0.004, petit: 0.02, grand: 0.025, mixte: 0.03, cascade: 0.035 };
const TEMPS0 = { direct: 1.5, petit: 2.0, grand: 2.3, mixte: 2.6, cascade: 2.8 };
const RANGS = ['direct', 'petit', 'grand', 'mixte', 'cascade'];
const familleDe = (c) => (c.startsWith('cascade') ? 'cascade' : c.split(':')[1]);
export const DEPARTS = ['debutant', 'intermediaire', 'avance'];

/** Générateur pseudo-aléatoire à graine (mulberry32) : la simulation est reproductible. */
function rng(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const INTERDITS = /\bundefined\b|\bNaN\b|\bnull\b|\[object /;

export async function simuler({ profil = 'rapide', depart = 'debutant', jours = 30, graine = 1, debut = '2026-12-07' } = {}) {
  const P = { ...PROFILS[profil] };
  P.justesse = 1 - 0.06 * P.erreur; // révisions, examens
  const alea = rng(graine);
  Math.random = rng(graine * 7 + 3); // le code de l'application tire aussi : reproductible
  let maintenant = new Date(`${debut}T08:00:00`).getTime();
  mock.timers.enable({ apis: ['Date'], now: maintenant });
  const avancer = (minutes) => { maintenant += minutes * 60000; mock.timers.setTime(maintenant); };
  globalThis.localStorage = { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } };

  const pr = await import(src('core/progression.js'));
  const { SOUS_PALIERS, sousPalier, fluxEquilibre, familleLecon, TEST, objectifLecon } = await import(src('core/curriculum.js'));
  const { phasesLecon, etatInitial, phaseCourante, apresColonne, autorisesPhase, gestesVises: gestesViseLecon, enduranceExigee } = await import(src('core/phases.js'));
  const { localiserErreur } = await import(src('core/diagnostic.js'));
  const rem = await import(src('core/remediation.js'));
  const { chiffresColonne } = await import(src('core/curriculum.js'));
  const { formatProbleme } = await import(src('core/mesures.js'));
  const { NIVEAUX } = await import(src('core/maitrise.js'));
  const { PREREQUIS } = await import(src('core/parcours.js'));
  const { verdictMiniTest, seuilVitesseLecon, valideeAvecDette, testsDuJour, MINI_TESTS_PAR_JOUR } = await import(src('core/minitest.js'));
  const { estValide } = await import(src('core/parcours.js'));
  const { unites } = await import(src('core/maitrise.js'));
  const { programmeDuJour, apresControle, produitsARetenir } = await import(src('core/memoTables.js'));
  const { cleProduit, produitLent } = await import(src('core/tables.js'));
  const { creerVitesseTables } = await import(src('core/vitesseTables.js'));
  const { serieTestTables } = await import(src('core/testTables.js'));
  const { cleSemaine, PREKYU, examenCompletHebdo } = await import(src('core/examen.js'));
  const { prochainSousPalier, testOuvertLecon } = await import(src('modules/lecons.js'));
  const { plan, planSur } = await import(src('modules/seance.js'));
  const { contraintes, contraintesCibles } = await import(src('modules/planches.js'));
  const { creerTranchesMarathon } = await import(src('core/marathonTranches.js'));
  const { horsAcquis } = await import(src('core/permis.js'));
  const { motifsAppris } = await import(src('core/parcours.js'));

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

  // ---- l'élève : chaque famille de gestes s'apprend avec la pratique (colonnes qui la contiennent)
  const pratique = Object.fromEntries(RANGS.map((f) => [f, 0]));
  for (const [c, f] of Object.entries(d.motifs ?? {})) pratique[familleDe(c)] += f.essais ?? 0;
  const erreurGeste = (f) => ERREUR0[f] * P.erreur * Math.max(0.35, Math.exp(-pratique[f] / 600));
  const tempsFamille = (f) => TEMPS0[f] * P.vitesse * Math.max(0.5, 1 / (1 + pratique[f] / 2500));
  const progres = () => Math.max(0.7, 1 - 0.004 * stats.jours); // autres exercices (×, ÷, lecture…)

  /** Une réponse de l'élève : { juste, reponse, dureeMs, t } (t : secondes par chiffre). */
  function repondre(sp, ex) {
    let u = 1;
    try { u = unites(ex) || 1; } catch { u = 1; }
    if (ex.type === 'addsub' && ex.motifs && !ex.decimales && !ex.negatif) {
      const ms = ex.motifs.length ? ex.motifs : ['+1:direct'];
      const pire = ms.map(familleDe).reduce((a, b) => (RANGS.indexOf(b) > RANGS.indexOf(a) ? b : a), 'direct');
      const lecture = 0.0015 * P.erreur * u;
      const pFaux = 1 - ms.reduce((q, m) => q * (1 - erreurGeste(familleDe(m))), 1) * (1 - lecture);
      const juste = alea() >= pFaux;
      const t = tempsFamille(pire) * (0.85 + 0.3 * alea());
      for (const f of new Set(ms.map(familleDe))) pratique[f] += 1;
      let reponse = ex.resultat;
      if (!juste) {
        // Une erreur vraisemblable : boule céleste oubliée (±5), retenue ou emprunt oublié (±10), ou un
        // chiffre mal lu (±1), sur une tige au hasard.
        const fautif = familleDe(ms[Math.floor(alea() * ms.length)]);
        const chiffres = Math.max(...ex.lignes.map((l) => String(l.n).length));
        const k = Math.floor(alea() * chiffres);
        const delta = (fautif === 'petit' ? 5 : fautif === 'direct' ? 1 : 10) * 10 ** k * (alea() < 0.5 ? 1 : -1);
        reponse = ex.resultat + delta >= 0 ? ex.resultat + delta : ex.resultat - delta;
      }
      return { juste, reponse, dureeMs: (t * u + 1.5) * 1000, t, u };
    }
    // Les autres exercices (×, ÷, lecture, paires, anzan…) : justesse et allure relatives au seuil.
    const seuil = (() => { try { return seuilVitesseLecon(sp).seuil ?? 3; } catch { return 3; } })();
    const juste = alea() >= 0.06 * P.erreur * Math.max(0.35, Math.exp(-(pr.etatPalier(sp.id).reps ?? 0) / 400));
    const t = seuil * P.vitesse * progres() * (0.85 + 0.3 * alea());
    return { juste, reponse: juste ? ex.resultat : null, dureeMs: t * u * 1000, t };
  }

  /**
   * Une leçon pendant `minutes` : comme l'écran (modules/lecons.js), colonne par colonne, phases
   * comprises ; le mini-test dès que l'écran le propose (jauge pleine ou coupe-file, 2 par jour au plus).
   * Rend le temps passé, en minutes.
   */
  async function faireLecon(sp, { minutes = 10, test = false } = {}) {
    if (!sp) return 0;
    const e0 = pr.etatPalier(sp.id);
    if (sp.type === 'theorie') { await pr.validerPalier(sp.id, false); await pr.enregistrerSession({ module: 'lecons', mode: 'quiz', reglages: { sousPalier: sp.id }, total: sp.quiz?.length ?? 1, justes: sp.quiz?.length ?? 1, dureeMs: 120000 }); return 2; }
    if (sp.type === 'addsub' && !e0.reconnu && !sp.mental) await pr.noterReconnu(sp.id);
    const planPh = phasesLecon(sp);
    let etatPh = planPh ? (e0.phase ?? etatInitial(planPh, false, { sansRampe: false })) : null;
    const cascadesOk = estValide(d, 'p5-4');
    const poids = () => (sp.type === 'anzan' ? pr.poidsAnzan(sp.cibles) : rem.poidsRemediation(pr.etatPalier(sp.id).remediation, pr.poidsAdaptatifs(sp.type === 'addsub' ? sp.cibles : [])));
    const ctxPhase = () => {
      const fr = rem.formatRemediation(pr.etatPalier(sp.id).remediation);
      if (fr) return { format: { chiffres: sp.chiffres, ...(sp.chiffresMax ? { chiffresMax: sp.chiffresMax } : {}), lignes: fr.lignes, ...(sp.autorises ? { autorises: autorisesPhase(sp, cascadesOk) } : {}) }, horsFormat: true };
      if (!planPh) return {};
      const ph = phaseCourante(planPh, etatPh);
      return ph.format ? { format: { ...ph.format, autorises: autorisesPhase(sp, cascadesOk) } } : {};
    };
    const seuilArgent = (() => { try { return seuilVitesseLecon(sp).seuil ?? NIVEAUX[2].temps.addsub; } catch { return NIVEAUX[2].temps.addsub; } })();
    let ms = 0;
    let lot = { total: 0, justes: 0, dureeMs: 0 };
    const enregistrerLot = async () => { if (lot.total) await pr.enregistrerSession({ module: 'lecons', mode: 'entrainement', reglages: { sousPalier: sp.id }, ...lot }); lot = { total: 0, justes: 0, dureeMs: 0 }; };
    const testPossible = () => {
      const e = pr.etatPalier(sp.id);
      return !e.valide && (testOuvertLecon(sp, e) || e.coupeFile) && testsDuJour(d, sp.id, aujourdhui()) < MINI_TESTS_PAR_JOUR;
    };
    let flux = fluxEquilibre(sp, 10, poids);
    let n = 0;
    // Une leçon déjà validée (rattrapage, automatisation) se travaille aussi ; une leçon validée en
    // route (mini-test réussi) rend la main à la séance, comme l'écran.
    const dejaValide = !!e0.valide;
    while (ms < minutes * 60000 && (dejaValide || !pr.etatPalier(sp.id).valide)) {
      if (testPossible()) { await enregistrerLot(); ms += await miniTest(sp, poids); continue; }
      if (n > 0 && n % 10 === 0) flux = fluxEquilibre(sp, 10, poids);
      n += 1;
      const ctx = ctxPhase();
      const ex0 = flux({ pieges: sp.type === 'addsub', ...ctx });
      const ex = ctx.horsFormat ? { ...ex0, phase: planPh ? 'remediation' : ex0.phase, horsFormat: true } : planPh ? { ...ex0, phase: phaseCourante(planPh, etatPh).id } : ex0;
      verifierExercice(sp, ex);
      const r = repondre(sp, ex);
      ms += r.dureeMs;
      lot.total += 1; lot.justes += r.juste ? 1 : 0; lot.dureeMs += r.dureeMs;
      if (lot.total >= 10) await enregistrerLot();
      const ref = !ex.horsFormat && (!planPh || ex.phase === 'reference');
      if (rem.remediationEnCours(pr.etatPalier(sp.id))) { await pr.noterRemediation(sp.id, rem.apresColonneRemediation(pr.etatPalier(sp.id).remediation, r.juste, sp)); stats.colonnesRemediation = (stats.colonnesRemediation ?? 0) + 1; }
      const loc = r.juste || r.reponse == null ? null : localiserErreur(ex, r.reponse);
      if (ex.motifs) await pr.noterGestes(r.juste ? ex.motifs : [], loc?.motifs ?? [], r.t, { format: formatProbleme(ex), horsReference: !ref, colonne: r.reponse == null ? null : ex.motifs, unites: r.u });
      if (!r.juste && ex.type === 'addsub') await pr.noterErreurColonne(ex);
      await pr.noterReponse(r.juste);
      if (sp.type === 'anzan') { if ((pr.etatPalier(sp.id).chaine ?? 2) >= sp.lignes) await pr.noterChaineComplete(sp.id); await pr.memoriserChaine(sp.id, Math.min(sp.lignes, (pr.etatPalier(sp.id).chaine ?? 2) + (r.juste && tirer(0.2) ? 1 : 0))); if (ex.gestesAnzan) await pr.noterGestesAnzan(ex.gestesAnzan, r.juste); }
      if (planPh && ex.phase) {
        const plusieursAmis = ex.phase === 'montee' || ex.phase === 'endurance';
        const erreurVisee = !r.juste && (loc ? loc.motifs.some((m) => sp.cibles.includes(m)) : !plusieursAmis && gestesViseLecon(sp, ex) > 0);
        const endu = ex.phase === 'endurance';
        const gestes = gestesViseLecon(sp, ex);
        const gestesPleins = (pr.etatPalier(sp.id).gestesVises ?? 0) + gestes >= objectifLecon(sp);
        const enduFaite = (pr.etatPalier(sp.id).colonnesEnd ?? 0) + (endu ? 1 : 0) >= enduranceExigee(planPh);
        etatPh = apresColonne(planPh, etatPh, { juste: r.juste, rapide: r.t <= seuilArgent, erreurVisee, jaugePleine: gestesPleins && enduFaite, versEndurance: gestesPleins && !enduFaite });
        await pr.noterPhaseLecon(sp.id, { etat: etatPh, gestes, reference: ref, endurance: endu });
        await pr.compterRepetition(sp.id, r.juste, ref ? r.t : undefined, formatProbleme(ex));
      } else await pr.compterRepetition(sp.id, r.juste, ref ? r.t : undefined, ex.type === 'addsub' ? formatProbleme(ex) : null);
      if (!['tenir', 'lire', 'complement'].includes(sp.type)) await pr.verifierCoupeFile(sp.id, planPh ? Infinity : sp.repetitions, familleLecon(sp));
      if (test && !testPossible() && testsDuJour(d, sp.id, aujourdhui()) >= MINI_TESTS_PAR_JOUR) break;
    }
    await enregistrerLot();
    return ms / 60000;
  }

  /** Le mini-test, comme l'écran : série équilibrée, verdict, validation (ou dette), échec noté. */
  async function miniTest(sp, poids) {
    const n = sp.testNombre ?? TEST.exercices;
    const flux = fluxEquilibre(sp, n, poids);
    const res = Array.from({ length: n }, () => { const ex = flux(); verifierExercice(sp, ex); return { ex, ...repondre(sp, ex) }; });
    const bilan = { justes: res.filter((r) => r.juste).length, total: n, resultats: res.map((r) => ({ ex: r.ex, juste: r.juste, dureeMs: r.dureeMs, reponse: r.reponse })), dureeMs: res.reduce((t, r) => t + r.dureeMs, 0) };
    for (const r of res) if (r.ex.motifs) { const loc = r.juste ? null : localiserErreur(r.ex, r.reponse); await pr.noterGestes(r.juste ? r.ex.motifs : [], loc?.motifs ?? [], r.t, { format: formatProbleme(r.ex), colonne: r.ex.motifs }); }
    let v;
    try { v = verdictMiniTest(sp, bilan); } catch (err) { signaler(aujourdhui(), 'verdict', `${sp.id} : ${err.message}`); return bilan.dureeMs; }
    await pr.enregistrerSession({ module: 'lecons', mode: 'test', reglages: { sousPalier: sp.id }, total: n, justes: bilan.justes, dureeMs: bilan.dureeMs });
    stats.tests = (stats.tests ?? 0) + 1;
    if (v.reussi) await pr.validerPalier(sp.id, !sp.sansRevision);
    else if (valideeAvecDette(pr.etatPalier(sp.id), v)) { await pr.validerAvecDette(sp.id, !sp.sansRevision); stats.dettes = (stats.dettes ?? 0) + 1; }
    else if (rem.valideeAvecDetteJustesse(sp, pr.etatPalier(sp.id), v)) { await pr.validerAvecDetteJustesse(sp.id, !sp.sansRevision); stats.dettesJustesse = (stats.dettesJustesse ?? 0) + 1; }
    else {
      stats.testsRates = (stats.testsRates ?? 0) + 1;
      let r = null;
      if (!v.justesOk && (pr.etatPalier(sp.id).echecsJustesse ?? 0) + 1 >= rem.ECHECS_AVANT_REMEDIATION) {
        r = rem.debutRemediation(rem.diagnostiquer(sp, bilan.resultats, { seuil: v.seuil, chiffres: chiffresColonne(sp) }), sp, aujourdhui(), chiffresColonne(sp));
        stats.remediations = { ...(stats.remediations ?? {}), [r.type]: ((stats.remediations ?? {})[r.type] ?? 0) + 1 };
      }
      await pr.noterEchecTest(sp.id, { temps: v.temps, seuil: v.seuil, lent: v.justesOk && !v.vitesseOk, justesOk: v.justesOk }, r);
    }
    return bilan.dureeMs;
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
        // Une leçon dure le temps prévu par le plan (une leçon coupée reprend au point suivant).
        const sp = sousPalier(p.sousPalier) ?? prochainSousPalier();
        avancer(Math.max(1, Math.round(await faireLecon(sp, { minutes: it.minutes ?? 10, test: p.onglet === 'test' }))));
        return;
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
          // 0.58 (audit 0.57 A4-01) : comme l'écran. Diagnostic : les 81 produits (1 × 1 compris) ; test des
          // tables : enregistré par enregistrerTestTables (sinon il reste dû chaque jour et remplace l'étape
          // « Tables » pour toujours) ; « mes plus lents » : 20 produits tirés par produitLent, comme le drill.
          const reponse = (c) => { const dur = P.produitsDurs.includes(c) && !pr.memoTables()[c]?.retenu; return { juste: !(dur ? tirer(0.4) : tirer(0.03)), t: dur ? 3.5 : 1.2 * P.vitesse }; };
          if (p.tables === 'test') {
            const reps = serieTestTables().map((ex) => { const r = reponse(cleProduit(ex.a, ex.b)); return { a: ex.a, b: ex.b, juste: r.juste, t: r.t, reponse: r.juste ? ex.a * ex.b : ex.a * ex.b + 1 }; });
            await pr.enregistrerTestTables(reps, aujourdhui());
          } else if (p.tables === 'vitesse') {
            const v = creerVitesseTables(pr.statsTables(), new Set(produitsARetenir(pr.statsTables(), pr.memoTables())));
            for (let ex = v.suivant(); ex; ex = v.suivant()) {
              const r = reponse(cleProduit(ex.a, ex.b));
              await pr.noterProduit(cleProduit(ex.a, ex.b), r.juste, r.t, null);
              v.repondre(ex, r.juste);
            }
          } else if (p.tables === 'lents') {
            let prec = null;
            for (let k = 0; k < 20; k++) {
              const ex = produitLent(pr.statsTables(), prec, new Set(produitsARetenir(pr.statsTables(), pr.memoTables())));
              const c = cleProduit(ex.a, ex.b);
              const r = reponse(c);
              await pr.noterProduit(c, r.juste, r.t, null);
              prec = c;
            }
          } else {
            for (let a = p.tables === '81' ? 1 : 2; a <= 9; a++) for (let b = a; b <= 9; b++) {
              const c = cleProduit(a, b);
              if (p.tables !== '81' && produitsARetenir(pr.statsTables(), pr.memoTables()).includes(c)) continue;
              const r = reponse(c);
              await pr.noterProduit(c, r.juste, r.t, null);
            }
          }
          await session({ module: 'drills', mode: `tables-${p.tables}` });
        } else if (p.quotient) await session({ module: 'drills', mode: 'quotient' });
        else if (p.drill) { await pr.noterDrill?.(p.drill, true, 30000); await session({ module: 'drills', mode: p.drill, total: 1, justes: 1, reglages: { priorite: false } }); }
        else await session({ module: 'drills', mode: 'directs' });
        break;
      }
      case 'anzan': await session({ module: 'anzan', mode: p.mode ?? 'adapte', reglages: { ...p, palierAnzan: p.mode === 'grade' ? null : 1 } }); break;
      case 'jeux': await session({ module: 'jeux', mode: p.jeu === 'complement' ? `complement-${p.cible}` : p.jeu }); break;
      case 'rythme': {
        // 0.58 (audit 0.57 A2-01) : un marathon proposé doit pouvoir se générer (8 tranches, avec le vrai
        // générateur), sans geste hors acquis.
        if (p.jeu === 'marathon') {
          const c = p.cibles?.length ? contraintesCibles(p.cibles) : contraintes(p.cible ?? 'lents');
          const acquis = motifsAppris(d);
          try {
            const g = creerTranchesMarathon({ contraintes: c, chiffres: p.chiffres ?? 1, chiffresMax: p.chiffresMax, tranche: p.tranche, zeros: p.zeros, cascade: p.variante === 'cascade', acquis });
            let v = 0;
            for (let k = 0; k < 8; k++) {
              const t = g.suivante(v, k === 0);
              const hors = horsAcquis({ type: 'addsub', lignes: k === 0 ? t.lignes : [{ op: '+', n: t.depart }, ...t.lignes] }, new Set([...acquis, ...c.cibles]));
              if (hors.length) { signaler(aujourdhui(), 'marathon hors acquis', `${it.titre} : ${hors.join(', ')}`); break; }
              v = t.resultat;
            }
          } catch (e) { signaler(aujourdhui(), 'marathon impossible', `${it.titre} (${JSON.stringify(p)}) : ${e.message}`); }
        }
        await session({ module: 'rythme', mode: p.surcharge ? 'surcharge' : p.jeu, reglages: { cibles: p.cibles ?? [], ...(p.format ? { format: 'grade', proposition: p.format.proposition } : {}) } });
        break;
      }
      case 'planches': await session({ module: 'planches', mode: p.ancrage ? 'ancrage' : p.genre ? `genre:${p.genre}` : p.cible ?? 'appris', reglages: { ...p } }); break;
      case 'marches': await session(p.surcharge ? { module: 'marches', mode: 'surcharge', reglages: { partie: p.surcharge.type } } : { module: 'marches', mode: 'feuille', reglages: {} }); break;
      case 'muldiv': await session({ module: 'muldiv', mode: p.type, reglages: { ...p } }); break;
      case 'verification': await session({ module: 'verification', mode: p.geste ?? `famille:${p.famille}` }); break;
      case 'defis': await session({ module: 'defis', mode: p.semaine ? 'semaine' : 'echelle', reglages: {} }); break;
      case 'dictee': await session({ module: 'dictee', mode: 'yomiage' }); break;
      case 'minaoshi': {
        await session({ module: 'minaoshi', mode: 'seance', reglages: { minutes: p.minutes } });
        await pr.noterVerification({ date: aujourdhui(), lecture: { justes: 8, total: 10, erreurs: {}, niveau: { duree: 900, chiffres: 6, suite: 0 } }, detection: { justes: 9, total: 12, secondes: 8 }, relecture: null });
        break;
      }
      case 'examen': {
        const reussi = tirer(P.justesse);
        await session({ module: 'examen', mode: 'socle', reglages: { format: 'socle' } });
        await pr.proposerMeilleurScore(cleSemaine(aujourdhui()), reussi ? 9 : 6, { total: 10, reussi, socle: true });
        if (reussi) for (const x of PREKYU) if (!d.records[`prekyu-${x.id}`]) { await pr.proposerMeilleurScore(`prekyu-${x.id}`, 9, { reussi: true, socle: true }); break; }
        break;
      }
      case 'epreuves': { // le vrai nom des séances (audit 0.62, B17), voir examen.examenCompletHebdo
        const c = examenCompletHebdo(d, aujourdhui());
        const mode = p.grade || p.dan || p.danZenkoren ? c?.mode ?? p.grade : 'melee';
        await session({ module: 'epreuves', mode: p.sprints ? `${mode}-sprints` : mode, reglages: { ...p } });
        break;
      }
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

    await pr.commencerSeance({ decision: p0.decision, gesteBloc: p0.gesteBloc, gestesCibles: p0.gestesCibles, blocIds: p0.blocIds, prevus: p0.prevus, minutesPrevues: p0.minutesPrevues, pointsPrevus: p0.pointsPrevus, partie: p0.partie });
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
