/**
 * 0.63 : la séance en 5 blocs : réveil, deux gestes à automatiser, leçon, format, rotation.
 *
 * Constat (sauvegarde de l'élève) : jusqu'à 20 petites activités par jour, et des colonnes longues
 * lentes surtout parce qu'elles contiennent plus de gestes encore lents. Donc :
 *  - deux gestes à la fois, les plus lents, GARDÉS d'un jour à l'autre jusqu'à ce qu'ils soient acquis ;
 *  - chaque geste monte quatre étapes : isoler, choisir, allonger, accélérer ;
 *  - le nombre de chiffres des colonnes monte par paliers, quand la justesse et l'allure tiennent.
 *
 * Rien de nouveau n'est enregistré : tout se relit dans les sessions des jours PRÉCÉDENTS (la
 * proposition de chaque planche dit le geste et l'étape). La séance ne change donc pas en cours de route.
 * Fonctions pures.
 */

import { ajouterJours } from './revision.js';
import { colonnesPour, formatsPlanche, minutesPlanche } from './propositions.js';
import { formatRythme } from './rythmeStade.js';
import { gesteExercice } from './blocs.js';
import { gesteTravaillable } from './colonneGeste.js';
import { motifsAppris } from './parcours.js';
import { NIVEAUX, SURCOUT_FEUILLE_S, mediane } from './maitrise.js';
import { COLONNES_JOUR, PROPOSITION_JOUR } from './enquete.js';
import { nomMotif } from './motifs.js';
import { gestesFragiles } from './justesse.js';
import { sousPalier } from './curriculum.js';

export const OBJECTIF_CINQ_BLOCS = 20; // minutes par jour : en dessous, la séance courte (3 blocs)
export const JUSTESSE = 0.9;           // colonnes justes (chacune contient le geste deux fois)
export const PERTE_MAX = 0.3;          // s par chiffre perdues, au plus, en ajoutant un chiffre
export const JOURS_ACQUIS = 2;         // jours différents, justes et rapides, pour qu'un geste soit acquis
export const JOURS_MAX = 8;            // jours de travail sur un geste : au-delà, il se repose
const MEMOIRE = 45;                    // jours relus
const REPOS = 14;                      // jours de repos d'un geste acquis, ou trop travaillé
const MESURES_MIN = 3;
const MESURES = 8;
const LIGNES_GESTE = 5;
const DEPASSEMENT_MAX = 6;             // minutes au-delà de l'objectif, au plus
const ROTATION_MAX = 3;                // points au plus dans la rotation

const seuil = () => NIVEAUX[3].temps.addsub; // l'or : 1,5 s par chiffre (0,8 après le 3e kyū)
const nf = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const plur = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Répartition du temps (minutes) entre les cinq blocs. */
export function budgets(objectif) {
  const gestes = Math.max(5, Math.min(12, Math.round(objectif * 0.27)));
  const lecon = Math.max(5, Math.min(10, Math.round(objectif * 0.35)));
  const format = Math.max(4, Math.min(10, Math.round(objectif * 0.2)));
  return { reveil: 2, gestes, lecon, format, rotation: Math.max(3, objectif - 2 - gestes - lecon - format) };
}

const planches = (d, date, prefixe) => d.sessions.filter((s) => s.module === 'planches' && s.total > 0 && s.date < date
  && s.date >= ajouterJours(date, -MEMOIRE) && String(s.reglages?.proposition ?? '').startsWith(prefixe));
const taux = (l) => l.reduce((t, s) => t + (s.justes ?? 0), 0) / l.reduce((t, s) => t + s.total, 0);
/** Secondes par chiffre d'une planche (l'écriture des réponses retirée), ou null. */
export function allurePlanche(s) {
  const u = s.total * (s.reglages?.lignes ?? 0) * (s.reglages?.chiffres ?? 0);
  return u && s.dureeMs > 0 ? Math.max(0.1, s.dureeMs / 1000 - SURCOUT_FEUILLE_S * s.total) / u : null;
}

// ------------------------------------------------------------------ les deux gestes

/** Temps récent d'un geste : médiane de ses dernières mesures ; null s'il y en a trop peu. */
export function tempsRecent(motif) {
  const sem = motif?.sem ?? {};
  const t = Object.keys(sem).sort().flatMap((k) => sem[k]).filter((x) => x > 0).slice(-MESURES);
  return t.length >= MESURES_MIN ? mediane(t) : null;
}

