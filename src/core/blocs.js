/**
 * Les exercices des blocs « automatiser » (leçon validée restée en argent) et « volume /
 * vitesse » de la séance du jour.
 *
 * Quatre genres, sur le geste du jour (G) et sur un mélange (M : les dernières leçons et les
 * gestes faibles) :
 *  - volume isolé   : marathon sur G, planche « G » (le geste, des directs, un piège) ;
 *  - volume mélangé : planche « G parmi sa famille », planche d'ancrage, marathon mélangé ;
 *  - vitesse isolée : lièvre qui accélère sur G (ou le remède du plateau) ;
 *  - vitesse mélangée : lièvre mélangé, planche courte et rapide.
 * Avoir un bon CPM sur le geste seul est une chose ; le refaire au milieu d'autres gestes en
 * est une autre : chaque bloc mêle donc isolé ET mélangé.
 *
 * Pour ne jamais refaire exactement les mêmes exercices, chaque genre choisit, parmi ses
 * variantes, celle faite il y a le plus longtemps (stable sur la journée).
 * Fonctions pures.
 */

import { formatRythme } from './rythmeStade.js';
import { nomMotif } from './motifs.js';
import { evaluer } from './maitrise.js';
import { libellesModes, gesteTravaillable } from './colonneGeste.js';
import { minutesPlanche, formatsPlanche, colonnesPour, dureePlanche, CHIFFRES_GESTE_MAX } from './propositions.js';
import { chiffresAppris, ancrageDuJour, plateaux, SURCHARGE, estValide } from './parcours.js';

const avant = (d, date) => d.sessions.filter((s) => s.date < date);
const du = (d, date) => d.sessions.filter((s) => s.date === date);

/** Le geste le plus lent (ou le plus fragile) d'une liste : le geste du jour. */
export function gesteDuJour(d, cibles, difficiles = []) {
  const amis = cibles.filter((c) => !c.endsWith(':direct'));
  if (!amis.length) return cibles[0] ?? null;
  const faible = difficiles.find((m) => amis.includes(m.cle));
  if (faible) return faible.cle;
  // Le plus lent parmi les gestes MESURÉS ; sans mesure, le premier de la leçon.
  const t = (c) => { const e = evaluer(d.motifs?.[c]?.hist ?? []); return e.essais >= 8 && e.temps != null ? e.temps : -1; };
  return [...amis].sort((a, b) => t(b) - t(a))[0];
}

/** Volume ou vitesse : une séance sur deux (au fil des jours pratiqués, pas du calendrier). */
export function jourVitesse(d, date) {
  return new Set(avant(d, date).map((s) => s.date)).size % 2 === 1;
}


/**
 * Toutes les variantes d'un genre, prêtes à lancer, avec de quoi savoir si elles ont été faites.
 * @param {{ g: string|null, mix: string[], format: object, chiffresAncrage: number, plateau: object|null }} c
 */
