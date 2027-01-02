/**
 * Suivi de progression, sauvegardé localement.
 *
 * Dans l'application Electron, les données vont dans un fichier JSON (voir main.cjs).
 * Ouverte dans un navigateur (Soroban.html), l'appli se rabat sur localStorage.
 *
 * Structure des données (version 2) :
 * {
 *   version: 2,
 *   sessions: [ { date, module, mode, reglages, total, justes, dureeMs } ],
 *   records:  { [cle]: { dureeMs | points, date } }        // drills, défis, planches, épreuves
 *   motifs:   { [cleMotif]: { essais, erreurs, dette, hist: [{ ok, t }] } }   // par geste
 *   paliers:  { [idSousPalier]: { reps, justes, valide, carte: { boite, echeance }, hist: [{ ok, t }] } },
 *   drills:   { [idDrill]: { validations, valide } }       // parcours des drills (2 passages sous bronze)
 *   reglages: { decouverte: false, objectifMinutes: 25 },  (15 avant la 0.38)
 *   avis:     [ messages à montrer une fois ],
 *   stats:    { suite, meilleureSuite }                       // réponses justes d'affilée
 *   succes:   { [idSucces]: 'AAAA-MM-JJ' },
 *   seance:   { debut, date, instantane } | null               // séance du jour en cours
 * }
 * hist : essais récents ; t = secondes par unité de travail (voir maitrise.js).
 * sem  : (motifs et paliers) temps des essais réussis par semaine { 'lundi AAAA-MM-JJ': [t…] },
 *        pour repérer les plateaux.
 */

import { palierMigre, PALIERS_DICTEE, PALIERS_DICTEE_SOROBAN, PALIERS_DICTEE_051, PALIERS_DICTEE_SOROBAN_051, PALIERS_DICTEE_SOROBAN_052 } from './dicteeAnzan.js';
import { nouvelleCarte, reviser, estDue, ajouterJours, INTERVALLES, controleDu, apresControle } from './revision.js';
import { JOURNAL_MAX, journalisable, texteLignes } from './journal.js';
import { ajouterColonne, resumerColonne } from './coutGestes.js';
import { evaluer, ajouterEssai, ajouterSemaine, poidsEquilibre, NIVEAUX, appliquerEchelle, detteEffective } from './maitrise.js';
import { ajouterMesures } from './mesures.js';
import { correctionsDrills } from './drills.js';
import { SYSTEMES } from './epreuves.js';
import { succesObtenus, SUCCES } from './succes.js';
import { instantane, bilanSeance } from './bilan.js';
import { exporter, lireExport, fusionner, apercu } from './sauvegarde.js';
import { partsColonne, ajouterPart } from './justesse.js';
import { VERSION_APPLI, comparerVersions } from './version.js';
import { SOUS_PALIERS, PALIERS, chiffresColonne, evaluerLecon, familleLecon, pisteDe, definirExclusMul } from './curriculum.js';
import { erreurRepetee } from './memoTables.js';
import { evaluerTestTables, apresTestTables } from './testTables.js';
import { apresFeuilleMarche } from './marches.js';
import { alea } from './hasard.js';

const VERSION = 2;
const CLE_LOCALE = 'soroban-progression';
/** Au-delà de ce seuil de « dette », un motif est considéré en difficulté. */
export const SEUIL_DIFFICULTE = 2;
/** 0.48 : une colonne juste efface 0,15 erreur probable du geste (une colonne sur sept ratée la maintient). */
export const DECROISSANCE_PROBABLE = 0.15;

const vide = () => ({
  version: VERSION, sessions: [], records: {}, motifs: {}, paliers: {}, reglages: { decouverte: false, objectifMinutes: 25, modeEspace: false }, avis: [],
  stats: { suite: 0, meilleureSuite: 0 }, succes: {}, seance: null,
});

// Écouteurs des succès débloqués (l'interface affiche une notification discrète).
const ecouteursSucces = new Set();
export function surSucces(fn) {
  ecouteursSucces.add(fn);
  return () => ecouteursSucces.delete(fn);
}

let donnees = vide();
// 0.56.6 : multiplication « × 1 » ouverte avant les combinés et les cascades : ses exercices les écartent
// tant que ces leçons ne sont pas validées (voir curriculum.mulInterdite).
definirExclusMul(() => ({ mixte: !donnees.paliers?.['p5-1']?.valide, cascade: !donnees.paliers?.['p5-4']?.valide }));

/** Date du jour au format AAAA-MM-JJ, en heure locale. */
export function aujourdhui(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Version navigateur (Soroban.html) : pas de copie automatique, tout est dans le navigateur. */
export const versionNavigateur = !(typeof window !== 'undefined' && window.stockage);

const backend = !versionNavigateur
  ? window.stockage
  : {
    lire: async () => {
      const brut = globalThis.localStorage?.getItem(CLE_LOCALE) ?? null; // peut lever : stockage bloqué
      if (brut === null) return null;
      try {
        return JSON.parse(brut);
      } catch {
        // Sauvegarde illisible : on la met de côté (jamais écrasée), puis on repart de zéro.
        const nom = `${CLE_LOCALE}-illisible-${Date.now()}`;
        try { globalThis.localStorage.setItem(nom, brut); } catch { /* quota : tant pis, l'original reste lisible à la main */ }
        return { illisible: nom };
      }
    },
    ecrire: async (d) => { globalThis.localStorage?.setItem(CLE_LOCALE, JSON.stringify(d)); return true; },
  };

/**
 * État du stockage, affiché par l'interface quand il y a un problème :
 *   ok | lecture-seule (sauvegarde d'une version plus récente : on n'écrit RIEN)
 *   | indisponible (le navigateur bloque le stockage) | echec (le dernier enregistrement a échoué)
 */
let etatStockage = { etat: 'ok' };
const ecouteursStockage = new Set();
export const stockage = () => etatStockage;
export function surStockage(fn) {
  ecouteursStockage.add(fn);
  return () => ecouteursStockage.delete(fn);
}
function changerEtat(e) {
  const avant = etatStockage.etat;
  etatStockage = e;
  if (avant !== e.etat || e.etat !== 'ok') ecouteursStockage.forEach((fn) => fn(e));
}

/** Met à jour d'anciennes données vers la version actuelle. */
function migrer(lu) {
  if (lu.version === 1) {
    // La v1 attribuait une erreur à tous les amis d'une colonne fausse : diagnostic faussé.
    lu.motifs = {};
    lu.version = 2;
    lu.avis = [...(lu.avis ?? []), 'Le diagnostic des gestes a été remis à zéro : l\'ancienne version attribuait une erreur à tous les amis d\'une colonne fausse, même ceux qui n\'étaient pas en cause. Vos leçons, révisions et records sont conservés.'];
  }
  return lu;
}

/**
 * Leçons ajoutées après coup (0.21) : déjà validées pour qui a validé la leçon qui les suit
 * (on ne referme pas un parcours déjà fait). Sans révision : ce sont des prérequis.
 */
const LECONS_AJOUTEES = [['p0-2', 'p1-1'], ['p2-0', 'p2-1'], ['p3-0', 'p3-1'], ['p5-e', 'p6-a'], ['p5-e7', 'p5-e'], ['p5-e8', 'p5-e'],
  // 0.54 : marches ajoutées (audit des exercices 0.51)
  ['p4-5a', 'p4-5'], ['p5-3a', 'p5-3'], ['p8-5c', 'p9-3'], ['p8-8c', 'p9-5'], ['p9-t1', 'p9-1'], ['p9-t2', 'p9-1'], ['p9-t3', 'p9-2']];
/**
 * 0.56.2 : la leçon qui précède une leçon ajoutée, sur sa piste (sans les leçons à lire ni les autres
 * leçons ajoutées). Le rattrapage n'a de sens que si elle est validée : la leçon « suivante » peut être
 * sur une autre piste, ouverte en parallèle (1 × 1, p6-a, se fait avant la fin des colonnes ; la
 * valider validait l'endurance p5-e, donc TOUS les gestes, grands amis en soustraction compris).
 */
const NOUVELLES = new Set(LECONS_AJOUTEES.map(([n]) => n));
export function leconAvantAjout(id) {
  const i = SOUS_PALIERS.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const piste = pisteDe(SOUS_PALIERS[i]);
  return SOUS_PALIERS.slice(0, i).filter((s) => pisteDe(s) === piste && s.type !== 'theorie' && !NOUVELLES.has(s.id)).at(-1)?.id ?? null;
}
/**
 * 0.58 (audit 0.57 A1-01) : le rattrapage ne suit plus une leçon d'une AUTRE piste. p5-e (endurance) était
 * « suivie » de p6-a (1 × 1, piste × ÷, ouverte dès les grands amis) : avec p5-5 validée, valider 1 × 1
 * validait encore l'endurance, sans un seul exercice. Une leçon rattrapée à tort et jamais pratiquée se rouvre.
 */
const memePiste = (a, b) => { const x = SOUS_PALIERS.find((s) => s.id === a); const y = SOUS_PALIERS.find((s) => s.id === b); return !!x && !!y && pisteDe(x) === pisteDe(y); };
export function rattraperLecons(d) {
  for (const [nouvelle, suivante] of LECONS_AJOUTEES) {
    const avant = leconAvantAjout(nouvelle);
    const pret = (!avant || !!d.paliers?.[avant]?.valide) && memePiste(nouvelle, suivante);
    const e = d.paliers?.[nouvelle];
    // Réparation : une leçon rattrapée à tort (jamais pratiquée) se rouvre.
    if (!pret && e?.rattrape && !(e.hist?.length) && !e.reps) { e.valide = null; delete e.rattrape; continue; }
    const v = d.paliers?.[suivante]?.valide;
    if (pret && v && !e?.valide) d.paliers[nouvelle] = { reps: 0, justes: 0, hist: [], carte: null, ...e, valide: v, rattrape: true };
  }
  return d;
}

/**
 * 0.48 : forme attendue de chaque partie de la sauvegarde. Une partie au mauvais type (fichier modifié
 * à la main, outil tiers) donnait un écran blanc (« sessions.filter is not a function ») : elle est
 * remise à zéro, le reste est gardé, et l'élève est prévenu.
 */
const FORMES = {
  sessions: 'liste', records: 'dico', motifs: 'dico', paliers: 'dico', reglages: 'dico', avis: 'liste', stats: 'dico', succes: 'dico',
  tables: 'dico', memoTables: 'dico', drills: 'dico', erreursColonnes: 'liste', volume: 'dico', vitesseFamilles: 'dico', feuilles: 'liste',
  rythmes: 'liste', planches: 'liste', lecture: 'liste', testTables: 'dico', verifications: 'liste', colonnesTemps: 'liste', colonnesJournal: 'liste', lievre: 'dico', gestesAnzan: 'dico', mesures: 'liste', erreursOperations: 'dico', correctifs: 'liste', causes: 'liste',
};
/** Dictionnaires de fiches : une fiche à null y est toujours une donnée abîmée. */
const FICHES = ['tables', 'memoTables', 'drills', 'gestesAnzan', 'vitesseFamilles'];
const estDico = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export function reparer(lu) {
  const abimes = [];
  for (const [k, forme] of Object.entries(FORMES)) {
    const v = lu[k];
    if (v === undefined) continue;
    // 0.64 (audit 0.62, B2) : un bloc à null, ou un élément null dans une liste, donnait un écran blanc.
    if (forme === 'liste' ? !Array.isArray(v) : !estDico(v)) { abimes.push(k); delete lu[k]; continue; }
    if (forme === 'liste' && k !== 'sessions') { // les séances sont vérifiées plus bas
      const sains = v.filter((x) => x !== null && x !== undefined);
      if (sains.length < v.length) { abimes.push(k); lu[k] = sains; }
    } else if (FICHES.includes(k)) {
      for (const [c, x] of Object.entries(v)) if (x === null) { delete v[c]; abimes.push(c); }
    }
  }
  // La séance en cours et la séance terminée se recalculent : mal formées, elles s'oublient sans bruit.
  for (const k of ['seance', 'seanceTerminee']) if (lu[k] != null && !estDico(lu[k])) delete lu[k];
  if (typeof lu.version !== 'number') lu.version = VERSION;
  if (Array.isArray(lu.sessions)) {
    const n = lu.sessions.length;
    lu.sessions = lu.sessions.filter((s) => estDico(s) && typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date));
    if (lu.sessions.length < n) abimes.push(`${n - lu.sessions.length} séance${n - lu.sessions.length > 1 ? 's' : ''}`);
  }
  for (const k of ['motifs', 'paliers', 'records']) {
    for (const [c, f] of Object.entries(lu[k] ?? {})) {
      // Un geste au nom inconnu faisait planter l'accueil (0.64).
      if (!estDico(f) || (k === 'motifs' && !/^([+-]\d:(direct|petit|grand|mixte)|cascade[+-])$/.test(c))) { delete lu[k][c]; abimes.push(c); continue; }
      if (f.hist !== undefined && !Array.isArray(f.hist)) { f.hist = []; abimes.push(c); }
      if (f.hist && k !== 'records' && !f.hist.every(estDico)) { f.hist = f.hist.filter(estDico); abimes.push(c); }
      if (f.estime !== undefined && !(Array.isArray(f.estime) && f.estime.every(Number.isFinite))) delete f.estime;
    }
  }
  if (!estDico(lu.stats)) delete lu.stats;
  if (abimes.length) {
    const copie = versionNavigateur ? '' : ' Les copies des jours précédents restent dans le dossier « sauvegardes » de l\'application.';
    lu.avis = [...(Array.isArray(lu.avis) ? lu.avis : []), `Une partie de votre sauvegarde était abîmée (${abimes.slice(0, 4).join(', ')}${abimes.length > 4 ? '…' : ''}) : elle a été remise à zéro, le reste est intact.${copie}`];
  }
  return lu;
}

