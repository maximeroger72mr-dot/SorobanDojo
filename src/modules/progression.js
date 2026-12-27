/**
 * Progression : grade, régularité, carte de maîtrise des gestes, succès, puis le détail
 * (leçons, gestes, modules, jours).
 */

import { CRITERE_TEST } from '../core/testTables.js';
import { libelleGrade } from '../core/examen.js';
import { h, formaterDuree, formaterPourcent, remplir } from '../ui/dom.js';
import {
  statistiques, progression, aujourdhui, SEUIL_DIFFICULTE, evaluerMotif, evaluerPalier, reinitialiserGestes,
} from '../core/progression.js';
import { NIVEAUX, formaterVitesse, cpm, detteEffective } from '../core/maitrise.js';
import { SOUS_PALIERS, familleLecon } from '../core/curriculum.js';
import { TOUS_LES_MOTIFS, nomMotif, gesteMotif, exempleMotif } from '../core/motifs.js';
import { minutesParJour, serieJours, semainesTenues, JOURS_SEMAINE_TENUE } from '../core/regularite.js';
import { grade, compteurs, MESURES_FIABLES } from '../core/parcours.js';
import { SUCCES, prochainsSucces } from '../core/succes.js';
import { badgeNiveau } from '../ui/niveau.js';
import { calendrier, courbeVitesse, barresSemaines, courbeSimple, COULEUR_NIVEAU, ENCRE_NIVEAU } from '../ui/graphiques.js';
import { carteMaitrise } from '../ui/carteMaitrise.js';
import { estimerCouts, NOMS_COUT } from '../core/coutGestes.js';
import { ouvrirDialogue, ouvrirDemo } from '../ui/panneauDemo.js';
import { prochainSousPalier } from './lecons.js';
import { meilleurPrekyu } from '../core/examen.js';
import { revisionsDues, gestesAnzanFaibles, CAUSES } from '../core/progression.js';
import { estimer, gestesFragiles } from '../core/justesse.js';
import { sansVitesse } from '../core/curriculum.js';
import { volumeAuFormat } from '../core/formatKyu.js';

/**
 * « Où j'en suis » : une phrase de synthèse, puis à quoi sert chaque indicateur.
 * Ce qui mesure vraiment la progression : les leçons validées et le grade.
 */
function ouJenSuis(app, d) {
  const n = compteurs(d);
  const prochain = prochainSousPalier();
  const prep = meilleurPrekyu(d);
  const g = grade(d);
  const dues = revisionsDues().length;
  const indicateurs = [
    ['Leçons validées', 'LE fil du parcours : chaque leçon se valide par un mini-test (justesse et vitesse).'],
    ['Grade', '20e au 11e kyū : jalons propres à l\'application, par le passage de kyū. 10e au 1er kyū : obtenus quand les DEUX épreuves sont réussies, Nisshō et Zenkoren.'],
    ['Niveau d\'un geste', 'À découvrir, puis bronze → platine : la justesse ET la vitesse sur un geste précis (carte de maîtrise). Sert à choisir quoi retravailler.'],
    ['Boîte de révision (1 à 6)', 'Combien de temps une leçon validée tient sans être revue. Sert à planifier les révisions.'],
    ['Médailles des drills, étoiles, records', 'Votre vitesse sur des exercices précis : pour le plaisir de progresser, sans effet sur le parcours.'],
    ['Série de jours', 'Votre régularité : quelques minutes chaque jour valent mieux qu\'une longue séance par semaine.'],
  ];
  return h('div', { class: 'carte' },
    h('p', { class: 'ou-jen-suis' },
      'Parcours : ', h('strong', {}, `${n.leconsValidees} / ${n.leconsTotal}`), ' leçons validées',
      prochain ? [' · étape « ', prochain.palier.titre, ' », prochaine leçon « ', prochain.titre, ' »'] : ' · parcours terminé', '. ',
      'Grade : ', h('strong', {}, g.obtenu ? g.obtenu.nom : prep ? prep.nom : 'aucun'), g.prochain ? ` (prochain officiel : ${g.prochain.nom})` : '', '. ',
      `Gestes acquis : ${n.gestesAcquis} / ${n.gestesTotal}.`,
      dues ? ` ${dues} révision${dues > 1 ? 's' : ''} à faire aujourd'hui.` : ''),
    h('details', {}, h('summary', {}, 'Que veulent dire tous ces indicateurs ?'),
      h('table', { class: 'grille-niveaux' }, indicateurs.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))),
      h('p', {}, h('button', { class: 'lien', onclick: () => app.aller('lexique') }, 'Tous les mots dans le lexique →'))));
}

