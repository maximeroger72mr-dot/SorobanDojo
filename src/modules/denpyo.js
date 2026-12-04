/**
 * 0.54 (audit des exercices 0.51) : le denpyōzan (伝票算) en exercice. Il n'existait qu'à l'intérieur des
 * épreuves Zenkoren (matière au choix du 3e au 1er kyū, et des dan). Une liasse de 20 bordereaux de
 * 5 lignes ; chaque problème additionne UNE ligne sur 10 bordereaux qui se suivent : on tourne les
 * feuillets (flèches, Page suivante / Page précédente), l'œil ne lit qu'une ligne par feuillet.
 * Chronomètre (pas de limite) : le format officiel des kyū n'est pas publié (voir core/denpyo.js).
 */

import { genererDenpyo } from '../core/denpyo.js';
import { enregistrerSession } from '../core/progression.js';
import { creerFeuille } from '../ui/feuille.js';
import { h, formaterDuree, formaterPourcent, remplir } from '../ui/dom.js';

const reglages = { nombre: 5, chiffres: '3-4' };
const PLAGES = { '2-3': [2, 3], '3-4': [3, 4], '3-5': [3, 5], '3-7': [3, 7] };

export default {
  id: 'denpyo',
  titre: 'Denpyō (伝票算)',
  monter(el) {
    let feuille = null;
    function accueil() {
      feuille?.detruire?.();
      feuille = null;
      remplir(el);
      const nb = h('select', { onchange: (e) => { reglages.nombre = Number(e.target.value); } }, [5, 10, 15].map((n) => h('option', { value: n }, `${n} problèmes`)));
      nb.value = String(reglages.nombre);
      const ch = h('select', { onchange: (e) => { reglages.chiffres = e.target.value; } }, Object.keys(PLAGES).map((k) => h('option', { value: k }, `nombres de ${k.replace('-', ' à ')} chiffres${k === '3-7' ? ' (dan)' : ''}`)));
      ch.value = reglages.chiffres;
      el.append(h('h1', {}, 'Denpyō (伝票算)'),
        h('p', { class: 'discret' }, 'L\'addition de bordereaux, matière au choix des examens Zenkoren (du 3e au 1er kyū, et en dan). Une liasse de 20 bordereaux de 5 lignes. Chaque problème additionne une seule ligne (par exemple la ligne 3) sur 10 bordereaux à la suite.'),
        h('div', { class: 'carte vitesse' }, h('strong', {}, 'La technique'), h('ul', {},
          h('li', {}, 'La main gauche tourne les feuillets (ici : les flèches, ou Page suivante / Page précédente), la main droite reste sur le soroban.'),
          h('li', {}, 'L\'œil va droit à la ligne demandée, toujours à la même hauteur : on ne lit rien d\'autre sur le bordereau.'),
          h('li', {}, 'Comptez les feuillets en tournant (1 à 10) : un bordereau sauté ou compté deux fois est l\'erreur classique.'))),
        h('div', { class: 'reglages' }, nb, ch, h('button', { class: 'btn principal', onclick: () => lancer() }, 'Commencer')));
    }
    function lancer() {
      const [min, max] = PLAGES[reglages.chiffres];
      const { liasse, problemes } = genererDenpyo({ nb: reglages.nombre, min, max });
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, '← Denpyō'), h('h1', {}, 'Denpyō (伝票算)'));
      feuille = creerFeuille(el, {
        titre: `Denpyō · ${reglages.nombre} problèmes`,
        sections: [{ titre: 'Addition de bordereaux', liasse, problemes }],
        minutes: null,
        surFin: (b) => {
          enregistrerSession({ module: 'denpyo', mode: reglages.chiffres, reglages: { ...reglages }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          return h('div', { class: 'carte bilan' }, h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
            h('p', {}, `Réussite ${formaterPourcent(b.justes, b.total)} · ${formaterDuree(b.dureeMs / Math.max(1, b.total))} par problème.`),
            h('p', { class: 'discret' }, b.justes < b.total ? 'Une réponse fausse au denpyō, c\'est souvent un feuillet sauté ou compté deux fois : comptez-les en tournant.' : 'Tout juste : passez à des nombres plus longs, ou à 15 problèmes.'),
            h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => lancer() }, 'Une autre liasse'), h('button', { class: 'btn', onclick: () => accueil() }, 'Réglages')));
        },
      });
    }
    accueil();
    return () => feuille?.detruire?.();
  },
};
