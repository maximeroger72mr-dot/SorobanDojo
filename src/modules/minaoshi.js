/**
 * 0.49 : Vérification (見直し, mi-naoshi), proposée par la séance le mercredi et le samedi. Trois
 * parties enchaînées (voir core/minaoshi.js) : lecture éclair du soroban, juste ou faux chronométré,
 * mini-feuille avec relecture. Le but : détecter vite ses erreurs en situation d'examen, sans refaire
 * les colonnes ; et lire juste le résultat sur son soroban.
 */

import { Soroban } from '../core/soroban.js';
import { SorobanVue } from '../ui/sorobanVue.js';
import { genererColonneVariee, creerMemoire } from '../core/generateur.js';
import { proposerResultat, calculUnites, chiffreUnites, estimation } from '../core/controles.js';
import { famille } from '../core/motifs.js';
import { motifsAppris, chiffresAppris } from '../core/parcours.js';
import { progression, enregistrerSession, noterReponse, noterVerification, aujourdhui } from '../core/progression.js';
import { lireReponse } from '../core/nombres.js';
import { lectureRecente } from '../core/lectureResultat.js';
import { nombreALire, classerLecture, CONSEILS_LECTURE, apresLecture, apresDetection, departVerification, bilanRelecture, partsVerification } from '../core/minaoshi.js';
import { h, raccourcis, formaterNombre, formaterDuree, remplir } from '../ui/dom.js';

