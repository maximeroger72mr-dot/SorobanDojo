/**
 * Leçons guidées.
 *
 * Carte du parcours (paliers > sous-paliers), puis pour chaque sous-palier trois onglets :
 *  1. Comprendre   : le pourquoi du geste et des démonstrations animées pas à pas ;
 *  2. S'entraîner  : exercices générés à l'infini, À FAIRE SUR SON SOROBAN ; l'élève tape le
 *                    résultat. Une par une (correction immédiate) ou en feuille (imprimable).
 *                    Compteur d'ancrage avant le mini-test ;
 *  3. Mini-test    : 10 exercices, 9 réussites exigées pour valider.
 * Un sous-palier validé entre dans les révisions espacées (voir revisions.js).
 */

import { phasesLecon, etatInitial, phaseCourante, apresColonne, autorisesPhase, gestesVises, referenceMin, enduranceAvant, enduranceExigee } from '../core/phases.js';
import { NIVEAUX } from '../core/maitrise.js';
import { noterPhaseLecon, noterPrecision, noterEchecTest, memoriserAllureVoix } from '../core/progression.js';
import { estValide, porteMulDiv, choisirPiste, plafondColonnes } from '../core/parcours.js';

/**
 * Le mini-test est-il ouvert ? Leçon à phases : jauge de gestes pleine ET 40 % des répétitions en
 * colonnes de référence (0.41 ; avant, 20 pour toutes les leçons).
 */
export function testOuvertLecon(sp, e) {
  // 0.49 : remédiation en cours (2e échec de justesse et suivants) : le mini-test attend qu'elle soit faite.
  if (remediationEnCours(e)) return false;
  // 0.59 (retour de l'élève) : anzan : 15 calculs faits À LA LONGUEUR COMPLÈTE (celle du mini-test). Avant :
  // 30 calculs quelle que soit la longueur, ou le coupe-file, accordé sur des chaînes de 2 nombres.
  if (sp.type === 'anzan') return (e.complete ?? 0) >= CHAINE.completeAvantTest;
  const plan = phasesLecon(sp);
  if (!plan) return (e.reps ?? 0) >= sp.repetitions;
  return (e.gestesVises ?? 0) >= objectifLecon(sp) && (e.colonnesRef ?? 0) >= referenceMin(sp) && (e.colonnesEnd ?? 0) >= enduranceExigee(plan);
}
import { etapesRattrapage } from '../core/multiplication.js';
import { PONTS_ANZAN } from '../core/conseils.js';
import { PALIERS, SOUS_PALIERS, sousPalier, TEST, genererExercice, fluxEquilibre, familleLecon, imageChaine, chaineAnzan, dureePhoto, pisteDe, objectifLecon, chiffresColonne, CHAINE, sansVitesse } from '../core/curriculum.js';

/** 0.59 : pas de coupe-file en anzan (l'entraînement y commence volontairement court : voir testOuvertLecon). */
const coupeFileActif = (sp, e) => !!e?.coupeFile && sp.type !== 'anzan';
import { diagnostiquer, debutRemediation, apresColonneRemediation, formatRemediation, poidsRemediation, remediationEnCours, valideeAvecDetteJustesse, texteRemediation, ECHECS_AVANT_REMEDIATION } from '../core/remediation.js';
import { ouvrirExplication } from '../ui/explication.js';
import { notifier } from '../ui/toast.js';
import { nomMotif } from '../core/motifs.js';
import {
  etatPalier, compterRepetition, validerPalier, validerAvecDette, poidsAdaptatifs, poidsAnzan, enregistrerSession,
  reglagesUtilisateur, modifierReglages, evaluerPalier, noterGestes, noterRemediation, validerAvecDetteJustesse, noterGestesAnzan, verifierCoupeFile, memoriserChaine, noterChaineComplete, memoriserDureePhoto,
  noterReconnu, progression, noterReponse, statsTables, noterSerieTest, effacerSeriesTest, preparerSeriesTest, aujourdhui as jourCourant,
} from '../core/progression.js';
import { diagnosticTablesFait, produitsARetravailler } from '../core/tables.js';
import { aReconnaitre, questionsReconnaitre, NOMS_REGLES, QUESTIONS_RECONNAITRE, MIN_RECONNAITRE } from '../core/reconnaitre.js';
import { motifsAppris, PREREQUIS } from '../core/parcours.js';
import { systemeChoisi } from '../core/epreuves.js';
import { PREKYU } from '../core/examen.js';
import { testCorsi } from '../ui/corsi.js';
import { gesteMotif } from '../core/motifs.js';
import { Soroban } from '../core/soroban.js';
import { SorobanVue } from '../ui/sorobanVue.js';
import { creerQuestions } from '../ui/questions.js';
import { avecTermes } from '../ui/termes.js';
import { questionDoigte } from '../ui/doigte.js';
import { tempsParUnite, SURCOUT_FEUILLE_S, unites } from '../core/maitrise.js';
import { formatProbleme } from '../core/mesures.js';
import { localiserErreur } from '../core/diagnostic.js';
import { verdictMiniTest, valideeAvecDette, testMin, exigeVitesse, testEnSeries, seriesValables, bilanSeries, CALCULS_SERIE, modePrecision, seuilVitesseLecon, testsDuJour, MINI_TESTS_PAR_JOUR, apresLenteur } from '../core/minitest.js';
import { allureDepart, allureApres } from '../core/voixLecon.js';
import { voixDisponible } from '../ui/voix.js';
import { ajouterJours } from '../core/revision.js';
import { badgeNiveau, texteEvaluation } from '../ui/niveau.js';
import { leconsSousArgent, colonnesPourNiveau } from '../core/prof.js';
import { PanneauDemo } from '../ui/panneauDemo.js';
import { demoMultiplication, demoDivision, demoColonne } from '../ui/explication.js';
import { creerSerie, encadreDiagnostic, listeErreurs } from '../ui/serie.js';
import { rendreEnonce } from '../ui/enonce.js';
import { creerFeuille } from '../ui/feuille.js';
import { creerPlacement } from '../ui/placement.js';
import { conseilsVitesse, GENERAUX, ANZAN } from '../core/conseils.js';
import { PIEGES_LECON } from '../core/piegesCours.js';
import { h, formaterDuree, remplir, raccourcis, formaterNombre } from '../ui/dom.js';
import { alea } from '../core/hasard.js';

/** 0.56 : meilleur temps par chiffre des colonnes justes récentes d'une leçon (10 au moins), sinon null. */
export function meilleurTemps(hist = []) {
  const t = hist.filter((x) => x.ok && x.t > 0).map((x) => x.t);
  return t.length >= 10 ? Math.min(...t) : null;
}

/** Leçon précédente sur la même piste (soroban ou anzan). */
export const precedente = (sp) => SOUS_PALIERS.slice(0, sp.ordre).reverse().find((x) => pisteDe(x) === pisteDe(sp)) ?? null;
/** Leçon suivante sur la même piste. */
export const suivante = (sp) => SOUS_PALIERS.slice(sp.ordre + 1).find((x) => pisteDe(x) === pisteDe(sp)) ?? null;

/**
 * Un sous-palier est accessible si le précédent de sa piste est validé (ou en mode découverte).
 * Piste anzan : il faut AUSSI que la leçon soroban qu'elle suit (`apres`) soit validée.
 */
export function estDebloque(sp) {
  if (reglagesUtilisateur().decouverte) return true;
  if (etatPalier(sp.id).valide) return true; // une leçon validée reste toujours ouverte
  if (sp.mental && sp.apres && !etatPalier(sp.apres).valide) return false;
  // Piste anzan : pas une chaîne. Chaque leçon attend sa leçon soroban et UNE leçon d'anzan qui
  // la prépare vraiment (et non la précédente de la liste).
  if (sp.mental) { const b = BASE_ANZAN[sp.id]; return !b || !!etatPalier(b).valide; }
  // 0.41 : piste × ÷ : sa porte (gestes maîtrisés, tables travaillées), puis la leçon d'avant de la piste.
  if (pisteDe(sp) === 'muldiv' && !porteMulDiv(progression(), sp).ok) return false;
  // 0.53 : la piste colonnes ne prend pas plus de deux kyū d'avance sur la piste × ÷.
  if (!plafondColonnes(progression(), sp).ok) return false;
  const p = sp.id === 'p6-a' ? null : precedente(sp);
  return !p || !!etatPalier(p.id).valide;
}

/**
 * Piste anzan : la leçon d'anzan qui prépare chacune (aucune : seule la leçon soroban compte).
 * 0.53 : l'anzan à 2 et 3 chiffres suit les CHIFFRES maîtrisés au soroban (p5-5, 3 chiffres ; p8-t1, 10 lignes
 * de 3 chiffres), plus la longueur des colonnes (p8-3, p9-1) : pa-7 à pa-10 s'enchaînent entre elles.
 */
export const BASE_ANZAN = {
  'pa-1': 'pa-0', 'pa-2': 'pa-1', 'pa-3': 'pa-2', 'p1-a': 'pa-1', 'pa-6': 'p1-a', 'p2-a': 'p1-a', 'p3-a': 'p2-a', 'p4-a': 'p3-a',
  'pa-5': 'p2-a', 'p5-a': 'pa-6', 'pa-m1': 'pa-0', 'pa-m2': 'pa-m1', 'pa-d1': 'pa-m1', 'pa-7': 'p5-a', 'pa-8': 'pa-7', 'pa-9': 'pa-8', 'pa-10': 'pa-9', 'pa-m3': 'pa-m2', 'pa-d2': 'pa-d1',
};

/** Leçons où s'ouvre une partie de la piste × ÷ (leur porte est détaillée dans la liste). */
const PORTES_MULDIV = ['p6-a', 'p6-0', 'p7-0'];

/** 0.41.1 : les conditions d'une porte × ÷, cochées, en une petite liste (une fois dans la liste des leçons). */
function carteConditions(sp) {
  const pm = porteMulDiv(progression(), sp);
  if (pm.ok || etatPalier(sp.id).valide) return null;
  const titre = sp.id === 'p6-a' ? 'Pour ouvrir les tables' : sp.id === 'p6-0' ? 'Pour ouvrir la multiplication sur le soroban' : 'Pour ouvrir la division';
  return h('div', { class: 'carte conditions-porte' }, h('strong', {}, titre),
    h('ul', {}, pm.conditions.map((c) => h('li', { class: c.ok ? 'fait' : '' }, h('span', { 'aria-hidden': 'true' }, c.ok ? '✓ ' : '○ '), h('span', { class: 'lecteur' }, c.ok ? 'fait : ' : 'à faire : '), c.texte))));
}

/** Pourquoi une leçon est fermée, en clair. */
export function raisonVerrou(sp) {
  if (sp.mental && sp.apres && !etatPalier(sp.apres).valide) return `après « ${sousPalier(sp.apres).titre} » au soroban`;
  // 0.41.1 : piste × ÷ : la leçon d'avant si elle manque ; aux portes (tables, premier produit,
  // premier quotient), un résumé court. Le détail des conditions est listé une fois (carteConditions).
  if (pisteDe(sp) === 'muldiv') {
    const pm = porteMulDiv(progression(), sp);
    const p = sp.id === 'p6-a' ? null : precedente(sp);
    if (p && !etatPalier(p.id).valide && sp.id !== 'p6-0') return `après « ${p.titre} »`;
    if (!pm.ok) return `attend : ${pm.court.join(', ')}`;
  }
  const plafond = plafondColonnes(progression(), sp);
  if (!plafond.ok && (!precedente(sp) || etatPalier(precedente(sp).id).valide)) return plafond.raison;
  const b = sp.mental ? BASE_ANZAN[sp.id] : precedente(sp)?.id;
  return b ? `après « ${sousPalier(b).titre} »` : 'Verrouillé';
}

/**
 * Jalons de grade dans la liste des leçons : après la DERNIÈRE leçon (dans l'ordre du parcours)
 * qu'exige un kyū, « 🎯 6e kyū à votre portée ». Deux grades qui exigent les mêmes leçons (10e et
 * 9e) partagent le jalon.
 */
export function JALONS() {
  const res = {};
  for (const g of systemeChoisi(progression()).grades) {
    const derniere = PREREQUIS[g.id].map((id) => sousPalier(id)).filter(Boolean).sort((a, b) => a.ordre - b.ordre).at(-1);
    if (derniere) (res[derniere.id] ??= []).push(g);
  }
  return res;
}