/** Complète des données lues avec les champs par défaut. */
const completer = (lu) => daterOrs(migrerPaliersDictee(dedoublerVerifications(retimerDirects(corrigerDirects(rattraperLecons({ ...vide(), ...lu, reglages: { ...vide().reglages, ...lu.reglages } }))))));

/**
 * 0.64 (une fois) : la date du premier passage en or de chaque geste (audit 0.62, B4 : le bilan annonçait
 * chaque semaine les mêmes gestes). Ceux qui sont déjà en or : date inconnue, jamais annoncés.
 */
export function daterOrs(d) {
  if ((d.correctifs ?? []).includes('or-0.64')) return d;
  for (const f of Object.values(d.motifs ?? {})) if (!f.orLe && evaluer(f.hist ?? []).index >= 3) f.orLe = 'avant';
  d.correctifs = [...(d.correctifs ?? []), 'or-0.64'];
  return d;
}

/**
 * 0.46 (une fois) : le temps des gestes directs était celui de toutes leurs colonnes, ralenties par
 * les amis qui s'y trouvaient (directs en argent, petits amis en or ; « réveil · +1 direct »). Leur
 * historique reprend leurs mesures SEULS (colonnes de gestes directs) ; leurs semaines, faussées, repartent.
 */
export function corrigerDirects(d) {
  if ((d.correctifs ?? []).includes('directs-0.46')) return d;
  for (const [cle, f] of Object.entries(d.motifs ?? {})) {
    if (!cle.endsWith(':direct')) continue;
    const iso = [...(f.isole ?? [])];
    if (iso.length >= 10) {
      // Les plus récents d'abord : chaque essai juste reçoit une mesure seule, les autres plus de temps.
      for (let i = (f.hist ?? []).length - 1; i >= 0; i--) {
        const x = f.hist[i];
        if (x.ok) x.t = iso.length ? iso.pop() : null;
      }
    }
    delete f.sem;
    delete f.semF;
  }
  d.correctifs = [...(d.correctifs ?? []), 'directs-0.46'];
  return d;
}

/**
 * 0.48 : depuis la 0.46, un geste direct mêlé à des amis n'a plus de temps ; ses mesures (colonnes de
 * directs seuls, gardées dans f.isole) avaient été chassées de l'historique : bronze sur des milliers
 * d'essais justes. On les remet sur les plus ANCIENS essais justes sans temps (la justesse récente ne
 * change pas), une seule fois.
 */
export function retimerDirects(d) {
  if ((d.correctifs ?? []).includes('directs-0.48')) return d;
  for (const [cle, f] of Object.entries(d.motifs ?? {})) {
    if (!cle.endsWith(':direct') || !f.hist?.length) continue;
    const iso = [...(f.isole ?? [])];
    if (f.hist.filter((h) => h.ok && h.t != null).length >= 8) continue;
    for (const x of f.hist) {
      if (!iso.length) break;
      if (x.ok && x.t == null) x.t = iso.shift();
    }
  }
  d.correctifs = [...(d.correctifs ?? []), 'directs-0.48'];
  return d;
}

/**
 * 0.50 (une fois) : en 0.49, la séance de vérification pouvait s'enregistrer deux fois (bouton « Terminer
 * la relecture » encore actif après la fin du chrono) : bilans identiques et deux séances « minaoshi » du
 * même jour au même score. On garde le premier de chaque.
 */
/**
 * 0.52 : les paliers de dictée ont été redécoupés (jamais plus de nombres et plus vite d'un même pas) ;
 * le palier gardé est ramené à son équivalent, une fois.
 */
export function migrerPaliersDictee(d) {
  const c = d.correctifs ?? [];
  const r = d.reglages ?? {};
  if (!c.includes('dictee-0.52')) {
    if (Number.isInteger(r.palierDictee)) r.palierDictee = palierMigre(PALIERS_DICTEE_051[r.palierDictee], PALIERS_DICTEE);
    if (Number.isInteger(r.palierDicteeSoroban)) r.palierDicteeSoroban = palierMigre(PALIERS_DICTEE_SOROBAN_051[r.palierDicteeSoroban], PALIERS_DICTEE_SOROBAN);
    d.correctifs = [...c, 'dictee-0.52', 'dictee-0.62'];
    return d;
  }
  // 0.62 : palier de 8 nombres ajouté sur soroban : le palier gardé garde le même contenu.
  if (!c.includes('dictee-0.62')) {
    if (Number.isInteger(r.palierDicteeSoroban)) r.palierDicteeSoroban = palierMigre(PALIERS_DICTEE_SOROBAN_052[r.palierDicteeSoroban], PALIERS_DICTEE_SOROBAN);
    d.correctifs = [...c, 'dictee-0.62'];
  }
  return d;
}

export function dedoublerVerifications(d) {
  if ((d.correctifs ?? []).includes('verif-0.50')) return d;
  const vus = new Set();
  const doublons = [];
  d.verifications = (d.verifications ?? []).filter((v) => { const k = JSON.stringify(v); if (vus.has(k)) { doublons.push(v); return false; } vus.add(k); return true; });
  for (const v of doublons) {
    const memes = (d.sessions ?? []).filter((s) => s.module === 'minaoshi' && s.date === v.date);
    const cle = (s) => `${s.total}|${s.justes}`;
    const second = memes.find((s, i) => memes.findIndex((x) => cle(x) === cle(s)) < i);
    if (second) d.sessions.splice(d.sessions.indexOf(second), 1);
  }
  d.correctifs = [...(d.correctifs ?? []), 'verif-0.50'];
  return d;
}

/**
 * Marches ajoutées APRÈS coup devant une leçon (« 2 × 1 : sans retenue » devant « 2 chiffres × 1
 * chiffre ») : si la leçon d'arrivée est déjà validée, ses marches le sont aussi, à la même date.
 * Un élève avancé ne se retrouve pas renvoyé en arrière, ni bloqué pour la leçon suivante.
 */
export function heriterMarches(d) {
  for (const sp of SOUS_PALIERS) {
    const cible = sp.marcheDe && d.paliers?.[sp.marcheDe]?.valide;
    if (cible && !d.paliers[sp.id]?.valide) d.paliers[sp.id] = { reps: 0, hist: [], ...(d.paliers[sp.id] ?? {}), valide: cible, herite: true };
  }
  return d;
}

/** 0.64 : la sauvegarde n'a pas pu être lue au démarrage (l'application propose alors l'écran de secours). */
let perdue = false;
export const sauvegardePerdue = () => perdue;
/** 0.64 : les copies automatiques des jours précédents (application seulement) : dates, de la plus récente. */
export const copiesDuJour = async () => { try { return await globalThis.stockage?.copies?.() ?? []; } catch { return []; } };
/** Revient à la copie automatique d'un jour. */
export async function restaurerCopie(jour) {
  const texte = await globalThis.stockage?.copie?.(jour);
  if (!texte) throw new Error('Cette copie est introuvable.');
  await importerDonnees(texte, 'remplacer');
}

/**
 * À appeler une fois au démarrage. Ne lève jamais : en cas de problème, l'état du stockage
 * (stockage()) le dit, et rien n'est écrasé.
 */
