/**
 * Point d'entrée de l'interface : navigation entre les écrans.
 *
 * Chaque écran est un module qui exporte par défaut :
 *   { id, titre, monter(conteneur, app, params) }   — monter() renvoie une fonction de nettoyage.
 *   Option : badge() → nombre affiché en pastille dans le menu.
 * Pour ajouter un écran : créer le fichier dans modules/, l'ajouter à ECRANS, et une carte
 * dans modules/hubs.js pour qu'on puisse l'ouvrir.
 */

import { h, remplir } from './ui/dom.js';
import { leconsParEquivalence } from './core/examen.js';
import { progression, validerParEquivalence, chargerProgression, surSucces, surChangement, stockage, surStockage, versionNavigateur, rechargerDepuis, CLE_STOCKAGE, aujourdhui, sauvegardePerdue, copiesDuJour } from './core/progression.js';
import { ecranSecours } from './ui/secours.js';
import { VERSION_APPLI } from './core/version.js';
import { telechargerExport, telechargerTexte } from './ui/exporter.js';
import { pictogramme } from './ui/perles.js';
import { appliquerTheme } from './ui/theme.js';
import { notifier } from './ui/toast.js';
import seance, { etatSeance } from './modules/seance.js';
import revisions from './modules/revisions.js';
import lecons from './modules/lecons.js';
import lecture from './modules/lecture.js';
import libre from './modules/libre.js';
import planches from './modules/planches.js';
import drills from './modules/drills.js';
import rythme from './modules/rythme.js';
import quotidien from './modules/quotidien.js';
import muldiv from './modules/muldiv.js';
import anzan from './modules/anzan.js';
import dictee from './modules/dictee.js';
import defis from './modules/defis.js';
import epreuves from './modules/epreuves.js';
import progressionEcran from './modules/progression.js';
import jeux from './modules/jeux.js';
import examen from './modules/examen.js';
import lexique from './modules/lexique.js';
import bilan from './modules/bilan.js';
import erreurs from './modules/erreurs.js';
import verification from './modules/verification.js';
import minaoshi from './modules/minaoshi.js';
import denpyo from './modules/denpyo.js';
import grades from './modules/grades.js';
import reglagesEcran from './modules/reglages.js';
import positionnement from './modules/positionnement.js';
import marches from './modules/marches.js';
import circuit from './modules/circuit.js';
import { apprendre, entrainer, mesurer, SECTION_DE } from './modules/hubs.js';

/**
 * Menu à 5 entrées. Apprendre, S'entraîner et Se mesurer ouvrent une page de cartes (hubs.js) ;
 * les autres écrans existent toujours (on y va par les cartes, la séance, ou un lien).
 */
const MENU = [
  { ecran: seance, nom: 'Aujourd\'hui', court: 'Jour', picto: 'aujourdhui' },
  { ecran: apprendre, nom: 'Apprendre', court: 'Leçons', picto: 'apprendre' }, // « Apprendre » ne tient pas sur un téléphone
  { ecran: entrainer, nom: 'S\'entraîner', court: 'Entraîner', picto: 'entrainer' },
  { ecran: mesurer, nom: 'Se mesurer', court: 'Mesurer', picto: 'mesurer' },
  { ecran: progressionEcran, nom: 'Progression', court: 'Progrès', picto: 'progression' },
  // En bas de la barre latérale ; sixième onglet « Plus » sur téléphone.
  { ecran: reglagesEcran, nom: 'Réglages', court: 'Plus', picto: 'reglages' },
];
const ECRANS = [seance, apprendre, entrainer, mesurer, progressionEcran, revisions, lecons, lecture, libre, planches, drills, rythme, jeux,
  quotidien, muldiv, anzan, dictee, defis, examen, epreuves, lexique, bilan, erreurs, verification, minaoshi, denpyo, grades, reglagesEcran, positionnement, marches, circuit];
/** Entrée du menu à surligner pour un écran. */
const entreeDe = (id) => (MENU.some((m) => m.ecran.id === id) ? id : SECTION_DE[id] ?? (id === 'bilan' ? 'progression' : 'seance'));

const nav = document.getElementById('navigation');
const zone = document.getElementById('ecran');
let nettoyage = null;

