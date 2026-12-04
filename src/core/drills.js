/**
 * Drills classiques du soroban, à faire sur son propre soroban.
 *
 * Chaque drill est une suite d'opérations connue, avec des points de contrôle (sous-totaux)
 * pour vérifier où l'on en est. Ils entraînent l'enchaînement de TOUS les amis sans réfléchir :
 *  - le même chiffre ajouté en boucle passe par tous les cas de ce chiffre (direct, petit ami,
 *    grand ami, combiné) : c'est le meilleur exercice pour ancrer un chiffre précis ;
 *  - 1 + 2 + 3 + … : la somme des entiers (55, 210, 666, 5050) ;
 *  - 123456789 ajouté 9 fois = 1 111 111 101, précédé de ses variantes courtes
 *    (1, 12, 123, … ajoutés 9 fois) pour monter progressivement en longueur ;
 *  - l'aller-retour : on retire ensuite le même nombre jusqu'à revenir à 0.
 *
 * Avant les grands amis : répétitions qui restent sous 10, pendules (+4… −3… en alternance)
 * et le tour des petits amis, qui n'utilisent que gestes directs et petits amis.
 *
 * Les drills se suivent dans l'ordre du catalogue : il faut valider un drill (2 passages justes
 * sous le temps bronze) pour ouvrir le suivant ; argent, or et platine invitent à y revenir.
 *
 * Format : { id, titre, groupe, description, operations: [{op, n}], resultat }
 */

import { occurrencesColonne } from './generateur.js';
import { POIDS_GESTE } from './charge.js';
import { alea } from './hasard.js';

const repeter = (n, fois, op = '+') => Array.from({ length: fois }, () => ({ op, n }));
const somme = (ops) => ops.reduce((v, o) => (o.op === '+' ? v + o.n : v - o.n), 0);

function drill(id, titre, groupe, description, operations) {
  return { id, titre, groupe, description, operations, resultat: somme(operations) };
}

/** Le même nombre ajouté `fois` fois, puis éventuellement retiré autant de fois (aller-retour). */
export function drillRepetition(n, fois, allerRetour) {
  const ops = [...repeter(n, fois), ...(allerRetour ? repeter(n, fois, '-') : [])];
  return drill(`rep-${n}-${fois}-${allerRetour ? 'ar' : 'a'}`,
    `${n} ajouté ${fois} fois${allerRetour ? ', puis retiré ' + fois + ' fois' : ''}`,
    'Même nombre répété',
    `Ajouter ${n} en boucle fait passer chaque tige par tous les cas : geste direct, petit ami, grand ami et combinaisons. ${allerRetour ? 'Le retour à 0 entraîne les mêmes amis en soustraction.' : ''}`,
    ops);
}

/**
 * Un nombre « de dojo » pour le pas répété : chiffres tous DISTINCTS et sans zéro, pour que
 * chaque tige travaille et qu'aucune ne répète le geste de sa voisine (450 laisse une tige au
 * repos, 444 fait trois fois le même mouvement). 1 à 9 chiffres.
 */
export function nombreDistinct(chiffres, hasard = alea) {
  const dispo = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  let n = 0;
  for (let i = 0; i < Math.min(9, Math.max(1, chiffres)); i++) n = n * 10 + dispo.splice(Math.floor(hasard() * dispo.length), 1)[0];
  return n;
}

/**
 * Drill sur mesure (générateur) : un pas de `chiffres` chiffres (ou d'une longueur tirée au
 * hasard entre 3 et 9 : chiffres = 0), le même à chaque ligne ou différent à chaque ligne.
 *  - le pas répété est SAISI par l'élève (`nombre`, ex. 789 pour cibler les grands amis), ou
 *    tiré avec des chiffres tous distincts et sans zéro ;
 *  - forme 'aller' : `etapes` additions ; 'retour' : puis les mêmes en soustraction, dans
 *    l'ordre inverse, jusqu'à 0 ; 'descente' : soustractions SEULES, depuis le grand nombre déjà
 *    posé sur le soroban (le total), jusqu'à 0, pour travailler la soustraction à froid.
 * @param {{ chiffres: number, varie: boolean, etapes: number, forme?: 'aller'|'retour'|'descente', retour?: boolean, nombre?: number|null }} o
 * @param {() => number} [hasard]  source de hasard (tests)
 */
