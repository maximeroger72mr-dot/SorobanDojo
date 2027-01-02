/**
 * Planches : feuilles de colonnes à calculer sur son soroban (imprimables).
 *
 * Réglages : 1, 2 ou 3 chiffres ; 5, 8 ou 10 lignes ; nombre de colonnes ; et surtout la CIBLE.
 * Avec un ami choisi, les colonnes ne contiennent QUE cet ami et des gestes directs, et cet ami
 * revient aussi souvent que possible : c'est la répétition du mouvement. « Tout ce que j'ai appris »
 * se limite aux gestes des leçons validées.
 */

import { ErreurGeneration, avecDelai } from '../core/generateur.js';
import { libellesModes, gesteTravaillable } from '../core/colonneGeste.js';
import { genererPlanche, genererPlancheGeste, genererPlancheSpeciale, GENRES_PLANCHE, paliersPyramide } from '../core/planche.js';
import { graineAleatoire, codeDepuisGraine } from '../core/hasard.js';
import { TOUS_LES_MOTIFS, famille, nomMotif, analyserMotif, PINCEES } from '../core/motifs.js';
import { enregistrerSession, proposerRecord, poidsAdaptatifs, motifsEnDifficulte, noterGestes, progression, memoriserPlanche, plancheMemorisee, aujourdhui } from '../core/progression.js';
import { gestesPermis } from '../core/permis.js';
import { PROPOSITION_JOUR, genererPlancheJour, enquetePossible } from '../core/enquete.js';
import { motifsAppris as motifsApprisDe, gestesLents, ancrageDuJour, estValide } from '../core/parcours.js';
import { sousPalier } from '../core/curriculum.js';
import { formatsPlanche, secondesParChiffre } from '../core/propositions.js';
import { systemeChoisi } from '../core/epreuves.js';
import { allureGrade, SURCOUT_PROBLEME_S } from '../core/allure.js';
import { tempsParUnite, SURCOUT_FEUILLE_S, NIVEAUX, formaterCadence, unites } from '../core/maitrise.js';
import { formatProbleme } from '../core/mesures.js';
import { localiserErreur } from '../core/diagnostic.js';
import { creerFeuille } from '../ui/feuille.js';
import { carteMaitrise } from '../ui/carteMaitrise.js';
import { h, formaterDuree, formaterPourcent, remplir } from '../ui/dom.js';

/** Temps accordé à la création d'une planche avant de se replier (l'écran ne doit jamais se figer). */
// 0.40.16 : 2 s (avant 1 s) : à 1 chiffre, ±1 petit ami « seul » demande 0,5 à 0,8 s sur un ordinateur rapide.
// 0.41 : 5 s (avant 2) : sur une machine lente, la même graine donnait plus souvent une planche de repli.
const DELAI_PLANCHE_MS = 5000;
// 0.42.1 : la première tentative ne prend que 60 % du budget : les replis gardent de quoi aboutir
// (« additions seules + cascades, 8 chiffres, 20 lignes » n'aboutissait plus).
const PREMIERE_PART = 0.6;

const reglages = { pyramideDepart: 1, pyramide: 'non', partMoins: 0.4, genre: 'gestes', chiffres: 2, lignes: 5, cible: 'appris', colonnes: 10, duree: 0, mode: 'seul', selection: new Set() };
const DIRECT = famille('direct');

/** Motifs des leçons validées (plus les gestes directs). */
export const motifsAppris = () => motifsApprisDe(progression());

/**
 * Contraintes strictes pour des gestes donnés : ces gestes et des gestes directs (0.58 : par la source
 * unique core/permis.js ; pour une cascade, les acquis et les grands amis en plus : sans eux, le marathon
 * de cascades ne formait aucune colonne, audit 0.57 A2-01).
 */
export function contraintesCibles(cibles) {
  return { autorises: gestesPermis(motifsAppris(), cibles), cibles, libelle: cibles.map(nomMotif).join(' + ') };
}

/** Choix de cible proposés (planches, marathon, lièvre). */
export function optionsCibles() {
  const motifsPar = (regle) => TOUS_LES_MOTIFS.filter((c) => analyserMotif(c).regle === regle).map((c) => [c, nomMotif(c)]);
  return [
    ['appris', 'Tout ce que j\'ai appris'],
    ['ancrage', 'Ancrage : mes dernières leçons et mes gestes faibles'],
    ['faibles', 'Mes points faibles'],
    ['lents', 'Vitesse : mes gestes les plus lents'],
    ['pincee', 'Pincée pure : poser et retirer 6, 7, 8, 9'],
    ['Familles', [['famille:petit', 'Tous les petits amis'], ['famille:grand', 'Tous les grands amis'], ['famille:mixte', 'Toutes les combinaisons'], ['famille:cascade', 'Retenues/emprunts en cascade']]],
    ['Petits amis', motifsPar('petit')],
    ['Grands amis', motifsPar('grand')],
    ['Combinaisons', motifsPar('mixte')],
  ];
}