export const app = {
  ecrans: ECRANS,
  /** Affiche l'écran demandé (params : options propres à l'écran, ex. { sousPalier: 'p3-1' }). */
  aller(id, params = {}) {
    const ecran = ECRANS.find((e) => e.id === id) ?? seance;
    nettoyage?.();
    remplir(zone);
    zone.className = 'contenu'; // 0.56 : « en-exercice » (posé par un module) ne survit pas à l'écran
    zone.parentElement.scrollTop = 0; // la zone défilante est <main>, autour du contenu centré
    nettoyage = ecran.monter(zone, app, params) ?? null;
    replierReglages(zone);
    ecranCourant = ecran.id;
    // 0.56 (audit visuel) : une étape de la séance du jour reste DANS la séance : « Aujourd'hui » reste
    // actif dans le menu, et le fil dit « Aujourd'hui › Séance du jour · étape 3 / 7 : … ».
    const etape = etapeSeance(ecran.id);
    majFil(ecran, params, etape);
    majBarreSeance();
    const entree = etape ? 'seance' : entreeDe(ecran.id);
    for (const b of nav.querySelectorAll('button[data-id]')) b.classList.toggle('actif', b.dataset.id === entree);
    // Section courante (codes couleur du thème « signalétique »).
    document.body.dataset.section = entree;
    app.majBadges();
  },
  /** Met à jour les pastilles du menu (ex. révisions dues, sur « Aujourd'hui »). */
  majBadges() {
    for (const m of MENU) {
      const pastille = nav.querySelector(`button[data-id="${m.ecran.id}"] .pastille`);
      if (!pastille) continue;
      const n = m.ecran.badge?.() ?? 0;
      pastille.textContent = n || '';
      pastille.style.display = n ? '' : 'none';
    }
  },
};

function construireNavigation() {
  nav.append(h('div', { class: 'titre-app' }, 'Soroban'));
  for (const m of MENU) {
    if (m.ecran === progressionEcran) nav.append(h('hr', { class: 'separateur-menu' }));
    nav.append(h('button', { 'data-id': m.ecran.id, class: 'entree-menu', title: m.nom, onclick: () => app.aller(m.ecran.id) },
      h('span', { class: 'icone-menu' }, pictogramme(m.picto)), h('span', { class: 'nom-menu' }, h('span', { class: 'nom-long' }, m.nom), h('span', { class: 'nom-court' }, m.court)), h('span', { class: 'pastille', style: 'display:none' })));
  }
  // Le numéro de version, sous Réglages (le thème se règle dans Réglages).
  nav.append(h('div', { class: 'version-appli' }, `Version ${VERSION_APPLI}${versionNavigateur ? ' · navigateur' : ''}`));
}

/**
 * Fil d'Ariane, toujours au même endroit en haut : « Section › Activité », chaque niveau cliquable
 * (l'activité ramène à son écran d'accueil). Absent sur les 5 pages du menu.
 */
const fil = h('nav', { class: 'fil-ariane', 'aria-label': 'Vous êtes ici', hidden: true });
zone.before(fil);
function majFil(ecran, params, etape = null) {
  if (etape) {
    fil.hidden = false;
    remplir(fil, h('button', { class: 'lien', onclick: () => app.aller('seance') }, 'Aujourd\'hui'), h('span', { class: 'separateur', 'aria-hidden': 'true' }, '›'),
      h('span', { class: 'etape-fil' }, `Séance du jour · étape ${etape.numero} / ${etape.total} : ${etape.titre}`));
    return;
  }
  const section = MENU.find((m) => m.ecran.id === entreeDe(ecran.id));
  if (!section || section.ecran === ecran) { fil.hidden = true; return; }
  fil.hidden = false;
  const parent = ecran.parent ? ECRANS.find((e) => e.id === ecran.parent) : null;
  remplir(fil,
    h('button', { class: 'lien', onclick: () => app.aller(section.ecran.id) }, section.nom),
    h('span', { class: 'separateur', 'aria-hidden': 'true' }, '›'),
    ...(parent ? [h('button', { class: 'lien', onclick: () => app.aller(parent.id) }, parent.titre), h('span', { class: 'separateur', 'aria-hidden': 'true' }, '›')] : []),
    h('button', { class: 'lien', onclick: () => app.aller(ecran.id, ecran.paramsRetour?.(params) ?? (params.voir || params.jeu ? { voir: params.voir ?? params.jeu } : {})) }, ecran.titreDe?.(params) ?? ecran.titre));
}