export function drillPerso({ chiffres = 3, varie = false, etapes = 9, forme = null, retour = true, nombre = null }, hasard = alea) {
  forme ??= retour ? 'retour' : 'aller';
  const longueurTiree = () => (chiffres > 0 ? chiffres : 3 + Math.floor(hasard() * 7));
  const tirer = () => {
    const c = longueurTiree();
    const min = c === 1 ? 1 : 10 ** (c - 1);
    return min + Math.floor(hasard() * (10 ** c - min));
  };
  const saisi = !varie && Number.isInteger(nombre) && nombre > 0 && nombre < 1e9 ? nombre : null;
  const fixe = saisi ?? nombreDistinct(longueurTiree(), hasard);
  const pas = Array.from({ length: etapes }, () => (varie ? tirer() : fixe));
  const total = pas.reduce((t, n) => t + n, 0);
  const moins = [...pas].reverse().map((n) => ({ op: '-', n }));
  const ops = forme === 'descente' ? moins : [...pas.map((n) => ({ op: '+', n })), ...(forme === 'retour' ? moins : [])];
  const longueur = chiffres > 0 ? `${chiffres} chiffre${chiffres > 1 ? 's' : ''}` : '3 à 9 chiffres';
  const quoi = varie ? `${etapes} nombres de ${longueur}` : `${fixe.toLocaleString('fr-FR')}`;
  const titre = forme === 'descente' ? `Drill sur mesure : de ${total.toLocaleString('fr-FR')} à 0, ${varie ? `en retirant ${quoi}` : `en retirant ${quoi} ${etapes} fois`}`
    : `Drill sur mesure : ${varie ? quoi : `${quoi} ajouté ${etapes} fois`}${forme === 'retour' ? ', puis retour à 0' : ''}`;
  const description = forme === 'descente' ? 'La soustraction à froid : le grand nombre est déjà posé, on le réduit pas à pas jusqu\'à zéro, sans la fatigue des additions.'
    : varie ? 'Un nombre différent à chaque ligne : toutes les situations se succèdent, sans rien pouvoir anticiper.' : 'Le même nombre en boucle : chaque tige passe par tous les cas de ses chiffres.';
  const d = drill('perso', titre, 'Sur mesure', description, ops);
  return forme === 'descente' ? { ...d, perso: true, depart: total, resultat: 0 } : { ...d, perso: true };
}

/** 1 + 2 + … + n (et retour éventuel). */
export function drillSuite(n, allerRetour) {
  const aller = Array.from({ length: n }, (_, i) => ({ op: '+', n: i + 1 }));
  const retour = allerRetour ? Array.from({ length: n }, (_, i) => ({ op: '-', n: n - i })) : [];
  return drill(`suite-${n}-${allerRetour ? 'ar' : 'a'}`,
    `1 + 2 + … + ${n}${allerRetour ? ', puis retour à 0' : ''}`,
    'Avec les grands amis',
    'Chaque nombre suivant change de chiffre : toutes les situations se succèdent.',
    [...aller, ...retour]);
}

const neuf = (d) => Number(String(d).repeat(9));

/**
 * Pendule sur 9 tiges : +a… −b… en alternance (le soroban avance d'un cran par aller-retour)
 * jusqu'au bout, puis −a… +b… jusqu'à 0. Les petits amis tombent sans arrêt, sans grand ami.
 */
