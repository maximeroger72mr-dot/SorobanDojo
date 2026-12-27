/**
 * Drills : 123456789 et ses variantes progressives, même nombre répété, suite des entiers.
 * Tout se fait sur son soroban ; seul le chronomètre compte (voir ui/drill.js).
 */

import { catalogueDrills, drillRepetition, drillPerso, CLASSEMENT, VALIDATIONS_DRILL, validationsDrill, CHIFFRES_UNE_VALIDATION, tempsClassement, classement, chiffresDrill, tempsPlausible, tempsJustesDrill } from '../core/drills.js';
import { enregistrerSession, proposerRecord, proposerMeilleurScore, progression, etatDrill, noterDrill, supprimerRecord } from '../core/progression.js';
import { drillOuvert, prerequisDrill, drillValide, estValide, porteMulDiv } from '../core/parcours.js';
import { SOUS_PALIERS } from '../core/curriculum.js';
import { creerDrill } from '../ui/drill.js';
import { badgeClassement } from '../ui/perles.js';
import { creerSerie, listeErreurs } from '../ui/serie.js';
import { serie81, serieTable, serieTables, produitLent, cleProduit, produitsARetravailler, serieCriblage, piresProduits, creerAcharnement, CRIBLAGE_S, ACHARNEMENT } from '../core/tables.js';
import { noterProduit, statsTables, reglagesUtilisateur, noterVolume, modifierReglages, memoTables, enregistrerTestTables, aujourdhui } from '../core/progression.js';
import { serieTestTables, suiviTestTables, CRITERE_TEST } from '../core/testTables.js';
import { creerVitesseTables, ciblesVitesse, etatVitesseTables, suiviVitesseTables, VITESSE_TABLES } from '../core/vitesseTables.js';
import { SEUIL_PRODUIT_S, medianeProduit } from '../core/tables.js';
import { produitsARetenir, MEMO } from '../core/memoTables.js';
import { creerRetenir } from '../ui/retenir.js';
import { sprintQuotient, raisonnement, classementQuotient, CLASSEMENT_QUOTIENT, COUPLES_SPRINT, PENALITE_MS } from '../core/quotient.js';
import { h, formaterDuree, formaterNombre, remplir, raccourcis } from '../ui/dom.js';

const NOMS_FAMILLES = { petit: 'petits amis', grand: 'grands amis', mixte: 'combinaisons', cascade: 'cascades' };

/** Acharnement : secondes laissées pour relire les produits visés et leur résultat avant le départ. */
const SECONDES_RAPPEL = 5;