const NOMS_MODULES = {
  lecture: 'Lecture des nombres', lecons: 'Leçons guidées', revisions: 'Révisions', planches: 'Planches', drills: 'Drills',
  muldiv: 'Multiplication et division', anzan: 'Flash anzan', defis: 'Défis chrono', epreuves: 'Épreuves officielles', dictee: 'Dictée (yomiage)',
  rythme: 'Rythme et endurance', quotidien: 'Au quotidien', jeux: 'Jeux', examen: 'Passage de kyū',
  erreurs: 'À revoir', verification: 'Vérification de vitesse', positionnement: 'Test de niveau',
};

/**
 * Les deux vitesses d'un geste : « en situation » (moyenne des colonnes où il apparaît, celle qui
 * fait le niveau) et « isolé » (colonnes où ses voisins sont de sa famille), fiable dès 15 colonnes.
 */
function vitesses(f, ev) {
  const iso = f?.isole ?? [];
  if (!iso.length || ev.temps === null) return null;
  const t = iso.slice(-20).sort((a, b) => a - b)[Math.floor(Math.min(20, iso.length) / 2)];
  return h('p', {}, `En situation : ${formaterVitesse(ev.temps)} · mesuré seul : ${formaterVitesse(t)}`,
    iso.length < MESURES_FIABLES ? h('span', { class: 'discret' }, ` (mesure en cours : ${iso.length} / ${MESURES_FIABLES} colonnes)`) : '');
}

/** Fenêtre de détail d'un geste : niveau, courbe de vitesse, démonstration, planche dédiée. */
function detailGeste(app, cle) {
  const f = progression().motifs[cle];
  const ev = evaluerMotif(cle);
  ouvrirDialogue(nomMotif(cle), gesteMotif(cle), (corps) => {
    corps.append(
      h('p', {}, badgeNiveau(ev), ` ${f ? `${f.essais} essais · ${f.erreurs} erreur${f.erreurs > 1 ? 's' : ''} avérée${f.erreurs > 1 ? 's' : ''}` : 'pas encore pratiqué'}${ev.manque.length && ev.prochain ? ` · pour « ${ev.prochain.nom} » : ${ev.manque.join(', ')}` : ''}`),
      vitesses(f, ev),
      courbeVitesse(f?.hist ?? []),
      h('div', { class: 'ligne', style: 'margin-top:10px' },
        h('button', { class: 'btn', onclick: () => ouvrirDemo({ titre: nomMotif(cle), texte: gesteMotif(cle), demo: exempleMotif(cle) }) }, 'Voir le geste'),
        h('button', { class: 'btn principal', onclick: (e) => { e.target.closest('dialog').close(); app.aller('planches', { cible: cle, auto: true }); } }, 'Planche de ce geste')),
      // Les autres façons de travailler CE geste : volume (marathon), rythme (lièvre).
      h('div', { class: 'ligne', style: 'margin-top:8px' },
        h('button', { class: 'btn', onclick: (e) => { e.target.closest('dialog').close(); app.aller('rythme', { jeu: 'marathon', cibles: [cle], lignes: 40, auto: true }); } }, 'Marathon de ce geste (40 lignes)'),
        h('button', { class: 'btn', onclick: (e) => { e.target.closest('dialog').close(); app.aller('rythme', { jeu: 'lievre', cibles: [cle], chiffres: 1, auto: true }); } }, 'Lièvre sur ce geste')));
  });
}