function operationsPendule(a, b) {
  const A = neuf(a);
  const B = neuf(b);
  const uniforme = (v) => { const t = String(v).padStart(9, '0'); return v >= 0 && t.length === 9 && [...t].every((x) => x === t[0]); };
  const ops = [];
  let v = 0;
  for (let i = 0; i < 40; i++) {
    const o = i % 2 === 0 ? { op: '+', n: A } : { op: '-', n: B };
    const w = o.op === '+' ? v + A : v - B;
    if (!uniforme(w)) break;
    ops.push(o);
    v = w;
  }
  for (let i = 0; i < 40 && v > 0; i++) {
    const o = i % 2 === 0 ? { op: '-', n: A } : { op: '+', n: B };
    const w = o.op === '-' ? v - A : v + B;
    if (!uniforme(w)) break;
    ops.push(o);
    v = w;
  }
  return ops;
}

/** Aller jusqu'à n × fois, puis retour à 0. */
const allerRetour = (n, fois) => [...repeter(n, fois), ...repeter(n, fois, '-')];

/** Familles d'amis qu'un drill demande (hors gestes directs) : 'petit', 'grand', 'mixte', 'cascade'. */
export function famillesDrill(d) {
  const fam = (c) => (c.startsWith('cascade') ? 'cascade' : c.split(':')[1]);
  return [...new Set(occurrencesColonne(d.operations).flat().map((o) => fam(o.cle)))].filter((f) => f !== 'direct');
}

/** Tiges utilisées par un drill (nombres et sous-totaux). */
export function tigesDrill(d) {
  let v = 0;
  let m = 1;
  for (const o of d.operations) { v = o.op === '+' ? v + o.n : v - o.n; m = Math.max(m, String(o.n).length, String(Math.abs(v)).length); }
  return m;
}
/** Gestes (clés de motifs) qu'un drill demande, gestes directs compris. */
export const clesDrill = (d) => [...new Set(occurrencesColonne(d.operations).flat().map((o) => o.cle))];

/** Nombre de chiffres traités (base du temps de validation). */
export const chiffresDrill = (d) => d.operations.reduce((t, o) => t + String(o.n).length, 0);

/**
 * Classement d'un drill, en secondes par GESTE pondéré. Un chiffre posé par un geste direct va
 * bien plus vite qu'un grand ami : compter des chiffres rendait l'or et le platine trop faciles
 * sur les drills de gestes directs. Bronze = validation (pas trop dur), puis argent, or et
 * platine (niveau d'un bon pratiquant de club) pour revenir s'améliorer. Il faut DEUX passages
 * justes sous le temps bronze pour valider un drill et ouvrir le suivant.
 */
export const CLASSEMENT = [
  { id: 'bronze', nom: 'Bronze', s: 1.6 },
  { id: 'argent', nom: 'Argent', s: 1.0 },
  { id: 'or', nom: 'Or', s: 0.55 },
  { id: 'platine', nom: 'Platine', s: 0.35 },
];
/** Poids d'un geste selon sa famille (un geste direct = 0,6 geste « petit ami »). */
export { POIDS_GESTE };
const memoPoids = new WeakMap();
/** Charge d'un drill : somme des gestes, pondérés par leur difficulté. */
export function poidsDrill(d) {
  if (!memoPoids.has(d)) {
    const famille = (cle) => (cle.startsWith('cascade') ? 'cascade' : cle.split(':')[1]);
    // Drill qui part d'un nombre déjà posé : on le pose d'abord (sans le compter).
    const occ = d.depart ? occurrencesColonne([{ op: '+', n: d.depart }, ...d.operations]).slice(1) : occurrencesColonne(d.operations);
    const w = occ.flat().reduce((t, o) => t + (POIDS_GESTE[famille(o.cle)] ?? 1), 0);
    memoPoids.set(d, w);
  }
  return memoPoids.get(d);
}
/** Les tiges où le soroban diffère du résultat attendu (alignées à droite, sur les unités). */
export function tigesFausses(lu, attendu) {
  const a = String(Math.abs(lu));
  const b = String(Math.abs(attendu));
  const n = Math.max(a.length, b.length);
  const pa = a.padStart(n, '0');
  const pb = b.padStart(n, '0');
  const noms = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de mille', 'centaines de mille', 'millions', 'dizaines de millions', 'centaines de millions', 'milliards', 'dizaines de milliards'];
  const fausses = [];
  for (let i = 0; i < n; i++) if (pa[i] !== pb[i]) fausses.push(noms[n - 1 - i] ?? `tige ${n - i}`);
  return fausses;
}