export async function chargerProgression() {
  let lu;
  try {
    lu = await backend.lire();
  } catch {
    donnees = vide();
    changerEtat({ etat: 'indisponible' });
    return donnees;
  }
  if (lu?.illisible) {
    perdue = true;
    donnees = vide();
    donnees.avis.push(`Votre sauvegarde était illisible (fichier abîmé). Elle a été mise de côté sans être effacée (${lu.illisible}) ; l'application repart de zéro. Si vous avez un export récent, importez-le dans Progression → Sauvegarde.`);
    lu = null;
  } else if (lu && !estDico(lu)) {
    // 0.48 : un fichier lisible mais qui n'est pas une sauvegarde (un nombre, une liste…).
    donnees = vide();
    perdue = true;
    donnees.avis.push('Le fichier de sauvegarde ne contenait pas une progression : l\'application repart de zéro. Si vous avez un export récent, importez-le dans Progression → Sauvegarde.');
    lu = null;
  } else if (lu && typeof lu.version === 'number' && lu.version > VERSION) {
    // Sauvegarde faite par une version plus récente : surtout ne rien écraser.
    donnees = vide();
    changerEtat({ etat: 'lecture-seule', brut: lu });
    return donnees;
  } else if (lu && reparer(lu).version < VERSION) {
    donnees = completer(migrer(lu));
  } else if (lu) {
    donnees = completer(lu);
  } else {
    donnees = vide();
  }
  // Ancienne copie de l'application ouverte sur des données déjà utilisées par une plus récente.
  if (comparerVersions(donnees.appli, VERSION_APPLI) > 0) {
    changerEtat({ etat: 'ancienne-copie', appli: donnees.appli });
  }
  heriterMarches(donnees);
  const nettoyes = corrigerDrills(donnees) + compacterSessions(donnees, aujourdhui());
  appliquerEchelle(troisiemeKyuReussi(donnees));
  // Succès déjà mérités avant leur apparition : datés aujourd'hui, sans notification.
  for (const id of succesObtenus(donnees, aujourdhui())) donnees.succes[id] ??= aujourdhui();
  if ((lu && lu.version < VERSION) || nettoyes) await sauver();
  return donnees;
}

/**
 * 0.41 : l'historique des séances ne grossit plus sans fin. Au-delà de 180 jours, les séances d'un
 * même jour, module et mode sont fusionnées en une seule (total, justes, durée). Les drills, examens
 * et épreuves restent entiers (les records et les validations s'y appuient). Renvoie le nombre de
 * séances retirées.
 */
export const JOURS_SESSIONS_DETAILLEES = 180;
export function compacterSessions(d, date) {
  const limite = new Date(new Date(`${date}T12:00`).getTime() - JOURS_SESSIONS_DETAILLEES * 86400000).toISOString().slice(0, 10);
  const garder = ['drills', 'examen', 'epreuves'];
  const anciennes = d.sessions.filter((x) => x.date < limite && !garder.includes(x.module) && !x.agrege);
  if (anciennes.length < 2) return 0;
  const groupes = new Map();
  for (const x of anciennes) {
    const cle = `${x.date}|${x.module}|${x.mode ?? ''}`;
    const g = groupes.get(cle) ?? { date: x.date, horodatage: x.horodatage, module: x.module, mode: x.mode, total: 0, justes: 0, dureeMs: 0, agrege: 0 };
    g.total += x.total ?? 0; g.justes += x.justes ?? 0; g.dureeMs += Math.round(x.dureeMs ?? 0); g.agrege += 1;
    groupes.set(cle, g);
  }
  const avant = d.sessions.length;
  const ensemble = new Set(anciennes);
  d.sessions = [...[...groupes.values()], ...d.sessions.filter((x) => !ensemble.has(x))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.horodatage ?? 0) - (b.horodatage ?? 0)));
  return avant - d.sessions.length;
}

/** Faux records des drills (0.40, voir core/drills.correctionsDrills) : appliqués aux données. */
export function corrigerDrills(d) {
  const c = correctionsDrills(d);
  let n = 0;
  for (const [cle, r] of Object.entries(c.records)) { if (r) d.records[cle] = r; else delete d.records[cle]; n += 1; }
  for (const [id, v] of Object.entries(c.validations)) {
    d.drills ??= {};
    const e = (d.drills[id] ??= { validations: 0 });
    e.validations = v;
    if (v < 2) delete e.valide;
    else e.valide ??= aujourdhui();
    n += 1;
  }
  return n;
}

/** Supprimer un record (bouton des drills, 0.40). */
export async function supprimerRecord(cle) {
  delete donnees.records[cle];
  await sauver();
}

// Écouteurs « les données ont changé » (ex. la barre de séance se met à jour après un exercice).
const ecouteursChangement = new Set();
export function surChangement(fn) {
  ecouteursChangement.add(fn);
  return () => ecouteursChangement.delete(fn);
}

/** Le 3e kyū (ou plus haut) est-il réussi, en épreuve ou en examen blanc ? L'échelle monte alors d'un cran. */
export const troisiemeKyuReussi = (d) => Object.entries(d.records ?? {}).some(([k, r]) => r?.reussi && /^(epreuve|zenkoren)-(3|2|1|j2|j1)$|^blanc-[a-z]+-(3|2|1)$/.test(k));

export const ANNONCE_ECHELLE = 'Bravo pour le 3e kyū ! Les médailles montent d\'un cran : l\'ancien platine devient l\'or, et le nouveau platine, c\'est l\'allure du 1er kyū avec un peu de marge. Certaines médailles reculent donc d\'une couleur : vous n\'avez rien perdu, c\'est la barre qui a monté. Pour tenir le 1er kyū, visez maintenant le platine.';

async function sauver() {
  appliquerEchelle(troisiemeKyuReussi(donnees));
  // Bascule de l'échelle : annoncée une fois (avant, les médailles reculaient sans explication).
  if (troisiemeKyuReussi(donnees) && !donnees.echelleAnnoncee) {
    donnees.echelleAnnoncee = aujourdhui();
    (donnees.avis ??= []).push(ANNONCE_ECHELLE);
  }
  if (etatStockage.etat === 'lecture-seule') return;
  // Nouveaux succès ? On les date, puis on prévient l'interface.
  const nouveaux = succesObtenus(donnees, aujourdhui()).filter((id) => !donnees.succes[id]);
  for (const id of nouveaux) donnees.succes[id] = aujourdhui();
  // Version la plus récente qui a écrit ces données (jamais redescendue).
  if (comparerVersions(donnees.appli, VERSION_APPLI) < 0) donnees.appli = VERSION_APPLI;
  try {
    const ok = await backend.ecrire(donnees);
    if (ok === false) throw new Error('écriture refusée');
    if (etatStockage.etat === 'echec' || etatStockage.etat === 'indisponible') changerEtat({ etat: 'ok' });
  } catch (e) {
    changerEtat({ etat: 'echec', message: e?.message ?? String(e) });
  }
  for (const id of nouveaux) ecouteursSucces.forEach((fn) => fn(SUCCES.find((x) => x.id === id)));
  ecouteursChangement.forEach((fn) => fn());
}

/**
 * Un autre onglet a enregistré (version navigateur) : on reprend ses données, pour ne pas
 * les écraser au prochain enregistrement.
 */
export function rechargerDepuis(texte) {
  try {
    const lu = JSON.parse(texte);
    if (lu && lu.version === VERSION) donnees = heriterMarches(completer(lu));
    return true;
  } catch {
    return false;
  }
}
export const CLE_STOCKAGE = CLE_LOCALE;

/** Efface TOUTE la progression (après double confirmation dans l'interface). */
export async function toutEffacer() {
  donnees = vide();
  await sauver();
}

/** Note la date du dernier export (rappel d'export dans la version navigateur). */
export async function noterExport() {
  donnees.dernierExport = aujourdhui();
  await sauver();
}

export function progression() {
  return donnees;
}

/** Messages à montrer une seule fois (puis effacés). */
export async function prendreAvis() {
  const a = donnees.avis ?? [];
  if (a.length) { donnees.avis = []; await sauver(); }
  return a;
}

// ------------------------------------------------------------------ séances et records

export async function enregistrerSession(s) {
  // 0.41 : durées arrondies à la milliseconde (avant : 2759.100000023842, 12 décimales inutiles).
  const x = Number.isFinite(s.dureeMs) ? { ...s, dureeMs: Math.round(s.dureeMs) } : s;
  donnees.sessions.push({ date: aujourdhui(), horodatage: Date.now(), ...x });
  await sauver();
}

/** Enregistre un temps si c'est un record (plus court = mieux) ; renvoie true si nouveau record. */
export async function proposerRecord(cle, dureeMs) {
  const actuel = donnees.records[cle];
  if (actuel && actuel.dureeMs <= dureeMs) return false;
  donnees.records[cle] = { dureeMs: Math.round(dureeMs), date: aujourdhui() };
  await sauver();
  return true;
}

/** Enregistre un score si c'est le meilleur (plus haut = mieux) ; renvoie true si nouveau record. */
export async function proposerMeilleurScore(cle, points, extra = {}) {
  const actuel = donnees.records[cle];
  // 0.64.1 : un examen réussi remplace un raté, même avec moins de justes (le sujet a pu raccourcir).
  if (actuel && actuel.points >= points && !(extra.reussi && actuel.reussi === false)) return false;
  donnees.records[cle] = { points, date: aujourdhui(), ...extra };
  await sauver();
  return true;
}

/** Statistiques agrégées, par module et par jour. */
export function statistiques() {
  const parModule = {};
  const parJour = {};
  for (const s of donnees.sessions) {
    for (const [cle, table] of [[s.module, parModule], [s.date, parJour]]) {
      const t = (table[cle] ??= { sessions: 0, total: 0, justes: 0, dureeMs: 0 });
      t.sessions += 1;
      t.total += s.total;
      t.justes += s.justes;
      t.dureeMs += s.dureeMs;
    }
  }
  return { parModule, parJour };
}

// ------------------------------------------------------------------ gestes (motifs)

const fiche = (c) => (donnees.motifs[c] ??= { essais: 0, erreurs: 0, dette: 0, hist: [] });
/** 0.64 : parts d'erreur de la dernière colonne fausse (corrigées si l'élève désigne la ligne). */
let dernieresParts = null;
// Seulement pour les gestes déjà pratiqués : une colonne fausse ne crée pas de fiche.
const noterParts = (parts) => { for (const [c, x] of Object.entries(parts)) if (donnees.motifs[c]) ajouterPart((donnees.motifs[c].estime ??= []), x); };

/** 0.64 : cause d'une erreur, dite par l'élève (facultatif, voir ui/serie.js) : les 200 dernières. */
export const CAUSES = { lu: 'nombre mal lu', geste: 'mauvais geste', retenue: 'retenue oubliée', tape: 'résultat mal tapé' };
export async function noterCause(cause) {
  if (!CAUSES[cause]) return;
  const l = (donnees.causes ??= []);
  l.push({ date: aujourdhui(), cause });
  if (l.length > 200) l.shift();
  await sauver();
}