/**
 * Barre de séance : pendant une séance, sur tous les autres écrans, l'étape suivante à un clic.
 * La séance s'enchaîne sans repasser par « Aujourd'hui ».
 */
const barreSeance = h('div', { class: 'barre-seance', hidden: true });
zone.before(barreSeance);
let ecranCourant = null;
/** L'écran ouvert est-il l'étape en cours de la séance du jour ? { numero, total, titre } ou null. */
function etapeSeance(id) {
  let e = null;
  try { e = id !== 'seance' ? etatSeance() : null; } catch (err) { console.error('Séance :', err); }
  if (!e?.prochaine || e.prochaine.aller[0] !== id) return null;
  return { numero: Math.min(e.total, e.faits + 1), total: e.total, titre: e.prochaine.titre };
}
function majBarreSeance() {
  // 0.40 : la barre de séance ne doit jamais empêcher un écran de s'afficher.
  let e = null;
  try { e = ecranCourant && ecranCourant !== 'seance' ? etatSeance() : null; } catch (err) { console.error('Barre de séance :', err); }
  barreSeance.hidden = !e;
  if (!e) return;
  // On est déjà sur l'étape à faire : on l'indique, et on propose la suivante.
  const ici = e.prochaine && e.prochaine.aller[0] === ecranCourant;
  const suivante = ici ? e.ensuite : e.prochaine;
  // 0.56 (audit visuel) : une ligne fine, la séance en cases à remplir, plus un cadre de 56 px.
  remplir(barreSeance,
    h('span', { class: 'progres-seance', 'aria-label': `Séance du jour : ${e.faits} sur ${e.total} faits` },
      h('strong', {}, 'Séance'), h('span', { class: 'cases-seance', 'aria-hidden': 'true' }, Array.from({ length: e.total }, (_, k) => h('span', { class: k < e.faits ? 'fait' : k === e.faits && ici ? 'en-cours' : '' }))),
      ` ${e.faits} / ${e.total}`, ici ? h('span', { class: 'discret' }, ` · ${e.prochaine.titre}`) : ''),
    suivante
      ? h('button', { class: 'btn', onclick: () => app.aller(...suivante.aller) }, `${ici ? 'Ensuite' : 'Suivant'} : ${suivante.titre} →`)
      : ici ? h('button', { class: 'btn', onclick: () => app.aller('seance') }, 'Voir le plan')
        : h('button', { class: 'btn principal', onclick: () => app.aller('seance') }, 'Essentiel terminé : voir le bilan →'));
}
let attenteBarre = null;
surChangement(() => { clearTimeout(attenteBarre); attenteBarre = setTimeout(majBarreSeance, 300); });

/**
 * Bandeau d'alerte du stockage, en haut de la zone principale : il reste affiché tant que le
 * problème dure (un enregistrement raté ne doit jamais passer inaperçu).
 */
const bandeau = h('div', { class: 'bandeau-stockage', role: 'alert', hidden: true });
zone.before(bandeau);
function majBandeau(e) {
  const exporter = h('button', { class: 'btn', onclick: () => telechargerExport() }, 'Exporter maintenant');
  const fermer = h('button', { class: 'btn', onclick: () => { bandeau.hidden = true; } }, 'Compris');
  const textes = {
    indisponible: ['Ce navigateur bloque l\'enregistrement : votre progression ne sera PAS conservée. Autorisez les données de site (cookies) pour cette page, ou utilisez l\'application Windows.', null],
    echec: [`Attention : le dernier enregistrement a échoué${e.message ? ` (${e.message})` : ''}. Vos derniers résultats ne sont peut-être pas sauvegardés : exportez-les.`, exporter],
    'lecture-seule': ['Mode sans enregistrement : votre progression vient d\'une version plus récente de Soroban, cette copie n\'écrit rien. Ouvrez la version la plus récente.', null],
    'ancienne-copie': [`Vous ouvrez une ancienne copie de Soroban (version ${VERSION_APPLI}) alors que votre progression a déjà servi avec la version ${e.appli}. Rien n'est perdu, mais ouvrez de préférence la version la plus récente.`, fermer],
  };
  const t = textes[e.etat];
  bandeau.hidden = !t;
  if (t) remplir(bandeau, h('span', {}, t[0]), t[1]);
}
surStockage(majBandeau);

