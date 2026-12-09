/**
 * Anzan (calcul mental avec un soroban imaginaire), six modes :
 *  - Photo du soroban : un soroban s'affiche un instant, on tape le nombre (visualisation) ;
 *  - Tenir une image : un nombre en chiffres, on le pose sur le soroban imaginaire, puis on compare ;
 *  - Flash avec image : les nombres défilent, et un petit soroban montre le TOTAL qui évolue
 *    (nette, estompée ou légère : on la fait disparaître peu à peu) ;
 *  - Flash : les nombres défilent un par un ;
 *  - Mitori-anzan : la colonne reste affichée, on la calcule de tête, sans défilement ;
 *  - Multiplication de tête : petites multiplications (2 × 1 chiffres, puis 3 × 1).
 *
 * Les colonnes ne contiennent que les gestes déjà appris (comme partout dans l'application),
 * avec les soustractions en option.
 */

import { repliPermis } from '../core/permis.js';
import { genererColonne, genererColonneVariee, creerMemoire, sousTotaux } from '../core/generateur.js';
import { genererPhoto } from '../core/curriculum.js';

const memoire = creerMemoire(6);
const memoirePhoto = creerMemoire(6);
import { genererMultiplication } from '../core/multiplication.js';
import { famille } from '../core/motifs.js';
import { motifsAppris, anzanAdapte } from '../core/parcours.js';
import { progression, enregistrerSession, noterReponse, proposerMeilleurScore, reglagesUtilisateur, modifierReglages, flashRates, noterFlashRate, retirerFlashRate } from '../core/progression.js';
import { parler, taire } from '../ui/voix.js';
import { lireReponse } from '../core/nombres.js';
import { Soroban } from '../core/soroban.js';
import { SorobanVue } from '../ui/sorobanVue.js';
import { creerSerie, listeErreurs } from '../ui/serie.js';
import { rendreEnonce } from '../ui/enonce.js';
import { GRADES_FLASH, QUESTIONS_GRADE_FLASH, JUSTES_GRADE_FLASH, JUSTES_PRESQUE_FLASH, periodeGrade, libelleGradeFlash, meilleurGradeFlash, prochainGradeFlash, gradeFlashOuvert, cleGradeFlash, questionFlash, verdictFlash } from '../core/flashGrades.js';
import { nombreEnMots } from '../core/motsNombre.js';
import { cadencer, afficherNombreFlash, masquerNombreFlash, decompteFlash, PROFILS_VITESSE, periodesProfil, dureeImage, ecranTropLent } from '../ui/cadence.js';
import { h, raccourcis, formaterNombre, formaterPourcent, remplir } from '../ui/dom.js';
import { alea } from '../core/hasard.js';

/** Vitesse automatique : après chaque réponse, la durée par nombre change de ce facteur. */
const PLUS_VITE = 0.98; // 0.52 : 0,95 plaçait l'équilibre vers 65 % de justes ; 0,98 contre 1,1 : vers 82 %
const MOINS_VITE = 1.1;
const DUREE_MIN = 0.1; // 0.38 : jusqu'à 1,5 s pour 15 nombres (avant : 0,25 s par nombre)
const DUREE_MAX = 4;
/** Après une erreur : reprises permises du même calcul, et ralentissement de « plus lentement ». */
const REPRISES_MAX = 2;
const RALENTI = 1.4;

const reglages = { profil: 'constant', auto: true, distractVisuel: false, distractVoix: false, grade: null, mode: 'image', chiffres: 1, termes: 3, duree: 2, questions: 10, soustractions: false, mulChiffres: 2, image: 0.45, gradeEntr: null, allure: 1.25 };
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const DUREES = [3, 2.5, 2, 1.5, 1, 0.7, 0.5, 0.3, 0.2, 0.15, 0.12, 0.1];
const IMAGES = [[0.45, 'image estompée'], [0.3, 'image légère'], [0.15, 'image très légère']];
/** Mode « instantané » : durée d'affichage de l'image du total (ms), de 1,2 s à 0,3 s. */
const INSTANT_MAX = 1200;
const INSTANT_MIN = 300;
const INSTANT_PAS = 100;
/** Entraînement au grade : allures proposées (part du temps officiel du grade). */
const ALLURES_GRADE = [[1.5, 'lent : 150 % du temps du grade'], [1.25, 'posé : 125 %'], [1.1, 'presque : 110 %'], [1.05, 'tout près : 105 %'], [1, 'le temps du grade'], [0.9, 'un peu plus vite : 90 %'], [0.8, 'plus vite : 80 %']];

/** Colonne d'anzan : gestes appris seulement, soustractions en option. */
// Deux nombres identiques de suite : en flash, l'écran ne change pas, on croit à un raté.
const doublon = (col) => col.lignes.some((l, i) => i > 0 && l.n === col.lignes[i - 1].n);
function colonne(chiffres, termes, soustractions) {
  let col;
  for (let i = 0; i < 20; i++) { col = colonneBrute(chiffres, termes, soustractions); if (!doublon(col)) break; }
  return col;
}
function colonneBrute(chiffres, termes, soustractions) {
  const appris = motifsAppris(progression());
  const ops = soustractions ? ['+', '-'] : ['+'];
  const amis = [...appris].filter((c) => !c.endsWith(':direct') && ops.includes(c[0]));
  const cibles = amis.length ? amis : famille('direct').filter((c) => ops.includes(c[0]));
  try {
    // 1 chiffre : la colonne commence par un seul chiffre (pas de dizaine en tête).
    return genererColonneVariee({ chiffres, lignes: termes, autorises: appris, cibles, ops, premierCourt: true }, memoire);
  } catch {
    // 0.58 (audit 0.57 A1-05) : le repli garde les acquis ; « tout permis » seulement s'il échoue aussi.
    const repli = (autorises) => genererColonne({ chiffres, lignes: termes, autorises, cibles: famille('direct').filter((c) => ops.includes(c[0])), ops, premierCourt: true });
    try { return repli(repliPermis(appris)); } catch { return repli(null); }
  }
}