/** Les étapes d'un geste, selon les chiffres déjà appris. */
export function etapesGeste(d) {
  const max = Math.min(3, formatsPlanche(d).vise.chiffres);
  return [
    { id: 'isoler', nom: 'isoler', mode: 'seul', chiffres: 1 },
    { id: 'choisir', nom: 'choisir', mode: 'famille', chiffres: Math.min(2, max) },
    ...(max >= 3 ? [{ id: 'allonger', nom: 'allonger', mode: 'famille', chiffres: 3 }] : []),
    { id: 'accelerer', nom: 'accélérer', mode: 'famille', chiffres: max },
  ];
}

/**
 * Où en est un geste travaillé : son étape, ses jours de travail, et s'il est acquis (90 % de colonnes
 * justes à l'allure de l'or, deux jours différents, une fois les étapes montées).
 */
export function suiviGeste(d, cle, date) {
  const etapes = etapesGeste(d);
  const faites = planches(d, date, `geste:${cle}:`).filter((s) => s.reglages.cible === cle);
  const lievres = d.sessions.filter((s) => s.module === 'rythme' && s.mode === 'lievre' && s.date < date && s.date >= ajouterJours(date, -MEMOIRE)
    && s.reglages?.cibles?.length === 1 && s.reglages.cibles[0] === cle && faites.some((p) => p.date <= s.date));
  let k = 0;
  const bons = new Set();
  let acquisLe = null;
  for (const s of faites) {
    const etape = s.reglages.proposition.split(':').at(-1);
    if (taux([s]) < JUSTESSE) continue;
    if (k === etapes.length - 1 && etape === 'accelerer' && (allurePlanche(s) ?? Infinity) <= seuil()) {
      bons.add(s.date);
      if (bons.size >= JOURS_ACQUIS) acquisLe ??= s.date;
    }
    if (etape === etapes[k].id && k < etapes.length - 1) k += 1;
  }
  const jours = new Set([...faites, ...lievres].map((s) => s.date));
  return { cle, etape: etapes[k], numero: k + 1, sur: etapes.length, jours: jours.size, dernier: [...jours].sort().at(-1) ?? null, derniere: faites.at(-1) ?? null, bons: bons.size, acquisLe };
}

/**
 * Les deux gestes du moment : ceux déjà commencés et pas encore acquis d'abord (un geste ne change pas
 * d'un jour à l'autre au gré des mesures), puis (0.64) les fragiles, même rapides : ils portent nettement
 * plus d'erreurs que les autres ; puis les plus lents. Vide : rien à travailler, séance classique.
 */
export function gestesCibles(d, date, nombre = 2) {
  const suivis = [...motifsAppris(d)].filter(gesteTravaillable).map((cle) => ({ ...suiviGeste(d, cle, date), temps: tempsRecent(d.motifs?.[cle]) }));
  const repose = (x) => (x.acquisLe && x.acquisLe > ajouterJours(date, -REPOS)) || (x.jours >= JOURS_MAX && x.dernier > ajouterJours(date, -REPOS));
  const libres = suivis.filter((x) => !repose(x));
  const enCours = libres.filter((x) => x.jours && !x.acquisLe).sort((a, b) => (a.dernier < b.dernier ? 1 : a.dernier > b.dernier ? -1 : b.jours - a.jours));
  const fragiles = gestesFragiles(d.motifs).map((g) => libres.find((x) => x.cle === g.cle)).filter((x) => x && !enCours.includes(x));
  const lents = libres.filter((x) => !enCours.includes(x) && !fragiles.includes(x) && x.temps != null && x.temps > seuil()).sort((a, b) => b.temps - a.temps);
  return [...enCours, ...fragiles, ...lents].slice(0, nombre).map((x) => x.cle);
}

const rythmeFait = (s, mode, cibles) => s.module === 'rythme' && s.mode === mode && s.reglages?.cibles?.length === cibles.length && cibles.every((c) => s.reglages.cibles.includes(c));

/** Bloc 1 : les deux gestes, sur une seule tige, sans chercher la vitesse. */
export function pointReveil(deuxGestes, depuis, pourquoi = 'Les deux gestes du jour, lentement et justes, avant de les travailler.') {
  // Un seul geste à travailler : on l'oppose au même chiffre en geste direct (il faut regarder la tige).
  const cibles = deuxGestes.length > 1 ? deuxGestes : [deuxGestes[0], `${deuxGestes[0].split(':')[0]}:direct`];
  const noms = cibles.map(nomMotif).join(' et ');
  return { id: 'reveil', titre: 'Réveil des doigts', blocSeance: 'reveil', minutes: 2, detail: `${noms} : 20 lignes à 1 chiffre, sans se presser`,
    pourquoi,
    fait: depuis.some((s) => rythmeFait(s, 'marathon', cibles)),
    aller: ['rythme', { jeu: 'marathon', cibles, lignes: 20, chiffres: 1, tranche: 5, variante: 'normal', auto: true }] };
}

