/**
 * Le prof : décide, chaque jour, ce qui fait progresser, et le dit franchement.
 *
 *  - decisionDuJour : avancer (nouvelle leçon) ou ancrer (drill sur la dernière leçon). On
 *    n'avance que si la dernière leçon est acquise (juste ET rapide, seuil « débutant ») : cette
 *    condition ne se lève jamais. On attend aussi que l'AVANT-DERNIÈRE leçon soit « acquis
 *    confirmé » ; faute de quoi on ancre, pendant JOURS_ANCRAGE_MAX jours de pratique au plus,
 *    puis on avance quand même (le geste est entré, la vitesse viendra en route).
 *    Après 3 jours d'absence, on reprend en ancrant ; une leçon commencée se termine.
 *  - jeuDuJour : le jeu « bonus » du jour, qui change chaque jour parmi ceux qui ont du sens
 *    au niveau atteint.
 *  - motDuProf : 3 ou 4 phrases : ce qui s'est passé, la décision du jour et pourquoi,
 *    le passage de kyū de la semaine (sans pression), l'objectif.
 *
 * Fonctions pures : elles reçoivent les données de progression (et le prochain sous-palier).
 */

import { matiereEntretien, matieresEntretien, maintienPur, activiteMaintien, NOMS_MATIERES } from './entretien.js';
import { estimerCouts, NOMS_COUT } from './coutGestes.js';
import { SOUS_PALIERS, familleLecon, evaluerLecon, chiffresColonne, pisteDe } from './curriculum.js';
import { evaluer, NIVEAUX, mediane, semDominante, reussiteExigee, detteEffective } from './maitrise.js';
import { famillesApprises, planObjectif, gestesLents, anzanAdapte, formatExamen, grade as gradeDe, gradeAPreparer, blocageParcours } from './parcours.js';
import { GRADES } from './epreuves.js';
import { nomMotif } from './motifs.js';
import { examenDeLaSemaine, resultatSemaine, meilleurPrekyu } from './examen.js';
import { GENERAUX, conseilsVitesse } from './conseils.js';

const jour = (x) => new Date(`${x}T12:00`).getTime();
const ecartJours = (a, b) => Math.round((jour(b) - jour(a)) / 86400000);
const nf = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Jours depuis la dernière séance (null : jamais pratiqué). */
export function joursAbsence(d, date) {
  const dates = d.sessions.map((s) => s.date).filter((x) => x < date).sort();
  return dates.length ? ecartJours(dates.at(-1), date) : null;
}

const LECON_SOROBAN = (sp) => !sp.mental && !['theorie', 'placement', 'lire', 'complement'].includes(sp.type);
const parValidation = (d) => (a, b) => (d.paliers[a.id].valide < d.paliers[b.id].valide ? -1 : d.paliers[a.id].valide > d.paliers[b.id].valide ? 1 : a.ordre - b.ordre);

/** Dernière leçon du parcours soroban validée (la plus récente). */
export function derniereLecon(d, piste = null) {
  // 0.41 : `piste` : la dernière de cette piste (colonnes ou × ÷), pour juger la leçon d'après sur la même.
  return SOUS_PALIERS.filter((sp) => LECON_SOROBAN(sp) && d.paliers[sp.id]?.valide && (!piste || pisteDe(sp) === piste)).sort(parValidation(d)).at(-1) ?? null;
}

/**
 * 0.40.18 : leçons validées restées SOUS L'ARGENT sur leur propre historique (entraînement et
 * révisions) : moins de 90 % de justes, ou trop lentes pour l'argent. Les gestes peuvent être en or
 * ailleurs (planches, marathon) : la leçon, elle, mesure aussi la lecture des nombres longs, les tiges.
 * La plus basse d'abord, puis la plus ancienne. `avant` : seulement les leçons d'avant ce sous-palier.
 */
export function leconsSousArgent(d, avant = null) {
  return SOUS_PALIERS.filter((sp) => LECON_SOROBAN(sp) && !['photo', 'tenir'].includes(sp.type) && d.paliers[sp.id]?.valide && (!avant || sp.ordre < avant.ordre))
    .map((sp) => ({ sp, ev: evaluerLecon(d.paliers[sp.id]?.hist ?? [], sp) }))
    .filter((x) => x.ev.essais >= 8 && x.ev.index < 2)
    .sort((a, b) => a.ev.index - b.ev.index || a.sp.ordre - b.sp.ordre).map((x) => x.sp);
}
/** Porte d'argent : au plus 20 jours de pratique avant d'avancer quand même. */
export const JOURS_PORTE_ARGENT_MAX = 7; // 0.41 : 7 (avant 20) ; 0.55 : filet de sécurité, la porte s'ouvre avant (porteLecon)

/**
 * 0.55 : le BADGE et la PORTE séparés. L'argent (90 % de justes) dit « vous maîtrisez » : il reste
 * l'objectif, travaillé en rattrapage. La porte, qui bloque la leçon suivante, dit « vous pouvez avancer
 * sans danger » : la justesse qui suffit pour l'examen préparé, avec une marge.
 *  - Erreur par chiffre que tolère l'examen : 1 − seuil^(1 / chiffres d'un mitorizan) ; on en garde
 *    MARGE_PORTE (en examen, on va plus vite et sous pression), rapportée aux chiffres d'une colonne de
 *    la leçon. Jamais plus que l'argent. Au début du parcours, l'examen du 7e kyū (avant, 2 chiffres sur
 *    5 lignes à 30 % de réussite : il ne dit rien). Colonnes de 15 chiffres : 75 % avant le 7e kyū,
 *    87 % vers le 6e, 90 % (l'argent) à partir du 5e.
 *  - Un geste de la leçon qui accroche (erreurs avérées ou probables sur LUI, voir maitrise.detteEffective) :
 *    la porte reste fermée, c'est le moment de le corriger avant de construire dessus.
 *  - Erreurs diffuses (lecture, tige, nombres longs) : la porte s'ouvre au seuil, ou après
 *    COLONNES_PORTE colonnes faites sur la leçon pendant la porte (on compte le travail, pas les jours).
 */
