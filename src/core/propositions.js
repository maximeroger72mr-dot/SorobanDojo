/**
 * Propositions pour compléter la séance du jour, puis après la séance (« Et maintenant ? »).
 * Fonctions pures : elles reçoivent les données de progression et la date.
 *
 *  - UNE planche, avec un objectif pédagogique clair. Quand elle est faite, la suivante prend
 *    sa place (pas forcément plus dure : renforcer, automatiser, consolider, endurance, un cran
 *    au-dessus…). Dans les juku, la feuille d'exercices est la base du travail.
 *  - un flash anzan réglé sur le niveau, lancé directement ;
 *  - un jeu lancé directement (bonne variante), ou parfois le défi de la semaine.
 *  - pour un objectif de temps élevé : d'autres planches, un drill (record à portée), un
 *    examen blanc.
 * Rien de ce qui a déjà été fait aujourd'hui n'est reproposé.
 *
 * Durées : estimées sur la vitesse réelle de l'apprenant (temps par chiffre de ses feuilles).
 */

import { NIVEAUX, cpm, mediane } from './maitrise.js';
import { nomMotif, diagnosticPincee } from './motifs.js';
import { libellesModes, gesteTravaillable } from './colonneGeste.js';
import { gestesLents, chiffresAppris, lignesAcquises, formatExamen, anzanAdapte, estValide, defiSemaine, famillesApprises, coursMultiplicationAtteint, drillValide } from './parcours.js';
import { catalogueDrills, tempsClassement, CLASSEMENT } from './drills.js';
import { examenDeLaSemaine, formatSemaine, minutesBlanc, MINUTES_BLANC_SPRINT, sixiemeKyuPasse } from './examen.js';
import { semaineISO } from './hasard.js';
import { CIRCUIT, formatCircuit, cleCircuit } from './circuit.js';
import { produitsARetravailler } from './tables.js';

const jourNum = (date) => Math.floor(new Date(`${date}T12:00`).getTime() / 86400000);
const sessionsDu = (d, date) => d.sessions.filter((s) => s.date === date);

/** Temps par chiffre de l'apprenant sur ses feuilles (médiane des 10 dernières), 3 s par défaut. */
export function secondesParChiffre(d) {
  const t = (d.feuilles ?? []).slice(-10).map((f) => f.t).filter((x) => x > 0);
  return Math.min(8, Math.max(0.6, mediane(t) ?? 3));
}

/** Durée d'une planche : le calcul, plus l'écriture des réponses (5 s par colonne). */
export const minutesPlanche = (d, p) => Math.max(2, Math.round((p.colonnes * (p.lignes * p.chiffres * secondesParChiffre(d) + 5)) / 60));

/** Durée maximale d'une planche proposée (minutes) : au-delà, on retire des colonnes, puis des lignes. */
export const MINUTES_PLANCHE_MAX = 10;
export function plafonner(d, p, max = MINUTES_PLANCHE_MAX) {
  let { colonnes, lignes } = p;
  const m = () => minutesPlanche(d, { ...p, colonnes, lignes });
  while (m() > max && colonnes > 4) colonnes -= 1;
  while (m() > max && lignes > 4) lignes -= 1;
  return { ...p, colonnes, lignes };
}

/**
 * Durée visée pour UNE planche (minutes) : un quart de l'objectif du jour, de 4 à 8 minutes.
 * Toutes les planches durent à peu près autant : c'est le nombre de colonnes qui s'adapte à la
 * vitesse mesurée, pas la longueur des nombres. Deux feuilles de même format se comparent, et le
 * temps se projette sur celui de l'examen.
 */
export const dureePlanche = (d) => Math.max(4, Math.min(8, Math.round((d.reglages?.objectifMinutes ?? 25) / 4)));

/** Nombre de colonnes pour que la planche dure `minutes` (3 à 20). */
export function colonnesPour(d, { lignes, chiffres }, minutes = dureePlanche(d)) {
  return Math.max(3, Math.min(20, Math.floor((minutes * 60) / (lignes * chiffres * secondesParChiffre(d) + 5))));
}

