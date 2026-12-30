/**
 * Rythme et endurance : deux exercices pour AUTOMATISER un geste, sur son soroban.
 *  - Marathon ruban : 20 à 50 lignes (ou sans fin) sans remettre à zéro, sous-total toutes les
 *    5 lignes ; ciblé sur un geste, c'est le drill d'automatisation (voir ui/marathon.js).
 *  - Le lièvre : un rythme imposé qui oblige à lire le nombre suivant pendant que les doigts
 *    posent le précédent (voir ui/lievre.js).
 *
 * La séance du jour y envoie directement (params : { jeu, cibles, chiffres, lignes, accelere, auto })
 * pour ancrer un geste difficile ou casser un plateau.
 */

import { enregistrerSession, proposerRecord, proposerMeilleurScore, progression, evaluerMotif, memoriserLievre, niveauLievre } from '../core/progression.js';
import { repriseEscalier, cadenceAuFormat } from '../core/lievreEscalier.js';
import { SECONDES_RYTHME } from '../core/rythmeStade.js';
import { CHIFFRES_GESTE_MAX } from '../core/propositions.js';
import { gesteTravaillable, libellesModes } from '../core/colonneGeste.js';
import { contraintes, contraintesCibles, optionsCibles } from './planches.js';
import { creerMarathon } from '../ui/marathon.js';
import { creerLievre, cadenceDepart, cleLievre } from '../ui/lievre.js';
import { listeErreurs } from '../ui/serie.js';
import { echecsDeSuite, facteurAllegement } from '../core/allegement.js';
import { SURCHARGE } from '../core/parcours.js';
import { h, formaterDuree, remplir } from '../ui/dom.js';

// 0.38 : jusqu'à 10 chiffres (avant : 3), pour les avancés qui préparent les grades hauts.
const CHIFFRES_RYTHME = Array.from({ length: 10 }, (_, i) => [i + 1, `${i + 1} chiffre${i ? 's' : ''}`]);