export const MARGE_PORTE = 0.75;
export const KYU_PORTE_MIN = 7;
export const COLONNES_PORTE = 20;
const SEUIL_GESTE = 2; // = progression.SEUIL_DIFFICULTE (un geste « en difficulté »)

/** Kyū dont l'examen fixe la justesse de la porte (le kyū préparé, au plus bas le 7e). */
export function kyuPorte(d) {
  const g = gradeAPreparer(d);
  const n = g ? Number(String(g.id).replace(/^j/, '')) : NaN;
  return Number.isFinite(n) ? Math.min(KYU_PORTE_MIN, n) : null;
}

/** Justesse (part de colonnes justes) qui ouvre la porte d'une leçon. */
export function reussitePorte(d, sp) {
  const c = chiffresColonne(sp);
  const argent = reussiteExigee(NIVEAUX[2], c);
  const k = kyuPorte(d);
  const g = k ? GRADES.find((x) => x.id === String(k)) : null;
  if (!c || !g?.mitori) return argent;
  const e = 1 - g.seuil ** (1 / (g.mitori.lignes * g.mitori.chiffres));
  return Math.min(argent, Math.floor(1000 * (1 - MARGE_PORTE * e) ** c) / 1000);
}

/** Le geste de la leçon qui accroche (le plus endetté), ou null si les erreurs sont diffuses. */
export function gesteAccroche(d, sp) {
  return gestesLecon(sp).map((c) => ({ c, dette: detteEffective(d.motifs?.[c]) }))
    .filter((x) => x.dette > SEUIL_GESTE).sort((a, b) => b.dette - a.dette)[0]?.c ?? null;
}

/**
 * Colonnes faites sur une leçon après une date (la date exclue : le jour où la porte s'est fermée) : la
 * leçon elle-même, ou un marathon sur ses gestes (l'automatisation d'une leçon trop lente).
 */
const surLecon = (sp) => (s) => (s.module === 'lecons' && s.reglages?.sousPalier === sp.id)
  || (s.module === 'rythme' && s.reglages?.cibles?.length && s.reglages.cibles.every((c) => (sp.cibles ?? []).includes(c)));
const colonnesApres = (d, sp, date) => d.sessions.filter((s) => s.date > date && surLecon(sp)(s)).reduce((t, s) => t + (s.total ?? 0), 0);

/**
 * Porte d'une leçon restée sous l'argent, fermée depuis `depuis` (date).
 * @returns {{ ouverte:boolean, par?:'seuil'|'colonnes', geste?:string|null, seuil:number, reussite:number, reste?:number }}
 */
export function porteLecon(d, sp, depuis) {
  const h = d.paliers[sp.id]?.hist ?? [];
  const ev = evaluerLecon(h, sp);
  const seuil = reussitePorte(d, sp);
  const reussite = ev.reussite ?? 0;
  const geste = gesteAccroche(d, sp);
  if (geste) return { ouverte: false, geste, seuil, reussite };
  // La vitesse, elle, reste celle de l'argent (déjà large : l'allure du grade, 3 s par geste au début).
  const lent = evaluerLecon(h.map((x) => ({ ...x, ok: 1 })), sp).index < 2;
  if (reussite >= seuil && !lent) return { ouverte: true, par: 'seuil', seuil, reussite };
  const faites = depuis ? colonnesApres(d, sp, depuis) : 0;
  if (faites >= COLONNES_PORTE) return { ouverte: true, par: 'colonnes', seuil, reussite };
  return { ouverte: false, geste: null, lent: reussite >= seuil && lent, seuil, reussite, reste: COLONNES_PORTE - faites };
}

/**
 * Ce qu'on fait derrière la porte : un geste qui accroche se travaille seul (marathon sur lui) ; des
 * erreurs diffuses, à la leçon elle-même (ce sont ses colonnes qui comptent pour ouvrir la porte).
 */
const actionPorte = (sp, p) => (p.geste
  ? { aller: ['rythme', { jeu: 'marathon', cibles: [p.geste], lignes: 30, auto: true }], cibles: [p.geste] }
  : p.lent ? { ...ancrage(sp), cibles: sp.cibles }
    : { aller: ['lecons', { sousPalier: sp.id, onglet: 'entrainement' }], cibles: sp.cibles });

const detailPorte = (p) => (p.geste ? `le geste ${nomMotif(p.geste)} à corriger` : p.lent ? 'la vitesse à gagner' : `${Math.round(100 * p.reussite)} % de justes, ${Math.round(100 * p.seuil)} pour avancer`);

/** Pourquoi on reste sur une leçon, et ce qui fait avancer, en clair (sans parler de porte). */
function raisonPorte(sp, suivante, p) {
  const pct = (x) => Math.round(100 * x);
  if (p.geste) return `On consolide « ${sp.titre} » avant « ${suivante} » : le geste ${nomMotif(p.geste)} accroche encore. On le corrige avant d'en construire d'autres dessus.`;
  if (p.lent) return `On automatise « ${sp.titre} » avant « ${suivante} » : la justesse y est, la vitesse pas encore. « ${suivante} » s'ouvre à l'allure de l'argent, ou après ${p.reste} colonne${p.reste > 1 ? 's' : ''} de plus sur ses gestes.`;
  return `On consolide « ${sp.titre} » avant « ${suivante} » : ${pct(p.reussite)} % de justes, il en faut ${pct(p.seuil)}. « ${suivante} » s'ouvre dès ${pct(p.seuil)} %, ou après ${p.reste} colonne${p.reste > 1 ? 's' : ''} de plus sur cette leçon.`;
}
/**
 * 0.41 : combien de colonnes justes d'affilée faut-il pour passer en argent (ou au niveau visé) ?
 * Simulation sur la fenêtre des 30 derniers essais, au temps habituel. null : hors d'atteinte en 60.
 */