/**
 * Formats des planches, d'après les sujets d'examen :
 *  - 'vise'    : le format du grade visé (le prochain kyū), dans la limite de ce que les leçons
 *                validées ont appris (jamais plus de chiffres, jamais de colonnes plus longues) ;
 *  - 'suivant' : le format du grade d'après, pour préparer la suite (au plus 1 chiffre et 2
 *                lignes de plus que le format visé) ;
 *  - 'court'   : un chiffre et des lignes de moins, pour la vitesse.
 * Sur le cycle des propositions : environ 70 % au format visé, 15 % au suivant, 15 % court.
 */
export function formatsPlanche(d) {
  const ch = chiffresAppris(d);
  const li = lignesAcquises(d);
  const v = formatExamen(d);
  const s = formatExamen(d, 1);
  const vise = { chiffres: Math.max(1, Math.min(v.chiffres, ch)), lignes: Math.min(v.lignes, li), grade: v.grade };
  const suivant = { chiffres: Math.max(1, Math.min(s.chiffres, ch + 1, vise.chiffres + 1)), lignes: Math.min(s.lignes, vise.lignes + 2), grade: s.grade };
  const court = { chiffres: Math.max(1, vise.chiffres - 1), lignes: Math.max(3, Math.min(4, vise.lignes - 1)), grade: v.grade };
  return { vise, suivant, court };
}

/**
 * Planche sur UN geste (seul ou parmi sa famille) : au plus 4 chiffres. Au-delà, trouver des
 * colonnes où le geste revient assez souvent demande plusieurs secondes de calcul ; le geste,
 * lui, ne change pas avec la longueur des nombres.
 */
export const CHIFFRES_GESTE_MAX = 4;
const pourGeste = (f) => ({ ...f, chiffres: Math.min(f.chiffres, CHIFFRES_GESTE_MAX) });

const decrire = (f) => `${f.chiffres} chiffre${f.chiffres > 1 ? 's' : ''}, ${f.lignes} lignes`;

/**
 * Les planches possibles, dans l'ordre de priorité pédagogique ; chacune a un id stable, pour
 * savoir si elle a été faite aujourd'hui (session « planches » avec reglages.proposition).
 * @param {Array<{cle}>} difficiles  gestes en difficulté (erreurs avérées), voir motifsEnDifficulte
 */