/** Premier sous-palier du parcours soroban non validé et accessible (pour les suggestions). */
export function prochainSousPalier(date = jourCourant()) {
  // 0.41 : deux pistes sur le soroban, colonnes et × ÷. Une leçon commencée se termine ; sinon on
  // alterne d'un jour à l'autre entre les deux pistes quand les deux ont une leçon ouverte.
  // 0.42 : la piste suit les manques du prochain grade (parcours.choisirPiste).
  return choisirPiste(progression(), prochainDePiste('colonnes'), prochainDePiste('muldiv'), Math.floor(Date.parse(`${date}T12:00`) / 86400000));
}
/** Prochaine leçon ouverte d'une piste du soroban ('colonnes' ou 'muldiv'). */
export function prochainDePiste(piste) {
  return SOUS_PALIERS.find((sp) => !sp.mental && pisteDe(sp) === piste && !etatPalier(sp.id).valide && estDebloque(sp)) ?? null;
}

/** Prochaine leçon de la piste anzan, si elle est ouverte. */
export function prochainAnzan() {
  return SOUS_PALIERS.find((sp) => sp.mental && !etatPalier(sp.id).valide && estDebloque(sp)) ?? null;
}

const dateFr = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Démonstration d'un exemple de sous-palier, quel que soit son type. */
function demoDe(sp, d) {
  if (d.rattrapage) return { titre: `${d.a} ÷ ${d.b} : rattraper un chiffre trop grand`, ...etapesRattrapage(d.a, d.b) };
  if (sp.type === 'mul' || sp.type === 'table') return demoMultiplication(d.a, d.b);
  if (sp.type === 'div') return demoDivision(d.a, d.b);
  return d;
}
const famille = familleLecon;
/** Composant d'exercices adapté au type de leçon. */
const creerExercices = (sp, zone, o) => (sp.type === 'placement' ? creerPlacement : sp.type === 'lire' || sp.type === 'complement' ? creerQuestions : creerSerie)(zone, o);
/** Nombre de calculs du mini-test d'une leçon. */
const nombreTest = (sp) => sp.testNombre ?? TEST.exercices;

/** Encadré « Pour aller plus vite ». */
function encadreVitesse(sp) {
  const conseils = conseilsVitesse(sp);
  if (!conseils.length) return null;
  return h('div', { class: 'carte vitesse' }, h('strong', {}, sp.mental ? 'Pour bien visualiser' : 'Pour aller plus vite'), h('ul', {}, conseils.map((c) => h('li', {}, c))));
}
const poidsDe = (sp) => (sp.type === 'anzan' ? poidsAnzan(sp.cibles) : poidsRemediation(etatPalier(sp.id).remediation, poidsAdaptatifs(sp.type === 'addsub' ? sp.cibles : [])));

const libelleDemo = (sp, d) => (d.rattrapage ? `rattraper un quotient trop grand (${d.a} ÷ ${d.b})` : sp.type === 'mul' || sp.type === 'table' ? `${d.a} × ${d.b}` : sp.type === 'div' ? `${d.a} ÷ ${d.b}` : `${d.depart} ${d.op === '+' ? '+' : '−'} ${d.n}`);