function variantes(d, genre, c) {
  const { g, mix, format } = c;
  const nom = g ? nomMotif(g) : null;
  // Format d'examen du grade visé (planches sur un geste : 4 chiffres au plus) ; la durée est
  // celle d'une planche de la séance (8 minutes au plus), le nombre de colonnes s'y adapte.
  // `detail` reçoit le nombre de colonnes réellement proposé.
  const geste = { chiffres: Math.min(format.vise.chiffres, CHIFFRES_GESTE_MAX), lignes: format.vise.lignes };
  const planche = (id, titre, detail, p0, pourquoi) => {
    const p1 = { ...p0 };
    const p = { ...p1, colonnes: colonnesPour(d, p1, Math.min(8, dureePlanche(d))) };
    return { id, titre, detail: detail(p.colonnes), pourquoi, minutes: minutesPlanche(d, p),
      aller: ['planches', { ...p, proposition: id, auto: true }], fait: (s) => s.module === 'planches' && s.reglages?.proposition === id };
  };
  const rythme = (id, jeu, cibles, titre, detail, p, minutes, pourquoi) => ({ id, titre, detail, pourquoi, minutes,
    aller: ['rythme', { jeu, cibles, auto: true, ...p }], fait: (s) => s.module === 'rythme' && s.mode === (p.surcharge ? 'surcharge' : jeu) && (s.reglages?.cibles ?? []).includes(cibles[0]) && (cibles.length > 1) === ((s.reglages?.cibles ?? []).length > 1) });
  const v = [];
  // 0.40 : lièvre et marathon au stade de l'élève (voir core/rythmeStade.js), environ 3 min 30.
  const fm = formatRythme(d, c.date, 'marathon');
  const fl = formatRythme(d, c.date, 'lievre');
  const txtM = (x) => `${x.chiffresMax ? `${x.chiffres} à ${x.chiffresMax} chiffres` : `${x.chiffres} chiffre${x.chiffres > 1 ? 's' : ''}`}, sous-total toutes les ${x.tranche} lignes${x.zeros ? ', zéros internes' : ''}`;
  // 0.60 : le lièvre dure 3 min 30 et monte en escalier (plus vite, plus long, puis plus de chiffres).
  const txtL = (x) => `3 min 30, colonnes de ${x.lignes} lignes à ${x.chiffresMax ? `${x.chiffres} à ${x.chiffresMax}` : x.chiffres} chiffre${x.chiffres > 1 ? 's' : ''} au départ, plus rapides et plus longues tant que vous tenez${x.variante === 'accelere' ? ', le lièvre accélère dans la colonne' : x.variante === 'fantome' ? ', contre votre fantôme (votre meilleure cadence)' : ''}`;
  const pM = (x, avecVariante) => ({ lignes: x.lignes, chiffres: x.chiffres, chiffresMax: x.chiffresMax, tranche: x.tranche, zeros: x.zeros, ...(avecVariante ? { variante: x.variante } : {}) });
  const pL = (x, geste) => ({ chiffres: geste ? Math.min(x.chiffres, CHIFFRES_GESTE_MAX) : x.chiffres, ...(geste ? {} : { chiffresMax: x.chiffresMax }), lignes: x.lignes, colonnes: x.colonnes, variante: x.variante, accelere: true, chrono: true });
  if (genre === 'volume-isole' && g) {
    v.push(rythme(`marathon:${g}`, 'marathon', [g], `Volume · ${nom}`, `${fm.lignes} lignes de marathon sur ${nom}, ${txtM({ ...fm, chiffresMax: null })}, sans remettre à zéro`, pM({ ...fm, chiffres: Math.min(fm.chiffres, CHIFFRES_GESTE_MAX), chiffresMax: null }, false), 4, 'Le volume sur un seul geste installe le mouvement jusqu\'au réflexe.'));
    if (c.planches && gesteTravaillable(g)) v.push(planche(`bloc-seul:${g}`, `Planche · ${libellesModes(g).seul}`, (n) => `${n} colonnes : le geste 2 fois par colonne, des gestes directs et un piège`, { cible: g, mode: 'seul', ...geste }, 'Le geste répété, mais jamais à l\'aveugle : le piège oblige à regarder la tige.'));
  }
  if (genre === 'volume-melange') {
    if (c.planches && g && gesteTravaillable(g)) v.push(planche(`bloc-famille:${g}`, `Planche · ${libellesModes(g).famille}`, (n) => `${n} colonnes : ${nom} au milieu de ses voisins, il faut choisir le bon geste à chaque ligne`, { cible: g, mode: 'famille', ...geste }, 'Bien faire le geste seul ne suffit pas : il faut le refaire au milieu des autres.'));
    if (c.planches) v.push({ id: 'ancrage', titre: 'Planche mélangée · ancrage', detail: 'vos dernières leçons et vos gestes faibles, mélangés (10 colonnes)', minutes: Math.min(8, minutesPlanche(d, { colonnes: 10, lignes: 5, chiffres: c.chiffresAncrage })),
      pourquoi: 'Mélangé, le geste doit être CHOISI, comme dans un vrai calcul : c\'est ce qui le rend durable.',
      aller: ['planches', { ancrage: true, auto: true }], fait: (s) => s.module === 'planches' && s.mode === 'ancrage' });
    if (mix.length > 1) {
      const cascade = fm.variante === 'cascade';
      v.push(rythme('marathon-mix', 'marathon', cascade ? fm.cibles : mix, cascade ? 'Volume · marathon de soustractions en cascade' : 'Volume mélangé · marathon',
        cascade ? `${fm.lignes} lignes, ${txtM(fm)} : des emprunts en chaîne (1 000 − 1…)` : `${fm.lignes} lignes qui mélangent vos derniers gestes, ${txtM(fm)}`, pM(fm, true), 4,
        cascade ? 'Les emprunts en chaîne sont les plus longs à poser : en série, ils deviennent un seul mouvement.' : 'De longues séries mélangées : la main enchaîne sans se poser la question.'));
    }
  }
  if (genre === 'vitesse-isole' && g) {
    const p = c.plateau;
    // 0.41 : sur un geste en plateau, le sprint de surcharge REMPLACE le lièvre (avant, les deux
    // s'enchaînaient sur le même geste).
    if (p && p.type === 'geste' && p.cle === g) {
      const cadence = Math.max(0.5, Math.round((Math.min(p.avant, p.maintenant) / SURCHARGE) * 100) / 100);
      v.push(rythme(`surcharge:${g}`, 'lievre', [g], `Vitesse · sprint de surcharge sur ${nom}`, `20 s à ${Math.round(SURCHARGE * 100)} % de votre meilleur rythme : ${nom} stagne, on force la cadence`, { surcharge: cadence }, 2, 'Habituer la main à une vitesse qu\'elle ne connaît pas casse le plateau.'));
    } else v.push(rythme(`lievre:${g}`, 'lievre', [g], `Vitesse · ${nom}`, `le lièvre sur ce geste : ${txtL({ ...fl, chiffres: Math.min(fl.chiffres, CHIFFRES_GESTE_MAX), chiffresMax: null })}`, pL(fl, true), 4, 'Le geste doit partir sans réfléchir, au rythme du surligneur.'));
  }
  if (genre === 'vitesse-melange') {
    if (mix.length) v.push(rythme('lievre-mix', 'lievre', mix, 'Vitesse mélangée · lièvre', `vos derniers gestes mélangés : ${txtL(fl)}`, pL(fl, false), 4, 'La vitesse qui compte est celle qu\'on garde au milieu des autres gestes.'));
    const k = format.court;
    if (c.planches) v.push(planche('bloc-rapide', 'Vitesse mélangée · planche courte', (n) => `${n} colonnes courtes de ${k.lignes} lignes à ${k.chiffres} chiffre${k.chiffres > 1 ? 's' : ''}, le plus vite possible sans erreur`, { cible: 'appris', chiffres: k.chiffres, lignes: k.lignes }, 'Des colonnes courtes laissent toute la place à la cadence.'));
  }
  return v;
}

