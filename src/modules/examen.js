/**
 * Passage de kyū (voir core/examen.js) : l'examen du niveau où l'on se trouve, accessible en
 * permanence. Chaque tentative compte : réussi, il donne le grade préparatoire ; raté, il
 * ne retire rien. Le ton est volontairement calme : un échec à un examen est normal.
 */

import { epreuveDemontree } from '../core/permis.js';
import { examenDeLaSemaine, resultatSemaine, cleSemaine, PREKYU, prekyuAccessible, prekyuObtenu, cleBlanc, SOCLE, aSocle, chiffresVerdict, completObtenu, sujetExamen, SEUIL, seuilExamen, formatSemaine, minutesBlanc, sectionsBlanc, MINUTES_BLANC_SPRINT } from '../core/examen.js';
import { progression, aujourdhui, enregistrerSession, proposerMeilleurScore } from '../core/progression.js';
import { SYSTEMES } from '../core/epreuves.js';
import { creerFeuille } from '../ui/feuille.js';
import { boutonNaoshi } from '../ui/naoshi.js';
import { listeErreurs } from '../ui/serie.js';
import { verdictExamen } from '../ui/verdict.js';
import { h, remplir } from '../ui/dom.js';

export default {
  id: 'examen',
  titre: 'Passage de kyū',
  parent: 'grades',
  monter(el, app, params = {}) {
    let feuille = null;

    function accueil() {
      feuille?.detruire();
      feuille = null;
      remplir(el);
      const d = progression();
      const g = examenDeLaSemaine(d);
      const r = resultatSemaine(d, aujourdhui());
      el.append(h('h1', {}, 'Passage de kyū'),
        h('p', { class: 'discret' }, `L'examen de votre niveau, sur tout ce que vous avez appris. ${g?.sujet
          ? 'Avant le 10e kyū : 20 minutes, comme au vrai examen, pour apprendre à tenir cette durée, mais avec moins de travail. Le nombre de colonnes monte un peu à chaque grade, sans atteindre l\'effort du 10e.'
          : `${Math.round(SEUIL * 100)} % de justes pour réussir. Deux formats, en alternance d'une semaine à l'autre : un sujet de 20 minutes (tenir la concentration longtemps), puis deux sprints de ${MINUTES_BLANC_SPRINT} minutes, chacun avec son chrono et son verdict (aller vite, sans compensation).`} Ouvert en permanence ; la séance du jour le propose du vendredi au dimanche.`));
      if (!g) {
        el.append(h('div', { class: 'carte' }, h('p', {}, 'Le premier examen (20e kyū) s\'ouvre dès que les leçons « Ajouter 1 à 4 », « Retirer 1 à 4 » et « Le 5 et la pincée » sont validées.'),
          h('button', { class: 'btn principal', onclick: () => app.aller('lecons') }, 'Aller aux leçons')));
      } else {
        const format = formatSemaine(g, aujourdhui());
        const autre = format === 'long' ? 'sprints' : 'long';
        const decrire = (f) => (f === 'long' ? 'un sujet de 20 minutes' : `deux sprints de ${MINUTES_BLANC_SPRINT} minutes`);
        const obtenu = g.id !== 'hebdo' && !g.officiel && prekyuObtenu(d, g);
        el.append(h('div', { class: 'carte' },
          h('h2', { style: 'margin-top:0' }, `${g.nom} · ${g.theme}`),
          h('p', {}, `Cette semaine : ${decrire(format)}. Colonnes de ${g.lignes} lignes à ${g.chiffres} chiffre${g.chiffres > 1 ? 's' : ''}${g.mul ? `, multiplications (${g.mul.titre})` : ''}${g.div ? `, divisions (${g.div.titre})` : ''}. ${g.sujet ? `${g.sujet.colonnes + (g.sujet.operations ?? 0)} problèmes, ${g.sujet.justes} justes pour réussir : la durée du 10e kyū, avec moins de travail.` : `Il faut ${Math.round(SEUIL * 100)} % de réponses justes${format === 'sprints' ? ' dans CHAQUE sprint' : ''}.`}`),
          obtenu ? h('p', { class: 'retour ok' }, `Grade obtenu. Le suivant s'ouvrira avec les prochaines leçons ; en attendant, repassez celui-ci quand vous voulez pour garder le rythme d'examen.`)
            // 0.59.1 : un passage RÉUSSI (examen de la semaine, examen blanc d'un kyū) n'est plus annoncé « Pas encore ».
            : r?.reussi ? h('p', { class: 'retour ok' }, `Réussi cette semaine : ${r.points} / ${r.total} (${chiffresVerdict(r.points, r.total).pct} %, il fallait ${Math.round(seuilExamen(g) * 100)} %).${g.id === 'hebdo' ? ' Cet examen entretient le rythme d\'examen ; il ne donne pas de grade. Repassez-le quand vous voulez.' : ''}`)
            : r && g.sujet && !r.socle && r.total > g.sujet.colonnes + (g.sujet.operations ?? 0) ? h('p', {}, `Cette semaine, à l'ancien format : ${r.points} / ${r.total}. Le sujet est maintenant plus court : vous pouvez le repasser quand vous voulez.`)
            : r ? h('p', {}, `Meilleur passage cette semaine : ${r.points} / ${r.total} (${chiffresVerdict(r.points, r.total).pct} %, il faut ${Math.round(seuilExamen(g) * 100)} %). Pas encore réussi, et c'est normal : retentez quand vous voulez.`)
              : h('p', {}, g.officiel ? 'Installez-vous au calme, soroban prêt, crayon en main. Réussi, il valide ce niveau et tous les grades d\'en dessous, par équivalence (le kyū officiel se passe ensuite en « Épreuve officielle ») ; raté, il ne vous retire rien.' : 'Installez-vous au calme, soroban prêt, crayon en main. Réussi, il vous donne le grade ; raté, il ne vous retire rien.'),
          // Trois premiers grades : le socle (sans chrono) donne le grade ; le format complet est facultatif.
          aSocle(g) ? h('div', { class: 'carte avis' },
            h('p', { style: 'margin-top:0' }, h('strong', {}, 'Ce grade se passe en deux temps. '), `Phase 1, le socle : ${SOCLE.colonnes} colonnes, SANS chrono, ${Math.ceil(SOCLE.colonnes * SOCLE.seuil)} justes : elle donne le grade${obtenu ? ' (réussie ✓)' : ''}. Phase 2, facultative : le format complet, chronométré${completObtenu(d, g) ? ' (réussie ✓)' : ''}.`),
            h('button', { class: `btn${obtenu ? '' : ' principal'}`, onclick: () => lancerSocle(g) }, `Phase 1 : le socle, sans chrono${obtenu ? ' (refaire)' : ''}`)) : null,
          h('div', { class: 'ligne' },
            h('button', { class: `btn${aSocle(g) && !obtenu ? '' : ' principal'}`, onclick: () => lancer(g, format) }, `${aSocle(g) ? 'Phase 2 (facultative) : format complet' : r || obtenu ? 'Passer l\'examen' : 'Commencer l\'examen'} · ${decrire(format)}`),
            g.sujet ? null : h('button', { class: 'btn', onclick: () => lancer(g, autre) }, `L'autre format : ${decrire(autre)}`))));
      }
      el.append(h('h2', {}, 'Les grades préparatoires'),
        h('p', { class: 'discret' }, 'Les 20e au 11e kyū sont propres à cette application : ils jalonnent le parcours avant le 10e kyū, mais n\'ont aucune valeur officielle (Zenkoren a bien des 15e à 11e kyū, mais avec ses propres sujets, non publiés). Ils ne dépassent jamais le format du 10e kyū : 5 lignes de 2 chiffres. Les vrais kyū (10e au 1er), au format des examens japonais, se passent en « Épreuve officielle », depuis la page Grades.'),
        h('div', { class: 'liste-paliers' }, PREKYU.map((x) => {
          const obtenu = prekyuObtenu(d, x);
          const ouvert = prekyuAccessible(d, x);
          return h('div', { class: `ligne-palier${obtenu ? ' valide' : ''}` },
            h('span', { class: `icone etat-${obtenu ? 'fait' : ouvert ? 'ouvert' : 'ferme'}` }, obtenu ? '✓' : ouvert ? '○' : '·'), h('span', { class: 'titre' }, `${x.nom} · ${x.theme}`),
            h('span', { class: 'statut' }, obtenu ? (d.records[`prekyu-${x.id}`]?.date ? `obtenu le ${new Date(`${d.records[`prekyu-${x.id}`].date}T12:00`).toLocaleDateString('fr-FR')}` : 'obtenu par équivalence') : ouvert ? 'accessible' : 'leçons à valider'));
        })));
    }

    /** Phase 1 des premiers grades : le socle, 10 colonnes sans chrono, 80 % : il donne le grade. */
    function lancerSocle(g) {
      // 0.58 (audit 0.57 A3-02) : un titre (pour les lecteurs d'écran) pendant l'examen.
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, '← Passage de kyū'), h('h1', { class: 'lecteur' }, `Passage de kyū · ${g.nom}`),
        h('p', { class: 'consigne' }, `Le socle du ${g.nom} : ${SOCLE.colonnes} colonnes, sans chrono. Prenez le temps qu'il faut : seule la justesse compte (${Math.ceil(SOCLE.colonnes * SOCLE.seuil)} justes sur ${SOCLE.colonnes}).`));
      feuille = creerFeuille(el, {
        titre: `${g.nom} · le socle · ${SOCLE.colonnes} colonnes, sans chrono`,
        sections: [{ problemes: sujetExamen(progression(), { ...g, colonnes: SOCLE.colonnes }) }],
        surFin: (b) => {
          const reussi = chiffresVerdict(b.justes, b.total, SOCLE.seuil).reussi;
          enregistrerSession({ module: 'examen', mode: 'socle', reglages: { grade: g.id, format: 'socle' }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          proposerMeilleurScore(cleSemaine(aujourdhui()), b.justes, { total: b.total, grade: g.id, reussi: reussi || !!resultatSemaine(progression(), aujourdhui())?.reussi, dureeMs: b.dureeMs, socle: true }).then(async () => {
            if (reussi) for (const x of PREKYU.slice(0, PREKYU.indexOf(g) + 1)) if (!prekyuObtenu(progression(), x)) await proposerMeilleurScore(`prekyu-${x.id}`, b.justes, { reussi: true, socle: true });
            app.majBadges?.();
          });
          const erreurs = listeErreurs(b.resultats.filter((x) => x.reponse !== null));
          return h('div', { class: 'carte bilan' },
            verdictExamen({ justes: b.justes, total: b.total, seuil: SOCLE.seuil, vides: b.resultats.filter((x) => x.reponse === null).length, dureeMs: b.dureeMs }),
            h('p', {}, reussi ? `${g.nom} obtenu : le socle est là. Quand vous voudrez, tentez la phase 2 : le même contenu, en format complet et chronométré. Elle est facultative.`
              : 'Rien de grave, et rien de perdu : regardez vos erreurs ci-dessous, puis retentez quand vous voulez.'),
            erreurs ?? null,
            h('div', { class: 'ligne' },
              reussi ? h('button', { class: 'btn', onclick: () => lancer(g) }, 'Phase 2 : format complet, chronométré') : h('button', { class: 'btn principal', onclick: () => lancerSocle(g) }, 'Retenter le socle'),
              h('button', { class: 'btn', onclick: () => accueil() }, 'Retour')));
        },
      });
    }

    /**
     * 0.59.1 : avant le chrono, ce qui attend : le contenu exact (colonnes, lignes, chiffres, × et ÷),
     * le temps, le nombre de justes demandé, ce que la réussite donne. Le chrono part au clic.
     */
    function lancer(g, format = formatSemaine(g, aujourdhui())) {
      const sections = sectionsBlanc(progression(), g, format);
      const sprints = format === 'sprints';
      const minutes = minutesBlanc(format);
      const total = sections.reduce((t, x) => t + x.problemes.length, 0);
      const seuil = seuilExamen(g);
      const pct = Math.round(seuil * 100);
      const requis = chiffresVerdict(0, total, seuil).requis;
      const colonnes = (n) => `${n} colonne${n > 1 ? 's' : ''} de ${g.lignes} lignes à ${g.chiffres} chiffre${g.chiffres > 1 ? 's' : ''} : additions et soustractions, ${g.theme.replace(/^format[^)]*\),\s*/, '')}`;
      const contenu = (x) => (/multipl/i.test(x.titre ?? '') && /divis/i.test(x.titre ?? '')
        ? `${x.problemes.length} multiplications et divisions (${[g.mul?.titre, g.div?.titre].filter(Boolean).join(' ; ')})`
        : /multipl/i.test(x.titre ?? '') ? `${x.problemes.length} multiplications (${g.mul?.titre ?? ''})`
          : /divis/i.test(x.titre ?? '') ? `${x.problemes.length} divisions (${g.div?.titre ?? ''})`
            : colonnes(x.problemes.length));
      const enjeu = g.id === 'hebdo'
        ? 'Réussi ou non, il ne change pas votre grade : il entretient le rythme d\'examen et montre ce qui reste fragile.'
        : g.officiel ? `Réussi, il valide le ${g.nom.replace(/ \(.*$/, '')} et les grades d'en dessous par équivalence (le kyū officiel se passe ensuite en « Épreuve officielle »). Raté, il ne vous retire rien.`
          : `Réussi, il vous donne le ${g.nom}. Raté, il ne vous retire rien.`;
      let go = null;
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, '← Passage de kyū'),
        h('h1', {}, g.id === 'hebdo' ? 'Examen de la semaine' : `Examen · ${g.nom}`),
        h('div', { class: 'carte presentation-examen' },
          h('h2', { style: 'margin-top:0' }, sprints ? `Deux sprints de ${MINUTES_BLANC_SPRINT} minutes` : `Un sujet de ${minutes} minutes`),
          h('p', {}, sprints ? 'Chaque sprint a son propre chrono : à la fin du temps, on passe au suivant, sans revenir en arrière.' : `Un seul chrono pour tout le sujet : ${total} problèmes en ${minutes} minutes.`),
          h('table', { class: 'contenu-examen' }, sections.map((x, i) => h('tr', {},
            h('th', {}, sprints ? (x.titre ?? `Sprint ${i + 1}`) : (x.titre ?? 'Colonnes')),
            h('td', {}, contenu(x)),
            sprints ? h('td', {}, `${x.minutes ?? MINUTES_BLANC_SPRINT} min · ${Math.ceil(x.problemes.length * SEUIL)} justes sur ${x.problemes.length}`) : null))),
          h('p', {}, h('strong', {}, 'Pour réussir : '), sprints
            ? `${pct} % de justes dans CHAQUE sprint (pas de compensation de l'un sur l'autre).`
            : `${pct} % de justes, soit ${requis} sur ${total}. ${g.sujet ? 'Le temps est large, comme au 10e kyū : prenez-le, puis relisez vos réponses.' : 'Il n\'est pas nécessaire de tout finir.'}`),
          h('p', {}, h('strong', {}, 'Ce que ça donne : '), enjeu),
          h('ul', { class: 'discret' },
            h('li', {}, 'Soroban prêt, crayon en main, au calme. Pas d\'aide pendant l\'examen.'),
            h('li', {}, 'Faites les problèmes dans l\'ordre que vous voulez ; une case vide compte fausse.'),
            h('li', {}, '« Vérifier avant de corriger » (見直し) permet de relire ses réponses avant la correction ; « Imprimer » donne le sujet sur papier.')),
          h('div', { class: 'ligne' },
            go = h('button', { class: 'btn principal grand-bouton', onclick: () => demarrer(g, format, sections) }, 'Commencer l\'examen ', h('kbd', {}, 'Entrée')),
            h('button', { class: 'btn', onclick: () => accueil() }, 'Pas maintenant'))));
      go.focus();
    }

    function demarrer(g, format, sections) {
      remplir(el, h('button', { class: 'lien', onclick: () => accueil() }, '← Passage de kyū'), h('h1', { class: 'lecteur' }, `Passage de kyū · ${g.nom}`));
      const sprints = format === 'sprints';
      if (sprints) el.append(h('p', { class: 'consigne' }, `Deux sprints de ${MINUTES_BLANC_SPRINT} minutes, l'un après l'autre : à la fin du temps, on passe au suivant. ${Math.round(SEUIL * 100)} % de justes dans chacun.`));
      feuille = creerFeuille(el, {
        titre: `${g.nom} · ${sprints ? `2 sprints de ${MINUTES_BLANC_SPRINT} minutes` : `${sections.reduce((t, x) => t + x.problemes.length, 0)} problèmes · ${minutesBlanc(format)} minutes`}`,
        sections,
        minutes: minutesBlanc(format),
        parEpreuve: sprints,
        mesure: { source: 'examen', grade: g.officiel ? SYSTEMES[g.systeme]?.grades.find((x) => x.id === g.officiel) ?? null : null },
        surFin: (b) => {
          const okSprint = (x) => chiffresVerdict(x.justes, x.total).reussi;
          const reussi = sprints ? b.parSection.every(okSprint) : chiffresVerdict(b.justes, b.total, seuilExamen(g)).reussi;
          enregistrerSession({ module: 'examen', mode: 'kyu', reglages: { grade: g.id, format }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          const info = h('p', {});
          // 0.59.1 : un passage réussi dans la semaine le reste, même si un essai raté fait plus de justes ensuite.
          proposerMeilleurScore(cleSemaine(aujourdhui()), b.justes, { total: b.total, grade: g.id, reussi: reussi || !!resultatSemaine(progression(), aujourdhui())?.reussi, dureeMs: b.dureeMs }).then(async () => {
            // Réussir un grade accorde aussi les grades préparatoires d'avant.
            // Un kyū officiel réussi en examen blanc : les grades d'en dessous suivent par équivalence.
            if (reussi && g.officiel) await proposerMeilleurScore(cleBlanc(SYSTEMES[g.systeme], g.officiel), b.justes, { reussi: true, total: b.total, demontre: epreuveDemontree(b.resultats) });
            else if (reussi && g.id !== 'hebdo') {
              if (aSocle(g)) await proposerMeilleurScore(`prekyu-${g.id}-complet`, b.justes, { reussi: true });
              for (const x of PREKYU.slice(0, PREKYU.indexOf(g) + 1)) if (!prekyuObtenu(progression(), x)) await proposerMeilleurScore(`prekyu-${x.id}`, b.justes, { reussi: true });
            }
            app.majBadges?.();
          });
          const manque = sprints ? Math.max(...b.parSection.map((x) => chiffresVerdict(x.justes, x.total).manque)) : chiffresVerdict(b.justes, b.total, seuilExamen(g)).manque;
          info.textContent = reussi
            ? `${g.nom} réussi, bravo.${g.officiel ? ' Les grades d\'en dessous sont acquis par équivalence. Le kyū officiel, lui, se passe en « Épreuve officielle » (page Grades), au format japonais.' : g.id === 'hebdo' ? ' Cet examen entretient le rythme d\'examen ; il ne donne pas de grade.' : ''}`
            : `${manque <= 3 ? 'C\'est tout près. ' : ''}Un examen se réussit rarement du premier coup, et cet échec ne vous retire rien. Regardez vos erreurs ci-dessous, retravaillez-les tranquillement, et retentez quand vous voulez.`;
          // Colonnes répondues mais fausses (les cases vides : le temps a manqué).
          const erreurs = listeErreurs(b.resultats.filter((x) => x.reponse !== null));
          return h('div', { class: 'carte bilan' },
            verdictExamen({ justes: b.justes, total: b.total, reussi, seuil: seuilExamen(g), parties: sprints ? b.parSection.map((x, i) => ({ titre: x.titre ?? `Sprint ${i + 1}`, justes: x.justes, total: x.total })) : null,
              vides: b.resultats.filter((x) => x.reponse === null).length, dureeMs: b.dureeMs, minutes: minutesBlanc(format) }),
            info,
            erreurs ?? null,
            h('div', { class: 'ligne' }, boutonNaoshi(el, b.resultats, { source: 'examen', retour: () => accueil() }), h('button', { class: 'btn', onclick: () => accueil() }, 'Retour')));
        },
      });
    }

    if (params.auto) {
      const g = examenDeLaSemaine(progression());
      if (g && aSocle(g) && !prekyuObtenu(progression(), g)) lancerSocle(g); else if (g) lancer(g); else accueil();
    } else accueil();
    return () => feuille?.detruire();
  },
};