export default {
  id: 'lecons',
  titre: 'Leçons guidées',
  monter(el, app, params = {}) {
    let nettoyerVue = null;
    let piste = null;
    // 0.49 : mode concentration (voir vueSousPalier) : une classe sur <body>, retirée en quittant l'écran.
    let resumeConcentration = h('span', {});
    const concentration = (on) => document.body.classList.toggle('concentration', !!on);
    const echap = (ev) => { if (ev.key === 'Escape' && document.body.classList.contains('concentration')) { ev.stopPropagation(); concentration(false); } };
    document.addEventListener('keydown', echap, true);
    const changer = (f) => { nettoyerVue?.(); concentration(false); remplir(el); el.closest('main').scrollTop = 0; nettoyerVue = f() ?? null; };

    // ---------------------------------------------------------------- carte du parcours
    let vueListe = (() => { try { return localStorage.getItem('soroban-vue-lecons') ?? 'grade'; } catch { return 'grade'; } })();
    /** Groupes « une étape = un grade » : 20e au 11e kyū (passage de kyū), puis 10e au 1er (épreuves). */
    function groupesParGrade() {
      const vus = new Set();
      const groupes = [];
      const ajouter = (titre, ids) => {
        const sps = ids.map((id) => sousPalier(id)).filter((x) => x && !x.mental && !vus.has(x.id)).sort((a, b) => a.ordre - b.ordre);
        sps.forEach((x) => vus.add(x.id));
        if (sps.length) groupes.push({ titre, sousPaliers: sps.map((x) => ({ id: x.id })) });
      };
      ajouter('Bien commencer', SOUS_PALIERS.filter((x) => x.palier.id === 'p0').map((x) => x.id));
      for (const g of PREKYU) ajouter(`Vers le ${g.nom} · ${g.theme}`, g.lecons);
      for (const g of systemeChoisi(progression()).grades) ajouter(`Vers le ${g.nom} · colonnes, ×, ÷ (épreuves Nisshō et Zenkoren)`, PREREQUIS[g.id] ?? []);
      ajouter('Pour aller plus loin', SOUS_PALIERS.filter((x) => !x.mental).map((x) => x.id));
      return groupes;
    }
    function carte() {
      // Piste anzan seule (carte « Anzan et visualisation » d'Apprendre), ou tout le parcours.
      if (piste === 'anzan') {
        const ouverte = prochainAnzan();
        const prochain = SOUS_PALIERS.find((sp) => sp.mental && !etatPalier(sp.id).valide);
        el.append(h('h1', {}, 'Anzan et visualisation'),
          h('p', {}, ouverte ? `À faire maintenant : « ${ouverte.titre} ». La piste du calcul de tête, à son rythme, en parallèle du soroban.`
            : prochain ? `Prochaine leçon d'anzan : « ${prochain.titre} », ${raisonVerrou(prochain)}. En attendant, entraînez-vous en flash anzan : il ne propose que les gestes que vous connaissez.`
              : 'La piste du calcul de tête est terminée : entretenez-la en flash anzan.'),
          h('div', { class: 'ligne' },
            h('button', { class: 'btn', onclick: () => app.aller('anzan') }, 'Flash anzan libre'),
            // 0.41 : test de mémoire visuelle (empan de Corsi), facultatif : il règle le départ des chaînes.
            h('button', { class: 'btn', onclick: () => { const z = h('div', {}); el.append(z); testCorsi(z, (empan) => modifierReglages({ empanVisuel: empan })); z.scrollIntoView({ block: 'nearest' }); } },
              reglagesUtilisateur().empanVisuel ? `Mémoire visuelle : ${reglagesUtilisateur().empanVisuel} cases (refaire le test)` : 'Tester ma mémoire visuelle (2 min)'),
            h('button', { class: 'lien', onclick: () => { piste = null; changer(carte); } }, 'Voir tout le parcours →')));
      } else el.append(
        h('h1', {}, 'Leçons guidées'),
        // 0.56 (audit visuel, P2-6) : une phrase ; le détail (mini-test, niveaux) replié.
        h('p', {}, 'Sur votre soroban : comprendre le geste, s\'entraîner, puis un mini-test. L\'application corrige et explique.'),
        h('details', { class: 'comment-ca-marche' }, h('summary', {}, 'Comment ça marche ?'),
          h('p', { class: 'discret' }, `Les calculs se font sur votre soroban ; l'application corrige et explique. Chaque étape : comprendre, s'entraîner (le compteur indique le volume d'ancrage), puis un mini-test de ${TEST.exercices} calculs (${TEST.reussitesMin} réussites exigées, 10 à 12 sur les colonnes très longues, et la vitesse de la leçon : l'argent, l'allure du grade qu'elle prépare après le 6e kyū).`),
          h('p', { class: 'discret' }, 'Niveaux : bronze → argent (l\'allure du 6e kyū) → or (4e kyū) → platine (2e kyū). Après le 6e kyū, l\'argent d\'une leçon demande l\'allure du grade qu\'elle prépare (la vitesse de son mini-test), et l\'or 20 % de mieux. Un geste est acquis quand il est juste ET rapide ; le niveau se calcule sur vos 30 derniers exercices.')),
      );
      const diag = encadreDiagnostic(null, 3);
      if (diag) el.append(diag);
      // 0.40.18 : leçons validées restées sous l'argent (repère « à repasser en argent »).
      const aRepasser = new Set(leconsSousArgent(progression()).map((x) => x.id));
      // 0.41 : une étape = un grade. Les leçons rangées par le grade qui les demande en premier (20e au
      // 1er kyū), avec ses trois matières ; « Par thème » garde l'ancien rangement.
      if (piste !== 'anzan') {
        el.append(h('div', { class: 'segments', style: 'margin:8px 0' }, [['grade', 'Par grade'], ['theme', 'Par thème']].map(([v, t]) => h('button', {
          class: vueListe === v ? 'actif' : '', onclick: () => { vueListe = v; try { localStorage.setItem('soroban-vue-lecons', v); } catch { /* sans stockage */ } changer(carte); },
        }, t))));
      }
      const groupes = piste === 'anzan' ? PALIERS.filter((p) => p.mental) : vueListe === 'grade' ? groupesParGrade() : PALIERS;
      for (const palier of groupes) {
        el.append(h('h2', {}, palier.titre));
        if (palier.mental) el.append(h('p', { class: 'discret' }, 'Calcul de tête, à son rythme, en parallèle du soroban : chaque leçon s\'ouvre quand le geste est validé sur le vrai soroban, et ne bloque jamais le parcours. 5 minutes par jour suffisent.'));
        el.append(h('div', { class: 'liste-paliers' }, palier.sousPaliers.flatMap((brut) => {
          const sp = sousPalier(brut.id);
          const e = etatPalier(sp.id);
          const ouvert = estDebloque(sp);
          let statut;
          let icone;
          if (e.valide && sp.type === 'theorie') { icone = '✓'; statut = sp.quiz ? 'Compris' : 'Lu'; }
          else if (e.valide) { icone = '✓'; statut = e.carte?.acquise ? 'Validé · acquis, sorti des révisions' : e.carte ? `Validé · révision le ${dateFr(e.carte.echeance)} (boîte ${e.carte.boite})` : 'Validé'; if (aRepasser.has(sp.id)) { const k = colonnesPourNiveau(progression(), sp); statut += k ? ` · argent dans environ ${Math.max(1, Math.round(k / 10))} séance${Math.round(k / 10) > 1 ? 's' : ''} (${k} colonnes justes)` : ' · à repasser en argent'; } }
          else if (sp.type === 'theorie' && ouvert) { icone = '○'; statut = 'À lire'; }
          else if (!ouvert) { icone = '·'; statut = raisonVerrou(sp); }
          else if (testOuvertLecon(sp, e) || coupeFileActif(sp, e)) { icone = '●'; statut = coupeFileActif(sp, e) && !testOuvertLecon(sp, e) ? 'Coupe-file : mini-test disponible' : 'Mini-test disponible'; }
          else { icone = '○'; statut = phasesLecon(sp) ? `${e.gestesVises ?? 0} / ${objectifLecon(sp)} gestes` : `${e.reps} / ${sp.repetitions}`; }
          const ligne = h('button', {
            class: `ligne-palier${e.valide ? ' valide' : ''}`, disabled: !ouvert,
            onclick: () => changer(() => vueSousPalier(sp)),
          }, h('span', { class: `icone etat-${e.valide ? 'fait' : ouvert ? 'ouvert' : 'ferme'}` }, icone), h('span', { class: 'titre' }, sp.titre),
          e.reps ? badgeNiveau(evaluerPalier(sp.id, famille(sp))) : null,
          h('span', { class: 'statut' }, statut));
          const conditions = PORTES_MULDIV.includes(sp.id) && !ouvert && (sp.id !== 'p7-0' || estDebloque(sousPalier('p6-0'))) ? carteConditions(sp) : null;
          const jalon = JALONS()[sp.id];
          if (!jalon) return conditions ? [conditions, ligne] : [ligne];
          const pret = jalon.every((g) => PREREQUIS[g.id].every((id) => etatPalier(id).valide));
          const noms = jalon.map((g) => g.nom).join(' et ');
          return [conditions, ligne, h('button', { class: `jalon-kyu${pret ? ' atteint' : ''}`, onclick: () => app.aller('epreuves') },
            `🎯 ${noms} (${systemeChoisi(progression()).nom}) ${pret ? `à votre portée : toutes ${jalon.length > 1 ? 'leurs' : 'ses'} leçons sont validées. Tentez l'épreuve →` : 'à votre portée après cette leçon'}`)];
        })));
      }
      el.append(h('p', { class: 'discret', style: 'margin-top:24px' }, reglagesUtilisateur().decouverte ? 'Mode découverte activé : toutes les leçons sont ouvertes. ' : 'Déjà pratiqué ? ',
        h('button', { class: 'lien', onclick: () => app.aller('positionnement') }, 'Tester mon niveau'), ' · ',
        h('button', { class: 'lien', onclick: () => app.aller('reglages') }, 'Mode découverte (Réglages)')));
    }

    // ---------------------------------------------------------------- sous-palier
    /** Leçon à lire (Leçon 0) : sections, conseils généraux de vitesse, puis le quiz de vérification. */
    function vueTheorie(sp) {
      const suivant = suivante(sp);
      el.append(...[
        h('button', { class: 'lien', onclick: () => changer(carte) }, '← Toutes les leçons'),
        h('h1', {}, sp.titre),
        h('p', { class: 'discret' }, sp.pourquoi),
        ...sp.sections.map(([titre, texte]) => h('div', { class: 'carte theorie' }, h('h3', { style: 'margin-top:0' }, titre), h('p', {}, ...avecTermes(texte)))),
        sp.pourquoiCaMarche ? h('details', { class: 'carte' }, h('summary', {}, 'Pourquoi ça marche (facultatif)'),
          sp.pourquoiCaMarche.map(([titre, texte]) => h('div', {}, h('h4', { style: 'margin:12px 0 4px' }, titre), h('p', { style: 'margin:0' }, texte)))) : null,
        sp.mental
          ? h('div', { class: 'carte vitesse' }, h('strong', {}, 'Pour bien visualiser, en résumé'), h('ul', {}, ANZAN.map((c) => h('li', {}, c))))
          : h('div', { class: 'carte vitesse' }, h('strong', {}, 'Pour aller plus vite, partout'), h('ul', {}, GENERAUX.map((c) => h('li', {}, c)))),
        sp.quiz && !etatPalier(sp.id).valide ? quiz(sp, () => validerPalier(sp.id, false), () => continuer()) : null,
        sp.quiz && !etatPalier(sp.id).valide ? null : h('div', { class: 'ligne', style: 'margin-top:14px' },
          h('button', { class: 'btn principal', onclick: () => valider() }, etatPalier(sp.id).valide ? 'Continuer →' : 'J\'ai lu et compris →'))].filter(Boolean));
      async function valider() {
        await validerPalier(sp.id, false);
        continuer();
      }
      function continuer() {
        changer(() => (suivant && estDebloque(suivant) ? vueSousPalier(suivant) : carte()));
      }
      return null;
    }

    /**
     * Vérification de lecture : quelques questions à choix. Les réponses sont mélangées ; une
     * mauvaise réponse montre le passage à relire, et on peut corriger. Tout juste : leçon validée.
     */
    // 0.41 : la leçon est enregistrée dès « Tout est juste » (avant : seulement au clic sur « Continuer »,
    // un autre bouton du menu la perdait) ; « Continuer » ne fait plus que naviguer.
    function quiz(sp, enregistrer, surReussite) {
      const melange = (xs) => xs.map((x) => [alea(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
      const questions = sp.quiz.map((q, i) => ({ ...q, i, ordre: melange(q.choix.map((c, k) => k)) }));
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      const blocs = questions.map((q) => {
        const explication = h('div', { class: 'quiz-explication' });
        const bloc = h('fieldset', { class: 'quiz-question' }, h('legend', {}, `${q.i + 1}. ${q.q}`),
          q.ordre.map((k) => h('label', { class: 'quiz-choix' }, h('input', { type: 'radio', name: `quiz-${sp.id}-${q.i}`, value: k }), ` ${q.choix[k]}`)),
          explication);
        return { q, bloc, explication };
      });
      const verifier = async () => {
        let justes = 0;
        for (const { q, bloc, explication } of blocs) {
          const choisi = bloc.querySelector('input:checked');
          const ok = choisi && Number(choisi.value) === q.bonne;
          if (ok) justes += 1;
          bloc.classList.toggle('ok', !!ok);
          bloc.classList.toggle('ko', !!choisi && !ok);
          remplir(explication, choisi && !ok ? h('span', {}, 'Pas tout à fait. ', q.pourquoi) : ok ? h('span', { class: 'discret' }, q.pourquoi) : null);
        }
        if (justes === blocs.length) {
          enregistrer();
          retour.className = 'retour ok';
          remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ' Tout est juste : leçon validée. ', h('button', { class: 'btn principal', onclick: () => surReussite() }, 'Continuer →'));
        } else {
          retour.className = 'retour';
          remplir(retour, `${justes} / ${blocs.length} : relisez le passage indiqué, corrigez, puis vérifiez à nouveau. Aucune limite d'essais.`);
        }
      };
      return h('div', { class: 'carte quiz' }, h('h2', { style: 'margin-top:0' }, 'Avez-vous bien tout compris ?'),
        h('p', { class: 'discret' }, `${blocs.length} questions sur ce que vous venez de lire.`),
        blocs.map((b) => b.bloc),
        h('div', { class: 'ligne', style: 'margin-top:10px' }, h('button', { class: 'btn principal', onclick: verifier }, 'Vérifier mes réponses')),
        retour);
    }

    function vueSousPalier(sp, ongletInitial) {
      if (sp.type === 'theorie') return vueTheorie(sp);
      const e = etatPalier(sp.id);
      let nettoyerOnglet = null;
      const zone = h('div', {});
      // Leçons d'amis : une étape « Reconnaître » (choisir le geste) avant l'entraînement.
      const avecReconnaitre = aReconnaitre(sp);
      const ongletsDef = avecReconnaitre
        ? [['comprendre', '1. Comprendre'], ['reconnaitre', '2. Reconnaître'], ['entrainement', '3. S\'entraîner'], ['test', '4. Mini-test']]
        : [['comprendre', '1. Comprendre'], ['entrainement', '2. S\'entraîner'], ['test', '3. Mini-test']];
      // Faite une seule fois, au premier passage : inutile pour une leçon déjà validée.
      const resteReconnaitre = () => avecReconnaitre && !etatPalier(sp.id).reconnu && !etatPalier(sp.id).valide;
      const versEntrainement = () => afficher(resteReconnaitre() ? 'reconnaitre' : 'entrainement');
      const boutons = ongletsDef.map(([id, texte]) => h('button', { onclick: () => afficher(id) }, texte));
      const suivant = suivante(sp);

      // 0.49 : mode concentration : dès la première réponse (entraînement une par une) ou au mini-test, l'en-tête
      // se replie en une ligne ; l'énoncé remonte en haut. Échap ou « Tout afficher » rouvre tout.
      resumeConcentration = h('span', { class: 'discret' });
      const barre = h('div', { class: 'barre-concentration' }, h('strong', {}, sp.titre), resumeConcentration,
        h('button', { class: 'lien', onclick: () => concentration(false) }, 'Tout afficher ', h('kbd', {}, 'Échap')));
      el.append(
        h('div', { class: 'entete-lecon' },
          h('button', { class: 'lien', onclick: () => changer(carte) }, '← Toutes les leçons'),
          h('div', { class: 'discret' }, sp.palier.titre),
          h('h1', {}, sp.titre),
          h('div', { class: 'segments', style: 'margin:8px 0 16px' }, boutons)),
        barre,
        zone);

      function afficher(id) {
        nettoyerOnglet?.();
        nettoyerOnglet = null;
        concentration(false);
        remplir(zone);
        boutons.forEach((b, i) => b.classList.toggle('actif', ongletsDef[i][0] === id));
        nettoyerOnglet = { comprendre, reconnaitre, entrainement, test: miniTest }[id]();
      }

      // 1. Comprendre ------------------------------------------------
      function comprendre() {
        zone.append(h('div', { class: 'carte pourquoi' }, h('strong', {}, 'Pourquoi ce geste ? '), ...avecTermes(sp.pourquoi)));
        // 0.44.1 : les cas qui piègent, chacun avec un exemple à voir geste par geste (panneau de démonstration).
        let panneauPieges = null;
        if (PIEGES_LECON[sp.id]) {
          zone.append(h('div', { class: 'carte pieges-lecon' },
            h('strong', {}, 'Les cas qui piègent'),
            h('p', { class: 'discret', style: 'margin:4px 0 0' }, 'Ils reviennent un peu plus souvent pendant l\'entraînement de la leçon.'),
            PIEGES_LECON[sp.id].map((p) => h('div', { class: 'piege' },
              h('h4', {}, p.cas),
              h('p', {}, ...avecTermes(p.texte)),
              p.demo ? h('button', { class: 'btn voir-piege', onclick: () => { if (!panneauPieges) return; panneauPieges.jouer(p.demo, 'manuel'); panneauPieges.racine.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
                `▶ Voir le geste : ${libelleDemo(sp, p.demo)}`) : null))));
        }
        // Exemples déroulés pas à pas (leçons où la règle seule ressemblerait à une formule).
        if (sp.exemples) {
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Pas à pas'),
            sp.exemples.map(([titre, etapes]) => h('div', { class: 'exemple-pas' }, h('h4', { style: 'margin:12px 0 4px' }, titre), h('ol', { style: 'margin:0;padding-left:22px;line-height:1.6' }, etapes.map((e) => h('li', {}, e)))))));
        }
        if (sp.type === 'anzan' && sp.image) {
          zone.append(h('details', { class: 'carte' }, h('summary', {}, h('strong', {}, 'Quand l\'image disparaît : quatre façons de la reconstruire')),
            PONTS_ANZAN.map(([titre, texte]) => h('p', { style: 'margin:8px 0 0' }, h('strong', {}, `${titre} : `), texte))));
        }
        if (sp.type === 'addsub') {
          zone.append(h('p', { class: 'discret' }, sp.cumul && sp.cibles.length > 12 ? 'Tous les gestes vus jusqu\'ici.' : `Gestes travaillés : ${sp.cibles.map(nomMotif).join(' · ')}. ${sp.cumul ? '' : 'Les exercices ne contiennent que ces gestes et des gestes directs.'}`));
        }
        if (sp.type === 'lire') {
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Comment lire un soroban'), h('ul', {}, sp.regles.map((r) => h('li', {}, r)))),
            h('div', { class: 'carte' }, h('strong', {}, 'Ce que vous allez faire : '),
              h('ul', {},
                h('li', {}, '20 lectures : un soroban s\'affiche, tapez le nombre.'),
                h('li', {}, '10 poses : un nombre s\'affiche, posez-le sur VOTRE soroban et appuyez sur Entrée. Le nombre disparaît : donnez le chiffre de la tige demandée, en lisant votre soroban.'),
                h('li', {}, `Mini-test : ${nombreTest(sp)} lectures et poses mélangées, ${testMin(sp)} justes au moins.`))),
            h('p', { class: 'discret' }, 'Pour aller plus loin (jusqu\'à 9 chiffres), l\'outil « Lecture des nombres » reste ouvert dans Apprendre.'),
            h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (sp.type === 'complement') {
          const paires = sp.cible === 5 ? ['1 et 4', '2 et 3'] : ['1 et 9', '2 et 8', '3 et 7', '4 et 6', '5 et 5'];
          zone.append(h('div', { class: 'carte' }, h('strong', {}, `Les paires qui font ${sp.cible} : `), paires.join(' · ')),
            h('div', { class: 'carte' }, h('strong', {}, 'Ce que vous allez faire : '),
              h('ul', {},
                h('li', {}, `Un nombre s'affiche : tapez ce qui lui manque pour faire ${sp.cible}, puis Entrée.`),
                h('li', {}, `${sp.repetitions} questions d'entraînement, puis le mini-test : ${sp.testNombre} réponses en ${sp.testSecondes} secondes, une erreur au plus.`),
                h('li', {}, 'Ne comptez pas sur vos doigts : la réponse doit venir d\'un coup, comme une table.'))),
            h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (sp.id === 'p6-a') {
          // Ouverture de la multiplication : repérer les trous dans les tables avant tout.
          const fait = diagnosticTablesFait(statsTables());
          const n = produitsARetravailler(statsTables()).length;
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Diagnostic des tables. '),
            fait ? `Fait : ${n ? `${n} produit${n > 1 ? 's' : ''} à retravailler (faux ou plus lents que 2,5 s), proposés chaque jour jusqu'à ce qu'ils passent.` : 'tous vos produits sont sûrs et rapides.'}`
              : 'Avant de multiplier sur le soroban, les 81 produits une fois chacun : ceux qui sont faux ou plus lents que 2,5 s seront travaillés chaque jour. Un produit hésitant bloque toute la chaîne.',
            h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: fait ? 'btn' : 'btn principal', onclick: () => app.aller('drills', { tables: '81' }) }, fait ? 'Refaire les 81 produits' : 'Faire le diagnostic (81 produits)'))));
        }
        // Réflexe à travailler à part, relié à la leçon par un bouton (comme le diagnostic des tables).
        const sprintLie = {
          'p7-1': ['Division avec reste. ', 'Avant de diviser sur le soroban : « dans 53, combien de fois 7, et combien reste-t-il ? » doit venir d\'un coup. 60 secondes, sans soroban.', { jeu: 'reste' }, 'Sprint : division avec reste'],
          'p8-n': ['Lire le complément. ', 'La règle se comprend vite ; c\'est la lecture qui fait perdre du temps à l\'examen. Un soroban affiche le complément, vous tapez le résultat négatif, sans rien calculer.', { jeu: 'negatif' }, 'Sprint : lire un résultat négatif'],
          'pd-5': ['Arrondi éclair. ', 'Arrondir sans hésiter, au millième ou à l\'unité : 60 secondes pour en faire un réflexe.', { jeu: 'arrondi' }, 'Sprint : arrondi'],
          'pd-6': ['Arrondi éclair. ', 'Millième et unité mélangés : le piège est de se tromper de rang. 60 secondes.', { jeu: 'arrondi' }, 'Sprint : arrondi'],
          'p1-4': ['Lecture éclair. ', 'Un nombre s\'affiche un instant : posez-le, puis tapez-le. À 3 chiffres dès maintenant : prendre un nombre d\'un bloc servira à toutes les colonnes qui suivent.', { jeu: 'eclair', chiffres: 3 }, 'Lecture éclair : 3 chiffres'],
          'p8-t2': ['Lecture éclair. ', 'À 4 et 5 chiffres, on lit par tranches de 3 : c\'est la lecture, plus que le geste, qui fait la vitesse.', { jeu: 'eclair', chiffres: 5 }, 'Lecture éclair : 5 chiffres'],
          'p9-1': ['Lecture éclair. ', '7 et 8 chiffres : trois tranches à prendre d\'un bloc chacune.', { jeu: 'eclair', chiffres: 8 }, 'Lecture éclair : 8 chiffres'],
          'p9-2': ['Lecture éclair. ', '9 et 10 chiffres : la lecture décide de tout.', { jeu: 'eclair', chiffres: 10 }, 'Lecture éclair : 10 chiffres'],
        }[sp.id];
        if (sprintLie) {
          const [titre, texte, cible, bouton] = sprintLie;
          zone.append(h('div', { class: 'carte' }, h('strong', {}, titre), texte,
            h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: 'btn', onclick: () => app.aller('jeux', cible) }, bouton))));
        }
        if (sp.id === 'p7-e') {
          // Estimer le quotient : le réflexe se travaille à part, d'une touche (sprint dans Tables).
          const rec = progression().records['sprint-quotient'];
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Estimation du quotient. '),
            'Le chiffre du quotient doit venir d\'un coup, déjà corrigé (150 ÷ 18 : 8, et non le 7 que donne l\'arrondi). 20 estimations à la suite, une touche par réponse : c\'est ce réflexe qui fait la vitesse des divisions par 2 chiffres.',
            rec ? ` Votre record : ${formaterDuree(rec.dureeMs)}.` : '',
            h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: rec ? 'btn' : 'btn principal', onclick: () => app.aller('drills', { quotient: true }) }, rec ? 'Refaire le sprint d\'estimation' : 'S\'entraîner à estimer (20 estimations)'))));
        }
        const vitesse = encadreVitesse(sp);
        if (vitesse) zone.append(vitesse);
        if (sp.type === 'placement') {
          zone.append(h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (sp.type === 'anzan') {
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Comment faire : '),
            h('ul', {},
              h('li', {}, `Les nombres s'affichent un par un (${sp.duree.toLocaleString('fr-FR')} s chacun), à ${sp.chiffres} chiffre${sp.chiffres > 1 ? 's' : ''}. Le signe − annonce une soustraction.`),
              h('li', {}, `La chaîne commence à ${Math.min(sp.lignesDepart ?? 2, sp.lignes)} nombres et monte par paliers : au moins 6 calculs à chaque longueur, un nombre de plus quand 5 des 6 derniers sont justes (dont 3 sans l'image, ou presque), un de moins seulement après 2 erreurs sur les 4 derniers. Jusqu'à ${sp.lignes} ; le mini-test se fait à ${sp.lignes} nombres.`),
              sp.image ? h('li', {}, h('label', { title: 'Le petit soroban reste dans le champ de vision : si vous le lisez au lieu de l\'imaginer, retirez-le.' }, h('input', { type: 'checkbox', checked: !!reglagesUtilisateur().anzanSansImage, onchange: (e) => modifierReglages({ anzanSansImage: e.target.checked }) }), ' Sans le petit soroban d\'aide (je veux l\'imaginer moi-même)')) : null,
              sp.image ? h('li', {}, 'Un petit soroban, pâle et en bas de l\'écran, montre le TOTAL qui évolue. Il revient, estompé, à chaque nouvelle longueur de chaîne, puis s\'efface à mesure que vous réussissez à cette longueur (estompé, léger, très léger, puis plus d\'image) : une difficulté à la fois. Le mini-test se fait sans image.') : null,
              h('li', {}, 'Posez la main comme sur le soroban et faites les gestes dans l\'air : le pouce monte, l\'index descend.'),
              h('li', {}, 'Gardez l\'image du total, pas le nombre lu : à la fin, on LIT le soroban imaginaire.'),
              h('li', {}, 'Ensuite, entraînez-vous dans « Flash anzan » en réduisant le temps d\'affichage.'))),
          h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (sp.type === 'negatif') {
          const ex = genererExercice(sp);
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Exemple : '), rendreEnonce(ex, { compact: true, sousTotaux: true }), h('p', {}, ex.astuce)),
            h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (sp.type === 'photo' || sp.type === 'tenir') {
          zone.append(h('div', { class: 'carte' }, h('strong', {}, 'Comment faire : '),
            h('ul', {}, sp.type === 'photo'
              ? [h('li', {}, `Un soroban s'affiche ${sp.duree.toLocaleString('fr-FR')} s, puis disparaît : tapez le nombre qu'il montrait.`),
                h('li', {}, 'Lisez chaque tige d\'un coup d\'œil : la céleste (5 ou rien), puis le groupe de terrestres, sans les compter une à une.'),
                h('li', {}, 'Le chrono part quand l\'image disparaît : c\'est votre mémoire de l\'image qui est mesurée.')]
              : [h('li', {}, `Le nombre s'affiche ${sp.duree.toLocaleString('fr-FR')} s. Fermez les yeux et posez-le sur votre soroban imaginaire, doigts dans l'air.`),
                h('li', {}, `Gardez l'image nette ${sp.tenir} s, puis le vrai soroban s'affiche : répondez O si votre image était la même, N sinon. Soyez honnête : c'est vous que vous entraînez.`)])),
          h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
          return null;
        }
        if (!sp.demos.length) {
          // Pas d'exemple prédéfini (décimaux) : un exemple tiré au hasard, expliqué pas à pas.
          zone.append(h('div', { class: 'ligne' },
            h('button', { class: 'btn', title: 'Un nouvel exemple à chaque clic', onclick: () => ouvrirExplication(genererExercice(sp)) }, 'Voir un exemple expliqué (un nouveau à chaque clic)'),
            h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →')));
          return null;
        }
        zone.append(h('h2', {}, 'Démonstrations'),
          h('p', { class: 'discret' }, 'Regardez le geste, puis refaites-le sur votre soroban avant de passer à la suite.'));
        const choix = h('div', { class: 'ligne' });
        zone.append(choix);
        const panneau = new PanneauDemo(zone);
        panneauPieges = panneau;
        sp.demos.forEach((d, i) => choix.append(h('button', { class: 'btn', onclick: () => panneau.jouer(demoDe(sp, d), 'manuel') }, `Exemple ${i + 1} : ${libelleDemo(sp, d)}`)));
        // Un autre exemple, tiré au hasard dans les calculs de CETTE leçon : on peut en refaire
        // autant qu'on veut, jusqu'à être sûr d'avoir compris.
        // D'abord à VOUS : l'énoncé seul, à faire sur votre soroban. Le résultat et la
        // démonstration ne s'affichent que sur demande, pour vérifier.
        const aVous = h('div', { class: 'carte exemple-a-vous', style: 'display:none' });
        const autre = () => {
          const ex = genererExercice(sp);
          const entier = Number.isInteger(ex.a) && Number.isInteger(ex.b);
          const demo = ex.type === 'mul' && entier ? demoMultiplication(ex.a, ex.b)
            : ex.type === 'div' && entier ? demoDivision(ex.a, ex.b)
              : ex.type === 'addsub' && ex.lignes && !ex.decimales && !ex.negatif ? demoColonne(ex) : null;
          const resultat = h('span', {});
          aVous.style.display = '';
          remplir(aVous, h('div', {}, h('strong', {}, 'À vous : '), 'faites ce calcul sur votre soroban, puis vérifiez.'),
            rendreEnonce(ex, { compact: true }),
            h('div', { class: 'ligne' },
              h('button', { class: 'btn', onclick: () => { resultat.textContent = `Résultat : ${formaterNombre(ex.resultat)}`; } }, 'Voir le résultat'),
              h('button', { class: 'btn', onclick: () => (demo ? panneau.jouer(demo, 'manuel') : ouvrirExplication(ex)) }, 'Voir la démonstration pas à pas'),
              h('button', { class: 'btn principal', onclick: autre }, 'Un autre exemple'),
              resultat));
          aVous.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        };
        choix.after(aVous);
        if (!['table', 'theorie'].includes(sp.type)) choix.append(h('button', { class: 'btn', title: 'Un nouvel exemple à chaque clic, pris dans les calculs de cette leçon', onclick: autre }, 'Un exemple à faire moi-même'));
        choix.append(h('span', { style: 'flex:1' }), h('button', { class: 'btn principal', onclick: () => versEntrainement() }, 'Passer à l\'entraînement →'));
        panneau.jouer(demoDe(sp, sp.demos[0]), 'manuel');
        return () => panneau.detruire();
      }

      // Reconnaître ------------------------------------------------
      /**
       * 10 questions : une tige, une opération, quel geste ? Sans soroban ni chrono ; explication
       * immédiate. Validée à 9 sur 10 ; ensuite l'entraînement (et le mini-test) s'ouvrent.
       */
      function reconnaitre() {
        const { choix, questions } = questionsReconnaitre(sp, motifsAppris(progression()));
        let k = 0;
        let justes = 0;
        let attente = false;
        const s = new Soroban(3);
        const zoneTige = h('div', { class: 'flash-image', style: 'max-width:180px' });
        const vue = new SorobanVue(zoneTige, s, { interactif: false });
        const operation = h('div', { class: 'operation', style: 'font-size:2.4rem' });
        const compteur = h('span', { class: 'compteur' });
        const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
        const boutons = choix.map((r, i) => h('button', { class: 'btn', onclick: () => repondre(r) }, NOMS_REGLES[r], ' ', h('kbd', {}, String(i + 1))));
        const jeu = h('div', {}, h('div', { class: 'ligne' }, h('span', { style: 'flex:1' }), compteur),
          h('div', { class: 'bon-geste' }, zoneTige, operation), h('div', { class: 'ligne' }, boutons), retour);
        zone.append(h('div', { class: 'carte pourquoi' }, h('strong', {}, 'Avant le geste, la décision. '),
          `Le soroban montre la valeur de départ ; quel geste faut-il pour l'opération sur la tige des unités ? Pas de chrono, pas besoin de votre soroban. ${MIN_RECONNAITRE} bonnes réponses sur ${QUESTIONS_RECONNAITRE} ouvrent l'entraînement.`),
          etatPalier(sp.id).reconnu ? h('p', { class: 'discret' }, 'Étape déjà réussie : vous pouvez la refaire pour vous entraîner.') : null,
          jeu);
        const montrer = () => {
          const q = questions[k];
          s.definirValeur(q.v);
          operation.textContent = `${q.op === '+' ? '+' : '−'} ${q.n}`;
          compteur.textContent = `${k + 1} / ${questions.length}`;
          remplir(retour);
          retour.className = 'retour';
        };
        const suite = () => { attente = false; k += 1; if (k < questions.length) montrer(); else fin(); };
        async function repondre(r) {
          if (attente || k >= questions.length) return;
          const q = questions[k];
          const juste = r === q.regle;
          if (juste) justes += 1;
          await noterReponse(juste);
          attente = true;
          if (juste) {
            retour.className = 'retour ok';
            remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ` ${NOMS_REGLES[q.regle]}.`);
            setTimeout(suite, 500);
            return;
          }
          retour.className = 'retour erreur';
          remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` ${q.v} ${q.op === '+' ? '+' : '−'} ${q.n} : ${nomMotif(q.cle)}.`),
            h('div', { class: 'detail' }, gesteMotif(q.cle)),
            h('button', { class: 'btn', onclick: () => suite() }, 'Continuer ', h('kbd', {}, 'Entrée')));
        }
        async function fin() {
          const reussi = justes >= MIN_RECONNAITRE;
          if (reussi) await noterReconnu(sp.id);
          await enregistrerSession({ module: 'lecons', mode: 'reconnaitre', reglages: { sousPalier: sp.id }, total: questions.length, justes, dureeMs: 0 });
          remplir(jeu, h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${justes} / ${questions.length}`),
            h('p', { class: reussi ? 'retour ok' : '' }, reussi ? 'Vous reconnaissez le geste : place à l\'exécution, sur votre soroban.' : `Il en faut ${MIN_RECONNAITRE}. Relisez les explications, puis recommencez : 10 nouvelles questions.`),
            h('div', { class: 'ligne' },
              reussi ? h('button', { class: 'btn principal', onclick: () => afficher('entrainement') }, 'Passer à l\'entraînement →')
                : h('button', { class: 'btn principal', onclick: () => afficher('reconnaitre') }, 'Recommencer'),
              h('button', { class: 'btn', onclick: () => afficher('comprendre') }, 'Revoir « Comprendre »'))));
        }
        const sans = raccourcis({
          ...Object.fromEntries(choix.map((r, i) => [String(i + 1), () => repondre(r)])),
          Enter: () => { if (attente && retour.classList.contains('erreur')) suite(); },
        });
        montrer();
        return () => { sans(); vue.detruire(); };
      }

      // 2. Entraînement ----------------------------------------------
      function entrainement() {
        const bandeau = h('div', { class: 'bandeau' });
        let mode = 'une';
        let courant = null;
        const zoneTravail = h('div', {});
        const zonePont = h('div', {}); // consigne « reconstruire l'image » (anzan)
        const choixMode = h('div', { class: 'segments' },
          [['une', 'Une par une'], ['feuille', 'Feuille de 10 (imprimable)']].map(([v, t]) => h('button', {
            class: v === mode ? 'actif' : '',
            onclick: (ev) => { mode = v; [...choixMode.children].forEach((b) => b.classList.toggle('actif', b === ev.currentTarget)); lancer(); },
          }, t)));
        const conseil = h('p', { class: 'conseil-vitesse' });
        const tous = sp.mental ? conseilsVitesse(sp) : [...conseilsVitesse(sp), ...GENERAUX];
        const majConseil = () => { conseil.textContent = `${sp.mental ? 'Pour bien visualiser' : 'Pour aller plus vite'} : ${tous[Math.floor(alea() * tous.length)]}`; };
        majConseil();
        // 0.44 : lecture à voix haute des colonnes (読上算), les yeux sur le soroban : allure un peu
        // devant l'élève, qui monte tant qu'il suit (core/voixLecon.js). Une par une seulement.
        const voixPossible = sp.type === 'addsub' && !sp.mental && voixDisponible();
        const seuilsV = seuilVitesseLecon(sp);
        const orLecon = seuilsV.seuils?.[3] ?? NIVEAUX[3].temps.addsub;
        const habituelle = () => evaluerPalier(sp.id, famille(sp)).temps ?? null;
        const voix = { spc: null, erreursSuite: 0, limite: false };
        const infoVoix = h('span', { class: 'discret' });
        const majInfoVoix = () => {
          const nf = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          infoVoix.textContent = reglagesUtilisateur().voixLecons && voix.spc ? ` · lecture à ${nf(voix.spc)} s par chiffre${voix.limite ? ' (la voix ne peut pas lire plus vite : passez à l\'écran pour la vitesse)' : ''}` : '';
        };
        const caseVoix = voixPossible ? h('label', { title: 'L\'application lit chaque colonne à voix haute : gardez les yeux sur le soroban. La colonne reste affichée, la ligne lue surlignée : un coup d\'œil suffit si vous perdez le fil. La lecture part un peu plus vite que votre allure, et accélère tant que vous suivez. Ces colonnes comptent pour la justesse et le volume, pas pour la vitesse mesurée.' },
          h('input', { type: 'checkbox', checked: !!reglagesUtilisateur().voixLecons, onchange: async (e) => { await modifierReglages({ voixLecons: e.target.checked }); if (mode === 'une') lancer(); } }), ' Lire à voix haute', infoVoix) : null;
        zone.append(bandeau, ['anzan', 'photo', 'tenir', 'placement', 'table', 'lire', 'complement'].includes(sp.type) ? '' : h('div', { class: 'ligne choix-entrainement', style: 'margin-bottom:12px' }, choixMode, caseVoix), zonePont, zoneTravail, ['lire', 'complement'].includes(sp.type) ? '' : conseil);

        const chaine = chaineAnzan(sp, etatPalier(sp.id).chaine, reglagesUtilisateur().empanVisuel ?? null, { sansImage: !!reglagesUtilisateur().anzanSansImage, precedente: BASE_ANZAN[sp.id] ? etatPalier(BASE_ANZAN[sp.id]).chaine ?? null : null });
        // Anzan : chaîne du moment, et image d'aide selon les réussites dans la leçon.
        // Photo du soroban : durée d'affichage qui raccourcit avec les réussites.
        const photo = sp.type === 'photo' ? dureePhoto(sp, etatPalier(sp.id).dureePhoto) : null;
        // Image d'aide : on peut la refuser (réglage gardé) ; elle est alors absente dès le début.
        // Pont vers l'anzan sans image : après une erreur une fois l'image presque ou tout à fait
        // disparue, le calcul suivant la rend UNE fois, très légère, avec une consigne pour la
        // reconstruire (plutôt que de seulement raccourcir la chaîne).
        let rappelImage = false;
        let pontsDonnes = 0;
        const opaciteAnzan = () => (reglagesUtilisateur().anzanSansImage ? 0 : imageChaine(sp, chaine.justesLongueur).opacite);
        let imageVue = 0;
        let lignesVues = 0;
        const ctxAnzan = () => { if (sp.type !== 'anzan') return null; const rendre = rappelImage; rappelImage = false; imageVue = rendre ? Math.max(0.15, opaciteAnzan()) : opaciteAnzan(); lignesVues = chaine.lignes; return { lignes: chaine.lignes, image: imageVue }; };
        // 0.44 : `pieges` : l'entraînement du cours surpondère légèrement les pièges (pas le mini-test).
        const ctxExercice = () => (sp.type === 'anzan' ? ctxAnzan()
          : photo ? { duree: photo.secondes } : sp.type === 'lire' ? { rang: etatPalier(sp.id).reps } : { pieges: true });
        // 0.40 : leçon à phases (voir core/phases.js) : référence, montée, endurance, filet.
        const planPh = phasesLecon(sp);
        // Endurance : la rampe (6 puis 8 lignes) est sautée quand la leçon d'endurance précédente
        // est validée à l'argent ou mieux (0.41).
        const precEnd = planPh?.rampe ? enduranceAvant(sp, SOUS_PALIERS) : null;
        const sansRampe = !!precEnd && !!etatPalier(precEnd.id).valide && evaluerPalier(precEnd.id, famille(precEnd)).index >= 2;
        let etatPh = planPh ? (etatPalier(sp.id).phase ?? etatInitial(planPh, false, { sansRampe })) : null;
        const cascadesOk = estValide(progression(), 'p5-4');
        // 0.41 : endurance continue (p5-e7, p5-e8, p5-e) : la colonne grandit d'une ligne après 3 justes
        // de suite, et raccourcit d'une ligne après une erreur, de 5 lignes jusqu'au format de la leçon.
        // Le mini-test reste au format complet.
        const endu = /^p5-e/.test(sp.id) ? { lignes: Math.min(sp.lignes, Math.max(5, etatPalier(sp.id).longueurEndu ?? 5)), suite: 0 } : null;
        const noterEndu = (juste) => {
          if (!endu) return;
          if (juste) { endu.suite += 1; if (endu.suite >= 3 && endu.lignes < sp.lignes) { endu.lignes += 1; endu.suite = 0; } } else { endu.suite = 0; endu.lignes = Math.max(5, endu.lignes - 1); }
          const e0 = etatPalier(sp.id);
          if (e0) e0.longueurEndu = endu.lignes;
        };
        // 0.49 : remédiation « longueur » : colonnes raccourcies (hors format de référence : ni médaille ni
        // colonne de référence), qui regagnent une ligne toutes les 3 justes de suite.
        const ctxRemediation = () => {
          const fr = endu ? null : formatRemediation(etatPalier(sp.id).remediation);
          return fr ? { format: { chiffres: sp.chiffres, ...(sp.chiffresMax ? { chiffresMax: sp.chiffresMax } : {}), lignes: fr.lignes, ...(sp.autorises ? { autorises: autorisesPhase(sp, cascadesOk) } : {}) } } : null;
        };
        const marquerRemediation = (ex) => (ctxRemediation() ? { ...ex, phase: planPh ? 'remediation' : ex.phase, horsFormat: true } : ex);
        const zoneRemediation = h('div', {});
        const majRemediation = (fini = false) => remplir(zoneRemediation, fini
          ? h('div', { class: 'carte avis' }, h('strong', {}, 'Remédiation faite. '), 'Le mini-test est de nouveau ouvert.')
          : texteRemediation(etatPalier(sp.id).remediation, nomMotif, sp) && !etatPalier(sp.id).valide ? h('div', { class: 'carte avis' }, h('strong', {}, 'Remédiation. '), texteRemediation(etatPalier(sp.id).remediation, nomMotif, sp)) : null);
        const avancerRemediation = async (juste) => {
          const e1 = etatPalier(sp.id);
          if (!remediationEnCours(e1)) return;
          const apres = apresColonneRemediation(e1.remediation, juste, sp);
          await noterRemediation(sp.id, apres);
          majRemediation(apres.fini);
          if (apres.fini) majBandeau();
        };
        const ctxPhase = () => {
          const rem = ctxRemediation();
          if (rem) return rem;
          if (endu) return { format: { chiffres: sp.chiffres, ...(sp.chiffresMax ? { chiffresMax: sp.chiffresMax } : {}), lignes: endu.lignes } };
          if (!planPh) return {};
          const ph = phaseCourante(planPh, etatPh);
          return ph.format ? { format: { ...ph.format, autorises: autorisesPhase(sp, cascadesOk) } } : {};
        };
        const zonePhase = h('div', { class: 'discret phase-lecon' });
        const NOMS_PHASES = { montee: 'colonnes plus longues', endurance: 'colonnes d\'endurance', six: 'colonnes de 6 lignes', huit: 'colonnes de 8 lignes' };
        const decrire = (ph) => (ph.filet ? `3 colonnes plus simples (${ph.format ? `${ph.format.lignes} lignes` : 'format de la leçon'}), avec le doigté, après des erreurs` : ph.format ? `${NOMS_PHASES[ph.id] ?? ph.titre.toLowerCase()} : ${ph.format.chiffresMax ? `${ph.format.chiffres} à ${ph.format.chiffresMax} chiffres` : `${ph.format.chiffres} chiffre${ph.format.chiffres > 1 ? 's' : ''}`}, ${ph.format.lignesMax ? `${ph.format.lignes} à ${ph.format.lignesMax}` : ph.format.lignes} lignes` : `le format du mini-test (${sp.chiffres} chiffre${sp.chiffres > 1 ? 's' : ''}, ${sp.lignes} lignes), celui qui compte pour la médaille`);
        const majPhase = (message = null) => {
          if (!planPh) return;
          const ph = phaseCourante(planPh, etatPh);
          const debut = planPh.genre === 'amis' && ph.reference && etatPh.debut && etatPh.n === 0 && !etatPalier(sp.id).valide;
          const montee1 = planPh.ordre.find((x) => x.id === 'montee')?.format?.chiffres === 1;
          remplir(zonePhase, message ? h('strong', {}, `${message} `) : null, `En ce moment : ${decrire(ph)}.`,
            debut ? h('button', { class: 'lien', style: 'margin-left:8px', onclick: async () => { etatPh = etatInitial(planPh, true); await noterPhaseLecon(sp.id, { etat: etatPh }); majPhase(montee1 ? 'Vous commencez aux colonnes longues.' : 'Vous commencez à 2 chiffres.'); } }, montee1 ? 'Je connais déjà : commencer aux colonnes longues' : 'Je connais déjà : commencer à 2 chiffres') : null);
        };
        const majBandeau = () => {
          const et = etatPalier(sp.id);
          // 0.40 : le bouton du mini-test a sa place fixe, en tête ; les textes qui changent ont une
          // largeur stable (avant, il sautait d'une ligne à l'autre à chaque exercice).
          const pret = testOuvertLecon(sp, et);
          const btnTest = (pret || (coupeFileActif(sp, et) && !remediationEnCours(et))) && !et.valide ? h('button', { class: 'btn principal', onclick: () => afficher('test') }, coupeFileActif(sp, et) && !pret ? 'Accès direct : passer le mini-test →' : 'Passer le mini-test →') : null;
          const anz = sp.type === 'anzan';
          const obj = anz ? CHAINE.completeAvantTest : planPh ? objectifLecon(sp) : sp.repetitions;
          const fait = anz ? et.complete ?? 0 : planPh ? et.gestesVises ?? 0 : et.reps;
          // 0.49 : la jauge en clair : un pourcentage (100 % : le mini-test s'ouvre), le détail au survol.
          const parts = planPh ? [[fait, obj], [et.colonnesRef ?? 0, referenceMin(sp)], ...(enduranceExigee(planPh) ? [[et.colonnesEnd ?? 0, enduranceExigee(planPh)]] : [])] : [[fait, obj]];
          const pct = Math.round((100 * parts.reduce((t, [a, b]) => t + Math.min(1, a / Math.max(1, b)), 0)) / parts.length);
          const detail = planPh ? `${Math.min(fait, obj)} / ${obj} gestes de la leçon · ${Math.min(et.colonnesRef ?? 0, referenceMin(sp))} / ${referenceMin(sp)} colonnes au format du mini-test${enduranceExigee(planPh) ? ` · ${Math.min(et.colonnesEnd ?? 0, enduranceExigee(planPh))} / ${enduranceExigee(planPh)} colonnes longues` : ''}` : anz ? `${Math.min(fait, obj)} / ${obj} calculs à ${sp.lignes} nombres, la longueur du mini-test` : `${Math.min(fait, obj)} / ${obj} exercices`;
          resumeConcentration.textContent = et.valide ? 'leçon validée' : `entraînement ${pct} %${pret ? ' · mini-test ouvert' : ''}`;
          // 0.41 : la ligne du bouton est réservée dès le début (avant, elle était masquée tant
          // qu'il n'y avait pas de bouton, et tout l'exercice descendait d'une ligne à son arrivée).
          remplir(bandeau, ...[
            et.valide ? null : h('div', { class: 'bandeau-action' }, btnTest ?? h('span', { class: 'discret' }, 'Le mini-test s\'ouvrira ici.')),
            h('div', { class: 'jauge', title: detail }, h('div', { style: `width:${pct}%` })),
            h('span', { title: detail }, `Entraînement : ${pct} %`, h('span', { class: 'discret' }, et.valide ? '' : pret ? ' · le mini-test est ouvert' : ' · le mini-test s\'ouvre à 100 %')),
            badgeNiveau(evaluerPalier(sp.id, famille(sp))),
            h('span', { class: 'discret bandeau-texte' }, texteEvaluation(evaluerPalier(sp.id, famille(sp)), famille(sp), { flash: sansVitesse(sp) })),
            sp.type === 'anzan' ? h('span', { class: 'discret' }, `· chaîne de ${chaine.lignes} nombres${et.valide ? '' : ` · à ${sp.lignes} nombres : ${Math.min(fait, obj)} / ${obj} calculs`} · ${reglagesUtilisateur().anzanSansImage ? 'sans image d\'aide' : imageChaine(sp, chaine.justesLongueur).nom}`) : null,
            photo ? h('span', { class: 'discret' }, `· image visible ${photo.secondes.toLocaleString('fr-FR')} s (elle raccourcit quand vous enchaînez les bonnes réponses)`) : null,
          ].filter(Boolean));
        };
        majBandeau();
        bandeau.after(zonePhase);
        zonePhase.after(zoneRemediation);
        majRemediation();
        majPhase();
        let lot = { total: 0, justes: 0, dureeMs: 0 };
        const enregistrerLot = () => {
          if (!lot.total) return;
          enregistrerSession({ module: 'lecons', mode: 'entrainement', reglages: { sousPalier: sp.id }, ...lot });
          lot = { total: 0, justes: 0, dureeMs: 0 };
        };
        const compter = async (juste, dureeMs, t, ex = null) => {
          await compterRepetition(sp.id, juste, t, ex ? formatProbleme(ex) : null);
          // Pas de coupe-file pour une leçon auto-évaluée (« Tenir une image ») : aucun temps mesuré.
          if (!['tenir', 'lire', 'complement', 'anzan'].includes(sp.type) && await verifierCoupeFile(sp.id, phasesLecon(sp) ? Infinity : sp.repetitions, famille(sp))) {
            notifier('Coupe-file : mini-test débloqué', '14 justes sur vos 15 premiers exercices, et rapides : vous pouvez passer le mini-test dès maintenant.');
          }
          lot.total += 1;
          if (juste) lot.justes += 1;
          lot.dureeMs += dureeMs;
          if (lot.total >= 10) enregistrerLot();
          majBandeau();
        };

        function lancer() {
          courant?.detruire();
          remplir(zoneTravail);
          if (mode === 'une') {
            let n = 0;
            // 0.56 (audit visuel) : l'en-tête se replie dès le début de l'entraînement, et plus seulement à la
            // première réponse : l'énoncé d'abord. Échap ou « Tout afficher » rouvre tout.
            concentration(true);
            // Tranches de 10 exercices équilibrées : tous les gestes de la leçon y passent.
            const suivant = fluxEquilibre(sp, 10, () => poidsDe(sp));
            // 0.42 : mode précision (voir minitest.modePrecision) : seulement pour qui va vraiment vite
            // sans la justesse de l'argent, 3 séances au plus par leçon ; le chrono reste visible.
            const evP = evaluerPalier(sp.id, famille(sp));
            const precision = modePrecision(sp, etatPalier(sp.id), evP, jourCourant());
            if (precision) {
              noterPrecision(sp.id, jourCourant());
              const nf = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
              zoneTravail.append(h('div', { class: 'carte avis' }, h('strong', {}, 'Mode précision. '), `Vous allez vite (${nf(evP.temps)} s par chiffre) mais ${Math.round(evP.reussite * 100)} % de justes seulement. Relisez chaque colonne avant de valider (見直し, mi-naoshi). Objectif : 10 colonnes justes d'affilée, à ${nf(precision.seuil)} s par chiffre au plus.`));
            }
            if (voixPossible && reglagesUtilisateur().voixLecons) {
              voix.spc = allureDepart(etatPalier(sp.id).allureVoix ?? null, habituelle(), { argent: seuilsV.seuil, or: orLecon });
              voix.erreursSuite = 0;
              majInfoVoix();
            }
            // 0.64.2 : « 10 clics » proposés par la séance : la série s'arrête à 10 (avant, elle continuait sans fin).
            const limite = sp.type === 'placement' && params.nombre && sp.id === params.sousPalier ? {
              nombre: params.nombre,
              surFin: (b) => {
                courant?.detruire();
                courant = null;
                zoneTravail.append(h('div', { class: 'carte bilan' },
                  h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
                  h('p', {}, 'Placement fait pour aujourd\'hui.'),
                  h('div', { class: 'ligne' },
                    h('button', { class: 'btn principal', onclick: () => app.aller('seance') }, 'Retour à la séance'),
                    h('button', { class: 'btn', onclick: () => lancer() }, `Encore ${params.nombre}`))));
              },
            } : {};
            courant = creerExercices(sp, zoneTravail, {
              ...limite,
              voix: () => (voixPossible && reglagesUtilisateur().voixLecons && voix.spc ? { spc: voix.spc } : null),
              surVoix: ({ depasse }) => { if (depasse > 0.5 && !voix.limite) { voix.limite = true; majInfoVoix(); } },
              generer: () => {
                const ex = suivant({ ...ctxExercice(), ...ctxPhase() });
                return marquerRemediation(planPh ? { ...ex, phase: phaseCourante(planPh, etatPh).id } : ex);
              },
              filtreDiagnostic: sp.autorises,
              evaluation: () => evaluerPalier(sp.id, famille(sp)),
              record: () => meilleurTemps(etatPalier(sp.id).hist),
              doigteMasque: () => evaluerPalier(sp.id, famille(sp)).index >= 2,
              doigteForce: (ex) => ex?.phase === 'filet',
              horsReference: (ex) => (!!ex?.phase && ex.phase !== 'reference') || !!ex?.horsFormat,
              // Aide « Je suis bloqué » ou réponse auto-évaluée (mode Espace) : compte pour le
              // volume d'entraînement, pas pour le niveau.
              surExercice: async (res, ex) => {
                n += 1;
                if (!res.aide) await avancerRemediation(res.juste);
                if (res.voix && voix.spc) {
                  voix.erreursSuite = res.juste ? 0 : voix.erreursSuite + 1;
                  const apres = allureApres(voix.spc, res.juste && !res.aide, { habituelle: habituelle(), or: orLecon, erreursSuite: voix.erreursSuite });
                  // La voix lit déjà aussi vite qu'elle peut : on n'accélère plus.
                  voix.spc = voix.limite && apres < voix.spc ? voix.spc : apres;
                  memoriserAllureVoix(sp.id, voix.spc);
                  majInfoVoix();
                }
                if (sp.type === 'anzan') {
                  // 0.59 : un calcul fait à la longueur complète compte pour l'ouverture du mini-test.
                  if (lignesVues >= sp.lignes && !res.aide) await noterChaineComplete(sp.id);
                  chaine.noter(res.juste, imageVue); memoriserChaine(sp.id, chaine.reprise);
                  if (ex?.gestesAnzan && !res.aide && !res.autoEvalue) noterGestesAnzan(ex.gestesAnzan, res.juste);
                  if (!res.juste && sp.image && !reglagesUtilisateur().anzanSansImage && opaciteAnzan() <= 0.15) {
                    rappelImage = true;
                    const [titre, texte] = PONTS_ANZAN[pontsDonnes++ % PONTS_ANZAN.length];
                    remplir(zonePont, h('div', { class: 'carte avis' }, h('strong', {}, `Reconstruire l'image · ${titre}. `), texte, ' Le calcul suivant vous rend le petit soroban, très léger, une seule fois.'));
                  } else if (res.juste) remplir(zonePont);
                }
                if (photo) { photo.noter(res.juste); memoriserDureePhoto(sp.id, photo.secondes); }
                if (endu && !res.aide) noterEndu(res.juste);
                if (n % 5 === 0) majConseil();
                if (planPh && ex?.phase) {
                  // Hors référence : la colonne compte pour la justesse et le volume, pas pour la médaille.
                  const ref = ex.phase === 'reference';
                  const avant = phaseCourante(planPh, etatPh);
                  // 0.42 : l'argent de la leçon ; 0.44 : colonne lue, juste à une allure de lecture sous ce seuil.
                  const rapide = res.voix ? !!voix.spc && voix.spc <= (seuilVitesseLecon(sp).seuil ?? NIVEAUX[2].temps.addsub)
                    : res.t != null && res.t <= (seuilVitesseLecon(sp).seuil ?? NIVEAUX[2].temps.addsub);
                  const juste = res.juste && !res.aide;
                  // 0.40.2 : la jauge compte aussi les colonnes fausses (comme les anciennes répétitions).
                  const gestes = gestesVises(sp, ex);
                  // Filet : seulement sur une erreur qui porte (ou peut porter) sur un geste visé.
                  const loc = juste || res.reponse == null ? null : localiserErreur(ex, res.reponse);
                  // 0.40.16 : en montée et en endurance (plusieurs amis par colonne), une erreur qu'on ne sait
                  // pas localiser ne compte pas sur le geste visé ; trois colonnes fausses de suite mènent
                  // quand même au filet (voir phases.apresColonne).
                  const plusieursAmis = ex.phase === 'montee' || ex.phase === 'endurance';
                  const erreurVisee = !juste && (loc ? loc.motifs.some((m) => sp.cibles.includes(m)) : !plusieursAmis && gestesVises(sp, ex) > 0);
                  const endu = ex.phase === 'endurance';
                  const gestesPleins = (etatPalier(sp.id).gestesVises ?? 0) + gestes >= objectifLecon(sp);
                  const enduFaite = (etatPalier(sp.id).colonnesEnd ?? 0) + (endu ? 1 : 0) >= enduranceExigee(planPh);
                  etatPh = apresColonne(planPh, etatPh, { juste, rapide, erreurVisee, jaugePleine: gestesPleins && enduFaite, versEndurance: gestesPleins && !enduFaite });
                  await noterPhaseLecon(sp.id, { etat: etatPh, gestes, reference: ref, endurance: endu });
                  const apres = phaseCourante(planPh, etatPh);
                  majPhase(apres.id !== avant.id ? (apres.filet ? `${etatPh.causeFilet === 'fautes' ? 'Trois colonnes fausses de suite' : 'Deux erreurs de suite sur le geste visé'} : trois colonnes plus simples, avec le doigté.` : `Nouvelle phase : ${apres.titre.toLowerCase()}.`) : null);
                  return compter(res.juste && !res.aide, res.dureeMs, ref && !res.aide && !res.autoEvalue ? res.t : undefined, ex);
                }
                return compter(res.juste && !res.aide, res.dureeMs, res.aide || res.autoEvalue || ex?.horsFormat ? undefined : res.t, ex);
              },
            });
          } else {
            // 0.40.6 : tant que des colonnes d'endurance restent à faire (leçons d'amis), la feuille en
            // contient (6 au plus, dans leur propre section) ; le reste est au format du mini-test.
            const fEndu = planPh?.ordre.find((x) => x.id === 'endurance')?.format ?? null;
            const enduAvant = planPh && fEndu ? Math.max(0, enduranceExigee(planPh) - (etatPalier(sp.id).colonnesEnd ?? 0)) : 0;
            const nEndu = Math.min(enduAvant, 6);
            // 0.40.16 : tirées comme en « Une par une » (série équilibrée : chaque geste visé y passe ;
            // avant, −1 grand ami pouvait manquer à toute une feuille de p4-4).
            const fluxRef = fluxEquilibre(sp, 10 - nEndu, () => poidsDe(sp));
            const refs = Array.from({ length: 10 - nEndu }, () => marquerRemediation(fluxRef({ pieges: sp.type === 'addsub', ...(ctxRemediation() ?? {}) })));
            const endus = Array.from({ length: nEndu }, () => ({ ...genererExercice(sp, poidsDe(sp), { pieges: sp.type === 'addsub', format: { ...fEndu, autorises: autorisesPhase(sp, cascadesOk) } }), phase: 'endurance' }));
            const libF = (f) => `${f.chiffres} chiffre${f.chiffres > 1 ? 's' : ''}, ${f.lignes} lignes`;
            // 0.40.5 : rien ne compte avant « Corriger » ; le dire, pour qu'une feuille abandonnée ne
            // surprenne pas.
            zoneTravail.append(h('p', { class: 'discret' }, 'Les colonnes de la feuille comptent au moment de « Corriger » : une feuille abandonnée avant ne compte pas.'));
            courant = creerFeuille(zoneTravail, {
              titre: `${sp.titre} · feuille d'entraînement`,
              historique: { cle: `lecon-${sp.id}`, libelle: sp.titre },
              sections: nEndu ? [{ titre: `Format du mini-test (${refs.length} colonnes)`, problemes: refs }, { titre: `Endurance : ${libF(fEndu)} (${nEndu} colonnes)`, problemes: endus }] : [{ problemes: refs }],
              surFin: (b) => {
                (async () => {
                  // Sur une feuille, le temps se répartit entre les problèmes au prorata de leur
                  // longueur (0.40.6 : les colonnes d'endurance sont plus longues).
                  const total = b.resultats.reduce((x, r) => x + unites(r.ex), 0) || 1;
                  for (const r of b.resultats) {
                    const endu = r.ex.phase === 'endurance';
                    const duree = (b.dureeNette * unites(r.ex)) / total;
                    const t = tempsParUnite(r.ex, duree, SURCOUT_FEUILLE_S);
                    // Hors format du mini-test : la colonne compte pour la justesse et le volume, pas pour la médaille.
                    await compter(r.juste, duree, endu || r.ex.horsFormat ? undefined : t, r.ex);
                    if (r.reponse !== null) await avancerRemediation(r.juste);
                    const loc = r.juste || r.reponse === null ? null : localiserErreur(r.ex, r.reponse);
                    // Vitesse des gestes : seulement si la leçon ne vise qu'un geste (moyenne de feuille).
                    if (r.ex.motifs) await noterGestes(r.juste ? r.ex.motifs : [], loc?.motifs ?? [], sp.cibles?.length === 1 && !endu ? t : null, { format: formatProbleme(r.ex), horsReference: endu, colonne: r.reponse === null ? null : r.ex.motifs, unites: unites(r.ex) });
                    // 0.40.5-0.40.6 : chaque colonne entre dans la jauge (gestes visés, colonnes
                    // fausses comprises) ; au format du mini-test, elle compte comme colonne de
                    // référence, en endurance comme colonne d'endurance.
                    if (planPh) await noterPhaseLecon(sp.id, { etat: etatPh, gestes: gestesVises(sp, r.ex), reference: !endu && !r.ex.horsFormat, endurance: endu });
                  }
                  majBandeau();
                })();
                const reste = enduAvant - nEndu;
                return h('div', { class: 'carte bilan' },
                  h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
                  h('p', {}, `Temps : ${formaterDuree(b.dureeMs)}`),
                  planPh ? h('p', { class: 'discret' }, `Toutes les colonnes comptent dans la jauge. ${refs.length} au format du mini-test comptent comme colonnes de référence${nEndu ? `, ${nEndu} comme colonnes d'endurance` : ''}.${reste ? ` Il reste ${reste} colonne${reste > 1 ? 's' : ''} d'endurance (${libF(fEndu)}) : la prochaine feuille les contiendra.` : ''}`) : null,
                  h('button', { class: 'btn principal', onclick: () => lancer() }, 'Nouvelle feuille'));
              },
            });
          }
        }
        lancer();
        return () => { courant?.detruire(); enregistrerLot(); };
      }

      // 3. Mini-test --------------------------------------------------
      /** Gestes visés des calculs faux d'un mini-test (0.41). */
      function fautifs(bilan) {
        const c = new Set();
        for (const r of bilan.resultats ?? []) if (!r.juste) for (const m of r.ex?.motifs ?? []) if (sp.cibles?.includes(m)) c.add(m);
        return [...c].slice(0, 4);
      }
      /** 5 colonnes qui reprennent ces gestes, puis retour au mini-test. */
      function repriseCiblee(gestes) {
        remplir(zone);
        zone.append(h('p', { class: 'discret' }, `Reprise ciblée : 5 colonnes qui reprennent ${gestes.map(nomMotif).join(', ')}. Ensuite, le mini-test.`));
        const poids = Object.fromEntries((sp.cibles ?? []).map((c) => [c, gestes.includes(c) ? 8 : 1]));
        const s2 = creerExercices(sp, zone, {
          generer: () => genererExercice(sp, poids),
          nombre: 5,
          chrono: true,
          evaluation: () => evaluerPalier(sp.id, famille(sp)),
          surFin: async () => { s2.detruire(); afficher('test'); },
        });
      }
      function miniTest() {
        const et = etatPalier(sp.id);
        if (remediationEnCours(et)) {
          zone.append(h('div', { class: 'carte' },
            h('p', {}, h('strong', {}, 'Avant le prochain mini-test. '), texteRemediation(et.remediation, nomMotif, sp)),
            h('button', { class: 'btn principal', onclick: () => afficher('entrainement') }, 'Continuer l\'entraînement')));
          return null;
        }
        if (!testOuvertLecon(sp, et) && !coupeFileActif(sp, et)) {
          if (sp.type === 'anzan') {
            zone.append(h('div', { class: 'carte' },
              h('p', {}, `Le mini-test se fait en chaînes de ${sp.lignes} nombres, sans image. Il s'ouvre après ${CHAINE.completeAvantTest} calculs d'entraînement à cette longueur (${Math.min(et.complete ?? 0, CHAINE.completeAvantTest)} faits). La chaîne s'allonge d'elle-même au fil des réussites.`),
              h('button', { class: 'btn principal', onclick: () => afficher('entrainement') }, 'Continuer l\'entraînement')));
            return null;
          }
          zone.append(h('div', { class: 'carte' },
            h('p', {}, phasesLecon(sp) ? `Le mini-test s'ouvre une fois la jauge pleine (${objectifLecon(sp)} gestes visés ; vous en êtes à ${et.gestesVises ?? 0}) et après ${referenceMin(sp)} colonnes au format du mini-test (${et.colonnesRef ?? 0} faites)${enduranceExigee(phasesLecon(sp)) ? `, dont ${enduranceExigee(phasesLecon(sp))} en endurance (${et.colonnesEnd ?? 0} faites)` : ''}.`
              : `Le mini-test s'ouvre après ${sp.repetitions} exercices d'entraînement. Il en reste ${sp.repetitions - et.reps}.`),
            h('p', { class: 'discret' }, 'C\'est la répétition du geste sur le soroban qui le rend automatique, pas la compréhension seule. Coupe-file : si au moins 14 de vos 15 premiers exercices sont justes, et rapides (seuil or), le mini-test s\'ouvre tout de suite.'),
            h('button', { class: 'btn principal', onclick: () => afficher('entrainement') }, 'Continuer l\'entraînement')));
          return null;
        }
        if (resteReconnaitre()) {
          zone.append(h('div', { class: 'carte' },
            h('p', {}, `Le mini-test s'ouvre une fois l'étape « Reconnaître » réussie (${MIN_RECONNAITRE} sur ${QUESTIONS_RECONNAITRE}) : 10 questions rapides, sans soroban.`),
            h('button', { class: 'btn principal', onclick: () => afficher('reconnaitre') }, 'Faire « Reconnaître »')));
          return null;
        }
        // 0.43 : 2 mini-tests par jour au plus sur une leçon pas encore validée (séries en cours exceptées).
        const enCoursSeries = (et.testSeries?.series?.length ?? 0) > 0 && (et.testSeries?.debut ?? '') >= ajouterJours(jourCourant(), -1);
        if (!et.valide && !enCoursSeries && testsDuJour(progression(), sp.id, jourCourant()) >= MINI_TESTS_PAR_JOUR) {
          const dernier = (et.essaisTest ?? []).at(-1);
          const lent = dernier?.lent && dernier.date === jourCourant() ? apresLenteur(sp, et, { vitesseOk: false, temps: dernier.temps, seuil: dernier.seuil, unite: verdictMiniTest(sp, { justes: 0 }).unite }) : null;
          zone.append(h('div', { class: 'carte' },
            h('p', {}, `Deux mini-tests aujourd'hui sur cette leçon : le prochain, demain. Un test raté de plus ne fait pas gagner de vitesse ; l'entraînement, si.`),
            lent ? h('p', {}, lent.ecart) : null,
            h('div', { class: 'ligne' },
              lent?.lievre ? h('button', { class: 'btn principal', onclick: () => app.aller('rythme', { jeu: 'lievre', format: lent.lievre, auto: true }) }, 'Le lièvre à l\'allure visée →') : null,
              h('button', { class: lent?.lievre ? 'btn' : 'btn principal', onclick: () => afficher('entrainement') }, 'Continuer l\'entraînement'))));
          return null;
        }
        let serie = null;
        // 0.38 : mini-test long (plus de 12 min au seuil) : en séries de 5, sur deux jours au plus.
        const enSeries = testEnSeries(sp, nombreTest(sp));
        const nbSeries = enSeries ? nombreTest(sp) / CALCULS_SERIE : 1;
        const faites = enSeries ? seriesValables(et, jourCourant(), ajouterJours(jourCourant(), -1)) : [];
        const intro = h('div', { class: 'carte' },
          enSeries ? h('p', {}, h('strong', {}, `En ${nbSeries} séries de ${CALCULS_SERIE} calculs. `), faites.length
            ? `Série ${faites.length + 1} sur ${nbSeries} : déjà ${bilanSeries(faites).justes} justes sur ${bilanSeries(faites).total}. Les séries faites restent valables jusqu'à demain.`
            : `Ce mini-test est long : vous pouvez faire une série, faire une pause, et finir demain au plus tard. L'exigence reste la même au total.`) : null,
          h('p', {}, sp.testSecondes ? `${sp.testNombre} questions à la suite, en ${sp.testSecondes} secondes au plus, ${sp.testNombre - testMin(sp)} erreur au plus.` : `${nombreTest(sp)} calculs à la suite. Il en faut ${testMin(sp)} justes${exigeVitesse(sp) ? `, à ${verdictMiniTest(sp, { justes: 0 }).seuil.toLocaleString('fr-FR')} s par ${verdictMiniTest(sp, { justes: 0 }).unite} au plus (temps médian des réponses justes)` : ''}. Une erreur reste affichée jusqu'à Entrée ; les explications sont revues à la fin.`),
          et.valide ? h('p', { class: 'discret' }, `Déjà validé le ${dateFr(et.valide)}. Vous pouvez le repasser pour vous entraîner.`) : null,
          h('button', { class: 'btn principal', onclick: () => lancer() }, enSeries ? `Commencer la série ${faites.length + 1} sur ${nbSeries}` : 'Commencer le mini-test'));
        zone.append(intro);

        async function lancer() {
          intro.remove();
          // Mini-test équilibré : chaque geste de la leçon y est posé au moins une fois. En séries,
          // le test ENTIER est planifié au départ, puis découpé (sinon les gestes rares se perdent).
          const taille = enSeries ? CALCULS_SERIE : nombreTest(sp);
          let exerciceSuivant;
          if (enSeries) {
            let plan = faites.length ? etatPalier(sp.id).testSeries?.plan : null;
            if (!plan || plan.length < nombreTest(sp)) {
              const flux = fluxEquilibre(sp, nombreTest(sp), () => poidsDe(sp));
              plan = Array.from({ length: nombreTest(sp) }, () => flux());
              await preparerSeriesTest(sp.id, plan);
            }
            const morceau = plan.slice(faites.length * CALCULS_SERIE, (faites.length + 1) * CALCULS_SERIE);
            let k = 0;
            exerciceSuivant = () => morceau[k++ % morceau.length];
          } else exerciceSuivant = fluxEquilibre(sp, taille, () => poidsDe(sp));
          concentration(true);
          serie = creerExercices(sp, zone, {
            generer: () => exerciceSuivant(),
            nombre: taille,
            chrono: true,
            defi: true,
            pauseErreur: true,
            filtreDiagnostic: sp.autorises,
            evaluation: () => evaluerPalier(sp.id, famille(sp)),
            surFin: async (bilanSerie) => {
              serie.detruire();
              serie = null;
              const doigteAPoser = !etatPalier(sp.id).doigte;
              let bilan = bilanSerie;
              await enregistrerSession({ module: 'lecons', mode: 'test', reglages: { sousPalier: sp.id, ...(enSeries ? { serie: faites.length + 1 } : {}) }, total: bilanSerie.total, justes: bilanSerie.justes, dureeMs: bilanSerie.dureeMs });
              if (enSeries) {
                const mesures = bilanSerie.resultats.filter((r) => r.juste && !r.autoEvalue && r.ex && Number.isFinite(r.dureeMs));
                const series = await noterSerieTest(sp.id, { justes: bilanSerie.justes, total: bilanSerie.total, dureeMs: bilanSerie.dureeMs, tempsJustes: mesures.map((r) => tempsParUnite(r.ex, r.dureeMs)) }, { morceau: faites.length, taille: CALCULS_SERIE });
                const cumul = bilanSeries(series);
                const perdu = cumul.total - cumul.justes > nombreTest(sp) - testMin(sp);
                if (series.length < nbSeries && !perdu) {
                  zone.append(h('div', { class: 'carte bilan' },
                    h('div', { class: 'grand' }, `${bilanSerie.justes} / ${bilanSerie.total}`),
                    h('p', {}, `Série ${series.length} sur ${nbSeries} faite : ${cumul.justes} justes sur ${cumul.total} au total. Il en faut ${testMin(sp)} sur ${nombreTest(sp)} à la fin.`),
                    h('p', { class: 'discret' }, 'Pause possible : la série suivante peut attendre demain.'),
                    h('div', { class: 'ligne' },
                      h('button', { class: 'btn principal', onclick: () => afficher('test') }, `Série ${series.length + 1} sur ${nbSeries} →`),
                      h('button', { class: 'btn', onclick: () => changer(carte) }, 'Toutes les leçons')),
                    listeErreurs(bilanSerie.resultats) ?? ''));
                  app.majBadges();
                  return;
                }
                await effacerSeriesTest(sp.id);
                bilan = { ...cumul, resultats: bilanSerie.resultats };
              }
              const verdict = verdictMiniTest(sp, bilan);
              // 0.47 : 3e échec pour la seule vitesse : validée avec une dette de vitesse, la suite s'ouvre.
              const dette = valideeAvecDette(etatPalier(sp.id), verdict);
              // 0.49 : leçon de format, 5e échec de justesse, 85 % de justes à l'entraînement : dette de justesse.
              const detteJ = !dette && valideeAvecDetteJustesse(sp, etatPalier(sp.id), verdict);
              const reussi = verdict.reussi || dette || detteJ;
              let remediation = null;
              if (dette) await validerAvecDette(sp.id, !sp.sansRevision);
              else if (detteJ) await validerAvecDetteJustesse(sp.id, !sp.sansRevision);
              else if (reussi) await validerPalier(sp.id, !sp.sansRevision);
              else {
                // 0.49 : 2e échec de justesse et suivants : diagnostic, puis remédiation avant le mini-test suivant.
                if (!verdict.justesOk && (etatPalier(sp.id).echecsJustesse ?? 0) + 1 >= ECHECS_AVANT_REMEDIATION) {
                  remediation = debutRemediation(diagnostiquer(sp, bilan.resultats, { seuil: verdict.seuil, chiffres: chiffresColonne(sp) }), sp, jourCourant(), chiffresColonne(sp));
                }
                await noterEchecTest(sp.id, { temps: verdict.temps, seuil: verdict.seuil, lent: verdict.justesOk && !verdict.vitesseOk, justesOk: verdict.justesOk }, remediation);
              }
              const lenteur = reussi ? null : apresLenteur(sp, etatPalier(sp.id), verdict);
              const c = etatPalier(sp.id).carte;
              zone.append(h('div', { class: 'carte bilan' },
                h('div', { class: 'grand' }, `${bilan.justes} / ${bilan.total}`),
                h('p', {}, `Temps : ${formaterDuree(bilan.dureeMs)}`),
                reussi
                  ? (detteJ ? h('p', { class: 'retour ok' }, `Leçon validée, avec une dette de justesse : ${bilan.justes} justes sur ${bilan.total} au mini-test, mais plus de 85 % de colonnes justes à l'entraînement. Cette leçon n'apprend pas de geste nouveau : la suite s'ouvre, et elle revient en rattrapage quelques minutes un jour sur deux, jusqu'à l'argent.`)
                    : dette ? h('p', { class: 'retour ok' }, `Leçon validée, avec une dette de vitesse : les gestes sont justes, c'est l'allure qui manque encore (${verdict.raison.replace(/^Assez de justes, mais trop lent : /, '')}). La leçon suivante s'ouvre ; cette vitesse se reprend dans les blocs de vitesse de la séance, jusqu'à l'or.`)
                    : h('p', { class: 'retour ok' }, c ? `Leçon validée. Première révision le ${dateFr(c.echeance)}.` : 'Leçon validée.'))
                  : h('p', {}, lenteur ? `Assez de justes, mais trop lent. ${lenteur.ecart}` : `${verdict.raison} Reprenez un peu d'entraînement, puis retentez.`),
                remediation ? h('div', { class: 'carte avis' }, h('strong', {}, 'Avant le prochain mini-test. '), texteRemediation(remediation, nomMotif, sp)) : null,
                lenteur?.lievre ? h('p', { class: 'discret' }, `Plutôt qu'un nouveau mini-test tout de suite : le lièvre au format de la leçon. Il part de votre allure (${lenteur.lievre.cadence.toLocaleString('fr-FR')} s par ligne) et accélère de 3 % à chaque colonne juste, jusqu'à l'allure visée (${lenteur.lievre.vise.toLocaleString('fr-FR')} s par ligne).`) : null,
                h('div', { class: 'ligne' },
                  reussi && suivant && estDebloque(suivant) ? h('button', { class: 'btn principal', onclick: () => changer(() => vueSousPalier(suivant)) }, `Leçon suivante : ${suivant.titre} →`) : null,
                  // 0.41 : raté en justesse : 5 colonnes ciblées sur les gestes fautifs, puis le test, le jour même.
                  remediation ? h('button', { class: 'btn principal', onclick: () => afficher('entrainement') }, 'Commencer →') : null,
                  !reussi && !remediation && fautifs(bilan).length ? h('button', { class: 'btn principal', onclick: () => repriseCiblee(fautifs(bilan)) }, `Reprise ciblée (${fautifs(bilan).map(nomMotif).join(', ')}), puis retenter →`) : null,
                  lenteur?.lievre ? h('button', { class: 'btn principal', onclick: () => app.aller('rythme', { jeu: 'lievre', format: lenteur.lievre, auto: true }) }, 'Le lièvre à l\'allure visée →') : null,
                  h('button', { class: 'btn', onclick: () => afficher(reussi ? 'test' : 'entrainement') }, reussi ? 'Repasser le test' : 'Retour à l\'entraînement'),
                  h('button', { class: 'btn', onclick: () => changer(carte) }, 'Toutes les leçons'))),
              // Premier mini-test de la leçon : une question de doigté (l'application ne voit pas les doigts).
              doigteAPoser ? (questionDoigte(app, sp) ?? '') : '',
              listeErreurs(bilan.resultats) ?? '');
              app.majBadges();
            },
          });
        }
        return () => serie?.detruire();
      }

      // 0.47 : un onglet demandé que la leçon n'a pas (« Reconnaître » sur les paires qui font 10) : on
      // retombe sur un onglet existant (le robot des progressions simulées plantait l'écran).
      const voulu = ongletInitial ?? params.onglet ?? (e.reps === 0 ? 'comprendre' : 'entrainement');
      afficher(ongletsDef.some(([id]) => id === voulu) ? voulu : ongletsDef.some(([id]) => id === 'entrainement') ? 'entrainement' : ongletsDef[0][0]);
      return () => nettoyerOnglet?.();
    }

    const depart = params.sousPalier ? sousPalier(params.sousPalier) : null;
    // Venu par la piste anzan : le retour « Toutes les leçons » ramène à cette piste.
    piste = params.piste ?? (depart?.mental ? 'anzan' : null);
    changer(() => (depart && estDebloque(depart) ? vueSousPalier(depart) : carte()));
    return () => { nettoyerVue?.(); concentration(false); document.removeEventListener('keydown', echap, true); };
  },
};