/**
 * Sauvegarde faite par une version PLUS RÉCENTE de l'application : on n'écrit rien, et on le dit.
 * L'utilisateur peut exporter ces données ou continuer sans enregistrer.
 */
function ecranLectureSeule(brut) {
  remplir(zone,
    h('h1', {}, 'Ouvrez la version la plus récente'),
    h('div', { class: 'carte avis' },
      h('p', {}, h('strong', {}, 'Votre progression a été enregistrée par une version plus récente de Soroban.')),
      h('p', {}, `Cette copie (version ${VERSION_APPLI}) ne sait pas la lire. Pour ne rien abîmer, elle n'enregistrera rien. Ouvrez la version la plus récente (la page des téléchargements garde toujours la dernière), et supprimez les anciennes copies.`),
      h('div', { class: 'ligne' },
        h('button', { class: 'btn principal', onclick: () => telechargerTexte(JSON.stringify(brut, null, 2), `soroban-sauvegarde-${aujourdhui()}.json`) }, 'Exporter cette progression (fichier)'),
        h('button', { class: 'btn', onclick: () => { construireNavigation(); app.aller('seance'); } }, 'Continuer sans enregistrer'))));
}

/** Version navigateur : un autre onglet a enregistré → on reprend ses données (sinon on les écraserait). */
function surveillerOnglets() {
  window.addEventListener('storage', (e) => {
    if (e.key !== CLE_STOCKAGE || e.newValue === null) return;
    if (!rechargerDepuis(e.newValue)) return;
    notifier('Soroban est ouvert dans un autre onglet', 'Ses résultats ont été repris ici. Pour éviter les mélanges, gardez un seul onglet ouvert.', 9000);
  });
}

/** Version navigateur : prévenir avant de fermer ou d'actualiser la page pendant un exercice. */
function prevenirAvantDeQuitter() {
  window.addEventListener('beforeunload', (e) => {
    if (!zone.querySelector('[data-en-cours]')) return;
    e.preventDefault();
    e.returnValue = '';
  });
}

/**
 * Une seule action principale visible : pendant un exercice (série, feuille, drill, marathon,
 * lièvre…), les réglages de l'écran sont repliés derrière un bouton « Réglages ».
 */
function replierReglages(zoneEcran) {
  for (const r of zoneEcran.querySelectorAll(':scope > .reglages')) {
    if (r.previousElementSibling?.classList.contains('bouton-reglages')) continue;
    r.before(h('button', { class: 'bouton-reglages', 'aria-expanded': 'false', onclick: (e) => {
      const ouvert = r.classList.toggle('ouvert');
      e.currentTarget.setAttribute('aria-expanded', String(ouvert));
    } }, 'Réglages'));
  }
}

// Navigation demandée par un composant sans accès à l'app (ex. « 5 colonnes sur ce geste »).
document.addEventListener('soroban:aller', (e) => app.aller(...e.detail));

await chargerProgression();
// Un kyū réussi vaut un test de niveau : ses leçons sont validées (au lancement, pour les grades
// déjà obtenus, puis dès qu'un nouveau grade est réussi).
const appliquerEquivalences = () => { const ids = leconsParEquivalence(progression()); return ids.length ? validerParEquivalence(ids) : null; };
await appliquerEquivalences();
surChangement(() => { appliquerEquivalences(); });
appliquerTheme();
surSucces((s) => notifier(`Succès : ${s.nom}`, s.description));
majBandeau(stockage());
if (versionNavigateur) { surveillerOnglets(); prevenirAvantDeQuitter(); }
// 0.64 (audit 0.62) : fermer l'application au milieu d'une série : ce qui est fait est enregistré.
window.addEventListener('pagehide', () => { const n = nettoyage; nettoyage = null; n?.(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
if (stockage().etat === 'lecture-seule') ecranLectureSeule(stockage().brut);
else {
  construireNavigation();
  const secours = async (erreur = null) => ecranSecours(zone, { erreur, copies: await copiesDuJour(), continuer: () => app.aller('seance') });
  if (sauvegardePerdue()) await secours();
  else {
    try { app.aller('seance'); } catch (e) { console.error(e); await secours(e); }
  }
}