const reglages = {
  marathon: { cible: 'lents', chiffres: 1, objectif: 30, doigte: false },
  lievre: { cible: 'appris', chiffres: 1, lignes: 5, colonnes: 6, cadence: 'auto', metronome: true, mode: 'seul' },
};
// 0.40 : les réglages proposés par la séance ne touchent plus ceux de l'écran libre (avant, une
// proposition laissait ses réglages, et une proposition sans nombre de lignes reprenait le dernier
// réglage utilisé). Les propositions partent de ces valeurs par défaut.
const DEFAUTS = JSON.parse(JSON.stringify(reglages));
const sec = (x) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} s`;

/**
 * Contraintes d'après les réglages (ou les gestes imposés par la séance). Lièvre sur UN geste :
 * « −2 petit ami » ou « −2 parmi les petits amis » (colonnes construites par rôles).
 */
function contraintesDe(r, cibles) {
  const c = cibles ? contraintesCibles(cibles) : contraintes(r.cible);
  const cle = cibles?.length === 1 ? cibles[0] : r.cible;
  if (gesteTravaillable(cle)) {
    const mode = r.mode === 'famille' ? 'famille' : 'seul';
    Object.assign(c, { geste: { cible: cle, mode }, libelle: libellesModes(cle)[mode] });
  }
  return { c, note: null };
}

/** Temps médian par chiffre des gestes visés (pour régler le lièvre), ou null. */
function tempsGestes(cibles) {
  const ts = cibles.map((k) => evaluerMotif(k).temps).filter((t) => t !== null);
  return ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : null;
}

/** Durée visée d'un sprint de surcharge (secondes). */
const DUREE_SURCHARGE_S = 20;

/** 0.65.1 : ce que disent les colonnes où l'élève s'est perdu. */
function resumePertes(perdus) {
  const n = (t) => perdus.filter((x) => x.type === t).length;
  const lignes = perdus.map((x) => x.ligne).sort((x, y) => x - y);
  const l = lignes[Math.floor((lignes.length - 1) / 2)];
  const detail = [[n('retard') + n('juste'), 'gestes bons, mains en retard'], [n('oubliee'), 'ligne sautée'], [n('geste'), 'geste raté']].filter(([k]) => k).map(([k, t]) => `${t} (${k} fois)`);
  return `Perdu ${perdus.length} fois, ${perdus.length > 1 ? 'le plus souvent vers' : 'à'} la ligne ${l}${detail.length ? ` : ${detail.join(', ')}` : ''}.`;
}

export default {
  id: 'rythme',
  titre: 'Rythme et endurance',
  /** Titre selon l'exercice ouvert (fil d'Ariane). */
  titreDe: (p) => ({ marathon: 'Marathon', lievre: 'Lièvre' })[p.voir ?? p.jeu] ?? 'Rythme et endurance',
  monter(el, app, params = {}) {
    let courant = null;
    let voir = null;
    const records = () => progression().records;
    const select = (obj, cle, options, conv = (x) => x) => {
      const s = h('select', { onchange: (e) => { obj[cle] = conv(e.target.value); } },
        options.map(([v, t]) => (Array.isArray(t)
          ? h('optgroup', { label: v }, t.map(([v2, t2]) => h('option', { value: v2 }, t2)))
          : h('option', { value: v }, t))));
      s.value = String(obj[cle]);
      return s;
    };
    // Lièvre sur un geste : « −2 petit ami » ou « −2 parmi les petits amis » (selon le geste choisi).
    const choixModeLievre = (l) => {
      const s = h('select', { onchange: (e) => { l.mode = e.target.value; } });
      const maj = () => {
        const ok = gesteTravaillable(l.cible);
        s.style.display = ok ? '' : 'none';
        if (!ok) return;
        const t = libellesModes(l.cible);
        remplir(s, h('option', { value: 'seul' }, t.seul), h('option', { value: 'famille' }, t.famille));
        s.value = l.mode === 'famille' ? 'famille' : 'seul';
      };
      maj();
      queueMicrotask(() => s.parentElement?.querySelector('select')?.addEventListener('change', maj));
      return s;
    };
    const caseA = (obj, cle, texte, titre) => h('label', { title: titre ?? '' }, h('input', { type: 'checkbox', checked: !!obj[cle], onchange: (e) => { obj[cle] = e.target.checked; } }), ` ${texte}`);

    let impose = null; // réglages d'une proposition de la séance, pour cette course seulement
    function accueil() {
      impose = null;
      courant?.detruire();
      courant = null;
      remplir(el);
      const m = reglages.marathon;
      const l = reglages.lievre;
      // Depuis S'entraîner, on arrive sur UN exercice (voir = 'marathon' | 'lievre') ; sinon les deux.
      const titres = { marathon: 'Marathon', lievre: 'Lièvre' };
      el.append(...[h('h1', {}, titres[voir] ?? 'Rythme et endurance'),
        voir ? null : h('p', { class: 'discret' }, 'Deux exercices pour automatiser un geste sur votre soroban : le volume sans interruption (marathon), et le rythme qui oblige l\'œil à lire en avance (lièvre).'),
        voir === 'lievre' ? null : h('div', { class: 'carte', style: 'margin-bottom:16px' },
          h('h2', { style: 'margin-top:0' }, 'Marathon ruban'),
          h('p', {}, 'Une seule longue colonne, 5 lignes à la fois, sans jamais remettre le soroban à zéro : vous tapez le sous-total, et la suite part de ce nombre. Une erreur : le joker vous laisse continuer ; deux : fin du marathon.'),
          h('div', { class: 'reglages' },
            select(m, 'cible', optionsCibles()),
            select(m, 'chiffres', CHIFFRES_RYTHME, Number),
            select(m, 'objectif', [[20, '20 lignes'], [30, '30 lignes'], [40, '40 lignes'], [50, '50 lignes'], ['Infinity', 'sans fin (record de lignes)']], Number),
            caseA(m, 'doigte', 'rappel doigté'),
            // 0.54 (audit des exercices 0.51) : pour AUTOMATISER, des sous-totaux justes d'affilée, sans joker.
            caseA(m, 'sansJoker', 'sans joker : sous-totaux justes d\'affilée'),
            h('button', { class: 'btn principal', onclick: () => lancerMarathon() }, 'Partir'))),
        voir === 'marathon' ? null : h('div', { class: 'carte' },
          h('h2', { style: 'margin-top:0' }, 'Le lièvre (rythme imposé)'),
          h('p', {}, `La ligne en cours est surlignée, la suivante est déjà visible : lisez-la pendant que vos doigts posent la ligne en cours. Le surligneur descend tout seul et la ligne passée disparaît. Départ prudent, puis 10 % plus vite à chaque colonne juste jusqu'à la première erreur : votre allure de travail est trouvée. Ensuite, 2 colonnes justes d'affilée font monter d'une marche, en alternance : plus vite (−7 %), puis une ligne de plus ; à 10 lignes, les nombres prennent un chiffre. Une erreur annule seulement la dernière marche. La course s'arrête à la 3e erreur (celle qui trouve votre allure ne compte pas), ou quand vous le décidez ; dans la séance du jour, elle dure ${Math.floor(SECONDES_RYTHME / 60)} min${SECONDES_RYTHME % 60 ? ` ${SECONDES_RYTHME % 60}` : ''}. Votre niveau est gardé pour chaque réglage.`),
          h('div', { class: 'reglages' },
            select(l, 'cible', optionsCibles()),
            select(l, 'chiffres', CHIFFRES_RYTHME, Number),
            select(l, 'lignes', [[5, '5 lignes'], [8, '8 lignes'], [10, '10 lignes'], [15, '15 lignes']], Number),
            select(l, 'cadence', [['auto', 'cadence : là où je m\'étais arrêté'], ...[3, 2.5, 2, 1.6, 1.3, 1, 0.8].map((x) => [x, `départ : ${sec(x)} par ligne`])], (v) => (v === 'auto' ? v : Number(v))),
            caseA(l, 'metronome', 'clic à chaque ligne'),
            choixModeLievre(l),
            h('button', { class: 'btn principal', onclick: () => lancerLievre() }, 'Partir')))].filter(Boolean));
      const recL = records()[`lievre-${l.chiffres}-${l.lignes}`];
      if (recL && voir !== 'marathon') el.lastChild.append(h('p', { class: 'discret' }, `Votre meilleure cadence (${l.chiffres} chiffre${l.chiffres > 1 ? 's' : ''}, ${l.lignes} lignes) : ${sec(recL.dureeMs / 1000)} par ligne.`));
    }

    // ------------------------------------------------------------ marathon
    function lancerMarathon(cibles = null) {
      const r = { ...(impose?.marathon ?? reglages.marathon) };
      const { c, note: notePur } = contraintesDe(r, cibles);
      // Un seul geste (et son miroir) à 1 chiffre : les lignes se ressemblent forcément.
      const note = [notePur, c.cibles.length <= 2 && r.chiffres === 1
        ? 'Avec un seul geste à 1 chiffre, les lignes se ressemblent forcément : une ligne « relance » (geste direct) déplace parfois le soroban pour que les sous-totaux changent. Pour plus de variété, passez à 2 chiffres.'
        : null].filter(Boolean).join(' ') || null;
      const cle = `marathon-${cibles ? cibles.join('+') : r.cible}-${r.chiffres}-${r.objectif}${r.sansJoker ? '-sansfaute' : ''}`;
      const rec = records()[cle];
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, voir ? `← ${voir === 'marathon' ? 'Marathon' : 'Lièvre'}` : '← Rythme et endurance'),
        h('h1', {}, `Marathon : ${c.libelle}`),
        // 0.56 (audit visuel, P3-6) : la 1re ligne (le départ) peut avoir un chiffre de plus que les autres.
        h('p', { class: 'discret garder' }, `${r.chiffresMax ? `${r.chiffres} à ${r.chiffresMax} chiffres` : `lignes de ${r.chiffres} chiffre${r.chiffres > 1 ? 's' : ''} (le total en a vite un de plus ; une ligne « dizaines » débloque parfois le soroban)`} · ${Number.isFinite(r.objectif) ? `${r.objectif} lignes` : 'sans fin'}${r.tranche && r.tranche !== 5 ? ` · sous-total toutes les ${r.tranche} lignes` : ''}${r.zeros ? ' · zéros internes' : ''}${r.variante === 'cascade' ? ' · soustractions en cascade' : ''}${rec ? ` · record : ${Number.isFinite(r.objectif) ? formaterDuree(rec.dureeMs) : `${rec.points} lignes`}` : ''}`),
        note ? h('p', { class: 'discret' }, note) : null);
      el.classList.add('en-exercice'); // 0.56 : l'explication se replie, la colonne tient dans l'écran
      courant = creerMarathon(el, {
        contraintes: c,
        chiffres: r.chiffres,
        objectif: r.objectif,
        recordMs: Number.isFinite(r.objectif) ? rec?.dureeMs ?? null : null,
        doigte: r.doigte,
        tranche: r.tranche,
        zeros: r.zeros,
        chiffresMax: r.chiffresMax,
        sansJoker: !!r.sansJoker,
        surFin: async (b) => {
          courant.detruire();
          courant = null;
          const justes = b.resultats.filter((x) => x.juste).length;
          await enregistrerSession({ module: 'rythme', mode: 'marathon', reglages: { ...r, cibles: c.cibles }, total: b.resultats.length, justes, dureeMs: b.dureeMs });
          let nouveau = false;
          if (Number.isFinite(r.objectif)) { if (b.complet) nouveau = await proposerRecord(cle, b.dureeMs); } else nouveau = await proposerMeilleurScore(cle, b.lignes);
          const parLigne = b.lignes ? b.dureeMs / b.lignes : 0;
          el.append(h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${b.lignes} lignes`),
            r.sansJoker ? h('p', {}, `${Math.floor(b.lignes / (r.tranche ?? 5))} sous-totaux justes d'affilée.`) : null,
            h('p', {}, b.complet ? `Objectif tenu en ${formaterDuree(b.dureeMs)}` : 'Marathon interrompu', ` · ${formaterDuree(parLigne)} par ligne`, b.jokerUtilise ? ' · joker utilisé' : r.sansJoker ? '' : ' · sans joker'),
            nouveau ? h('p', { class: 'retour ok' }, 'Nouveau record personnel !') : null,
            h('div', { class: 'ligne' },
              h('button', { class: 'btn principal', onclick: () => lancerMarathon(cibles) }, 'Recommencer'),
              h('button', { class: 'btn', onclick: () => accueil() }, 'Retour'))),
          listeErreurs(b.resultats) ?? '');
        },
      });
    }

    // ------------------------------------------------------------ lièvre
    /**
     * `surcharge` : sprint très court (une colonne d'environ 20 s) à une cadence imposée, 15 % plus
     * rapide que le meilleur rythme de l'élève sur ce geste. Proposé seulement sur un plateau.
     */
    function lancerLievre(cibles = null, accelere = false, surcharge = null, format = null) {
      const r = { ...(impose?.lievre ?? reglages.lievre) };
      // 0.51 : deux sprints de surcharge ratés de suite sur ce geste : on force un peu moins (+4 % de
      // temps par sprint raté, au plus +12 %), sans jamais repasser sous le meilleur rythme.
      let pctSurcharge = Math.round(SURCHARGE * 100);
      if (surcharge && cibles?.length) {
        const passes = progression().sessions.filter((s) => s.module === 'rythme' && s.mode === 'surcharge' && s.reglages?.cibles?.[0] === cibles[0]).map((s) => s.justes > 0);
        const f = facteurAllegement(echecsDeSuite(passes));
        const base = surcharge.base ?? surcharge.cadence; // « Un autre sprint » repart de la cadence d'origine
        surcharge = { ...surcharge, base, cadence: Math.round(base * f * 100) / 100, allege: f > 1 };
        if (f > 1) pctSurcharge = Math.round((SURCHARGE * 100) / f);
      }
      if (surcharge) Object.assign(r, { chiffres: 1, lignes: Math.min(30, Math.max(8, Math.round(DUREE_SURCHARGE_S / surcharge.cadence))), cadence: surcharge.cadence });
      // 0.39 : colonnes AU FORMAT du grade (ex. 10 lignes de 3 chiffres), au tempo imposé : départ à
      // 100 % de la vitesse mesurée au format, +3 % après chaque colonne juste.
      if (format) Object.assign(r, { cible: 'appris', chiffres: format.chiffres, lignes: format.lignes, cadence: format.cadence, metronome: true, mode: 'seul' });
      const { c, note } = contraintesDe(r, cibles);
      // Mémoire par réglage : mêmes gestes, même façon, mêmes chiffres et lignes → on repart de
      // la cadence atteinte la dernière fois (un peu ralentie), pas de zéro.
      const cleMemoire = cleLievre({ cibles: c.cibles, mode: c.geste?.mode ?? '', chiffres: r.chiffres, lignes: r.lignes });
      // 0.60 : l'escalier (approche, puis vitesse / longueur / nombres), pour tout lièvre libre ou de
      // la séance ; le lièvre au format d'examen et le sprint de surcharge gardent leurs règles.
      const escalier = !format && !surcharge;
      const garde = niveauLievre(cleMemoire);
      const gardee = garde?.cadence ?? null;
      const reprise = escalier && r.cadence === 'auto' && garde ? repriseEscalier(garde, { lignes: r.lignes, chiffres: r.chiffres }) : null;
      // Départ prudent sur un réglage neuf (un geste neuf peut être lent) : l'approche trouve l'allure.
      const cadence = r.cadence !== 'auto' ? r.cadence : reprise ? reprise.cadence : cadenceDepart(tempsGestes(c.cibles), r.chiffres, accelere && !escalier);
      const cle = `lievre-${r.chiffres}-${r.lignes}`;
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, voir ? `← ${voir === 'marathon' ? 'Marathon' : 'Lièvre'}` : '← Rythme et endurance'),
        h('h1', {}, surcharge ? `Sprint de surcharge : ${c.libelle}` : format?.lecon ? `Le lièvre à l'allure du mini-test` : format ? `Le lièvre au format du ${format.nom}` : `Le lièvre : ${c.libelle}`),
        format?.lecon ? h('p', { class: 'consigne' }, `Colonnes de « ${format.lecon} » : ${format.lignes} lignes de ${format.chiffres} chiffres, au rythme du surligneur. Départ à votre allure du dernier mini-test (${sec(format.cadence)} par ligne), puis 3 % plus vite après chaque colonne juste ; l'allure du mini-test est à ${sec(format.vise)} par ligne. La ligne suivante est déjà visible : lisez-la pendant que la main finit la ligne en cours.`) : format ? h('p', { class: 'consigne' }, `Colonnes de l'examen du ${format.nom} : ${format.lignes} lignes de ${format.chiffres} chiffres, au rythme du surligneur. Départ à votre vitesse mesurée (${sec(format.cadence)} par ligne), puis 3 % plus vite après chaque colonne juste. La ligne suivante est déjà visible : lisez-la pendant que la main finit la ligne en cours.`) : null,
        surcharge ? h('p', { class: 'consigne' }, `Une seule colonne, environ ${DUREE_SURCHARGE_S} secondes, à ${sec(r.cadence)} par ligne : ${pctSurcharge - 100} % plus vite que votre meilleur rythme sur ce geste${surcharge.allege ? ' (moins que d\'habitude : vos derniers sprints n\'ont pas tenu)' : ''}. Le but n'est pas d'avoir juste, mais de suivre : accrochez-vous au surligneur. Rien n'est noté sur votre carte de maîtrise.`) : null,
        note ? h('p', { class: 'discret' }, note) : null,
        reprise ? h('p', { class: 'discret' }, `Reprise une marche sous votre niveau : ${reprise.lignes} lignes à ${reprise.chiffres} chiffre${reprise.chiffres > 1 ? 's' : ''}, ${sec(cadence)} par ligne (vous vous étiez arrêté à ${garde.lignes ?? r.lignes} lignes, ${sec(gardee)}).`)
          : r.cadence === 'auto' && gardee ? h('p', { class: 'discret' }, `Reprise à ${sec(cadence)} par ligne : vous vous étiez arrêté à ${sec(gardee)} sur ce réglage.`) : null);
      el.classList.add('en-exercice');
      courant = creerLievre(el, {
        contraintes: c,
        chiffres: reprise?.chiffres ?? r.chiffres,
        lignes: reprise?.lignes ?? r.lignes,
        cadence,
        metronome: r.metronome,
        ...(escalier ? { escalier: true, ...(r.chrono ? { duree: SECONDES_RYTHME } : {}),
          cadenceChiffres: (ch) => niveauLievre(cleLievre({ cibles: c.cibles, mode: c.geste?.mode ?? '', chiffres: ch, lignes: r.lignes }))?.cadence ?? cadenceAuFormat(progression(), ch), chiffresPlafond: r.chiffresMax ? r.chiffres : Math.max(r.chiffres, Math.min(CHIFFRES_GESTE_MAX, r.chiffres + 2)) } : {}),
        ...(surcharge ? { fixe: true, sansNotation: true, colonnes: 1, erreursMax: 99 } : {}),
        ...(format ? { pas: 0.03, serie: 1, colonnes: format.colonnes ?? 6 } : {}),
        ...(!format && !surcharge && impose?.lievre ? { chiffresMax: r.chiffresMax,
          ...(r.variante === 'accelere' ? { accelLigne: 0.03 } : {}), ...(r.variante === 'fantome' && (records()[cle]?.dureeMs ?? gardee) ? { fantome: records()[cle]?.dureeMs ? records()[cle].dureeMs / 1000 : gardee } : {}) } : {}),
        surCadence: (x, niveau) => (surcharge || format ? null : memoriserLievre(cleMemoire, x, escalier ? niveau : null)),
        surFin: async (b) => {
          await enregistrerSession({ module: 'rythme', mode: surcharge ? 'surcharge' : 'lievre', reglages: { ...r, cibles: c.cibles, ...(format ? { format: 'grade', proposition: format.proposition ?? null } : {}), ...(escalier ? { escalier: true, niveauFin: b.niveauFin } : {}), ...(b.perdus?.length ? { perdus: b.perdus } : {}) }, total: b.total, justes: b.justes, dureeMs: escalier && b.dureeMs ? Math.round(b.dureeMs) : b.total * r.lignes * cadence * 1000 });
          if (surcharge) {
            el.append(h('div', { class: 'carte bilan' }, h('div', { class: 'grand' }, b.justes ? 'Tenu !' : 'Sprint fait'),
              h('p', {}, b.justes ? `Juste à ${pctSurcharge} % de votre rythme : le plateau est en train de céder. Reprenez maintenant à votre cadence habituelle, elle paraîtra lente.` : 'Faux, et c\'est normal à cette vitesse. Ce qui compte : vos mains ont suivi un rythme plus haut. Reprenez maintenant à votre cadence habituelle.'),
              h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => lancerLievre(cibles, false, surcharge) }, 'Un autre sprint'), h('button', { class: 'btn', onclick: () => accueil() }, 'Retour'))));
            return;
          }
          let nouveau = false;
          // 0.60 : un record par format réellement couru (« 1 chiffre, 7 lignes »).
          if (escalier) { for (const [f, t] of Object.entries(b.parFormat ?? {})) if (await proposerRecord(`lievre-${f}`, t * 1000)) nouveau = true; } else nouveau = b.meilleureCadence !== null && await proposerRecord(cle, b.meilleureCadence * 1000);
          const n = b.niveauFin;
          const nomNiveau = (x) => `${x.lignes} lignes à ${x.chiffres} chiffre${x.chiffres > 1 ? 's' : ''}, ${sec(x.cadence)} par ligne`;
          el.append(h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
            h('p', { class: 'discret' }, b.arret === 'choix' ? 'Course arrêtée à votre demande.' : b.arret === 'temps' ? 'Course terminée : le temps est écoulé.' : `Course arrêtée à la ${b.erreurs}e erreur.`),
            escalier && n ? h('p', {}, h('strong', {}, 'Niveau atteint : '), nomNiveau(n), h('span', { class: 'discret' }, ` (départ : ${(reprise?.lignes ?? r.lignes)} lignes à ${(reprise?.chiffres ?? r.chiffres)} chiffre${(reprise?.chiffres ?? r.chiffres) > 1 ? 's' : ''}, ${sec(b.cadenceDepart)} par ligne). La prochaine course repart une marche en dessous.`))
              : h('p', {}, `Départ : ${sec(b.cadenceDepart)} par ligne`, b.meilleureCadence !== null ? ` · meilleure colonne réussie : ${sec(b.meilleureCadence)} par ligne` : '', ` · la prochaine fois : ${sec(b.cadenceFin)}`),
            b.perdus?.length ? h('p', {}, resumePertes(b.perdus)) : null,
            nouveau ? h('p', { class: 'retour ok' }, 'Nouvelle meilleure cadence !') : null,
            h('div', { class: 'ligne' },
              h('button', { class: 'btn principal', onclick: () => { (impose?.lievre ?? reglages.lievre).cadence = escalier ? 'auto' : b.cadenceFin; lancerLievre(cibles); } }, escalier ? 'Une autre course' : 'Repartir à cette cadence'),
              h('button', { class: 'btn', onclick: () => accueil() }, 'Retour'))));
        },
      });
      if (params.auto) courant.demarrer();
    }

    if (params.voir || params.jeu) voir = params.voir ?? params.jeu;
    const choisis = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
    if (params.jeu === 'marathon') {
      impose = { marathon: { ...DEFAUTS.marathon, ...choisis({ objectif: params.lignes, chiffres: params.chiffres, chiffresMax: params.chiffresMax, tranche: params.tranche, zeros: params.zeros, variante: params.variante }) } };
      lancerMarathon(params.cibles ?? null);
    } else if (params.jeu === 'lievre') {
      impose = { lievre: { ...DEFAUTS.lievre, cadence: 'auto', ...choisis({ chiffres: params.chiffres, chiffresMax: params.chiffresMax, lignes: params.lignes, colonnes: params.colonnes, variante: params.variante, chrono: params.chrono }) } };
      lancerLievre(params.cibles ?? null, !!params.accelere, params.surcharge ? { cadence: params.surcharge } : null, params.format ?? null);
    } else accueil();
    return () => courant?.detruire();
  },
};