/**
 * Enregistre les gestes d'un exercice.
 * @param {string[]} reussis  occurrences réussies (un même motif peut apparaître plusieurs fois)
 * @param {string[]} rates    motifs RÉELLEMENT mis en cause (localisés), une fois chacun
 * @param {number} t          secondes par unité de l'exercice (vitesse)
 */
/** Fenêtre (jours) dans laquelle deux erreurs probables sur un même geste le confirment. */
export const FENETRE_SOUPCON = 10;

/**
 * Note les gestes d'un exercice.
 *  - reussis : chaque geste est crédité d'un essai juste ;
 *  - rates   : gestes accusés. Par défaut c'est une DÉDUCTION (l'écart du résultat) : elle n'est
 *    d'abord qu'un « soupçon » daté, sans effet sur le niveau ; un 2e soupçon sur le même geste
 *    dans les 10 jours la confirme. Avec { confirme: true } (l'élève a désigné la ligne fautive
 *    avec les sous-totaux), l'erreur compte tout de suite.
 * @returns {Array<{cle, statut: 'soupcon'|'confirme'}>}
 */
/**
 * Gestes en anzan : on ne sait pas QUEL geste a lâché (il n'y a que le total), mais sur assez de
 * colonnes, un geste présent dans les colonnes ratées bien plus souvent que les autres se
 * détache. Compteurs séparés de ceux du soroban : { essais, erreurs } par geste, 60 derniers.
 */
export async function noterGestesAnzan(gestes, juste) {
  const t = (donnees.gestesAnzan ??= {});
  for (const c of new Set(gestes ?? [])) {
    const f = (t[c] ??= { hist: [] });
    f.n = (f.n ?? f.hist.length) + 1;
    f.hist.push(juste ? 1 : 0);
    if (f.hist.length > 60) f.hist.shift();
  }
  await sauver();
}

/**
 * Gestes qui lâchent en anzan : au moins 12 colonnes, et un taux d'erreur au moins 1,5 fois la
 * moyenne (et 15 % au moins). Le plus fragile d'abord.
 * @returns {Array<{ cle, taux, essais, moyenne }>}
 */
export function gestesAnzanFaibles(d, n = 3) {
  const t = Object.entries(d.gestesAnzan ?? {}).map(([cle, f]) => ({ cle, essais: f.hist.length, taux: f.hist.filter((x) => !x).length / Math.max(1, f.hist.length) }));
  const mesures = t.filter((x) => x.essais >= 12);
  if (!mesures.length) return [];
  const moyenne = mesures.reduce((s, x) => s + x.taux * x.essais, 0) / mesures.reduce((s, x) => s + x.essais, 0);
  return mesures.filter((x) => x.taux >= Math.max(0.15, 1.5 * moyenne) && !x.cle.endsWith(':direct')).sort((a, b) => b.taux - a.taux).slice(0, n).map((x) => ({ ...x, moyenne }));
}

/**
 * 0.66 : le journal des colonnes (core/journal.js) : chaque colonne faite, son temps et la réponse tapée.
 * @param {string} src  'planche', 'feuille', 'examen', 'serie', 'marathon' ou 'lievre'
 * @param {Array<{ ex: object, reponse: number|null, ms: number }>} colonnes  (et les options d'une entrée)
 */
export async function noterColonnes(src, colonnes) {
  const l = (donnees.colonnesJournal ??= []);
  let n = 0;
  for (const { ex, reponse, ms, ...o } of colonnes) {
    if (!journalisable(ex)) continue;
    const options = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== false).map(([k, v]) => [k, v === true ? 1 : typeof v === 'number' && k !== 'c' ? Math.round(v) : v]));
    l.push({ horodatage: Date.now(), date: aujourdhui(), src, l: texteLignes(ex.lignes), r: reponse ?? null, ms: Math.round(ms ?? 0), ...options });
    n += 1;
  }
  if (!n) return;
  if (l.length > JOURNAL_MAX) l.splice(0, l.length - JOURNAL_MAX);
  await sauver();
}

/**
 * @param {string[]} reussis  gestes d'une colonne juste
 * @param {string[]} rates  gestes accusés par la localisation de l'erreur
 * @param {object} [o]  colonne : tous les gestes d'une colonne FAUSSE (0.48 : sans erreur localisée,
 *   le ou les gestes les plus durs reçoivent une erreur probable, partagée entre eux) ;
 *   retirerProbables : erreurs probables de la même colonne à annuler (l'élève a désigné la ligne)
 */
export async function noterGestes(reussis, rates, t, { confirme = false, format = null, horsReference = false, colonne = null, retirerProbables = [], unites = null, corrige = false } = {}) {
  // 0.64 : justesse estimée (core/justesse.js) : toute colonne compte, même si l'erreur n'est pas située.
  // corrige : l'élève précise la dernière colonne fausse (ligne désignée, ou aucun geste en cause).
  if (corrige) {
    if (dernieresParts) {
      for (const c of Object.keys(dernieresParts)) donnees.motifs[c]?.estime?.pop();
      noterParts(partsColonne({ juste: !rates.length, gestes: Object.keys(dernieresParts), situes: rates }));
    }
    dernieresParts = null;
  } else if (reussis.length || colonne?.length) {
    const parts = partsColonne({ juste: reussis.length > 0, gestes: reussis.length ? reussis : colonne, situes: rates });
    noterParts(parts);
    dernieresParts = reussis.length ? null : parts;
  } else dernieresParts = null;
  // 0.50 : colonne juste et chronométrée, au format de référence : pour estimer le coût de chaque famille.
  if (reussis.length && t != null && unites && !horsReference) ajouterColonne((donnees.colonnesTemps ??= []), resumerColonne(reussis, unites, t * unites));
  // Vitesse « isolée » : mesurée dans une colonne où le geste n'a pour voisins que des gestes de
  // sa famille (colonne de gestes directs seuls, ou colonne dont tous les amis sont de la même
  // famille). Sert à vérifier une vitesse incohérente (voir parcours.verificationVitesse).
  const familleDe = (c) => (c.startsWith('cascade') ? 'cascade' : c.split(':')[1]);
  const amis = new Set(reussis.map(familleDe).filter((f) => f !== 'direct'));
  const familleColonne = amis.size === 0 ? 'direct' : amis.size === 1 ? [...amis][0] : null;
  if (t != null && reussis.length && familleColonne) {
    const v = ((donnees.vitesseFamilles ??= {})[familleColonne] ??= []);
    v.push(Math.round(t * 100) / 100);
    if (v.length > 40) v.shift();
  }
  // 0.46 : le temps d'une colonne n'est celui que de son geste le PLUS DIFFICILE (direct < petit ami
  // < grand ami < combiné < cascade) : un geste direct entouré de grands amis n'est pas lent, c'est la
  // colonne qui l'est. Pour les autres, la colonne compte pour la justesse seulement.
  const rang = (c) => ['direct', 'petit', 'grand', 'mixte', 'cascade'].indexOf(familleDe(c));
  const rangMax = Math.max(-1, ...reussis.map(rang), ...rates.map(rang));
  for (const c of reussis) {
    const f = fiche(c);
    const tc = rang(c) < rangMax ? null : t;
    f.essais += 1;
    f.dette = Math.max(0, f.dette - 0.5);
    if (f.probables) f.probables = Math.max(0, Math.round((f.probables - DECROISSANCE_PROBABLE) * 100) / 100);
    // 0.40 : hors du format de référence d'une leçon (phases), la colonne compte pour la justesse du
    // geste et pour sa mesure par format, mais son temps n'entre pas dans l'historique (médaille,
    // geste du bloc, cadence du lièvre).
    ajouterEssai(f.hist, true, horsReference ? null : tc);
    ajouterSemaine(f, tc, aujourdhui(), format, horsReference);
    if (t != null && familleColonne === familleDe(c)) {
      (f.isole ??= []).push(Math.round(t * 100) / 100);
      if (f.isole.length > 40) f.isole.shift();
    }
  }
  // 0.64 : premier passage en or, daté une fois pour toutes.
  for (const c of new Set(reussis)) {
    const f = fiche(c);
    if (!f.orLe && evaluer(f.hist).index >= 3) f.orLe = aujourdhui();
  }
  const bilan = [];
  const limite = ajouterJours(aujourdhui(), -FENETRE_SOUPCON);
  for (const c of new Set(rates)) {
    const f = fiche(c);
    f.soupcons = (f.soupcons ?? []).filter((x) => x > limite);
    if (!confirme && !f.soupcons.length) {
      f.soupcons.push(aujourdhui());
      // 0.48 : un premier soupçon est déjà une erreur probable (ciblage), avant d'être confirmé.
      f.probables = (f.probables ?? 0) + 1;
      bilan.push({ cle: c, statut: 'soupcon' });
      continue;
    }
    f.soupcons = [];
    f.essais += 1;
    f.erreurs += 1;
    f.dette += 1;
    ajouterEssai(f.hist, false, t);
    bilan.push({ cle: c, statut: 'confirme' });
  }
  // 0.48 : colonne fausse dont l'erreur n'est pas localisable (le cas le plus courant) : avant, rien
  // n'était noté, et les gestes affichaient 100 % de justesse chez un élève qui ratait pourtant des
  // colonnes. Le suspect : le geste le plus dur de la colonne.
  if (!reussis.length && !rates.length && colonne?.length) {
    const r = Math.max(...colonne.map(rang));
    const suspects = [...new Set(colonne.filter((c) => rang(c) === r))];
    for (const c of suspects) {
      const f = fiche(c);
      f.probables = Math.round(((f.probables ?? 0) + 1 / suspects.length) * 100) / 100;
      bilan.push({ cle: c, statut: 'probable', part: 1 / suspects.length });
    }
  }
  for (const p of retirerProbables) {
    const f = donnees.motifs[p.cle];
    if (f?.probables) f.probables = Math.max(0, Math.round((f.probables - p.part) * 100) / 100);
  }
  await sauver();
  return bilan;
}

/** Motifs actuellement en difficulté (erreurs avérées récentes), du plus problématique au moins. */
export function motifsEnDifficulte() {
  return Object.entries(donnees.motifs)
    .filter(([, f]) => detteEffective(f) > SEUIL_DIFFICULTE)
    .sort(([, a], [, b]) => detteEffective(b) - detteEffective(a))
    .map(([cle, f]) => ({ cle, ...f }));
}

export const evaluerMotif = (cle) => evaluer(donnees.motifs[cle]?.hist ?? [], 'addsub');

/**
 * Poids de tirage des leçons d'anzan (0.38) : le même équilibrage, mais sur les gestes mesurés
 * EN ANZAN (avant, il lisait les gestes du soroban, si bien que « +1 grand ami » ne sortait
 * presque jamais dans les chaînes). Un geste raté 3 fois sur ses 12 dernières chaînes est tiré
 * deux fois plus.
 */