const POURQUOI = {
  isoler: 'Étape 1, isoler : le geste seul, sans erreur. La vitesse viendra d\'un mouvement juste.',
  choisir: 'Étape 2, choisir : le geste au milieu de ses voisins. Il faut le reconnaître, pas seulement le répéter.',
  allonger: 'Étape 3, allonger : le même geste, avec un chiffre de plus. La main ne doit pas ralentir.',
  accelerer: 'Dernière étape, accélérer : le geste est juste, il doit maintenant partir sans réfléchir.',
};

/** Bloc 2 : une planche (ou, un jour sur deux à la dernière étape, le lièvre) pour chaque geste. */
export function pointsGestes(d, date, cibles, minutes, depuis) {
  const part = Math.max(3, Math.round(minutes / cibles.length));
  const fragiles = new Set(gestesFragiles(d.motifs).map((x) => x.cle));
  return cibles.map((cle) => {
    const s = suiviGeste(d, cle, date);
    const e = s.etape;
    const commun = { blocSeance: 'gestes', titre: `${nomMotif(cle)} · ${e.nom} (${s.numero} sur ${s.sur})`, pourquoi: `${fragiles.has(cle) ? 'Vos colonnes fausses contiennent ce geste bien plus souvent que les autres. ' : ''}${POURQUOI[e.id]}` };
    if (e.id === 'accelerer' && s.jours % 2 === 1) {
      const f = formatRythme(d, date, 'lievre');
      return { ...commun, id: `geste-lievre:${cle}`, minutes: 4, detail: 'le lièvre sur ce geste, 3 min 30 : il accélère tant que vous tenez',
        fait: depuis.some((x) => rythmeFait(x, 'lievre', [cle])),
        aller: ['rythme', { jeu: 'lievre', cibles: [cle], chiffres: Math.min(f.chiffres, e.chiffres), lignes: f.lignes, colonnes: f.colonnes, variante: f.variante, accelere: true, chrono: true, auto: true }] };
    }
    const p = { chiffres: e.chiffres, lignes: LIGNES_GESTE };
    p.colonnes = Math.max(5, Math.min(12, colonnesPour(d, p, part)));
    const proposition = `geste:${cle}:${e.id}`;
    const objectif = e.id === 'accelerer'
      ? `au moins 90 % de justes, à ${nf(seuil())} s par chiffre ou moins. Réussi deux jours différents : le geste est acquis${s.bons ? ` (déjà ${plur(s.bons, 'jour')})` : ''}.`
      : 'au moins 90 % de colonnes justes, sans regarder le temps. Réussi : étape suivante.';
    return { ...commun, id: proposition, minutes: Math.min(part + 1, minutesPlanche(d, p)), detail: `${p.colonnes} colonnes à ${plur(p.chiffres, 'chiffre')}${s.derniere ? ` · dernière fois : ${s.derniere.justes} sur ${s.derniere.total}` : ''}`,
      fait: depuis.some((x) => x.module === 'planches' && x.reglages?.proposition === proposition),
      aller: ['planches', { cible: cle, mode: e.mode, ...p, proposition, objectif, auto: true }] };
  });
}

/** 0.66 : à la place des deux gestes, la planche du jour (core/enquete.js). Présentée comme une planche ordinaire. */
export function pointJour(d, depuis) {
  const p = { chiffres: 2, lignes: LIGNES_GESTE, colonnes: COLONNES_JOUR };
  return { id: 'planche-jour', blocSeance: 'gestes', titre: 'Planche du jour', minutes: minutesPlanche(d, p), detail: `${p.colonnes} colonnes de ${p.lignes} lignes à ${p.chiffres} chiffres, sur tous vos gestes`,
    pourquoi: 'Posez chaque colonne, tapez le résultat, Entrée, et passez tout de suite à la suivante.',
    fait: depuis.some((s) => s.module === 'planches' && s.reglages?.proposition === PROPOSITION_JOUR),
    aller: ['planches', { cible: 'appris', ...p, proposition: PROPOSITION_JOUR, objectif: 'un rythme régulier, sans faute.', auto: true }] };
}

// ------------------------------------------------------------------ le nombre de chiffres