export function colonnesPourNiveau(d, sp, cible = 2) {
  const hist = [...(d.paliers[sp.id]?.hist ?? [])];
  const t = evaluerLecon(hist, sp).temps;
  for (let k = 0; k <= 60; k++) {
    if (evaluerLecon(hist, sp).index >= cible) return k;
    hist.push({ ok: 1, t: t ?? 1 });
  }
  return null;
}
/** « encore environ 12 colonnes justes, soit 2 séances » (0.41). */
export function resteEnClair(d, sp, cible = 2) {
  const k = colonnesPourNiveau(d, sp, cible);
  if (k === null || k === 0) return '';
  const seances = Math.max(1, Math.round(k / 10));
  return ` Encore environ ${k} colonne${k > 1 ? 's' : ''} juste${k > 1 ? 's' : ''} d'affilée, soit ${seances} séance${seances > 1 ? 's' : ''}.`;
}

/** Avant-dernière leçon du parcours soroban validée (null s'il n'y en a qu'une). */
export function avantDerniereLecon(d) {
  return SOUS_PALIERS.filter((sp) => LECON_SOROBAN(sp) && d.paliers[sp.id]?.valide).sort(parValidation(d)).at(-2) ?? null;
}

/**
 * Jours de pratique d'automatisation, au plus, avant d'ouvrir la leçon suivante malgré tout :
 * une leçon validée mais restée en argent (acquis débutant) s'automatise d'abord ; au-delà, on
 * avance quand même (le geste est entré, la vitesse viendra en route).
 */
export const JOURS_AUTOMATISATION_MAX = 7; // 0.41 : 7 jours de pratique au plus derrière une porte (avant 10)
export const JOURS_ANCRAGE_MAX = JOURS_AUTOMATISATION_MAX;

/** Jours de pratique depuis la validation de la dernière leçon (aujourd'hui non compris). */
export function joursDepuisDerniereLecon(d, date) {
  const derniere = derniereLecon(d);
  if (!derniere) return 0;
  const v = d.paliers[derniere.id].valide;
  return new Set(d.sessions.map((s) => s.date).filter((x) => x > v && x < date)).size;
}

/**
 * Niveau atteint sur une leçon (index de maitrise.NIVEAUX) : le meilleur de deux mesures.
 *  - l'historique de la leçon elle-même (ses exercices) ;
 *  - pour une leçon de colonnes, le niveau de TOUS ses gestes sur la carte de maîtrise : des
 *    gestes passés en or ailleurs (planches, marathon, lièvre) valent une leçon confirmée, même
 *    si l'on n'a pas refait la leçon depuis.
 * @returns {{ index:number, essais:number, manque:string[] }}
 */
export function niveauLecon(d, sp) {
  const ev = evaluerLecon(d.paliers[sp.id]?.hist ?? [], sp);
  const cibles = (sp.type ?? 'addsub') === 'addsub' ? (sp.cibles ?? []).filter((c) => !c.endsWith(':direct')) : [];
  if (!cibles.length) return ev;
  const gestes = Math.min(...cibles.map((c) => evaluer(d.motifs?.[c]?.hist ?? [], 'addsub').index));
  return gestes > ev.index ? { ...ev, index: gestes, essais: Math.max(ev.essais, 8), manque: [] } : ev;
}

/** Gestes d'une leçon de colonnes (sans les gestes directs, sauf s'il n'y a qu'eux). */
export function gestesLecon(sp) {
  if (!sp || (sp.type ?? 'addsub') !== 'addsub') return [];
  const amis = (sp.cibles ?? []).filter((c) => !c.endsWith(':direct'));
  return amis.length ? amis : (sp.cibles ?? []);
}

/** Leçons d'une étape validées mais pas encore en or (mesurées), la moins avancée d'abord. */
export function leconsADorer(d, palier) {
  return palier.sousPaliers.map((x) => SOUS_PALIERS.find((sp) => sp.id === x.id)).filter((sp) => sp && LECON_SOROBAN(sp) && d.paliers[sp.id]?.valide)
    .map((sp) => ({ sp, n: niveauLecon(d, sp) })).filter((x) => x.n.essais >= 8 && x.n.index < 3)
    .sort((a, b) => a.n.index - b.n.index || a.sp.ordre - b.sp.ordre).map((x) => x.sp);
}

/**
 * Porte « or » en fin d'étape, version souple À PARTIR DES GRANDS AMIS (étapes p3 et suivantes) :
 * on garde 10 jours de pratique au plus, mais on passe aussi dès que toutes les leçons de l'étape
 * sont au moins en ARGENT et que le VOLUME de l'étape est fait : depuis la fin de l'étape, autant
 * d'exercices sur soroban que l'étape en comptait dans ses leçons. Avant (gestes directs, petits
 * amis), la porte reste l'or.
 */
// 0.41 : plus d'étape stricte (l'or partout) : partout, l'argent avec le volume de l'étape suffit ;
// l'or se travaille ensuite dans les blocs de vitesse. Avant : p0 à p2 exigeaient l'or (6 jours sur p2-1).
export const ETAPES_PORTE_STRICTE = [];
const MODULES_SOROBAN = ['lecons', 'planches', 'rythme', 'revisions', 'drills', 'defis', 'examen', 'muldiv', 'jeux'];
export function volumeEtape(d, palier) {
  const lecons = palier.sousPaliers.map((x) => SOUS_PALIERS.find((sp) => sp.id === x.id)).filter((sp) => sp && LECON_SOROBAN(sp));
  const fin = lecons.map((sp) => d.paliers[sp.id]?.valide).filter(Boolean).sort().at(-1) ?? null;
  const vise = lecons.reduce((t, sp) => t + (sp.repetitions ?? 0), 0);
  const fait = fin ? d.sessions.filter((s) => s.date > fin && MODULES_SOROBAN.includes(s.module)).reduce((t, s) => t + (s.total ?? 0), 0) : 0;
  return { fait, vise, ok: fait >= vise };
}

