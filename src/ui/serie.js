/**
 * Série d'exercices, un par un, à calculer sur son propre soroban.
 *
 * L'élève lit l'énoncé, calcule sur son soroban, tape le résultat et valide (Entrée).
 * Le retour reste affiché : ✓ / ✗, le bon résultat, les causes probables d'erreur,
 * et deux aides : les sous-totaux (pour retrouver sur son soroban où l'écart est apparu)
 * et « Expliquer » (démonstration animée). Une bande de pastilles garde la trace de la série.
 *
 * Mode défi : pas d'arrêt sur les erreurs (on les revoit à la fin), chronomètre en continu.
 *
 * Le temps de calcul s'arrête à la PREMIÈRE TOUCHE tapée : la frappe n'est pas chronométrée.
 * Exercice en flash (anzan) : les nombres s'affichent un par un, puis le chrono démarre ; l'image
 * d'aide montre le total. Photo du soroban et « tenir une image » : exercices de visualisation.
 * Division par 2 chiffres ou plus : bouton « Je suis bloqué » (estimation pas à pas, table du diviseur).
 * Espace arrête aussi le chrono (mains sur le soroban), sans réglage : on tape ensuite le résultat.
 */

/** Opacité maximale du petit soroban d'aide en anzan (jamais net). */
export const OPACITE_AIDE_MAX = 0.45;

import { diagnostiquer, localiserErreur, motifsDeLigne, typeErreurOperation } from '../core/diagnostic.js';
import { nomMotif, gesteMotif, exempleMotif } from '../core/motifs.js';
import { tropLong } from '../core/journal.js';
import { mediane, tempsParUnite, tempsCible, unites, SURCOUT_S, MIN_ESSAIS } from '../core/maitrise.js';
import { formatProbleme } from '../core/mesures.js';
import { lireReponse, egal } from '../core/nombres.js';
import { aideDivision } from '../core/multiplication.js';
import { Soroban } from '../core/soroban.js';
import { SorobanVue } from './sorobanVue.js';
import { motifsEnDifficulte, noterGestes, noterReponse, reglagesUtilisateur, modifierReglages, noterErreurColonne, noterErreurOperation, signalerLenteur, noterVolume, noterColonnes, noterRythme, MESSAGE_RYTHME, noterErreurLecture, noterCause, CAUSES } from '../core/progression.js';
import { erreurLecture, NOMS_LECTURE } from '../core/lectureResultat.js';
import { scoreRythme } from '../core/regularite.js';
import { notifier } from './toast.js';
import { rendreEnonce, formaterValeur as valeur } from './enonce.js';
import { creerCourse } from './course.js';
import { sousTotaux } from '../core/generateur.js';

/** Anzan × et ÷ : durée d'affichage de l'énoncé quand l'option « énoncé masqué » est cochée. */
const DUREE_ENONCE_MENTAL_MS = 4000;

/** Un exercice qui a une explication pas à pas (pas les exercices de visualisation). */
/** Résultat attendu tel qu'il faut l'écrire (table : sur deux tiges, « 08 »). */
const attenduTexte = (ex) => ex.attendu ?? valeur(ex, ex.resultat);
const explicable = (ex) => !['photo', 'tenir', 'quotidien'].includes(ex.type) && !ex.negatif;
import { ouvrirExplication } from './explication.js';
import { cadencer, afficherNombreFlash, masquerNombreFlash, decompteFlash } from './cadence.js';
import { parler, taire } from './voix.js';
import { lectureVoix } from '../core/voixLecon.js';
import { ouvrirDemo } from './panneauDemo.js';
import { h, raccourcis, formaterDuree, formaterNombre, remplir } from './dom.js';

/**
 * Encadré « Diagnostic & Remédiation » pour les motifs en difficulté.
 * @param {Set<string>|null} filtre  ne montrer que ces motifs (null : tous)
 */
export function encadreDiagnostic(filtre = null, max = 2) {
  const liste = motifsEnDifficulte().filter((m) => !filtre || filtre.has(m.cle)).slice(0, max);
  if (!liste.length) return null;
  return h('div', { class: 'diagnostic' },
    h('strong', {}, 'Diagnostic & Remédiation'),
    liste.map((m) => h('div', { class: 'diag-motif' },
      h('div', {}, h('strong', {}, nomMotif(m.cle)), h('span', { class: 'discret' }, ` · ${m.erreurs} erreur${m.erreurs > 1 ? 's' : ''} sur ${m.essais} · apparaît plus souvent jusqu'à consolidation`)),
      h('div', {}, gesteMotif(m.cle)),
      h('button', { class: 'btn', onclick: () => ouvrirDemo({ titre: nomMotif(m.cle), texte: gesteMotif(m.cle), demo: exempleMotif(m.cle) }) }, 'Voir le geste'))));
}

/**
 * @param {HTMLElement} conteneur
 * @param {object} o
 * @param {() => object} o.generer
 * @param {number} [o.nombre=Infinity]
 * @param {boolean} [o.chrono=false]
 * @param {boolean} [o.defi=false]          enchaîne sans s'arrêter sur les erreurs
 * @param {Set<string>|null} [o.filtreDiagnostic]  motifs montrés dans l'encadré de remédiation
 * @param {() => object} [o.evaluation]     évaluation actuelle (maitrise.evaluer) pour l'objectif de temps
 * @param {{msParExercice:number, nom?:string}|null} [o.fantome]  rythme du record (ou du « maître ») :
 *   course visible (deux barres) et écart affiché à chaque calcul (voir ui/course.js)
 * @param {() => boolean} [o.fin]           vrai : la série s'arrête avant le prochain exercice
 * @param {(res, ex, i) => any} [o.surExercice]
 * @param {(bilan) => void} [o.surFin]      { justes, total, dureeMs, resultats: [{ex, reponse, juste, dureeMs}] }
 * @param {(bilan) => void} [o.surInterruption]  0.64 : écran quitté en cours de série, après au moins une
 *   réponse : même bilan que surFin (sans affichage : l'écran n'est plus là)
 * @param {(i) => string} [o.compteur]
 * @param {() => boolean} [o.doigteMasque]  vrai : rappel doigté masqué (geste déjà acquis)
 * @param {(ex) => boolean} [o.doigteForce]  vrai : doigté affiché d'office (filet d'une leçon à phases, 0.40)
 * @param {(ex) => boolean} [o.horsReference]  vrai : colonne hors du format de référence (0.40) : ses
 *   temps n'entrent pas dans l'historique des gestes
 * @param {() => (number|null)} [o.record]  0.56 : meilleur temps par chiffre de la leçon (s) : battu, il est
 *   signalé après la réponse (jamais pendant le calcul)
 * @param {() => ({ spc: number }|null)} [o.voix]  0.43 : colonnes LUES à voix haute (yeux sur le soroban),
 *   à `spc` secondes par chiffre ; le temps de ces colonnes n'est pas mesuré (justesse et volume seulement)
 */
