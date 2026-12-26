/** 0.64 : importer une sauvegarde : on montre ce qu'elle contient, et ce que l'on perdrait, avant d'agir. */

import { h, remplir } from './dom.js';
import { ouvrirDialogue } from './panneauDemo.js';
import { importerDonnees, apercuImport } from '../core/progression.js';

const jour = (j) => new Date(`${j}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const plur = (n, mot) => `${n.toLocaleString('fr-FR')} ${mot}${n > 1 ? 's' : ''}`;

export function ouvrirImport(apres) {
  ouvrirDialogue('Importer une sauvegarde', 'Choisissez un fichier .json exporté, ou collez le texte copié.', (corps) => {
    const fichier = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Fichier de sauvegarde' });
    const zone = h('textarea', { class: 'zone-import', placeholder: 'ou collez ici le texte de la sauvegarde', 'aria-label': 'Texte de la sauvegarde' });
    const mode = h('select', { 'aria-label': 'Fusionner ou remplacer', onchange: () => montrer() }, h('option', { value: 'fusionner' }, 'Fusionner avec mes données (garder le meilleur des deux)'), h('option', { value: 'remplacer' }, 'Remplacer mes données'));
    const contenu = h('div', { role: 'status' });
    const erreur = h('p', { class: 'retour erreur' });
    const bouton = h('button', { class: 'btn principal', disabled: true, onclick: async (e) => {
      const dialogue = e.target.closest('dialog');
      try {
        const a = apercuImport(zone.value);
        if (mode.value === 'remplacer' && !window.confirm(`Remplacer toutes vos données actuelles par cette sauvegarde ?${a.perdues ? ` ${plur(a.perdues, 'série')} d'ici n'y ${a.perdues > 1 ? 'sont' : 'est'} pas.` : ''}`)) return;
        await importerDonnees(zone.value, mode.value);
        dialogue.close();
        apres();
      } catch (err) {
        erreur.textContent = err.message;
      }
    } }, 'Importer');
    function montrer() {
      remplir(contenu);
      erreur.textContent = '';
      bouton.disabled = true;
      if (!zone.value.trim()) return;
      try {
        const a = apercuImport(zone.value);
        remplir(contenu, h('p', {}, h('strong', {}, 'Cette sauvegarde : '), a.seances ? `${plur(a.seances, 'série')}, du ${jour(a.premiere)} au ${jour(a.derniere)}` : 'aucune série', ` · ${plur(a.lecons, 'leçon')} validée${a.lecons > 1 ? 's' : ''}.`),
          h('p', { class: mode.value === 'remplacer' && a.perdues ? 'retour erreur' : 'discret' }, !a.perdues ? 'Elle contient toutes vos séries actuelles.'
            : mode.value === 'remplacer' ? `Attention : ${plur(a.perdues, 'série')} sur vos ${a.actuelles.toLocaleString('fr-FR')} actuelles n'y ${a.perdues > 1 ? 'sont' : 'est'} pas, et ${a.perdues > 1 ? 'seraient retirées' : 'serait retirée'}.`
              : `${plur(a.perdues, 'série')} d'ici n'y ${a.perdues > 1 ? 'sont' : 'est'} pas : la fusion les garde.`),
          h('p', { class: 'discret' }, 'Votre progression actuelle est gardée 30 jours : vous pourrez annuler l\'import dans Réglages.'));
        bouton.disabled = false;
      } catch (err) {
        erreur.textContent = err.message;
      }
    }
    fichier.addEventListener('change', async () => { zone.value = await fichier.files[0]?.text() ?? ''; montrer(); });
    zone.addEventListener('input', montrer);
    corps.append(fichier, zone, contenu, h('div', { class: 'ligne' }, mode, bouton), erreur);
    return null;
  });
}