/**
 * Le palier de chiffres des colonnes mélangées : on part un chiffre sous le format visé. Deux planches de
 * suite à 90 % de justes, sans perdre plus de 0,3 s par chiffre sur le palier d'avant : un chiffre de
 * plus ; moins de 70 % : un de moins.
 */
export function palierChiffres(d, date) {
  const { vise } = formatsPlanche(d);
  const max = vise.chiffres;
  let c = Math.max(1, max - 1);
  let ici = [];
  const allures = {};
  for (const s of planches(d, date, 'format:')) {
    if (s.reglages.chiffres !== c) continue;
    ici.push(s);
    if (ici.length < 2) continue;
    const deux = ici.slice(-2);
    const t = deux.map(allurePlanche).filter((x) => x != null);
    if (t.length) allures[c] = mediane(t);
    const tenue = allures[c - 1] == null || allures[c] == null || allures[c] <= allures[c - 1] + PERTE_MAX;
    if (taux(deux) >= JUSTESSE && tenue && c < max) { c += 1; ici = []; }
    else if (taux(deux) < 0.7 && c > 1) { c -= 1; ici = []; }
  }
  return { chiffres: c, max, lignes: vise.lignes, allureAvant: allures[c - 1] ?? null };
}

/** Bloc 4 : des colonnes mélangées au palier de chiffres : une fois sans faute, la fois suivante au chrono. */
export function pointFormat(d, date, minutes, depuis) {
  const p = palierChiffres(d, date);
  const chrono = planches(d, date, 'format:').at(-1)?.reglages.proposition === 'format:juste';
  const reglages = { cible: 'appris', chiffres: p.chiffres, lignes: p.lignes };
  reglages.colonnes = Math.max(4, Math.min(8, colonnesPour(d, reglages, minutes)));
  const proposition = chrono ? 'format:chrono' : 'format:juste';
  const suite = p.chiffres < p.max ? ` Deux planches à 90 % sans ralentir : on passe à ${plur(p.chiffres + 1, 'chiffre')}.` : '';
  return { id: 'format', blocSeance: 'format', titre: chrono ? 'Colonnes chronométrées' : 'Colonnes sans faute', minutes: Math.min(minutes + 2, minutesPlanche(d, reglages)),
    detail: `${reglages.colonnes} colonnes de ${p.lignes} lignes à ${plur(p.chiffres, 'chiffre')}`,
    pourquoi: `Lisez chaque nombre une seule fois, en entier, puis posez-le de gauche à droite.${suite}`,
    fait: depuis.some((s) => s.module === 'planches' && String(s.reglages?.proposition ?? '').startsWith('format:')),
    aller: ['planches', { ...reglages, proposition, auto: true,
      objectif: chrono ? `un rythme régulier, sans relire votre soroban entre deux tiges${p.allureAvant ? `. Repère : ${nf(p.allureAvant + PERTE_MAX)} s par chiffre au plus` : ''}.` : 'aucune faute. Oubliez le chrono : c\'est la justesse qui compte aujourd\'hui.' }] };
}

const gestePoint = (it) => it.aller[1].cible ?? it.aller[1].cibles[0];

// ------------------------------------------------------------------ la rotation

const famille = ([module, p = {}]) => {
  if (['erreurs', 'revisions'].includes(module)) return 'memoire';
  if (module === 'drills' && (p.tables || p.quotient)) return 'tables';
  if (module === 'anzan' || (module === 'lecons' && sousPalier(p.sousPalier)?.mental)) return 'anzan';
  if (['dictee', 'minaoshi'].includes(module)) return 'oreilleOeil';
  return module === 'lecons' ? 'rattrapage' : 'technique';
};
// La vitesse des tables a sa place à elle (`regulier`) : elle ne fait pas reculer le tour de « retenir ».
const familleSession = (s) => (s.mode === 'tables-vitesse' ? 'regulier' : famille([s.module, { ...s.reglages, tables: String(s.mode).startsWith('tables'), quotient: s.mode === 'quotient' }]));

/**
 * Bloc 5 : un à trois points courts. Un jour de pratique sur deux, la mémoire (erreurs à refaire, révisions
 * dues) ; l'autre jour, ce qui attend depuis le plus longtemps : tables, anzan, dictée ou vérification,
 * rattrapage. Le reste va dans « Pour compléter ».
 * 0.65 : un point `regulier` (vitesse des tables, 3 jours par semaine) est gardé d'office, sans entrer dans la
 * rotation : son temps est pris sur celui du bloc.
 */