export default {
  id: 'anzan',
  titre: 'Flash anzan',
  monter(el, app, params = {}) {
    // Réglages imposés par la séance du jour (adaptés au niveau), puis démarrage direct.
    for (const k of ['chiffres', 'termes', 'questions']) if (params[k]) reglages[k] = params[k];
    if (params.duree) reglages.duree = DUREES.reduce((a, b) => (Math.abs(b - params.duree) < Math.abs(a - params.duree) ? b : a));
    if (params.mode) reglages.mode = params.mode;
    if (params.grade) reglages.grade = params.grade;
    // Marche de l'anzan du jour (séance) : gardée dans la série, pour monter ou redescendre.
    reglages.palierAnzan = params.palierAnzan ?? null;
    let actif = true;
    let nettoyerMode = null;
    const select = (cle, options, conv = Number) => {
      const s = h('select', { onchange: (e) => { reglages[cle] = conv(e.target.value); reglages.palierAnzan = null; afficherReglages(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
      s.value = String(reglages[cle]);
      return s;
    };
    const zoneReglages = h('div', { class: 'reglages' });
    const zone = h('div', {});
    // 0.56 (audit visuel, P2-6 et P2-7) : une phrase, puis l'action conseillée en un clic (« À mon niveau »,
    // la marche du moment, comme dans la séance) ; les réglages libres et les explications ensuite.
    const a = anzanAdapte(progression(), 2);
    const monNiveau = h('div', { class: 'carte action-conseillee' },
      h('div', {}, h('strong', {}, 'À mon niveau : '), `${a.termes} nombre${a.termes > 1 ? 's' : ''} à ${a.chiffres} chiffre${a.chiffres > 1 ? 's' : ''}, ${String(Math.round(a.duree * 100) / 100).replace('.', ',')} s par nombre`, h('span', { class: 'discret' }, ` · ${a.raison}`)),
      h('button', { class: 'btn principal', onclick: () => app.aller('anzan', { mode: a.mode, chiffres: a.chiffres, termes: a.termes, duree: a.duree, questions: a.questions, palierAnzan: a.palierAnzan, auto: true }) }, 'Commencer à mon niveau →'));
    el.append(h('h1', {}, 'Flash anzan'),
      h('p', {}, 'Le calcul de tête en libre : vous choisissez le mode, les chiffres et la vitesse.'),
      monNiveau,
      h('details', { class: 'comment-ca-marche' }, h('summary', {}, 'Comment ça marche ?'),
        h('p', {}, 'Pour apprendre pas à pas (avec mini-tests et révisions), suivez plutôt la piste guidée : ',
          h('button', { class: 'lien', onclick: () => app.aller('lecons', { piste: 'anzan' }) }, 'Apprendre › Anzan et visualisation'), '. À l\'oreille : ',
          h('button', { class: 'lien', onclick: () => app.aller('dictee', { support: 'tete' }) }, 'la dictée anzan, par paliers'), '. Pour se mesurer : les épreuves d\'anzan, dans Se mesurer › Grades.'),
        h('p', { class: 'discret' }, 'Voyez les boules bouger, et faites les gestes avec les doigts dans l\'air. Progression conseillée : photo du soroban et tenir une image, puis flash avec image (nette, estompée, légère), puis flash. Allongez la chaîne de nombres AVANT de réduire le temps d\'affichage ; si l\'image se brouille, revenez à moins de nombres. Le mitori-anzan entraîne sans le stress du défilement.')),
      h('h2', { class: 'titre-reglages' }, 'Personnaliser'),
      zoneReglages, zone);

    function afficherReglages() {
      const mode = select('mode', [['photo', 'Photo du soroban'], ['tenir', 'Tenir une image'], ['image', 'Flash avec image'], ['instantane', 'Flash avec instantané du total'], ['flash', 'Flash'], ['tapis', 'Tapis roulant (les nombres défilent)'], ['efface', 'Colonne qui s\'efface ligne à ligne'], ['gradeEntr', 'Entraînement au grade de flash'], ['grade', 'Test de grade de flash (barème japonais)'], ['mitori', 'Mitori-anzan (colonne fixe)'], ['mul', 'Multiplication de tête']], String);
      const elements = [mode];
      if (reglages.mode === 'grade') {
        // Pas de saut de grade : on ne peut choisir que les grades obtenus et le suivant.
        const ouverts = GRADES_FLASH.filter((x) => gradeFlashOuvert(progression(), x));
        if (!ouverts.some((x) => x.id === reglages.grade)) reglages.grade = prochainGradeFlash(progression()).id;
        const obtenu = meilleurGradeFlash(progression());
        elements.push(select('grade', ouverts.map((x) => [x.id, `${progression().records[cleGradeFlash(x)]?.reussi ? '✓ ' : ''}${libelleGradeFlash(x)}`]), String),
          h('button', { class: 'btn principal', onclick: () => lancer() }, 'Passer ce grade ', h('kbd', {}, 'Entrée')),
          h('p', { class: 'discret', style: 'flex-basis:100%;margin:0' }, `${QUESTIONS_GRADE_FLASH} questions : ${JUSTES_GRADE_FLASH} justes pour obtenir le grade, ${JUSTES_PRESQUE_FLASH} ou ${JUSTES_GRADE_FLASH - 1} : presque (on repasse le même). Les grades se passent dans l'ordre, sans saut, du 20e kyū au 20e dan. ${obtenu ? `Votre meilleur grade : ${obtenu.nom}.` : 'Aucun grade obtenu pour l\'instant.'} Barème de l'association japonaise de flash anzan (日本フラッシュ暗算検定協会).`));
        remplir(zoneReglages, elements);
        return;
      }
      if (reglages.mode === 'gradeEntr') {
        // Entraînement au grade : le format exact d'un grade (n'importe lequel), mais avec des
        // options : allure, nombre de questions, reprise après erreur, vitesse automatique, distracteurs.
        reglages.gradeEntr ??= prochainGradeFlash(progression()).id;
        const coche = (cle, texte, titre) => h('label', { title: titre }, h('input', { type: 'checkbox', checked: reglages[cle], onchange: (e) => { reglages[cle] = e.target.checked; } }), ` ${texte}`);
        elements.push(select('gradeEntr', GRADES_FLASH.map((x) => [x.id, `${progression().records[cleGradeFlash(x)]?.reussi ? '✓ ' : ''}${libelleGradeFlash(x)}`]), String),
          select('allure', ALLURES_GRADE),
          select('questions', [[5, '5 questions'], [10, '10 questions'], [20, '20 questions']]),
          coche('auto', 'vitesse automatique', 'On part de l\'allure choisie ; chaque réponse juste accélère un peu le calcul suivant, une erreur le ralentit.'),
          coche('distractVisuel', 'distracteurs visuels', 'De petites formes discrètes se promènent sur l\'écran pendant le calcul.'),
          coche('distractVoix', 'voix parasite', 'Une voix lit d\'autres nombres, au rythme du flash : à ne pas écouter.'),
          h('button', { class: 'btn principal', onclick: () => lancer() }, 'S\'entraîner ', h('kbd', {}, 'Entrée')),
          h('p', { class: 'discret', style: 'flex-basis:100%;margin:0' }, 'Le même format que le test, sans enjeu : tous les grades sont ouverts, on peut ralentir ou accélérer, et après une erreur le même calcul est reproposé. Quand vous tenez 7 sur 10 au temps du grade, passez le test.'));
        remplir(zoneReglages, elements);
        return;
      }
      if (reglages.mode === 'mul') elements.push(select('mulChiffres', [[2, '2 × 1 chiffres'], [3, '3 × 1 chiffres']]));
      else if (reglages.mode === 'photo' || reglages.mode === 'tenir') {
        elements.push(select('chiffres', [[1, '1 tige'], [2, '2 tiges'], [3, '3 tiges']]));
        if (reglages.mode === 'photo') elements.push(select('duree', DUREES.map((d) => [d, `${d.toLocaleString('fr-FR')} s d'affichage`])));
      } else {
        elements.push(select('chiffres', [[1, '1 chiffre'], [2, '2 chiffres'], [3, '3 chiffres'], [4, '4 chiffres']]),
          select('termes', [3, 4, 5, 6, 7, 8, 10, 12, 15].map((n) => [n, `${n} nombres`])));
        // La durée se lit aussi en TOTAL, comme dans les grades de flash (« 15 nombres en 3 s »).
        if (reglages.mode !== 'mitori') elements.push(select('duree', DUREES.map((d) => [d, `${d.toLocaleString('fr-FR')} s par nombre (${Math.round(d * reglages.termes * 10) / 10} s au total)`.replace('.', ',')])));
        if (['flash', 'image', 'tapis'].includes(reglages.mode)) elements.push(select('profil', Object.entries(PROFILS_VITESSE), String));
        if (reglages.mode !== 'mitori') {
          const coche = (cle, texte, titre) => h('label', { title: titre }, h('input', { type: 'checkbox', checked: reglages[cle], onchange: (e) => { reglages[cle] = e.target.checked; } }), ` ${texte}`);
          elements.push(coche('auto', 'vitesse automatique', 'Tant que les réponses sont justes, chaque calcul va un peu plus vite que le précédent ; une erreur, et le suivant ralentit. La vitesse atteinte est gardée pour chaque réglage.'),
            coche('distractVisuel', 'distracteurs visuels', 'De petites formes discrètes se promènent sur l\'écran pendant le calcul : l\'image du soroban doit tenir malgré elles.'),
            coche('distractVoix', 'voix parasite', 'Une voix lit d\'autres nombres, au rythme du flash : à ne pas écouter.'));
        }
        if (reglages.mode === 'image') elements.push(select('image', IMAGES));
        if (reglages.mode === 'instantane') elements.push(h('span', { class: 'discret', style: 'flex-basis:100%' }, `Après chaque nombre, l'image FIXE du total s'affiche un instant (${(Math.min(INSTANT_MAX, Math.max(INSTANT_MIN, reglagesUtilisateur().instantaneMs ?? INSTANT_MAX)) / 1000).toLocaleString('fr-FR')} s pour l'instant ; de 1,2 s à 0,3 s, plus court à chaque réussite) : on la reconnaît d'un coup d'œil, sans la lire boule à boule. Entraînement seulement : jamais dans un test.`));
        elements.push(h('label', {}, h('input', { type: 'checkbox', checked: reglages.soustractions, onchange: (e) => { reglages.soustractions = e.target.checked; } }), ' avec soustractions'));
      }
      elements.push(select('questions', [[5, '5 questions'], [10, '10 questions']]),
        h('button', { class: 'btn', onclick: () => lancer() }, 'Commencer ', h('kbd', {}, 'Entrée')));
      // 0.43 : les flash ratés, à reprendre (les 10 plus anciens d'abord, à leur vitesse).
      const rates = flashRates();
      if (rates.length) {
        elements.push(h('p', { class: 'discret', style: 'flex-basis:100%;margin:0' }, `Flash à reprendre : ${rates.length} calcul${rates.length > 1 ? 's' : ''} raté${rates.length > 1 ? 's' : ''} (le plus ancien du ${rates[0].date.split('-').reverse().join('/')}), à rejouer à la vitesse où ${rates.length > 1 ? 'ils ont été ratés' : 'il a été raté'}. Rejoué juste, un calcul sort de la liste. `,
          h('button', { class: 'lien', onclick: () => lancer(rates.slice(0, 10)) }, `Rejouer ${Math.min(10, rates.length) > 1 ? `les ${Math.min(10, rates.length)}` : 'le'} plus ancien${Math.min(10, rates.length) > 1 ? 's' : ''} →`)));
      }
      remplir(zoneReglages, elements);
    }

    function lancer(fileRejeu = null) {
      nettoyerMode?.();
      remplir(zone);
      // 0.56 (audit visuel) : pendant l'exercice, les réglages et les explications se replient (bouton
      // « Réglages ») : le flash tient dans l'écran, même en 1366 × 768.
      el.classList.add('en-exercice');
      el.closest('main')?.scrollTo?.({ top: 0 });
      const r = fileRejeu
        ? { ...reglages, mode: 'flash', fileRejeu, questions: fileRejeu.length, auto: false, profil: 'constant', distractVisuel: false, distractVoix: false, chiffres: Math.max(...fileRejeu.map((x) => x.chiffres ?? 1)), termes: Math.max(...fileRejeu.map((x) => x.nombres ?? x.lignes.length)) }
        : { ...reglages };
      if (['mitori', 'mul', 'photo', 'tenir'].includes(r.mode)) {
        // Colonne fixe, multiplication ou visualisation : une série classique, de tête.
        // 0.54 (audit des exercices 0.51) : multiplication de tête en FLASH : l'énoncé s'efface après une durée
        // qui raccourcit à chaque réponse juste (−3 %) et s'allonge après une erreur (+15 %), de 6 s à 1 s,
        // gardée d'une série à l'autre par nombre de chiffres. Équilibre vers 82 % de justes.
        const cleMasque = `mul-${r.mulChiffres}`;
        if (r.mode === 'mul') r.masqueMs = reglagesUtilisateur().masquesMul?.[cleMasque] ?? 4000;
        const generer = {
          mul: () => ({ ...genererMultiplication(r.mulChiffres, 1), mental: true, masqueMs: r.masqueMs }),
          mitori: () => ({ ...colonne(r.chiffres, r.termes, r.soustractions), motifs: undefined }),
          photo: () => genererPhoto(r.chiffres, r.duree, memoirePhoto),
          tenir: () => ({ ...genererPhoto(r.chiffres, 1.5, memoirePhoto), type: 'tenir', flash: { duree: 1.5, tenir: 3 } }),
        }[r.mode];
        const serie = creerSerie(zone, {
          generer,
          nombre: r.questions,
          chrono: true,
          surExercice: r.mode === 'mul' ? (res) => { r.masqueMs = Math.round(Math.min(6000, Math.max(1000, r.masqueMs * (res.juste ? 0.97 : 1.15))) / 50) * 50; } : undefined,
          surFin: async (b) => {
            serie.detruire();
            if (r.mode === 'mul') await modifierReglages({ masquesMul: { ...(reglagesUtilisateur().masquesMul ?? {}), [cleMasque]: r.masqueMs } });
            await enregistrerSession({ module: 'anzan', mode: r.mode, reglages: r, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
            zone.append(h('div', { class: 'carte bilan' }, h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
              h('p', {}, `Réussite ${formaterPourcent(b.justes, b.total)}${r.mode === 'mul' ? ` · énoncé visible ${(r.masqueMs / 1000).toLocaleString('fr-FR')} s la prochaine fois` : ''}`),
              h('button', { class: 'btn principal', onclick: () => lancer() }, 'Nouvelle série')), listeErreurs(b.resultats) ?? '');
          },
        });
        zone.prepend(h('p', { class: 'consigne' }, r.mode === 'photo' ? 'Prenez une « photo » du soroban d\'un coup d\'œil, puis tapez le nombre.'
          : r.mode === 'tenir' ? 'Posez le nombre sur votre soroban imaginaire, gardez l\'image, puis comparez.'
            : 'De tête, sans toucher le soroban : imaginez-le.'));
        nettoyerMode = () => serie.detruire();
        return;
      }
      if (r.mode === 'gradeEntr') {
        const x = GRADES_FLASH.find((y) => y.id === r.gradeEntr) ?? GRADES_FLASH[0];
        // Un flash ordinaire (reprise après erreur, vitesse automatique) sur les questions du grade.
        Object.assign(r, { mode: 'flash', formatFlash: x, chiffres: x.chiffres, termes: x.nombres, duree: Math.round(periodeGrade(x) * r.allure * 100) / 100, soustractions: !!x.forme, profil: 'constant', entrainementGrade: x.id });
      }
      if (r.mode === 'instantane') r.instantMs = Math.min(INSTANT_MAX, Math.max(INSTANT_MIN, reglagesUtilisateur().instantaneMs ?? INSTANT_MAX));
      if (r.mode === 'grade') {
        const x = GRADES_FLASH.find((y) => y.id === r.grade) ?? GRADES_FLASH[0];
        Object.assign(r, { gradeFlash: x, chiffres: x.chiffres, termes: x.nombres, duree: periodeGrade(x), questions: QUESTIONS_GRADE_FLASH, soustractions: !!x.forme });
      }
      // Vitesse automatique : on reprend la vitesse atteinte la dernière fois sur ce réglage.
      if (r.mode !== 'grade' && r.auto) {
        r.cleVitesse = r.entrainementGrade ? `grade-${r.entrainementGrade}` : `${r.mode}-${r.chiffres}-${r.termes}`;
        const gardee = reglagesUtilisateur().flashDurees?.[r.cleVitesse];
        // Entraînement au grade : on repart toujours de l'allure choisie.
        if (!r.entrainementGrade && gardee >= DUREE_MIN && gardee <= DUREE_MAX) r.duree = gardee;
      }
      nettoyerMode = flash(r);
    }

    /** Flash (avec ou sans image) : nombres un par un, puis la somme. */
    function flash(r) {
      // Chaque flash a son propre témoin : en arrêter un (nouveau réglage, « Commencer » une seconde
      // fois) ne doit pas bloquer le suivant.
      let vivant = true;
      const arrete = () => !actif || !vivant;
      let etat = 'pret';
      let question = null;
      const serie = { index: 0, justes: 0, debut: performance.now() };
      const ecran = h('div', { class: 'flash-ecran' });
      const zoneImage = h('div', { class: 'flash-image hors-axe' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', placeholder: 'Somme', autocomplete: 'off', style: 'display:none' });
      const btn = h('button', { class: 'btn principal', onclick: () => action() });
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      // 0.40.4 : écran trop lent pour la vitesse (moins de 2 images d'écran vide entre deux nombres) :
      // un avertissement, jamais un blocage.
      const avisEcran = h('p', { class: 'discret avis-ecran', hidden: true });
      const pastilles = h('div', { class: 'pastilles' });
      // Mode normal (sans image d'aide) : un grand écran vide, le nombre seul en son centre.
      ecran.classList.add('centre');
      ecran.classList.add('pur'); // avec l'image d'aide aussi : pas de cadre, le soroban est en bas de l'écran
      if (r.mode === 'tapis') ecran.classList.add('tapis');
      const sec2 = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
      const info = h('p', { class: 'discret', style: 'margin:0' });
      const majInfo = () => { info.textContent = r.gradeFlash ? '' : `${sec2(r.duree)} s par nombre${r.cleVitesse ? ' (vitesse automatique)' : ''}${r.profil && r.profil !== 'constant' && ['flash', 'image', 'tapis'].includes(r.mode) ? ` · ${PROFILS_VITESSE[r.profil]}` : ''}`; };
      majInfo();
      // Reprise du même calcul après une erreur : { duree } (null : calcul nouveau).
      let reprise = null;
      let reprises = 0;
      /** Durée par nombre du calcul en cours (ralentie pendant une reprise « plus lentement »). */
      const dureeCourante = () => reprise?.duree ?? r.duree;
      const periodes = () => periodesProfil(['flash', 'image', 'tapis'].includes(r.mode) ? r.profil : 'constant', question.lignes.length, dureeCourante() * 1000);
      // Distracteurs visuels : des « mouches », petites formes discrètes qui se promènent au hasard
      // sur tout l'écran (moins agressif que des éclats lumineux, et plus difficile à ignorer).
      const eclats = h('div', { class: 'distracteurs', 'aria-hidden': 'true' });
      let mouches = [];
      const distraire = (oui) => {
        mouches.forEach((m) => { m.vivante = false; m.anim?.cancel(); m.el.remove(); });
        mouches = [];
        if (!oui || !r.distractVisuel) return;
        const hasard = (a, b) => a + alea() * (b - a);
        mouches = ['rond', 'carre', 'triangle', 'rond', 'carre', 'rond', 'triangle'].map((forme) => {
          const m = { el: h('span', { class: `mouche mouche-${forme}` }), x: hasard(5, 95), y: hasard(5, 95), vivante: true, anim: null };
          eclats.append(m.el);
          const voler = () => {
            if (!m.vivante) return;
            // Trajets courts et irréguliers, avec de petites pauses : comme une mouche.
            const x = Math.min(97, Math.max(3, m.x + hasard(-28, 28)));
            const y = Math.min(97, Math.max(3, m.y + hasard(-28, 28)));
            m.anim = m.el.animate([{ left: `${m.x}vw`, top: `${m.y}vh` }, { left: `${x}vw`, top: `${y}vh` }], { duration: hasard(500, 1500), delay: hasard(0, 350), easing: 'ease-in-out', fill: 'forwards' });
            m.x = x; m.y = y;
            m.anim.onfinish = voler;
          };
          voler();
          return m;
        });
      };
      /** Voix parasite : un AUTRE nombre, dit au moment où le nombre à calculer apparaît. */
      const parasite = (n) => {
        if (!r.distractVoix) return;
        let x = n;
        while (x === n) x = Math.floor(alea() * (10 ** r.chiffres - 1)) + 1;
        taire();
        parler(nombreEnMots(x), { debit: Math.min(1.6, Math.max(0.9, 1.3 / r.duree)) });
      };
      zone.append(h('div', { class: 'ligne' }, pastilles, h('span', { style: 'flex:1' }), info), ecran, r.mode === 'image' ? zoneImage : '', h('div', { class: 'ligne' }, saisie, btn), retour, avisEcran, eclats);
      // Image d'aide : le TOTAL qui évolue (ce qu'on doit voir dans sa tête), plus ou moins estompé.
      zoneImage.style.opacity = String(Math.min(Number(r.image) || 0, 0.45));
      let vue = null;
      let sorobanImage = null;
      if (r.mode === 'image') {
        sorobanImage = new Soroban(Math.max(3, r.chiffres + 1 + String(r.termes).length));
        vue = new SorobanVue(zoneImage, sorobanImage, { interactif: false });
      }
      const majBouton = (t) => { remplir(btn, t, ' ', h('kbd', {}, 'Entrée')); btn.style.display = t ? '' : 'none'; };

      async function defiler() {
        etat = 'flash';
        majBouton('');
        saisie.style.display = 'none';
        remplir(retour);
        if (!reprise) {
          // 0.43 : reprise des flash ratés : le même calcul, à la vitesse où il a été raté.
          const rejeu = r.fileRejeu?.[serie.index];
          if (rejeu) { r.duree = rejeu.duree; majInfo(); }
          question = rejeu ? { type: rejeu.type ?? 'addsub', lignes: rejeu.lignes, resultat: rejeu.resultat, rejeuId: rejeu.id }
            : r.gradeFlash || r.formatFlash ? questionFlash(r.gradeFlash ?? r.formatFlash) : colonne(r.chiffres, r.termes, r.soustractions);
          reprises = 0;
        }
        zone.classList.add('flash-en-cours');
        // Sans image d'aide : plein écran, le nombre au centre exact de la fenêtre.
        if (r.mode !== 'image') ecran.classList.add('plein');
        else ecran.scrollIntoView({ block: 'center', behavior: 'instant' });
        const imageMs = await dureeImage();
        const plusCourte = Math.min(...periodes());
        if (!['tapis', 'efface', 'instantane'].includes(r.mode)) {
          avisEcran.hidden = !ecranTropLent(plusCourte, imageMs);
          avisEcran.textContent = `Votre écran semble rafraîchi environ ${Math.round(1000 / imageMs)} fois par seconde : à cette vitesse, l'écran vide entre deux nombres ne dure qu'une image ou deux. L'exercice reste possible ; un écran à 120 Hz ou plus le rend plus confortable.`;
        }
        await decompteFlash(ecran, 400, arrete);
        if (arrete()) return;
        distraire(true);
        if (r.mode === 'tapis' || r.mode === 'efface' || r.mode === 'instantane') {
          const fini = r.mode === 'tapis' ? await tapis() : r.mode === 'efface' ? await effacement() : await instantane();
          distraire(false);
          taire();
          if (!fini) return;
          zone.classList.remove('flash-en-cours');
          ecran.classList.remove('colonne-efface', 'plein');
          ecran.textContent = '?';
          etat = 'reponse';
          saisie.style.display = '';
          saisie.disabled = false;
          saisie.value = '';
          saisie.focus();
          majBouton('Valider');
          return;
        }
        sorobanImage?.effacer();
        const totaux = sousTotaux(question.lignes);
        // Cadence calée sur l'horloge : pas de dérive, même à 0,3 s par nombre.
        const { fini } = await cadencer({
          periodesMs: periodes(),
          interrompu: arrete,
          surAfficher: (k) => {
            const l = question.lignes[k];
            afficherNombreFlash(ecran, formaterNombre(l.n), l.op === '-');
            parasite(l.n);
            sorobanImage?.definirValeur(Math.max(0, totaux[k]));
          },
          surMasquer: () => masquerNombreFlash(ecran),
        });
        distraire(false);
        taire();
        if (!fini) return;
        zone.classList.remove('flash-en-cours');
        ecran.classList.remove('plein');
        ecran.textContent = '?';
        etat = 'reponse';
        saisie.style.display = '';
        saisie.disabled = false;
        saisie.value = '';
        saisie.focus();
        majBouton('Valider');
      }

      /**
       * Tapis roulant : les nombres montent du bas vers le haut, comme un ticket qui s'imprime.
       * Le regard doit les suivre pendant que l'image du soroban, elle, ne bouge pas.
       */
      async function tapis() {
        remplir(ecran);
        // Deux nombres ne doivent jamais se chevaucher : entre deux apparitions, le premier doit
        // avoir monté d'au moins sa propre hauteur. La traversée est donc d'autant plus rapide que
        // l'écart le plus court (profil qui accélère, 0,3 s par nombre…) est petit.
        const durees = periodes();
        const hauteurEcran = ecran.clientHeight || 520;
        const hauteurNombre = parseFloat(getComputedStyle(ecran).fontSize) * 1.3;
        const sansChevauchement = (1.25 * hauteurEcran * (Math.min(...durees) / 1000)) / hauteurNombre;
        const traversee = Math.max(0.5, Math.min(Math.max(1.8, dureeCourante() * 2.6), sansChevauchement)); // secondes pour traverser l'écran
        const { fini } = await cadencer({
          periodesMs: durees,
          partVisible: 1,
          interrompu: arrete,
          surAfficher: (k) => {
            const l = question.lignes[k];
            const e = h('div', { class: 'tapis-nombre' });
            afficherNombreFlash(e, formaterNombre(l.n), l.op === '-');
            ecran.append(e);
            // Mouvement piloté par le script (et non par une animation CSS) : il fonctionne aussi
            // quand le système demande de réduire les animations, car ici le mouvement EST l'exercice.
            const a = e.animate([{ top: '100%' }, { top: '-25%' }], { duration: traversee * 1000, easing: 'linear', fill: 'forwards' });
            a.onfinish = () => e.remove();
            parasite(l.n);
          },
          surMasquer: () => {},
        });
        if (!fini) return false;
        await attendre(Math.max(0, traversee * 1000 - durees.at(-1))); // le dernier nombre finit de sortir
        remplir(ecran);
        return !arrete();
      }

      /**
       * Colonne qui s'efface : tout est affiché, puis les lignes disparaissent une à une, par le
       * haut. Il faut lire en avance, et ne jamais s'arrêter sur une ligne.
       */
      /**
       * Instantané (méthode des « photos ») : chaque nombre, puis l'image FIXE du total pendant un
       * instant (1,2 s au début, jusqu'à 0,3 s). Pas de boules qui bougent : on reconnaît la forme
       * du total d'un seul coup d'œil, comme une photo, et on la garde pour le nombre suivant.
       */
      async function instantane() {
        const totaux = sousTotaux(question.lignes);
        const cadre = h('div', { class: 'flash-image instantane' });
        const sor = new Soroban(Math.max(3, String(Math.max(...totaux.map(Math.abs))).length + 1));
        const vueInst = new SorobanVue(cadre, sor, { interactif: false });
        const pause = async (ms) => { const fin = performance.now() + ms; while (performance.now() < fin) { if (arrete()) return false; await attendre(Math.min(40, fin - performance.now())); } return !arrete(); };
        let ok = true;
        for (let k = 0; ok && k < question.lignes.length; k++) {
          const l = question.lignes[k];
          afficherNombreFlash(ecran, formaterNombre(l.n), l.op === '-');
          parasite(l.n);
          ok = await pause(dureeCourante() * 1000 * 0.85);
          if (!ok) break;
          ecran.textContent = '';
          ok = await pause(dureeCourante() * 1000 * 0.15);
          if (!ok) break;
          sor.definirValeur(Math.max(0, totaux[k]));
          remplir(ecran, cadre);
          ok = await pause(r.instantMs);
          remplir(ecran);
          if (ok) ok = await pause(120);
        }
        vueInst.detruire();
        return ok;
      }

      async function effacement() {
        ecran.classList.add('colonne-efface');
        const lignes = question.lignes.map((l) => { const e = h('div', { class: 'ligne-efface' }); afficherNombreFlash(e, formaterNombre(l.n), l.op === '-'); return e; });
        // La colonne ENTIÈRE doit tenir à l'écran, sans défilement : la taille des chiffres s'adapte
        // au nombre de lignes et à la hauteur de la fenêtre.
        const pile = h('div', { class: 'pile-efface' }, lignes);
        const hauteur = Math.max(240, window.innerHeight - 48);
        pile.style.fontSize = `${Math.max(14, Math.min(42, Math.floor(hauteur / (lignes.length * 1.3))))}px`;
        remplir(ecran, pile);
        ecran.scrollIntoView({ block: 'center', behavior: 'instant' });
        const { fini } = await cadencer({
          periodeMs: dureeCourante() * 1000,
          nombre: lignes.length,
          partVisible: 1,
          interrompu: arrete,
          surAfficher: (k) => { lignes[k].classList.add('courante'); parasite(question.lignes[k].n); },
          surMasquer: (k) => { lignes[k].style.visibility = 'hidden'; },
        });
        return fini;
      }

      /**
       * Vitesse automatique, à CHAQUE réponse : juste, le calcul suivant va 5 % plus vite ; faux,
       * 10 % moins vite. Tant que les réponses sont bonnes, la vitesse continue donc de monter.
       */
      function ajusterVitesse(juste) {
        if (!r.cleVitesse) return;
        r.duree = Math.round(Math.min(DUREE_MAX, Math.max(DUREE_MIN, r.duree * (juste ? PLUS_VITE : MOINS_VITE))) * 100) / 100;
        majInfo();
      }
      /** Fin de série : la vitesse atteinte est gardée pour ce réglage. */
      async function garderVitesse() {
        if (!r.cleVitesse || serie.index < 3) return '';
        await modifierReglages({ flashDurees: { ...(reglagesUtilisateur().flashDurees ?? {}), [r.cleVitesse]: r.duree } });
        return ` Vitesse atteinte : ${sec2(r.duree)} s par nombre ; la prochaine série repartira de là.`;
      }

      /** Après une erreur : on peut refaire LE MÊME calcul, à la même vitesse ou plus lentement. */
      function proposerReprise(rep) {
        etat = 'faux';
        const rejouer = (duree) => { reprises += 1; reprise = { duree }; defiler(); };
        remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` Vous avez répondu ${formaterNombre(rep)}. Ce n'est pas ça.`),
          h('div', { class: 'ligne' },
            h('button', { class: 'btn', onclick: () => rejouer(dureeCourante()) }, `Réessayer (${sec2(dureeCourante())} s par nombre)`),
            h('button', { class: 'btn', onclick: () => rejouer(Math.min(DUREE_MAX, Math.round(dureeCourante() * RALENTI * 100) / 100)) }, 'Réessayer plus lentement'),
            h('span', { class: 'discret' }, `Le même calcul, ${REPRISES_MAX - reprises} reprise${REPRISES_MAX - reprises > 1 ? 's' : ''} possible${REPRISES_MAX - reprises > 1 ? 's' : ''}. La première réponse reste comptée.`)));
        majBouton('Voir la réponse');
      }
      function montrerCorrige(juste, rep, enTete = null) {
        ecran.textContent = formaterNombre(question.resultat);
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        remplir(retour, enTete ?? h('div', {}, h('span', { class: 'grand-signe' }, juste ? '✓' : '✗'), juste ? ' Juste.' : rep === null ? ` Le résultat : ${formaterNombre(question.resultat)}.` : ` Vous avez répondu ${formaterNombre(rep)}.`),
          h('div', { class: 'discret' }, 'Les nombres :'), rendreEnonce(question, { compact: true, sousTotaux: !juste }));
        reprise = null;
        etat = 'corrige';
        majBouton(serie.index >= r.questions ? 'Voir le bilan' : 'Question suivante');
      }

      async function action() {
        if (etat === 'pret') { defiler(); return; }
        if (etat === 'reponse') {
          const rep = lireReponse(saisie.value);
          if (rep === null) return;
          const juste = rep === question.resultat;
          saisie.disabled = true;
          saisie.style.display = 'none';
          if (reprise) {
            // Reprise du même calcul : rien n'est recompté (la première réponse a déjà été notée).
            if (juste) montrerCorrige(true, rep, h('div', {}, h('span', { class: 'grand-signe' }, '✓'), ' Juste à la reprise.'));
            else if (reprises < REPRISES_MAX) { retour.className = 'retour erreur'; proposerReprise(rep); }
            else montrerCorrige(false, rep);
            return;
          }
          if (juste) serie.justes += 1;
          serie.index += 1;
          await noterReponse(juste);
          // 0.43 : un flash raté est gardé pour plus tard ; rejoué juste, il sort de la liste.
          if (question.rejeuId) { if (juste) await retirerFlashRate(question.rejeuId); }
          else if (!juste) await noterFlashRate({ type: question.type, lignes: question.lignes.map((l) => ({ op: l.op, n: l.n })), resultat: question.resultat, duree: dureeCourante(), chiffres: r.chiffres, nombres: question.lignes.length });
          pastilles.append(h('span', { class: `pastille-res ${juste ? 'ok' : 'ko'}` }, juste ? '✓' : '✗'));
          if (!r.gradeFlash) ajusterVitesse(juste);
          if (r.mode === 'instantane') {
            // L'instantané raccourcit à chaque réussite (jusqu'à 0,3 s), rallonge après une erreur (0.52 : 4 fois
            // plus qu'il ne raccourcit, équilibre vers 80 % de justes au lieu de 50 %).
            r.instantMs = Math.min(INSTANT_MAX, Math.max(INSTANT_MIN, r.instantMs + (juste ? -INSTANT_PAS / 4 : INSTANT_PAS)));
            modifierReglages({ instantaneMs: r.instantMs });
          }
          // Juste : le corrigé. Faux : d'abord la possibilité de refaire le même calcul (hors grade).
          if (juste || r.gradeFlash) montrerCorrige(juste, rep);
          else { retour.className = 'retour erreur'; ecran.textContent = '✗'; proposerReprise(rep); }
          return;
        }
        if (etat === 'faux') { montrerCorrige(false, null); return; }
        if (etat === 'corrige') {
          if (serie.index < r.questions) { defiler(); return; }
          etat = 'fin';
          await enregistrerSession({ module: 'anzan', mode: r.mode, reglages: r, total: serie.index, justes: serie.justes, dureeMs: performance.now() - serie.debut });
          ecran.textContent = `${serie.justes} / ${serie.index}`;
          retour.className = 'retour';
          if (r.gradeFlash) {
            const verdict = verdictFlash(serie.justes);
            const reussi = verdict === 'reussi';
            await proposerMeilleurScore(cleGradeFlash(r.gradeFlash), serie.justes, { reussi });
            const suivant = GRADES_FLASH[GRADES_FLASH.indexOf(r.gradeFlash) + 1];
            remplir(retour, reussi ? `${r.gradeFlash.nom} obtenu (${serie.justes} / ${QUESTIONS_GRADE_FLASH}). ${suivant ? `Le suivant : ${libelleGradeFlash(suivant)}.` : 'C\'est le plus haut grade.'}`
              : verdict === 'presque' ? `Presque (${serie.justes} / ${QUESTIONS_GRADE_FLASH}) : il en faut ${JUSTES_GRADE_FLASH}. Vous y êtes presque : repassez ce grade quand vous voulez.`
                : `Pas encore (${serie.justes} / ${QUESTIONS_GRADE_FLASH}) : il faut ${JUSTES_GRADE_FLASH} justes. Entraînez-vous en « Flash » à cette vitesse, puis retentez.`);
            if (reussi && suivant) reglages.grade = suivant.id;
            // 0.53 (audit des exercices 0.51) : deux tests de ce grade ratés de suite : l'entraînement au
            // grade, un peu plus lent que le test (110 %, puis 105 % une fois tenu à 8 sur 10), est proposé.
            const passes = progression().sessions.filter((x) => x.module === 'anzan' && x.mode === 'grade' && x.reglages?.gradeFlash?.id === r.gradeFlash.id);
            const rates = passes.length >= 2 && passes.slice(-2).every((x) => verdictFlash(x.justes) !== 'reussi');
            if (!reussi && rates) {
              const entr = progression().sessions.filter((x) => x.module === 'anzan' && x.reglages?.entrainementGrade === r.gradeFlash.id && x.total >= 10 && x.justes >= 8);
              const allure = entr.some((x) => x.reglages.allure <= 1.1) ? 1.05 : 1.1;
              retour.append(h('div', { class: 'ligne', style: 'margin-top:8px' }, `Deux tests ratés de suite : entraînez-vous d'abord à ${Math.round(allure * 100)} % du temps du grade (8 justes sur 10 pour passer à 105 %).`,
                h('button', { class: 'btn', onclick: () => { Object.assign(reglages, { mode: 'gradeEntr', gradeEntr: r.gradeFlash.id, allure, auto: false }); afficherReglages(); lancer(); } }, `S'entraîner à ${Math.round(allure * 100)} %`)));
            }
            afficherReglages();
            majBouton('Recommencer');
            return;
          }
          const conseil = serie.justes === serie.index
            ? (r.mode === 'image' ? (r.image > 0.2 ? 'Parfait : estompez l\'image d\'un cran.' : 'Parfait : passez au flash sans image.') : 'Parfait : ajoutez un nombre (puis, plus tard, réduisez le temps d\'affichage).')
            : serie.justes / serie.index < 0.7 ? 'Retirez un nombre à la chaîne, ou repassez par le flash avec image.' : 'Encore une série au même niveau.';
          const vitesse = await garderVitesse();
          remplir(retour, `Réussite ${formaterPourcent(serie.justes, serie.index)}. ${vitesse || conseil}`);
          majBouton('Nouvelle série');
          return;
        }
        if (etat === 'fin' && r.fileRejeu) {
          const f = flashRates().slice(0, 10);
          afficherReglages();
          if (f.length) lancer(f); else remplir(zone, h('p', { class: 'retour ok' }, 'Plus aucun flash à reprendre.'));
          return;
        }
        if (etat === 'fin') { serie.index = 0; serie.justes = 0; serie.debut = performance.now(); remplir(pastilles); defiler(); }
      }

      majBouton('Commencer');
      const sansRaccourcis = raccourcis({ Enter: () => { if (etat !== 'flash') action(); } });
      // 0.56 (audit visuel) : un seul « Commencer » : le flash part dès qu'on le lance (avant, un second
      // bouton « Commencer » attendait sous un écran vide).
      action();
      return () => { vivant = false; ecran.classList.remove('plein'); distraire(false); taire(); sansRaccourcis(); vue?.detruire(); };
    }

    afficherReglages();
    const sansRaccourcisAccueil = raccourcis({ Enter: () => { if (!nettoyerMode) lancer(); return !nettoyerMode ? undefined : false; } });
    if (params.auto) lancer();
    return () => { actif = false; nettoyerMode?.(); sansRaccourcisAccueil(); };
  },
};