/** 0.64 : décompte des causes d'erreur dites par l'élève (les 200 dernières). */
function causesErreurs(d) {
  const l = d.causes ?? [];
  if (l.length < 5) return null;
  const n = Object.entries(CAUSES).map(([cle, nom]) => ({ nom, k: l.filter((x) => x.cause === cle).length })).filter((x) => x.k).sort((a, b) => b.k - a.k);
  return h('p', {}, h('strong', {}, 'D\'où viennent vos erreurs (vos réponses) : '), n.map((x) => `${x.nom} ${Math.round((100 * x.k) / l.length)} %`).join(' · '), `, sur ${l.length} erreurs.`);
}

/** Carte de maîtrise (consultation) avec les cascades et le décompte des gestes acquis. */
function carte(app) {
  const d = progression();
  const cascades = h('div', { class: 'ligne', style: 'margin-top:6px' }, 'Cascades :', ['cascade+', 'cascade-'].map((cle) => {
    const ev = evaluerMotif(cle);
    const pratique = !!d.motifs[cle];
    return h('button', { class: 'btn', style: pratique ? `background:${COULEUR_NIVEAU[ev.niveau.id]};color:${ENCRE_NIVEAU[ev.niveau.id]}` : '', onclick: () => detailGeste(app, cle) }, nomMotif(cle));
  }));
  const acquis = compteurs(d).gestesAcquis;
  // 0.50 : ce que coûte chaque famille de gestes (estimé sur les colonnes justes, voir core/coutGestes.js).
  const couts = estimerCouts(d.colonnesTemps ?? []);
  const nf = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ligneCouts = couts ? h('p', { class: 'discret' }, h('strong', {}, 'Ce que coûte chaque famille : '),
    `un chiffre en geste direct ≈ ${nf(couts.parChiffre)} s ; ${Object.entries(couts.surcouts).filter(([, x]) => x != null).map(([f, x]) => `${NOMS_COUT[f]} + ${nf(x)} s`).join(', ') || 'pas encore assez d\'amis mesurés'}. `,
    `Estimé sur vos ${couts.colonnes} dernières colonnes justes. La médaille d'un geste, elle, mesure les colonnes où il est le geste le plus dur.`) : null;
  return h('div', {},
    h('p', { class: 'discret' }, `${acquis} geste${acquis > 1 ? 's' : ''} acquis sur ${TOUS_LES_MOTIFS.length}. Cliquez une case pour voir sa courbe de vitesse, le geste animé, ou le travailler : planche, marathon ou lièvre.`),
    carteMaitrise({ surClic: (cle) => detailGeste(app, cle) }), cascades, ligneCouts);
}

/** Volume au format du kyū visé, semaine par semaine (les 6 dernières). */
function tableVolumeFormat(d) {
  const v = volumeAuFormat(d, aujourdhui());
  const total = v.semaines.reduce((t, x) => t + x.colonnes + x.operations, 0);
  return h('div', { class: 'carte', style: 'margin-top:12px' },
    h('strong', {}, `Au format du ${v.grade.nom}`), h('span', { class: 'discret' }, ` (colonnes de ${v.chiffres} chiffres sur ${v.lignes} lignes, × et ÷ au format du kyū), par semaine :`),
    total ? h('table', {}, h('tr', {}, h('th', {}, h('span', { class: 'lecteur' }, 'Semaine')), v.semaines.map((x) => h('th', {}, x.semaine.split('-')[1]))),
      h('tr', {}, h('td', {}, 'Colonnes'), v.semaines.map((x) => h('td', {}, x.colonnes || '·'))),
      h('tr', {}, h('td', {}, '× et ÷'), v.semaines.map((x) => h('td', {}, x.operations || '·'))))
      : h('p', { class: 'discret' }, 'Rien encore à ce format : les planches proposées par la séance y sont presque toutes.'));
}

