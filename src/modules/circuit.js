/**
 * Le circuit (0.61, voir core/circuit.js) : planches, lièvre et marathon mêlés, le plus de points
 * possible en 7 minutes, au format de l'examen de son niveau (2 chiffres au plus), sur les gestes
 * des leçons validées. Proposé en complément de la séance une fois sur trois ; toujours ouvert ici.
 */

import { CIRCUIT, formatCircuit, creerCircuit, cleCircuit, cleLievreCircuit, pointsColonne, chiffresLievre } from '../core/circuit.js';
import { cadenceAuFormat } from '../core/lievreEscalier.js';
import { genererColonneVariee, creerMemoire } from '../core/generateur.js';
import { enregistrerSession, proposerMeilleurScore, progression, niveauLievre, memoriserLievre } from '../core/progression.js';
import { contraintes, motifsAppris } from './planches.js';
import { creerSerie } from '../ui/serie.js';
import { creerLievre, cadenceDepart } from '../ui/lievre.js';
import { creerMarathon } from '../ui/marathon.js';
import { h, remplir } from '../ui/dom.js';

const NOMS = { planche: 'Planche', lievre: 'Lièvre', marathon: 'Marathon' };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const sec = (x) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} s`;

export default {
  id: 'circuit',
  titre: 'Circuit',
  monter(el) {
    let courant = null;
    let minuterie = null;
    let suite = null;
    const memoire = creerMemoire(8);
    const arreter = () => { clearInterval(minuterie); minuterie = null; clearTimeout(suite); suite = null; courant?.detruire(); courant = null; };

    function accueil() {
      arreter();
      el.classList.remove('en-exercice');
      const d = progression();
      const f = formatCircuit(d);
      remplir(el, h('h1', {}, 'Circuit'),
        h('p', { class: 'discret chapeau' }, `Planches, lièvre et marathon mêlés : le plus de points possible en ${CIRCUIT.minutes} minutes. Changer de mode à chaque exercice oblige à se réadapter, comme dans un sujet d'examen : on retient mieux qu'en faisant les exercices par blocs.`));
      if (!f) {
        el.append(h('div', { class: 'carte' }, h('p', {}, 'Le circuit s\'ouvre avec le premier examen (20e kyū) : validez d\'abord les premières leçons.')));
        return;
      }
      const rec = d.records[cleCircuit(f)];
      const c = creerCircuit(f, { cadence: 1 });
      el.append(h('div', { class: 'carte presentation-examen' },
        h('h2', { style: 'margin-top:0' }, `${CIRCUIT.minutes} minutes · nombres de ${pluriel(f.chiffres, 'chiffre')}`),
        h('table', { class: 'contenu-examen' },
          h('tr', {}, h('th', {}, 'Planche'), h('td', {}, 'une colonne, à votre rythme')),
          h('tr', {}, h('th', {}, 'Lièvre'), h('td', {}, `${CIRCUIT.colonnesLievre} colonnes au rythme du surligneur`)),
          h('tr', {}, h('th', {}, 'Marathon'), h('td', {}, `${CIRCUIT.tranchesMarathon} sous-totaux sans remettre le soroban à zéro`))),
        h('p', {}, h('strong', {}, 'Ordre : '), 'planche, lièvre, planche, marathon, et ainsi de suite.'),
        h('p', {}, h('strong', {}, 'Points : '), `chaque colonne juste (ou sous-total juste) vaut ses chiffres à poser : lignes × chiffres (${pointsColonne(f.lignes, f.chiffres)} points pour ${f.lignes} lignes de ${pluriel(f.chiffres, 'chiffre')}). Une erreur : 0 point. Pas de bouton « passer ».`),
        h('p', {}, h('strong', {}, 'Difficulté : '), `départ à ${c.paliers[0]} lignes ; 2 justes d'affilée, une ligne de plus (jusqu'à ${c.paliers.at(-1)}) ; une erreur, une marche en dessous. Les longues colonnes rapportent plus. Le lièvre travaille la vitesse : un chiffre de moins (${pluriel(chiffresLievre(f), 'chiffre')}), départ prudent, puis 10 % plus vite à chaque colonne juste jusqu'à la première erreur ; ensuite 5 % plus vite par colonne juste, 10 % plus lent sur une erreur. Sa cadence est gardée d'un circuit à l'autre.`),
        h('p', { class: 'discret' }, 'Les gestes sont ceux de vos leçons validées. À la fin du temps, l\'exercice en cours ne compte pas.'),
        rec ? h('p', {}, h('strong', {}, 'Votre record : '), `${rec.points} points`, rec.date ? ` (le ${new Date(`${rec.date}T12:00`).toLocaleDateString('fr-FR')})` : '') : null,
        h('div', { class: 'ligne' }, h('button', { class: 'btn principal grand-bouton', onclick: () => lancer(f) }, 'Commencer le circuit'))));
    }

    function lancer(f) {
      arreter();
      const d = progression();
      // 0.61.2 : lièvre un chiffre sous le format, départ prudent : la cadence gardée du circuit + 10 %,
      // sinon la vitesse mesurée à ce nombre de chiffres + 20 %, sinon un départ lent. L'approche accélère vite.
      const cL = chiffresLievre(f);
      const garde = niveauLievre(cleLievreCircuit(cL))?.cadence;
      const mesure = cadenceAuFormat(d, cL);
      const cadence0 = garde ? garde * CIRCUIT.repriseLievre : mesure ? mesure * CIRCUIT.margeLievre : cadenceDepart(null, cL);
      const circuit = creerCircuit(f, { cadence: cadence0 });
      const appris = motifsAppris();
      const amis = [...appris].filter((x) => !x.endsWith(':direct'));
      const c = contraintes('appris');
      const finMs = performance.now() + CIRCUIT.minutes * 60000;
      const temps = h('strong', { class: 'chrono-feuille' });
      const score = h('strong', {});
      const info = h('span', { class: 'discret' });
      const zone = h('div', {});
      el.classList.add('en-exercice');
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, '← Circuit'), h('h1', { class: 'lecteur' }, 'Circuit'),
        h('div', { class: 'ruban-entete entete-circuit' }, temps, score, info), zone);
      const debut = performance.now();
      let fini = false;
      const majEntete = (type) => {
        const r = Math.max(0, finMs - performance.now());
        temps.textContent = `${Math.floor(r / 60000)}:${String(Math.floor((r % 60000) / 1000)).padStart(2, '0')}`;
        temps.classList.toggle('urgent', r < 30000);
        score.textContent = `${circuit.bilan.points} points`;
        if (type) { const n = circuit.niveau; info.textContent = `${NOMS[type]} · ${n.lignes} lignes à ${pluriel(type === 'lievre' ? n.chiffresLievre : n.chiffres, 'chiffre')}${type === 'lievre' ? ` · ${sec(n.cadence)} par ligne${n.approche ? ' · il cherche votre allure' : ''}` : ''}`; }
      };
      minuterie = setInterval(() => { majEntete(); if (performance.now() >= finMs) terminer(); }, 250);

      const noter = (type, juste, n) => { circuit.resultat(type, juste, n.lignes, n.chiffres); majEntete(); };
      const enchainer = (ms) => { if (!fini) suite = setTimeout(suivant, ms); };

      function suivant() {
        courant?.detruire();
        courant = null;
        if (fini) return;
        remplir(zone);
        const n = circuit.prochain();
        majEntete(n.type);
        if (n.type === 'planche') {
          courant = creerSerie(zone, {
            generer: () => genererColonneVariee({ chiffres: n.chiffres, lignes: n.lignes, autorises: appris, cibles: amis.length ? amis : [...appris], longueurFixe: n.chiffres >= 2 }, memoire),
            nombre: 1,
            defi: true,
            surFin: (b) => { noter('planche', b.justes === 1, n); enchainer(400); },
          });
        } else if (n.type === 'lievre') {
          const l = creerLievre(zone, {
            contraintes: c, chiffres: n.chiffresLievre, lignes: n.lignes, cadence: n.cadence, metronome: false,
            fixe: true, colonnes: CIRCUIT.colonnesLievre, erreursMax: 99,
            surColonne: (juste) => noter('lievre', juste, { ...n, chiffres: n.chiffresLievre }),
            cadenceSuivante: () => { majEntete('lievre'); return circuit.niveau.cadence; },
            surFin: () => enchainer(1200),
          });
          courant = l;
          l.demarrer();
        } else {
          courant = creerMarathon(zone, {
            contraintes: c, chiffres: n.chiffres, objectif: CIRCUIT.tranchesMarathon * n.lignes, tranche: n.lignes, sansJoker: true, recordMs: null,
            surFin: (b) => { for (const r of b.resultats) noter('marathon', r.juste, n); enchainer(300); },
          });
        }
      }

      async function terminer() {
        if (fini) return;
        fini = true;
        arreter();
        el.classList.remove('en-exercice');
        const b = circuit.bilan;
        const dureeMs = performance.now() - debut;
        if (b.parType.lievre) await memoriserLievre(cleLievreCircuit(chiffresLievre(f)), b.niveau.cadence);
        await enregistrerSession({ module: 'circuit', mode: 'circuit', reglages: { chiffres: f.chiffres, lignes: f.lignes, points: b.points, lignesMax: b.lignesMax }, total: b.total, justes: b.justes, dureeMs });
        const ancien = progression().records[cleCircuit(f)]?.points ?? null;
        const nouveau = await proposerMeilleurScore(cleCircuit(f), b.points, { justes: b.justes, total: b.total, lignesMax: b.lignesMax });
        remplir(el, h('h1', {}, 'Circuit'),
          h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${b.points} points`),
            nouveau ? h('p', { class: 'retour ok' }, ancien !== null ? `Nouveau record (avant : ${ancien} points).` : 'Premier record posé : à battre la prochaine fois.') : ancien !== null ? h('p', { class: 'discret' }, `Record : ${ancien} points.`) : null,
            h('p', {}, `${b.justes} juste${b.justes > 1 ? 's' : ''} sur ${b.total} · plus haute marche : ${b.lignesMax} lignes à ${pluriel(f.chiffres, 'chiffre')}`),
            h('table', { class: 'contenu-examen' }, Object.entries(b.parType).map(([type, x]) => h('tr', {},
              h('th', {}, NOMS[type]), h('td', {}, `${x.justes} / ${x.total} juste${x.justes > 1 ? 's' : ''}`), h('td', {}, `${x.points} points`)))),
            h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => lancer(f) }, 'Un autre circuit'), h('button', { class: 'btn', onclick: () => accueil() }, 'Retour'))));
      }

      majEntete();
      suivant();
    }

    accueil();
    return () => arreter();
  },
};
