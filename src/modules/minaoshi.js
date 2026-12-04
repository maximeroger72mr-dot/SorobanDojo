/**
 * 0.49 : Vérification (見直し, mi-naoshi), proposée par la séance le mercredi et le samedi. Trois
 * parties enchaînées (voir core/minaoshi.js) : lecture éclair du soroban, juste ou faux chronométré,
 * mini-feuille avec relecture. Le but : détecter vite ses erreurs en situation d'examen, sans refaire
 * les colonnes ; et lire juste le résultat sur son soroban.
 * 0.50 (retour de l'élève) : lecture plus progressive, méthode du juste ou faux expliquée avant et
 * rappelée à la fin, un seul chrono pour la mini-feuille et un jugement « bonne / fausse » par colonne.
 */

import { Soroban } from '../core/soroban.js';
import { SorobanVue } from '../ui/sorobanVue.js';
import { genererColonneVariee, creerMemoire } from '../core/generateur.js';
import { proposerResultat, expliquerControles } from '../core/controles.js';
import { famille } from '../core/motifs.js';
import { motifsAppris, chiffresAppris } from '../core/parcours.js';
import { progression, enregistrerSession, noterReponse, noterVerification, aujourdhui } from '../core/progression.js';
import { lireReponse } from '../core/nombres.js';
import { lectureRecente } from '../core/lectureResultat.js';
import {
  nombreALire, classerLecture, CONSEILS_LECTURE, apresLecture, apresDetection, departVerification, partsVerification,
  tigesLecture, allureColonnes, chronoFeuille, bilanFeuille, VERSION_VERIFICATION,
} from '../core/minaoshi.js';
import { h, raccourcis, formaterNombre, formaterDuree, remplir } from '../ui/dom.js';

const NOMS_LECTURE = { celeste: 'céleste mal lue', zero: 'zéro sauté ou ajouté', inversion: 'chiffres inversés', longueur: 'nombre de chiffres faux', autre: 'autre' };
const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const colonneHTML = (col, propose = null) => h('table', { class: 'colonne' },
  col.lignes.map((l, i) => h('tr', {}, h('td', { class: 'signe' }, i > 0 && l.op === '-' ? '−' : ''), h('td', {}, formaterNombre(l.n)))),
  propose === null ? null : h('tr', { class: 'total' }, h('td', { class: 'signe' }, '='), h('td', {}, h('strong', {}, formaterNombre(propose)))));

/** Les deux contrôles, en deux étapes lisibles (avant la partie 2, après chaque réponse, et au bilan). */
function etapesControles(col, propose) {
  const x = expliquerControles(col.lignes, propose);
  return h('ol', { class: 'etapes-controle' },
    h('li', {}, h('strong', {}, 'Les unités. '), `Additionnez seulement les derniers chiffres, avec leurs signes : ${x.unites.calcul}. Le résultat doit donc finir par ${x.unites.finit}. `,
      x.unites.ok ? `Il finit par ${x.unites.finitPropose} : ✓.` : h('strong', {}, `Il finit par ${x.unites.finitPropose} : faux.`)),
    h('li', {}, h('strong', {}, 'L\'ordre de grandeur. '), `Arrondissez chaque nombre à son premier chiffre : ${x.grandeur.arrondis} ≈ ${formaterNombre(x.grandeur.estimation)}. `,
      x.grandeur.ok ? `${formaterNombre(propose)} est de cet ordre : ✓.` : h('strong', {}, `${formaterNombre(propose)} en est trop loin : faux.`)),
    h('li', {}, 'Un seul contrôle qui ne colle pas suffit : le résultat est faux. Les deux collent : on le garde.'));
}