export function planchesPossibles(d, difficiles = [], date = null) {
  if (!estValide(d, 'p1-3') && !d.reglages?.decouverte) return [];
  const ch = chiffresAppris(d);
  const { vise, suivant, court } = formatsPlanche(d);
  const nomVise = vise.grade.nom;
  const liste = [];
  // Pincée (6 à 9 d'un seul mouvement) : plus de 30 % d'erreurs sur ces gestes, on la reprend à part.
  const pincee = diagnosticPincee(d.motifs);
  if (pincee.alerte) {
    liste.push({ id: 'pincee', but: 'Rattraper', titre: 'Planche « pincée pure »', cible: 'pincee', chiffres: Math.min(2, ch), lignes: 6, colonnes: 8,
      objectif: `Rattraper la pincée : ${Math.round(pincee.taux * 100)} % d'erreurs sur vos 6, 7, 8, 9 posés ou retirés. Des gestes directs seulement, lentement : l'index et le pouce bougent ENSEMBLE.` });
  }
  const faible = difficiles.find((m) => !m.cle.endsWith(':direct'));
  if (faible) {
    liste.push({ id: `renforcer:${faible.cle}`, but: 'Renforcer', titre: `Planche « ${nomMotif(faible.cle)} »`, cible: faible.cle, mode: 'seul', format: 'vise', ...pourGeste(vise),
      objectif: `Renforcer un geste qui se trompe : toutes les colonnes justes, sans chercher la vitesse.` });
  }
  // 0.40.17 : les 3 gestes les plus lents (avant 2) : quand le plus lent est déjà dans la séance, il
  // ne restait qu'un geste à proposer en complément, chaque jour le même.
  const lents = gestesLents(d, 3);
  for (const [k, lent] of lents.entries()) {
    // La cible : le premier palier de vitesse AU-DESSUS de la vitesse actuelle (jamais en dessous).
    const suivant = NIVEAUX.filter((n) => n.temps && n.temps.addsub < lent.ev.temps).map((n) => n.temps.addsub).sort((a, b) => b - a)[0];
    const quel = k === 0 ? 'votre geste le plus lent' : 'un de vos gestes les plus lents';
    liste.push({ id: `automatiser:${lent.cle}`, but: 'Automatiser', titre: `Planche « ${nomMotif(lent.cle)} »`, cible: lent.cle, mode: 'seul', format: 'vise', ...pourGeste(vise),
      objectif: suivant ? `Automatiser ${quel} : viser ${cpm(suivant)} CPM (vous êtes à ${cpm(lent.ev.temps)}).` : `Automatiser ${quel} (${cpm(lent.ev.temps)} CPM) : un rythme égal, sans réfléchir.` });
  }
  // Le geste le plus lent au milieu des autres amis de sa famille : le reconnaître parmi ses voisins.
  // 0.47 : pas pour une cascade (pas de « voisins » : la simulation affichait « +null parmi les cascade »).
  if (lents[0] && gesteTravaillable(lents[0].cle)) {
    const noms = libellesModes(lents[0].cle);
    liste.push({ id: `famille:${lents[0].cle}`, but: 'Reconnaître', titre: `Planche « ${noms.famille} »`, cible: lents[0].cle, mode: 'famille', format: 'vise', ...pourGeste(vise),
      objectif: `Reconnaître le geste parmi ses voisins : ${noms.famille}, avec des pièges. Regardez la tige avant chaque geste.` });
  }
  liste.push({ id: 'consolider', but: 'Consolider', titre: `Planche au format du ${nomVise}`, cible: 'appris', format: 'vise', ...vise,
    objectif: `Le format de l'examen visé (${decrire(vise)}), tous vos gestes mélangés : il faut CHOISIR le bon geste à chaque ligne.` });
  liste.push({ id: 'endurance', but: 'Endurance', titre: `Planche au format du ${nomVise} · régularité`, cible: 'appris', format: 'vise', ...vise,
    objectif: `Toujours le format du ${nomVise} (${decrire(vise)}) : le même rythme de la première à la dernière colonne.` });
  if (suivant.chiffres !== vise.chiffres || suivant.lignes !== vise.lignes) {
    liste.push({ id: 'cran', but: 'Préparer la suite', titre: `Planche au format du ${suivant.grade.nom}`, cible: 'appris', format: 'suivant', ...suivant,
      objectif: `Le format du grade d'après (${decrire(suivant)}) : la justesse d'abord, la vitesse suivra.` });
  }
  liste.push({ id: 'vitesse', but: 'Vitesse', titre: 'Planche courte et rapide', cible: 'appris', format: 'court', ...court,
    objectif: `Vitesse : des colonnes courtes (${decrire(court)}), le plus vite possible sans erreur.` });
  // Varier : une planche ciblée (un geste), puis une mélangée, en alternance ; le jour décide par
  // laquelle on commence. Bien faire un geste seul ne suffit pas, il faut le refaire au milieu des autres.
  const melangees = new Set(['consolider', 'endurance', 'cran', 'vitesse']);
  const ciblees = liste.filter((p) => !melangees.has(p.id));
  const autres = liste.filter((p) => melangees.has(p.id));
  const [a, b] = jourNum(date ?? '2026-01-01') % 2 ? [autres, ciblees] : [ciblees, autres];
  let alterne = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) alterne.push(a[i]); if (b[i]) alterne.push(b[i]); }
  // Une fois le 6e kyū passé, l'examen complet de la semaine dit le format ; le gros du volume va
  // aux planches CIBLÉES sur les difficultés (gestes faibles, puis lents), les mélangées ensuite.
  if (sixiemeKyuPasse(d)) alterne = [...ciblees, ...autres];
  // Toutes à peu près de la même durée : le nombre de colonnes suit la vitesse mesurée.
  return alterne.map(({ grade: g, ...p }) => {
    const colonnes = colonnesPour(d, p);
    return { ...p, grade: g?.id ?? null, colonnes, minutes: minutesPlanche(d, { ...p, colonnes }) };
  });
}