export function poidsAnzan(cibles = []) {
  const t = donnees.gestesAnzan ?? {};
  return poidsEquilibre(cibles, (c) => {
    const f = t[c];
    if (!f) return undefined;
    const ko = f.hist.slice(-12).filter((x) => !x).length;
    return { essais: f.n ?? f.hist.length, dette: ko >= 3 ? 3 : 0 };
  }, 2);
}

/** Poids de tirage : équilibrage des fréquences + remédiation des motifs en difficulté. */
export function poidsAdaptatifs(cibles = []) {
  return poidsEquilibre(cibles, (c) => donnees.motifs[c], SEUIL_DIFFICULTE);
}

// ------------------------------------------------------------------ paliers et révisions

const palier = (id) => (donnees.paliers[id] ??= { reps: 0, justes: 0, valide: null, carte: null, hist: [] });

export function etatPalier(id) {
  return donnees.paliers[id] ?? { reps: 0, justes: 0, valide: null, carte: null, hist: [] };
}

/** Réponse à la question de doigté (mémorisée pour ne la poser qu'au premier mini-test). */
export async function noterDoigte(id, cle, oui) {
  palier(id).doigte = { date: aujourdhui(), cle, oui };
  await sauver();
}

/** Leçon rouverte (validée par le test de positionnement, première révision ratée). */
export async function rouvrirPalier(id) {
  const e = palier(id);
  Object.assign(e, { valide: null, carte: null, parTest: false, rouverte: aujourdhui() });
  // L'entraînement est déjà « fait » : le mini-test suffit pour la revalider.
  const sp = SOUS_PALIERS.find((x) => x.id === id);
  if (sp) e.reps = Math.max(e.reps ?? 0, sp.repetitions);
  await sauver();
}

/**
 * Test de positionnement réussi sur un palier : les leçons sont validées « par le test »,
 * avec une première révision à J+3 qui confirme ou rouvre la leçon.
 */
export async function validerParTest(ids) {
  const j = aujourdhui();
  let nouvelles = 0;
  for (const id of ids) {
    const e = palier(id);
    if (e.valide) continue;
    nouvelles += 1;
    const sp = SOUS_PALIERS.find((x) => x.id === id);
    e.valide = j;
    // Leçons à lire et prérequis (lecture, paires) : validées sans révision.
    if (sp?.type === 'theorie' || sp?.sansRevision) continue;
    e.parTest = true;
    e.carte = { boite: 2, echeance: ajouterJours(j, 3) };
  }
  const avant = donnees.positionnement?.date === j ? donnees.positionnement.lecons : 0;
  donnees.positionnement = { date: j, lecons: avant + nouvelles };
  await sauver();
}

/**
 * Leçons acquises PAR ÉQUIVALENCE (un kyū réussi vaut un test de niveau, voir
 * examen.leconsParEquivalence) : validées sans niveau mesuré ; leurs révisions sont étalées sur
 * un mois, pour ne pas toutes tomber le même jour.
 * @returns {number} nombre de leçons validées
 */
export async function validerParEquivalence(ids) {
  const j = aujourdhui();
  let n = 0;
  for (const id of ids) {
    const e = palier(id);
    if (e.valide) continue;
    const sp = SOUS_PALIERS.find((x) => x.id === id);
    e.valide = j;
    e.parEquivalence = true;
    if (sp) e.reps = Math.max(e.reps ?? 0, sp.repetitions ?? 0);
    if (!(sp?.type === 'theorie' || sp?.sansRevision)) e.carte = { boite: 3, echeance: ajouterJours(j, 7 + (n % 24)) };
    n += 1;
  }
  if (n) {
    (donnees.avis ??= []).push(`Votre grade vaut un test de niveau : ${n} leçon${n > 1 ? 's' : ''} du parcours ${n > 1 ? 'sont validées' : 'est validée'} par équivalence. Le parcours reprend après elles ; leurs révisions arriveront peu à peu.`);
    await sauver();
  }
  return n;
}

/** Étape « Reconnaître » d'une leçon réussie (9 sur 10). */
export async function noterReconnu(id) {
  palier(id).reconnu = aujourdhui();
  await sauver();
}

// 0.42 : même calcul que curriculum.evaluerLecon (justesse par chiffre, vitesse du grade préparé).
export const evaluerPalier = (id, famille) => { const sp = SOUS_PALIERS.find((s) => s.id === id); return sp && familleLecon(sp) === famille ? evaluerLecon(etatPalier(id).hist ?? [], sp) : evaluer(etatPalier(id).hist ?? [], famille, { chiffres: chiffresColonne(sp) }); };

/**
 * 0.40.18 : les calculs d'une révision comptent dans l'historique de la leçon (sa médaille suit le
 * niveau du moment ; avant, elle restait figée sur l'entraînement fait à l'apprentissage).
 * @param {Array<{juste:boolean, t:number}>} essais  temps par unité (chiffre, produit…)
 */
export async function noterEssaisLecon(id, essais) {
  const e = palier(id);
  e.hist ??= [];
  for (const x of essais) if (Number.isFinite(x.t)) ajouterEssai(e.hist, !!x.juste, x.t);
  await sauver();
}

export async function compterRepetition(id, juste, t, format = null) {
  const e = palier(id);
  e.reps += 1;
  if (juste) e.justes += 1;
  e.hist ??= [];
  if (t !== undefined) ajouterEssai(e.hist, juste, t);
  if (t !== undefined && juste) ajouterSemaine(e, t, aujourdhui(), format);
  await sauver();
}

/** Longueur de chaîne d'anzan atteinte dans une leçon (reprise à la prochaine séance). */
/** Durée d'affichage de la photo du soroban (secondes) atteinte dans une leçon « photo ». */
export async function memoriserDureePhoto(id, s) {
  const e = palier(id);
  if (e.dureePhoto === s) return;
  e.dureePhoto = s;
  await sauver();
}

/**
 * 0.43 : flash ratés à reprendre plus tard (les 20 derniers) : les nombres, la vitesse, la date. Un
 * flash rejoué juste sort de la liste.
 */
export const FLASH_RATES_MAX = 20;
export const flashRates = () => donnees.flashRates ?? [];
export async function noterFlashRate(q) {
  donnees.flashRates = [...flashRates(), { id: `${Date.now().toString(36)}${Math.floor(alea() * 1e4)}`, date: aujourdhui(), ...q }].slice(-FLASH_RATES_MAX);
  await sauver();
}
export async function retirerFlashRate(id) {
  const avant = flashRates().length;
  donnees.flashRates = flashRates().filter((x) => x.id !== id);
  if (donnees.flashRates.length !== avant) await sauver();
}

/** 0.42.1 : mini-test raté (voir parcours.leconBloquee). */
export async function noterEchecTest(id, essai = null, remediation = null) {
  const e = palier(id);
  e.echecsTest = (e.echecsTest ?? 0) + 1;
  // 0.49 : échecs de JUSTESSE comptés à part (repli : remédiation, dette de justesse, core/remediation.js).
  if (essai && essai.justesOk === false) e.echecsJustesse = (e.echecsJustesse ?? 0) + 1;
  if (remediation) e.remediation = remediation;
  // 0.43 : les 5 derniers essais ratés (temps médian, seuil) pour montrer la tendance.
  if (essai) { e.essaisTest = [...(e.essaisTest ?? []), { date: aujourdhui(), temps: essai.temps ?? null, seuil: essai.seuil ?? null, lent: !!essai.lent }].slice(-5); }
  await sauver();
}

/** 0.42 : jour où le mode précision a servi sur une leçon (3 au plus, voir minitest.modePrecision). */
export async function noterPrecision(id, date) {
  const e = palier(id);
  e.precision ??= [];
  if (e.precision.includes(date)) return;
  e.precision.push(date);
  await sauver();
}

/** 0.44 : allure de lecture à voix haute atteinte sur une leçon (s par chiffre), reprise la fois suivante. */
export async function memoriserAllureVoix(id, spc) {
  const e = palier(id);
  if (e.allureVoix === spc) return;
  e.allureVoix = spc;
  await sauver();
}

/** 0.59 : un calcul d'anzan fait à la longueur complète (celle du mini-test) : compté pour l'ouvrir. */
export async function noterChaineComplete(id) {
  const e = palier(id);
  e.complete = (e.complete ?? 0) + 1;
  await sauver();
}

export async function memoriserChaine(id, lignes) {
  const e = palier(id);
  if (e.chaine === lignes) return;
  e.chaine = lignes;
  await sauver();
}

/**
 * Coupe-file de maîtrise : au moins 14 des 15 premiers exercices d'une leçon justes, et rapides
 * (temps médian ≤ seuil « Acquis confirmé ») ouvrent le mini-test sans attendre le volume prévu.
 * @returns {boolean} true si le coupe-file vient d'être accordé
 */
export const COUPE_FILE_JUSTES = 14;
export async function verifierCoupeFile(id, repetitions, famille) {
  const e = donnees.paliers[id];
  if (!e || e.coupeFile || e.valide || e.reps >= repetitions || (e.hist?.length ?? 0) < 15) return false;
  // 0.40.4 : 14 justes sur 15 suffisent (une faute de frappe isolée ne fait plus perdre le
  // coupe-file) ; médiane des temps à l'allure de l'or.
  const quinze = e.hist.slice(0, 15);
  const t = quinze.map((x) => x.t).sort((a, b) => a - b)[7];
  const seuil = NIVEAUX.find((n) => n.id === 'confirme').temps[famille];
  if (quinze.filter((x) => x.ok).length < COUPE_FILE_JUSTES || t > seuil) return false;
  e.coupeFile = aujourdhui();
  await sauver();
  return true;
}

/** Mini-test réussi : sous-palier validé, carte de révision créée (J+1) sauf leçon de lecture. */
/**
 * Mini-test en séries (0.38) : une série faite. Les séries commencées avant hier sont oubliées.
 * @returns {object[]} les séries valables, celle-ci comprise
 */
/**
 * Mini-test en séries : TOUT le test est planifié au départ (équilibré sur ses N calculs, comme
 * d'un seul bloc), puis découpé en séries (0.38.2). Avant, chaque série était tirée seule : la
 * révision générale (54 gestes) en oubliait un dans 23 % des tests.
 */
export async function preparerSeriesTest(id, plan) {
  palier(id).testSeries = { debut: aujourdhui(), series: [], plan };
  await sauver();
}

/**
 * Note une série. Séries trop anciennes (commencées avant hier, par ex. une série finie après
 * minuit) : on repart de celle-ci, SANS perdre le plan (0.38.4). Le morceau qu'elle vient de
 * couvrir passe en tête du plan ; la série suivante prend le premier morceau pas encore fait.
 * Avant, le plan était effacé : la série suivante en tirait un nouveau et effaçait celle-ci.
 * @param {{ morceau?: number, taille?: number }} [o]  rang du morceau du plan fait, taille d'une série
 */