/** Exercice d'automatisation d'une leçon : marathon sur ses gestes, ou entraînement de la leçon. */
function ancrage(sp) {
  return sp.type === 'addsub'
    ? { aller: ['rythme', { jeu: 'marathon', cibles: sp.cibles, lignes: 30, auto: true }], detail: `30 lignes de marathon sur les gestes de « ${sp.titre} »`, cibles: sp.cibles }
    : { aller: ['lecons', { sousPalier: sp.id, onglet: 'entrainement' }], detail: `entraînement de « ${sp.titre} »` };
}

/**
 * Avancer ou automatiser ?
 *  - une leçon commencée se termine (on peut n'en faire qu'une partie par jour) ;
 *  - à l'intérieur d'une étape, la dernière leçon validée doit être en ARGENT pour ouvrir la
 *    suivante ; sinon on l'AUTOMATISE (volume, vitesse, mélangé) ;
 *  - en fin d'étape (petits amis, grands amis…), toutes ses leçons passent en OR avant l'étape
 *    suivante ; au-delà de JOURS_AUTOMATISATION_MAX jours de pratique, on avance quand même ;
 *  - après 3 jours d'absence, on reprend en douceur.
 * @param {object|null} prochain  prochain sous-palier du parcours soroban (lecons.prochainSousPalier)
 * @returns {{ type: 'lecon'|'automatiser'|'revision', titre, detail, raison, aller, minutes, sp?, cibles? }}
 */
