/**
 * Révisions du jour (répétition espacée, boîtes de Leitner J+1, J+3, J+7, J+14, J+30, J+90).
 *
 * Liste les leçons dont la révision est arrivée à échéance. Chacune se révise par un test flash
 * de 10 calculs sur son soroban : 9 réussites font monter la leçon d'une boîte, sinon elle
 * redescend d'une boîte. Propose aussi une révision ciblée sur les points faibles détectés.
 */

import { verdictFlash } from '../core/fluidite.js';
import { sousPalier, SOUS_PALIERS, genererExercice, familleLecon } from '../core/curriculum.js';
import { formaterTemps, tempsParUnite } from '../core/maitrise.js';
import { genererColonneVariee, creerMemoire } from '../core/generateur.js';
import { famille, nomMotif } from '../core/motifs.js';
import { INTERVALLES, MELANGE_MAX, calculsMelange, ordreRevisions } from '../core/revision.js';
import {
  noterEssaisLecon,
  revisionsDues, etatPalier, enregistrerRevision, enregistrerSession, poidsAdaptatifs,
  motifsEnDifficulte, aujourdhui, statsTables, memoTables, rouvrirPalier, absorbee, progression,
  enregistrerControle,
} from '../core/progression.js';
import { produitsARetenir } from '../core/memoTables.js';
import { produitsARetravailler } from '../core/tables.js';
import { questionDoigte } from '../ui/doigte.js';
import { creerSerie, listeErreurs } from '../ui/serie.js';
import { creerPlacement } from '../ui/placement.js';
import { h, formaterDuree, remplir } from '../ui/dom.js';
import { alea } from '../core/hasard.js';

/** Premiers essais d'une série (juste, temps par unité), pour l'historique de la leçon. */
function essaisLecon(resultats) {
  const vus = new Set();
  const essais = [];
  for (const r of resultats ?? []) {
    if (!r.ex || vus.has(r.ex) || r.autoEvalue || !Number.isFinite(r.dureeMs)) continue;
    vus.add(r.ex);
    essais.push({ juste: r.juste, t: tempsParUnite(r.ex, r.dureeMs) });
  }
  return essais;
}

const FLASH = { exercices: 10, reussitesMin: 9 };

const dateFr = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const ecartJours = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 86400000);