/**
 * Leçon à phases (0.40, voir core/phases.js) : gestes visés réalisés, colonnes au format de
 * référence, et l'état du cycle (gardé d'une séance à l'autre).
 */
export async function noterPhaseLecon(id, { etat, gestes = 0, reference = false, endurance = false }) {
  const e = palier(id);
  e.gestesVises = (e.gestesVises ?? 0) + gestes;
  if (reference) e.colonnesRef = (e.colonnesRef ?? 0) + 1;
  if (endurance) e.colonnesEnd = (e.colonnesEnd ?? 0) + 1;
  e.phase = etat;
  await sauver();
}

/** Mesures de vitesse d'une vraie feuille (0.39, voir core/mesures.js). */
export async function noterMesures(mesures) {
  if (!mesures?.length) return;
  ajouterMesures((donnees.mesures ??= []), mesures);
  await sauver();
}

export async function noterSerieTest(id, serie, { morceau = 0, taille = 5 } = {}) {
  const e = palier(id);
  const j = aujourdhui();
  if (!e.testSeries || e.testSeries.debut < ajouterJours(j, -1)) {
    const plan = e.testSeries?.plan;
    const a = morceau * taille;
    e.testSeries = { debut: j, series: [], ...(plan ? { plan: [...plan.slice(a, a + taille), ...plan.slice(0, a), ...plan.slice(a + taille)] } : {}) };
  }
  e.testSeries.series.push(serie);
  await sauver();
  return e.testSeries.series;
}

/** Feuille d'une marche d'allure (0.38) : met à jour l'état des marches du grade. */
export async function noterMarche(cle, reussi) {
  const m = (donnees.marches ??= {});
  m[cle] = apresFeuilleMarche(m[cle], aujourdhui(), reussi);
  await sauver();
  return m[cle];
}

/**
 * Session de dan Zenkoren (0.38.3) : les scores par matière sont gardés ; le niveau se calcule
 * sur le meilleur de chaque matière parmi cette session et les 2 précédentes (règle Zenkoren).
 * @returns {Array<{ date, scores }>} les sessions de ce type
 */
export async function noterSessionDan(cle, scores) {
  const t = ((donnees.dansZenkoren ??= {})[cle] ??= []);
  t.push({ date: aujourdhui(), scores });
  if (t.length > 12) t.shift();
  await sauver();
  return t;
}

export async function effacerSeriesTest(id) {
  delete palier(id).testSeries;
  await sauver();
}

export async function validerPalier(id, avecRevision = true) {
  const e = palier(id);
  if (!e.valide) {
    e.valide = aujourdhui();
    e.carte = avecRevision ? nouvelleCarte(aujourdhui()) : null;
  }
  await sauver();
}

/** 0.47 : leçon validée avec une dette de vitesse (voir minitest.valideeAvecDette). */
export async function validerAvecDette(id, avecRevision = true) {
  const e = palier(id);
  if (!e.valide) {
    e.valide = aujourdhui();
    e.carte = avecRevision ? nouvelleCarte(aujourdhui()) : null;
  }
  e.fluidite = aujourdhui();
  e.detteVitesse = aujourdhui();
  await sauver();
}

/** 0.49 : erreur de lecture du résultat (soroban juste, nombre tapé faux ; voir core/lectureResultat.js). */
export async function noterErreurLecture(type, source = 'auto') {
  const l = (donnees.lecture ??= []);
  l.push({ date: aujourdhui(), type, source });
  if (l.length > 200) l.splice(0, l.length - 200);
  await sauver();
}

/** 0.49 : bilan d'une séance de vérification (見直し) : lecture, détection, relecture (les 60 dernières). */
export async function noterVerification(v) {
  const l = (donnees.verifications ??= []);
  l.push(v);
  if (l.length > 60) l.splice(0, l.length - 60);
  await sauver();
}

/** 0.49 : remédiation en cours d'une leçon (voir core/remediation.js). */
export async function noterRemediation(id, rem) {
  palier(id).remediation = rem;
  await sauver();
}

/** 0.49 : leçon de format validée avec une dette de JUSTESSE (rattrapage jusqu'à l'argent ensuite). */
export async function validerAvecDetteJustesse(id, avecRevision = true) {
  const e = palier(id);
  if (!e.valide) {
    e.valide = aujourdhui();
    e.carte = avecRevision ? nouvelleCarte(aujourdhui()) : null;
  }
  e.detteJustesse = aujourdhui();
  delete e.remediation;
  await sauver();
}

export async function enregistrerRevision(id, reussi, { lent = false } = {}) {
  const e = donnees.paliers[id];
  if (!e?.carte) return;
  if (lent) {
    // 0.39 : juste mais trop lent : la carte reste dans sa boîte (revue au même intervalle) et la
    // leçon passe en priorité dans les blocs de vitesse.
    e.carte = { ...e.carte, echeance: ajouterJours(aujourdhui(), INTERVALLES[(e.carte.boite ?? 1) - 1]) };
    e.fluidite = aujourdhui();
  } else {
    e.carte = reviser(e.carte, reussi, aujourdhui());
    if (reussi) delete e.fluidite;
  }
  await sauver();
}

/**
 * Leçon ABSORBÉE : une leçon de colonnes plus avancée, validée et déjà revue avec succès (boîte
 * 3 ou plus, ou acquise), reprend tous ses gestes. La réviser à part n'apporte plus rien : sa
 * révision passe par celle de la leçon qui l'englobe (ex. « +4 et +3 » par « Tous les petits amis »).
 */
export const ABSORPTION_GESTES_MAX = 18;
export function absorbee(d, id) {
  const sp = SOUS_PALIERS.find((s) => s.id === id);
  // 0.65.1 (retour de l'élève) : « Tenir une image » (auto-évaluée, toujours réussie) ne se révise plus, cartes déjà
  // en cours comprises ; « Photo : 1 tige » est contenue dans « Photo : 2 tiges ». Les chaînes d'anzan font mieux.
  if (sp?.sansRevision) return true;
  if (sp?.type === 'photo') return SOUS_PALIERS.some((x) => x.type === 'photo' && x.chiffres > sp.chiffres && !!d.paliers[x.id]?.valide);
  if (sp && !sp.mental && (sp.type === 'mul' || sp.type === 'div')) return absorbeeMulDiv(d, sp);
  if (sp?.type !== 'addsub' || !sp.cibles?.length) return false;
  const solide = (e) => !!e?.valide && (!!e.carte?.acquise || (e.carte?.boite ?? 0) >= 3);
  // 0.38 (C-4) : seule une leçon PROCHE absorbe : de la même étape ou de l'étape suivante, et
  // visant 18 gestes au plus. Une révision générale (54 gestes) pose chaque geste trop rarement
  // pour entretenir à elle seule les leçons de début de parcours.
  const etape = (s) => PALIERS.findIndex((p) => p.id === s.palier?.id);
  return SOUS_PALIERS.some((x) => x.ordre > sp.ordre && x.type === 'addsub' && !x.mental && x.cibles?.length
    && x.cibles.length <= ABSORPTION_GESTES_MAX && etape(x) - etape(sp) <= 1
    && solide(d.paliers[x.id]) && sp.cibles.every((c) => x.cibles.includes(c)));
}

/**
 * × et ÷ (0.39) : une micro-marche sort des révisions dès que sa leçon complète est validée ; une
 * petite leçon dès qu'une leçon PLUS GRANDE du même type (plus de chiffres au total) est solide.
 * Les leçons à règle propre (zéros dans le nombre) restent : ce n'est pas un format plus petit.
 */
const tailleMulDiv = (s) => (s.type === 'mul' ? (s.mMax ?? s.m ?? 0) + (s.n ?? 0) : (s.ndMax ?? s.nd ?? 0) + (s.nq ?? 0));
function absorbeeMulDiv(d, sp) {
  const solide = (e) => !!e?.valide && (!!e.carte?.acquise || (e.carte?.boite ?? 0) >= 3);
  if (sp.marche) return !!d.paliers[sp.marcheDe]?.valide;
  if (sp.zeros) return false;
  return SOUS_PALIERS.some((x) => x.type === sp.type && !x.mental && !x.marche && !x.zeros && x.ordre > sp.ordre
    && tailleMulDiv(x) > tailleMulDiv(sp) && solide(d.paliers[x.id]));
}

export function revisionsDues() {
  const j = aujourdhui();
  const couverte = formatCouvertParEpreuve(donnees, j);
  return Object.entries(donnees.paliers).filter(([id, e]) => (estDue(e.carte, j) && !absorbee(donnees, id))
    || controleDu(SOUS_PALIERS.find((s) => s.id === id), e.carte, j, couverte)).map(([id]) => id);
}

/**
 * Une épreuve (officielle ou examen blanc de kyū) du dernier mois contenait-elle le format de la
 * leçon ? Décimaux et arrondis : grade avec décimaux ; négatifs : grade avec un résultat négatif ;
 * chaque synthèse, le grade qui contient son format (0.40) : révision générale (p5-5) dès le 10e
 * kyū, endurance à 5 et 6 chiffres (p8-3) dès le 3e, × et ÷ longs (p9-4, p9-6) au 1er kyū. Un
 * examen de dan contient tout.
 */
export const GRADE_SYNTHESE = { 'p5-5': 10, 'p8-3': 4, 'p8-3c': 3, 'p9-4': 1, 'p9-6': 1 }; // 0.42 : p8-3 au 4e kyū, p8-3c au 3e
export function formatCouvertParEpreuve(d, date) {
  const limite = ajouterJours(date, -30);
  const recentes = d.sessions.filter((s) => s.date >= limite && (s.module === 'epreuves' || (s.module === 'examen' && s.mode === 'kyu')));
  const dan = recentes.some((s) => s.module === 'epreuves' && /^dan/.test(String(s.mode)) && !String(s.mode).endsWith('-sprints'));
  const grades = recentes.filter((s) => s.reglages?.grade && !s.reglages?.sprints)
    .map((s) => SYSTEMES[s.reglages.systeme ?? 'nissho']?.grades.find((g) => g.id === String(s.reglages.grade))).filter(Boolean);
  return (sp) => dan || grades.some((g) => (['addsubdec', 'muldec', 'divdec', 'divarrondi', 'arrondiunite'].includes(sp.type) ? !!g.mul?.decimales
    : sp.type === 'negatif' ? g.mitori?.rangNegatif != null : Number(g.id) <= (GRADE_SYNTHESE[sp.id] ?? 0)));
}