export function decisionDuJour(d, date, prochain) {
  const absence = joursAbsence(d, date);
  let derniere = derniereLecon(d);
  const dejaCommence = !!derniere;
  if (prochain && (d.paliers[prochain.id]?.reps ?? 0) > 0) {
    return { type: 'lecon', titre: 'Leçon', detail: prochain.titre, raison: `Vous avez commencé « ${prochain.titre} » : on la continue.`, aller: ['lecons', { sousPalier: prochain.id }], minutes: 15, sp: prochain };
  }
  if (derniere && absence !== null && absence >= 3) {
    const a = ancrage(derniere);
    return { type: 'automatiser', titre: 'Reprise en douceur', ...a, raison: `${absence} jours sans soroban : pas de nouvelle leçon aujourd'hui, on réveille les gestes de « ${derniere.titre} ».`, minutes: 10, sp: derniere, reprise: true };
  }
  // 0.41 : les portes se jugent sur la dernière leçon de la MÊME piste (colonnes, ou × ÷).
  if (prochain) derniere = derniereLecon(d, pisteDe(prochain));
  if (derniere && prochain) {
    const ev = niveauLecon(d, derniere);
    const jours = joursDepuisDerniereLecon(d, date);
    // Sous l'argent : on ne peut pas avancer (la leçon n'est pas vraiment acquise).
    // 0.41 : 7 jours de pratique au plus ; ensuite la leçon suivante s'ouvre, et celle-ci reste en
    // rattrapage (5 min un jour sur deux, voir la séance). Avant, la porte se réarmait à chaque leçon :
    // jusqu'à 25 jours d'affilée sans rien de nouveau.
    // 0.55 : la leçon suivante attend la PORTE (justesse du grade préparé, geste qui accroche), plus l'argent.
    const porte = ev.essais >= 8 && ev.index < 2 && jours < JOURS_AUTOMATISATION_MAX ? porteLecon(d, derniere, d.paliers[derniere.id].valide) : null;
    if (porte && !porte.ouverte) {
      return { type: 'automatiser', titre: 'Automatiser', ...actionPorte(derniere, porte), sp: derniere, minutes: 10, cible: porte.lent ? 'argent' : 'porte', seuilPorte: porte.seuil, geste: porte.geste, porteArgent: !porte.lent,
        detail: `« ${derniere.titre} » · ${detailPorte(porte)}`,
        raison: raisonPorte(derniere, prochain.titre, porte) };
    }
    // Fin d'étape : avant d'ouvrir l'étape suivante, toutes ses leçons passent en or (la moins
    // avancée d'abord), pendant JOURS_AUTOMATISATION_MAX jours de pratique au plus. À l'intérieur
    // d'une étape, l'argent suffit pour passer à la leçon suivante.
    if (prochain.palier.id !== derniere.palier.id && jours < JOURS_AUTOMATISATION_MAX) {
      const aDorer = leconsADorer(d, derniere.palier);
      const souple = !ETAPES_PORTE_STRICTE.includes(derniere.palier.id);
      const vol = souple ? volumeEtape(d, derniere.palier) : null;
      const sortieArgent = souple && vol.ok && aDorer.every((x) => niveauLecon(d, x).index >= 2);
      if (aDorer.length && !sortieArgent) {
        const sp = aDorer[0];
        const reste = JOURS_AUTOMATISATION_MAX - jours;
        // 0.38 : où en est la porte, d'un coup d'œil (« 2 leçons sur 3 en or »).
        const total = derniere.palier.sousPaliers.map((x) => SOUS_PALIERS.find((y) => y.id === x.id)).filter((y) => y && LECON_SOROBAN(y) && d.paliers[y.id]?.valide).length;
        const enOr = Math.max(0, total - aDorer.length);
        return { type: 'automatiser', titre: 'Automatiser', ...ancrage(sp), sp, minutes: 10, cible: 'or', finEtape: true, porte: { enOr, total },
          detail: `« ${sp.titre} » · porte de l'étape : ${enOr} leçon${enOr > 1 ? 's' : ''} sur ${total} en or`,
          raison: `L'étape « ${derniere.palier.titre} » est terminée : avant la suivante, on passe ses leçons en or (${aDorer.length} restante${aDorer.length > 1 ? 's' : ''}). L'étape suivante s'ouvre dès l'or partout${souple ? `, ou dès que tout est en argent avec le volume de l'étape fait (${vol.fait} exercices sur ${vol.vise})` : ''}, et au plus tard dans ${reste} jour${reste > 1 ? 's' : ''} de pratique.` };
      }
    }
  }
  // 0.40.18 : porte avant chaque NOUVELLE étape : les leçons déjà faites restées sous l'argent sur leur
  // propre historique (même si leurs gestes sont en or ailleurs : la leçon mesure aussi la lecture des
  // nombres longs, les tiges). 0.55 : elles bloquent jusqu'à la porte (porteLecon), plus jusqu'à l'argent.
  if (derniere && prochain && !prochain.mental && joursDepuisDerniereLecon(d, date) < JOURS_PORTE_ARGENT_MAX) {
    const nouvelleEtape = !SOUS_PALIERS.some((x) => x.palier?.id === prochain.palier?.id && LECON_SOROBAN(x) && d.paliers[x.id]?.valide);
    const bas = (nouvelleEtape ? leconsSousArgent(d, prochain) : []).map((sp) => ({ sp, p: porteLecon(d, sp, d.paliers[derniere.id].valide) })).filter((x) => !x.p.ouverte);
    if (bas.length) {
      const { sp, p } = bas[0];
      const suivante = prochain.palier?.titre ?? prochain.titre;
      return { type: 'automatiser', titre: 'Automatiser', ...actionPorte(sp, p), sp, minutes: 10, cible: p.lent ? 'argent' : 'porte', seuilPorte: p.seuil, geste: p.geste, porteArgent: !p.lent,
        detail: `« ${sp.titre} » · ${detailPorte(p)}`,
        raison: raisonPorte(sp, suivante, p) };
    }
  }
  if (prochain) {
    return { type: 'lecon', titre: 'Nouvelle leçon', detail: prochain.titre, raison: derniere ? `« ${derniere.titre} » est acquise : on avance.`
      // 0.48 : première leçon d'une piste quand l'autre est déjà commencée (la multiplication s'ouvre).
      : dejaCommence ? `Première leçon de la piste ${pisteDe(prochain) === 'muldiv' ? 'multiplication et division' : 'des colonnes'} : elle vient de s'ouvrir.` : 'On commence le parcours.', aller: ['lecons', { sousPalier: prochain.id }], minutes: 15, sp: prochain };
  }
  // Parcours terminé (0.38) : l'entretien se fait AU FORMAT de l'examen (avant : un marathon de
  // 30 lignes à 1 chiffre, sans rapport avec le niveau atteint). Le bloc de vitesse du jour, les
  // marches et l'examen complet de la semaine font le reste.
  // 0.58 (audit 0.57 A4-02) : des leçons restent mais aucune n'est ouverte : le prof dit ce qui bloque.
  const e = entretienDuJour(d, date);
  const blocage = blocageParcours(d);
  return blocage ? { ...e, titre: 'En attendant', attente: true, raison: `${blocage} En attendant : ${e.raison.replace(/^Entretien : /, '')}` } : e;
}

/**
 * Entretien (0.39) : les matières tournent séance par séance (colonnes, ×, ÷, anzan et flash, et le
 * denpyōzan en Zenkoren), une séance sur deux sur la plus en retard ; colonnes au format des dan
 * après le 1er kyū ; maintien pur quand il n'y a plus rien à viser (voir core/entretien.js).
 */
export function entretienDuJour(d, date) {
  const fe = formatExamen(d);
  const fini = !gradeDe(d).prochain;
  const base = { type: 'revision', titre: 'Entretien', minutes: 10 };
  if (maintienPur(d)) {
    const { activite, faible } = activiteMaintien(d, date);
    const g = fe.grade;
    if (activite === 'sprints') {
      const section = faible === 'colonnes' ? 'mitori' : faible;
      return { ...base, detail: `sprint sur la matière la plus faible (${NOMS_MATIERES[faible] ?? faible}), au format du ${g.nom}`, matiere: faible,
        raison: 'Maintien : tout est réussi. Cette semaine, un sprint sur votre matière la plus faible, un rejeu de planche, le flash, et l\'examen complet du week-end.',
        aller: ['epreuves', { grade: g.id, section, auto: true }] };
    }
    if (activite === 'rejeu') {
      return { ...base, detail: 'rejouer votre planche la plus récente au format d\'examen, pour battre son temps', matiere: 'colonnes',
        raison: 'Maintien : la même planche, rejouée, dit si la main garde sa vitesse. Battez votre temps.',
        aller: ['planches', { rejeuRecent: true, chiffres: fe.chiffres, lignes: fe.lignes, auto: true, proposition: 'entretien' }] };
    }
    return { ...base, detail: 'flash anzan : les chaînes de tête, à votre niveau', matiere: 'anzan',
      raison: 'Maintien : l\'anzan s\'entretient aussi, quelques minutes de flash.', aller: ['anzan', { auto: true }] };
  }
  const m = matiereEntretien(d, date);
  const raison = m.raison === 'retard'
    ? `Entretien : une séance sur deux, la matière la plus loin de l'allure visée. Aujourd'hui : les ${NOMS_MATIERES[m.matiere]}.`
    : `Entretien : les matières tournent d'une séance à l'autre (${matieresEntretien(d).map((x) => NOMS_MATIERES[x]).join(', ')}). Aujourd'hui : ${m.matiere === 'colonnes' ? 'les colonnes' : m.matiere === 'anzan' ? 'l\'anzan et le flash' : m.matiere === 'denpyo' ? 'le denpyōzan' : `les ${NOMS_MATIERES[m.matiere]}`}.`;
  if (m.matiere === 'colonnes') {
    if (fini) return { ...base, matiere: 'colonnes', detail: 'une planche au format des dan : colonnes mêlées de 5 à 10 chiffres', raison,
      aller: ['planches', { genre: 'dan', chiffres: 10, lignes: 10, auto: true, proposition: 'entretien' }] };
    return { ...base, matiere: 'colonnes', detail: `une planche au format du ${fe.grade.nom} (${fe.lignes} lignes de ${fe.chiffres} chiffres)`, raison,
      aller: ['planches', { chiffres: fe.chiffres, lignes: fe.lignes, auto: true, proposition: 'entretien' }] };
  }
  if (m.matiere === 'mul' || m.matiere === 'div') {
    return { ...base, matiere: m.matiere, detail: `une feuille de ${NOMS_MATIERES[m.matiere]} au format du ${fe.grade.nom}`, raison,
      aller: ['muldiv', { type: m.matiere, format: 'kyu', mode: 'feuille', nombre: 12, auto: true, proposition: 'entretien' }] };
  }
  if (m.matiere === 'denpyo') {
    return { ...base, matiere: 'denpyo', detail: `le denpyōzan du ${fe.grade.nom} : une liasse de bordereaux, 7 minutes`, raison,
      aller: ['epreuves', { grade: fe.grade.id, section: 'denpyo', auto: true }] };
  }
  return { ...base, matiere: 'anzan', detail: 'anzan et flash : calcul de tête à votre niveau', raison, aller: ['anzan', { auto: true }] };
}

/** Jeu « bonus » du jour : il tourne d'un jour à l'autre parmi ceux qui ont du sens au niveau atteint. */
export function jeuDuJour(d, date) {
  const f = famillesApprises(d);
  const jeux = [
    f.has('petit') && { titre: 'Le bon geste', detail: '30 s pour reconnaître le bon ami', aller: ['jeux', { jeu: 'geste' }], mode: 'geste' },
    { titre: 'Complément éclair', detail: f.has('grand') ? 'compléments à 10 en 60 s' : 'compléments à 5 en 60 s', aller: ['jeux', { jeu: 'complement', cible: f.has('grand') ? 10 : 5 }], mode: 'complement' },
    d.paliers['p1-4']?.valide && { titre: 'Chasse à l\'erreur', detail: '10 colonnes : trouvez le sous-total faux', aller: ['jeux', { jeu: 'chasse' }], mode: 'chasse' },
    d.paliers['p1-a']?.valide && { titre: 'Survie anzan', detail: 'la chaîne de tête la plus longue possible', aller: ['jeux', { jeu: 'survie' }], mode: 'survie' },
    f.has('petit') && { titre: 'Contre-la-montre arcade', detail: 'tenir le plus longtemps possible', aller: ['defis', {}], mode: 'arcade' },
    f.has('grand') && { titre: 'L\'escalier', detail: '10 marches, du facile au boss', aller: ['defis', {}], mode: 'echelle' },
  ].filter(Boolean);
  return jeux[Math.floor(jour(date) / 86400000) % jeux.length];
}

/**
 * Choix d'une formulation parmi plusieurs, stable sur la journée (pas de changement à chaque
 * affichage) mais différente d'un jour à l'autre : le prof ne répète pas toujours la même phrase.
 */
export function variante(date, cle, liste) {
  let h = 0;
  for (const c of `${date}:${cle}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return liste[h % liste.length];
}

/** Bilan des exercices faits aujourd'hui (toutes activités). */
function bilanDuJour(d, date) {
  const du = d.sessions.filter((s) => s.date === date);
  const total = du.reduce((t, s) => t + (s.total ?? 0), 0);
  const justes = du.reduce((t, s) => t + (s.justes ?? 0), 0);
  return { total, justes, taux: total ? justes / total : null };
}

/**
 * Le mot du prof : peu de phrases, mais qui apportent quelque chose.
 *  1. le thème du jour (ce qu'on vient faire, en une phrase) ;
 *  2. ce qui s'est passé (hier, ou déjà aujourd'hui), seulement quand c'est parlant ;
 *  3. un ou deux CONSTATS tirés des données, qui changent d'un jour à l'autre : l'écart de
 *     vitesse qui freine, un progrès mesuré, la distance à l'or, l'erreur qui revient, la
 *     régularité, l'anzan ;
 *  4. un conseil de technique lié au geste du jour ;
 *  5. l'examen blanc (vendredi à dimanche) et l'objectif daté, quand c'est utile.
 * @param {object} decision  resultat de decisionDuJour
 * @param {{ theme?: string, difficiles?: object[], vitesse?: boolean }} o
 */
export function motDuProf(d, date, decision, o = {}) {
  const { theme = null, difficiles = [], examenHorsSeance = false, leconEnBonus = false, examenAuPlan = false } = typeof o === 'object' && o ? o : {};
  const phrases = [];
  const absence = joursAbsence(d, date);
  const v = (cle, liste) => variante(date, cle, liste);
  if (theme) phrases.push(theme);
  // L'examen a pris la place de la leçon : on dit où elle est passée (0.38.4).
  if (leconEnBonus) phrases.push(`La leçon du jour${decision.detail ? ` (« ${decision.detail} »)` : ''} n'est pas oubliée : elle vous attend en tête de « Pour compléter », après l'examen.`);
  if (absence === null) phrases.push('Bienvenue ! Chaque jour, une séance à la durée de votre objectif : échauffement, anzan, révision, leçon, volume ou vitesse.');
  else {
    const veille = d.sessions.filter((s) => s.date < date);
    const derniereDate = veille.at(-1)?.date;
    const du = veille.filter((s) => s.date === derniereDate);
    const total = du.reduce((t, s) => t + (s.total ?? 0), 0);
    const justes = du.reduce((t, s) => t + (s.justes ?? 0), 0);
    const quand = absence === 1 ? 'Hier' : `Il y a ${absence} jours`;
    if (total) {
      const pct = Math.round((100 * justes) / total);
      const commentaire = justes / total < 0.85
        ? v('trop', [' Trop d\'erreurs : aujourd\'hui, la justesse d\'abord, la vitesse ensuite.', ' C\'était brouillon : lisez chaque ligne avant de poser les doigts.', ' Beaucoup d\'erreurs : ralentissez franchement, un geste juste et lent devient vite rapide.'])
        : justes / total >= 0.97 ? v('bien', [' Très propre : vous pouvez pousser la vitesse.', ' Presque sans faute : bravo.', ' Une séance nette.']) : '';
      phrases.push(`${quand} : ${total} exercice${total > 1 ? 's' : ''}, ${pct} % de justes.${commentaire}`);
    }
    if (absence >= 3 && absence < 30) phrases.push(v('retour', ['Content de vous revoir : on reprend en douceur.', 'Une pause de quelques jours, ce n\'est rien : les gestes reviennent vite.']));
  }
  // Ce qui s'est déjà passé AUJOURD'HUI : la séance s'adapte.
  const j = bilanDuJour(d, date);
  if (j.total >= 10) {
    const pct = Math.round(j.taux * 100);
    if (j.taux < 0.8) phrases.push(`Aujourd'hui pour l'instant : ${pct} % de justes sur ${j.total} exercices. ${v('ralentir', ['Ralentissez : un geste juste et lent devient vite rapide, l\'inverse jamais.', 'Pause de 30 secondes, puis reprenez en lisant chaque ligne avant de poser.', 'Activez le rappel doigté (Options) le temps de retrouver des gestes sûrs.'])}`);
    else if (j.taux >= 0.95 && j.total >= 20) phrases.push(`Aujourd'hui : ${pct} % de justes sur ${j.total} exercices. ${v('accelerer', ['Vous pouvez vous autoriser à accélérer.', 'Le geste est sûr : gagnez du temps en lisant la ligne suivante pendant que la main finit.'])}`);
  }
  // 0.56 (audit visuel) : l'examen blanc prend la place de la leçon : la raison de la leçon (« pas de nouvelle
  // leçon aujourd'hui… ») contredisait « Aujourd'hui : l'examen blanc ».
  if ((decision.type !== 'lecon' || !theme) && !examenAuPlan) phrases.push(decision.raison);

  // Les constats : la distance à l'or d'abord (quand on automatise), puis un ou deux autres.
  const constats = constatsDuJour(d, date, decision, difficiles);
  const premiers = constats.filter((c) => c.prioritaire);
  const autres = constats.filter((c) => !c.prioritaire);
  let decal = 0;
  for (const c of `${date}`) decal = (decal * 31 + c.charCodeAt(0)) >>> 0;
  const choisis = [...premiers, ...autres.map((_, i) => autres[(i + decal) % autres.length])].slice(0, premiers.length ? 2 : 2);
  phrases.push(...choisis.map((c) => c.texte));

  // Un conseil de technique, lié au geste ou à la leçon du jour.
  const sp = decision.sp;
  const lies = sp ? conseilsVitesse(sp) : [];
  phrases.push(`Le conseil du jour : ${v('conseil', lies.length ? lies : GENERAUX)}`);

  // L'examen blanc : du vendredi au dimanche, sans pression.
  const g = examenDeLaSemaine(d);
  const jourSemaine = new Date(`${date}T12:00`).getDay();
  if (g) {
    const r = resultatSemaine(d, date);
    if (r?.reussi) phrases.push(`${g.nom} réussi cette semaine (${r.points} / ${r.total}) : bravo.`);
    else if (r) phrases.push(`Examen blanc : ${r.points} / ${r.total} cette semaine. Regardez vos erreurs : elles disent quoi travailler la semaine prochaine.`);
    else if ([5, 6, 0].includes(jourSemaine) && examenHorsSeance === 'socle') phrases.push(`L'examen du socle (${g.nom}) vous attend dans « Pour compléter » jusqu'à dimanche : tentez-le quand vous voulez, la leçon garde sa place.`);
    else if ([5, 6, 0].includes(jourSemaine) && examenHorsSeance) phrases.push(`L'examen blanc (${g.nom}) est ouvert jusqu'à dimanche, dans « Pour compléter » : il est plus long que votre objectif du jour, à vous de voir.`);
    else if ([5, 6, 0].includes(jourSemaine)) phrases.push(v('kyu', [`L'examen blanc (${g.nom}) est ouvert jusqu'à dimanche : chronométré, sans aide. Raté, il ne vous retire rien.`,
      `Ce week-end, l'examen blanc remplace la leçon : ${g.nom}, en conditions réelles.`]));
  } else if (!meilleurPrekyu(d)) {
    phrases.push('Le premier examen blanc (20e kyū) s\'ouvrira dès que les gestes directs seront validés.');
  }
  const ob = d.reglages?.objectifGrade;
  if (ob) {
    const p = planObjectif(d, ob.grade, ob.date, date);
    if (p && !p.reussi && p.jours > 0 && (p.verdict !== 'realiste' || jourSemaine === 1)) {
      const dateR = new Date(`${p.dateRealiste}T12:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      if (p.plateauVitesse) phrases.push(`Objectif ${p.grade.nom} : votre vitesse ne progresse plus depuis 3 semaines. Pas de date pour l'instant : sprints au-dessus de votre allure et marches pour repartir.`);
      else if (p.verdict === 'realiste') phrases.push(`Objectif ${p.grade.nom} : vous êtes dans les temps, tenez le rythme.`);
      else if (p.verdict === 'ambitieux') phrases.push(`Objectif ${p.grade.nom} : c'est serré, il faudrait environ ${p.minutesJour} min par jour (date réaliste : ${dateR}).`);
      else phrases.push(`Objectif ${p.grade.nom} : soyons honnêtes, la date n'est pas réaliste (visez plutôt ${dateR}${p.atteignable ? ` ; d'ici là, le ${p.atteignable.nom} est atteignable` : ''}).`);
    }
  }
  return phrases;
}

const cpmDe = (t) => Math.round(60 / t);

/** Ce que disent les données, en phrases concrètes (chacune avec ce qu'on en fait). */
export function constatsDuJour(d, date, decision, difficiles = []) {
  const res = [];
  const motifs = d.motifs ?? {};
  const ev = (c) => evaluer(motifs[c]?.hist ?? []);
  // Distance à l'or de la leçon qu'on automatise.
  // (0.55 : pas pour la porte : la raison du jour dit déjà la justesse visée)
  if (decision.type === 'automatiser' && decision.sp && !decision.reprise && decision.cible !== 'porte') {
    const n = niveauLecon(d, decision.sp);
    const or = NIVEAUX[decision.cible === 'argent' ? 2 : 3];
    const nomCible = decision.cible === 'argent' ? 'l\'argent' : 'l\'or';
    const fam = familleLecon(decision.sp);
    if (n.temps != null) {
      const manque = [];
      if (n.reussite < or.reussite) manque.push(`${Math.round(n.reussite * 100)} % de justes au lieu de ${Math.round(or.reussite * 100)} %`);
      if (n.temps > or.temps[fam]) manque.push(fam === 'addsub' ? `${cpmDe(n.temps)} CPM au lieu de ${cpmDe(or.temps.addsub)}` : `${nf(n.temps)} s au lieu de ${nf(or.temps[fam])} s`);
      if (manque.length) res.push({ prioritaire: true, texte: `Pour ${nomCible} sur « ${decision.sp.titre} » : ${manque.join(', et ')}. Les exercices du jour visent exactement ça.` });
    }
  }
  // L'écart de vitesse qui freine. 0.50 (audit 0.47) : le coût ESTIMÉ de chaque famille de gestes
  // (core/coutGestes.js) ; avant, on comparait le temps de colonnes entières, présenté comme celui d'un geste.
  const couts = estimerCouts(d.colonnesTemps ?? []);
  const cher = couts ? Object.entries(couts.surcouts).filter(([, x]) => x != null).sort((a, b) => b[1] - a[1]) : [];
  if (couts && cher.length && cher[0][1] >= 0.3) {
    const autres = cher.slice(1).filter(([, x]) => x >= 0.15).map(([f, x]) => `${NOMS_COUT[f]} ${nf(x)} s`);
    res.push({ texte: `Dans vos colonnes, un chiffre en geste direct prend environ ${nf(couts.parChiffre)} s ; ${NOMS_COUT[cher[0][0]]} y ajoute ${nf(cher[0][1])} s${autres.length ? ` (${autres.join(', ')})` : ''}. C'est là que vos colonnes ralentissent : le volume sur ces gestes, et la vitesse mélangée, réduisent l'écart. (Estimé sur vos ${couts.colonnes} dernières colonnes justes.)` });
  } else {
    const lents = gestesLents(d, 1);
    const directs = Object.keys(motifs).filter((c) => c.endsWith(':direct')).map((c) => ev(c)).filter((e) => e.temps != null && e.essais >= 8).map((e) => e.temps).sort((a, b) => a - b);
    if (lents[0] && directs.length) {
      const tDirect = directs[Math.floor(directs.length / 2)];
      const ratio = lents[0].ev.temps / tDirect;
      if (ratio >= 1.4) res.push({ texte: `Les colonnes où ${nomMotif(lents[0].cle)} est le geste le plus dur tournent à ${cpmDe(lents[0].ev.temps)} CPM, celles de gestes directs à ${cpmDe(tDirect)} : c'est là que vos colonnes ralentissent. ${ratio >= 2 ? 'Au moins deux fois plus lent : il se cherche encore, il faut du volume.' : 'L\'écart se réduit avec le volume et la vitesse mélangée.'}` });
    }
  }
  // Un progrès mesuré (semaine récente contre 2 à 3 semaines avant).
  const lundiDe = (x) => { const t = new Date(`${x}T12:00`); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t; };
  let meilleur = null;
  for (const [c, f] of Object.entries(motifs)) {
    const sem = Object.entries(semDominante(f)).filter(([, ts]) => ts.length >= 10).sort(([a], [b]) => (a < b ? 1 : -1));
    if (sem.length < 2) continue;
    const recent = sem[0];
    if ((lundiDe(date) - new Date(`${recent[0]}T12:00`)) / 86400000 > 7) continue;
    const ref = sem.find(([k]) => { const e = (new Date(`${recent[0]}T12:00`) - new Date(`${k}T12:00`)) / (7 * 86400000); return e >= 2 && e <= 4; });
    if (!ref) continue;
    const mAv = mediane(ref[1]);
    const mAp = mediane(recent[1]);
    const gain = mAv / mAp - 1;
    if (gain >= 0.1 && (!meilleur || gain > meilleur.gain)) meilleur = { c, gain, avant: mAv, apres: mAp };
  }
  if (meilleur) res.push({ texte: `${nomMotif(meilleur.c)} est passé de ${cpmDe(meilleur.avant)} à ${cpmDe(meilleur.apres)} CPM en quelques semaines (+${Math.round(meilleur.gain * 100)} %) : le volume paie, continuez.` });
  // L'erreur qui revient, avec une explication du geste.
  const faible = difficiles.find((m) => !m.cle.endsWith(':direct'));
  if (faible) {
    const r = faible.cle.split(':')[1];
    const pourquoi = { petit: 'souvent, on lance l\'ami alors que le geste direct suffisait, ou l\'inverse : regardez si la boule du 5 est libre avant d\'agir', grand: 'souvent, la retenue sur la tige de gauche est oubliée : posez-la AVANT de retirer le complément', mixte: 'c\'est un geste en trois temps : dites-le dans votre tête (« +10, −5, +… ») les premières fois' }[r] ?? 'reprenez-le lentement, avec le rappel doigté';
    res.push({ texte: `${nomMotif(faible.cle)} : ${faible.erreurs} erreur${faible.erreurs > 1 ? 's' : ''} récente${faible.erreurs > 1 ? 's' : ''} ; ${pourquoi}.` });
  }
  // La régularité, sur 14 jours.
  const jours = new Set(d.sessions.map((s) => s.date).filter((x) => x < date && (new Date(`${date}T12:00`) - new Date(`${x}T12:00`)) / 86400000 <= 14)).size;
  if (jours >= 10) res.push({ texte: `${jours} jours de pratique sur les 14 derniers : c'est cette régularité qui fait les automatismes.` });
  else if (jours >= 2 && jours <= 5) res.push({ texte: `${jours} jours de pratique sur les 14 derniers : un peu chaque jour fixe mieux les gestes qu'une longue séance de temps en temps.` });
  // L'anzan : où on en est, et la marche suivante.
  if (d.sessions.some((s) => s.module === 'anzan')) {
    const a = anzanAdapte(d);
    res.push({ texte: `Anzan : ${a.termes} nombres à ${a.chiffres} chiffre${a.chiffres > 1 ? 's' : ''}, ${nf(a.duree)} s par nombre. ${a.raison[0].toUpperCase()}${a.raison.slice(1)}.` });
  }
  return res;
}