export default {
  id: 'minaoshi',
  titre: 'Vérification (見直し)',
  monter(el, app, params = {}) {
    const d = progression();
    const minutes = params.minutes ?? 9;
    const erreursLecture = lectureRecente(d.lecture ?? [], aujourdhui()).total;
    const parts = partsVerification(minutes, erreursLecture);
    const depart = departVerification(d.verifications ?? []);
    const appris = motifsAppris(d);
    const amis = [...appris].filter((c) => !c.endsWith(':direct'));
    const chiffresCol = Math.min(4, Math.max(2, chiffresAppris(d)));
    const memoire = creerMemoire(12);
    const colonne = (lignes) => genererColonneVariee({ chiffres: chiffresCol, lignes, autorises: appris, cibles: amis.length ? amis : famille('direct') }, memoire);
    const debut = performance.now();
    const res = { lecture: { justes: 0, total: 0, erreurs: {}, niveau: depart.lecture }, detection: { justes: 0, total: 0, secondes: depart.secondes, manquees: [] }, feuille: null };
    let nettoyer = () => {};
    let fini = false;

    el.append(h('h1', {}, 'Vérification (見直し)'),
      h('p', { class: 'discret' }, `En examen, on n'a pas le temps de refaire une colonne : il faut lire juste son soroban, et repérer vite un résultat suspect. ${parts.feuille ? 'Trois' : 'Deux'} parties : lecture éclair, juste ou faux${parts.feuille ? ', puis une mini-feuille où vous jugez vos propres réponses' : ''}.`));
    const zone = h('div', {});
    el.append(zone);

    // ---------------------------------------------------------------- 1. lecture éclair
    function lecture() {
      let niveau = { ...res.lecture.niveau };
      let k = 0;
      let cible = null;
      let phase = 'montre';
      let s = null;
      let vue = null;
      const zoneS = h('div', { class: 'lecture-eclair' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'le nombre lu' });
      const info = h('p', { class: 'discret' });
      const retour = h('div', { class: 'retour' });
      remplir(zone, h('h2', {}, '1. Lecture éclair'),
        h('p', { class: 'discret' }, 'Le soroban s\'affiche un instant : tapez le nombre, puis Entrée. Repérez d\'abord la première tige occupée, lisez par groupes de 3 tiges (les points de la barre), et comptez les chiffres avant de taper. Le nombre de chiffres et la vitesse s\'adaptent à vos réponses.'),
        info, zoneS, h('div', { class: 'ligne' }, saisie), retour);
      // Un soroban à la taille du nombre (3 tiges vides devant) : recréé quand le nombre de chiffres change.
      const preparer = () => {
        const tiges = tigesLecture(niveau.chiffres);
        if (s?.nbTiges === tiges) return;
        vue?.detruire();
        remplir(zoneS);
        s = new Soroban(tiges);
        vue = new SorobanVue(zoneS, s, { interactif: false });
      };
      const suivant = () => {
        if (k >= parts.lecture) { vue?.detruire(); sans(); detection(); return; }
        k += 1;
        preparer();
        cible = nombreALire(niveau.chiffres);
        s.definirValeur(cible.n);
        zoneS.style.visibility = 'visible';
        saisie.value = '';
        saisie.disabled = true;
        remplir(retour);
        info.textContent = `${k} / ${parts.lecture} · ${niveau.chiffres} chiffres · affiché ${formaterDuree(niveau.duree)}`;
        phase = 'montre';
        setTimeout(() => { zoneS.style.visibility = 'hidden'; saisie.disabled = false; saisie.focus(); phase = 'saisie'; }, niveau.duree);
      };
      const valider = async () => {
        if (phase === 'corrige') { suivant(); return; }
        if (phase !== 'saisie') return;
        const r = lireReponse(saisie.value);
        if (r === null) return;
        phase = 'corrige';
        const type = classerLecture(cible.n, r);
        res.lecture.total += 1;
        await noterReponse(!type);
        if (!type) {
          res.lecture.justes += 1;
          retour.className = 'retour ok';
          retour.textContent = '✓';
          niveau = apresLecture(niveau, true);
          setTimeout(() => { if (phase === 'corrige') suivant(); }, 500);
        } else {
          res.lecture.erreurs[type] = (res.lecture.erreurs[type] ?? 0) + 1;
          niveau = apresLecture(niveau, false);
          zoneS.style.visibility = 'visible';
          retour.className = 'retour erreur';
          remplir(retour, h('div', {}, `✗ C'était ${formaterNombre(cible.n)}, vous avez tapé ${formaterNombre(r)}.`), h('div', { class: 'discret' }, CONSEILS_LECTURE[type]), h('div', { class: 'discret' }, 'Entrée pour continuer.'));
        }
        res.lecture.niveau = niveau;
      };
      const sans = raccourcis({ Enter: () => valider() });
      suivant();
      nettoyer = () => { sans(); vue?.detruire(); };
    }

    // ---------------------------------------------------------------- 2. juste ou faux chronométré
    function detection() {
      // La méthode d'abord, sur un exemple, sans chrono.
      const ex = colonne(5);
      const exemple = { col: ex, ...proposerResultat(ex.lignes, ex.resultat) };
      remplir(zone, h('h2', {}, '2. Juste ou faux ?'),
        h('div', { class: 'carte' },
          h('p', {}, h('strong', {}, 'La méthode, sans refaire la colonne. '), 'Deux contrôles de quelques secondes, dans cet ordre :'),
          h('div', { class: 'ligne', style: 'align-items:flex-start;gap:24px' }, colonneHTML(exemple.col, exemple.propose), etapesControles(exemple.col, exemple.propose)),
          h('p', { class: 'discret' }, `Ensuite, ${parts.detection} colonnes : J si le résultat est juste, F s'il est faux. ${depart.secondes.toLocaleString('fr-FR')} secondes par colonne au départ, une demi-seconde de moins à chaque bonne réponse, deux de plus après une erreur.`),
          h('button', { class: 'btn principal', onclick: () => jouer() }, 'Commencer ', h('kbd', {}, 'Entrée'))));
      const sansDebut = raccourcis({ Enter: () => jouer() });
      nettoyer = () => sansDebut();
      let lance = false;
      function jouer() {
        if (lance) return;
        lance = true;
        sansDebut();
        let k = 0;
        let q = null;
        let secondes = res.detection.secondes;
        let finQ = 0;
        const zoneQ = h('div', { class: 'verif-jeu' });
        const temps = h('strong', {});
        const retour = h('div', { class: 'retour' });
        const bJuste = h('button', { class: 'btn', onclick: () => repondre(true) }, 'Juste ', h('kbd', {}, 'J'));
        const bFaux = h('button', { class: 'btn', onclick: () => repondre(false) }, 'Faux ', h('kbd', {}, 'F'));
        remplir(zone, h('h2', {}, '2. Juste ou faux ?'),
          h('p', { class: 'discret' }, 'Les unités, puis l\'ordre de grandeur. Sans refaire la colonne.'),
          h('div', { class: 'ruban-entete' }, temps), h('div', { class: 'disposition-verif' }, zoneQ, retour), h('div', { class: 'ligne' }, bJuste, bFaux));
        const suivante = () => {
          if (k >= parts.detection) { clearInterval(minuterie); sans(); res.detection.secondes = secondes; if (parts.feuille) feuille(); else terminer(); return; }
          k += 1;
          const col = colonne(5);
          q = { col, ...proposerResultat(col.lignes, col.resultat, undefined, { invisibles: 0.2 }) };
          remplir(zoneQ, colonneHTML(col, q.propose));
          finQ = performance.now() + secondes * 1000;
        };
        const repondre = async (rep) => {
          if (!q) return;
          const x = q;
          q = null;
          if (x.defaut === 'invisible') {
            // Ni juste ni faux : aucun contrôle ne pouvait la voir. Pas comptée, mais montrée.
            res.detection.invisibles = (res.detection.invisibles ?? 0) + 1;
            retour.className = 'retour';
            remplir(retour, h('div', {}, `${rep === false ? '✓ Faux, en effet' : 'Il était faux'} (le bon résultat : ${formaterNombre(x.col.resultat)}), et pourtant les deux contrôles passent : une tige du milieu est fausse. Les contrôles ne voient pas tout : à l'examen, s'il reste du temps, refaites la colonne dans l'autre sens. (Non compté.)`),
              h('div', { class: 'ligne', style: 'align-items:flex-start;gap:16px' }, colonneHTML(x.col, x.propose), etapesControles(x.col, x.propose)));
            suivante();
            return;
          }
          const juste = rep === x.juste;
          res.detection.total += 1;
          if (juste) res.detection.justes += 1; else res.detection.manquees.push({ col: x.col, propose: x.propose, juste: x.juste });
          await noterReponse(juste);
          secondes = apresDetection(secondes, juste);
          retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
          remplir(retour,
            h('div', {}, juste ? `✓ ${x.juste ? 'Juste.' : 'Faux, bien vu.'}` : `✗ ${rep === null ? 'Temps écoulé. ' : ''}${x.juste ? 'Il était juste' : `Il était faux (le bon résultat : ${formaterNombre(x.col.resultat)})`}. La colonne d'avant :`),
            juste ? null : h('div', { class: 'ligne', style: 'align-items:flex-start;gap:16px' }, colonneHTML(x.col, x.propose), etapesControles(x.col, x.propose)));
          suivante();
        };
        const minuterie = setInterval(() => {
          if (!q) return;
          const reste = Math.max(0, finQ - performance.now());
          temps.textContent = `${k} / ${parts.detection} · ${Math.ceil(reste / 1000)} s`;
          if (reste === 0) repondre(null);
        }, 100);
        const sans = raccourcis({ j: () => repondre(true), J: () => repondre(true), f: () => repondre(false), F: () => repondre(false) });
        suivante();
        nettoyer = () => { clearInterval(minuterie); sans(); };
      }
    }

    // ---------------------------------------------------------------- 3. mini-feuille, un seul chrono
    function feuille() {
      const lignes = 6;
      const cols = Array.from({ length: parts.feuille }, () => colonne(lignes));
      const allure = allureColonnes(d, { lignes, chiffres: chiffresCol });
      const limite = chronoFeuille(cols, allure);
      const premieres = cols.map(() => undefined);
      const jugements = cols.map(() => null);
      const saisies = cols.map((c, i) => {
        const s = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre petite', autocomplete: 'off' });
        // La première réponse donnée (pour compter les corrections) : à la première sortie de la case.
        s.addEventListener('change', () => { if (premieres[i] === undefined && s.value.trim()) premieres[i] = lireReponse(s.value); });
        s.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); s.dispatchEvent(new Event('change')); (saisies[i + 1] ?? s).focus(); } });
        return s;
      });
      const boutonsJugement = cols.map((_, i) => {
        const bon = h('button', { class: 'btn petit', onclick: () => juger(i, 'bonne') }, 'Bonne');
        const faux = h('button', { class: 'btn petit', onclick: () => juger(i, 'fausse') }, 'Fausse');
        return { bon, faux, el: h('div', { class: 'ligne jugement' }, bon, faux) };
      });
      const juger = (i, j) => {
        jugements[i] = jugements[i] === j ? null : j;
        boutonsJugement[i].bon.classList.toggle('actif', jugements[i] === 'bonne');
        boutonsJugement[i].faux.classList.toggle('actif', jugements[i] === 'fausse');
      };
      const temps = h('strong', {});
      const btn = h('button', { class: 'btn principal', onclick: () => conclure() }, 'J\'ai fini');
      remplir(zone, h('h2', {}, '3. Mini-feuille : calculer, puis juger ses réponses'),
        h('p', { class: 'discret' }, `Un seul chrono, ${limite} secondes, à votre allure sur des colonnes de ce genre (${allure.toLocaleString('fr-FR')} s par chiffre) plus 25 % pour relire. Calculez sur votre soroban, puis pour chaque réponse : « Bonne » ou « Fausse », avec les contrôles des unités et de l'ordre de grandeur. Vous pouvez corriger une réponse que vous jugez fausse.`),
        h('div', { class: 'ruban-entete' }, temps),
        h('div', { class: 'feuille-verif' }, cols.map((c, i) => h('div', { class: 'carte' }, h('div', { class: 'discret' }, `n° ${i + 1}`), colonneHTML(c), saisies[i], boutonsJugement[i].el))),
        h('div', { class: 'ligne' }, btn));
      saisies[0].focus();
      const finChrono = performance.now() + limite * 1000;
      const minuterie = setInterval(() => {
        const reste = Math.max(0, finChrono - performance.now());
        temps.textContent = `${Math.ceil(reste / 1000)} s`;
        if (reste === 0) conclure();
      }, 200);
      function conclure() {
        if (fini) return;
        clearInterval(minuterie);
        btn.disabled = true;
        const finales = saisies.map((s) => lireReponse(s.value));
        const b = bilanFeuille(cols.map((c, i) => ({ lignes: c.lignes, attendu: c.resultat, premiere: premieres[i] === undefined ? finales[i] : premieres[i], finale: finales[i], jugement: jugements[i] })));
        res.feuille = { ...b, allure, secondes: limite, utilise: Math.round(Math.min(limite, (performance.now() - (finChrono - limite * 1000)) / 1000)) };
        saisies.forEach((s, i) => { s.disabled = true; s.classList.add(finales[i] === cols[i].resultat ? 'ok' : 'ko'); });
        boutonsJugement.forEach((x, i) => { x.bon.disabled = true; x.faux.disabled = true; x.el.append(h('span', { class: 'discret' }, ` ${formaterNombre(cols[i].resultat)}`)); });
        terminer();
      }
      nettoyer = () => clearInterval(minuterie);
    }

    // ---------------------------------------------------------------- bilan (une seule fois)
    async function terminer() {
      if (fini && res.enregistre) return;
      fini = true;
      res.enregistre = true;
      const dureeMs = performance.now() - debut;
      const f = res.feuille;
      const total = res.lecture.total + res.detection.total + (f?.total ?? 0);
      const justes = res.lecture.justes + res.detection.justes + (f?.justesALaFin ?? 0);
      await enregistrerSession({ module: 'minaoshi', mode: 'seance', total, justes, dureeMs, reglages: { minutes } });
      const { manquees, ...detection } = res.detection;
      await noterVerification({ v: VERSION_VERIFICATION, date: aujourdhui(), lecture: res.lecture, detection: { ...detection, manquees: manquees.length }, feuille: f });
      const err = Object.entries(res.lecture.erreurs).sort((a, b) => b[1] - a[1]);
      const rappel = manquees.at(-1);
      zone.append(h('div', { class: 'carte bilan' },
        h('h2', {}, 'Bilan de la vérification'),
        h('p', {}, h('strong', {}, 'Lecture : '), `${res.lecture.justes} / ${res.lecture.total} ; la prochaine fois, ${pl(res.lecture.niveau.chiffres, 'chiffre')} affichés ${formaterDuree(res.lecture.niveau.duree)}.`,
          err.length ? ` Erreurs : ${err.map(([t, n]) => `${NOMS_LECTURE[t]} (${n})`).join(', ')}.` : ''),
        err.length && err[0][1] >= 2 ? h('p', { class: 'discret' }, CONSEILS_LECTURE[err[0][0]]) : null,
        h('p', {}, h('strong', {}, 'Juste ou faux : '), `${res.detection.justes} / ${res.detection.total} bien jugés ; ${res.detection.secondes.toLocaleString('fr-FR')} s par colonne la prochaine fois.${res.detection.invisibles ? ` Plus ${res.detection.invisibles} faute${res.detection.invisibles > 1 ? 's' : ''} invisible${res.detection.invisibles > 1 ? 's' : ''} aux contrôles, montrée${res.detection.invisibles > 1 ? 's' : ''} sans compter.` : ''}`),
        rappel ? h('div', {}, h('p', {}, h('strong', {}, 'Ce qu\'il fallait regarder, sur votre dernière erreur :')),
          h('div', { class: 'ligne', style: 'align-items:flex-start;gap:16px' }, colonneHTML(rappel.col, rappel.propose), etapesControles(rappel.col, rappel.propose))) : null,
        f ? h('p', {}, h('strong', {}, 'Mini-feuille : '), `${f.justesALaFin} / ${f.total} justes à la fin, en ${f.utilise} s sur ${f.secondes}. `,
          f.faussesAuDepart ? `${pl(f.faussesAuDepart, 'réponse')} fausse${f.faussesAuDepart > 1 ? 's' : ''} : ${f.detectees} détectée${f.detectees > 1 ? 's' : ''}, ${f.manquees} manquée${f.manquees > 1 ? 's' : ''}${f.invisibles ? `, ${f.invisibles} que les contrôles ne pouvaient pas voir (non reprochée${f.invisibles > 1 ? 's' : ''})` : ''}. ` : 'Aucune réponse fausse. ',
          f.faussesAlertes ? `${pl(f.faussesAlertes, 'bonne réponse')} jugée${f.faussesAlertes > 1 ? 's' : ''} fausse${f.faussesAlertes > 1 ? 's' : ''}. ` : '',
          f.cassees ? `${pl(f.cassees, 'bonne réponse')} changée${f.cassees > 1 ? 's' : ''} à tort. ` : '',
          f.nonJugees ? `${pl(f.nonJugees, 'réponse')} non jugée${f.nonJugees > 1 ? 's' : ''}.` : '') : null,
        h('p', { class: 'discret' }, f?.faussesAlertes || f?.cassees ? 'Une réponse se juge fausse seulement si un contrôle la contredit : un doute seul ne suffit pas.' : 'Les contrôles des unités et de l\'ordre de grandeur ne coûtent que quelques secondes par colonne : en examen, faites-les à la fin, s\'il reste du temps.'),
        h('button', { class: 'btn principal', onclick: () => app.aller('seance') }, 'Retour à la séance')));
    }

    lecture();
    return () => nettoyer();
  },
};