const planchesFaites = (d, date) => new Set(sessionsDu(d, date).filter((s) => s.module === 'planches').map((s) => s.reglages?.proposition).filter(Boolean));

/** Une proposition de planche, prête à lancer (aller). */
const versPlanche = (p) => ({
  type: 'planche', id: p.id, titre: p.titre, but: p.but, detail: p.objectif, minutes: p.minutes,
  aller: ['planches', { cible: p.cible, mode: p.mode, chiffres: p.chiffres, lignes: p.lignes, colonnes: p.colonnes, proposition: p.id, objectif: p.objectif, format: p.format, auto: true }],
});

/** Les n prochaines planches non faites aujourd'hui (la liste tourne : la suivante prend la place). */
export function prochainesPlanches(d, date, difficiles = [], n = 1, exclure = []) {
  const faites = planchesFaites(d, date);
  // Pas deux fois le même geste dans la séance (la priorité du jour le travaille déjà).
  let restantes = planchesPossibles(d, difficiles, date).filter((p) => !faites.has(p.id) && !exclure.includes(p.cible));
  // 0.40.17 : roulement. La même planche revenait chaque jour en tête (« −1 petit ami » 7 jours sur 7 :
  // le geste le plus lent ne change pas d'un jour à l'autre). Une planche faite hier passe en dernier ;
  // en tête, une des 4 premières, à tour de rôle (cycle de 4 jours). Un geste qui se trompe
  // (« Renforcer », « pincée ») garde la première place : il faut le reprendre tant qu'il se trompe.
  if (date) {
    const hier = planchesFaites(d, new Date(new Date(`${date}T12:00`).getTime() - 86400000).toISOString().slice(0, 10));
    restantes = [...restantes.filter((p) => !hier.has(p.id)), ...restantes.filter((p) => hier.has(p.id))];
    const fixe = restantes[0] && (restantes[0].but === 'Rattraper' || restantes[0].but === 'Renforcer') ? 1 : 0;
    // (rangées par id : l'ordre de planchesPossibles change selon la parité du jour, il fausserait le tour)
    const tete = restantes.slice(fixe, fixe + 4).sort((x, y) => (x.id < y.id ? -1 : 1));
    if (tete.length > 1) {
      const choisie = tete[jourNum(date) % tete.length];
      restantes = [...restantes.slice(0, fixe), choisie, ...restantes.slice(fixe).filter((p) => p !== choisie)];
    }
  }
  return restantes.slice(0, n).map(versPlanche);
}

/** Flash anzan réglé sur le niveau (après « Gestes directs à 2 et 3 chiffres »). */
export function anzanPropose(d, date) {
  if (!estValide(d, 'p1-4') && !d.reglages?.decouverte) return null;
  if (sessionsDu(d, date).some((s) => s.module === 'anzan')) return null;
  const a = anzanAdapte(d);
  return { type: 'anzan', titre: 'Flash anzan', but: 'Calcul de tête', minutes: 3,
    detail: `${a.questions} calculs de tête de ${a.termes} nombres à ${a.chiffres} chiffre${a.chiffres > 1 ? 's' : ''}, ${a.duree.toLocaleString('fr-FR')} s par nombre : réglé sur votre niveau.`,
    aller: ['anzan', { ...a, auto: true }] };
}

/** Le jeu, lancé directement dans la bonne variante ; parfois le défi de la semaine à la place. */
/**
 * Feuille de la semaine (0.38.3) : le même sujet court toute la semaine, à battre chaque jour
 * (l'émulation d'un juku, contre soi-même). Proposée chaque jour où elle n'est pas encore faite.
 */