export default {
  id: 'revisions',
  titre: 'Révisions du jour',
  badge: () => revisionsDues().length,
  monter(el, app, params = {}) {
    let serie = null;

    function liste() {
      serie?.detruire();
      serie = null;
      remplir(el);
      app.majBadges();
      // Les plus en retard d'abord (la séance du jour en demande un nombre limité).
      const dues = revisionsDues().map(sousPalier).filter(Boolean).sort(ordreRevisions(etatPalier));
      const faibles = motifsEnDifficulte();
      el.append(h('h1', {}, 'Révisions du jour'),
        h('p', { class: 'discret' }, `Chaque leçon validée revient à intervalles croissants (${INTERVALLES.map((j) => `J+${j}`).join(', ')}). Un test flash de ${FLASH.exercices} calculs sur votre soroban entretient l'automatisme.`));

      if (dues.length) {
        el.append(h('div', { class: 'liste-paliers' }, dues.map((sp) => {
          const c = etatPalier(sp.id).carte;
          const retard = ecartJours(c.echeance, aujourdhui());
          return h('button', { class: 'ligne-palier', onclick: () => flash(sp) },
            h('span', { class: 'icone' }, '●'),
            h('span', { class: 'titre' }, sp.titre, h('span', { class: 'discret' }, ` · ${sp.palier.titre}`)),
            h('span', { class: 'statut' }, c.acquise ? 'Contrôle à 90 jours · Test flash →' : `Boîte ${c.boite}${retard > 0 ? ` · en retard de ${retard} j` : ''} · Test flash →`));
        })));
        const m = melangeables();
        if (m.length > 1) el.append(h('button', { class: 'btn principal', style: 'margin-top:8px', onclick: () => melange(m) }, `Révision mélangée : ${m.length} leçons, ${calculsMelange(m.length)} calculs`));
      } else {
        el.append(h('div', { class: 'carte' }, 'Rien à réviser aujourd\'hui.'));
      }

      if (faibles.length) {
        el.append(h('h2', {}, 'Points faibles'),
          h('p', {}, faibles.map((f) => nomMotif(f.cle)).join(' · ')),
          h('button', { class: 'btn principal', onclick: () => cible(faibles.map((f) => f.cle)) }, `Révision ciblée (${FLASH.exercices} calculs)`));
      }

      // Diagnostic des tables : les produits faux ou plus lents que 2,5 s, jusqu'à ce qu'ils passent.
      // 0.45 : les produits souvent faux d'abord : à retenir, sans chrono.
      const aRetenir = produitsARetenir(statsTables(), memoTables());
      if (aRetenir.length) {
        el.append(h('h2', {}, 'Produits à retenir'),
          h('p', {}, aRetenir.map((c) => c.replace('x', ' × ')).join(' · ')),
          h('p', { class: 'discret' }, 'Souvent faux : un repère pour chacun, sans chrono. Ils sont retirés des exercices de vitesse jusqu\'à être retenus.'),
          h('button', { class: 'btn principal', onclick: () => app.aller('drills', { tables: 'retenir' }) }, 'Retenir (sans chrono)'));
      }
      const produits = produitsARetravailler(statsTables()).filter((c) => !aRetenir.includes(c));
      if (produits.length) {
        el.append(h('h2', {}, 'Produits à retravailler'),
          h('p', {}, produits.slice(0, 20).map((c) => c.replace('x', ' × ')).join(' · '), produits.length > 20 ? ' …' : ''),
          h('p', { class: 'discret' }, 'Faux récemment ou plus lents que 2,5 s : ils sortent de la liste dès qu\'ils passent sous 2,5 s sans erreur.'),
          h('button', { class: 'btn principal', onclick: () => app.aller('drills', { tables: 'lents', auto: true }) }, 'Mes produits à retravailler'));
      }

      const avenir = SOUS_PALIERS.map((sp) => ({ sp, c: etatPalier(sp.id).carte }))
        .filter(({ sp, c }) => c && !c.acquise && c.echeance > aujourdhui() && !absorbee(progression(), sp.id))
        .sort((a, b) => a.c.echeance.localeCompare(b.c.echeance));
      if (avenir.length) {
        el.append(h('h2', {}, 'Prochaines révisions'),
          h('table', {}, h('tr', {}, h('th', {}, 'Leçon'), h('th', {}, 'Boîte'), h('th', {}, 'Date')),
            avenir.slice(0, 12).map(({ sp, c }) => h('tr', {}, h('td', {}, sp.titre), h('td', {}, c.boite), h('td', {}, dateFr(c.echeance))))));
      }
      // Sorties des révisions : acquises (réussies après 30 jours) ou reprises par une leçon plus avancée.
      const sorties = SOUS_PALIERS.filter((sp) => etatPalier(sp.id).carte && (etatPalier(sp.id).carte.acquise || absorbee(progression(), sp.id)));
      if (sorties.length) {
        el.append(h('p', { class: 'discret' }, `${sorties.length} leçon${sorties.length > 1 ? 's' : ''} sortie${sorties.length > 1 ? 's' : ''} des révisions : acquise${sorties.length > 1 ? 's' : ''} (réussie${sorties.length > 1 ? 's' : ''} après 30 jours), ou reprise${sorties.length > 1 ? 's' : ''} par une leçon plus avancée qui contient tous leurs gestes.`));
      }
      if (!dues.length && !faibles.length && !avenir.length) {
        el.append(h('p', { class: 'discret' }, 'Les leçons validées apparaîtront ici au fil des jours.'),
          h('button', { class: 'btn', onclick: () => app.aller('lecons') }, 'Aller aux leçons'));
      }
    }

    function lancerSerie({ titre, sousTitre, generer, apresBilan, placement = false, sp = null, nombre = FLASH.exercices }) {
      remplir(el, 
        h('button', { class: 'lien', onclick: () => liste() }, '← Révisions'),
        h('h1', {}, titre), h('p', { class: 'discret' }, sousTitre));
      serie = (placement ? creerPlacement : creerSerie)(el, {
        generer, nombre, chrono: true, defi: true, pauseErreur: true,
        surFin: async (bilan) => {
          serie.detruire();
          serie = null;
          const message = await apresBilan(bilan);
          const doigte = sp && alea() < 0.3 ? questionDoigte(app, sp) : null;
          el.append(h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${bilan.justes} / ${bilan.total}`),
            h('p', {}, `Temps : ${formaterDuree(bilan.dureeMs)} · ${formaterDuree(bilan.dureeMs / bilan.total)} par calcul`),
            h('p', {}, message),
            h('button', { class: 'btn principal', onclick: () => liste() }, 'Retour aux révisions')),
          doigte ?? '', listeErreurs(bilan.resultats) ?? '');
        },
      });
    }

    function flash(sp) {
      lancerSerie({
        titre: `Test flash : ${sp.titre}`,
        sousTitre: `${FLASH.exercices} calculs sur votre soroban. ${FLASH.reussitesMin} réussites, à votre vitesse habituelle, font monter la leçon d'une boîte.`,
        generer: () => genererExercice(sp, poidsAdaptatifs(sp.type === 'addsub' ? sp.cibles : [])),
        placement: sp.type === 'placement',
        sp,
        apresBilan: async (b) => {
          // 0.39 : 9 justes ET la vitesse habituelle de la leçon (85 % au moins, voir core/fluidite.js).
          const v = verdictFlash(sp, etatPalier(sp.id), b);
          // 0.40.18 : les calculs de la révision comptent dans la médaille de la leçon (après les verdicts,
          // qui se mesurent sur la vitesse habituelle d'AVANT la révision : ici et au contrôle à 90 jours).
          const vc = etatPalier(sp.id).carte?.acquise ? verdictFlash(sp, etatPalier(sp.id), b, { plafondMedaille: false }) : null;
          await noterEssaisLecon(sp.id, essaisLecon(b.resultats));
          const reussi = v.reussi || v.lent; // juste : la leçon n'est pas rouverte
          // Leçon validée par le test de positionnement : la première révision confirme ou rouvre.
          if (etatPalier(sp.id).parTest && !etatPalier(sp.id).confirme) {
            if (!reussi) {
              await rouvrirPalier(sp.id);
              await enregistrerSession({ module: 'revisions', mode: 'flash', reglages: { sousPalier: sp.id }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
              return `Cette leçon avait été validée par le test de positionnement ; elle est rouverte pour la reprendre tranquillement (le mini-test suffit à la revalider).`;
            }
            etatPalier(sp.id).confirme = aujourdhui();
          }
          // Contrôle à 90 jours d'une leçon acquise : réussi et à sa vitesse (15 % de recul au plus),
          // elle reste acquise ; sinon, elle revient en révision.
          if (etatPalier(sp.id).carte?.acquise) {
            const ok = vc.reussi;
            v.lent = vc.lent;
            await enregistrerControle(sp.id, ok);
            await enregistrerSession({ module: 'revisions', mode: 'controle', reglages: { sousPalier: sp.id }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
            return ok ? 'Contrôle à 90 jours réussi : la leçon reste acquise. Prochain contrôle dans 90 jours.'
              : `Contrôle à 90 jours : ${v.lent ? 'juste, mais la vitesse a reculé de plus de 15 %' : 'trop d\'erreurs'}. La leçon revient en révision (boîte 3), pour retrouver sa forme.`;
          }
          await enregistrerRevision(sp.id, v.reussi, { lent: v.lent });
          await enregistrerSession({ module: 'revisions', mode: 'flash', reglages: { sousPalier: sp.id }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          const c = etatPalier(sp.id).carte;
          const unite = familleLecon(sp) === 'muldiv' ? 'produit' : 'chiffre';
          if (v.lent) return `Juste, mais plus lent que d'habitude (${formaterTemps(v.t)} par ${unite}, ${formaterTemps(v.limite)} au plus) : la leçon reste en boîte ${c.boite}, à revoir ${dateFr(c.echeance)}. Fluidité à reprendre : elle passe en priorité dans les blocs de vitesse.`;
          return v.reussi
            ? (c.acquise ? 'Acquis : réussi après 30 jours, la leçon sort des révisions.' : `Automatisme entretenu : boîte ${c.boite}, prochaine révision ${dateFr(c.echeance)}.`)
            : `Moins de ${FLASH.reussitesMin} réussites : la leçon redescend en boîte ${c.boite}, à revoir ${dateFr(c.echeance)}.`;
        },
      });
    }

    /**
     * Révision mélangée : les leçons dues les plus en retard, 3 au plus, avec 4 ou 5 calculs
     * chacune (0.38 : avant, 10 calculs pour 5 leçons, soit 2 calculs qui décidaient de la boîte).
     * Il faut choisir le bon geste à chaque calcul. Chaque leçon garde sa boîte : elle monte si
     * tous ses calculs sont justes, ou s'il n'y a qu'une erreur.
     */
    function melange(sps) {
      const ordre = Array.from({ length: calculsMelange(sps.length) }, (_, i) => sps[i % sps.length]);
      for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
      let k = 0;
      lancerSerie({
        titre: 'Révision mélangée',
        nombre: ordre.length,
        sousTitre: `${ordre.length} calculs sur votre soroban, mélangés : ${sps.map((x) => `« ${x.titre} »`).join(', ')}. Chaque leçon garde sa boîte de révision.`,
        generer: () => { const sp = ordre[k++ % ordre.length]; return { ...genererExercice(sp, poidsAdaptatifs(sp.type === 'addsub' ? sp.cibles : [])), revision: sp.id }; },
        apresBilan: async (b) => {
          const premiers = new Map();
          for (const r of b.resultats) if (!premiers.has(r.ex)) premiers.set(r.ex, r.juste);
          const lignes = [];
          for (const sp of sps) {
            const res = [...premiers].filter(([ex]) => ex.revision === sp.id).map(([, j]) => j);
            if (!res.length) continue;
            const fautes = res.filter((j) => !j).length;
            const reussi = fautes === 0 || (res.length >= 4 && fautes <= 1);
            await enregistrerRevision(sp.id, reussi);
            await noterEssaisLecon(sp.id, essaisLecon(b.resultats.filter((r) => r.ex?.revision === sp.id)));
            const c = etatPalier(sp.id).carte;
            lignes.push(`${sp.titre} : ${res.length - fautes} / ${res.length}, ${reussi ? `boîte ${c.boite}` : `redescend en boîte ${c.boite}`}`);
          }
          await enregistrerSession({ module: 'revisions', mode: 'melange', reglages: { lecons: sps.map((x) => x.id) }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          return lignes.join(' · ');
        },
      });
    }

    function cible(cles) {
      // Uniquement les gestes directs et les points faibles : on répète exactement ce qui pose problème.
      const autorises = new Set([...famille('direct'), ...cles]);
      lancerSerie({
        titre: 'Révision ciblée des points faibles',
        sousTitre: cles.map(nomMotif).join(' · '),
        generer: ((memoire) => () => genererColonneVariee({ chiffres: 2, lignes: 5, autorises, cibles: cles, poids: poidsAdaptatifs(cles) }, memoire))(creerMemoire(6)),
        apresBilan: async (b) => {
          await enregistrerSession({ module: 'revisions', mode: 'cible', total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          const restants = motifsEnDifficulte().length;
          return restants ? `Encore ${restants} point${restants > 1 ? 's' : ''} faible${restants > 1 ? 's' : ''} : chaque réussite les consolide.` : 'Tous les points faibles sont consolidés.';
        },
      });
    }

    const melangeables = () => revisionsDues().map(sousPalier).filter((sp) => sp && !['placement', 'lire', 'complement', 'theorie', 'photo', 'tenir'].includes(sp.type))
      .sort(ordreRevisions(etatPalier)).slice(0, MELANGE_MAX);
    if (params.melange && melangeables().length > 1) melange(melangeables().slice(0, params.lecons ?? MELANGE_MAX));
    else liste();
    return () => serie?.detruire();
  },
};