/** Contraintes de génération pour une valeur de cible : { autorises, cibles, libelle }. */
export function contraintes(valeur) {
  if (valeur.startsWith('consolidation:')) {
    // Consolidation : le geste de la leçon, MÉLANGÉ aux gestes appris avant (il reste favori).
    const sp = sousPalier(valeur.slice(14));
    const appris = motifsAppris();
    const anciens = [...appris].filter((c) => !c.endsWith(':direct') && !sp.cibles.includes(c));
    return { autorises: new Set([...appris, ...sp.cibles]), cibles: [...sp.cibles, ...anciens], favoris: sp.cibles, libelle: `Consolidation : ${sp.titre}, mélangé aux gestes précédents` };
  }
  if (valeur === 'ancrage') {
    // Ancrage : les gestes des 2 ou 3 dernières leçons, mélangés aux gestes faibles du moment.
    const a = ancrageDuJour(progression());
    if (!a) return contraintes('appris');
    const appris = motifsAppris();
    const faibles = motifsEnDifficulte().map((m) => m.cle).filter((c) => appris.has(c));
    return { autorises: appris, cibles: [...new Set([...a.cibles, ...faibles])], favoris: faibles, libelle: `Ancrage : ${a.lecons.map((sp) => `« ${sp.titre} »`).join(', ')}${faibles.length ? ', avec vos gestes faibles' : ''}` };
  }
  // Pincée pure : uniquement des gestes directs, et la pincée (6 à 9) dans chaque colonne.
  if (valeur === 'pincee') return { autorises: new Set(DIRECT), cibles: PINCEES, libelle: 'Pincée pure : poser et retirer 6, 7, 8, 9 d\'un seul mouvement' };
  if (valeur === 'tout') return { autorises: null, cibles: TOUS_LES_MOTIFS.filter((c) => !c.endsWith(':direct')), libelle: 'Tout mélangé' };
  if (valeur === 'appris') {
    const appris = motifsAppris();
    const amis = [...appris].filter((c) => !c.endsWith(':direct'));
    return { autorises: appris, cibles: amis.length ? amis : DIRECT, libelle: 'Tout ce que j\'ai appris' };
  }
  let cibles;
  let libelle;
  if (valeur === 'choix') {
    // Sélection libre sur la carte de maîtrise (ex. +4 et −4 ensemble).
    cibles = [...reglages.selection];
    if (!cibles.length) return contraintes('appris');
    libelle = cibles.map(nomMotif).join(' + ');
  } else if (valeur === 'lents') {
    // Planche « vitesse » : les gestes appris les plus lents, pour les faire passer au niveau supérieur.
    cibles = gestesLents(progression()).map((g) => g.cle);
    libelle = 'Vitesse : mes gestes les plus lents';
    if (!cibles.length) return contraintes('appris');
  } else if (valeur === 'faibles') {
    cibles = motifsEnDifficulte().map((m) => m.cle);
    libelle = 'Mes points faibles';
    if (!cibles.length) return contraintes('appris');
  } else if (valeur.startsWith('famille:')) {
    cibles = famille(valeur.slice(8));
    libelle = { petit: 'Tous les petits amis', grand: 'Tous les grands amis', mixte: 'Toutes les combinaisons', cascade: 'Cascades' }[valeur.slice(8)];
  } else {
    cibles = [valeur];
    libelle = nomMotif(valeur);
  }
  // Strict : uniquement les gestes directs et les amis choisis (cascades : voir core/permis.js).
  return { autorises: gestesPermis(motifsAppris(), cibles), cibles, libelle };
}

/**
 * Mes feuilles : par type (même nombre de chiffres, même cible), la dernière, la moyenne, la
 * meilleure, et la tendance ; puis les 10 dernières feuilles, colorées selon le niveau atteint.
 */
function historiqueFeuilles() {
  const feuilles = progression().feuilles ?? [];
  if (!feuilles.length) return null;
  const couleur = (t) => {
    const n = [...NIVEAUX].reverse().find((x) => x.temps && t <= x.temps.addsub) ?? NIVEAUX[1];
    return `niveau-${n.id}`;
  };
  const types = {};
  for (const f of feuilles) (types[f.cle] ??= []).push(f);
  const lignes = Object.values(types).sort((a, b) => (a.at(-1).date < b.at(-1).date ? 1 : -1)).slice(0, 8).map((liste) => {
    const ts = liste.map((f) => f.t);
    const moyenne = ts.slice(-10).reduce((s, x) => s + x, 0) / Math.min(10, ts.length);
    const meilleure = Math.min(...ts);
    const debut = ts.slice(0, 3);
    const fin = ts.slice(-3);
    const tendance = liste.length >= 6 ? (fin.reduce((s, x) => s + x, 0) / fin.length) / (debut.reduce((s, x) => s + x, 0) / debut.length) - 1 : null;
    return h('tr', {}, h('td', {}, liste[0].libelle), h('td', {}, liste.length),
      h('td', {}, h('span', { class: `pastille-niveau ${couleur(liste.at(-1).t)}` }), ` ${formaterCadence(liste.at(-1).t)}`),
      h('td', {}, formaterCadence(moyenne)), h('td', {}, formaterCadence(meilleure)),
      h('td', {}, tendance === null ? '—' : tendance <= -0.03 ? `${Math.round(-tendance * 100)} % plus rapide` : tendance >= 0.03 ? `${Math.round(tendance * 100)} % plus lent` : 'stable'));
  });
  return h('div', {}, h('h2', {}, 'Mes feuilles'),
    h('p', { class: 'discret' }, 'Cadence en chiffres par minute (CPM : plus c\'est haut, mieux c\'est ; lecture et écriture des réponses déduites), par type de feuille : seules des feuilles du même type se comparent. La couleur suit les niveaux : bronze, argent, or, platine.'),
    h('table', {}, h('tr', {}, ['Type de feuille', 'Feuilles', 'Dernière', 'Moyenne (10 dernières)', 'Meilleure', 'Tendance'].map((x) => h('th', {}, x))), lignes));
}

/** Colonnes d'une planche minutée, d'après la vitesse mesurée (3 à 40). */
function colonnesPourDuree(r) {
  const parColonne = r.lignes * r.chiffres * secondesParChiffre(progression()) + 5;
  return Math.max(3, Math.min(40, Math.round((r.duree * 60) / parColonne)));
}