const NOMS_LECTURE = { celeste: 'céleste mal lue', zero: 'zéro sauté ou ajouté', inversion: 'chiffres inversés', longueur: 'longueur fausse', autre: 'autre' };
const colonneHTML = (col, propose = null) => h('table', { class: 'colonne' },
  col.lignes.map((l, i) => h('tr', {}, h('td', { class: 'signe' }, i > 0 && l.op === '-' ? '−' : ''), h('td', {}, formaterNombre(l.n)))),
  propose === null ? null : h('tr', { class: 'total' }, h('td', { class: 'signe' }, '='), h('td', {}, h('strong', {}, formaterNombre(propose)))));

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
    const res = { lecture: { justes: 0, total: 0, erreurs: {}, niveau: depart.lecture }, detection: { justes: 0, total: 0, secondes: depart.secondes }, relecture: null };
    let nettoyer = () => {};

    el.append(h('h1', {}, 'Vérification (見直し)'),
      h('p', { class: 'discret' }, `En examen, on n'a pas le temps de refaire une colonne : il faut lire juste son soroban, et repérer vite un résultat suspect. ${parts.feuille ? 'Trois' : 'Deux'} parties : lecture éclair, juste ou faux${parts.feuille ? ', puis une mini-feuille avec relecture' : ''}.`));
    const zone = h('div', {});
    el.append(zone);

    // ---------------------------------------------------------------- 1. lecture éclair
    function lecture() {
      let niveau = { ...res.lecture.niveau };
      let k = 0;
      let cible = null;
      let phase = 'montre';
      const tiges = 13;
      const s = new Soroban(tiges);
      const zoneS = h('div', { class: 'lecture-eclair' });
      const vue = new SorobanVue(zoneS, s, { interactif: false });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'le nombre lu' });
      const info = h('p', { class: 'discret' });
      const retour = h('div', { class: 'retour' });
      remplir(zone, h('h2', {}, '1. Lecture éclair'),
        h('p', { class: 'discret' }, 'Le soroban s\'affiche un instant : tapez le nombre, puis Entrée. Lisez par groupes de 3 tiges (les points de la barre), et comptez les chiffres avant de taper.'),
        info, zoneS, h('div', { class: 'ligne' }, saisie), retour);
      const suivant = () => {
        if (k >= parts.lecture) { vue.detruire(); sans(); detection(); return; }
        k += 1;
        cible = nombreALire(niveau.chiffres);
        s.definirValeur(cible.n);
        zoneS.style.visibility = 'visible';
        saisie.value = '';
        saisie.disabled = true;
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
      nettoyer = () => { sans(); vue.detruire(); };
    }

    // ---------------------------------------------------------------- 2. juste ou faux chronométré
    function detection() {
      let k = 0;
      let q = null;
      let secondes = res.detection.secondes;
      let fin = 0;
      let minuterie = null;
      const zoneQ = h('div', { class: 'verif-jeu' });
      const temps = h('strong', {});
      const retour = h('div', { class: 'retour' });
      const bJuste = h('button', { class: 'btn', onclick: () => repondre(true) }, 'Juste ', h('kbd', {}, 'J'));
      const bFaux = h('button', { class: 'btn', onclick: () => repondre(false) }, 'Faux ', h('kbd', {}, 'F'));
      remplir(zone, h('h2', {}, '2. Juste ou faux ?'),
        h('p', { class: 'discret' }, 'Sans refaire la colonne : les chiffres des unités (le résultat doit finir pareil), puis l\'ordre de grandeur. Le temps par colonne raccourcit quand vous avez juste.'),
        h('div', { class: 'ruban-entete' }, temps), zoneQ, h('div', { class: 'ligne' }, bJuste, bFaux), retour);
      const suivante = () => {
        if (k >= parts.detection) { clearInterval(minuterie); sans(); res.detection.secondes = secondes; if (parts.feuille) feuille(); else terminer(); return; }
        k += 1;
        const col = colonne(5);
        q = { col, ...proposerResultat(col.lignes, col.resultat) };
        remplir(zoneQ, colonneHTML(col, q.propose));
        fin = performance.now() + secondes * 1000;
      };
      const repondre = async (rep) => {
        if (!q) return;
        const x = q;
        q = null;
        const juste = rep === x.juste;
        res.detection.total += 1;
        if (juste) res.detection.justes += 1;
        await noterReponse(juste);
        secondes = apresDetection(secondes, juste);
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retour.textContent = juste ? `✓ ${x.juste ? 'Juste.' : 'Faux, bien vu.'}`
          : `✗ ${rep === null ? 'Trop tard. ' : ''}${x.juste ? `C'était juste (${formaterNombre(x.col.resultat)}).` : `C'était faux : ${formaterNombre(x.col.resultat)}.`} Unités : ${calculUnites(x.col.lignes)}, donc le résultat finit par ${chiffreUnites(x.col.lignes)}. Ordre de grandeur : environ ${formaterNombre(estimation(x.col.lignes))}.`;
        suivante();
      };
      minuterie = setInterval(() => {
        if (!q) return;
        const reste = Math.max(0, fin - performance.now());
        temps.textContent = `${k} / ${parts.detection} · ${Math.ceil(reste / 1000)} s`;
        if (reste === 0) repondre(null);
      }, 100);
      const sans = raccourcis({ j: () => repondre(true), J: () => repondre(true), f: () => repondre(false), F: () => repondre(false) });
      suivante();
      nettoyer = () => { clearInterval(minuterie); sans(); };
    }

    // ---------------------------------------------------------------- 3. mini-feuille avec relecture
    function feuille() {
      const lignes = 6;
      const cols = Array.from({ length: parts.feuille }, () => colonne(lignes));
      // Temps : 2,2 s par chiffre, 10 % de moins (comme un examen, où le temps manque un peu).
      const limite = Math.round(cols.reduce((t, c) => t + c.lignes.reduce((u, l) => u + String(l.n).length, 0) * 2.2, 0) * 0.9);
      const relire = 20 + 5 * cols.length;
      const saisies = cols.map(() => h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre petite', autocomplete: 'off' }));
      const temps = h('strong', {});
      const consigne = h('p', { class: 'discret' }, `Calculez les ${cols.length} colonnes sur votre soroban, en ${limite} secondes. Ensuite, ${relire} secondes de relecture : corrigez ce qui vous semble faux, avec les contrôles rapides, sans refaire les colonnes.`);
      const btn = h('button', { class: 'btn principal' }, 'J\'ai fini');
      remplir(zone, h('h2', {}, '3. Mini-feuille et relecture'), consigne, h('div', { class: 'ruban-entete' }, temps),
        h('div', { class: 'feuille-verif' }, cols.map((c, i) => h('div', { class: 'carte' }, h('div', { class: 'discret' }, `n° ${i + 1}`), colonneHTML(c), saisies[i]))), h('div', { class: 'ligne' }, btn));
      saisies[0].focus();
      let phase = 'calcul';
      let avant = null;
      let finPhase = performance.now() + limite * 1000;
      const lire = () => saisies.map((s) => lireReponse(s.value));
      const passerRelecture = () => {
        avant = lire();
        phase = 'relecture';
        finPhase = performance.now() + relire * 1000;
        consigne.textContent = 'Relecture : pour chaque colonne, les unités puis l\'ordre de grandeur. Corrigez une réponse seulement si un contrôle la contredit.';
        btn.textContent = 'Terminer la relecture';
      };
      const conclure = () => {
        clearInterval(minuterie);
        const apres = lire();
        const b = bilanRelecture(cols.map((c, i) => ({ attendu: c.resultat, avant: avant[i], apres: apres[i] })));
        res.relecture = b;
        saisies.forEach((s, i) => { s.disabled = true; s.classList.add(apres[i] === cols[i].resultat ? 'ok' : 'ko'); s.title = `Résultat : ${formaterNombre(cols[i].resultat)}`; });
        terminer();
      };
      btn.onclick = () => (phase === 'calcul' ? passerRelecture() : conclure());
      const minuterie = setInterval(() => {
        const reste = Math.max(0, finPhase - performance.now());
        temps.textContent = `${phase === 'calcul' ? 'Calcul' : 'Relecture'} : ${Math.ceil(reste / 1000)} s`;
        if (reste === 0) { if (phase === 'calcul') passerRelecture(); else conclure(); }
      }, 200);
      nettoyer = () => clearInterval(minuterie);
    }

    // ---------------------------------------------------------------- bilan
    async function terminer() {
      const dureeMs = performance.now() - debut;
      const total = res.lecture.total + res.detection.total + (res.relecture?.total ?? 0);
      const justes = res.lecture.justes + res.detection.justes + (res.relecture?.justesApres ?? 0);
      await enregistrerSession({ module: 'minaoshi', mode: 'seance', total, justes, dureeMs, reglages: { minutes } });
      await noterVerification({ date: aujourdhui(), lecture: res.lecture, detection: res.detection, relecture: res.relecture });
      const err = Object.entries(res.lecture.erreurs).sort((a, b) => b[1] - a[1]);
      const r = res.relecture;
      zone.append(h('div', { class: 'carte bilan' },
        h('h2', {}, 'Bilan de la vérification'),
        h('p', {}, h('strong', {}, 'Lecture : '), `${res.lecture.justes} / ${res.lecture.total}, jusqu'à ${res.lecture.niveau.chiffres} chiffres affichés ${formaterDuree(res.lecture.niveau.duree)}.`,
          err.length ? ` Erreurs : ${err.map(([t, n]) => `${NOMS_LECTURE[t]} (${n})`).join(', ')}.` : ''),
        h('p', {}, h('strong', {}, 'Détection : '), `${res.detection.justes} / ${res.detection.total} bien jugés, ${res.detection.secondes} s par colonne à la fin.`),
        r ? h('p', {}, h('strong', {}, 'Relecture : '), r.fautesAvant
          ? `${r.fautesAvant} faute${r.fautesAvant > 1 ? 's' : ''} avant relecture : ${r.detectees} détectée${r.detectees > 1 ? 's' : ''}, ${r.manquees} manquée${r.manquees > 1 ? 's' : ''}`
          : 'aucune faute avant relecture', r.cassees ? `, et ${r.cassees} bonne${r.cassees > 1 ? 's' : ''} réponse${r.cassees > 1 ? 's' : ''} changée${r.cassees > 1 ? 's' : ''} à tort.` : '.',
        ` Effet de la relecture : ${r.gain > 0 ? `+${r.gain}` : r.gain} point${Math.abs(r.gain) > 1 ? 's' : ''}.`) : null,
        h('p', { class: 'discret' }, err.length && err[0][1] >= 2 ? CONSEILS_LECTURE[err[0][0]] : r?.cassees ? 'Une réponse ne se change que si un contrôle la contredit : un doute seul ne suffit pas.' : 'Les contrôles des unités et de l\'ordre de grandeur ne coûtent que quelques secondes par colonne : faites-les en fin d\'épreuve, s\'il reste du temps.'),
        h('button', { class: 'btn principal', onclick: () => app.aller('seance') }, 'Retour à la séance')));
    }

    lecture();
    return () => nettoyer();
  },
};