export function creerSerie(conteneur, o) {
  const opts = { nombre: Infinity, chrono: false, defi: false, filtreDiagnostic: null, evaluation: null, fantome: null, ...o };
  const zoneEnonce = h('div', { class: 'zone-enonce' });
  const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'Résultat', 'aria-label': 'Résultat' });
  const btnValider = h('button', { class: 'btn principal', onclick: () => valider() }, 'Valider ', h('kbd', {}, 'Entrée'));
  // Résultats négatifs : certains claviers numériques de téléphone n'ont pas de signe moins.
  const btnSigne = h('button', { class: 'btn btn-signe', style: 'display:none', 'aria-label': 'Changer le signe', onclick: () => {
    saisie.value = /^[-−]/.test(saisie.value) ? saisie.value.replace(/^[-−]/, '') : `−${saisie.value}`;
    saisie.dispatchEvent(new Event('input'));
    saisie.focus();
  } }, '±');
  const btnBloque = h('button', { class: 'btn', style: 'display:none', onclick: () => aideSuivante() }, 'Je suis bloqué ', h('kbd', {}, 'B'));
  const zoneAide = h('div', { class: 'aide-division' });
  const compteur = h('span', { class: 'compteur' });
  const chrono = h('span', { class: 'compteur chrono' });
  const fantome = h('span', { class: 'compteur fantome' });
  const course = o.fantome && Number.isFinite(o.nombre ?? Infinity) ? creerCourse({ total: o.nombre, msParUnite: o.fantome.msParExercice, nom: o.fantome.nom ?? 'votre record' }) : null;
  // Chrono discret pendant l'apprentissage ; bien visible dans les défis et les jeux.
  const chronoExo = h('div', { class: `chrono-exercice${opts.defi && !opts.pauseErreur ? ' en-avant' : ''}` });
  // 0.41 : mode précision (rapide mais imprécis) : le temps n'est pas affiché, la justesse d'abord.
  if (opts.precision) chronoExo.style.display = 'none';
  const pastilles = h('div', { class: 'pastilles' });
  // Énoncé masqué après quelques secondes (× et ÷ de tête).
  const caseMasque = h('input', { type: 'checkbox', checked: !!reglagesUtilisateur().enonceMasque });
  caseMasque.addEventListener('change', () => { modifierReglages({ enonceMasque: caseMasque.checked }); saisie.focus(); });
  const choixMasque = h('label', { class: 'mode-espace', style: 'display:none', title: 'L\'opération s\'affiche quelques secondes, puis disparaît : vous la gardez sur votre soroban imaginaire. Appliqué à partir du calcul suivant.' },
    caseMasque, ' Masquer l\'énoncé après 4 s');
  let minuterieMasque = null;
  // Rappel doigté : pouce / index / pincée à côté de chaque ligne. Masqué d'office quand le geste
  // de la leçon est acquis (opts.doigteMasque), pour ne pas devenir une béquille.
  const caseDoigte = h('input', { type: 'checkbox', checked: !!reglagesUtilisateur().doigte });
  caseDoigte.addEventListener('change', () => { modifierReglages({ doigte: caseDoigte.checked }); afficherEnonce(); saisie.focus(); });
  const choixDoigte = h('label', { class: 'mode-espace', title: 'Rappelle à côté de chaque ligne quels doigts bougent. Masqué quand le geste est acquis.' }, caseDoigte, ' Rappel doigté');
  const doigteForce = () => !!opts.doigteForce?.(ex);
  const doigteActif = () => (caseDoigte.checked || doigteForce()) && !opts.defi && ex?.type === 'addsub' && !ex.flash && !ex.decimales && !ex.negatif && (doigteForce() || !opts.doigteMasque?.());
  // Annoncé aux lecteurs d'écran : juste / faux, résultat attendu.
  const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
  const zoneDiag = h('div', {});
  // 0.56 (audit visuel) : la saisie sous l'énoncé, les unités alignées (la réponse se tape à droite, sous
  // la tige des unités) ; « Valider » à côté, hors de l'alignement.
  const ligneSaisie = h('div', { class: 'ligne ligne-saisie' }, btnSigne, saisie);
  const actionsSaisie = h('div', { class: 'ligne actions-saisie' }, btnValider, btnBloque);
  // 0.56 : grande colonne (« téléprompteur ») : un réglage, retenu pour toutes les séries.
  const caseGrande = h('input', { type: 'checkbox', checked: !!reglagesUtilisateur().grandeColonne });
  caseGrande.addEventListener('change', async () => { await modifierReglages({ grandeColonne: caseGrande.checked }); document.documentElement.dataset.colonne = caseGrande.checked ? 'grande' : ''; saisie.focus(); });
  const choixGrande = h('label', { class: 'mode-espace', title: 'Les nombres en très grand, au centre de l\'écran. Les feuilles et les examens gardent leur taille réelle.' }, caseGrande, ' Grande colonne');
  // 0.56 : un record de vitesse battu, dit après la réponse, jamais pendant le calcul.
  const flashRecord = h('span', { class: 'flash-record', role: 'status', 'aria-live': 'polite' });
  const racine = h('div', { class: 'serie' },
    // Options repliées : pendant le calcul, seuls la colonne, la saisie et un petit chrono restent.
    h('div', { class: 'ligne serie-entete' }, pastilles, h('span', { style: 'flex:1' }), flashRecord,
      // 0.56.4 : « Options » toujours là (entraînement comme mini-test : le même écran) ; en épreuve, sans le
      // rappel doigté, qui est une aide.
      h('details', { class: 'options-serie' }, h('summary', {}, 'Options'), h('div', { class: 'options-contenu' }, opts.defi ? null : choixDoigte, choixMasque, choixGrande,
        h('p', { class: 'discret aide-chrono' }, 'Calculez sur votre soroban, puis Espace ou tapez directement le résultat : le chrono s\'arrête à la première touche. De tête : soroban rangé, voyez les boules bouger.'))),
      fantome, chrono, chronoExo, compteur),
    course?.el ?? null,
    // 0.56 : une seule colonne, centrée : l'énoncé, la saisie, puis la correction juste dessous (l'œil
    // ne fait plus l'aller-retour vers la droite).
    h('div', { class: 'disposition-enonce' }, h('div', { class: 'colonne-enonce' },
      h('div', { class: 'pile-calcul' }, zoneEnonce, h('span', { class: 'pile-vide' }), ligneSaisie, actionsSaisie), retour)),
    zoneAide, zoneDiag);
  // 0.56 : un seul chrono. En épreuve (mini-test, examen) : le temps total, en avant ; sinon le temps du calcul.
  if (opts.chrono && opts.defi) chronoExo.style.display = 'none';
  // Pastilles : la série entière, à remplir (au plus 60 cases), juste ou faux par la couleur ET la forme.
  if (Number.isFinite(opts.nombre) && opts.nombre <= 60) pastilles.append(...Array.from({ length: opts.nombre }, () => h('span', { class: 'pastille-res vide' })));
  let recordAvant;
  let minuterieRecord = null;
  function signalerRecord(texte, detail) {
    remplir(flashRecord, h('strong', {}, texte), ' ', detail);
    flashRecord.classList.remove('visible');
    void flashRecord.offsetWidth; // relance l'animation
    flashRecord.classList.add('visible');
    clearTimeout(minuterieRecord);
    minuterieRecord = setTimeout(() => { flashRecord.classList.remove('visible'); remplir(flashRecord); }, 3000);
  }
  function marquerPastille(juste, titre) {
    const p = h('span', { class: `pastille-res ${juste ? 'ok' : 'ko'}`, title: titre ?? (juste ? 'juste' : 'faux') }, juste ? '✓' : '✗');
    const vide = pastilles.querySelector('.pastille-res.vide');
    if (vide) vide.replaceWith(p); else pastilles.append(p);
  }
  conteneur.append(racine);
  saisie.addEventListener('input', () => {
    if (phase === 'question' && dureeCalcul === null && saisie.value.trim()) {
      dureeCalcul = performance.now() - debutExercice;
      majChronoExo(dureeCalcul);
    }
  });

  let i = 0;
  let ex = null;
  let debutExercice = 0;
  let phase = 'question'; // 'question' | 'corrige' | 'fin'
  let sousTotauxVisibles = false;
  let attribue = false;
  let probablesColonne = []; // 0.48 : erreurs probables de la colonne, annulées si l'élève désigne la ligne
  let erreursVues = 0; // 0.64 : la question « D'où venait l'erreur ? » n'apparaît qu'une fois sur trois
  let lectureSignalee = false; // 0.49 : erreur de lecture déjà notée pour cette colonne
  let zoneLectureCourante = null;
  let absentColonne = false; // 0.66 : fenêtre quittée pendant ce calcul
  const absent = () => { absentColonne = true; };
  window.addEventListener('blur', absent);
  document.addEventListener('visibilitychange', absent);
  let dureeCalcul = null;   // temps jusqu'à la première touche
  let aideUtilisee = false;
  let aide = null;          // { etapes, index } pour « Je suis bloqué »
  let flashEnCours = false;
  /**
   * Calculs anormalement longs (au moins 2,5 fois le temps médian de la série, et 5 s de plus) :
   * reproposés tels quels 10 exercices plus tard, sans le signaler. S'il est encore lent, le geste
   * le plus fragile de la colonne sera tiré un peu plus souvent ensuite. Pas en mini-test ni en
   * examen (opts.defi) : ce sont des épreuves.
   */
  const aRevoir = [];
  const blocRythme = [];
  const durees = [];
  function majModeEspace() {
    choixMasque.style.display = ex?.mental ? '' : 'none';
    choixDoigte.style.display = ex?.type !== 'addsub' || ex?.flash || ex?.decimales || ex?.negatif || opts.doigteMasque?.() ? 'none' : '';
    racine.classList.toggle('flash-centre', !!ex?.flash); // de tête : la réponse se tape au centre
    const sansSaisie = ex?.type === 'tenir';
    saisie.style.display = sansSaisie ? 'none' : '';
    btnSigne.style.display = !sansSaisie && ex?.negatif ? '' : 'none';
    btnValider.style.display = sansSaisie ? 'none' : '';
    // 0.56.1 : plus de consigne sous la saisie (elle apparaissait en cours de calcul et gênait l'œil) :
    // elle est dans « Options ». Sous la saisie, seulement la correction.
    if (phase === 'question') remplir(retour);
  }
  let zoneLocalisationCourante = null;
  let timer = null;
  const debut = performance.now();
  const resultats = [];

  const majChrono = () => {
    const ecoule = performance.now() - debut;
    if (opts.chrono && opts.defi) chrono.textContent = formaterDuree(ecoule);
    // Où en serait le fantôme à ce moment ? (on ne se mesure qu'à soi-même)
    if (course && phase !== 'fin') course.maj(resultats.length, ecoule);
    if (phase === 'question' && dureeCalcul === null && !flashEnCours && ex?.type !== 'tenir') majChronoExo(performance.now() - debutExercice);
  };
  const minuterie = setInterval(majChrono, 100);

  /**
   * Objectif de temps de l'exercice courant : battre sa médiane récente (petites marches) ;
   * tant qu'il n'y a pas assez d'essais, le seuil du niveau suivant.
   */
  function objectif() {
    if (ex.type === 'tenir') return null;
    const ev = opts.evaluation?.();
    if (!ev) return null;
    if (ev.essais >= MIN_ESSAIS && ev.temps !== null) return { nom: 'votre médiane', s: SURCOUT_S + ev.temps * unites(ex) };
    const niveau = ev.prochain?.temps ? ev.prochain : null;
    return niveau ? { nom: niveau.nom, s: tempsCible(ex, niveau) } : null;
  }
  let objectifCourant = null;
  function majChronoExo(ms) {
    // 0.56 : une ligne : « 15,4 s / 22,5 s » ; l'origine de l'objectif en info-bulle.
    remplir(chronoExo, ...[
      h('span', { class: 'temps' }, formaterDuree(ms)),
      objectifCourant ? h('span', { class: `objectif${ms / 1000 <= objectifCourant.s ? ' tenu' : ''}`, title: `objectif : ${objectifCourant.nom}` }, ` / ${formaterDuree(objectifCourant.s * 1000)}`) : null,
    ].filter(Boolean));
  }

  // 0.44.1 : pendant la lecture à voix haute, la carte de la voix reste au-dessus de la colonne.
  let carteVoix = null;
  const afficherEnonce = () => remplir(zoneEnonce, phase === 'question' && ex.voix ? carteVoix : null, rendreEnonce(ex, {
    sousTotaux: sousTotauxVisibles,
    doigte: doigteActif(),
    // Après une erreur, les lignes deviennent cliquables pour désigner où le soroban a divergé.
    surLigne: sousTotauxVisibles && phase === 'corrige' && !attribue ? (l) => designerLigne(l) : null,
  }));
  const majDiag = () => remplir(zoneDiag, encadreDiagnostic(opts.filtreDiagnostic) ?? '');

  function suivant() {
    clearTimeout(timer);
    if (recordAvant === undefined) recordAvant = opts.record?.() ?? null;
    if (i >= opts.nombre || opts.fin?.()) { terminer(); return; }
    // Un calcul qui a posé problème revient, sans le dire, une dizaine d'exercices plus tard.
    const rappel = aRevoir.findIndex((x) => x.a <= i);
    if (rappel >= 0) { ex = { ...aRevoir[rappel].ex, revu: true }; aRevoir.splice(rappel, 1); } else ex = opts.generer();
    sousTotauxVisibles = false;
    phase = 'question';
    compteur.textContent = opts.compteur ? opts.compteur(i) : (Number.isFinite(opts.nombre) ? `${i + 1} / ${opts.nombre}` : '');
    objectifCourant = objectif();
    dureeCalcul = null;
    absentColonne = false;
    if (ex.type === 'tenir') remplir(chronoExo);
    aideUtilisee = false;
    aide = null;
    remplir(zoneAide);
    btnBloque.style.display = ex.type === 'div' && ex.b >= 10 && !ex.arrondi ? '' : 'none';
    afficherEnonce();
    retour.className = 'retour';
    majModeEspace();
    saisie.value = '';
    saisie.disabled = false;
    btnValider.disabled = false;
    btnBloque.disabled = false;
    saisie.inputMode = ex.decimales ? 'decimal' : 'numeric';
    debutExercice = performance.now();
    clearTimeout(minuterieMasque);
    if (ex.mental && (caseMasque.checked || ex.masqueMs)) {
      // Énoncé masqué après quelques secondes : il faut l'avoir posé dans la tête (0.54 : `ex.masqueMs`, durée
      // qui s'adapte, en multiplication de tête « flash »).
      const cible = ex;
      minuterieMasque = setTimeout(() => {
        if (ex !== cible || phase !== 'question') return;
        remplir(zoneEnonce, h('div', { class: 'enonce-masque', title: 'L\'énoncé a été masqué : il est posé sur votre soroban imaginaire.' }, '· · ·'));
      }, ex.masqueMs ?? DUREE_ENONCE_MENTAL_MS);
    }
    const voix = !ex.flash && ex.type === 'addsub' && !ex.revu ? opts.voix?.() : null;
    if (voix) { ex = { ...ex, voix: true }; jouerVoix(ex, voix); }
    else if (ex.flash) jouerFlash(ex);
    else {
      saisie.focus({ preventScroll: true });
      cadrer();
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(cadrer); // après la mise en page
      // 0.40.17 : et encore un peu après (le chrono, la jauge et la phase s'affichent ensuite : ~30 px de
      // plus, « Valider » finissait sous la barre du bas). Sans effet si tout est déjà visible.
      if (typeof setTimeout !== 'undefined') { setTimeout(cadrer, 200); setTimeout(cadrer, 700); }
    }
  }

  /**
   * Colonne longue (0.40.10) : la saisie restait sous le bas de l'écran (la case déjà active ne
   * fait pas défiler la page). On descend juste assez pour voir la colonne entière et la saisie,
   * sans cacher le haut de la série.
   */
  /** Hauteur vraiment visible : sans le clavier virtuel quand il est ouvert (téléphone). */
  const hauteurVisible = () => window.visualViewport?.height ?? window.innerHeight;
  /**
   * 0.40.16 : le message de correction (sous la saisie) reste visible après une erreur ; avant, seul le
   * changement de colonne recadrait.
   */
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      if (!retour.classList.contains('erreur') || !racine.isConnected || !retour.scrollIntoView) return;
      const marge = parseFloat(getComputedStyle(ligneSaisie).scrollMarginBottom) || 0;
      if (retour.getBoundingClientRect().bottom > hauteurVisible() - marge) retour.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }).observe(retour, { childList: true });
  }
  function cadrer() {
    if (typeof window === 'undefined' || !racine.isConnected || !ligneSaisie.scrollIntoView) return;
    // La marge de défilement compte (barre de menu en bas sur téléphone, 0.40.12), et la hauteur
    // vraiment visible (clavier virtuel ouvert, 0.40.16).
    const marge = parseFloat(getComputedStyle(ligneSaisie).scrollMarginBottom) || 0;
    if (ligneSaisie.getBoundingClientRect().bottom <= hauteurVisible() - marge) return;
    ligneSaisie.scrollIntoView({ block: 'end', behavior: 'instant' });
    // 0.40.17 : le haut de la série seulement si la saisie reste visible (écran bas : la saisie d'abord ;
    // avant, « Valider » finissait à moitié caché sous la barre du bas, à 390 × 500).
    const haut = racine.getBoundingClientRect().top;
    if (haut < 0 && ligneSaisie.getBoundingClientRect().bottom - haut <= hauteurVisible() - marge) racine.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  /**
   * 0.43 : colonne lue à voix haute (読上算, comme en dictée), les yeux sur le soroban. Chaque ligne
   * dure `spc` secondes par chiffre (voir core/voixLecon.js), ou le temps de la dire si c'est plus
   * long. « Répéter » relit la colonne depuis le début.
   * 0.44.1 : la colonne reste visible pendant la lecture (en leçon) ; la ligne lue est surlignée.
   */
  async function jouerVoix(exo, { spc }) {
    flashEnCours = true;
    saisie.disabled = true;
    btnValider.disabled = true;
    let tour = 0;
    const etat = h('div', { class: 'voix-etat', role: 'status' });
    const btnRepeter = h('button', { class: 'btn', onclick: () => lire() }, 'Répéter la colonne');
    carteVoix = h('div', { class: 'carte voix-lecture' }, h('div', { class: 'voix-icone', 'aria-hidden': 'true' }, '🔊'), etat, btnRepeter);
    afficherEnonce();
    const surligner = (k) => zoneEnonce.querySelectorAll('table.colonne tr').forEach((tr, j) => tr.classList.toggle('ligne-lue', j === k));
    const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
    async function lire() {
      tour += 1;
      const ce = tour;
      taire();
      const plan = lectureVoix(exo.lignes, spc);
      const finie = () => ce !== tour || ex !== exo || phase === 'fin';
      let depasse = 0;
      for (const [k, l] of plan.entries()) {
        if (finie()) return;
        etat.textContent = `Ligne ${k + 1} sur ${plan.length}`;
        surligner(k);
        const t0 = performance.now();
        await parler(l.texte, { debit: l.debit });
        const reste = l.ms - (performance.now() - t0);
        if (reste > 0) await attendre(reste);
        else if (k > 0) depasse += 1; // la voix a mis plus longtemps que l'allure voulue
      }
      if (finie()) return;
      // 0.44 : la voix ne suit plus l'allure (nombres longs) : on le signale à la leçon.
      opts.surVoix?.({ depasse: plan.length > 1 ? depasse / (plan.length - 1) : 0 });
      surligner(-1);
      etat.textContent = 'À vous : tapez le total de votre soroban.';
      finLecture();
    }
    function finLecture() {
      if (flashEnCours) {
        flashEnCours = false;
        saisie.disabled = false;
        btnValider.disabled = false;
        debutExercice = performance.now();
        saisie.focus({ preventScroll: true });
      }
    }
    lire();
  }

  /**
   * Exercices en flash, puis le chronomètre démarre :
   *  - anzan : les nombres un par un ; l'image d'aide (si opacité > 0) montre le TOTAL qui évolue,
   *    comme le soroban qu'on doit voir dans sa tête (pas le nombre qui arrive) ;
   *  - photo : un soroban s'affiche un instant, on tape le nombre ;
   *  - tenir : un nombre en chiffres, on le pose sur le soroban imaginaire, puis on compare.
   */
  async function jouerFlash(exo) {
    flashEnCours = true;
    saisie.disabled = true;
    btnValider.disabled = true;
    const opacite = exo.flash.photo ? 1 : Number(exo.flash.image) || 0;
    // Le nombre est toujours centré ; sans image d'aide, il est seul au milieu d'un écran vide.
    const ecran = h('div', { class: `flash-ecran centre${exo.type !== 'tenir' && !exo.flash.photo ? ' pur' : ''}` });
    // Anzan avec le petit soroban d'aide : en bas de l'écran, hors de l'axe du regard, pâle et
    // flou (jamais net : on ne doit pas pouvoir le lire à la place de l'image mentale).
    const zoneImage = h('div', { class: `flash-image${exo.flash.photo ? '' : ' hors-axe'}` });
    // Photo : le soroban s'affiche DANS l'écran (à la place du nombre) ; anzan : sous le nombre.
    if (exo.flash.photo) remplir(zoneEnonce, ecran);
    else remplir(zoneEnonce, ecran, opacite > 0 ? zoneImage : null);
    zoneImage.style.opacity = String(exo.flash.photo ? 1 : Math.min(opacite, OPACITE_AIDE_MAX));
    const totaux = exo.lignes ? sousTotaux(exo.lignes) : [exo.n];
    const sorobanImage = opacite > 0 ? new Soroban(Math.max(exo.flash.photo ? 2 : 3, String(Math.max(...totaux.map(Math.abs))).length + 1)) : null;
    const vueImage = sorobanImage ? new SorobanVue(zoneImage, sorobanImage, { interactif: false }) : null;
    const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const interrompu = () => ex !== exo || phase === 'fin';
    // 0.56.4 : plus de plein écran quand l'image d'aide a disparu (entraînement sans image, mini-test) :
    // l'écran changeait d'un calcul à l'autre (nombres plus petits, sans en-tête ni « Options »).
    // Le flash reste toujours dans la page, au même endroit et à la même taille.
    await decompteFlash(ecran, 350);
    if (exo.type === 'photo') {
      // L'image seule, sans le nombre : on la « photographie ».
      remplir(ecran, zoneImage);
      sorobanImage.definirValeur(exo.n);
      await attendre(exo.flash.duree * 1000);
      vueImage.detruire();
      remplir(ecran);
      if (interrompu()) return;
    } else if (exo.type === 'tenir') {
      ecran.textContent = formaterNombre(exo.n);
      await attendre(exo.flash.duree * 1000);
      if (interrompu()) return;
      ecran.textContent = '';
      remplir(zoneEnonce, ecran, h('p', { class: 'consigne' }, 'Fermez les yeux : posez ce nombre sur votre soroban imaginaire, doigts dans l\'air, et gardez l\'image nette.'));
      await attendre(exo.flash.tenir * 1000);
      if (interrompu()) return;
      flashEnCours = false;
      remplir(zoneEnonce, h('p', { class: 'consigne' }, 'Ouvrez les yeux. Le vrai soroban :'), rendreEnonce(exo));
      dureeCalcul = 0;
      phase = 'auto';
      retour.className = 'retour';
      remplir(retour, 'Votre image était-elle celle-ci ? ',
        h('button', { class: 'btn ok-btn', onclick: () => autoEvaluer(true) }, 'Oui ', h('kbd', {}, 'O')), ' ',
        h('button', { class: 'btn ko-btn', onclick: () => autoEvaluer(false) }, 'Non ', h('kbd', {}, 'N')));
      return;
    } else {
      // Cadence calée sur l'horloge (ui/cadence.js) : pas de dérive d'un nombre à l'autre.
      await cadencer({
        periodeMs: exo.flash.duree * 1000,
        nombre: exo.lignes.length,
        interrompu,
        surAfficher: (k) => {
          const l = exo.lignes[k];
          afficherNombreFlash(ecran, formaterNombre(l.n), l.op === '-');
          // L'image suit le total, sans s'effacer entre deux nombres.
          sorobanImage?.definirValeur(totaux[k]);
        },
        surMasquer: () => masquerNombreFlash(ecran),
      });
      vueImage?.detruire();
      remplir(zoneEnonce, ecran);
    }
    if (interrompu()) return;
    ecran.textContent = '?';
    flashEnCours = false;
    saisie.disabled = false;
    btnValider.disabled = false;
    saisie.focus();
    debutExercice = performance.now();
  }

  /** « Je suis bloqué » : dévoile le raisonnement de la division, un essai à la fois. */
  function aideSuivante() {
    if (phase !== 'question' || ex?.type !== 'div') return;
    aideUtilisee = true;
    if (!aide) {
      aide = { ...aideDivision(ex.a, ex.b), vus: 0 };
      remplir(zoneAide, h('div', { class: 'carte' },
        h('div', {}, h('strong', {}, `Table de ${formaterNombre(ex.b)} : `), aide.table.map((v, i) => `${i + 1} × ${ex.b} = ${formaterNombre(v)}`).join(' · ')),
        h('ol', { class: 'aide-etapes' })));
    }
    const liste = zoneAide.querySelector('.aide-etapes');
    // Chaque clic dévoile un chiffre du quotient de plus (estimation, vérification, correction).
    const e = aide.etapes[aide.vus];
    if (!e) return;
    aide.vus += 1;
    const lignes = [`On regarde ${formaterNombre(e.resteLocal)}. ${ex.b >= 10 ? `${ex.b} est proche de ${e.arrondi} : ${formaterNombre(e.resteLocal)} ÷ ${e.arrondi} ≈ ${e.estime}.` : ''}`];
    for (const x of e.essais) {
      lignes.push(x.ok
        ? `${x.q} × ${ex.b} = ${formaterNombre(x.produit)} : ça tient, et il reste ${formaterNombre(e.resteLocal - x.produit)}, moins que ${ex.b}. Chiffre : ${x.q}.`
        : x.raison === 'trop grand'
          ? `${x.q} × ${ex.b} = ${formaterNombre(x.produit)} : plus que ${formaterNombre(e.resteLocal)}, trop grand → ${x.q - 1}.`
          : `${x.q} × ${ex.b} = ${formaterNombre(x.produit)} : il reste ${formaterNombre(e.resteLocal - x.produit)}, encore ≥ ${ex.b}, trop petit → ${x.q + 1}.`);
    }
    liste.append(h('li', {}, lignes.join(' ')));
    if (aide.vus >= aide.etapes.length) btnBloque.disabled = true;
  }

  async function valider() {
    if (phase === 'corrige') { i += 1; suivant(); return; }
    if (phase !== 'question') return;
    const reponse = lireReponse(saisie.value, ex.decimales ?? 0);
    if (reponse === null) {
      // Saisie non reconnue : on le dit (sinon « Entrée » semble ne rien faire).
      if (saisie.value.trim()) {
        retour.className = 'retour erreur';
        remplir(retour, `« ${saisie.value.trim()} » n'est pas un nombre reconnu : tapez seulement des chiffres${ex.decimales ? ', avec une virgule pour les décimales' : ''}${ex.negatif ? ', et un signe − devant si le résultat est négatif' : ''}.`);
      }
      saisie.focus();
      return;
    }
    // Produit de la table : la convention des deux tiges exige deux chiffres (« 06 »).
    const juste = ex.attendu ? saisie.value.replace(/\s/g, '') === ex.attendu : egal(reponse, ex.resultat, ex.decimales ?? 0);
    // Temps de calcul : jusqu'à la première touche (la frappe n'est pas comptée).
    const msTotal = performance.now() - debutExercice; // jusqu'à Entrée, frappe comprise (journal)
    const dureeMs = dureeCalcul ?? msTotal;
    phase = 'traitement';
    saisie.disabled = true;
    majChronoExo(dureeMs);
    resultats.push({ ex, reponse, juste, dureeMs, aide: aideUtilisee, ...(ex.voix ? { voix: true } : {}) });
    if (ex.voix) { taire(); afficherEnonce(); } // la carte de la voix s'efface à la correction
    racine.dataset.enCours = '1'; // une série commencée : on prévient avant de quitter la page
    noterVolume(unites(ex));
    if (!juste && !opts.sansMemoireErreurs) await noterErreurColonne(ex); // à rejouer demain
    if (!juste && reponse !== null && !opts.sansMemoireErreurs) {
      const typeErreur = typeErreurOperation(ex, reponse);
      if (typeErreur) await noterErreurOperation(typeErreur, String(ex.type).startsWith('div'));
    }
    marquerPastille(juste, juste ? 'juste' : `faux (${valeur(ex, ex.resultat)})`);

    await noterColonnes('serie', [{ ex, reponse, ms: msTotal, ms1: dureeCalcul, abs: absentColonne, aide: aideUtilisee, p: opts.defi ? 'test' : null }]);
    // 0.66 : ordinateur quitté en plein calcul : la colonne compte, pas son temps.
    const habituel = ex.type === 'addsub' && durees.length >= 3 ? mediane(durees) : null;
    const absurde = habituel !== null && tropLong(dureeMs, habituel);
    const t = absurde ? null : tempsParUnite(ex, dureeMs);
    if (!absurde && !opts.defi && !opts.sansMemoireErreurs && ex.type === 'addsub' && !ex.flash && !ex.voix) {
      const med = durees.length >= 5 ? [...durees].sort((a, b) => a - b)[Math.floor(durees.length / 2)] : null;
      if (med && dureeMs >= 2.5 * med && dureeMs - med >= 5000) {
        if (ex.revu) await signalerLenteur(ex); // encore lent la 2e fois : le geste fragile reviendra plus souvent
        else aRevoir.push({ ex: { ...ex }, a: i + 10 });
      }
      durees.push(dureeMs);
    }
    // Régularité, par blocs de 10 colonnes justes : signalée seulement si elle se confirme.
    if (juste && t !== null && ex.type === 'addsub' && !ex.flash && !ex.voix && !aideUtilisee) {
      blocRythme.push(t);
      if (blocRythme.length >= 10) {
        if (await noterRythme(scoreRythme(blocRythme.splice(0)))) notifier('Le rythme', MESSAGE_RYTHME, 15000);
      }
    }
    // Gestes : une réussite crédite chaque geste de l'exercice ; une erreur n'accuse un geste que
    // si le résultat le prouve (sinon l'élève peut désigner la ligne lui-même).
    // 0.49 : un écart qu'aucun geste n'explique (chiffres inversés, zéro sauté) : erreur de LECTURE.
    const lecture = juste || ex.type !== 'addsub' || ex.decimales ? null : erreurLecture(ex.resultat, reponse);
    if (lecture) await noterErreurLecture(lecture, 'auto');
    const localisation = juste || lecture ? null : localiserErreur(ex, reponse);
    const bilanGestes = ex.motifs && !aideUtilisee ? await noterGestes(juste ? ex.motifs : [], localisation?.motifs ?? [], ex.voix ? null : t, { format: formatProbleme(ex), horsReference: !!ex.voix || !!opts.horsReference?.(ex), colonne: lecture ? null : ex.motifs, unites: unites(ex) }) : [];
    lectureSignalee = !!lecture;
    await noterReponse(juste);
    await opts.surExercice?.({ juste, reponse, dureeMs, t: ex.voix ? null : t, aide: aideUtilisee, ...(ex.voix ? { voix: true } : {}) }, ex, i);
    majDiag();

    const temps = h('span', { class: 'discret' }, ` · ${formaterDuree(dureeMs)}`);
    if (objectifCourant) {
      temps.append(dureeMs / 1000 <= objectifCourant.s
        ? h('span', { class: 'objectif tenu' }, ` · objectif tenu (${objectifCourant.nom})`)
        : ` · objectif ${formaterDuree(objectifCourant.s * 1000)}`);
    }
    if (juste) {
      // 0.56 : record de vitesse battu (secondes par chiffre, sur l'historique de la leçon) : un signal net, après coup.
      if (recordAvant && t && ex.type === 'addsub' && !ex.flash && !ex.voix && !aideUtilisee && t < recordAvant) {
        signalerRecord(`Meilleur temps : ${Math.round(60 / t)} CPM`, `(avant ${Math.round(60 / recordAvant)})`);
        recordAvant = t;
      }
      retour.className = 'retour ok';
      remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ` Juste : ${valeur(ex, ex.resultat)}`, temps, course ? course.ecart(resultats.length, performance.now() - debut) : null);
      phase = 'transition';
      timer = setTimeout(() => { if (phase === 'transition') { i += 1; suivant(); } }, 900);
      return;
    }
    if (opts.defi && opts.pauseErreur) {
      // Mini-test, révision : l'erreur reste affichée jusqu'à Entrée, le temps de regarder son
      // soroban (les explications détaillées restent pour la fin, comme à un examen).
      retour.className = 'retour erreur';
      probablesColonne = bilanGestes.filter((g) => g.statut === 'probable');
      zoneLectureCourante = h('span', {});
      remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` Faux : le résultat est `, h('strong', {}, attenduTexte(ex)),
        lecture ? `. Erreur de lecture probable (${NOMS_LECTURE[lecture]}) : relisez le soroban par groupes de 3 tiges avant de taper.` : '. Regardez votre soroban : où a-t-il divergé ? Vous reverrez ce calcul à la fin.'),
        h('div', { class: 'ligne', style: 'margin-top:8px' }, boutonLecture(), zoneLectureCourante, h('button', { class: 'btn principal', onclick: () => valider() }, 'Suivant ', h('kbd', {}, 'Entrée'))));
      phase = 'corrige';
      attribue = true;
      return;
    }
    if (opts.defi) {
      retour.className = 'retour erreur';
      remplir(retour, h('span', { class: 'grand-signe' }, '✗'), ` Faux (résultat ${attenduTexte(ex)}) : vous le reverrez à la fin.`, course ? course.ecart(resultats.length, performance.now() - debut) : null);
      phase = 'transition';
      timer = setTimeout(() => { if (phase === 'transition') { i += 1; suivant(); } }, 900);
      return;
    }
    phase = 'corrige';
    // Une erreur seulement soupçonnée peut encore être confirmée en désignant la ligne.
    attribue = bilanGestes.some((g) => g.statut === 'confirme');
    probablesColonne = bilanGestes.filter((g) => g.statut === 'probable');
    const causes = diagnostiquer(ex, reponse);
    const zoneLocalisation = h('div', { class: 'localisation' });
    zoneLocalisationCourante = zoneLocalisation;
    zoneLectureCourante = zoneLocalisation;
    if (lecture) {
      remplir(zoneLocalisation, h('strong', {}, 'Erreur de lecture probable : '), `${NOMS_LECTURE[lecture]}. Aucun geste n'est en cause. Relisez le soroban par groupes de 3 tiges (les points des unités), et comptez les chiffres avant de taper.`);
    } else if (localisation) {
      remplir(zoneLocalisation, h('strong', {}, 'Erreur probable : '),
        `ligne ${localisation.ligne + 1}, ${localisation.raison} (${localisation.motifs.map(nomMotif).join(', ')}). C'est une déduction à partir de l'écart. `,
        attribue ? 'Deuxième fois en 10 jours : ce geste est noté à retravailler.'
          : 'Simple soupçon pour l\'instant : le geste ne sera noté à retravailler que si cela se reproduit dans les 10 jours, ou si vous confirmez la ligne avec les sous-totaux (S).');
    } else if (ex.type === 'addsub' && !ex.ticket) {
      remplir(zoneLocalisation, h('span', { class: 'discret' },
        'Pour un diagnostic juste, refaites la colonne en comparant avec les sous-totaux (S), puis cliquez la ligne où votre soroban a divergé. Sinon, aucun geste n\'est accusé.'));
    }
    retour.className = 'retour erreur';
    remplir(retour, 
      ex.attendu && reponse === ex.resultat
        // Table : le bon produit, mais pas écrit sur deux chiffres. On ne dit pas « 8, le résultat est 8 ».
        ? h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` Le produit est juste, mais il s'écrit sur deux chiffres : `, h('strong', {}, ex.attendu), ` (la tige des dizaines compte, même vide).`)
        : h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` Vous avez trouvé ${valeur(ex, reponse)}, le résultat est `, h('strong', {}, attenduTexte(ex)), '.'),
      ex.type === 'photo' ? h('div', {}, h('div', { class: 'discret' }, 'Le soroban montrait :'), rendreEnonce(ex, { compact: true })) : null,
      causes.length ? h('ul', { class: 'detail' }, causes.map((c) => h('li', {}, c))) : null,
      zoneLocalisation,
      questionCause(!!lecture),
      h('div', { class: 'ligne', style: 'margin-top:8px' },
        ex.type === 'addsub' ? h('button', { class: 'btn', onclick: () => basculerSousTotaux() }, 'Sous-totaux ', h('kbd', {}, 'S')) : null,
        explicable(ex) ? h('button', { class: 'btn', onclick: () => ouvrirExplication(ex) }, 'Expliquer ', h('kbd', {}, 'E')) : null,
        boutonLecture(),
        h('button', { class: 'btn principal', onclick: () => valider() }, 'Suivant ', h('kbd', {}, 'Entrée'))));
  }

  /**
   * 0.64 : une erreur sur trois environ, « D'où venait l'erreur ? » (facultatif). Une erreur de lecture ou
   * de frappe n'accuse aucun geste ; le décompte est dans Progression.
   */
  function questionCause(dejaLecture) {
    if (ex.type !== 'addsub' || ex.voix || dejaLecture) return null;
    erreursVues += 1;
    if (erreursVues % 3 !== 1) return null;
    const ligne = h('div', { class: 'ligne question-cause' }, h('span', { class: 'discret' }, 'D\'où venait l\'erreur ? (facultatif)'),
      Object.entries(CAUSES).map(([cle, nom]) => h('button', { class: 'btn petit', onclick: async () => {
        await noterCause(cle);
        if (cle === 'lu' || cle === 'tape') await signalerLecture();
        remplir(ligne, h('span', { class: 'discret' }, `Noté : ${nom}.`));
        saisie.focus();
      } }, nom[0].toUpperCase() + nom.slice(1))));
    return ligne;
  }

  /** 0.49 : « Mon soroban était juste » : le résultat a été mal lu ou mal tapé ; aucun geste n'est accusé. */
  function boutonLecture() {
    if (ex.type !== 'addsub' && ex.type !== 'mul' && ex.type !== 'div') return null;
    return h('button', { class: 'btn', title: 'Le soroban montrait le bon résultat : vous l\'avez mal lu, ou mal tapé.', onclick: () => signalerLecture() }, 'Mon soroban était juste ', h('kbd', {}, 'L'));
  }
  async function signalerLecture() {
    if (phase !== 'corrige' || lectureSignalee) return false;
    lectureSignalee = true;
    attribue = true;
    await noterErreurLecture('eleve', 'eleve');
    await noterGestes([], [], null, { retirerProbables: probablesColonne, corrige: true });
    probablesColonne = [];
    if (zoneLectureCourante) remplir(zoneLectureCourante, h('strong', {}, 'Noté : erreur de lecture. '), 'Aucun geste n\'est accusé. Relisez par groupes de 3 tiges, et comptez les chiffres avant de taper.');
    return true;
  }

  /**
   * Espace arrête le chrono dès que le soroban est fini (comme le premier chiffre tapé) ; on tape
   * ensuite ce qu'il montre : la frappe ne compte pas dans le temps. Les deux façons marchent
   * toujours, sans réglage.
   */
  function reveler() {
    if (phase !== 'question' || flashEnCours || dureeCalcul !== null || ex?.type === 'tenir') return false;
    dureeCalcul = performance.now() - debutExercice;
    majChronoExo(dureeCalcul);
    retour.className = 'retour';
    remplir(retour, h('strong', {}, 'Chrono arrêté. '), 'Tapez le résultat, puis Entrée.');
    saisie.focus();
    return true;
  }

  async function autoEvaluer(juste) {
    if (phase !== 'auto') return;
    phase = 'traitement';
    const dureeMs = dureeCalcul;
    resultats.push({ ex, reponse: null, juste, dureeMs, aide: aideUtilisee, autoEvalue: true });
    marquerPastille(juste);
    await noterReponse(juste);
    // Auto-évalué : volume oui, niveau et diagnostic des gestes non.
    await opts.surExercice?.({ juste, reponse: null, dureeMs, t: tempsParUnite(ex, dureeMs), aide: aideUtilisee, autoEvalue: true }, ex, i);
    if (juste) {
      retour.className = 'retour ok';
      remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ex.type === 'tenir' ? ' Image nette.' : ` ${formaterDuree(dureeMs)}`);
      phase = 'transition';
      timer = setTimeout(() => { if (phase === 'transition') { i += 1; suivant(); } }, 700);
      return;
    }
    phase = 'corrige';
    retour.className = 'retour erreur';
    remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ex.type === 'tenir'
      ? ' Pas grave : la prochaine fois, posez la céleste d\'abord, puis les terrestres, et gardez les doigts actifs.'
      : [' Résultat attendu : ', h('strong', {}, valeur(ex, ex.resultat)), '.']),
      h('div', { class: 'ligne', style: 'margin-top:8px' },
        ex.type === 'addsub' ? h('button', { class: 'btn', onclick: () => basculerSousTotaux() }, 'Sous-totaux ', h('kbd', {}, 'S')) : null,
        explicable(ex) ? h('button', { class: 'btn', onclick: () => ouvrirExplication(ex) }, 'Expliquer ', h('kbd', {}, 'E')) : null,
        h('button', { class: 'btn principal', onclick: () => valider() }, 'Suivant ', h('kbd', {}, 'Entrée'))));
  }

  /** L'élève désigne la ligne où son soroban a divergé : on note les gestes de cette ligne. */
  async function designerLigne(ligne) {
    if (attribue || phase !== 'corrige') return;
    attribue = true;
    const motifs = motifsDeLigne(ex, ligne);
    await noterGestes([], motifs, tempsParUnite(ex, resultats.at(-1).dureeMs), { confirme: true, retirerProbables: probablesColonne, corrige: true });
    probablesColonne = [];
    majDiag();
    remplir(zoneLocalisationCourante, h('strong', {}, `Ligne ${ligne + 1} : `),
      motifs.length ? `${motifs.map(nomMotif).join(', ')} noté${motifs.length > 1 ? 's' : ''} à retravailler.` : 'noté.');
    afficherEnonce();
  }

  function basculerSousTotaux() {
    if (ex?.type !== 'addsub') return;
    sousTotauxVisibles = !sousTotauxVisibles;
    afficherEnonce();
  }

  const bilanSerie = () => ({ justes: resultats.filter((r) => r.juste).length, total: resultats.length, dureeMs: performance.now() - debut, resultats });

  function terminer() {
    // Calculs longs pas encore revus : ils ressortiront à la prochaine séance (« À revoir »).
    for (const x of aRevoir.splice(0)) noterErreurColonne(x.ex);
    phase = 'fin';
    delete racine.dataset.enCours;
    clearInterval(minuterie);
    saisie.disabled = true;
    btnValider.disabled = true;
    opts.surFin?.(bilanSerie());
  }

  const sansRaccourcis = raccourcis({
    Enter: () => valider(),
    s: () => (phase === 'corrige' ? basculerSousTotaux() : false),
    S: () => (phase === 'corrige' ? basculerSousTotaux() : false),
    e: () => (phase === 'corrige' && explicable(ex) ? ouvrirExplication(ex) : false),
    b: () => (phase === 'question' && btnBloque.style.display !== 'none' && !saisie.value ? aideSuivante() : false),
    ' ': () => reveler(),
    o: () => (phase === 'auto' ? autoEvaluer(true) : false),
    O: () => (phase === 'auto' ? autoEvaluer(true) : false),
    n: () => (phase === 'auto' ? autoEvaluer(false) : false),
    N: () => (phase === 'auto' ? autoEvaluer(false) : false),
    E: () => (phase === 'corrige' && explicable(ex) ? ouvrirExplication(ex) : false),
    l: () => signalerLecture(),
    L: () => signalerLecture(),
  });

  majDiag();
  suivant();

  return {
    /** Arrête la série tout de suite (bilan via surFin), ex. quand le temps de l'arcade est écoulé. */
    terminer() { if (phase !== 'fin') { clearTimeout(timer); terminer(); } },
    detruire() {
      clearTimeout(minuterieRecord);
      if (phase !== 'fin' && resultats.length) opts.surInterruption?.(bilanSerie());
      phase = 'fin';
      if (ex?.voix) taire();
      clearTimeout(timer);
      clearInterval(minuterie);
      sansRaccourcis();
      window.removeEventListener('blur', absent);
      document.removeEventListener('visibilitychange', absent);
      racine.remove();
    },
  };
}