/** Gestes que les statistiques font tomber plus souvent dans une planche minutée : lents, puis fragiles. */
function gestesStats(cibles) {
  const lents = gestesLents(progression(), 3).map((g) => g.cle).filter((c) => cibles.includes(c));
  const fragiles = motifsEnDifficulte().map((m) => m.cle).filter((c) => cibles.includes(c));
  return { lents, fragiles };
}

/** Poids d'une planche minutée : l'équilibre habituel, ×2,5 pour un geste lent, ×3 pour un geste fragile. */
function poidsStats(cibles) {
  const poids = poidsAdaptatifs(cibles);
  const { lents, fragiles } = gestesStats(cibles);
  for (const c of lents) poids[c] = (poids[c] ?? 1) * 2.5;
  for (const c of fragiles) poids[c] = (poids[c] ?? 1) * 3;
  return poids;
}

function resumeDuree(r, cibles) {
  const s = secondesParChiffre(progression());
  const { lents, fragiles } = gestesStats(cibles ?? []);
  const plus = [...fragiles.map((c) => `${nomMotif(c)} (erreurs)`), ...lents.filter((c) => !fragiles.includes(c)).map((c) => `${nomMotif(c)} (lent)`)];
  return h('div', { class: 'carte' },
    h('p', {}, h('strong', {}, `Planche de ${r.duree} min : `), `${r.colonnes} colonnes, à votre allure actuelle (${s.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s par chiffre, d'après vos dernières feuilles).`),
    h('p', { class: 'discret' }, plus.length ? `D'après vos statistiques, il tombera plus souvent : ${plus.join(', ')}. Le reste de vos gestes reste présent, en proportion.` : 'Aucun geste lent ou fragile repéré dans cette sélection : tous vos gestes y tombent à part égale.'));
}

/**
 * Ce que la planche fait travailler, avant de commencer : son code, sa charge, les gestes visés
 * les plus présents, et les replis (ce que les réglages n'ont pas permis).
 */
function resumePlanche(planche, rejeu) {
  if (!planche.bilan) {
    return h('div', { class: 'carte resume-planche' }, h('strong', {}, `Planche ${planche.code}`), rejeu ? ' (rejouée) ' : ' ',
      h('span', { class: 'discret' }, 'Notez ce code pour la rejouer telle quelle, ou pour saisir plus tard les réponses d\'une planche imprimée.'));
  }
  const b = planche.bilan;
  const vus = Object.entries(b.occurrences).sort((x, y) => y[1] - x[1]);
  const gestes = vus.slice(0, 4).map(([cle, n]) => `${nomMotif(cle)} × ${n}`).join(' · ');
  const reste = vus.length > 4 ? ` · et ${vus.length - 4} autre${vus.length - 4 > 1 ? 's' : ''}` : '';
  const messages = [];
  for (const rp of b.replis ?? []) {
    if (rp.type === 'impossibles') messages.push(`Impossible avec ces réglages, donc absent de la planche : ${rp.cibles.map(nomMotif).join(', ')}.`);
    if (rp.type === 'assoupli') messages.push('Pour ce geste, les combinaisons possibles sont peu nombreuses : quelques colonnes répètent une valeur plus souvent que d\'habitude.');
    if (rp.type === 'simples') messages.push(`${rp.nombre} colonne${rp.nombre > 1 ? 's' : ''} sans piège : le geste et des gestes directs seulement.`);
    if (rp.type === 'sansFamille') messages.push('Aucun autre ami de cette famille n\'est encore appris : la planche travaille le geste seul.');
  }
  if (b.absents?.length) messages.push(`Pas trouvé de place pour : ${b.absents.map(nomMotif).join(', ')}.`);
  return h('div', { class: 'carte resume-planche' },
    h('p', {}, h('strong', {}, `Planche ${planche.code}`), rejeu ? ' (rejouée)' : '',
      h('span', { class: 'discret', title: 'La charge additionne les gestes de la planche : un geste direct pèse 0,6, un petit ami 1, un grand ami 1,1, une combinaison ou une cascade 1,4. Elle sert à comparer deux planches du même format.' }, ` · charge ${Math.round(b.coutTotal)}`)),
    gestes ? h('p', { class: 'discret' }, `Gestes travaillés : ${gestes}${reste}.`) : null,
    messages.map((m) => h('p', { class: 'retour' }, m)));
}

/**
 * Planche au format d'une colonne d'examen (mêmes chiffres, mêmes lignes) : ce que donnerait
 * le mitorizan de l'examen à ce rythme (ses 10 colonnes, ou 15 chez Zenkoren), en face du temps
 * que lui laisse l'allure du grade. Rien si aucun grade n'a ce format, ou si la feuille a
 * trop d'erreurs pour que son temps veuille dire quelque chose.
 */
function projectionExamen(r, b) {
  if (!b.total || b.justes / b.total < 0.7 || (r.genre && r.genre !== 'gestes')) return null;
  const sys = systemeChoisi(progression());
  const g = sys.grades.find((x) => (x.mitori.chiffres ?? x.mitori.max) === r.chiffres && x.mitori.lignes === r.lignes);
  if (!g) return null;
  const n = g.mitori.nb;
  const moi = (n * b.dureeNette) / b.total / 60000;
  const a = allureGrade(g);
  const besoin = (n * (r.lignes * r.chiffres * a.parChiffre + SURCOUT_PROBLEME_S)) / 60;
  const nf = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return h('p', { class: moi <= besoin ? 'retour ok' : 'discret' },
    `Format du ${g.nom} : à ce rythme, les ${n} colonnes de l'examen vous prendraient environ ${nf(moi)} min. L'allure du grade leur laisse environ ${nf(besoin)} min${moi <= besoin ? ' : vous êtes dans le temps.' : '.'}`);
}

