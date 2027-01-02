/**
 * Feuille d'exercices : tous les problèmes affichés d'un coup, comme une feuille d'examen ou
 * une page de cahier. L'élève calcule chaque problème sur son soroban et inscrit le résultat
 * dans la case. « Corriger » (ou la fin du temps imparti) note la feuille.
 *
 * La feuille peut être IMPRIMÉE pour travailler loin de l'écran : le corrigé est imprimé
 * sur une page séparée.
 */

import { diagnostiquer, erreurIdentifiee, typeErreurOperation } from '../core/diagnostic.js';
import { noterErreurColonne, noterErreurOperation, noterFeuille, noterVolume, noterMesures, noterColonnes, aujourdhui } from '../core/progression.js';
import { absences } from '../core/journal.js';
import { mesuresFeuille } from '../core/mesures.js';
import { NIVEAUX, unites, familleTemps, formaterTemps, formaterCadence, SURCOUT_FEUILLE_S } from '../core/maitrise.js';
import { lireReponse, egal, milliersCorrects } from '../core/nombres.js';
import { poidsProbleme, ecartAllure, allureGrade } from '../core/allure.js';
import { rendreEnonce } from './enonce.js';
import { ouvrirExplication } from './explication.js';
import { h, formaterDuree, formaterNombre, remplir, raccourcis } from './dom.js';

/**
 * Liasse de bordereaux (denpyōzan, 伝票算) : un bordereau à la fois, qu'on tourne avec les boutons
 * ou Page suivante / Page précédente, comme on tourne les feuillets d'une vraie liasse (0.38.3).
 */
function liasse(bordereaux) {
  let k = 0;
  let visee = null; // 0.56 : la ligne du problème en cours, repérée d'un trait (entraînement)
  const corps = h('div', { class: 'bordereau' });
  const numero = h('span', { class: 'numero-bordereau' });
  const afficher = () => {
    numero.textContent = `${k + 1} / ${bordereaux.length}`;
    remplir(corps, h('div', { class: 'bordereau-titre' }, `Bordereau n° ${k + 1}`),
      h('ol', {}, bordereaux[k].map((x, j) => h('li', { class: j + 1 === visee ? 'visee' : '' }, formaterNombre(x)))));
  };
  const tourner = (pas) => { k = Math.max(0, Math.min(bordereaux.length - 1, k + pas)); afficher(); };
  afficher();
  // 0.56 (audit visuel) : le bordereau en grand, les flèches et le numéro dessous, comme une liasse qu'on feuillette.
  const el = h('div', { class: 'liasse', tabindex: '0', 'aria-label': 'Liasse de bordereaux' }, corps,
    h('div', { class: 'tourner' }, h('button', { class: 'btn', type: 'button', 'aria-label': 'Bordereau précédent', onclick: () => tourner(-1) }, '◀'), numero,
      h('button', { class: 'btn', type: 'button', 'aria-label': 'Bordereau suivant', onclick: () => tourner(1) }, '▶')),
    h('span', { class: 'discret' }, 'Page suivante / précédente pour tourner'));
  el.viser = (ligne) => { visee = ligne; afficher(); };
  el.addEventListener('keydown', (e) => { if (e.key === 'PageDown' || e.key === 'ArrowRight') { tourner(1); e.preventDefault(); } if (e.key === 'PageUp' || e.key === 'ArrowLeft') { tourner(-1); e.preventDefault(); } });
  document.addEventListener('keydown', (e) => { if (!el.isConnected) return; if (e.key === 'PageDown') { tourner(1); e.preventDefault(); } if (e.key === 'PageUp') { tourner(-1); e.preventDefault(); } });
  return el;
}

/** 0.56 : taille des chiffres et largeur des cases d'une feuille de colonnes, selon le plus long nombre (signe compris). */
export function styleColonnes(car) {
  const rem = car <= 6 ? 2.4 : car <= 8 ? 2.1 : car <= 11 ? 1.85 : 1.6;
  const px = Math.round(car * rem * 16 * 0.62 + 40);
  return `--taille-feuille: ${rem}rem; grid-template-columns: repeat(auto-fill, minmax(${Math.max(130, px)}px, 1fr))`;
}