export function choisirRotation(d, date, points, minutes) {
  const reguliers = points.filter((it) => it.regulier);
  if (reguliers.length) return [...choisirRotation(d, date, points.filter((it) => !it.regulier), minutes - reguliers.reduce((t, it) => t + it.minutes, 0)), ...reguliers];
  const avant = d.sessions.filter((s) => s.date < date && s.date >= ajouterJours(date, -MEMOIRE));
  const jours = [...new Set(avant.map((s) => s.date))].sort();
  const dernier = (f) => avant.filter((s) => familleSession(s) === f).at(-1)?.date ?? '';
  const veilleMemoire = jours.length > 0 && dernier('memoire') === jours.at(-1);
  const rang = (it) => {
    const f = famille(it.aller);
    if (f === 'memoire') return veilleMemoire ? '7' : '0';
    if (f === 'technique') return '8';
    // Une porte fermée (tables) ne doit pas attendre son tour plus de trois jours de pratique.
    if (it.garder && dernier(f) < (jours.at(-3) ?? '')) return '1';
    return `2${dernier(f)}`;
  };
  const tries = points.map((it, i) => ({ it, i, r: rang(it) })).sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : a.i - b.i)).map((x) => x.it);
  const garde = [];
  let total = 0;
  for (const it of tries) {
    if (garde.length >= ROTATION_MAX) break;
    if (garde.length && total + it.minutes > minutes) continue;
    garde.push(it);
    total += it.minutes;
  }
  return garde;
}

/**
 * Range les points du jour dans les cinq blocs.
 * @param {object} o  { points: les points de la séance classique ; reveil, gestes, format ; minutesFormat }
 * @returns {{ garde: object[], reportes: object[] }}
 */
export function repartir(d, date, { points, reveil, gestes: deuxGestes, format, objectif, estLecon }) {
  const b = budgets(objectif);
  const reportes = [];
  const lecon = points.filter(estLecon);
  const somme = (l) => l.reduce((t, it) => t + it.minutes, 0);
  const examen = lecon.find((it) => it.examen && it.minutes >= 12);
  // Un geste que la leçon du jour automatise déjà n'est pas travaillé deux fois.
  const pris = new Set(lecon.map((it) => gesteExercice(it.id)).filter(Boolean));
  const gestes = deuxGestes.filter((it) => !pris.has(gestePoint(it)));
  // Le jour de l'examen, il EST la séance : le réveil avant, et les deux gestes seulement s'il reste la place.
  if (examen) {
    const place = objectif - examen.minutes - reveil.minutes >= somme(gestes);
    return { garde: [...(place || objectif - examen.minutes >= reveil.minutes ? [reveil] : []), ...(place ? gestes : []), { ...examen, blocSeance: 'lecon' }],
      reportes: [...(place ? [] : gestes), ...points.filter((it) => it !== examen && !it.genre)] };
  }
  const gardeLecon = [];
  for (const it of lecon) {
    if (!gardeLecon.length || somme(gardeLecon) + it.minutes <= b.lecon) gardeLecon.push({ ...it, blocSeance: 'lecon' });
    else reportes.push(it);
  }
  // Le bloc « format » : la feuille de la semaine ou l'exercice de vitesse du grade quand il y en a un.
  const autres = points.filter((it) => !estLecon(it) && !it.genre); // (genre : l'ancien bloc de volume)
  const vitesse = autres.find((it) => it.aller[0] === 'defis') ?? autres.find((it) => it.bloc === 'vitesse');
  const reste = autres.filter((it) => it !== vitesse && it.titre !== 'Échauffement');
  // Des planches à 1 chiffre sont courtes : la rotation prend le temps qui reste.
  const deja = somme([reveil, ...gestes, ...gardeLecon, vitesse ?? format]);
  const rotation = choisirRotation(d, date, reste, Math.max(b.rotation, objectif - deja));
  reportes.push(...reste.filter((it) => !rotation.includes(it)));
  const garde = [reveil, ...gestes, ...gardeLecon, { ...(vitesse ?? format), blocSeance: 'format' }, ...rotation.map((it) => ({ ...it, blocSeance: 'rotation' }))];
  // Une grosse révision ne se coupe pas : ce jour-là, elle prend la place des colonnes, puis d'un geste.
  for (const bloc of ['format', 'gestes']) {
    if (somme(garde) <= objectif + DEPASSEMENT_MAX) break;
    const i = garde.findLastIndex((it) => it.blocSeance === bloc);
    if (i >= 0) reportes.unshift(...garde.splice(i, 1));
  }
  return { garde, reportes };
}