/** Liste de révision des erreurs, à afficher dans un bilan (avec bouton Expliquer). */
/**
 * Revue ciblée des erreurs, en fin de série (mini-test, révision, défi, examen…). Pour chaque
 * colonne fausse : la colonne avec ses sous-totaux, la ligne probable surlignée (déduite de
 * l'écart), « Revoir ce geste » (animation) ; on peut aussi cliquer la ligne où son soroban a
 * divergé, ce qui CONFIRME l'erreur sur ce geste. En bas : 5 colonnes tout de suite sur le geste
 * le plus souvent en cause.
 */
export function listeErreurs(resultats) {
  const erreurs = resultats.filter((r) => !r.juste);
  if (!erreurs.length) return null;
  const enCause = {};
  const cartes = erreurs.map((r) => {
    const colonne = r.ex.type === 'addsub' && !r.ex.ticket && !r.ex.flash && r.reponse !== null && r.reponse !== undefined;
    if (!colonne) {
      return h('div', { class: 'carte erreur-item' },
        rendreEnonce(r.ex, { compact: true }),
        r.ex.type === 'tenir' ? h('div', {}, 'Image à retravailler') : h('div', {}, r.reponse == null ? 'Auto-évalué · résultat : ' : `Votre réponse : ${valeur(r.ex, r.reponse)} · résultat : `, h('strong', {}, attenduTexte(r.ex))),
        r.reponse == null ? null : h('ul', { class: 'detail' }, diagnostiquer(r.ex, r.reponse).map((c) => h('li', {}, c))),
        explicable(r.ex) ? h('button', { class: 'btn', onclick: () => ouvrirExplication(r.ex) }, 'Expliquer') : null);
    }
    const loc = localiserErreur(r.ex, r.reponse);
    for (const m of loc?.motifs ?? []) if (!m.endsWith(':direct')) enCause[m] = (enCause[m] ?? 0) + 1;
    const message = h('div', { class: 'discret' }, loc
      ? `Ligne ${loc.ligne + 1} probable (${loc.raison}). Si votre soroban a divergé ailleurs, cliquez la bonne ligne.`
      : 'Refaites la colonne en suivant les sous-totaux, puis cliquez la ligne où votre soroban a divergé.');
    let designee = false;
    const zoneColonne = h('div', {});
    const dessiner = (ligneVue) => remplir(zoneColonne, rendreEnonce(r.ex, {
      compact: true, sousTotaux: true, surligne: ligneVue,
      surLigne: designee ? null : async (i) => {
        designee = true;
        const motifs = motifsDeLigne(r.ex, i);
        await noterGestes([], motifs, r.dureeMs ? tempsParUnite(r.ex, r.dureeMs) : 1, { confirme: true });
        remplir(message, h('strong', {}, `Ligne ${i + 1} : `), motifs.length ? `${motifs.map(nomMotif).join(', ')} noté${motifs.length > 1 ? 's' : ''} à retravailler.` : 'geste direct, rien à noter.');
        dessiner(i);
      },
    }));
    dessiner(loc?.ligne ?? null);
    return h('div', { class: 'carte erreur-item' },
      h('div', {}, `Votre réponse : ${valeur(r.ex, r.reponse)} · résultat : `, h('strong', {}, attenduTexte(r.ex))),
      zoneColonne, message,
      h('div', { class: 'ligne', style: 'margin-top:6px' },
        (loc?.motifs ?? []).filter((m) => !m.endsWith(':direct')).map((m) => h('button', { class: 'btn', onclick: () => ouvrirDemo({ titre: nomMotif(m), texte: gesteMotif(m), demo: exempleMotif(m) }) }, `Revoir : ${nomMotif(m)}`)),
        explicable(r.ex) ? h('button', { class: 'btn', onclick: () => ouvrirExplication(r.ex) }, 'Expliquer') : null));
  });
  const principal = Object.entries(enCause).sort((a, b) => b[1] - a[1])[0]?.[0];
  return h('div', { class: 'revue-erreurs' }, h('h2', {}, 'Revue de vos erreurs'),
    h('p', { class: 'discret' }, 'Prenez une minute : refaites chaque colonne sur votre soroban en suivant les sous-totaux, pour voir où il a divergé.'),
    h('div', { class: 'liste-erreurs' }, cartes),
    principal ? h('div', { class: 'carte suggestion ligne' },
      h('span', { style: 'flex:1' }, `Le geste le plus souvent en cause : `, h('strong', {}, nomMotif(principal)), '. Le meilleur moment pour le corriger, c\'est maintenant.'),
      h('button', { class: 'btn principal', onclick: () => document.dispatchEvent(new CustomEvent('soroban:aller', { detail: ['planches', { cible: principal, auto: true, colonnes: 5, chiffres: 1 }] })) }, `5 colonnes sur ce geste maintenant`)) : null);
}