export const VALIDATIONS_DRILL = 2;
/**
 * 0.52 (audit des exercices 0.51) : au-delà de 150 chiffres, UN passage juste sous le bronze suffit (deux
 * passages sans faute d'un drill de 160 à 190 chiffres, c'était la moitié des essais ratés pour rien).
 */
export const CHIFFRES_UNE_VALIDATION = 150;
export const validationsDrill = (d) => (d && chiffresDrill(d) > CHIFFRES_UNE_VALIDATION ? 1 : VALIDATIONS_DRILL);
export const tempsClassement = (d, id) => Math.round(CLASSEMENT.find((c) => c.id === id).s * poidsDrill(d)) * 1000;
/** Meilleur classement obtenu pour un temps (null : plus lent que bronze). */
export function classement(d, dureeMs) {
  let r = null;
  for (const c of CLASSEMENT) if (dureeMs <= tempsClassement(d, c.id)) r = c;
  return r;
}

/**
 * Temps impossibles (0.40) : un drill finit toujours sur le même nombre, que le soroban montre
 * encore. Relancé aussitôt, il suffisait de taper ce nombre pour un passage « juste » en une
 * seconde : record, médaille et validation à tort. Un temps est refusé s'il fait moins de 0,15 s
 * par chiffre à poser, ou s'il est plus de 3 fois plus rapide que la médiane du drill (dès 3
 * passages justes).
 */
export const SECONDES_MIN_CHIFFRE = 0.15;
export const FACTEUR_IMPOSSIBLE = 3;
const mediane = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
export function tempsPlausible(d, dureeMs, tempsJustes = []) {
  if (!(dureeMs >= SECONDES_MIN_CHIFFRE * 1000 * chiffresDrill(d))) return false;
  const m = tempsJustes.length >= 3 ? mediane(tempsJustes) : null;
  return m === null || dureeMs * FACTEUR_IMPOSSIBLE >= m;
}
/** Temps des passages justes d'un drill, dans l'historique des séances. */
export const tempsJustesDrill = (donnees, id) => (donnees.sessions ?? []).filter((s) => s.module === 'drills' && s.mode === id && s.justes === 1 && s.dureeMs > 0).map((s) => s.dureeMs);

/**
 * Nettoyage des faux records (0.40), au chargement : un record impossible est remplacé par le
 * meilleur temps plausible de l'historique (ou retiré) ; les passages impossibles qui avaient
 * compté pour la validation sont retirés (le drill se referme s'il n'en reste pas assez).
 * Pur : renvoie les corrections à appliquer.
 * @returns {{ records: Object<string, {dureeMs:number}|null>, validations: Object<string, number> }}
 */
export function correctionsDrills(donnees) {
  const records = {};
  const validations = {};
  for (const d of catalogueDrills()) {
    const tous = tempsJustesDrill(donnees, d.id);
    const ok = (t) => tempsPlausible(d, t, tous);
    const cle = `drill-${d.id}`;
    const rec = donnees.records?.[cle];
    if (rec?.dureeMs != null && !ok(rec.dureeMs)) {
      const bons = tous.filter(ok);
      records[cle] = bons.length ? { ...rec, dureeMs: Math.min(...bons) } : null;
    }
    // 0.40.18 : le compte est RECALCULÉ sur l'historique (passages justes, plausibles, sous le temps
    // bronze). Avant, les passages impossibles étaient SOUSTRAITS à chaque chargement : un seul faux
    // passage remettait le compteur à zéro à chaque lancement, et le drill ne se validait jamais
    // (« 1 × 9 fois » proposé tous les jours, 8 passages justes sous l'or).
    const faux = tous.filter((t) => !ok(t) && classement(d, t)).length;
    const bons = tous.filter((t) => ok(t) && classement(d, t)).length;
    const v = donnees.drills?.[d.id]?.validations ?? 0;
    // Sans faux passage, on ne baisse jamais (un historique ancien a pu être allégé).
    const cible = faux ? bons : Math.max(v, bons);
    if (cible !== v && (v || cible)) validations[d.id] = cible;
  }
  return { records, validations };
}