/** Contrôle à 90 jours (0.39) : réussi, prochain dans 90 jours ; raté ou trop lent, retour en révision. */
export async function enregistrerControle(id, reussi) {
  const e = donnees.paliers[id];
  if (!e?.carte) return;
  e.carte = apresControle(e.carte, reussi, aujourdhui());
  await sauver();
}

export function reglagesUtilisateur() {
  return donnees.reglages;
}

export async function modifierReglages(r) {
  Object.assign(donnees.reglages, r);
  await sauver();
}

/** Remet à zéro le diagnostic des gestes (sans toucher aux leçons ni aux records). */
export async function reinitialiserGestes() {
  donnees.motifs = {};
  await sauver();
}

// ------------------------------------------------------------------ drills (parcours et validation)

/** État d'un drill : nombre de passages validés (justes et sous le temps bronze). */
export const etatDrill = (id) => donnees.drills?.[id] ?? { validations: 0 };

/** Un passage juste et sous le temps bronze compte pour la validation du drill. */
export async function noterDrill(id) {
  donnees.drills ??= {};
  const e = (donnees.drills[id] ??= { validations: 0 });
  e.validations += 1;
  if (e.validations === 2) e.valide = aujourdhui();
  await sauver();
}

// ------------------------------------------------------------------ tables de multiplication

/** Note un produit de la table (temps en secondes). */
export async function noterProduit(cle, juste, t, reponse = null, { test = false } = {}) {
  donnees.tables ??= {};
  const f = (donnees.tables[cle] ??= { essais: 0, erreurs: 0, hist: [] });
  f.essais += 1;
  if (!juste) f.erreurs += 1;
  ajouterEssai(f.hist, juste, t);
  // 0.57 : essai du test des tables (un temps lent isolé n'y compte pas, voir tables.tempsComptes).
  if (test) f.hist[f.hist.length - 1].test = 1;
  // 0.45 : les mauvaises réponses (les 10 dernières), pour montrer ce qu'on confond.
  if (!juste && Number.isFinite(reponse)) f.fausses = [...(f.fausses ?? []), reponse].slice(-10);
  await sauver();
}

export const statsTables = () => donnees.tables ?? {};

/**
 * 0.57 : test des tables fait : chaque produit noté dans les statistiques (essais marqués « test »), les
 * produits faux envoyés « à retenir » (memoTables), le suivi avancé (core/testTables.js).
 * @param {Array<{a, b, juste, t, reponse}>} reponses
 * @returns {{ resultat, suivi }}
 */
export async function enregistrerTestTables(reponses, date = aujourdhui()) {
  donnees.tables ??= {};
  const avant = { testTables: donnees.testTables, tables: structuredClone(donnees.tables) };
  for (const r of reponses) {
    const cle = r.a <= r.b ? `${r.a}x${r.b}` : `${r.b}x${r.a}`;
    const f = (donnees.tables[cle] ??= { essais: 0, erreurs: 0, hist: [] });
    f.essais += 1;
    if (!r.juste) f.erreurs += 1;
    ajouterEssai(f.hist, r.juste, r.t);
    f.hist[f.hist.length - 1].test = 1;
    if (!r.juste && Number.isFinite(r.reponse)) f.fausses = [...(f.fausses ?? []), r.reponse].slice(-10);
  }
  const resultat = evaluerTestTables(reponses);
  donnees.memoTables ??= {};
  for (const cle of resultat.rates) {
    const m = donnees.memoTables[cle];
    // Faux au test ET déjà faux récemment : à retenir (déjà en cours : on n'y touche pas ; retenu autrefois : on
    // recommence). 0.64.3 : avant, une seule erreur au test suffisait, même sur un produit su (2 × 6).
    if ((!m || m.retenu) && erreurRepetee(donnees.tables, cle)) donnees.memoTables[cle] = { relance: date };
  }
  donnees.testTables = apresTestTables(donnees, resultat, date, avant);
  await sauver();
  return { resultat, suivi: donnees.testTables };
}

/** 0.45 : produits à retenir (sans chrono) : état de chacun (vu, jours réussis à froid, retenu). */
export const memoTables = () => donnees.memoTables ?? {};
export async function noterMemo(cle, etat) {
  donnees.memoTables = { ...memoTables(), [cle]: etat };
  await sauver();
}

// ------------------------------------------------------------------ réponses d'affilée

/** Compte les réponses justes d'affilée (toutes activités confondues). */
export async function noterReponse(juste) {
  donnees.stats ??= { suite: 0, meilleureSuite: 0 };
  donnees.stats.suite = juste ? donnees.stats.suite + 1 : 0;
  donnees.stats.meilleureSuite = Math.max(donnees.stats.meilleureSuite, donnees.stats.suite);
  await sauver();
}

/**
 * Calcul encore anormalement lent quand il revient : le geste le plus fragile de la colonne
 * (le plus lent, ou le moins sûr) est tiré un peu plus souvent ensuite (sa « dette » augmente de
 * 0,5 ; elle redescend à chaque réussite). Rien n'est affiché : c'est un réglage discret.
 */
export async function signalerLenteur(ex) {
  const amis = [...new Set(ex.motifs ?? [])].filter((c) => !c.endsWith(':direct') && donnees.motifs[c]);
  if (!amis.length) return;
  const ev = (c) => evaluer(donnees.motifs[c].hist ?? [], 'addsub');
  const fragile = amis.sort((a, b) => (ev(b).temps ?? 0) * (2 - ev(b).reussite) - (ev(a).temps ?? 0) * (2 - ev(a).reussite))[0];
  donnees.motifs[fragile].dette += 0.5;
  await sauver();
}

/**
 * Volume réel : chiffres calculés par jour (compté depuis la version 0.20 ; avant, seul le nombre
 * d'exercices est connu). Enregistré avec la prochaine sauvegarde.
 */
export function noterVolume(chiffres) {
  if (!chiffres) return;
  const v = (donnees.volume ??= {});
  v[aujourdhui()] = (v[aujourdhui()] ?? 0) + chiffres;
}

/**
 * Régularité du rythme : un bloc irrégulier isolé (un appel, une distraction) ne dit rien. On ne
 * prévient que si c'est CONFIRMÉ : un autre bloc irrégulier parmi les 5 précédents des 7 derniers
 * jours ; et au plus une fois tous les 3 jours, pour ne pas harceler.
 * @param {{score, hesitations, irregulier}} r  voir regularite.scoreRythme
 * @returns {boolean}  true s'il faut prévenir l'élève
 */
export async function noterRythme(r) {
  if (!r) return false;
  const liste = (donnees.rythmes ??= []);
  const limite = ajouterJours(aujourdhui(), -7);
  const precedents = liste.filter((x) => x.date > limite).slice(-5);
  liste.push({ date: aujourdhui(), score: r.score, hesitations: r.hesitations, irregulier: r.irregulier });
  if (liste.length > 60) liste.splice(0, liste.length - 60);
  const confirme = r.irregulier && precedents.some((x) => x.irregulier);
  const recente = donnees.alerteRythme && donnees.alerteRythme > ajouterJours(aujourdhui(), -3);
  const prevenir = confirme && !recente;
  if (prevenir) donnees.alerteRythme = aujourdhui();
  await sauver();
  return prevenir;
}

export const MESSAGE_RYTHME = 'Votre rythme est irrégulier, et ce n\'est pas la première fois : certaines colonnes vous prennent deux fois plus de temps que les autres. C\'est souvent une hésitation sur un même geste. Pour lisser le rythme : le marathon au métronome, ou le lièvre.';

// ------------------------------------------------------------------ historique des feuilles

/**
 * Garde le résultat d'une feuille (temps par chiffre, réussite) dans son TYPE (même nombre de
 * chiffres, même cible) : seules des feuilles du même type se comparent. 200 feuilles au plus.
 * @returns {{ moyenne: number|null, nombre: number }}  la moyenne des 10 feuilles précédentes du type
 */
export async function noterFeuille({ cle, libelle, t, justes, total }) {
  const liste = (donnees.feuilles ??= []);
  const avant = liste.filter((f) => f.cle === cle).slice(-10);
  liste.push({ date: aujourdhui(), cle, libelle, t: Math.round(t * 100) / 100, justes, total });
  if (liste.length > 200) liste.splice(0, liste.length - 200);
  await sauver();
  return { moyenne: avant.length ? avant.reduce((s, f) => s + f.t, 0) / avant.length : null, nombre: avant.length };
}

// ------------------------------------------------------------------ mémoire du lièvre

/**
 * Cadence atteinte au lièvre, par réglage (gestes visés, façon, chiffres, lignes) : la course
 * suivante sur le même réglage repart de là. 60 réglages au plus (les plus anciens sortent).
 */
export async function memoriserLievre(cle, cadence, niveau = null) {
  const m = (donnees.lievre ??= {});
  // 0.60 : avec l'escalier, la longueur et les chiffres atteints sont gardés aussi.
  m[cle] = { cadence: Math.round(cadence * 100) / 100, ...(niveau ? { lignes: niveau.lignes, chiffres: niveau.chiffres } : {}), date: aujourdhui() };
  const cles = Object.keys(m);
  if (cles.length > 60) for (const c of cles.sort((a, b) => (m[a].date < m[b].date ? -1 : 1)).slice(0, cles.length - 60)) delete m[c];
  await sauver();
}
export const cadenceLievre = (cle) => donnees.lievre?.[cle]?.cadence ?? null;
/** 0.60 : le niveau gardé pour ce réglage ({ cadence, lignes?, chiffres? }), ou null. */
export const niveauLievre = (cle) => (donnees.lievre?.[cle]?.cadence ? donnees.lievre[cle] : null);

// ------------------------------------------------------------------ planches récentes

/**
 * Garde une planche créée (ses colonnes, dans l'ordre), pour la rejouer telle quelle ou saisir
 * plus tard les réponses d'une planche imprimée. Les 20 dernières planches sont gardées.
 */
export async function memoriserPlanche(p) {
  const liste = (donnees.planches ??= []).filter((x) => x.code !== p.code);
  liste.push({
    code: p.code, graine: p.graine, date: aujourdhui(), reglages: p.reglages, cibles: p.cibles, libelle: p.libelle,
    parRoles: !!p.parRoles, bilan: p.bilan,
    colonnes: p.colonnes.map((c) => ({ type: 'addsub', lignes: c.lignes, resultat: c.resultat, motifs: c.motifs, motifsLignes: c.motifsLignes, roles: c.roles, cout: c.cout, decimales: c.decimales, negatif: c.negatif, astuce: c.astuce })),
  });
  donnees.planches = liste.slice(-20);
  await sauver();
}