/** Courbes de l'anzan : longueur de chaîne tenue et vitesse d'affichage (meilleure série réussie du jour). */
export function seriesAnzan(d) {
  const parJour = {};
  for (const x of d.sessions) {
    const r = x.reglages ?? {};
    if (x.module !== 'anzan' || !['flash', 'image', 'tapis'].includes(x.mode) || !(x.total >= 3) || x.justes / x.total < 0.8 || !r.termes) continue;
    const j = (parJour[x.date] ??= { chaine: 0, vitesse: 0 });
    j.chaine = Math.max(j.chaine, r.termes * (r.chiffres ?? 1));
    if (r.duree) j.vitesse = Math.max(j.vitesse, 60 / r.duree);
  }
  return Object.entries(parJour).sort(([a], [b]) => a.localeCompare(b)).slice(-30)
    .map(([date, v]) => ({ etiquette: new Date(`${date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), ...v }));
}
function courbesAnzan(d) {
  const j = seriesAnzan(d);
  const faibles = gestesAnzanFaibles(d);
  const ligneFaibles = faibles.length ? h('p', {}, h('strong', {}, 'En anzan, ce qui lâche : '),
    faibles.map((x) => `${nomMotif(x.cle)} (${Math.round(x.taux * 100)} % de colonnes fausses)`).join(' · '),
    h('span', { class: 'discret' }, ` ; en moyenne ${Math.round(faibles[0].moyenne * 100)} %. Une colonne fausse ne dit pas quel geste a lâché : c'est la répétition qui le désigne.`)) : null;
  if (!j.length) return ligneFaibles;
  return h('div', {}, ligneFaibles, h('div', { class: 'deux-courbes' },
    courbeSimple(j.map((x) => ({ etiquette: x.etiquette, v: x.chaine })), 'Chaîne tenue (nombres × chiffres) : plus haut = plus long', 'chiffres de tête'),
    courbeSimple(j.filter((x) => x.vitesse).map((x) => ({ etiquette: x.etiquette, v: x.vitesse })), 'Vitesse d\'affichage (nombres par minute) : plus haut = plus rapide', 'nombres par minute')));
}

/** La sauvegarde et l'apparence sont dans Réglages : un rappel en bas de page. */
const lienReglages = (app) => h('p', { class: 'discret', style: 'margin-top:28px' }, 'Sauvegarde, apparence et aide : ',
  h('button', { class: 'lien', onclick: () => app.aller('reglages') }, 'Réglages'), '. Déjà pratiqué ailleurs ? ',
  h('button', { class: 'lien', onclick: () => app.aller('positionnement') }, 'Tester mon niveau'), '.');

export default {
  id: 'progression',
  titre: 'Progression',
  monter(el, app) {
    const d = progression();
    const { parModule, parJour } = statistiques();
    const g = grade(d);
    const serie = serieJours([...new Set(d.sessions.map((s) => s.date))], aujourdhui());
    const tenues = semainesTenues([...new Set(d.sessions.map((s) => s.date))], aujourdhui());
    el.append(h('h1', {}, 'Progression'), h('h2', { style: 'margin-top:0' }, 'Où j\'en suis'), ouJenSuis(app, d),
      h('p', {}, h('button', { class: 'btn', onclick: () => app.aller('bilan') }, 'Bilan imprimable (pour un club ou un professeur)')));

    // Grade et régularité
    el.append(h('div', { class: 'tuiles' },
      h('div', { class: 'tuile' }, h('div', { class: 'tuile-titre' }, 'Grade'),
        h('div', { class: 'tuile-valeur' }, libelleGrade(d).valeur),
        h('div', { class: 'discret' }, libelleGrade(d).detail),
        !g.pret && g.prochain && g.manquantes.length ? h('div', { class: 'discret' }, `À valider : ${g.manquantes.slice(0, 3).map((s) => s.titre).join(', ')}${g.manquantes.length > 3 ? ` et ${g.manquantes.length - 3} autres` : ''}.`) : null),
      h('div', { class: 'tuile' }, h('div', { class: 'tuile-titre' }, 'Régularité'),
        h('div', { class: 'tuile-valeur' }, `${tenues.semaines} semaine${tenues.semaines > 1 ? 's' : ''} tenue${tenues.semaines > 1 ? 's' : ''}`),
        h('div', { class: 'discret' }, `Une semaine est tenue avec ${JOURS_SEMAINE_TENUE} jours sur 7 (cette semaine : ${tenues.cetteSemaine}${tenues.tenueCetteSemaine ? ' ✓' : tenues.encorePossible ? ', encore possible' : ''}). Série de jours : ${serie.jours}${d.stats?.meilleureSerie ? ` (record ${Math.max(d.stats.meilleureSerie, serie.jours)})` : ''}.`))));
    // Régularité : calendrier des minutes, ou volume brut par semaine (exercices, chiffres calculés).
    const zoneRegularite = h('div', {});
    const exercicesParJour = {};
    for (const s of d.sessions) exercicesParJour[s.date] = (exercicesParJour[s.date] ?? 0) + (s.total ?? 0);
    const vues = {
      minutes: () => calendrier(minutesParJour(d.sessions), aujourdhui()),
      exercices: () => barresSemaines(exercicesParJour, aujourdhui(), 'exercices'),
      chiffres: () => [barresSemaines(d.volume ?? {}, aujourdhui(), 'chiffres calculés'),
        h('p', { class: 'discret' }, 'Les chiffres calculés sont comptés depuis la version 0.20 (avant, seul le nombre d\'exercices est connu).')],
    };
    const bascule = h('div', { class: 'segments' }, [['minutes', 'Minutes par jour'], ['exercices', 'Exercices par semaine'], ['chiffres', 'Chiffres par semaine']].map(([v, t]) =>
      h('button', { class: v === 'minutes' ? 'actif' : '', onclick: (e) => { [...bascule.children].forEach((b) => b.classList.toggle('actif', b === e.currentTarget)); remplir(zoneRegularite, vues[v]()); } }, t)));
    remplir(zoneRegularite, vues.minutes());
    el.append(h('h2', {}, 'Régularité et volume'), bascule, zoneRegularite, tableVolumeFormat(d));

    // Carte de maîtrise
    el.append(h('h2', {}, 'Carte de maîtrise des gestes'), carte(app));

    // Anzan : la chaîne tenue et la vitesse d'affichage, jour par jour.
    const courbes = courbesAnzan(d);
    if (courbes) el.append(h('h2', {}, 'Anzan'), h('p', { class: 'discret' }, 'Chaque jour, la meilleure série réussie (au moins 80 % de justes) en flash : combien de nombres vous tenez de tête, et à quelle vitesse ils défilent.'), courbes);

    // 0.57 : tests des tables, l'un après l'autre (justes et rapides sur 36, faux, lents).
    const tests = d.testTables?.historique ?? [];
    if (tests.length) {
      const etape = { hebdo: 'chaque semaine', mois: 'contrôle à un mois', arrete: 'suivi arrêté (les tables sont en place)' }[d.testTables.etape] ?? '';
      const nom = (c) => c.replace('x', ' × ');
      el.append(h('h2', {}, 'Tables'),
        h('p', { class: 'discret' }, `Test des 36 produits de base : réussi avec ${CRITERE_TEST}. Rythme : ${etape}.`),
        h('table', { class: 'tableau tests-tables' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Justes et rapides'), h('th', {}, 'Faux'), h('th', {}, 'Lents'), h('th', {}, ''))),
          h('tbody', {}, [...tests].reverse().map((t) => h('tr', {},
            h('td', {}, new Date(t.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })),
            h('td', {}, `${t.rapides ?? t.justes - t.lents} / ${t.total}`),
            h('td', { title: (t.rates ?? []).map(nom).join(', ') }, String(t.total - t.justes)),
            h('td', { title: (t.lentsListe ?? []).map(nom).join(', ') }, String(t.lents)),
            h('td', { class: t.reussi ? 'ok' : 'discret' }, t.reussi ? 'réussi' : 'pas encore'))))));
    }

    // Succès
    const obtenus = Object.keys(d.succes ?? {});
    const prochains = prochainsSucces(obtenus);
    el.append(h('h2', {}, `Succès (${obtenus.length} / ${SUCCES.length})`),
      h('div', { class: 'grille-succes' },
        SUCCES.filter((s) => obtenus.includes(s.id)).map((s) => h('div', { class: 'succes obtenu', title: s.description },
          h('strong', {}, s.nom), h('div', { class: 'discret' }, `${s.theme} · ${new Date(`${d.succes[s.id]}T12:00`).toLocaleDateString('fr-FR')}`)))),
      h('h3', {}, 'Prochains succès à votre portée'),
      h('div', { class: 'grille-succes' }, prochains.map((s) => h('div', { class: 'succes' }, h('strong', {}, s.nom), h('div', { class: 'discret' }, `${s.theme} · ${s.description}`)))));

    if (Object.keys(parModule).length === 0) {
      el.append(h('p', { class: 'discret' }, 'Vos résultats détaillés apparaîtront ici après vos premières séries.'), lienReglages(app));
      return;
    }

    // Leçons
    const evolution = (hist = []) => {
      const t = hist.filter((x) => x.ok).map((x) => x.t);
      if (t.length < 20) return '—';
      const med = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
      const pct = Math.round((1 - med(t.slice(-10)) / med(t.slice(0, 10))) * 100);
      return pct >= 0 ? `${pct} % plus rapide` : `${-pct} % plus lent`;
    };
    const nb = compteurs(d);
    const anzan = SOUS_PALIERS.filter((sp) => sp.mental && sp.type !== 'theorie');
    const anzanValides = anzan.filter((sp) => d.paliers[sp.id]?.valide).length;
    el.append(h('h2', {}, 'Leçons'),
      h('p', {}, `Parcours : ${nb.leconsValidees} leçon${nb.leconsValidees > 1 ? 's' : ''} validée${nb.leconsValidees > 1 ? 's' : ''} sur ${nb.leconsTotal} ; piste anzan : ${anzanValides} sur ${anzan.length}.`),
      h('table', {}, h('tr', {}, ['Leçon', 'Exercices', 'Réussite récente', 'Cadence', 'Évolution', 'Niveau', 'État'].map((x) => h('th', {}, x))),
        SOUS_PALIERS.filter((sp) => d.paliers[sp.id]).map((sp) => {
          const e = d.paliers[sp.id];
          // Leçon à lire (leçon 0, cours d'anzan) : ni compteur ni niveau, seulement « Compris ».
          if (sp.type === 'theorie') return h('tr', {}, h('td', {}, sp.titre), h('td', { colspan: 5, class: 'discret' }, sp.quiz ? 'leçon à lire, validée par son quiz' : 'leçon à lire'), h('td', {}, e.valide ? 'compris' : 'à lire'));
          const ev = evaluerPalier(sp.id, familleLecon(sp));
          return h('tr', {}, h('td', {}, sp.titre), h('td', {}, `${e.reps} / ${sp.repetitions}`),
            h('td', {}, ev.essais ? `${Math.round(ev.reussite * 100)} %` : formaterPourcent(e.justes, e.reps)),
            // 0.64 (B8) : au flash, le temps de réponse n'est pas une vitesse de calcul : on dit la durée d'affichage.
            h('td', {}, sansVitesse(sp) ? (sp.duree ? `affichage ${sp.duree.toLocaleString('fr-FR')} s` : '—') : formaterVitesse(ev.temps, familleLecon(sp))), h('td', {}, sansVitesse(sp) ? '—' : evolution(e.hist)), h('td', {}, badgeNiveau(ev)),
            h('td', {}, !e.valide ? 'en cours' : e.carte?.acquise ? 'acquise' : e.carte ? `validée (boîte ${e.carte.boite})` : sp.type === 'theorie' ? 'lue' : 'validée'));
        })));

    // Gestes : tableau détaillé (vue tableau de la carte de maîtrise)
    const motifs = Object.entries(d.motifs).map(([cle, f]) => ({ cle, f, ev: evaluerMotif(cle) }))
      .sort((a, b) => a.ev.index - b.ev.index || detteEffective(b.f) - detteEffective(a.f) || b.f.essais - a.f.essais);
    if (motifs.length) {
      const fragiles = new Set(gestesFragiles(d.motifs).map((x) => x.cle));
      el.append(h('h2', {}, 'Gestes en détail'),
        h('p', { class: 'discret' }, 'Justesse estimée : une colonne fausse dit rarement quel geste a lâché ; l\'erreur est donc partagée entre ses amis. À partir de 30 colonnes, un geste « fragile » porte nettement plus d\'erreurs que les autres : la séance le fait travailler en premier. Une estimation, sans effet sur les médailles.'),
        causesErreurs(d),
        h('p', { class: 'discret' }, `Seuils : ${NIVEAUX.filter((n) => n.reussite).map((n) => `${n.nom} ≥ ${Math.round(n.reussite * 100)} % de justes et ≥ ${cpm(n.temps.addsub)} CPM (≤ ${n.temps.addsub.toLocaleString('fr-FR')} s par chiffre)`).join(' ; ')}. Leçons après le 6e kyū : l'argent demande l'allure du grade préparé, l'or 20 % de mieux.`),
        h('table', {}, h('tr', {}, ['Geste', 'Essais', 'Erreurs avérées', 'Réussite récente', 'Justesse estimée', 'Cadence', 'Niveau', 'À faire'].map((x) => h('th', {}, x))), // 0.42.1 : plus d'en-tête vide
          motifs.map(({ cle, f, ev }) => h('tr', { class: 'cliquable', onclick: () => detailGeste(app, cle) }, h('td', {}, nomMotif(cle)), h('td', {}, f.essais), h('td', {}, f.erreurs),
            h('td', {}, ev.essais ? `${Math.round(ev.reussite * 100)} %` : '—'), h('td', { class: fragiles.has(cle) ? 'a-retravailler' : '' }, estimer(f) ? `${Math.round(estimer(f).justesse * 100)} %${fragiles.has(cle) ? ' · fragile' : ''}` : '—'), h('td', {}, formaterVitesse(ev.temps)), h('td', {}, badgeNiveau(ev)),
            h('td', { class: detteEffective(f) > SEUIL_DIFFICULTE ? 'a-retravailler' : 'discret' }, detteEffective(f) > SEUIL_DIFFICULTE ? 'à retravailler' : ev.manque.length && ev.prochain ? `→ ${ev.manque.join(', ')}` : '')))),
        h('button', {
          class: 'btn', style: 'margin-top:12px',
          onclick: async () => { if (window.confirm('Remettre à zéro le diagnostic des gestes ? Les leçons, révisions et records sont conservés.')) { await reinitialiserGestes(); app.aller('progression'); } },
        }, 'Remettre à zéro le diagnostic des gestes'));
    }

    // Modules et jours
    const ligne = (nom, t) => h('tr', {}, h('td', {}, nom), h('td', {}, t.sessions), h('td', {}, t.total),
      h('td', {}, formaterPourcent(t.justes, t.total)), h('td', {}, formaterDuree(t.dureeMs / Math.max(1, t.total))));
    const entete = (premier) => h('tr', {}, [premier, 'Séries', 'Exercices', 'Réussite', 'Temps moyen'].map((x) => h('th', {}, x)));
    el.append(h('h2', {}, 'Par activité'),
      h('table', {}, entete('Activité'), Object.entries(parModule).map(([id, t]) => ligne(NOMS_MODULES[id] ?? id, t))),
      h('h2', {}, 'Par jour'),
      h('table', {}, entete('Date'), Object.entries(parJour).sort(([a], [b]) => b.localeCompare(a)).slice(0, 30)
        .map(([date, t]) => ligne(new Date(`${date}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), t))));
    el.append(lienReglages(app));
  },
};
