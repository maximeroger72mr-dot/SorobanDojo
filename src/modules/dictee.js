/**
 * Dictée de nombres (読上算, yomiage-zan) : l'ordinateur lit une colonne de nombres à voix haute,
 * l'élève calcule sur son soroban (ou de tête) en écoutant, puis tape le résultat.
 * But : travailler à l'oreille. Débit, pause entre les nombres et voix réglables.
 *
 * 0.51 : chaque erreur ralentit la dictée suivante ; deux erreurs de suite font redescendre d'un
 * palier tout de suite (voir dicteeApresReponse). Une série quittée en cours est enregistrée.
 *
 * 0.62 : « Je suis perdu » (pendant la lecture ou avant de répondre) : la voix s'arrête, on redescend
 * d'un palier tout de suite ; quitter en pleine dictée compte de même (avant, rien n'était gardé : on
 * retombait sur le même palier trop dur). Après plus de 3 jours sans dictée, la série commence un
 * palier en dessous (échauffement).
 *
 * Lecture : « On commence. », puis chaque nombre (« moins … » pour une soustraction),
 * puis « C'est tout. ». Les nombres restent dictables : 1 à 10 chiffres (4 avant la 0.38, 6 avant la 0.40.2).
 */

import { repliPermis } from '../core/permis.js';
import { genererColonne, genererColonneVariee, creerMemoire } from '../core/generateur.js';

const memoire = creerMemoire(6);
import { famille } from '../core/motifs.js';
import { motifsAppris, chiffresTravail } from '../core/parcours.js';
import { progression, enregistrerSession, noterReponse, modifierReglages, reglagesUtilisateur, aujourdhui } from '../core/progression.js';
import { PALIERS_DICTEE, DICTEES_PAR_SERIE, palierFinSerie, libellePalier, paliersSoroban, dicteeApresReponse, reglagesApresDescente, palierEchauffement, DICTEE_ECHAUFFEMENT_JOURS } from '../core/dicteeAnzan.js';
import { lireReponse } from '../core/nombres.js';
import { nombreEnMots } from '../core/motsNombre.js';
import { chargerVoix, parler, taire, voixDisponible, meilleureVoix } from '../ui/voix.js';
import { rendreEnonce } from '../ui/enonce.js';
import { ouvrirExplication } from '../ui/explication.js';
import { h, raccourcis, formaterNombre, formaterDuree, formaterPourcent, remplir } from '../ui/dom.js';

const reglages = { chiffres: 2, nombres: 5, debit: 1, pause: 0.8, soustractions: true, voix: '', questions: 5, support: 'niveau' };
const allureVoix = (r) => `voix ${r.debit < 0.8 ? 'lente' : r.debit < 1 ? 'posée' : 'normale'}, ${r.pause.toLocaleString('fr-FR')} s entre deux nombres`;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Colonne à dicter : gestes appris seulement (aucun ami jamais vu). */
function colonneADicter(reglages) {
  const appris = motifsAppris(progression());
  const amis = [...appris].filter((c) => !c.endsWith(':direct'));
  const ops = reglages.soustractions ? ['+', '-'] : ['+'];
  try {
    return genererColonneVariee({ chiffres: reglages.chiffres, lignes: reglages.nombres, autorises: appris, cibles: (amis.length ? amis : famille('direct')).filter((c) => ops.includes(c[0])), ops }, memoire);
  } catch {
    // 0.58 (audit 0.57 A1-05) : le repli garde les acquis ; « tout permis » seulement s'il échoue aussi.
    const repli = (autorises) => genererColonne({ chiffres: reglages.chiffres, lignes: reglages.nombres, autorises, cibles: famille('direct').filter((c) => ops.includes(c[0])), ops });
    try { return repli(repliPermis(appris)); } catch { return repli(null); }
  }
}