export default {
  id: 'planches',
  titre: 'Planches',
  monter(el, app, params = {}) {
    let feuille = null;
    if (params.cible) { reglages.cible = params.cible; reglages.genre = 'gestes'; }
    if (params.genre) reglages.genre = params.genre;
    if (params.colonnes) reglages.colonnes = params.colonnes;
    if (params.lignes) reglages.lignes = params.lignes;
    // Un geste travaillé seul (« −2 petit ami ») ou parmi sa famille (« −2 parmi les petits amis »).
    if (params.mode) reglages.mode = params.mode;
    if (params.doigte != null) reglages.doigte = !!params.doigte; // clinique du doigté (0.38)
    // Planche proposée par la séance : son identifiant (pour la cocher) et son objectif.
    reglages.proposition = params.proposition ?? null;
    if (params.chiffres) reglages.chiffres = params.chiffres;
    // Par défaut : le format d'examen du grade visé (chiffres et lignes), dans la limite des
    // leçons validées ; on peut toujours choisir autre chose.
    else if (!progression().reglages?.decouverte) {
      const { vise } = formatsPlanche(progression());
      reglages.chiffres = vise.chiffres;
      if (!params.lignes) reglages.lignes = vise.lignes;
    }
    if (params.consolidation) {
      const sp = sousPalier(params.consolidation);
      Object.assign(reglages, { genre: 'gestes', cible: `consolidation:${sp.id}`, chiffres: Math.max(1, sp.chiffres), lignes: 5, colonnes: 10 });
    }
    if (params.ancrage) {
      const a = ancrageDuJour(progression());
      Object.assign(reglages, { genre: 'gestes', cible: 'ancrage', chiffres: a?.chiffres ?? 1, lignes: 5, colonnes: 10 });
    }
    const select = (cle, options, conv = (x) => x) => {
      const s = h('select', { onchange: (e) => { reglages[cle] = conv(e.target.value); } },
        options.map(([v, t]) => (Array.isArray(t)
          ? h('optgroup', { label: v }, t.map(([v2, t2]) => h('option', { value: v2 }, t2)))
          : h('option', { value: v }, t))));
      s.value = String(reglages[cle]);
      return s;
    };
    const motifsPar = (regle) => TOUS_LES_MOTIFS.filter((c) => analyserMotif(c).regle === regle).map((c) => [c, nomMotif(c)]);

    const zone = h('div', {});
    // Rejouer une planche par son code (affiché sur la planche, imprimé avec elle).
    const rejouerCode = () => {
      const champ = h('input', { type: 'text', maxlength: 6, size: 8, placeholder: 'Code', 'aria-label': 'Code de la planche à rejouer', autocomplete: 'off' });
      const retour = h('span', { class: 'discret' });
      const ouvrir = () => {
        const p = plancheMemorisee(champ.value);
        retour.textContent = p ? '' : ' Code inconnu : seules les 20 dernières planches sont gardées.';
        if (p) lancer(p);
      };
      champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ouvrir(); } });
      return h('span', { class: 'discret rejouer-code' }, 'ou rejouer le code ', champ, ' ', h('button', { class: 'btn', onclick: ouvrir }, 'Ouvrir'), retour);
    };
    // Pour un geste : « −2 petit ami » (seul, avec des gestes directs et un piège) ou
    // « −2 parmi les petits amis » (au milieu des autres amis de sa famille).
    const choixMode = h('select', { onchange: (e) => { reglages.mode = e.target.value; } });
    const majMode = () => {
      const ok = gesteTravaillable(reglages.cible);
      choixMode.style.display = ok ? '' : 'none';
      if (!ok) return;
      const l = libellesModes(reglages.cible);
      remplir(choixMode, h('option', { value: 'seul' }, l.seul), h('option', { value: 'famille' }, l.famille));
      choixMode.value = reglages.mode === 'famille' ? 'famille' : 'seul';
    };
    majMode();
    el.append(
      h('h1', {}, 'Planches'),
      h('p', { class: 'discret' }, 'Des colonnes à calculer sur votre soroban, puis à corriger. Choisissez un ami pour en répéter le geste : la planche ne contiendra que lui et des gestes directs. Les feuilles s\'impriment.'),
      h('div', { class: 'reglages' },
        select('genre', [['gestes', 'Additions et soustractions'], ['additions', 'Additions seules'], ...Object.entries(GENRES_PLANCHE)], String),
        (() => { const x = select('chiffres', Array.from({ length: 10 }, (_, i) => [i + 1, `${i + 1} chiffre${i ? 's' : ''}`]), Number); x.dataset.role = 'chiffres'; return x; })(),
        (() => { const x = select('lignes', [3, 4, 5, 6, 7, 8, 10, 15, 20].map((n) => [n, `${n} lignes`]), Number); x.dataset.role = 'lignes'; return x; })(),
        h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { reglages.zeros = e.target.checked; } }), ' zéros internes'),
        h('label', { title: 'Rappel des doigts à côté de chaque ligne : pouce, index, céleste.' },
          h('input', { type: 'checkbox', checked: !!reglages.doigte, onchange: (e) => { reglages.doigte = e.target.checked; } }), ' rappel doigté'),
        select('colonnes', [[5, '5 colonnes'], [10, '10 colonnes'], [20, '20 colonnes'], [30, '30 colonnes']], Number),
        // 0.40.17 : planche minutée : le nombre de colonnes suit la vitesse mesurée (vos dernières feuilles),
        // et le contenu vos statistiques (gestes lents et fragiles plus fréquents).
        (() => { const x = select('duree', [[0, 'Durée : au nombre de colonnes'], [3, 'Planche de 3 min'], [5, 'Planche de 5 min'], [10, 'Planche de 10 min'], [15, 'Planche de 15 min']], Number); x.title = 'Le nombre de colonnes suit votre vitesse mesurée ; vos gestes lents et fragiles y tombent plus souvent.'; return x; })(),
        (() => { const x = select('pyramide', [['non', 'Taille fixe'], ['chiffres', 'Pyramide : de plus en plus de chiffres'], ['lignes', 'Pyramide : de plus en plus de lignes']], String); x.title = 'La planche monte en trois paliers jusqu\'au réglage choisi : on commence court, on finit long.'; return x; })(),
        (() => { const x = select('pyramideDepart', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, `pyramide : départ à ${n}`]), Number); x.dataset.role = 'pyramide-depart'; x.title = 'Premier palier de la pyramide : nombre de chiffres (ou de lignes, 3 au moins) des premières colonnes.'; return x; })(),
        (() => { const x = select('partMoins', [[0, 'aucune colonne avec soustractions'], [0.2, '1 colonne sur 5 avec soustractions'], [0.4, '2 colonnes sur 5 avec soustractions'], [0.7, '7 colonnes sur 10 avec soustractions'], [1, 'toutes avec soustractions']], Number); x.dataset.role = 'part-moins'; return x; })(),
        select('cible', [
          ['appris', 'Tout ce que j\'ai appris'],
          ['choix', 'Choisir sur la carte (plusieurs gestes)…'],
          ['faibles', 'Mes points faibles'],
          ['lents', 'Vitesse : mes gestes les plus lents'],
          ['tout', 'Tout mélangé'],
          ['Familles', [['famille:petit', 'Tous les petits amis'], ['famille:grand', 'Tous les grands amis'], ['famille:mixte', 'Toutes les combinaisons'], ['famille:cascade', 'Retenues/emprunts en cascade']]],
          ['Petits amis', motifsPar('petit')],
          ['Grands amis', motifsPar('grand')],
          ['Combinaisons', motifsPar('mixte')],
        ]),
        choixMode,
        h('button', { class: 'btn principal', onclick: () => { reglages.proposition = null; lancer(); } }, 'Créer la planche'),
        rejouerCode()),
      zone, historiqueFeuilles());

    /**
     * Crée et affiche une planche. `rejeu` : une planche déjà créée (bouton « Rejouer », ou code
     * tapé), reprise telle quelle : mêmes colonnes, même ordre.
     */
    // 0.42 : une planche neuve se prépare après un premier affichage (« Préparation… ») : l'écran ne
    // reste plus figé sans rien dire pendant la recherche des colonnes.
    function lancer(rejeu = null) {
      feuille?.detruire();
      if (rejeu) { lancerMaintenant(rejeu); return; }
      remplir(zone, h('p', { class: 'discret', role: 'status' }, 'Préparation de la planche…'));
      setTimeout(() => lancerMaintenant(null), 20);
    }
    function lancerMaintenant(rejeu) {
      remplir(zone);
      const r = rejeu ? { ...rejeu.reglages } : { ...reglages };
      // 0.40.17 : planche minutée : colonnes d'après la vitesse (calcul + 5 s pour écrire chaque réponse).
      if (!rejeu && r.duree > 0 && !r.proposition) r.colonnes = colonnesPourDuree(r);
      let c = rejeu ? { cibles: rejeu.cibles, libelle: rejeu.libelle } : contraintes(r.cible);
      if (r.proposition && params.objectif) zone.append(h('div', { class: 'carte objectif-planche' }, h('strong', {}, 'Objectif : '), params.objectif));
      let planche = rejeu;
      const mode = r.mode === 'famille' ? 'famille' : 'seul';
      /**
       * Fabrique une planche pour des réglages donnés (nombre de chiffres, de lignes, de colonnes).
       * Rend { planche, c } ou null. Sert telle quelle, ou palier par palier pour une pyramide.
       */
      const fabriquer = (r, c, graine) => {
        let planche = null;
        // 0.42 : 5 s AU TOTAL pour toutes les tentatives (avant : 5 s par tentative, jusqu'à 15 s
        // d'écran figé) ; le dernier repli garde 1 s.
        const fin = Date.now() + DELAI_PLANCHE_MS;
        const reste = (min = 200) => Math.max(min, fin - Date.now());
        // Genres d'examen (longueurs mêlées, négatifs, décimaux…) : pas de planificateur de gestes.
        if (GENRES_PLANCHE[r.genre]) {
          try {
            planche = genererPlancheSpeciale({ genre: r.genre, chiffres: r.chiffres, lignes: r.lignes, colonnes: r.colonnes, partMoins: r.partMoins }, graine);
            c = { cibles: [], libelle: GENRES_PLANCHE[r.genre] };
          } catch (e) {
            if (!(e instanceof ErreurGeneration)) throw e;
            zone.append(h('p', { class: 'retour erreur' }, 'Impossible de créer cette planche : choisissez plus de chiffres ou moins de colonnes.'));
            return null;
          }
        }
        // Additions seules : seuls les gestes d'addition sont visés, aucune ligne à soustraire.
        if (!planche && r.genre === 'additions') {
          const plus = c.cibles.filter((x) => x.startsWith('+') || x === 'cascade+');
          // Sans soustraction, la colonne ne fait que monter : il faut des retenues pour tenir sur
          // plusieurs lignes. Tous les gestes d'addition déjà appris sont donc PERMIS (les gestes
          // choisis restent ceux que la planche vise).
          const permis = c.autorises ? new Set([...c.autorises, ...motifsAppris()]) : null;
          c = { ...c, autorises: permis, cibles: plus.length ? plus : famille('direct').filter((x) => x.startsWith('+')), libelle: `Additions seules · ${c.libelle}`, ops: ['+'] };
        }
        // 0.66 : la planche du jour (core/enquete.js) : l'élève n'y voit qu'une planche sur tous ses gestes.
        if (!planche && r.proposition === PROPOSITION_JOUR && enquetePossible(progression())) planche = avecDelai(reste(), () => genererPlancheJour(progression(), aujourdhui(), graine));
        // Un geste : colonnes construites par rôles (le geste 2 fois, un piège, des directs…).
        if (!planche && r.genre !== 'additions' && gesteTravaillable(r.cible)) {
          planche = avecDelai(Math.min(reste(), PREMIERE_PART * DELAI_PLANCHE_MS), () => genererPlancheGeste({ cible: r.cible, mode, chiffres: r.chiffres, lignes: r.lignes, colonnes: r.colonnes, appris: motifsAppris() }, graine));
          if (planche) {
            planche.parRoles = true;
            c = { cibles: [r.cible], libelle: libellesModes(r.cible)[mode] };
          } else {
            zone.append(h('p', { class: 'retour' }, 'Ce geste ne permet pas de former ces colonnes avec ces réglages : planche classique.'));
          }
        }
        if (!planche) {
          const poids = r.duree > 0 ? poidsStats(c.cibles) : poidsAdaptatifs(c.cibles);
          for (const f of c.favoris ?? []) poids[f] = (poids[f] ?? 1) * 3;
          // Création de la planche : jamais vide, jamais deux colonnes identiques. Si ces réglages ne
          // permettent pas de colonne (cascades à 1 chiffre…), repli explicite : 2 chiffres, puis
          // tous les gestes appris.
          // Après les grands amis : premier nombre à la longueur annoncée, comme à l'examen.
          const config = { chiffres: r.chiffres, lignes: r.lignes, colonnes: r.colonnes, autorises: c.autorises, cibles: c.cibles, poids, zeros: !!r.zeros, ops: c.ops, longueurFixe: estValide(progression(), 'p4-5') };
          const replis = [
            [config, null],
            [{ ...config, chiffres: Math.max(2, r.chiffres) }, `Ces colonnes demandent au moins 2 chiffres : planche à ${Math.max(2, r.chiffres)} chiffres.`],
            // (additions seules : le repli reste sans soustraction, avec moins de lignes s'il le faut)
            c.ops ? [{ ...config, lignes: Math.min(3, r.lignes), chiffres: Math.max(2, r.chiffres) }, (estValide(progression(), 'p3-4') ? 'Des additions seules aussi longues, avec ces gestes, ne se forment pas assez vite : planche à 3 lignes.' : 'Avec les gestes appris, des additions seules ne tiennent pas sur autant de lignes (il faudrait des retenues, donc les grands amis) : planche à 3 lignes.')] : [{ ...config, ...(({ autorises, cibles }) => ({ autorises, cibles }))(contraintes('appris')) }, 'Impossible de former des colonnes avec ce geste et ces réglages : planche sur tous vos gestes appris.'],
          ];
          // 0.40.17 : cascades à 1 chiffre : le total plafonne sous 100, une retenue en cascade n'y passe
          // presque jamais (1 à 2 s de recherche) : directement à 2 chiffres.
          const cascades = c.cibles.length && c.cibles.every((x) => x.startsWith('cascade'));
          for (const [k, [p, message]] of replis.entries()) {
            if (cascades && p.chiffres < 2 && p.cibles.every((x) => x.startsWith('cascade'))) continue;
            // 0.42.1 : un repli identique à la tentative d'avant (déjà 2 chiffres ou plus) ne refait pas la même recherche.
            if (k > 0 && p.chiffres === replis[k - 1][0].chiffres && p.lignes === replis[k - 1][0].lignes && p.cibles === replis[k - 1][0].cibles) continue;
            try {
              planche = avecDelai(k === 0 ? Math.min(reste(), PREMIERE_PART * DELAI_PLANCHE_MS) : reste(k === replis.length - 1 ? 1000 : 200), () => genererPlanche(p, graine));
              if (message) zone.append(h('p', { class: 'retour' }, message));
              // Le titre et le résumé annoncent la planche réellement créée, pas la demande.
              Object.assign(r, { chiffres: p.chiffres, lignes: p.lignes });
              break;
            } catch (e) {
              if (!(e instanceof ErreurGeneration)) throw e;
              planche = null;
            }
          }
        }
        return planche ? { planche, c } : null;
      };
      if (!planche) {
        const graine = graineAleatoire();
        const paliers = paliersPyramide(r.pyramide, { ...r, depart: r.pyramideDepart });
        if (paliers) {
          // Pyramide : la planche monte par paliers (chiffres ou lignes), du court au long.
          const morceaux = paliers.map((t, n) => fabriquer({ ...r, ...t }, c, (graine + 7919 * n) >>> 0));
          if (morceaux.every(Boolean)) {
            planche = { graine, code: codeDepuisGraine(graine), colonnes: morceaux.flatMap((m) => m.planche.colonnes), bilan: null, speciale: !!morceaux[0].planche.speciale };
            c = { ...morceaux.at(-1).c, libelle: `${morceaux.at(-1).c.libelle} · pyramide de ${r.pyramide}` };
          }
        } else {
          const f = fabriquer(r, c, graine);
          if (f) ({ planche, c } = f);
        }
        if (!planche) { zone.append(h('p', { class: 'retour erreur' }, 'Cette planche ne peut pas être créée avec ces réglages : choisissez moins de chiffres ou de lignes, ou davantage de gestes.')); return; }
        Object.assign(planche, { reglages: r, cibles: c.cibles, libelle: c.libelle });
        memoriserPlanche(planche);
      }
      const problemes = planche.colonnes;
      if (planche.parRoles) {
        zone.append(h('p', { class: 'discret' }, mode === 'famille'
          ? 'Le geste 2 fois par colonne, au milieu d\'autres amis de sa famille, avec un piège (le même chiffre fait par un autre geste) et des gestes directs : choisissez le bon geste à chaque ligne.'
          : 'Le geste 2 fois par colonne, des gestes directs, et un piège : le même chiffre, mais en geste direct. Regardez la tige avant d\'agir.'));
      }
      zone.append(resumePlanche(planche, !!rejeu));
      // 0.41 : ce que la planche a changé par rapport à la demande, toujours dit.
      if (!rejeu && !planche.speciale && (!r.pyramide || r.pyramide === 'non')) {
        const cols = planche.colonnes.filter((c) => c.lignes);
        const lignesReelles = [...new Set(cols.map((c) => c.lignes.length))].sort((a, b) => a - b);
        const chiffresReels = Math.max(...cols.flatMap((c) => c.lignes.slice(1).filter((l) => !l.dizaine && !(r.chiffres === 1 && l.n % 10 === 0 && l.n <= 40)).map((l) => String(l.n).length)));
        const ecarts = [];
        if (lignesReelles.length && (lignesReelles[0] < r.lignes - 1 || lignesReelles.at(-1) > r.lignes + 1)) ecarts.push(`${r.lignes} lignes demandées, ${lignesReelles.length > 1 ? `${lignesReelles[0]} à ${lignesReelles.at(-1)}` : lignesReelles[0]} obtenues`);
        if (Number.isFinite(chiffresReels) && chiffresReels > r.chiffres) ecarts.push(`${r.chiffres} chiffre${r.chiffres > 1 ? 's' : ''} demandé${r.chiffres > 1 ? 's' : ''}, nombres jusqu'à ${chiffresReels} chiffres`);
        if (ecarts.length) zone.append(h('p', { class: 'retour' }, `Planche ajustée : ${ecarts.join(' ; ')}. Avec ces gestes, la planche demandée n'était pas réalisable telle quelle.`));
      }
      if (r.duree > 0 && !r.proposition) zone.append(resumeDuree(r, c.cibles));
      const suffixe = planche.parRoles ? `-${mode}` : r.proposition === PROPOSITION_JOUR ? '-jour' : '';
      const genre = `${r.genre && r.genre !== 'gestes' ? r.genre : r.cible}${r.pyramide && r.pyramide !== 'non' ? `-pyr-${r.pyramide}` : ''}`;
      const cleRecord = `planche-${r.chiffres}-${r.lignes}-${r.colonnes}-${genre}${suffixe}`;
      const jusqua = r.pyramide && r.pyramide !== 'non' ? 'jusqu\'à ' : '';
      const titre = `${c.libelle} · ${r.pyramide === 'chiffres' ? jusqua : ''}${r.chiffres} chiffre${r.chiffres > 1 ? 's' : ''} · ${r.pyramide === 'lignes' ? jusqua : ''}${r.lignes} lignes`;
      feuille = creerFeuille(zone, {
        mesure: (!r.genre || ['gestes', 'examen', 'dan'].includes(r.genre)) && (!r.pyramide || r.pyramide === 'non') ? { source: 'entrainement' } : null,
        doigte: !!r.doigte,
        journal: { src: 'planche', rejeu: !!rejeu, p: r.proposition },
        reprises: 3, // colonnes fausses dont l'erreur est identifiée : reprise proposée, 3 au plus
        historique: { cle: `planche-${r.chiffres}-${r.lignes}-${genre}${suffixe}`, libelle: titre },
        titre: `${titre} · planche ${planche.code}`,
        // Pyramide : un titre par palier (« 3 chiffres », « 4 chiffres »…), pour voir la montée.
        sections: (() => {
          const paliers = paliersPyramide(r.pyramide, { chiffres: r.chiffres, lignes: r.lignes, colonnes: problemes.length, depart: r.pyramideDepart });
          if (!paliers) return [{ problemes }];
          let debut = 0;
          return paliers.map((t) => {
            const n = r.pyramide === 'chiffres' ? t.chiffres : t.lignes;
            const sec = { titre: `${n} ${r.pyramide === 'chiffres' ? `chiffre${n > 1 ? 's' : ''}` : 'lignes'}`, problemes: problemes.slice(debut, debut + t.colonnes) };
            debut += t.colonnes;
            return sec;
          });
        })(),
        surFin: (b) => {
          (async () => {
            const dureeMoyenne = b.dureeNette / b.total;
            for (const x of b.resultats) {
              // Réussite : tous les gestes de la colonne sont crédités. Erreur : seul un geste
              // prouvé par le résultat est mis en cause (jamais d'accusation au hasard).
              const loc = x.juste || x.reponse === null ? null : localiserErreur(x.ex, x.reponse);
              // Le temps d'une feuille est une moyenne : il ne renseigne la vitesse d'un geste que si
              // la planche ne vise QUE ce geste. Sinon, seule la justesse compte.
              const t = c.cibles.length === 1 ? tempsParUnite(x.ex, dureeMoyenne, SURCOUT_FEUILLE_S) : null;
              if (x.ex.motifs) await noterGestes(x.juste ? x.ex.motifs : [], loc?.motifs ?? [], t, { format: formatProbleme(x.ex), colonne: x.ex.motifs, unites: unites(x.ex) });
            }
            await enregistrerSession({ module: 'planches', mode: planche.speciale ? `genre:${r.genre}` : r.cible, reglages: r, total: b.total, justes: b.justes, dureeMs: b.dureeNette });
          })();
          // Record : seulement sur une planche découverte (rejouée, on connaît déjà les colonnes).
          const record = b.justes === b.total && !rejeu ? proposerRecord(cleRecord, b.dureeMs) : Promise.resolve(false);
          const info = h('p', {}, `Réussite ${formaterPourcent(b.justes, b.total)} · temps ${formaterDuree(b.dureeMs)}`);
          const projection = r.pyramide && r.pyramide !== 'non' ? null : projectionExamen(r, b);
          record.then((oui) => { if (oui) info.append(' · nouveau record personnel !'); });
          return h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${b.justes} / ${b.total}`), info, projection,
            h('p', { class: 'discret' }, 'Sur une colonne fausse, « Expliquer » montre chaque ligne avec ses sous-totaux. Quand l\'erreur est repérée sur une ligne précise, la colonne peut être reprise tout de suite (3 au plus par planche).'),
            h('div', { class: 'actions' },
              h('button', { class: 'btn principal', onclick: () => lancer() }, 'Nouvelle planche'),
              h('button', { class: 'btn', title: 'Les mêmes colonnes, dans le même ordre : pour comparer deux temps sur la même planche.', onclick: () => lancer(planche) }, 'Rejouer cette planche')));
        },
      });
    }

    // Sélection de plusieurs gestes sur la carte de maîtrise, visible avec l'option « Choisir sur la carte ».
    const selCible = [...el.querySelectorAll('.reglages select')].find((x) => x.querySelector('option[value="choix"]'));
    const resume = h('p', { class: 'discret' });
    const majResume = () => { resume.textContent = reglages.selection.size ? `Choisis : ${[...reglages.selection].map(nomMotif).join(' · ')}` : 'Cliquez les gestes à travailler ensemble (ex. +4 et −4). Les gestes directs sont toujours permis.'; };
    const zoneChoix = h('div', { class: 'carte zone-choix' }, resume, carteMaitrise({ selection: reglages.selection, surSelection: majResume, sansDirects: true }));
    majResume();
    zone.before(zoneChoix);
    const majChoix = () => { zoneChoix.style.display = reglages.cible === 'choix' ? '' : 'none'; };
    selCible.addEventListener('change', majChoix);
    selCible.addEventListener('change', majMode);
    majChoix();
    // Formats d'examen, négatifs, décimaux : le choix des gestes, le mode et les zéros ne s'y
    // appliquent pas ; on les retire de l'écran plutôt que de les ignorer en silence.
    const selGenre = el.querySelector('.reglages select');
    const caseZeros = el.querySelector('.reglages label');
    const majGenre = () => {
      const special = !!GENRES_PLANCHE[reglages.genre];
      selCible.style.display = special ? 'none' : '';
      el.querySelector('select[data-role="pyramide-depart"]').style.display = reglages.pyramide !== 'non' ? '' : 'none';
      // La part de colonnes avec soustractions ne concerne que le format d'examen.
      el.querySelector('select[data-role="part-moins"]').style.display = reglages.genre === 'examen' ? '' : 'none';
      caseZeros.style.display = special ? 'none' : '';
      if (special) { choixMode.style.display = 'none'; zoneChoix.style.display = 'none'; } else { majMode(); majChoix(); }
      // Additions seules : pas de planche « par rôles » (elle contient des soustractions).
      if (reglages.genre === 'additions') choixMode.style.display = 'none';
      // 0.41 : réglages sans effet ou impossibles, grisés plutôt qu'ignorés en silence.
      //  - format des dan : 10 lignes de 5 à 10 chiffres, toujours ;
      //  - décimaux : 6 chiffres au plus ;
      //  - additions seules + pincée pure : impossible sans les grands amis (il faut des retenues).
      const selCh = el.querySelector('select[data-role="chiffres"]');
      const selLi = el.querySelector('select[data-role="lignes"]');
      selCh.disabled = selLi.disabled = reglages.genre === 'dan';
      selCh.title = selLi.title = reglages.genre === 'dan' ? 'Format des dan : 10 lignes de 5 à 10 chiffres, toujours.' : '';
      for (const o of selCh.options) o.disabled = reglages.genre === 'decimaux' && Number(o.value) > 6;
      if (reglages.genre === 'decimaux' && reglages.chiffres > 6) { reglages.chiffres = 6; selCh.value = '6'; }
      const sansGrands = !famille('grand').some((c) => motifsAppris().has(c));
      const optPincee = selCible.querySelector('option[value="pincee"]');
      if (optPincee) optPincee.disabled = reglages.genre === 'additions' && sansGrands;
      if (optPincee?.disabled && reglages.cible === 'pincee') { reglages.cible = 'appris'; selCible.value = 'appris'; }
    };
    selGenre.addEventListener('change', majGenre);
    el.querySelector('.reglages select:has(option[value="lignes"])')?.addEventListener('change', majGenre);
    selCible.addEventListener('change', majGenre);
    majGenre();
    // Maintien (0.39) : rejouer la planche la plus récente au format d'examen, pour battre son temps.
    const recente = params.rejeuRecent ? [...(progression().planches ?? [])].reverse().find((p) => (p.reglages?.lignes ?? 0) >= (params.lignes ?? 5) && (p.reglages?.chiffres ?? 0) >= (params.chiffres ?? 1)) : null;
    if (recente) lancer(recente);
    else if (params.auto) lancer();
    return () => feuille?.detruire();
  },
};