export default {
  id: 'drills',
  titre: 'Drills',
  paramsRetour: (p = {}) => ({ section: p.section === 'tables' || p.tables || p.quotient ? 'tables' : 'gestes' }),
  titreDe: (p = {}) => (p.section === 'tables' || p.tables || p.quotient ? 'Tables (九九)' : 'Drills de gestes'),
  monter(el, app, params = {}) {
    let nettoyer = null;
    const changer = (f) => { nettoyer?.(); remplir(el); nettoyer = f() ?? null; };
    const record = (id) => progression().records[`drill-${id}`] ?? null;

    // Deux pages : les drills de gestes (additions et soustractions) et les tables (× et ÷).
    let section = params.section ?? (params.tables || params.quotient ? 'tables' : 'gestes');

    function catalogueTables() {
      section = 'tables';
      // Tables de multiplication (九九)
      // Plusieurs tables au choix, mélangées (cases à cocher), avec deux raccourcis.
      const TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19];
      const cases = TABLES.map((n) => h('input', { type: 'checkbox', value: n, checked: [7, 8, 9].includes(n) }));
      const cocher = (liste) => cases.forEach((c) => { c.checked = liste.includes(Number(c.value)); });
      const choixTable = h('div', { class: 'choix-tables' },
        h('div', { class: 'ligne' }, ...cases.map((c, i) => h('label', { class: 'case-table' }, c, ` ${TABLES[i]}`))),
        h('div', { class: 'ligne' },
          h('button', { class: 'lien', onclick: () => cocher([6, 7, 8, 9]) }, '6 à 9'),
          h('button', { class: 'lien', onclick: () => cocher([2, 3, 4, 5, 6, 7, 8, 9]) }, 'toutes (2 à 9)'),
          h('button', { class: 'lien', onclick: () => cocher([12, 13, 14, 15, 16, 17, 18, 19]) }, 'diviseurs (12 à 19)'),
          h('button', { class: 'lien', onclick: () => cocher([]) }, 'aucune')));
      const tablesChoisies = () => cases.filter((c) => c.checked).map((c) => Number(c.value));
      const rec81 = progression().records['tables-81'];
      // 0.45 : produits souvent faux : à retenir d'abord, sans chrono (ils sortent des exercices de vitesse).
      const aRetenir = produitsARetenir(statsTables(), memoTables());
      // 0.53 : où en est la porte de la multiplication, côté tables.
      // 0.56.6 : les tables ne ferment plus que le « × 2 » (p6-3a).
      const porte = estValide(progression(), 'p6-3a') ? null : porteMulDiv(progression(), SOUS_PALIERS.find((x) => x.id === 'p6-3a')).conditions.filter((c) => /tables/.test(c.court));
      // 0.57 : test des tables (36 produits), chaque semaine puis à 1 mois.
      const suivi = suiviTestTables(progression(), aujourdhui());
      el.append(h('h1', {}, 'Tables (九九)'),
        suivi?.actif ? h('div', { class: 'carte' }, h('strong', {}, 'Test des tables : '),
          suivi.dernier ? `dernier ${suivi.dernier.rapides ?? suivi.dernier.justes - suivi.dernier.lents} / ${suivi.dernier.total} justes et rapides (${suivi.dernier.reussi ? 'réussi' : 'pas encore'}) · ` : '',
          suivi.du ? 'à faire aujourd\'hui.' : `prochain le ${new Date(suivi.prochain).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}.`,
          h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: suivi.du ? 'btn principal' : 'btn', onclick: () => changer(ecranTestTables) }, suivi.du ? 'Passer le test' : 'Le passer maintenant'))) : null,
        carteVitesse(),
        porte?.length ? h('p', { class: 'carte' }, h('strong', {}, 'Porte de la multiplication par 2 chiffres : '), porte.every((c) => c.ok) ? 'les tables sont prêtes.' : porte.filter((c) => !c.ok).map((c) => c.texte).join(' ; ') + '.') : null,
        aRetenir.length ? h('div', { class: 'carte pourquoi' }, h('strong', {}, `À retenir (${aRetenir.length}) : `), aRetenir.map((c) => c.replace('x', ' × ')).join(' · '), '. ',
          `Souvent faux : la vitesse n'y peut rien, il faut d'abord les mettre en mémoire. Sans chrono, avec un repère pour chacun ; ils sont retirés des exercices de vitesse jusqu'à être retenus (justes du premier coup ${MEMO.jours} jours différents).`,
          h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: 'btn principal', onclick: () => changer(ecranRetenir) }, 'Retenir (sans chrono)'))) : null,
        h('p', { class: 'discret' }, 'Réponse à taper le plus vite possible. La vitesse des produits fait celle des multiplications et des divisions. Chaque erreur coûte 3 secondes dans le défi des 81.'),
        h('div', { class: 'ligne' },
          h('button', { class: aRetenir.length ? 'btn' : 'btn principal', onclick: () => changer(() => ecranTables('81')) }, `Les 81 produits${rec81 ? ` (record ${formaterDuree(rec81.dureeMs)})` : ''}`),
          h('button', { class: 'btn', onclick: () => changer(() => ecranTables('lents')) }, produitsARetravailler(statsTables()).length ? `Mes produits à retravailler (${produitsARetravailler(statsTables()).length})` : 'Mes 20 produits les plus lents'),
        ),
        h('h3', {}, 'Criblage et acharnement'),
        h('details', { class: 'comment-ca-marche' }, h('summary', {}, 'Comment ça marche ?'), h('p', { class: 'discret' }, `Criblage : les 36 produits de base (2 × 2 à 9 × 9) en ${CRIBLAGE_S} secondes, pour repérer ceux qui accrochent. Acharnement : vos ${ACHARNEMENT.produits} pires produits seulement ; un produit faux ou lent revient ${ACHARNEMENT.retour} questions plus tard ; chacun est acquis à ${ACHARNEMENT.suite} réponses justes sur les 4 dernières sous son seuil (80 % de son temps habituel, entre ${ACHARNEMENT.rapide.toLocaleString('fr-FR')} et ${ACHARNEMENT.lent.toLocaleString('fr-FR')} s). Le chrono s'arrête à la première touche.`)),
        h('div', { class: 'ligne' },
          h('button', { class: 'btn', onclick: () => changer(() => ecranRapide('criblage')) }, `Criblage · ${CRIBLAGE_S} s${progression().records['tables-criblage'] ? ` (record ${progression().records['tables-criblage'].points} / 36)` : ''}`),
          h('button', { class: 'btn', onclick: () => changer(() => ecranRapide('acharnement')) }, `Acharnement : ${piresProduits(statsTables(), ACHARNEMENT.produits, exclus()).map(([a, b]) => `${a} × ${b}`).join(', ')}`)),
        h('h3', {}, 'Mes tables, mélangées'),
        choixTable,
        h('button', { class: 'btn', onclick: () => { const t = tablesChoisies(); if (t.length) changer(() => ecranTables(t)); } }, 'Commencer avec ces tables'));
      // Sprint d'estimation du quotient : ouvert dès la première leçon de division (par 1 chiffre),
      // pour que l'estimation soit un réflexe en arrivant à la division par 2 chiffres.
      if (estValide(progression(), 'p7-1') || reglagesUtilisateur().decouverte) {
        const recQ = progression().records['sprint-quotient'];
        const clQ = recQ ? classementQuotient(recQ.dureeMs) : null;
        el.append(h('h2', {}, 'Estimation du quotient (商)'),
          h('p', { class: 'discret' }, `${COUPLES_SPRINT} divisions par 2 chiffres, comme au milieu d'un calcul (150 ÷ 18) : tapez d'UNE touche le vrai chiffre du quotient, déjà corrigé. C'est le réflexe qui fait la vitesse des divisions.`),
          h('p', { class: 'classement-objectifs' }, CLASSEMENT_QUOTIENT.map((c) => badgeClassement(c.id, `${c.nom} ≤ ${formaterDuree(c.s * COUPLES_SPRINT * 1000)}`))),
          h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(ecranQuotient) }, 'Sprint : 20 estimations'),
            recQ ? h('span', { class: 'discret' }, `Record : ${formaterDuree(recQ.dureeMs)}`, clQ ? [' · ', badgeClassement(clQ.id, clQ.nom)] : '') : null));
      }
    }

    /** 0.45 : produits à retenir : hors des exercices de vitesse tant qu'ils ne sont pas retenus. */
    function exclus() { return new Set(produitsARetenir(statsTables(), memoTables())); }

    /** 0.65 : les quatre critères de la vitesse des tables, cochés ou non. */
    function objectifsVitesse(e) {
      const s = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const nom = (c) => c.replace('x', ' × ');
      const V = VITESSE_TABLES;
      const liste = (l, f = nom) => `${l.slice(0, 6).map(f).join(' · ')}${l.length > 6 ? ` · et ${l.length - 6} autres` : ''}`;
      const lignes = [
        [e.criteres.moyenne, `Moyenne à ${V.seuil} s au plus`, e.moyenne != null ? `${s(e.moyenne)} s` : 'pas encore mesurée'],
        [e.criteres.produits, `Chaque produit à ${V.seuil} s au plus`, e.lents.length ? `encore ${liste(e.lents, (c) => { const m = medianeProduit(statsTables(), c); return m == null ? nom(c) : `${nom(c)} (${m.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} s)`; })}` : 'tous'],
        [e.criteres.justes, `${V.justes * 100} % de justes sur les ${V.reponses} dernières réponses`, e.part == null ? 'pas encore mesuré' : `${s(Math.floor(e.part * 1000) / 10)} %${e.reponses < V.reponses ? ` (sur ${e.reponses})` : ''}`],
        [e.criteres.redondantes, 'Aucune erreur qui revient', e.redondantes.length ? `faux au moins ${V.erreurs} fois sur ${V.fenetre} : ${liste(e.redondantes)}` : 'aucune'],
      ];
      return h('ul', { class: 'objectifs-vitesse' }, lignes.map(([ok, t, v]) => h('li', { class: ok ? 'ok' : '' }, h('span', { 'aria-label': ok ? 'atteint' : 'pas encore' }, ok ? '✓' : '○'), ` ${t} : `, h('strong', {}, v))));
    }
    const jourLong = (x) => new Date(`${x}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

    function carteVitesse() {
      const v = suiviVitesseTables(progression(), aujourdhui());
      if (!v.actif) return null;
      return h('div', { class: 'carte' }, h('strong', {}, 'Vitesse des tables : '),
        v.atteint ? 'objectif atteint, une série par semaine suffit. ' : `les tables sont sues, on les accélère ${VITESSE_TABLES.parSemaine} fois par semaine. `,
        v.du ? 'À faire aujourd\'hui.' : `Prochaine série le ${jourLong(v.prochain)}.`,
        objectifsVitesse(etatVitesseTables(progression())),
        h('div', { class: 'ligne', style: 'margin-top:8px' }, h('button', { class: v.du ? 'btn principal' : 'btn', onclick: () => changer(ecranVitesse) }, `Série de vitesse : ${ciblesVitesse(statsTables(), exclus()).map((c) => c.replace('x', ' × ')).join(', ')}`)));
    }

    /** 0.65 : la série de vitesse : 4 produits visés au milieu de tous les autres (core/vitesseTables.js). */
    function ecranVitesse() {
      section = 'tables';
      const V = VITESSE_TABLES;
      const serie = creerVitesseTables(statsTables(), exclus());
      const avant = Object.fromEntries(serie.cibles.map((c) => [c, medianeProduit(statsTables(), c)]));
      const nom = (c) => c.replace('x', ' × ');
      const resultats = [];
      let ex = null;
      let debutEx = 0;
      let premiere = null;
      let debut = null;
      let fini = false;
      let attente = false;
      let minuteur = null;
      const enonce = h('div', { class: 'operation estimation' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', 'aria-label': 'Produit' });
      const compteur = h('span', { class: 'compteur' });
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogueTables) }, '← Tables'), h('h1', {}, 'Vitesse des tables'),
        h('p', { class: 'discret' }, `Aujourd'hui, ${serie.cibles.map(nom).join(', ')} reviennent souvent, au milieu des autres produits. Objectif : ${V.seuil} s au plus chacun, jusqu'à la première touche, sans perdre la justesse.`),
        h('div', { class: 'ligne' }, h('span', { style: 'flex:1' }), compteur), enonce, saisie, retour);
      const poser = () => {
        if (fini) return;
        ex = serie.suivant();
        if (!ex) { fin(); return; }
        attente = false;
        remplir(enonce, `${ex.a} × ${ex.b}`);
        saisie.value = '';
        saisie.disabled = false;
        saisie.focus();
        premiere = null;
        debutEx = performance.now();
        debut ??= debutEx;
        compteur.textContent = `${resultats.length + 1} / ${resultats.length + 1 + serie.restantes()}`;
      };
      const valider = async () => {
        if (attente || fini || !ex) return;
        const reponse = Number(saisie.value);
        const juste = reponse === ex.resultat;
        const t = ((premiere ?? performance.now()) - debutEx) / 1000;
        attente = true;
        saisie.disabled = true;
        resultats.push({ cle: cleProduit(ex.a, ex.b), juste, t });
        serie.repondre(ex, juste);
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        remplir(retour, juste ? (t > V.seuil ? `✓ ${t.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : '✓') : `✗ ${ex.a} × ${ex.b} = ${ex.resultat}`);
        await noterProduit(cleProduit(ex.a, ex.b), juste, t, reponse);
        minuteur = setTimeout(poser, juste ? 120 : 1100);
      };
      saisie.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) premiere ??= performance.now(); if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (saisie.value) valider(); } });
      saisie.addEventListener('input', () => { if (ex && saisie.value.replace(/\D/g, '').length >= String(ex.resultat).length) valider(); });
      async function fin() {
        fini = true;
        const justes = resultats.filter((r) => r.juste);
        saisie.remove();
        remplir(enonce);
        remplir(retour);
        compteur.textContent = '';
        await enregistrerSession({ module: 'drills', mode: 'tables-vitesse', total: resultats.length, justes: justes.length, dureeMs: Math.round(performance.now() - debut) });
        const s = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        const moyenne = justes.length ? justes.reduce((a, r) => a + r.t, 0) / justes.length : null;
        const v = suiviVitesseTables(progression(), aujourdhui());
        el.append(h('div', { class: 'carte bilan' },
          h('div', { class: 'grand' }, `${justes.length} / ${resultats.length}`),
          h('p', {}, moyenne != null ? `${s(moyenne)} s en moyenne aujourd'hui` : 'Aucune réponse juste aujourd\'hui.'),
          h('ul', { class: 'gains-acharnement' }, serie.cibles.map((c) => {
            const t = justes.filter((r) => r.cle === c).map((r) => r.t).sort((x, y) => x - y);
            const m = t.length ? (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2 : null;
            const faux = resultats.filter((r) => r.cle === c && !r.juste).length;
            return h('li', {}, `${nom(c)} : ${avant[c] != null ? `${s(avant[c])} s → ` : ''}${m != null ? `${s(m)} s` : 'pas encore juste'}${faux ? `, ${faux} faux` : m != null && m <= V.seuil ? ' ✓' : ''}`);
          })),
          h('h3', {}, v.atteint ? 'Objectif atteint' : 'Où en est l\'objectif'),
          objectifsVitesse(etatVitesseTables(progression())),
          v.actif ? h('p', { class: 'discret' }, `Prochaine série le ${jourLong(v.prochain)}.`) : null,
          h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(catalogueTables) }, 'Toutes les tables'))));
      }
      poser();
      return () => {
        clearTimeout(minuteur);
        if (!fini) interrompre('tables-vitesse', resultats.length, resultats.filter((r) => r.juste).length, performance.now() - (debut ?? performance.now()));
        fini = true;
      };
    }

    /** 0.45 : retenir un produit (sans chrono). */
    function ecranRetenir() {
      section = 'tables';
      return creerRetenir(el, { retour: () => changer(catalogueTables) });
    }

    function catalogue() {
      if (section === 'tables') { catalogueTables(); return; }
      const drills = catalogueDrills();
      const groupes = [...new Set(drills.map((d) => d.groupe))];
      el.append(h('h1', {}, 'Drills de gestes'),
        h('p', {}, 'Des suites classiques à faire sur votre soroban, chronométrées, du plus simple au plus long.'),
        h('details', { class: 'comment-ca-marche' }, h('summary', {}, 'Comment ça marche ?'), h('p', { class: 'discret' }, `Elles se suivent du plus simple au plus long : un drill est validé après ${VALIDATIONS_DRILL} passages justes sous le temps bronze (un seul au-delà de ${CHIFFRES_UNE_VALIDATION} chiffres), et ouvre le suivant. Les drills des grands amis s'ouvrent dès la leçon des grands amis ; les défis sont facultatifs. Revenez-y ensuite pour décrocher l'argent, l'or et le platine.`)));
      const prog = progression();
      for (const g of groupes.filter((x) => x !== 'Même nombre répété')) {
        el.append(h('h2', {}, g), h('div', { class: 'liste-paliers' }, drills.filter((d) => d.groupe === g).map((d) => {
          const ouvert = drillOuvert(prog, d);
          const valide = drillValide(prog, d.id);
          const rec = record(d.id);
          const cl = rec ? classement(d, rec.dureeMs) : null;
          const pre = prerequisDrill(prog, d);
          const chaine = drills.filter((x) => !x.entree && !x.defi);
          const precedent = chaine[chaine.indexOf(d) - 1];
          let statut;
          if (!ouvert) {
            statut = pre.lecons.length ? `après « ${SOUS_PALIERS.find((s) => s.id === pre.lecons[0]).titre} »`
              : pre.familles.length ? `demande : ${pre.familles.map((f) => NOMS_FAMILLES[f]).join(', ')}` : `après « ${precedent?.titre} »`;
          }
          else if (valide) statut = `validé${rec ? ` · record ${formaterDuree(rec.dureeMs)}` : ''}`;
          else statut = `${d.defi ? 'défi : ' : 'à valider : '}${etatDrill(d.id).validations} / ${validationsDrill(d)} sous ${formaterDuree(tempsClassement(d, 'bronze'))}`;
          return h('button', { class: `ligne-palier${valide ? ' valide' : ''}`, disabled: !ouvert, onclick: () => changer(() => ecran(d)) },
            h('span', { class: `icone etat-${valide ? 'fait' : ouvert ? 'ouvert' : 'ferme'}` }, valide ? '✓' : ouvert ? '○' : '·'), h('span', { class: 'titre' }, d.titre),
            cl ? badgeClassement(cl.id, cl.nom) : null,
            h('span', { class: 'statut' }, statut));
        })));
      }
      const choixN = h('select', {}, [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33, 44, 55, 66, 77, 88, 99, 111, 333, 777, 999].map((n) => h('option', { value: n }, n)));
      choixN.value = '7';
      const choixFois = h('select', {}, [10, 20, 30].map((n) => h('option', { value: n }, `${n} fois`)));
      const ar = h('input', { type: 'checkbox', checked: true });
      // Générateur : un drill sur mesure (longueur du pas, nombre d'étapes, sous-totaux).
      const gen = { chiffres: 3, varie: false, etapes: 9, forme: 'retour', tousLes: 3, nombre: '', ...(reglagesUtilisateur().drillPerso ?? {}) };
      gen.forme ??= gen.retour === false ? 'aller' : 'retour';
      const sel = (cle, options, conv = Number, apres = null) => { const x = h('select', { onchange: (e) => { gen[cle] = conv(e.target.value); apres?.(); } }, options.map(([v, t]) => h('option', { value: v }, t))); x.value = String(gen[cle]); return x; };
      // Le pas répété peut être saisi (ex. 789 pour cibler les grands amis) ; vide : tiré au
      // hasard, chiffres tous distincts et sans zéro.
      const saisiePas = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-pas', placeholder: 'au hasard', value: gen.nombre ?? '', 'aria-label': 'Nombre à répéter (vide : au hasard)', oninput: (e) => { gen.nombre = e.target.value.replace(/\D/g, '').slice(0, 9); e.target.value = gen.nombre; } });
      const labelPas = h('label', { title: 'Le nombre exact à répéter. Vide : un nombre aux chiffres tous distincts, sans zéro, de la longueur choisie.' }, 'Nombre ', saisiePas);
      const majPas = () => { labelPas.style.display = gen.varie ? 'none' : ''; };
      el.append(h('h2', {}, 'Drill sur mesure'),
        h('p', { class: 'discret' }, 'Composez votre drill : le nombre ajouté (saisi, ou tiré avec des chiffres tous distincts), le nombre d\'étapes, la forme (additions, aller-retour, ou descente : soustractions seules depuis un grand nombre déjà posé) et des sous-totaux de contrôle à intervalles réguliers.'),
        h('div', { class: 'ligne reglages' },
          sel('varie', [['false', 'le même nombre à chaque ligne'], ['true', 'un nombre différent à chaque ligne']], (v) => v === 'true', majPas),
          labelPas,
          h('label', {}, 'Longueur ', sel('chiffres', [[0, 'au hasard (3 à 9 chiffres)'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, `${n} chiffre${n > 1 ? 's' : ''}`])])),
          h('label', {}, 'Étapes ', sel('etapes', [5, 9, 10, 15, 20, 30, 50].map((n) => [n, `${n} lignes`]))),
          sel('forme', [['retour', 'additions, puis retour à 0'], ['aller', 'additions seules'], ['descente', 'descente : soustractions seules, du total à 0']], String),
          h('label', {}, 'Sous-totaux ', sel('tousLes', [[0, 'aucun'], [3, 'toutes les 3 lignes'], [5, 'toutes les 5 lignes'], [10, 'toutes les 10 lignes']])),
          h('button', { class: 'btn principal', onclick: async () => {
            const reglages = { ...gen, nombre: gen.nombre ? Number(gen.nombre) : null };
            await modifierReglages({ drillPerso: { ...gen } });
            changer(() => ecran(drillPerso(reglages), { tousLes: gen.tousLes, reglages }));
          } }, 'Générer et commencer')));
      majPas();
      el.append(h('h2', {}, 'Même nombre répété'),
        h('p', { class: 'discret' }, 'Ajouter le même nombre en boucle fait passer chaque tige par tous les cas : le meilleur exercice pour ancrer les amis d\'un chiffre.'),
        h('div', { class: 'ligne' }, 'Ajouter', choixN, choixFois, h('label', {}, ar, ' puis revenir à 0'),
          h('button', { class: 'btn principal', onclick: () => changer(() => ecran(drillRepetition(Number(choixN.value), Number(choixFois.value), ar.checked))) }, 'Commencer')));
    }

    /** Écran d'un drill ; `retour` permet de revenir ailleurs (ex. séance du jour). */
    function ecran(d, o = {}) {
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogue) }, '← Tous les drills'),
        h('h1', {}, d.titre), h('p', {}, d.description),
        h('p', { class: 'classement-objectifs' }, CLASSEMENT.map((c) => badgeClassement(c.id, `${c.nom} ≤ ${formaterDuree(tempsClassement(d, c.id))}`)),
          d.perso ? h('span', { class: 'discret' }, o.tousLes ? ` · sous-total affiché toutes les ${o.tousLes} lignes` : '')
            : h('span', { class: 'discret' }, ` · validation : ${validationsDrill(d) > 1 ? `${validationsDrill(d)} passages justes` : 'un passage juste'} sous le temps bronze (${Math.min(etatDrill(d.id).validations, validationsDrill(d))} / ${validationsDrill(d)})`)),
        !d.perso && record(d.id) ? h('p', { class: 'discret' }, `Record : ${formaterDuree(record(d.id).dureeMs)}. `,
          h('button', { class: 'lien', onclick: async () => { if (confirm('Supprimer ce record ? Le prochain passage juste deviendra votre record.')) { await supprimerRecord(`drill-${d.id}`); changer(() => ecran(d, o)); } } }, 'Supprimer ce record')) : null);
      const drill = creerDrill(el, d, {
        record: d.perso ? undefined : record(d.id),
        tousLes: o.tousLes ?? 0,
        surFin: async ({ juste, dureeMs }) => {
          noterVolume(chiffresDrill(d));
          if (d.perso) {
            // Drill sur mesure : pas de record ni de validation (les nombres changent à chaque fois).
            await enregistrerSession({ module: 'drills', mode: 'perso', reglages: { ...o.reglages }, total: 1, justes: juste ? 1 : 0, dureeMs });
            const cl = juste ? classement(d, dureeMs) : null;
            return h('div', { class: 'ligne', style: 'margin-top:8px' },
              cl ? badgeClassement(cl.id, cl.nom) : null,
              h('span', {}, !juste ? 'Résultat faux : reprenez en suivant les sous-totaux.' : cl ? `${cl.nom} à cette allure.` : `Juste, au-dessus du temps bronze (${formaterDuree(tempsClassement(d, 'bronze'))}).`),
              h('button', { class: 'btn principal', onclick: () => changer(() => ecran(drillPerso(o.reglages), o)) }, 'Un autre, même réglage'),
              h('button', { class: 'btn', onclick: () => changer(catalogue) }, 'Tous les drills'));
          }
          // 0.40 : un temps impossible (soroban encore sur le résultat du passage précédent) ne
          // compte pas : ni record, ni médaille, ni validation.
          if (juste && !tempsPlausible(d, dureeMs, tempsJustesDrill(progression(), d.id))) {
            await enregistrerSession({ module: 'drills', mode: d.id, reglages: { priorite: !!params.priorite, impossible: true }, total: 1, justes: 0, dureeMs });
            return h('div', { class: 'ligne', style: 'margin-top:8px' },
              h('span', {}, `Temps impossible (${formaterDuree(dureeMs)}) : le soroban montrait sans doute encore le résultat du passage précédent. Ce passage ne compte pas. Remettez le soroban à ${formaterNombre(d.depart ?? 0)}, puis recommencez.`),
              h('button', { class: 'btn principal', onclick: () => changer(() => ecran(d)) }, 'Recommencer'),
              h('button', { class: 'btn', onclick: () => changer(catalogue) }, 'Tous les drills'));
          }
          await enregistrerSession({ module: 'drills', mode: d.id, reglages: { priorite: !!params.priorite }, total: 1, justes: juste ? 1 : 0, dureeMs });
          const nouveau = juste && await proposerRecord(`drill-${d.id}`, dureeMs);
          const cl = juste ? classement(d, dureeMs) : null;
          const avant = drillValide(progression(), d.id);
          if (cl) await noterDrill(d.id);
          const n = etatDrill(d.id).validations;
          const suivant = CLASSEMENT[CLASSEMENT.findIndex((c) => c.id === cl?.id) + 1];
          const message = !juste ? 'Résultat faux : ce passage ne compte pas. Reprenez lentement, avec les points de contrôle.'
            : !cl ? `Juste, mais au-dessus du temps bronze (${formaterDuree(tempsClassement(d, 'bronze'))}) : encore un peu de rythme.`
              : !avant && n >= validationsDrill(d) ? `${cl.nom} ! Drill validé${d.defi ? '' : ' : le suivant est ouvert'}.`
                : !avant ? `${cl.nom} ! Passage validé (${n} / ${validationsDrill(d)}).`
                  : `${cl.nom}.${suivant ? ` Prochain objectif : ${suivant.nom.toLowerCase()} en ${formaterDuree(tempsClassement(d, suivant.id))}.` : ' Le meilleur classement !'}`;
          return h('div', { class: 'ligne', style: 'margin-top:8px' },
            cl ? badgeClassement(cl.id, cl.nom) : null,
            h('span', {}, message),
            nouveau ? h('strong', {}, ' Nouveau record personnel ! ') : null,
            h('button', { class: 'btn principal', onclick: () => changer(() => ecran(d)) }, 'Recommencer'),
            h('button', { class: 'btn', onclick: () => changer(catalogue) }, 'Tous les drills'));
        },
      });
      return () => drill.detruire();
    }

    /** Série de produits de la table : 81, plus lents (20), ou table d'un nombre. */
    function ecranTables(mode) {
      const titre = mode === '81' ? 'Les 81 produits' : mode === 'lents' ? 'Mes produits les plus lents'
        : Array.isArray(mode) ? (mode.length === 1 ? `Table de ${mode[0]}` : `Tables de ${mode.slice(0, -1).join(', ')} et ${mode.at(-1)}`) : `Table de ${mode}`;
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogueTables) }, '← Tables'), h('h1', {}, titre));
      const liste = mode === '81' ? serie81() : Array.isArray(mode) ? serieTables(mode, exclus()) : typeof mode === 'number' ? serieTable(mode) : null;
      let precedent = null;
      const serie = creerSerie(el, {
        generer: () => {
          const ex = liste ? liste.shift() : produitLent(statsTables(), precedent, exclus());
          precedent = cleProduit(ex.a, ex.b);
          return ex;
        },
        nombre: liste ? liste.length : 20,
        chrono: true,
        defi: true,
        surExercice: (res, ex) => (ex.b < 10 && ex.a < 10 ? noterProduit(cleProduit(ex.a, ex.b), res.juste, res.dureeMs / 1000, res.reponse) : null),
        surInterruption: (b) => interrompre(`tables-${mode}`, b.total, b.justes, b.dureeMs),
        surFin: async (b) => {
          serie.detruire();
          const score = b.dureeMs + (b.total - b.justes) * 3000;
          await enregistrerSession({ module: 'drills', mode: `tables-${mode}`, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          const nouveau = mode === '81' && await proposerRecord('tables-81', score);
          el.append(h('div', { class: 'carte bilan' },
            h('div', { class: 'grand' }, `${b.justes} / ${b.total}`),
            h('p', {}, `Temps ${formaterDuree(b.dureeMs)}${mode === '81' ? ` · score ${formaterDuree(score)}${nouveau ? ' · nouveau record !' : ''}` : ` · ${formaterDuree(b.dureeMs / b.total)} par produit`}`),
            // Diagnostic : les produits faux ou plus lents que 2,5 s, travaillés ensuite chaque jour.
            (() => {
              const r = produitsARetravailler(statsTables());
              return r.length
                ? h('p', {}, h('strong', {}, `À retravailler (${r.length}) : `), r.slice(0, 20).map((c) => c.replace('x', ' × ')).join(' · '), '. Ils reviendront dans « Mes produits à retravailler » et dans la séance du jour, jusqu\'à passer sous 2,5 s.')
                : h('p', { class: 'retour ok' }, 'Aucun produit à retravailler : tous sont justes et sous 2,5 s.');
            })(),
            h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(() => ecranTables(mode)) }, 'Recommencer'), h('button', { class: 'btn', onclick: () => changer(catalogueTables) }, 'Toutes les tables'))),
          listeErreurs(b.resultats) ?? '');
        },
      });
      return () => serie.detruire();
    }

    /** 0.64 : écran quitté en cours de route : ce qui est fait compte pour le temps, jamais pour un record. */
    function interrompre(mode, total, justes, dureeMs) {
      if (total) enregistrerSession({ module: 'drills', mode, reglages: { interrompue: true }, total, justes, dureeMs: Math.round(dureeMs) });
    }

    /**
     * 0.57 : test des tables. Les 36 produits de base, chacun une fois, dans le désordre ; pas de limite
     * de temps globale ; le temps compté s'arrête à la première touche ; la réponse est validée dès que
     * le bon nombre de chiffres est tapé. Réussi : au plus 2 faux et 5 lents (au-dessus de 2,5 s).
     */
    function ecranTestTables() {
      const liste = serieTestTables();
      const reponses = [];
      let ex = null;
      let debutEx = 0;
      let premiere = null;
      let fini = false;
      let attente = false;
      const enonce = h('div', { class: 'operation estimation' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', 'aria-label': 'Produit' });
      const compteur = h('span', { class: 'compteur' });
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogueTables) }, '← Tables'), h('h1', {}, 'Test des tables'),
        h('p', { class: 'discret' }, `Les ${liste.length} produits de base, une fois chacun. Pas de limite de temps : chaque produit est chronométré jusqu'à votre première touche. Réussi avec ${CRITERE_TEST} (plus de ${SEUIL_PRODUIT_S.toLocaleString('fr-FR')} s).`),
        h('div', { class: 'ligne' }, h('span', { style: 'flex:1' }), compteur), h('div', { class: 'test-tables' }, enonce, saisie, retour));
      const poser = () => {
        ex = liste[reponses.length] ?? null;
        if (!ex) { fin(); return; }
        attente = false;
        remplir(enonce, `${ex.a} × ${ex.b}`);
        saisie.value = '';
        saisie.disabled = false;
        saisie.focus();
        premiere = null;
        debutEx = performance.now();
        compteur.textContent = `${reponses.length + 1} / ${liste.length}`;
      };
      const valider = () => {
        if (attente || fini || !ex) return;
        const reponse = Number(saisie.value);
        const juste = reponse === ex.resultat;
        const t = ((premiere ?? performance.now()) - debutEx) / 1000;
        attente = true;
        saisie.disabled = true;
        reponses.push({ a: ex.a, b: ex.b, juste, t, reponse });
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        remplir(retour, juste ? '✓' : `✗ ${ex.a} × ${ex.b} = ${ex.resultat}`);
        setTimeout(poser, juste ? 150 : 1100);
      };
      saisie.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) premiere ??= performance.now(); if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (saisie.value) valider(); } });
      saisie.addEventListener('input', () => { if (ex && saisie.value.replace(/\D/g, '').length >= String(ex.resultat).length) valider(); });
      async function fin() {
        if (fini) return;
        fini = true;
        saisie.remove();
        remplir(enonce);
        remplir(retour);
        const { resultat: r, suivi } = await enregistrerTestTables(reponses);
        await enregistrerSession({ module: 'drills', mode: 'tables-test', total: r.total, justes: r.justes, dureeMs: Math.round(reponses.reduce((s, x) => s + x.t, 0) * 1000) });
        const date = (x) => new Date(x).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
        const suite = suivi.etape === 'mois' ? `Les tables sont en place : prochain contrôle dans un mois, le ${date(suivi.prochain)}.`
            : r.reussi ? `Prochain test le ${date(suivi.prochain)} : encore une réussite, et il passe à un mois.` : `Prochain test le ${date(suivi.prochain)}.`;
        const nom = (c) => c.replace('x', ' × ');
        const enMemoire = exclus();
        const repetes = r.rates.filter((c) => enMemoire.has(c));
        el.append(h('div', { class: 'carte bilan' },
          h('div', { class: 'grand' }, `${r.rapides} / ${r.total}`),
          h('p', {}, `justes et rapides · ${r.reussi ? 'test réussi' : `pas encore : il faut ${CRITERE_TEST}`}`),
          r.rates.length ? h('p', {}, h('strong', {}, `Faux (${r.rates.length}) : `), r.rates.map(nom).join(' · '), repetes.length ? `. À retenir, sans chrono, avec un repère (l'erreur se répète) : ${repetes.map(nom).join(' · ')}.` : '. Une erreur isolée : rien à reprendre à part.') : null,
          r.lentsListe.length ? h('p', {}, h('strong', {}, `Lents (${r.lentsListe.length}) : `), r.lentsListe.map(nom).join(' · '), r.lentsListe.length > 1 ? '. Un temps lent isolé ne suffit pas : ils ne partent à retravailler que s\'ils l\'étaient déjà, ou le redeviennent.' : '. Un temps lent isolé ne suffit pas : il ne part à retravailler que s\'il l\'était déjà, ou le redevient.') : null,
          h('p', { class: 'discret' }, suite),
          h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(catalogueTables) }, 'Toutes les tables'))));
      }
      poser();
      return () => {
        if (!fini) interrompre('tables-test', reponses.length, reponses.filter((r) => r.juste).length, reponses.reduce((s, x) => s + x.t, 0) * 1000);
        fini = true;
      };
    }

    /**
     * Criblage (36 produits en 60 s) et acharnement (les 4 pires produits, en boucle). Le produit
     * s'affiche, on tape la réponse : elle est validée dès que le bon nombre de chiffres est tapé.
     * Le temps compté s'arrête à la PREMIÈRE touche (la frappe n'est pas du calcul).
     */
    function ecranRapide(mode) {
      const crible = mode === 'criblage';
      const liste = crible ? serieCriblage(exclus()) : null;
      const cibles = crible ? [] : piresProduits(statsTables(), ACHARNEMENT.produits, exclus());
      const acharne = crible ? null : creerAcharnement(cibles, ACHARNEMENT, statsTables());
      const resultats = [];
      let ex = null;
      let debutEx = 0;
      let premiere = null;
      let debut = null;
      let fini = false;
      let attente = false;
      const enonce = h('div', { class: 'operation estimation' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', 'aria-label': 'Produit' });
      const compteur = h('span', { class: 'compteur' });
      const chrono = h('span', { class: 'compteur chrono' });
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      const suivi = h('div', { class: 'ligne suivi-acharnement' });
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogueTables) }, '← Tables'), h('h1', {}, crible ? 'Criblage des tables' : 'Acharnement'),
        h('p', { class: 'discret' }, crible ? `Les ${liste.length} produits de base${liste.length < 36 ? ' (sans vos produits à retenir)' : ''}, ${CRIBLAGE_S} secondes. Tapez le produit : il est validé tout seul.` : `Vos ${ACHARNEMENT.produits} pires produits. Chacun est acquis quand ${ACHARNEMENT.suite} de ses 4 dernières réponses sont justes sous SON seuil : 80 % de son temps habituel, entre ${ACHARNEMENT.rapide.toLocaleString('fr-FR')} et ${ACHARNEMENT.lent.toLocaleString('fr-FR')} s (temps jusqu'à la première touche). Le produit progresse séance après séance ; ${ACHARNEMENT.rapide.toLocaleString('fr-FR')} s reste l'objectif.`),
        h('div', { class: 'ligne' }, h('span', { style: 'flex:1' }), chrono, compteur), enonce, saisie, suivi, retour);
      const majSuivi = () => {
        if (crible) return;
        const e = acharne.etat();
        remplir(suivi, Object.entries(e.suites).map(([c, n]) => h('span', { class: `pastille-table${n >= ACHARNEMENT.suite ? ' ok' : ''}`, title: `seuil : ${e.seuils[c].toLocaleString('fr-FR')} s` }, `${c.replace('x', ' × ')} (${e.seuils[c].toLocaleString('fr-FR')} s) `, '●'.repeat(Math.min(n, ACHARNEMENT.suite)) + '○'.repeat(Math.max(0, ACHARNEMENT.suite - n)))));
      };
      const poser = () => {
        ex = crible ? liste[resultats.length] ?? null : acharne.suivant();
        if (!ex) { fin(); return; }
        attente = false;
        remplir(enonce, `${ex.a} × ${ex.b}`);
        saisie.value = '';
        saisie.disabled = false;
        saisie.focus();
        premiere = null;
        debutEx = performance.now();
        debut ??= debutEx;
        compteur.textContent = crible ? `${resultats.length + 1} / ${liste.length}` : `question ${resultats.length + 1}`;
        majSuivi();
      };
      const valider = async () => {
        if (attente || fini || !ex) return;
        const reponse = Number(saisie.value);
        const juste = reponse === ex.resultat;
        const t = ((premiere ?? performance.now()) - debutEx) / 1000;
        attente = true;
        saisie.disabled = true;
        resultats.push({ ex, reponse, juste, t });
        acharne?.repondre(juste, t);
        await noterProduit(cleProduit(ex.a, ex.b), juste, t, reponse);
        retour.className = `retour ${juste ? 'ok' : 'erreur'}`;
        const seuil = crible ? null : acharne.seuil(cleProduit(ex.a, ex.b));
        const lent = juste && !crible && t > seuil;
        remplir(retour, juste ? (lent ? `Juste, mais en ${t.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s (seuil ${seuil.toLocaleString('fr-FR')} s) : il revient bientôt.` : '✓') : `✗ ${ex.a} × ${ex.b} = ${ex.resultat}`);
        setTimeout(poser, juste ? (lent ? 700 : 120) : 1100);
      };
      saisie.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) premiere ??= performance.now(); if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (saisie.value) valider(); } });
      // Validation dès que le nombre de chiffres attendu est tapé (pas d'Entrée : c'est un réflexe).
      saisie.addEventListener('input', () => { if (ex && saisie.value.replace(/\D/g, '').length >= String(ex.resultat).length) valider(); });
      const minuterie = setInterval(() => {
        if (!debut || fini) return;
        const ecoule = performance.now() - debut;
        chrono.textContent = crible ? `${Math.max(0, Math.ceil(CRIBLAGE_S - ecoule / 1000))} s` : formaterDuree(ecoule);
        if (crible && ecoule >= CRIBLAGE_S * 1000) fin();
      }, 100);
      async function fin() {
        if (fini) return;
        fini = true;
        clearInterval(minuterie);
        const dureeMs = performance.now() - (debut ?? performance.now());
        const justes = resultats.filter((r) => r.juste).length;
        saisie.remove();
        remplir(enonce);
        remplir(retour);
        await enregistrerSession({ module: 'drills', mode: `tables-${mode}`, total: resultats.length, justes, dureeMs });
        const nouveau = crible && await proposerMeilleurScore('tables-criblage', justes);
        const lents = resultats.filter((r) => !r.juste || r.t > ACHARNEMENT.lent);
        const cles = [...new Set(lents.map((r) => cleProduit(r.ex.a, r.ex.b)))];
        const e = acharne?.etat();
        el.append(h('div', { class: 'carte bilan' },
          h('div', { class: 'grand' }, crible ? `${justes} / ${liste.length}` : e.abandon ? 'Pause' : 'Terminé'),
          crible
            ? h('p', {}, `${resultats.length} produit${resultats.length > 1 ? 's' : ''} traité${resultats.length > 1 ? 's' : ''} en ${formaterDuree(dureeMs)}${nouveau ? ' · nouveau record' : ''}.`)
            : h('p', {}, e.abandon ? `${resultats.length} questions : on s'arrête là pour aujourd'hui, la mémoire travaille aussi entre deux séances.` : `Les ${cibles.length} produits acquis, en ${resultats.length} questions et ${formaterDuree(dureeMs)}.`),
          // 0.53 (retour de l'élève) : la fin montre le GAIN de chaque produit, même sans tout acquérir.
          crible ? null : h('ul', { class: 'gains-acharnement' }, Object.entries(e.gains).map(([c, g]) => h('li', {}, `${c.replace('x', ' × ')} : `,
            g.avant != null && g.apres != null ? `${g.avant.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s → ${g.apres.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : g.apres != null ? `${g.apres.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : 'pas encore juste',
            e.suites[c] >= ACHARNEMENT.suite ? ' ✓' : ''))),
          crible ? h('p', {}, cles.length ? [h('strong', {}, `Faux ou plus lents que ${ACHARNEMENT.lent} s (${cles.length}) : `), cles.map((c) => c.replace('x', ' × ')).join(' · '), '. L\'acharnement les prendra pour cibles.'] : 'Aucun produit faux ni lent.') : null,
          h('div', { class: 'ligne' },
            h('button', { class: 'btn principal', onclick: () => changer(() => ecranRapide(crible && cles.length ? 'acharnement' : mode)) }, crible && cles.length ? 'Acharnement sur les pires' : 'Recommencer'),
            h('button', { class: 'btn', onclick: () => changer(catalogueTables) }, 'Toutes les tables'))));
      }
      let rappel = null;
      if (crible) poser();
      else {
        // Acharnement : d'abord les produits visés AVEC leur résultat, 5 secondes pour les revoir,
        // puis le départ. On ne teste pas la mémoire à froid : on installe la bonne réponse.
        let reste = SECONDES_RAPPEL;
        saisie.style.display = 'none';
        const decompte = h('p', { class: 'consigne' });
        const majDecompte = () => { decompte.textContent = `Relisez-les. Départ dans ${reste} seconde${reste > 1 ? 's' : ''}…`; };
        const bloc = h('div', {}, h('div', { class: 'rappel-acharnement' }, cibles.map(([a, b]) => h('span', {}, `${a} × ${b} = `, h('strong', {}, String(a * b))))), decompte,
          h('button', { class: 'btn', onclick: () => partir() }, 'Partir tout de suite'));
        const partir = () => { clearInterval(rappel); rappel = null; bloc.remove(); saisie.style.display = ''; poser(); };
        majDecompte();
        enonce.before(bloc);
        rappel = setInterval(() => { reste -= 1; if (reste <= 0) partir(); else majDecompte(); }, 1000);
      }
      return () => {
        if (!fini) interrompre(`tables-${mode}`, resultats.length, resultats.filter((r) => r.juste).length, performance.now() - (debut ?? performance.now()));
        fini = true;
        clearInterval(minuterie);
        clearInterval(rappel);
      };
    }

    /**
     * Sprint d'estimation : une touche (1 à 9) valide aussitôt. Juste : couple suivant. Faux : le
     * raisonnement s'affiche (arrondi, vérification, correction), Entrée pour continuer.
     */
    function ecranSprint(cfg) {
      const couples = cfg.couples();
      let i = 0;
      let erreurs = [];
      let debut = null;
      let attente = false;
      const enonce = h('div', { class: 'operation estimation' });
      const compteur = h('span', { class: 'compteur' });
      const chrono = h('span', { class: 'compteur chrono' }, '0,0 s');
      const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      const touches = h('div', { class: 'ligne touches-quotient' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => h('button', { class: 'btn', onclick: () => repondre(n) }, String(n))));
      el.append(h('button', { class: 'lien', onclick: () => changer(catalogueTables) }, '← Tables'), h('h1', {}, cfg.titre),
        h('p', { class: 'discret' }, cfg.consigne),
        h('div', { class: 'ligne' }, h('span', { style: 'flex:1' }), chrono, compteur), enonce, touches, retour);
      const montrer = () => {
        const c = couples[i];
        remplir(enonce, cfg.enonce(c));
        compteur.textContent = `${i + 1} / ${couples.length}`;
        debut ??= performance.now();
      };
      const minuterie = setInterval(() => { if (debut && i < couples.length) chrono.textContent = formaterDuree(performance.now() - debut); }, 100);
      const suivant = () => {
        attente = false;
        retour.className = 'retour';
        remplir(retour);
        i += 1;
        if (i < couples.length) montrer(); else fin();
      };
      function repondre(n) {
        if (attente || i >= couples.length) return;
        const c = couples[i];
        if (n === c.q) { retour.className = 'retour ok'; remplir(retour, h('span', { class: 'grand-signe' }, '✓')); attente = true; setTimeout(suivant, 150); return; }
        erreurs.push({ ...c, reponse: n });
        attente = true;
        retour.className = 'retour erreur';
        remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ` ${cfg.enonce(c)} → `, h('strong', {}, String(c.q)), ` (et non ${n})`),
          h('div', { class: 'detail' }, cfg.explication(c)),
          h('button', { class: 'btn principal', onclick: suivant }, 'Suivant ', h('kbd', {}, 'Entrée')));
      }
      async function fin() {
        clearInterval(minuterie);
        const dureeMs = performance.now() - debut;
        const score = dureeMs + erreurs.length * PENALITE_MS;
        const justes = couples.length - erreurs.length;
        await enregistrerSession({ module: 'drills', mode: cfg.mode, total: couples.length, justes, dureeMs });
        const nouveau = await proposerRecord(cfg.record, score);
        const cl = cfg.classement(score);
        remplir(enonce);
        touches.remove();
        el.append(h('div', { class: 'carte bilan' },
          h('div', { class: 'grand' }, `${justes} / ${couples.length}`),
          h('p', {}, `Temps ${formaterDuree(dureeMs)} · score ${formaterDuree(score)} (3 s par erreur)${nouveau ? ' · nouveau record !' : ''}`),
          cl ? h('p', {}, badgeClassement(cl.id, cl.nom)) : h('p', { class: 'discret' }, `Bronze à ${formaterDuree(cfg.bronzeMs)}.`),
          erreurs.length ? h('div', {}, h('h3', {}, 'À revoir'), h('ul', {}, erreurs.map((e) => h('li', {}, `${cfg.enonce(e)} → ${e.q} : ${cfg.explication(e)}`)))) : null,
          h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(() => ecranSprint(cfg)) }, 'Recommencer'), h('button', { class: 'btn', onclick: () => changer(catalogueTables) }, 'Toutes les tables'))));
      }
      const table = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [String(n), () => repondre(n)]));
      const sans = raccourcis({ ...table, Enter: () => (attente && retour.classList.contains('erreur') ? suivant() : false) });
      montrer();
      return () => {
        const faits = i + (attente ? 1 : 0);
        if (i < couples.length) interrompre(cfg.mode, faits, faits - erreurs.length, performance.now() - debut);
        clearInterval(minuterie);
        sans();
      };
    }

    const ecranQuotient = () => ecranSprint({ couples: sprintQuotient, titre: 'Estimation du quotient', mode: 'quotient', record: 'sprint-quotient',
      consigne: 'Tapez le chiffre du quotient (une touche). Le chrono part au premier couple.',
      enonce: (c) => `${c.a} ÷ ${c.b}`, explication: (c) => raisonnement(c.a, c.b), classement: classementQuotient, bronzeMs: CLASSEMENT_QUOTIENT[0].s * COUPLES_SPRINT * 1000 });

    const direct = params.drill ? catalogueDrills().find((d) => d.id === params.drill) : null;
    changer(params.quotient ? ecranQuotient : params.tables === 'test' ? ecranTestTables : params.tables === 'vitesse' ? ecranVitesse : params.tables === 'retenir' ? ecranRetenir : params.tables === 'criblage' || params.tables === 'acharnement' ? () => ecranRapide(params.tables) : params.tables ? () => ecranTables(params.tables) : direct ? () => ecran(direct) : catalogue);
    return () => nettoyer?.();
  },
};