/** Parmi les variantes, celle faite il y a le plus longtemps (jamais faite : en premier). */
function moinsRecente(d, date, liste) {
  const passees = avant(d, date);
  const derniere = (x) => { for (let i = passees.length - 1; i >= 0; i--) if (x.fait(passees[i])) return passees[i].date; return ''; };
  return [...liste].sort((a, b) => (derniere(a) < derniere(b) ? -1 : derniere(a) > derniere(b) ? 1 : 0));
}

/** Exercices sur le geste seul, au plus, dans une séance. */
export const MAX_ISOLES = 2;

/** Le geste précis travaillé par un exercice de bloc (« lievre:+4:petit » → « +4:petit »), ou null. */
export const gesteExercice = (id) => (typeof id === 'string' && /^(marathon|bloc-seul|bloc-famille|surcharge|lievre):/.test(id) ? id.slice(id.indexOf(':') + 1) : null);

/**
 * Exercices du jour pour un bloc : une suite de genres (ex. isolé puis mélangé), chacun dans sa
 * variante la moins récente ; on remplit jusqu'à `minutes`, sans répéter une variante.
 * @param {string[]} genres  ordre des genres à alterner
 * @param {boolean} [o.unParGeste]  0.41 : un seul exercice par geste précis dans la séance (les
 *   gestes des exercices de `exclure` comptent) ; le bloc « automatiser » (qui remplace la leçon)
 *   peut, lui, en mettre plusieurs sur son geste.
 * @returns {Array<{ id, titre, detail, minutes, aller, fait: boolean, pourquoi, genre }>}
 */