/**
 * @param {HTMLElement} conteneur
 * @param {object} o
 * @param {string} o.titre
 * @param {Array<{titre?:string, points?:number, problemes:Array}>} o.sections
 * @param {number|null} [o.minutes]  limite de temps (compte à rebours), ou null (chronomètre)
 * @param {(bilan) => any} [o.surFin]  { justes, total, points, pointsMax, parSection, dureeMs, resultats }
 * @param {boolean} [o.doigte]  rappel doigté à côté de chaque ligne des colonnes
 * @param {{cle: string, libelle: string}} [o.historique]  type de feuille, pour suivre ses résultats
 * @param {{ part:number }} [o.allure]  épreuve chronométrée : afficher l'avance ou le retard sur
 *   l'allure nécessaire (option ; jamais en examen pur)
 * @param {boolean} [o.milliers]  exiger les séparateurs de milliers (examen pur, 1er au 3e kyū)
 * @param {boolean} [o.parEpreuve]  chaque section a son propre temps (sec.minutes) : on les passe
 *   l'une après l'autre, sans revenir en arrière (épreuves d'anzan)
 * @param {{ source: 'entrainement'|'examen', grade?: object }} [o.mesure]  la feuille est une mesure
 *   de vitesse (0.39, voir core/mesures.js) ; grade : pour une feuille qui mêle colonnes, × et ÷
 * @param {{ src: string, rejeu?: boolean, p?: string }} [o.journal]  d'où vient la feuille, pour le journal des colonnes (0.66)
 * @param {number} [o.reprises]  nombre de colonnes fausses, au plus, dont on propose la reprise
 *   immédiate ; seulement quand l'erreur est identifiée sans ambiguïté (jamais en examen)
 */