/** Liste des drills proposés, DANS L'ORDRE DU PARCOURS : du plus simple au plus long. */
export function catalogueDrills() {
  const liste = [];
  // Premiers pas : une ou deux tiges, gestes directs seulement (échauffement des débutants).
  const premiers = 'Premiers pas';
  liste.push({ ...drill('tige-4', 'Monter et descendre une tige (1 à 4)', premiers,
    'Une seule tige : monter les terrestres une à une jusqu\'à 4, puis les redescendre, deux fois. Pouce pour monter, index pour descendre.',
    [...repeter(1, 4), ...repeter(1, 4, '-'), ...repeter(1, 4), ...repeter(1, 4, '-')]), entree: true });
  liste.push({ ...drill('tige-9', 'Monter et descendre une tige (0 à 9)', premiers,
    'Une seule tige : de 0 à 4, retour, la céleste, de 5 à 9, retour à 5, puis à 0. Tous les gestes directs sur une tige.',
    [...repeter(1, 4), ...repeter(1, 4, '-'), { op: '+', n: 5 }, ...repeter(1, 4), ...repeter(1, 4, '-'), { op: '-', n: 5 }]), entree: true });
  liste.push({ ...drill('pendule-11', 'Pendule sur 2 tiges (+11 × 4, puis −11 × 4)', premiers,
    'Deux tiges : ajouter 11 quatre fois, puis le retirer quatre fois. Les dizaines d\'abord, puis les unités, de gauche à droite.',
    allerRetour(11, 4)), entree: true });
  // Avant les grands amis : uniquement des gestes directs et des petits amis.
  const avant = 'Avant les grands amis';
  liste.push(drill('directs', 'Gestes directs : 111 111 111 × 4, + 555 555 555, puis retour', avant,
    'Que des gestes directs, sur 9 tiges : monter à 4, poser la céleste, puis tout redescendre.',
    [...repeter(neuf(1), 4), { op: '+', n: neuf(5) }, { op: '-', n: neuf(4) }, { op: '-', n: neuf(5) }]));
  liste.push(drill('123-1', '1 × 9 fois', avant, 'Ajouter 1 neuf fois : le passage de 4 à 5 est le premier petit ami.', repeter(1, 9)));
  for (const [d, fois] of [[1, 9], [2, 4], [3, 3], [4, 2]]) {
    liste.push(drill(`r-${d}`, `${neuf(d).toLocaleString('fr-FR')} × ${fois}, puis retour`, avant,
      `Ajouter ${neuf(d).toLocaleString('fr-FR')} tant que la tige ne dépasse pas 9, puis redescendre à 0 : +${d} et −${d} petits amis sur les 9 tiges.`,
      allerRetour(neuf(d), fois)));
  }
  liste.push(drill('r-1234321', '1 234 321 × 2, puis retour', avant,
    'Chaque tige a son chiffre : petits amis +3, +4, −3, −4 mélangés aux gestes directs.', allerRetour(1234321, 2)));
  for (const [a, b] of [[2, 1], [4, 2], [3, 2], [4, 3]]) {
    liste.push(drill(`pendule-${a}-${b}`, `Pendule ${a} / ${b} (+${neuf(a).toLocaleString('fr-FR')}, −${neuf(b).toLocaleString('fr-FR')}…)`, avant,
      `Ajouter ${neuf(a).toLocaleString('fr-FR')}, retirer ${neuf(b).toLocaleString('fr-FR')}, et ainsi de suite jusqu'au bout, puis le chemin inverse jusqu'à 0. Les petits amis tombent sans arrêt.`,
      operationsPendule(a, b)));
  }
  // 0.52 : le tour (621 chiffres, plus de 12 minutes au bronze) devient un DÉFI facultatif : il ne ferme
  // plus la suite des drills (ses trois pendules, eux, restent dans la chaîne).
  liste.push({ ...drill('tour-petits', 'Défi : le tour des petits amis (pendules 4/3, 3/2, 2/1)', avant,
    'Défi d\'endurance facultatif : les trois pendules à la suite, les 8 petits amis, retour à 0. Il n\'ouvre ni ne ferme rien.',
    [...operationsPendule(4, 3), ...operationsPendule(3, 2), ...operationsPendule(2, 1)]), defi: true });
  // 123456789 et ses variantes progressives : 1, 12, 123… ajoutés 9 fois.
  const base = '123456789';
  for (let k = 2; k <= 9; k++) {
    const n = Number(base.slice(0, k));
    // 0.52 : le premier drill des grands amis s'ouvre par les leçons (grands amis appris), sans attendre
    // la fin de la chaîne des petits amis.
    const d = drill(`123-${k}`, `${n.toLocaleString('fr-FR')} × 9 fois`, 'Avec les grands amis',
      k < 9
        ? `Variante courte du grand drill, sur ${k} tige${k > 1 ? 's' : ''} : ajouter ${n.toLocaleString('fr-FR')} neuf fois.`
        : 'Le drill classique : ajouter 123 456 789 neuf fois. Tous les amis interviennent sur toutes les tiges.',
      repeter(n, 9));
    liste.push(k === 2 ? { ...d, ouvreGroupe: true } : d);
  }
  liste.push(drill('123-9-ar', '123 456 789 × 9 fois, puis retour à 0', 'Le grand drill et ses variantes',
    'Aller-retour complet : ajouter 123 456 789 neuf fois, puis le retirer neuf fois.',
    [...repeter(123456789, 9), ...repeter(123456789, 9, '-')]));
  liste.push(drill('987-9', '987 654 321 × 9 fois', 'Le grand drill et ses variantes',
    'La version descendante : ajouter 987 654 321 neuf fois.', repeter(987654321, 9)));
  liste.push(drill('12345679-9', '12 345 679 × 9 fois', 'Le grand drill et ses variantes',
    'Curiosité (sans le 8) : ajouter 12 345 679 neuf fois. Le résultat a une forme remarquable.', repeter(12345679, 9)));
  for (const n of [10, 20, 36, 100]) liste.push(drillSuite(n, false));
  liste.push(drillSuite(36, true));
  return ORDRE.map((id) => liste.find((d) => d.id === id)).filter(Boolean);
}

/** Ordre du parcours des drills : du plus simple au plus long, par groupe de gestes. */
const ORDRE = [
  'tige-4', 'tige-9', 'pendule-11', 'directs', '123-1', 'r-4', 'r-1234321', 'r-3', 'r-2', 'pendule-4-2', 'r-1', 'pendule-4-3', 'pendule-3-2', 'pendule-2-1', 'tour-petits',
  '123-2', 'suite-10-a', '123-3', 'suite-20-a', '123-4', '123-5', '123-6', 'suite-36-a', '123-7', '123-8', '123-9',
  '123-9-ar', '12345679-9', '987-9', 'suite-36-ar', 'suite-100-a',
];

/** Sous-totaux après chaque opération (points de contrôle). */
export function controles(operations, depart = 0) {
  let v = depart;
  return operations.map((o) => (v = o.op === '+' ? v + o.n : v - o.n));
}