export function feuilleSemaine(d, date) {
  if (!estValide(d, 'p1-3')) return null;
  if (sessionsDu(d, date).some((s) => s.module === 'defis' && ['semaine', 'sans-filet'].includes(s.mode))) return null;
  const semaine = semaineISO(date).cle;
  const tentee = d.sessions.some((s) => s.module === 'defis' && ['semaine', 'sans-filet'].includes(s.mode) && semaineISO(s.date).cle === semaine);
  // 0.40.17 : déjà tentée cette semaine : un jour sur deux seulement (pas le lendemain d'un essai).
  // Avant, elle revenait chaque jour dans « Pour compléter ».
  const hier = new Date(new Date(`${date}T12:00`).getTime() - 86400000).toISOString().slice(0, 10);
  if (tentee && d.sessions.some((s) => s.module === 'defis' && ['semaine', 'sans-filet'].includes(s.mode) && s.date === hier)) return null;
  const r = d.records[defiSemaine(d, date).cle];
  return { type: 'defi', titre: 'Feuille de la semaine', but: 'Se mesurer', minutes: 5,
    detail: !tentee ? 'le même sujet toute la semaine : tentez-la une première fois pour avoir votre repère' : r?.dureeMs ? `le même sujet que les autres jours : battez votre temps (${Math.round(r.dureeMs / 1000)} s)` : 'le même sujet que les autres jours : faites mieux qu\'hier',
    aller: ['defis', { semaine: true }] };
}

/**
 * 0.61 : le circuit (planches, lièvre et marathon mêlés), en complément seulement, un jour sur
 * trois, jamais deux jours de suite (pour ne pas le proposer TOUJOURS). Toujours ouvert dans « Se mesurer ».
 */
export function circuitPropose(d, date) {
  const f = formatCircuit(d);
  if (!f || !estValide(d, 'p1-4')) return null;
  if (jourNum(date) % 3 !== 0) return null;
  const hier = new Date(new Date(`${date}T12:00`).getTime() - 86400000).toISOString().slice(0, 10);
  if (d.sessions.some((s) => s.module === 'circuit' && (s.date === date || s.date === hier))) return null;
  const r = d.records[cleCircuit(f)];
  return { type: 'defi', titre: 'Circuit', but: 'Se mesurer', minutes: CIRCUIT.minutes,
    detail: `planches, lièvre et marathon mêlés, le plus de points possible en ${CIRCUIT.minutes} minutes${r ? ` (record : ${r.points} points)` : ''}`,
    aller: ['circuit', {}] };
}

export function jeuPropose(d, date) {
  // 0.40.4 : à partir du 6e kyū, plus de jeu proposé (le cœur de séance reste sur les feuilles,
  // les marches et l'anzan) ; les jeux restent accessibles depuis le menu.
  if (sixiemeKyuPasse(d)) return null;
  const du = sessionsDu(d, date);
  // (0.38.3 : la feuille de la semaine a sa propre proposition, chaque jour : feuilleSemaine.)
  const f = famillesApprises(d);
  const cible = coursMultiplicationAtteint(d, null) && d.paliers['p6-a']?.valide ? 100 : f.has('grand') ? 10 : 5;
  const jeux = [
    { mode: `complement-${cible}`, titre: `Complément éclair à ${cible}`, detail: `60 s de compléments à ${cible} : ${cible === 5 ? 'le moteur des petits amis' : cible === 10 ? 'le moteur des grands amis' : 'le rendu de monnaie'}.`, aller: ['jeux', { jeu: 'complement', cible }] },
    f.has('petit') && { mode: 'geste', titre: 'Le bon geste', detail: '30 s pour reconnaître le bon ami.', aller: ['jeux', { jeu: 'geste' }] },
    estValide(d, 'p1-4') && { mode: 'chasse', titre: 'Chasse à l\'erreur', detail: '10 colonnes : trouvez le sous-total faux, soroban en main.', aller: ['jeux', { jeu: 'chasse' }] },
    estValide(d, 'p1-a') && { mode: 'survie', titre: 'Survie anzan', detail: 'La chaîne de tête la plus longue possible.', aller: ['jeux', { jeu: 'survie' }] },
  ].filter(Boolean).filter((j) => !du.some((s) => s.module === 'jeux' && s.mode === j.mode));
  if (!jeux.length) return null;
  const j = jeux[jourNum(date) % jeux.length];
  return { type: 'jeu', titre: j.titre, but: 'Jouer', minutes: 2, detail: j.detail, aller: j.aller };
}

