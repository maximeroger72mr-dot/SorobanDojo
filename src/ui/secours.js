/**
 * 0.64 : écran de secours. Il s'affiche quand la sauvegarde est illisible, ou quand l'accueil ne peut pas
 * s'ouvrir : au lieu d'un écran blanc, exporter ce qui existe, revenir à une copie, ou importer un export.
 */

import { h, remplir } from './dom.js';
import { telechargerTexte } from './exporter.js';
import { exporterDonnees, restaurerCopie, aujourdhui, CLE_STOCKAGE, sauvegardePerdue } from '../core/progression.js';
import { ouvrirImport } from './importer.js';

const jourLong = (j) => new Date(`${j}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/** Boutons « revenir à la copie du… » (écran de secours et Réglages). */
export function boutonsCopies(copies, apres, erreur) {
  return copies.map((j) => h('button', { class: 'btn', onclick: async () => {
    if (!window.confirm(`Revenir à la copie du ${jourLong(j)} ? Ce qui a été fait depuis ce jour ne sera plus dans votre progression (elle est gardée 30 jours, dans Réglages).`)) return;
    try { await restaurerCopie(j); apres(); } catch (e) { erreur.textContent = e.message; }
  } }, `Copie du ${jourLong(j)}`));
}

export function ecranSecours(zone, { erreur, copies, continuer }) {
  const message = h('p', { class: 'retour erreur', role: 'alert' });
  const exporter = () => {
    // Version navigateur : le texte brut, même illisible, peut encore être réparé à la main.
    const cle = sauvegardePerdue() ? Object.keys(globalThis.localStorage ?? {}).filter((k) => k.startsWith(`${CLE_STOCKAGE}-illisible-`)).sort().at(-1) : null;
    const brut = cle ? globalThis.localStorage.getItem(cle) : null;
    telechargerTexte(brut || exporterDonnees(), `soroban-secours-${aujourdhui()}.json`);
  };
  const essayer = () => { try { continuer(); } catch (e) { message.textContent = `L'accueil ne s'ouvre toujours pas (${e.message}).`; } };
  remplir(zone,
    h('h1', {}, 'Votre progression n\'a pas pu être lue'),
    h('div', { class: 'carte avis' },
      h('p', {}, erreur ? `L'accueil n'a pas pu s'ouvrir (${erreur.message}). Vos données n'ont pas été effacées.`
        : 'Le fichier de sauvegarde est abîmé. Il a été mis de côté, sans être effacé.'),
      copies.length ? [h('p', {}, h('strong', {}, 'Le plus simple : '), 'revenir à la dernière copie automatique.'), h('div', { class: 'ligne' }, ...boutonsCopies(copies, essayer, message))] : null,
      h('div', { class: 'ligne', style: 'margin-top:12px' },
        h('button', { class: 'btn', onclick: () => ouvrirImport(essayer) }, 'Importer une sauvegarde'),
        h('button', { class: 'btn', onclick: exporter }, 'Exporter ce qui existe'),
        h('button', { class: 'btn', onclick: essayer }, erreur ? 'Réessayer' : 'Repartir de zéro')),
      message));
}