export function creerFeuille(conteneur, o) {
  const parEpreuve = !!o.parEpreuve && o.sections.length > 1 && o.sections.every((x) => x.minutes);
  let limiteMs = o.minutes ? o.minutes * 60000 : null;
  if (parEpreuve) limiteMs = o.sections[0].minutes * 60000;
  const chrono = h('span', { class: 'chrono-feuille' });
  const allure = h('span', { class: 'allure-feuille', title: 'Avance ou retard sur l\'allure qui permet de traiter la part du sujet nécessaire pour réussir.' });
  const btnCorriger = h('button', { class: 'btn principal', onclick: () => (parEpreuve && courante < o.sections.length - 1 ? passerEpreuve() : corriger()) }, parEpreuve ? 'Épreuve suivante' : 'Corriger');
  // 0.41 : vérification (見直し, mi-naoshi) : une seconde passe chronométrée sur la même feuille, avant
  // de corriger, pour s'entraîner à retrouver ses fautes. Les réponses de la 1re passe sont gardées :
  // le bilan dit combien de fautes la vérification a trouvées, et combien de temps elle a pris.
  let verification = null; // { debut, reponses: [] }
  const btnVerifier = o.verification !== false && !parEpreuve ? h('button', { class: 'btn', title: 'Mi-naoshi : repasser sur ses colonnes, chronométré, avant de corriger.', onclick: () => {
    if (verification || fini) return;
    viser(-1);
    tempsFige = true;
    verification = { debut: performance.now(), reponses: cases.map((c) => c.input.value) };
    btnVerifier.disabled = true;
    btnVerifier.textContent = 'Vérification en cours (見直し)…';
    racine.classList.add('en-verification');
    // 0.44 : quoi faire, au lieu d'un bouton grisé muet. On ne refait pas tout : on contrôle.
    const douteuses = cases.filter((c) => c.douteuse).length;
    bandeauVerif.hidden = false;
    remplir(bandeauVerif, h('strong', {}, 'Vérification (見直し) : ne refaites pas tout. '),
      h('ol', {}, h('li', {}, 'Contrôle des unités : la somme des chiffres des unités doit finir comme votre réponse.'),
        h('li', {}, 'Ordre de grandeur : les nombres arrondis à leur premier chiffre donnent le début de la réponse.'),
        h('li', {}, douteuses ? `Recalculez en entier, de bas en haut, vos ${douteuses} colonne${douteuses > 1 ? 's' : ''} marquée${douteuses > 1 ? 's' : ''} « ? », et celles qu'un contrôle fait tiquer.` : 'Recalculez en entier, de bas en haut, seulement les colonnes qu\'un contrôle fait tiquer.')),
      h('p', { style: 'margin:4px 0 0' }, 'Corrigez les cases si besoin, puis « Corriger ». Le chrono de la vérification tourne.'));
    bandeauVerif.scrollIntoView({ block: 'nearest' });
  } }, 'Vérifier avant de corriger (見直し)') : null;
  const bandeauVerif = h('div', { class: 'carte bandeau-verification', hidden: true, role: 'status' });
  // 0.41 : on n'imprime que la feuille (avant : tout l'écran, avec la charge, les gestes travaillés et
  // le tableau « Mes feuilles ») ; le corrigé sur une page à part ; cases Nom, Date, Temps.
  // 0.42 : aussi par Ctrl+P (événement beforeprint), pas seulement par le bouton.
  let chemin = [];
  const finImpression = () => { document.body.classList.remove('imprime-feuille'); chemin.forEach((x) => x.classList.remove('chemin-impression')); chemin = []; };
  const preparerImpression = () => {
    if (!racine.isConnected || document.body.classList.contains('imprime-feuille')) return;
    for (let x = racine.parentElement; x && x.tagName !== 'BODY'; x = x.parentElement) { x.classList.add('chemin-impression'); chemin.push(x); }
    document.body.classList.add('imprime-feuille');
  };
  window.addEventListener('beforeprint', preparerImpression);
  window.addEventListener('afterprint', finImpression);
  const imprimer = () => {
    preparerImpression();
    window.print();
    setTimeout(finImpression, 1000);
  };
  const btnImprimer = h('button', { class: 'btn', onclick: imprimer }, 'Imprimer');
  const bilan = h('div', { class: 'bilan-feuille' });
  const cases = []; // { ex, input, carte, section }
  let numero = 0;

  const sectionsEl = o.sections.map((sec, si) => h('section', { class: 'section-feuille' },
    sec.titre ? h('h2', {}, sec.titre, sec.points ? h('span', { class: 'discret' }, ` · ${sec.points} point${sec.points > 1 ? 's' : ''} par problème`) : null) : null,
    sec.liasse ? (sec.liasseEl = liasse(sec.liasse)) : null,
    // Colonnes de grands nombres (10 chiffres au 1er kyū) : la case s'élargit avec le plus long
    // nombre, séparateurs et signe compris, pour que deux colonnes voisines ne se chevauchent pas.
    // 0.56 (audit visuel) : les chiffres grossissent quand les nombres sont courts (2,4 rem jusqu'à 4 caractères,
    // 1,6 rem au-delà de 12), et la case suit.
    h('div', { class: `grille-feuille ${sec.problemes[0]?.type === 'addsub' && !sec.liasse ? 'colonnes' : 'operations'}`,
      style: sec.problemes[0]?.type === 'addsub' && !sec.liasse ? styleColonnes(Math.max(...sec.problemes.flatMap((ex) => (ex.lignes ?? []).map((l) => formaterNombre(l.n).length + 2)))) : null },
      sec.problemes.map((ex) => {
        numero += 1;
        const avecReste = ex.reste !== undefined;
        const input = h('input', { type: 'text', inputmode: ex.decimales ? 'decimal' : 'numeric', autocomplete: 'off', 'aria-label': avecReste ? `Quotient ${numero}` : `Réponse ${numero}`, placeholder: avecReste ? 'quotient' : '' });
        // Division avec reste : deux cases, le quotient puis le reste.
        const inputReste = avecReste ? h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'case-reste', 'aria-label': `Reste ${numero}`, placeholder: 'reste' }) : null;
        // 0.44 : colonne douteuse (hésitation, ligne relue) : marquée « ? », elle passe en tête de la vérification.
        const entree = { ex, input, inputReste, carte: null, section: si, douteuse: false };
        const marque = btnVerifier ? h('button', { class: 'marque-doute', type: 'button', tabindex: -1, title: 'Colonne douteuse : à recalculer en priorité pendant la vérification', 'aria-pressed': 'false', onclick: (e) => {
          entree.douteuse = !entree.douteuse;
          e.currentTarget.setAttribute('aria-pressed', String(entree.douteuse));
          e.currentTarget.classList.toggle('actif', entree.douteuse);
          entree.carte.classList.toggle('douteuse', entree.douteuse);
        } }, '?') : null;
        const carte = h('div', { class: 'probleme' }, h('div', { class: 'num-probleme' }, numero), rendreEnonce(ex, { compact: true, doigte: !!o.doigte }),
          avecReste ? h('div', { class: 'cases-reste' }, input, inputReste) : input, marque);
        entree.carte = carte;
        cases.push(entree);
        return carte;
      }))));

  const corrige = h('div', { class: 'corrige-impression' }, h('h2', {}, `Corrigé · ${o.titre}`),
    h('ol', {}, cases.map((c) => h('li', {}, formaterNombre(c.ex.resultat), c.ex.reste !== undefined ? `, reste ${formaterNombre(c.ex.reste)}` : ''))));

  const racine = h('div', { class: 'feuille' },
    h('div', { class: 'barre-feuille' }, h('strong', {}, o.titre), h('span', { style: 'flex:1' }), o.allure && limiteMs ? allure : null, chrono, btnImprimer, btnVerifier, btnCorriger),
    // 0.41 : option papier (examens chronométrés) : le sujet s'imprime, on le fait sur papier, chrono lancé.
    limiteMs && !parEpreuve ? h('p', { class: 'discret option-papier' }, 'Option papier : « Imprimer », faites le sujet sur la feuille pendant que le chrono tourne, puis saisissez seulement vos réponses ici.') : null,
    h('div', { class: 'entete-impression' }, h('span', {}, 'Nom : ____________________'), h('span', {}, 'Date : ____________'), h('span', {}, 'Temps : ________')),
    bandeauVerif, sectionsEl, bilan, corrige);
  conteneur.append(racine);
  racine.dataset.enCours = '1'; // feuille en cours : on prévient avant de quitter la page

  // Entrée passe à la case suivante (comme sur une feuille, on enchaîne) ; sur la DERNIÈRE case,
  // Entrée corrige la feuille et arrête le chrono tout de suite.
  // (division avec reste : Entrée dans le quotient passe au reste, puis au problème suivant)
  cases.forEach((c) => c.inputReste && c.input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    c.inputReste.focus();
  }));
  cases.forEach((c, i) => (c.inputReste ?? c.input).addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    if (cases[i + 1] && parEpreuve && cases[i + 1].section !== c.section) demanderFin(c.inputReste ?? c.input, passerEpreuve, c.section);
    else if (cases[i + 1]) cases[i + 1].input.focus();
    else demanderFin(c.inputReste ?? c.input);
  }));
  // 0.56 : denpyō : la ligne du problème en cours est repérée sur le bordereau.
  cases.forEach((c) => { if (c.ex.denpyo) c.input.addEventListener('focus', () => o.sections[c.section].liasseEl?.viser?.(c.ex.denpyo.ligne)); });
  // 0.66 : le temps de CHAQUE colonne : celui passé sur sa case, d'une Entrée à la suivante (revenir sur une
  // colonne s'y ajoute). Fenêtre quittée pendant une colonne : noté, son temps ne comptera pas.
  const temps = cases.map(() => ({ ms: 0, touche: null, v: 0, abs: false }));
  let enCours = -1;
  let depuis = performance.now();
  let tempsFige = false; // vérification en cours, ou feuille corrigée
  const viser = (i) => {
    if (tempsFige || i === enCours) return;
    const t = performance.now();
    if (enCours >= 0) temps[enCours].ms += t - depuis;
    depuis = t;
    enCours = i;
    if (i >= 0) temps[i].v += 1;
  };
  cases.forEach((c, i) => [c.input, c.inputReste].filter(Boolean).forEach((x) => {
    x.addEventListener('focus', () => viser(i));
    x.addEventListener('input', () => { if (enCours === i && !tempsFige) temps[i].touche ??= temps[i].ms + performance.now() - depuis; });
  }));
  const absent = () => { if (enCours >= 0 && !tempsFige) temps[enCours].abs = true; };
  window.addEventListener('blur', absent);
  document.addEventListener('visibilitychange', absent);
  cases[0]?.input.focus({ preventScroll: true });
  // La feuille se cale d'elle-même en haut de l'écran : on ne voit que la barre (titre, temps) et
  // les problèmes, quels que soient la taille de la fenêtre et ce qui précède (réglages, consignes).
  const caler = () => racine.scrollIntoView({ block: 'start', behavior: 'instant' });
  caler();
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(caler); // après la mise en page

  const poidsTotal = cases.reduce((s, c) => s + poidsProbleme(c.ex), 0);
  const debut = performance.now();
  let debutEpreuve = debut;
  let courante = 0;
  let fini = false;
  /** Épreuves chronométrées séparément : on ferme la section en cours et on ouvre la suivante. */
  function activerEpreuve() {
    cases.forEach((c) => { c.input.disabled = c.section !== courante; if (c.inputReste) c.inputReste.disabled = c.section !== courante; });
    sectionsEl.forEach((s, i) => s.classList.toggle('epreuve-inactive', i !== courante));
    limiteMs = o.sections[courante].minutes * 60000;
    debutEpreuve = performance.now();
    if (courante === o.sections.length - 1) btnCorriger.textContent = 'Corriger';
    cases.find((c) => c.section === courante)?.input.focus();
  }
  function passerEpreuve() {
    if (fini) return;
    demande?.remove();
    demande = null;
    if (courante >= o.sections.length - 1) { corriger(); return; }
    courante += 1;
    activerEpreuve();
  }
  const tic = () => {
    const ecoule = performance.now() - (parEpreuve ? debutEpreuve : debut);
    if (limiteMs) {
      const reste = Math.max(0, limiteMs - ecoule);
      const min = Math.floor(reste / 60000);
      const sec = Math.floor((reste % 60000) / 1000);
      chrono.textContent = `${parEpreuve ? `Épreuve ${courante + 1} / ${o.sections.length} · ` : ''}Temps restant ${min}:${String(sec).padStart(2, '0')}`;
      chrono.classList.toggle('urgent', reste < 60000);
      if (o.allure) {
        const fait = cases.reduce((s, c) => s + (c.input.value.trim() ? poidsProbleme(c.ex) : 0), 0);
        const e = Math.round(ecartAllure(fait, poidsTotal, o.allure.part, limiteMs, ecoule));
        const duree = Math.abs(e) >= 60 ? `${Math.floor(Math.abs(e) / 60)} min ${String(Math.abs(e) % 60).padStart(2, '0')}` : `${Math.abs(e)} s`;
        allure.textContent = Math.abs(e) < 10 ? 'Allure : dans le rythme' : `Allure : ${duree} ${e > 0 ? 'd\'avance' : 'de retard'}`;
        allure.classList.toggle('retard', e <= -10);
      }
      if (reste === 0) { if (parEpreuve) passerEpreuve(); else corriger(); }
    } else {
      chrono.textContent = formaterDuree(ecoule);
    }
  };
  if (parEpreuve) activerEpreuve();
  const minuterie = setInterval(tic, 250);
  tic();

  let reprisesRestantes = o.reprises ?? 0;

  /** Correction habituelle : le résultat, la cause la plus probable, « Expliquer ». */
  function montrerCorrection(c, reponse, enTete = null) {
    const causes = reponse === null ? [] : diagnostiquer(c.ex, reponse);
    c.carte.append(h('div', { class: 'correction' },
      enTete,
      h('div', {}, 'Résultat : ', h('strong', {}, formaterNombre(c.ex.resultat)), c.ex.reste !== undefined ? [', reste ', h('strong', {}, formaterNombre(c.ex.reste))] : null),
      // Le reste seul est faux : on le dit, le quotient était bon.
      c.ex.reste !== undefined && reponse === c.ex.resultat ? h('div', { class: 'discret' }, 'Le quotient est juste ; c\'est le reste qui ne l\'est pas : relisez ce qui reste sur le soroban à la fin.') : null,
      causes[0] ? h('div', { class: 'discret' }, causes[0]) : null,
      // (avec un reste : la démonstration montre la division exacte, le reste étant mis de côté)
      h('button', { class: 'lien', onclick: () => ouvrirExplication(c.ex.reste !== undefined ? { type: 'div', a: c.ex.a - c.ex.reste, b: c.ex.b, resultat: c.ex.resultat } : c.ex) }, c.ex.reste !== undefined ? `Expliquer (${formaterNombre(c.ex.a - c.ex.reste)} ÷ ${formaterNombre(c.ex.b)}, puis il reste ${formaterNombre(c.ex.reste)})` : 'Expliquer')));
  }

  /**
   * Reprise d'une colonne fausse : on sait quelle ligne est en cause, on le dit, et l'élève
   * refait la colonne sans voir ni sa première réponse ni le résultat. Il peut aussi passer.
   * La reprise ne compte ni dans le score ni dans les statistiques de la feuille.
   */
  function proposerReprise(c, reponse, ident) {
    const bloc = h('div', { class: 'correction reprise' });
    const fermer = (contenu) => { bloc.remove(); c.input.disabled = true; contenu(); };
    const verifier = () => {
      const r = lireReponse(c.input.value, 0);
      if (r === null) return;
      if (r === c.ex.resultat) {
        fermer(() => {
          c.carte.classList.replace('ko', 'repris');
          c.carte.append(h('div', { class: 'correction' }, h('div', {}, h('strong', {}, 'Juste à la reprise.')), h('div', { class: 'discret' }, ident.detail)));
        });
      } else {
        fermer(() => montrerCorrection(c, r, h('div', { class: 'discret' }, `Encore faux. ${ident.detail}`)));
      }
    };
    const reprendre = () => {
      c.input.value = '';
      c.input.disabled = false;
      c.input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); verifier(); } };
      remplir(bloc, h('div', {}, h('strong', {}, ident.indice), ' Refaites la colonne.'),
        h('button', { class: 'btn', onclick: verifier }, 'Vérifier'));
      c.input.focus();
    };
    bloc.append(h('div', {}, h('strong', {}, 'Erreur repérée. '), ident.indice),
      h('div', { class: 'ligne' },
        h('button', { class: 'btn principal', onclick: reprendre }, 'Reprendre'),
        h('button', { class: 'lien', onclick: () => fermer(() => montrerCorrection(c, reponse)) }, 'Voir le résultat')));
    c.carte.append(bloc);
  }

  /**
   * Entrée sur la DERNIÈRE case ne termine pas tout de suite : on demande confirmation (on peut
   * vouloir revenir sur une réponse). Entrée de nouveau confirme, Échap retourne à la case.
   */
  let demande = null;
  function demanderFin(depuis, action = corriger, section = null) {
    if (fini || demande) return;
    viser(-1); // la dernière colonne est finie : la question ne compte pas dans son temps
    const vides = cases.filter((c) => (section === null || c.section === section) && c.input.value.trim() === '').length;
    const fermer = () => { demande?.remove(); demande = null; };
    const oui = h('button', { class: 'btn principal', onclick: () => { fermer(); action(); } }, section === null ? 'Oui, corriger ' : 'Oui, épreuve suivante ', h('kbd', {}, 'Entrée'));
    const non = h('button', { class: 'btn', onclick: () => { fermer(); depuis.focus(); } }, 'Non, je continue ', h('kbd', {}, 'Échap'));
    demande = h('div', { class: 'carte avis confirmation-fin', role: 'alertdialog', 'aria-label': 'Terminer la feuille ?' },
      h('strong', {}, section === null ? 'Avez-vous terminé ? ' : 'Avez-vous terminé cette épreuve ? (on ne revient pas en arrière) '), vides ? `${vides} réponse${vides > 1 ? 's' : ''} vide${vides > 1 ? 's' : ''}. ` : 'Toutes les réponses sont remplies. ',
      limiteMs ? 'Le chrono continue. ' : '', h('div', { class: 'ligne', style: 'margin-top:8px' }, oui, non));
    demande.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(); depuis.focus(); }
      // 0.40.13 : Entrée sur « Oui » traitée ici (avant : l'activation par défaut du bouton, qu'un
      // raccourci d'un autre écran resté actif pouvait annuler) ; « Non » garde son propre Entrée.
      if (e.key === 'Enter' && e.target !== non) { e.preventDefault(); e.stopPropagation(); fermer(); action(); }
    });
    depuis.closest('.probleme')?.after(demande) ?? racine.append(demande);
    oui.focus();
  }

  function corriger() {
    if (fini) return;
    demande?.remove();
    viser(-1);
    tempsFige = true;
    fini = true;
    delete racine.dataset.enCours;
    clearInterval(minuterie);
    // (vérification : la vitesse se mesure sur la 1re passe seule)
    const fin0 = verification ? verification.debut : performance.now();
    const dureeMs = parEpreuve ? fin0 - debut : Math.min(fin0 - debut, limiteMs ?? Infinity);
    sectionsEl.forEach((s) => s.classList.remove('epreuve-inactive'));
    btnCorriger.disabled = true;
    allure.remove();
    const resultats = cases.map((c) => {
      const reponse = lireReponse(c.input.value, c.ex.decimales ?? 0);
      // Division avec reste : le quotient ET le reste doivent être justes (un reste laissé vide vaut 0).
      const resteRepondu = c.inputReste ? (lireReponse(c.inputReste.value, 0) ?? 0) : null;
      const bonNombre = egal(reponse, c.ex.resultat, c.ex.decimales ?? 0) && (!c.inputReste || resteRepondu === c.ex.reste);
      if (c.inputReste) c.inputReste.disabled = true;
      // Examen pur, 1er au 3e kyū : sans séparateurs de milliers, la réponse est comptée fausse.
      const sansMilliers = !!o.milliers && bonNombre && !milliersCorrects(c.input.value);
      const juste = bonNombre && !sansMilliers;
      c.input.disabled = true;
      c.carte.classList.add(juste ? 'ok' : 'ko');
      if (!juste) {
        // Reprise proposée seulement si l'erreur est identifiée (une ligne précise), et pas
        // plus de o.reprises fois par feuille : sinon la correction habituelle, tout de suite.
        const ident = reprisesRestantes > 0 && reponse !== null ? erreurIdentifiee(c.ex, reponse) : null;
        if (sansMilliers) c.carte.append(h('div', { class: 'correction' }, h('div', {}, h('strong', {}, 'Nombre juste, compté faux : '), 'il manque les séparateurs de milliers (', formaterNombre(c.ex.resultat), ').')));
        else if (ident) { reprisesRestantes -= 1; proposerReprise(c, reponse, ident); } else montrerCorrection(c, reponse);
      }
      if (!juste && !sansMilliers && reponse !== null && !c.ex.denpyo) {
        noterErreurColonne(c.ex); // à rejouer demain
        const type = typeErreurOperation(c.ex, reponse);
        if (type) noterErreurOperation(type, String(c.ex.type).startsWith('div'));
      }
      if (reponse !== null) noterVolume(unites(c.ex));
      return { ex: c.ex, reponse, juste, section: c.section };
    });
    const parSection = o.sections.map((sec, si) => {
      const r = resultats.filter((x) => x.section === si);
      const justes = r.filter((x) => x.juste).length;
      return { titre: sec.titre, justes, total: r.length, points: justes * (sec.points ?? 1), pointsMax: r.length * (sec.points ?? 1) };
    });
    // 0.66 : un temps absurde (ordinateur quitté) compte pour le temps habituel de la feuille. Sans limite de
    // temps seulement : à l'examen, le chrono est le chrono.
    const trous = limiteMs || new Set(cases.map((c) => familleTemps(c.ex))).size > 1 ? { enTrop: 0, ecartes: [] }
      : absences(cases.map((c, i) => ({ ms: temps[i].ms, u: unites(c.ex) })));
    noterColonnes(o.journal?.src ?? (limiteMs ? 'examen' : 'feuille'), cases.map((c, i) => ({
      ex: c.ex, reponse: verification ? lireReponse(verification.reponses[i], 0) : resultats[i].reponse, ms: temps[i].ms, ms1: temps[i].touche, i,
      v: temps[i].v > 1 ? temps[i].v : null, abs: temps[i].abs, rejeu: o.journal?.rejeu, p: o.journal?.p, e: c.ex.suivi,
    })).filter((x) => x.reponse !== null || x.ms > 1000));
    const b = {
      justes: resultats.filter((r) => r.juste).length,
      total: resultats.length,
      points: parSection.reduce((s, x) => s + x.points, 0),
      pointsMax: parSection.reduce((s, x) => s + x.pointsMax, 0),
      parSection,
      dureeMs,
      dureeNette: Math.max(1, dureeMs - trous.enTrop),
      ecartes: trous.ecartes.length,
      resultats,
    };
    if (o.mesure) {
      let allure = null;
      try { allure = o.mesure.grade ? allureGrade(o.mesure.grade) : null; } catch { allure = null; }
      noterMesures(mesuresFeuille({ ...b, dureeMs: b.dureeNette }, { source: o.mesure.source, date: aujourdhui(), grade: o.mesure.grade ?? null, allure }));
    }
    if (verification) {
      // Fautes de la 1re passe, corrigées pendant la vérification.
      const avant = cases.map((c, i) => egal(lireReponse(verification.reponses[i], c.ex.decimales ?? 0), c.ex.resultat, c.ex.decimales ?? 0));
      b.verification = {
        fautesAvant: avant.filter((x) => !x).length,
        trouvees: avant.filter((x, i) => !x && resultats[i].juste).length,
        dureeMs: Math.round(performance.now() - verification.debut),
      };
    }
    // 0.44 : les colonnes marquées douteuses : combien l'étaient vraiment (fausses à la 1re passe).
    if (cases.some((c) => c.douteuse)) {
      const premiere = (c, i) => (verification ? egal(lireReponse(verification.reponses[i], c.ex.decimales ?? 0), c.ex.resultat, c.ex.decimales ?? 0) : resultats[i].juste);
      const marquees = cases.map((c, i) => ({ c, i })).filter(({ c }) => c.douteuse);
      b.douteuses = { marquees: marquees.length, fausses: marquees.filter(({ c, i }) => !premiere(c, i)).length, fautesAilleurs: cases.filter((c, i) => !c.douteuse && !premiere(c, i)).length };
    }
    const contenu = o.surFin?.(b);
    if (contenu) remplir(bilan, contenu);
    if (b.verification) {
      const v = b.verification;
      bilan.prepend(h('div', { class: 'carte verification-bilan' }, h('strong', {}, 'Vérification (見直し) : '),
        v.fautesAvant ? `${v.trouvees} faute${v.trouvees > 1 ? 's' : ''} retrouvée${v.trouvees > 1 ? 's' : ''} sur ${v.fautesAvant}` : 'aucune faute à retrouver : la 1re passe était juste',
        `, en ${formaterDuree(v.dureeMs)}.`));
    }
    if (b.douteuses) {
      const d = b.douteuses;
      bilan.prepend(h('div', { class: 'carte verification-bilan' }, h('strong', {}, 'Colonnes marquées « ? » : '),
        `${d.marquees}, dont ${d.fausses} fausse${d.fausses > 1 ? 's' : ''} à la 1re passe${d.fautesAilleurs ? ` ; ${d.fautesAilleurs} autre${d.fautesAilleurs > 1 ? 's' : ''} faute${d.fautesAilleurs > 1 ? 's' : ''} hors des colonnes marquées` : ''}. Votre doute ${d.marquees && d.fausses / d.marquees >= 0.3 ? 'est un bon indicateur : fiez-vous-y.' : 'tombe souvent sur des colonnes justes : marquez seulement les vraies hésitations.'}`));
    }
    // Vitesse de la feuille : la référence de toute l'application (secondes par chiffre, temps de
    // lecture et d'écriture de chaque réponse déduit), colorée selon le niveau atteint.
    if (!limiteMs) bilan.prepend(vitesseFeuille(b));
    // 0.59.1 : le chrono figé (« Temps restant 19:59 ») laisse place au temps mis, et l'écran
    // descend au DÉBUT du bilan (le verdict), pas seulement à sa partie la plus proche.
    chrono.classList.remove('urgent');
    chrono.textContent = `Corrigé · ${b.justes} / ${b.total}`;
    bilan.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function vitesseFeuille(b) {
    // Seuls les problèmes RÉPONDUS comptent : le temps n'est divisé que par ce qui a été calculé
    // (sinon, une seule réponse sur une feuille de 10 colonnes afficherait une vitesse absurde).
    const repondus = cases.filter((c, i) => b.resultats[i].reponse !== null);
    if (!repondus.length) return h('div', { class: 'vitesse-feuille discret' }, 'Aucune réponse saisie : pas de vitesse mesurée.');
    const complet = repondus.length === cases.length;
    const familles = new Set(repondus.map((c) => familleTemps(c.ex)));
    const famille = familles.size === 1 ? [...familles][0] : 'addsub';
    const total = repondus.reduce((s, c) => s + unites(c.ex), 0);
    const t = Math.max(0.1, (b.dureeNette / 1000 - repondus.length * SURCOUT_FEUILLE_S) / Math.max(1, total));
    const justesRepondus = b.resultats.filter((r) => r.reponse !== null && r.juste).length;
    const taux = justesRepondus / repondus.length;
    const niveau = [...NIVEAUX].reverse().find((n) => n.temps && t <= n.temps[famille] && taux >= n.reussite) ?? NIVEAUX[1];
    const metal = { progres: 'bronze', debutant: 'argent', confirme: 'or', expert: 'platine' }[niveau.id];
    const ligne = h('div', { class: `vitesse-feuille vf-${niveau.id}` },
      h('strong', {}, formaterCadence(t, famille)), h('span', { class: 'discret' }, ` (${formaterTemps(t)} par ${famille === 'muldiv' ? 'produit' : 'chiffre'})`),
      ` · ${niveau.id === 'progres' ? 'en progrès' : niveau.nom}${metal ? ` (${metal})` : ''}`);
    if (b.ecartes) ligne.append(h('span', { class: 'discret' }, ` · ${b.ecartes > 1 ? `${b.ecartes} temps beaucoup trop longs, non comptés` : '1 temps beaucoup trop long, non compté'}`));
    if (!complet) ligne.append(h('span', { class: 'discret' }, ` · sur ${repondus.length > 1 ? `les ${repondus.length} réponses saisies` : 'la seule réponse saisie'} (feuille incomplète : non comptée dans vos moyennes)`));
    // Une feuille incomplète n'entre pas dans l'historique des vitesses.
    if (o.historique && complet) {
      noterFeuille({ ...o.historique, t, justes: b.justes, total: b.total }).then(({ moyenne, nombre }) => {
        if (moyenne === null) { ligne.append(h('span', { class: 'discret' }, ' · première feuille de ce type')); return; }
        const ecart = (t - moyenne) / moyenne;
        ligne.append(h('span', {}, ` · votre moyenne sur ce type : ${formaterCadence(moyenne, famille)} (${nombre} feuille${nombre > 1 ? 's' : ''})${Math.abs(ecart) < 0.03 ? ', comme d\'habitude' : ecart < 0 ? `, ${Math.round(-ecart * 100)} % plus rapide` : `, ${Math.round(ecart * 100)} % plus lent`}`));
      });
    }
    return ligne;
  }

  // 0.40.13 : Entrée hors d'une case (focus perdu après un clic, un défilement) : la question de fin
  // s'ouvre quand toutes les cases sont remplies, et Entrée y répond « Oui ».
  const sansRaccourcis = raccourcis({
    Enter: (e) => {
      if (fini || !racine.isConnected || e.target?.closest?.('.feuille input, button, select, textarea, a')) return false;
      if (demande) { demande.querySelector('.btn.principal')?.click(); return undefined; }
      const actives = cases.filter((c) => !c.input.disabled);
      if (!actives.length || actives.some((c) => c.input.value.trim() === '')) return false;
      demanderFin(actives.at(-1).inputReste ?? actives.at(-1).input, parEpreuve && courante < o.sections.length - 1 ? passerEpreuve : corriger, parEpreuve ? courante : null);
      return undefined;
    },
  });

  return {
    corriger,
    detruire() {
      fini = true;
      clearInterval(minuterie);
      sansRaccourcis();
      window.removeEventListener('blur', absent);
      document.removeEventListener('visibilitychange', absent);
      window.removeEventListener('beforeprint', preparerImpression);
      window.removeEventListener('afterprint', finImpression);
      finImpression();
      racine.remove();
    },
  };
}