/** Le drill dont la médaille suivante est la plus proche (en secondes). */
export function drillAPortee(d, date) {
  if (sessionsDu(d, date).some((s) => s.module === 'drills' && !String(s.mode).startsWith('tables') && s.mode !== 'quotient')) return null;
  let meilleur = null;
  for (const x of catalogueDrills()) {
    const rec = d.records[`drill-${x.id}`];
    if (!rec || !drillValide(d, x.id)) continue;
    for (const c of CLASSEMENT) {
      const ecart = rec.dureeMs - tempsClassement(x, c.id);
      if (ecart > 0) {
        const relatif = ecart / rec.dureeMs;
        if (relatif < 0.25 && (!meilleur || relatif < meilleur.relatif)) meilleur = { drill: x, medaille: c, ecart, relatif };
        break;
      }
    }
  }
  if (!meilleur) return null;
  return { type: 'drill', titre: `Drill : ${meilleur.drill.titre}`, but: 'Record à portée', minutes: 3,
    detail: `Il vous manque ${Math.ceil(meilleur.ecart / 1000)} s pour la médaille ${meilleur.medaille.nom.toLowerCase()}.`,
    aller: ['drills', { drill: meilleur.drill.id }] };
}

/** Examen blanc : le passage de kyū de votre niveau, pour l'entraînement (objectif de temps long). */
export function examenBlanc(d, date) {
  const g = examenDeLaSemaine(d);
  if (!g || sessionsDu(d, date).some((s) => s.module === 'examen')) return null;
  const f = formatSemaine(g, date);
  return { type: 'examen', titre: `Examen blanc · ${g.nom}`, but: 'Conditions d\'examen', minutes: minutesBlanc(f),
    detail: `${f === 'long' ? 'un sujet de 20 minutes' : `deux sprints de ${MINUTES_BLANC_SPRINT} minutes`}, chronométré, comme le jour J : un échec ne coûte rien.`, aller: ['examen', {}] };
}

/** Tables : vos produits à retravailler (une fois la multiplication commencée). */
function tablesProposees(d, date) {
  const n = produitsARetravailler(d.tables ?? {}).length;
  if (!n || sessionsDu(d, date).some((s) => s.module === 'drills' && String(s.mode).startsWith('tables'))) return null;
  return { type: 'tables', titre: 'Mes produits à retravailler', but: 'Tables', minutes: 2, detail: `${n} produit${n > 1 ? 's' : ''} faux ou plus lent${n > 1 ? 's' : ''} que 2,5 s.`, aller: ['drills', { tables: 'lents', auto: true }] };
}

/**
 * Propositions pour compléter : toujours une planche, un flash anzan et un jeu (ou le défi) ;
 * avec beaucoup de temps restant, d'autres planches, un drill, un examen blanc, les tables.
 * @param {number} minutesRestantes  temps restant avant l'objectif du jour (0 : séance finie)
 */
export function propositions(d, date, difficiles = [], minutesRestantes = 0, exclure = []) {
  const liste = [...prochainesPlanches(d, date, difficiles, 1, exclure), anzanPropose(d, date), feuilleSemaine(d, date), circuitPropose(d, date), jeuPropose(d, date)].filter(Boolean);
  let total = liste.reduce((t, x) => t + x.minutes, 0);
  if (minutesRestantes > total) {
    const autres = prochainesPlanches(d, date, difficiles, 3, exclure);
    const extra = [autres[1], drillAPortee(d, date), tablesProposees(d, date), examenBlanc(d, date), autres[2]].filter(Boolean);
    for (const x of extra) {
      if (total >= minutesRestantes) break;
      liste.splice(liste.length - 1, 0, x); // avant le jeu, qui reste en dernier
      total += x.minutes;
    }
  }
  return liste;
}