export default {
  id: 'dictee',
  titre: 'Dictée (yomiage)',
  monter(el, app, params = {}) {
    if (params.support) reglages.support = params.support;
    let actif = true;
    let etat = 'repos'; // repos | lecture | reponse | corrige | fin
    let ex = null;
    let serie = null;
    let debutReponse = 0;
    let dureeCalcul = null;

    const select = (cle, options, conv = Number) => {
      const s = h('select', { onchange: (e) => { reglages[cle] = conv(e.target.value); } }, options.map(([v, t]) => h('option', { value: v }, t)));
      s.value = String(reglages[cle]);
      return s;
    };
    // Dizaines régulières par défaut ; décocher pour « soixante-dix, quatre-vingts, quatre-vingt-dix ».
    const caseDizaines = h('input', { type: 'checkbox', checked: !reglagesUtilisateur().dizainesClassiques, onchange: (e) => modifierReglages({ dizainesClassiques: !e.target.checked }) });
    const selVoix = h('select', { onchange: (e) => { reglages.voix = e.target.value; } }, h('option', { value: '' }, 'Meilleure voix installée'));
    chargerVoix().then((voix) => {
      selVoix.append(...voix.map((v) => h('option', { value: v.name }, v.name)));
      selVoix.value = reglages.voix;
      const m = meilleureVoix(voix);
      if (m) selVoix.options[0].textContent = `Meilleure voix installée (${m.name})`;
      if (!voix.length) avertissement.textContent = 'Aucune voix française n\'a été trouvée sur cet ordinateur : la voix par défaut sera utilisée (Windows : Paramètres > Heure et langue > Voix ; Mac : Réglages > Accessibilité > Contenu énoncé).';
    });
    const avertissement = h('p', { class: 'discret garder' }, voixDisponible() ? '' : 'La synthèse vocale n\'est pas disponible ici.');
    const indicateur = h('div', { class: 'flash-ecran dictee-ecran' }, '🔈');
    const progres = h('div', { class: 'pastilles' });
    const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', placeholder: 'Résultat', autocomplete: 'off', style: 'display:none' });
    const btn = h('button', { class: 'btn principal', onclick: () => action() });
    const btnReecouter = h('button', { class: 'btn', style: 'display:none', onclick: () => lire(true) }, 'Réécouter');
    const btnPerdu = h('button', { class: 'btn', style: 'display:none', title: 'La voix s\'arrête et la dictée redescend d\'un palier : moins de nombres, ou plus de temps entre eux.', onclick: () => perdu() }, 'Je suis perdu');
    const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
    saisie.addEventListener('input', () => { if (etat === 'reponse' && dureeCalcul === null && saisie.value.trim()) dureeCalcul = performance.now() - debutReponse; });

    // Dictée anzan : de tête, par paliers (les réglages de longueur et de débit suivent le palier).
    // Deux échelles de paliers : de tête (dictée anzan), ou sur le soroban à son niveau (pas plus
    // de chiffres que dans les leçons validées). Chacune garde son palier.
    const paliers = () => (reglages.support === 'tete' ? PALIERS_DICTEE : paliersSoroban(chiffresTravail(progression())));
    const clePalier = () => (reglages.support === 'tete' ? 'palierDictee' : 'palierDicteeSoroban');
    const palier = () => Math.min(paliers().length - 1, reglagesUtilisateur()[clePalier()] ?? 0);
    const infoPalier = h('p', { class: 'carte', style: 'margin-bottom:12px' });
    const majPalier = () => {
      const tete = reglages.support === 'tete';
      const auto = reglages.support !== 'soroban';
      infoPalier.style.display = auto ? '' : 'none';
      el.querySelectorAll('.reglages .libre').forEach((x) => { x.style.display = auto ? 'none' : ''; });
      if (tete) remplir(infoPalier, h('strong', {}, `Dictée anzan · palier ${palier() + 1} / ${paliers().length}`), ` : ${libellePalier(palier(), paliers())}. Soroban rangé : écoutez, voyez les boules bouger, puis tapez le résultat. Une série fait ${DICTEES_PAR_SERIE} dictées : 4 justes font monter d'un palier.`);
      else if (auto) remplir(infoPalier, h('strong', {}, `À mon niveau · palier ${palier() + 1} / ${paliers().length}`), ` : ${libellePalier(palier(), paliers())}. Uniquement les gestes de vos leçons validées, et pas plus de chiffres que vous n'en avez appris. Une série fait ${DICTEES_PAR_SERIE} dictées : 4 justes font monter d'un palier (plus de nombres, puis plus vite, puis plus de chiffres).`);
    };
    const libre = (x) => { x.classList.add('libre'); return x; };
    const selSupport = select('support', [['niveau', 'sur mon soroban, à mon niveau'], ['soroban', 'sur mon soroban, réglages libres'], ['tete', 'de tête (dictée anzan)']], String);
    selSupport.addEventListener('change', majPalier);
    el.append(h('h1', {}, 'Dictée (yomiage)'),
      h('p', { class: 'discret' }, 'Les nombres sont lus à voix haute ; calculez en écoutant, sans regarder l\'écran : sur votre soroban, ou de tête (dictée anzan, par paliers). Les additions sont lues telles quelles, les soustractions précédées de « moins ».'),
      infoPalier,
      h('div', { class: 'reglages' },
        selSupport,
        libre(select('chiffres', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, `${n} chiffre${n > 1 ? 's' : ''}`]))),
        libre(select('nombres', [3, 5, 7, 10].map((n) => [n, `${n} nombres`]))),
        libre(h('label', {}, 'Débit', select('debit', [[0.7, 'lent'], [0.85, 'posé'], [1, 'normal'], [1.2, 'rapide'], [1.4, 'très rapide']]))),
        libre(h('label', {}, 'Pause', select('pause', [[0.3, '0,3 s'], [0.6, '0,6 s'], [0.8, '0,8 s'], [1.2, '1,2 s'], [2, '2 s']]))),
        libre(select('soustractions', [['true', 'avec soustractions'], ['false', 'additions seules']], (v) => v === 'true')),
        selVoix,
        h('label', { title: 'Septante, huitante, nonante : la dizaine s\'entend tout de suite, on pose le chiffre sans attendre la fin du mot.' }, caseDizaines, ' septante, huitante, nonante'),
        libre(select('questions', [[5, '5 dictées'], [10, '10 dictées']]))),
      avertissement, h('div', { class: 'ligne' }, progres), indicateur,
      h('div', { class: 'ligne' }, saisie, btn, btnReecouter, btnPerdu), retour);

    function majBouton(texte) {
      remplir(btn, texte, ' ', h('kbd', {}, 'Entrée'));
      btn.style.display = texte ? '' : 'none';
    }
    majBouton('Commencer');
    majPalier();
    // Réglages de la série en cours : ceux de l'écran, ou ceux du palier en dictée anzan.
    let r = { ...reglages };
    // Débit et pause du palier (ou des réglages libres) : ce que la voix retrouve après deux justes de suite.
    const baseSerie = () => (r.support !== 'soroban' ? paliers()[palier()] : reglages);
    const reglagesSerie = () => (reglages.support !== 'soroban' ? { ...reglages, ...paliers()[palier()], questions: DICTEES_PAR_SERIE } : { ...reglages });

    async function lire(reecoute = false) {
      etat = 'lecture';
      majBouton('');
      btnReecouter.style.display = 'none';
      btnPerdu.style.display = '';
      saisie.style.display = 'none';
      remplir(retour);
      const o = { debit: r.debit, voix: reglages.voix };
      indicateur.textContent = '🔈';
      await parler('On commence.', o);
      await attendre(Math.min(r.pause, 0.4) * 1000);
      for (let i = 0; i < ex.lignes.length; i++) {
        if (!actif || etat !== 'lecture') return;
        const l = ex.lignes[i];
        indicateur.textContent = `${i + 1} / ${ex.lignes.length}`;
        await parler(`${l.op === '-' ? 'moins ' : ''}${reglagesUtilisateur().dizainesClassiques ? l.n : nombreEnMots(l.n)}`, o);
        await attendre(r.pause * 1000);
      }
      if (!actif || etat !== 'lecture') return;
      await parler('C\'est tout.', o);
      if (!actif || etat !== 'lecture') return;
      indicateur.textContent = '?';
      etat = 'reponse';
      saisie.style.display = '';
      saisie.disabled = false;
      if (!reecoute) saisie.value = '';
      saisie.focus();
      majBouton('Valider');
      btnReecouter.style.display = '';
      debutReponse = performance.now();
      dureeCalcul = null;
    }

    /** 0.62 : perdu pendant la dictée : la voix s'arrête, on redescend d'un palier tout de suite. */
    async function descendreUnPalier() {
      if (r.support === 'soroban' || palier() <= 0) return null;
      const p = palier() - 1;
      await modifierReglages({ [clePalier()]: p });
      majPalier();
      return p;
    }
    async function perdu() {
      if (etat !== 'lecture' && etat !== 'reponse') return;
      etat = 'corrige';
      taire();
      serie.index += 1;
      serie.fautes = 0;
      serie.suite = 0;
      saisie.disabled = true;
      saisie.style.display = 'none';
      btnReecouter.style.display = 'none';
      btnPerdu.style.display = 'none';
      progres.append(h('span', { class: 'pastille-res ko' }, '✗'));
      indicateur.textContent = formaterNombre(ex.resultat);
      const p = await descendreUnPalier();
      if (p !== null) { r = reglagesApresDescente(r, paliers()[p]); serie.descendu = true; }
      retour.className = 'retour';
      remplir(retour, h('div', {}, h('strong', {}, 'Pas de souci. '), p !== null
        ? `On redescend au palier ${p + 1} : ${r.nombres} nombres à ${r.chiffres} chiffre${r.chiffres > 1 ? 's' : ''}, ${allureVoix(r)}. Remettez le soroban à zéro, et reprenez quand vous êtes prêt.`
        : 'Remettez le soroban à zéro, et reprenez quand vous êtes prêt.'),
        h('div', { class: 'discret' }, 'Ce qui a été dicté :'), rendreEnonce(ex, { compact: true, sousTotaux: true }));
      majBouton(serie.index >= r.questions ? 'Voir le bilan' : 'Dictée suivante');
    }

    async function action() {
      if (etat === 'repos' || etat === 'fin') {
        // 0.56 (audit visuel) : réglages et explications repliés pendant la dictée : l'écran dit « écoutez ».
        el.classList.add('en-exercice');
        el.closest('main')?.scrollTo?.({ top: 0 });
        serie = { index: 0, justes: 0, dureeMs: 0, fautes: 0, suite: 0, descendu: false, enregistree: false };
        // 0.62 : échauffement après plus de 3 jours sans dictée (même façon : à son niveau, ou de tête).
        let echauffement = null;
        if (reglages.support !== 'soroban') {
          const derniere = progression().sessions.filter((x) => x.module === 'dictee' && (x.reglages?.support ?? 'niveau') === reglages.support).at(-1)?.date ?? null;
          const p = palierEchauffement(palier(), derniere, aujourdhui());
          if (p < palier()) {
            await modifierReglages({ [clePalier()]: p });
            majPalier();
            echauffement = `Échauffement : votre dernière dictée date de plus de ${DICTEE_ECHAUFFEMENT_JOURS} jours, on reprend un palier en dessous (${libellePalier(p, paliers())}).`;
          }
        }
        r = reglagesSerie();
        remplir(progres);
        ex = colonneADicter(r);
        await lire();
        if (echauffement && etat === 'reponse') retour.append(h('p', { class: 'discret' }, echauffement));
      } else if (etat === 'reponse') {
        const rep = lireReponse(saisie.value);
        if (rep === null) return;
        const juste = rep === ex.resultat;
        serie.index += 1;
        if (juste) serie.justes += 1;
        serie.dureeMs += dureeCalcul ?? performance.now() - debutReponse;
        await noterReponse(juste);
        saisie.disabled = true;
        btnReecouter.style.display = 'none';
        btnPerdu.style.display = 'none';
        progres.append(h('span', { class: `pastille-res ${juste ? 'ok' : 'ko'}` }, juste ? '✓' : '✗'));
        indicateur.textContent = formaterNombre(ex.resultat);
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        // 0.51 : une erreur ralentit la suite ; deux de suite font redescendre d'un palier, tout de suite.
        const base = baseSerie();
        const ralentieAvant = r.debit !== base.debit || r.pause !== base.pause;
        const a = dicteeApresReponse({ debit: r.debit, pause: r.pause, fautes: serie.fautes, suite: serie.suite }, juste, base);
        Object.assign(r, { debit: a.debit, pause: a.pause });
        serie.fautes = a.fautes;
        serie.suite = a.suite;
        let allege = null;
        if (juste && ralentieAvant && r.debit === base.debit && r.pause === base.pause && serie.index < r.questions) allege = 'Deux justes de suite : la voix reprend le débit du palier.';
        if (!juste) {
          if (a.descendre && r.support !== 'soroban' && palier() > 0) {
            const p = palier() - 1;
            await modifierReglages({ [clePalier()]: p });
            r = reglagesApresDescente(r, paliers()[p]);
            serie.descendu = true;
            majPalier();
            allege = `Deux erreurs de suite : on redescend tout de suite au palier ${p + 1}, ${r.nombres} nombres à ${r.chiffres} chiffre${r.chiffres > 1 ? 's' : ''}, ${allureVoix(r)}.`;
          } else if (serie.index < r.questions) allege = `La dictée suivante sera plus lente : ${allureVoix(r)}.`;
        }
        remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, juste ? '✓' : '✗'), juste ? ' Juste.' : ` Vous avez trouvé ${formaterNombre(rep)}.`),
          h('div', { class: 'discret' }, 'Ce qui a été dicté :'), rendreEnonce(ex, { compact: true, sousTotaux: !juste }),
          juste ? null : h('button', { class: 'btn', onclick: () => ouvrirExplication(ex) }, 'Expliquer'),
          allege ? h('p', { class: 'discret' }, allege) : null);
        etat = 'corrige';
        majBouton(serie.index >= r.questions ? 'Voir le bilan' : 'Dictée suivante');
      } else if (etat === 'corrige') {
        if (serie.index < r.questions) { ex = colonneADicter(r); lire(); return; }
        etat = 'fin';
        serie.enregistree = true;
        const tete = r.support === 'tete';
        await enregistrerSession({ module: 'dictee', mode: tete ? 'anzan' : 'yomiage', reglages: { ...r, support: reglages.support }, total: serie.index, justes: serie.justes, dureeMs: serie.dureeMs });
        if (r.support !== 'soroban') {
          const avant = palier();
          const b = baseSerie();
          const ralentie = r.debit !== b.debit || r.pause !== b.pause;
          const apres = palierFinSerie(avant, serie.justes, serie.index, paliers().length, serie.descendu, ralentie);
          if (apres !== avant) await modifierReglages({ [clePalier()]: apres });
          indicateur.textContent = `${serie.justes} / ${serie.index}`;
          retour.className = 'retour';
          remplir(retour, apres > avant ? `Palier ${apres + 1} atteint : ${libellePalier(apres, paliers())}.` : apres < avant ? `On redescend au palier ${apres + 1} : ${libellePalier(apres, paliers())}.` : serie.descendu ? `Vous êtes redescendu au palier ${avant + 1} pendant la série : on le garde, pour reprendre confiance.` : ralentie && serie.justes >= 4 ? `On reste au palier ${avant + 1} : la série a fini avec la voix ralentie. Finissez au débit du palier (deux justes de suite le rétablissent) pour monter.` : `On reste au palier ${avant + 1} : il faut 4 justes sur ${DICTEES_PAR_SERIE} pour monter.`);
          majPalier();
          majBouton('Nouvelle série');
          return;
        }
        indicateur.textContent = `${serie.justes} / ${serie.index}`;
        retour.className = 'retour';
        remplir(retour, `Réussite ${formaterPourcent(serie.justes, serie.index)} · ${formaterDuree(serie.dureeMs / serie.index)} en moyenne après la dictée. `,
          serie.justes === serie.index ? 'Parfait : augmentez le débit ou réduisez la pause.' : 'Si les nombres défilent trop vite, baissez le débit ou allongez la pause.');
        majBouton('Nouvelle série');
      }
    }

    const sansRaccourcis = raccourcis({ Enter: () => { if (etat !== 'lecture') action(); } });
    return () => {
      actif = false;
      taire();
      sansRaccourcis();
      // 0.62 : quitter en pleine dictée (pendant la lecture ou avant de répondre) compte comme « perdu » :
      // un palier en dessous la prochaine fois (avant, rien n'était gardé et l'on retombait sur le même mur).
      const enPleineDictee = serie && !serie.enregistree && (etat === 'lecture' || etat === 'reponse');
      if (enPleineDictee) { serie.index += 1; descendreUnPalier(); }
      // 0.51 : une série quittée en cours compte quand même (la descente de palier est déjà gardée).
      if (serie && serie.index > 0 && !serie.enregistree) {
        serie.enregistree = true;
        enregistrerSession({ module: 'dictee', mode: r.support === 'tete' ? 'anzan' : 'yomiage', reglages: { ...r, support: reglages.support, interrompue: true }, total: serie.index, justes: serie.justes, dureeMs: serie.dureeMs });
      }
    };
  },
};