/** Planche gardée, par son code (majuscules ou minuscules) ; null si elle n'y est plus. */
export function plancheMemorisee(code) {
  const c = String(code ?? '').toUpperCase().replace(/\s/g, '');
  return (donnees.planches ?? []).find((p) => p.code === c) ?? null;
}

// ------------------------------------------------------------------ erreurs à rejouer

/** Signature d'une colonne (pour ne pas la garder deux fois). */
const signature = (ex) => JSON.stringify(ex.lignes.map((l) => [l.op, l.n]));

/**
 * Garde une colonne ratée, pour la rejouer telle quelle le lendemain (seulement les colonnes
 * d'addition / soustraction écrites). On garde au plus 30 colonnes, des 14 derniers jours.
 */
export async function noterErreurColonne(ex) {
  if (ex.type !== 'addsub' || ex.flash || ex.ticket || !ex.lignes) return;
  const liste = (donnees.erreursColonnes ??= []);
  const sig = signature(ex);
  if (liste.some((e) => e.sig === sig)) return;
  liste.push({ date: aujourdhui(), sig, ex: { type: 'addsub', lignes: ex.lignes, resultat: ex.resultat, motifs: ex.motifs, decimales: ex.decimales, negatif: ex.negatif } });
  const limite = ajouterJours(aujourdhui(), -14);
  donnees.erreursColonnes = liste.filter((e) => e.date > limite).slice(-30);
  await sauver();
}

/** Erreurs d'un même type qui déclenchent une proposition d'entraînement, et sur combien de jours. */
export const SEUIL_ERREUR_OPERATION = 3;
export const JOURS_ERREUR_OPERATION = 21;

/**
 * Compte une erreur de multiplication ou de division par TYPE (placement, zéro, quotient trop
 * grand ou trop petit, arrondi, produit), comme on compte les gestes ratés en colonnes.
 * Alimenté par les leçons, les planches et les rapports d'épreuve.
 */
export async function noterErreurOperation(type, div = false) {
  const f = ((donnees.erreursOperations ??= {})[type] ??= { total: 0, dates: [] });
  f.total += 1;
  f.div = div;
  f.dates = [...f.dates, aujourdhui()].slice(-20);
  await sauver();
}

/**
 * Types d'erreur qui se répètent : au moins SEUIL_ERREUR_OPERATION fois en JOURS_ERREUR_OPERATION
 * jours, depuis le dernier entraînement proposé et suivi. Les plus fréquents d'abord.
 * @returns {Array<{ type:string, nombre:number, total:number, div:boolean }>}
 */
export function erreursOperationRepetees(d = donnees, date = aujourdhui()) {
  const limite = ajouterJours(date, -JOURS_ERREUR_OPERATION);
  return Object.entries(d.erreursOperations ?? {})
    .map(([type, f]) => ({ type, total: f.total, div: !!f.div, nombre: f.dates.filter((x) => x > limite && (!f.traite || x > f.traite || f.traite === date)).length }))
    .filter((x) => x.nombre >= SEUIL_ERREUR_OPERATION)
    .sort((a, b) => b.nombre - a.nombre);
}

/** L'entraînement proposé a été suivi : le compteur repart de ce jour (l'historique reste). */
export async function traiterErreurOperation(type) {
  const f = donnees.erreursOperations?.[type];
  if (!f) return;
  f.traite = aujourdhui();
  await sauver();
}

/** Rappels d'une colonne ratée : le lendemain, puis 3 jours et 7 jours après chaque réussite. */
const RAPPELS_ERREUR = [3, 7];

/**
 * Colonnes à rejouer (au plus 5) : les colonnes ratées lors du dernier jour de pratique AVANT
 * aujourd'hui, et celles déjà rejouées juste dont le rappel suivant (J+3, J+7) est arrivé.
 */
export function erreursARejouer(date = aujourdhui()) {
  const liste = donnees.erreursColonnes ?? [];
  const rappels = liste.filter((e) => e.rappel && e.rappel <= date);
  const neuves = liste.filter((e) => !e.rappel && e.date < date);
  const dernier = neuves.map((e) => e.date).sort().at(-1);
  return [...rappels, ...(dernier ? neuves.filter((e) => e.date === dernier) : [])].slice(0, 5).map((e) => e.ex);
}

/**
 * Colonne rejouée juste : elle revient encore à J+3 puis à J+7 (un seul rappel ne suffit pas à
 * fixer une correction), puis ne revient plus.
 */
export async function retirerErreurColonne(ex) {
  const sig = signature(ex);
  const e = (donnees.erreursColonnes ?? []).find((x) => x.sig === sig);
  if (!e) return;
  const etape = e.etape ?? 0;
  if (etape < RAPPELS_ERREUR.length) {
    e.etape = etape + 1;
    e.date = aujourdhui(); // elle reste dans la fenêtre de 14 jours jusqu'à son rappel
    e.rappel = ajouterJours(aujourdhui(), RAPPELS_ERREUR[etape]);
  } else {
    donnees.erreursColonnes = donnees.erreursColonnes.filter((x) => x.sig !== sig);
  }
  await sauver();
}

/** Colonne encore ratée au rappel : elle repart du début (rejouée à la prochaine séance). */
export async function relancerErreurColonne(ex) {
  const e = (donnees.erreursColonnes ?? []).find((x) => x.sig === signature(ex));
  if (!e) { await noterErreurColonne(ex); return; }
  e.etape = 0;
  e.rappel = null;
  e.date = aujourdhui();
  await sauver();
}

// ------------------------------------------------------------------ séance du jour

/** Séance en cours aujourd'hui (ou null). Une séance d'un autre jour est considérée finie. */
export function seanceEnCours() {
  const s = donnees.seance;
  return s && s.date === aujourdhui() ? s : null;
}

/** @param {object} [extra]  ce qui doit rester fixe toute la séance (ex. { priorite }) */
export async function commencerSeance(extra = {}) {
  // 0.40 : la leçon de la décision (et celle d'une partie « fluidité ») n'est gardée que par son
  // identifiant. Enregistrée en entier, sa liste de gestes autorisés (un Set) revenait vide à la
  // lecture, et tous les écrans plantaient jusqu'au lendemain.
  const x = { ...extra };
  if (x.decision?.sp) x.decision = { ...x.decision, sp: x.decision.sp.id };
  if (x.partie?.lecon) x.partie = { ...x.partie, lecon: x.partie.lecon.id };
  donnees.seance = { debut: Date.now(), date: aujourdhui(), instantane: instantane(donnees, Object.keys(donnees.succes)), ...x };
  await sauver();
  return donnees.seance;
}

/** Termine la séance et renvoie son bilan ; l'élève peut ensuite continuer librement. */
export async function finirSeance() {
  const s = donnees.seance;
  if (!s) return null;
  const bilan = bilanSeance(s.instantane, donnees, s.debut, Object.keys(donnees.succes));
  donnees.seance = null;
  // Gardée pour la journée : « Aujourd'hui » montre alors la séance terminée, son bilan et une
  // proposition, sans relancer de séance d'elle-même.
  donnees.seanceTerminee = { date: aujourdhui(), bilan };
  await sauver();
  return bilan;
}

/** Minutes pratiquées aujourd'hui (toutes activités). */
export function minutesAujourdhui() {
  const j = aujourdhui();
  return donnees.sessions.filter((s) => s.date === j).reduce((t, s) => t + (s.dureeMs ?? 0), 0) / 60000;
}

/** Activités déjà faites aujourd'hui (modules et modes). */
export function faitAujourdhui(module, mode) {
  const j = aujourdhui();
  return donnees.sessions.some((s) => s.date === j && s.module === module && !(s.reglages?.interrompue && module !== 'dictee') && (mode === undefined || s.mode === mode));
}

// ------------------------------------------------------------------ export / import

export const exporterDonnees = () => exporter(donnees);

/** Lit, vérifie, répare et complète un export, sans toucher aux données actuelles. Lève une erreur lisible. */
function preparerImport(texte) {
  const lu = lireExport(texte);
  if (lu.version > VERSION) throw new Error('Cette sauvegarde vient d\'une version plus récente de l\'application : mettez-la à jour d\'abord.');
  try {
    const d = reparer(lu);
    const complet = completer(d.version < VERSION ? migrer(d) : d);
    instantane(complet, []); // lit les gestes, les leçons et les records : illisibles, ils sont refusés ici
    return complet;
  } catch {
    throw new Error('Cette sauvegarde est trop abîmée pour être lue. Rien n\'a été changé.');
  }
}

/** 0.64 : ce que contient un export, et ce que « Remplacer » ferait perdre. */
export const apercuImport = (texte) => apercu(preparerImport(texte), donnees);

/**
 * Importe une sauvegarde (texte JSON). 0.64 (audit 0.62, B3) : tout est préparé sur une copie, réparée
 * comme au démarrage ; les données actuelles ne changent qu'à la fin, et sont gardées 30 jours.
 * @param {'remplacer'|'fusionner'} mode
 */
export async function importerDonnees(texte, mode) {
  const complet = preparerImport(texte);
  const actuel = structuredClone(donnees);
  const nouveau = heriterMarches(mode === 'fusionner' ? fusionner(actuel, complet) : complet);
  garderAvantImport(actuel);
  donnees = nouveau;
  await sauver();
  // Version navigateur, plus de place : la progression passe avant la copie de secours.
  if (etatStockage.etat === 'echec' && avantImport()) { oublierAvantImport(); await sauver(); }
}

const CLE_AVANT_IMPORT = `${CLE_LOCALE}-avant-import`;
export const JOURS_AVANT_IMPORT = 30;
const oublierAvantImport = () => { try { globalThis.localStorage?.removeItem(CLE_AVANT_IMPORT); } catch { /* sans effet */ } };
function garderAvantImport(d) {
  if (!d.sessions.length && !Object.keys(d.paliers).length) return;
  try { globalThis.localStorage?.setItem(CLE_AVANT_IMPORT, JSON.stringify({ date: aujourdhui(), donnees: d })); } catch { oublierAvantImport(); }
}
/** La progression d'avant le dernier import : { date, donnees }, ou null (aucune, ou plus de 30 jours). */
export function avantImport() {
  try {
    const x = JSON.parse(globalThis.localStorage?.getItem(CLE_AVANT_IMPORT) ?? 'null');
    if (!estDico(x?.donnees)) return null;
    if (x.date < ajouterJours(aujourdhui(), -JOURS_AVANT_IMPORT)) { oublierAvantImport(); return null; }
    return x;
  } catch { return null; }
}
/** Revient à la progression d'avant le dernier import (l'actuelle prend sa place : on peut encore changer d'avis). */
export async function annulerImport() {
  const x = avantImport();
  if (!x) return false;
  await importerDonnees(JSON.stringify(x.donnees), 'remplacer');
  return true;
}