export function exercicesBloc(d, date, { genres, cibles, difficiles = [], minutes, exclure = [], isolesDeja = 0, geste = null, unParGeste = true, imposes = null }) {
  // `geste` : geste du jour FIGÉ au début de la séance (sinon, une fois travaillé, un autre geste
  // devient « le plus lent » et de nouveaux exercices apparaissent sans fin).
  // 0.47 : séance en cours (`imposes`) : le geste figé au début reste le geste du jour, même si la
  // leçon validée entre-temps a changé les cibles (sinon les exercices prévus sur lui disparaissaient).
  const g = geste && (cibles.includes(geste) || Array.isArray(imposes)) ? geste : gesteDuJour(d, cibles, difficiles);
  const a = ancrageDuJour(d);
  const mix = [...new Set([...(a?.cibles ?? []), ...difficiles.map((m) => m.cle)])].filter((x) => !x.endsWith(':direct'));
  // Sans « ami » appris (étape des gestes directs) : le mélange se fait sur les gestes directs.
  const amis = cibles.filter((x) => !x.endsWith(':direct'));
  // Les planches s'ouvrent avec « Le 5 et la pincée » ; avant, le bloc se fait au marathon et au lièvre.
  const ctx = { date, g, mix: mix.length ? mix : amis.length ? amis : cibles, planches: estValide(d, 'p1-3') || !!d.reglages?.decouverte, format: formatsPlanche(d), chiffresAncrage: Math.min(3, chiffresAppris(d)), plateau: plateaux(d, date)[0] ?? null };
  const aujourdhui = du(d, date);
  const pris = new Set(exclure);
  const gestesPris = new Set(exclure.map(gesteExercice).filter(Boolean));
  // 0.47 : le geste d'un exercice, aussi quand son identifiant ne le dit pas (marathon d'emprunts en
  // cascade : « marathon-mix » sur le seul cascade−, en double avec le lièvre sur ce même geste).
  const gesteDe = (y) => gesteExercice(y.id) ?? (y.aller?.[0] === 'rythme' && y.aller[1]?.cibles?.length === 1 ? y.aller[1].cibles[0] : null);
  const parGenre = Object.fromEntries([...new Set(genres)].map((x) => [x, moinsRecente(d, date, variantes(d, x, ctx))]));
  const res = [];
  // 0.45 : séance en cours : les exercices prévus au début, et eux seuls (le temps restant a pu
  // changer : sans cela, d'autres variantes étaient choisies et le bloc disparaissait).
  if (Array.isArray(imposes)) {
    for (const genre of genres) {
      for (const x of parGenre[genre]) {
        if (!imposes.includes(x.id) || pris.has(x.id)) continue;
        pris.add(x.id);
        res.push({ id: x.id, titre: x.titre, detail: x.detail, minutes: x.minutes, aller: x.aller, fait: aujourdhui.some(x.fait), pourquoi: x.pourquoi, genre });
      }
    }
    return res;
  }
  let total = 0;
  // On remplit en alternant les genres ; une variante doit tenir dans le temps restant (une
  // minute de marge), sauf la toute première, pour ne jamais laisser le bloc vide.
  // Deux exercices AU PLUS sur le geste seul (bloc « automatiser » compris) : au-delà, on passe
  // obligatoirement au mélangé, pour apprendre à reconnaître le geste parmi les autres.
  let isoles = isolesDeja;
  let avance = true;
  while (avance && total < minutes - 1) {
    avance = false;
    for (const genre of genres) {
      const reste = minutes - total;
      if (reste < 2 && res.length) break;
      if (genre.endsWith('-isole') && isoles >= MAX_ISOLES) continue;
      const libres = parGenre[genre].filter((y) => !pris.has(y.id) && !(unParGeste && gestesPris.has(gesteDe(y))));
      const x = libres.find((y) => y.minutes <= reste + 1) ?? (res.length ? null : libres[0]);
      if (!x) continue;
      if (genre.endsWith('-isole')) isoles += 1;
      pris.add(x.id);
      if (gesteDe(x)) gestesPris.add(gesteDe(x));
      res.push({ id: x.id, titre: x.titre, detail: x.detail, minutes: x.minutes, aller: x.aller, fait: aujourdhui.some(x.fait), pourquoi: x.pourquoi, genre });
      total += x.minutes;
      avance = true;
    }
  }
  return res;
}
