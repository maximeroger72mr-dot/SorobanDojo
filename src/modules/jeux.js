/**
 * Jeux d'entraînement, courts et utiles :
 *  - Le bon geste : une tige et un chiffre, choisir le geste (direct, petit ami, grand ami,
 *    combiné) le plus vite possible. Entraîne la RECONNAISSANCE, juste avant le réflexe.
 *  - Complément éclair : le complément à 5, 10 ou 100 d'un nombre, en 60 s. Le moteur des amis
 *    (et, à 100, le rendu de monnaie).
 *  - Survie anzan : une chaîne de tête qui s'allonge d'un nombre à chaque réussite.
 *  - Chasse à l'erreur : une colonne déjà calculée, un sous-total faux caché ; trouver la ligne
 *    où il apparaît, en vérifiant sur son soroban. Entraîne la vérification (utile en examen).
 * Seuls les gestes appris sont proposés. Chaque jeu garde son record.
 */

import { analyserOperation, genererColonneVariee, creerMemoire, sousTotaux } from '../core/generateur.js';
import { proposerResultat, calculUnites, chiffreUnites, estimation } from '../core/controles.js';
import { analyserMotif, famille } from '../core/motifs.js';
import { famillesApprises, motifsAppris, chiffresAppris, estValide } from '../core/parcours.js';
import { SOUS_PALIERS } from '../core/curriculum.js';
import { tirerReste, resteJuste, tirerDivisionReflexe, tirerComplement, complementJuste, tirerArrondi, arrondiJuste, tirerGrandNombre, dureeEclairDepart, dureeEclairSuivante } from '../core/sprints.js';
import { progression, enregistrerSession, proposerMeilleurScore, noterReponse, modifierReglages } from '../core/progression.js';
import { lireReponse } from '../core/nombres.js';
import { Soroban } from '../core/soroban.js';
import { SorobanVue } from '../ui/sorobanVue.js';
import { creerSerie, listeErreurs } from '../ui/serie.js';
import { h, raccourcis, formaterDuree, formaterNombre, remplir } from '../ui/dom.js';
import { alea } from '../core/hasard.js';

const hasard = (l) => l[Math.floor(alea() * l.length)];
const hasardDe = (xs) => xs[Math.floor(alea() * xs.length)];
const entier = (a, b) => a + Math.floor(alea() * (b - a + 1));
const NOMS_REGLES = { direct: 'Direct', petit: 'Petit ami', grand: 'Grand ami', mixte: 'Combiné', cascade: 'Cascade' };

export const JEUX = [
  { id: 'geste', titre: 'Le bon geste', description: 'Une tige, un chiffre : choisissez le geste le plus vite possible. 30 secondes.' },
  { id: 'complement', titre: 'Complément éclair', description: 'Le complément à 5, à 10 ou à 100 d\'un nombre. 60 secondes.' },
  { id: 'survie', titre: 'Survie anzan', description: 'De tête : la chaîne s\'allonge d\'un nombre à chaque réussite, jusqu\'à l\'erreur.' },
  { id: 'chasse', titre: 'Chasse à l\'erreur', description: 'Un sous-total faux est caché dans la colonne : trouvez la ligne, soroban en main.' },
  { id: 'reste', titre: 'Division avec reste', description: '53 ÷ 7 : combien de fois, et combien il reste ? Le réflexe à avoir avant de diviser. 60 secondes.' },
  { id: 'divreflexe', titre: 'Division réflexe', description: '56 ÷ 7, ou 7 × ? = 56 : la table à l\'envers, celle qui donne chaque chiffre du quotient. 60 secondes.' },
  { id: 'eclair', titre: 'Lecture éclair', description: 'Un grand nombre s\'affiche un instant : posez-le sur votre soroban, puis tapez-le. La lecture par tranches de 3 chiffres.' },
  { id: 'arrondi', titre: 'Arrondi éclair', description: 'Un nombre avec une décimale de trop : arrondissez au millième ou à l\'unité, sans vous tromper de rang. 60 secondes.' },
  { id: 'verif', titre: 'Juste ou faux ? (見直し)', description: 'Une colonne et un résultat : juste ou faux, SANS refaire le calcul, par les unités et l\'ordre de grandeur. 60 secondes.' },
  { id: 'negatif', titre: 'Lire un résultat négatif', description: 'Le soroban affiche le complément (99 947 283) : tapez le résultat (−52 717). 60 secondes.' },
];

/** Meilleur score d'un jeu (texte court), pour les cartes et l'accueil. */
let survieChiffres = 1;
let eclairSeparateurs = false;

export function recordJeu(id) {
  const r = progression().records;
  if (id === 'geste') return r['jeu-geste'] ? `record ${r['jeu-geste'].points} gestes` : null;
  if (id === 'complement') return ['5', '10', '100'].filter((m) => r[`jeu-complement-${m}`]).map((m) => `à ${m} : ${r[`jeu-complement-${m}`].points}`).join(' · ') || null;
  if (id === 'survie') {
    // 0.52 : un record par réglage (chiffres, durée) ; l'ancien record unique était à 1 chiffre.
    const recs = Object.entries(r).filter(([k]) => k.startsWith('jeu-survie-')).map(([k, v]) => { const [, c, d] = k.match(/^jeu-survie-(\d+)c-(.+)$/) ?? []; return c ? `${c} chiffre${c > 1 ? 's' : ''} à ${Number(d).toLocaleString('fr-FR')} s : ${v.points}` : null; }).filter(Boolean);
    if (r['jeu-survie'] && !r[`jeu-survie-1c-${r['jeu-survie'].duree}`]) recs.unshift(`1 chiffre${r['jeu-survie'].duree ? ` à ${Number(r['jeu-survie'].duree).toLocaleString('fr-FR')} s` : ''} : ${r['jeu-survie'].points}`);
    return recs.length ? `Records (nombres enchaînés) : ${recs.join(' · ')}` : null;
  }
  if (id === 'verif') return r['jeu-verif'] ? `record ${r['jeu-verif'].points} points` : null;
  if (id === 'chasse') return r['jeu-chasse'] ? `record ${r['jeu-chasse'].points} / 10` : null;
  if (id === 'divreflexe') return r[`jeu-${id}`] ? `record ${r[`jeu-${id}`].points} points` : null;
  if (id === 'reste' || id === 'arrondi') { const t = [r[`jeu-${id}`] ? `niveau 1 : ${r[`jeu-${id}`].points}` : null, r[`jeu-${id}-2`] ? `niveau 2 : ${r[`jeu-${id}-2`].points}` : null].filter(Boolean); return t.length ? `records ${t.join(' · ')} points` : null; }
  if (id === 'negatif') return [2, 4, 8].filter((c) => r[`jeu-negatif-${c}`]).map((c) => `${c} tiges : ${r[`jeu-negatif-${c}`].points}`).join(' · ') || null;
  if (id === 'eclair') { const d = progression().reglages?.eclair ?? {}; return Object.keys(d).sort((a, b) => a - b).map((c) => `${c} chiffres : ${d[c].toLocaleString('fr-FR')} s`).join(' · ') || null; }
  return null;
}

export default {
  id: 'jeux',
  titre: 'Jeux',
  // Survie anzan est rangée dans « Calcul de tête » : son fil d'Ariane la nomme.
  titreDe: (p = {}) => (p.jeu === 'survie' ? 'Survie anzan' : 'Jeux'),
  paramsRetour: (p = {}) => (p.jeu === 'survie' ? { jeu: 'survie' } : {}),
  monter(el, app, params = {}) {
    let nettoyer = null;
    const changer = (f) => { nettoyer?.(); nettoyer = null; remplir(el); nettoyer = f() ?? null; };
    // Survie anzan est ouverte depuis « Calcul de tête » : le retour y ramène.
    const versListe = () => (params.jeu === 'survie' ? app.aller('entrainer') : changer(accueil));
    const retour = () => h('button', { class: 'lien', onclick: versListe }, params.jeu === 'survie' ? '← S\'entraîner' : '← Jeux');
    const bilan = (titre, lignes, rejouer) => h('div', { class: 'carte bilan' }, h('div', { class: 'grand' }, titre), lignes.map((l) => h('p', {}, l)),
      h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => changer(rejouer) }, 'Rejouer'), h('button', { class: 'btn', onclick: versListe }, params.jeu === 'survie' ? 'S\'entraîner' : 'Tous les jeux')));

    function accueil() {
      el.append(h('h1', {}, 'Jeux'),
        h('p', { class: 'discret' }, 'Des jeux courts, qui entraînent chacun une compétence précise du soroban. Uniquement avec les gestes que vous avez appris.'),
        // « Le bon geste » n'a de sens qu'avec au moins deux gestes à choisir (petits amis appris).
        h('div', { class: 'cartes' }, JEUX.filter((j) => j.id !== 'survie' && (j.id !== 'geste' || famillesApprises(progression()).has('petit') || progression().reglages?.decouverte)).map((j) => h('button', { class: 'carte-hub', onclick: () => changer({ geste, complement, survie, chasse, reste, divreflexe, eclair, arrondi, negatif, verif }[j.id]) },
          h('strong', {}, j.titre), h('span', {}, j.description), recordJeu(j.id) ? h('span', { class: 'carte-info' }, recordJeu(j.id)) : null))));
      return null;
    }

    // ------------------------------------------------------------ le bon geste
    function geste() {
      // 0.54 (audit des exercices 0.51) : la cascade (99 + 1, 100 − 1), une fois apprise : la retenue qui court sur plusieurs tiges.
      const familles = ['direct', ...['petit', 'grand', 'mixte', 'cascade'].filter((f) => famillesApprises(progression()).has(f))];
      const DUREE = 30000;
      let question = null;
      let justes = 0;
      let faux = 0;
      let fin = false;
      const zoneTige = h('div', { class: 'flash-image', style: 'max-width:180px' });
      const s = new Soroban(familles.includes('cascade') ? 4 : 3);
      const vue = new SorobanVue(zoneTige, s, { interactif: false });
      const operation = h('div', { class: 'operation', style: 'font-size:2.6rem' });
      const temps = h('strong', {});
      const score = h('span', { class: 'discret' });
      const retourEl = h('div', { class: 'retour' });
      const boutons = familles.map((f, i) => h('button', { class: 'btn', onclick: () => repondre(f) }, NOMS_REGLES[f], ' ', h('kbd', {}, String(i + 1))));
      el.append(retour(), h('h1', {}, 'Le bon geste'),
        h('p', { class: 'discret' }, 'Le soroban montre la valeur de départ. Quel geste faut-il pour faire l\'opération sur la tige des unités ? Répondez au clavier (1, 2, 3…) ou à la souris.', familles.includes('cascade') ? ' Cascade : la retenue ou l\'emprunt traverse plusieurs tiges (99 + 1, 100 − 1).' : ''),
        h('div', { class: 'ruban-entete' }, temps, score), h('div', { class: 'bon-geste' }, zoneTige, operation),
        h('div', { class: 'ligne' }, boutons), retourEl);
      function nouvelle() {
        for (let k = 0; k < 500; k++) {
          const cascade = familles.includes('cascade') && alea() < 0.25;
          const v = cascade ? hasardDe([entier(91, 109), entier(191, 209), entier(991, 999)]) : entier(0, 19);
          const op = alea() < 0.5 ? '+' : '-';
          const n = entier(1, 9);
          const a = analyserOperation(v, op, n, familles.includes('cascade') ? 4 : 3);
          if (!a || !a.motifs.length) continue;
          const regle = a.motifs.some((m) => m.startsWith('cascade')) ? 'cascade' : analyserMotif(a.motifs[0]).regle;
          if (!familles.includes(regle) || (question && question.v === v && question.n === n)) continue;
          question = { v, op, n, regle };
          s.definirValeur(v);
          operation.textContent = `${op === '+' ? '+' : '−'} ${n}`;
          return;
        }
      }
      async function repondre(f) {
        if (fin || !question) return;
        const juste = f === question.regle;
        if (juste) justes += 1; else faux += 1;
        await noterReponse(juste);
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retourEl.textContent = juste ? '✓' : `✗ Précédent : ${question.v} ${question.op === '+' ? '+' : '−'} ${question.n}, c'était ${NOMS_REGLES[question.regle].toLowerCase()}.`;
        nouvelle();
      }
      const debut = performance.now();
      const minuterie = setInterval(async () => {
        const reste = Math.max(0, DUREE - (performance.now() - debut));
        temps.textContent = formaterDuree(reste);
        score.textContent = `${justes} juste${justes > 1 ? 's' : ''} · ${faux} erreur${faux > 1 ? 's' : ''}`;
        if (reste === 0 && !fin) {
          fin = true;
          clearInterval(minuterie);
          const points = Math.max(0, justes - faux);
          await enregistrerSession({ module: 'jeux', mode: 'geste', total: justes + faux, justes, dureeMs: DUREE });
          const nouveau = await proposerMeilleurScore('jeu-geste', points);
          el.append(bilan(`${points} point${points > 1 ? 's' : ''}`, [`${justes} justes, ${faux} erreurs (une erreur retire un point).`, nouveau ? 'Nouveau record !' : recordJeu('geste')], geste));
        }
      }, 100);
      const sans = raccourcis(Object.fromEntries(familles.map((f, i) => [String(i + 1), () => repondre(f)])));
      nouvelle();
      return () => { clearInterval(minuterie); sans(); vue.detruire(); };
    }

    // ------------------------------------------------------------ juste ou faux ? (見直し)
    // 0.44 : vérifier un résultat SANS refaire la colonne : les unités, puis l'ordre de grandeur.
    function verif() {
      const DUREE = 60000;
      const appris = motifsAppris(progression());
      const amis = [...appris].filter((c) => !c.endsWith(':direct'));
      const memoire = creerMemoire(10);
      const chiffres = Math.min(3, Math.max(2, chiffresAppris(progression())));
      let question = null;
      let justes = 0;
      let faux = 0;
      let fin = false;
      const zone = h('div', { class: 'verif-jeu' });
      const temps = h('strong', {});
      const score = h('span', { class: 'discret' });
      const retourEl = h('div', { class: 'retour' });
      const bJuste = h('button', { class: 'btn', onclick: () => repondre(true) }, 'Juste ', h('kbd', {}, 'J'));
      const bFaux = h('button', { class: 'btn', onclick: () => repondre(false) }, 'Faux ', h('kbd', {}, 'F'));
      el.append(retour(), h('h1', {}, 'Juste ou faux ? (見直し)'),
        h('p', { class: 'discret' }, 'Ne refaites pas la colonne. Additionnez seulement les chiffres des unités : le résultat doit finir pareil. Puis regardez l\'ordre de grandeur (les nombres arrondis à leur premier chiffre). Une erreur retire un point.'),
        h('div', { class: 'ruban-entete' }, temps, score), zone, h('div', { class: 'ligne' }, bJuste, bFaux), retourEl);
      function nouvelle() {
        const col = genererColonneVariee({ chiffres, lignes: 5, autorises: appris, cibles: amis.length ? amis : famille('direct') }, memoire);
        question = { col, ...proposerResultat(col.lignes, col.resultat) };
        remplir(zone, h('table', { class: 'colonne' }, col.lignes.map((l, i) => h('tr', {}, h('td', { class: 'signe' }, i > 0 && l.op === '-' ? '−' : ''), h('td', {}, formaterNombre(l.n)))),
          h('tr', { class: 'total' }, h('td', { class: 'signe' }, '='), h('td', {}, h('strong', {}, formaterNombre(question.propose))))));
      }
      async function repondre(rep) {
        if (fin || !question) return;
        const juste = rep === question.juste;
        if (juste) justes += 1; else faux += 1;
        await noterReponse(juste);
        const q = question;
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retourEl.textContent = juste ? '✓' : `✗ ${q.juste ? `C'était juste (${formaterNombre(q.col.resultat)}).` : `C'était faux : ${formaterNombre(q.col.resultat)}.`} Unités : ${calculUnites(q.col.lignes)}, donc le résultat finit par ${chiffreUnites(q.col.lignes)}. Ordre de grandeur : environ ${formaterNombre(estimation(q.col.lignes))}.`;
        nouvelle();
      }
      const debut = performance.now();
      const minuterie = setInterval(async () => {
        const reste = Math.max(0, DUREE - (performance.now() - debut));
        temps.textContent = formaterDuree(reste);
        score.textContent = `${justes} juste${justes > 1 ? 's' : ''} · ${faux} erreur${faux > 1 ? 's' : ''}`;
        if (reste === 0 && !fin) {
          fin = true;
          clearInterval(minuterie);
          const points = Math.max(0, justes - faux);
          await enregistrerSession({ module: 'jeux', mode: 'verif', total: justes + faux, justes, dureeMs: DUREE });
          const nouveau = await proposerMeilleurScore('jeu-verif', points);
          el.append(bilan(`${points} point${points > 1 ? 's' : ''}`, [`${justes} justes, ${faux} erreurs (une erreur retire un point).`, nouveau ? 'Nouveau record !' : recordJeu('verif')], verif));
        }
      }, 100);
      const sans = raccourcis({ j: () => repondre(true), J: () => repondre(true), f: () => repondre(false), F: () => repondre(false) });
      nouvelle();
      return () => { clearInterval(minuterie); sans(); };
    }

    // ------------------------------------------------------------ complément éclair
    function complement() {
      const choix = h('div', { class: 'ligne' }, ['5', '10', '100'].map((m) => h('button', { class: 'btn principal', onclick: () => changer(() => partie(Number(m))) }, `Complément à ${m}`)));
      el.append(retour(), h('h1', {}, 'Complément éclair'),
        h('p', { class: 'discret' }, 'Un nombre s\'affiche : tapez ce qu\'il lui manque pour faire 5, 10 ou 100, puis Entrée. 60 secondes. À 5 : les petits amis ; à 10 : les grands amis ; à 100 : la monnaie.'),
        choix, h('p', { class: 'discret' }, recordJeu('complement') ?? 'Pas encore de record.'));
      return null;
    }
    function partie(m) {
      const DUREE = 60000;
      let n = null;
      let justes = 0;
      let faux = 0;
      let fin = false;
      const nombre = h('div', { class: 'flash-ecran' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: `complément à ${m}`, 'aria-label': `Complément à ${m}` });
      const temps = h('strong', {});
      const score = h('span', { class: 'discret' });
      const retourEl = h('div', { class: 'retour' });
      el.append(h('button', { class: 'lien', onclick: () => changer(complement) }, '← Complément éclair'), h('h1', {}, `Complément à ${m}`),
        h('div', { class: 'ruban-entete' }, temps, score), nombre, h('div', { class: 'ligne' }, saisie), retourEl);
      const nouveau = () => {
        let x;
        do x = m === 100 ? entier(1, 99) : entier(1, m - 1); while (x === n);
        n = x;
        nombre.textContent = String(n);
        saisie.value = '';
        saisie.focus();
      };
      const valider = async () => {
        if (fin) return;
        const r = lireReponse(saisie.value);
        if (r === null) return;
        const juste = r === m - n;
        if (juste) justes += 1; else faux += 1;
        await noterReponse(juste);
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retourEl.textContent = juste ? '✓' : `✗ ${n} + ${m - n} = ${m}`;
        nouveau();
      };
      const sans = raccourcis({ Enter: () => valider() });
      const debut = performance.now();
      const minuterie = setInterval(async () => {
        const reste = Math.max(0, DUREE - (performance.now() - debut));
        temps.textContent = formaterDuree(reste);
        score.textContent = `${justes} juste${justes > 1 ? 's' : ''} · ${faux} erreur${faux > 1 ? 's' : ''}`;
        if (reste === 0 && !fin) {
          fin = true;
          clearInterval(minuterie);
          saisie.disabled = true;
          const points = Math.max(0, justes - faux);
          await enregistrerSession({ module: 'jeux', mode: `complement-${m}`, total: justes + faux, justes, dureeMs: DUREE });
          const record = await proposerMeilleurScore(`jeu-complement-${m}`, points);
          el.append(bilan(`${points} point${points > 1 ? 's' : ''}`, [`${justes} justes, ${faux} erreurs.`, record ? 'Nouveau record !' : ''], () => partie(m)));
        }
      }, 100);
      nouveau();
      return () => { clearInterval(minuterie); sans(); };
    }

    // ------------------------------------------------------------ sprints de 60 secondes
    /**
     * Sprint générique : une question, une réponse, Entrée, la suivante ; 60 secondes.
     * Score : justes moins erreurs (on ne gagne rien à taper au hasard).
     * @param {{ cle, titre, consigne, tirer, rendre, juste, correction, aide, retourVers, mode }} d
     */
    function sprint(d) {
      const DUREE = 60000;
      let q = null;
      let justes = 0;
      let faux = 0;
      let fin = false;
      const ecran = h('div', { class: 'flash-ecran sprint-ecran' });
      const saisie = h('input', { type: 'text', inputmode: d.clavier ?? 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: d.aide, 'aria-label': 'Réponse' });
      const temps = h('strong', {});
      const score = h('span', { class: 'discret' });
      const retourEl = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      el.append(h('button', { class: 'lien', onclick: () => changer(d.retourVers) }, `← ${d.titreRetour ?? d.titre}`), h('h1', {}, d.titre),
        h('p', { class: 'discret' }, d.consigne),
        h('div', { class: 'ruban-entete' }, temps, score), ecran, h('div', { class: 'ligne' }, saisie), retourEl);
      const nouveau = () => { q = d.tirer(q); remplir(ecran, d.rendre(q)); saisie.value = ''; saisie.focus(); };
      const valider = async () => {
        if (fin || !saisie.value.trim()) return;
        const juste = d.juste(q, saisie.value);
        if (juste === null) return;
        if (juste) justes += 1; else faux += 1;
        await noterReponse(juste);
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retourEl.textContent = juste ? '✓' : `✗ ${d.correction(q)}`;
        nouveau();
      };
      const sans = raccourcis({ Enter: () => valider() });
      const debut = performance.now();
      const minuterie = setInterval(async () => {
        const reste = Math.max(0, DUREE - (performance.now() - debut));
        temps.textContent = formaterDuree(reste);
        score.textContent = `${justes} juste${justes > 1 ? 's' : ''} · ${faux} erreur${faux > 1 ? 's' : ''}`;
        if (reste === 0 && !fin) {
          fin = true;
          clearInterval(minuterie);
          saisie.disabled = true;
          const points = Math.max(0, justes - faux);
          await enregistrerSession({ module: 'jeux', mode: d.mode ?? d.cle, total: justes + faux, justes, dureeMs: DUREE });
          const record = await proposerMeilleurScore(`jeu-${d.cle}`, points);
          el.append(bilan(`${points} point${points > 1 ? 's' : ''}`, [`${justes} justes, ${faux} erreurs.`, record ? 'Nouveau record !' : ''], d.rejouer));
        }
      }, 100);
      nouveau();
      return () => { clearInterval(minuterie); sans(); };
    }

    // Division avec reste : quotient puis reste, deux touches (« 74 » pour 7 reste 4).
    // 0.54 : deux niveaux (diviseur à 1 chiffre, puis à 2 chiffres), un record par niveau.
    function choixNiveau(titre, textes, lancerNiveau) {
      el.append(h('button', { class: 'lien', onclick: () => changer(accueil) }, '← Jeux'), h('h1', {}, titre),
        h('div', { class: 'ligne' }, textes.map((t, i) => h('button', { class: i ? 'btn' : 'btn principal', onclick: () => changer(() => lancerNiveau(i + 1)) }, t))));
      return null;
    }
    function reste(niveau = 0) {
      if (!niveau) return choixNiveau('Division avec reste', ['Niveau 1 : diviseur à 1 chiffre', 'Niveau 2 : diviseur à 2 chiffres (11 à 29)'], reste);
      return sprint({
        cle: niveau > 1 ? 'reste-2' : 'reste', titre: `Division avec reste${niveau > 1 ? ' · niveau 2' : ''}`, retourVers: accueil, titreRetour: 'Jeux', rejouer: () => reste(niveau), aide: 'quotient puis reste',
        consigne: niveau > 1 ? 'Dans 87, combien de fois 23, et combien reste-t-il ? Tapez le quotient PUIS le reste, collés : 87 ÷ 23 → 318 (3 fois, reste 18). Estimez avec le premier chiffre du diviseur arrondi (23 → 20), puis vérifiez.'
          : 'Dans 53, combien de fois 7, et combien reste-t-il ? Tapez le quotient PUIS le reste, collés : 53 ÷ 7 → 74 (7 fois, reste 4). Reste nul : 56 ÷ 7 → 80. Pas de soroban : c\'est le réflexe qui prépare la division.',
        tirer: (prec) => tirerReste(prec, niveau),
        rendre: (q) => q.texte,
        juste: (q, texte) => resteJuste(q, texte),
        correction: (q) => `${q.texte} : ${q.correction} → ${q.attendu}`,
      });
    }

    // 0.52 : division réflexe (table à l'envers).
    function divreflexe() {
      return sprint({
        cle: 'divreflexe', titre: 'Division réflexe', retourVers: accueil, titreRetour: 'Jeux', rejouer: divreflexe, aide: 'quotient',
        consigne: 'Le chiffre du quotient, sans soroban : 56 ÷ 7 → 8 ; 7 × ? = 56 → 8. C\'est la question qu\'on se pose à chaque chiffre d\'une division : la table de multiplication à l\'envers.',
        tirer: (prec) => tirerDivisionReflexe(prec),
        rendre: (q) => q.texte,
        juste: (q, texte) => { const r = lireReponse(texte); return r === null ? null : r === q.attendu; },
        correction: (q) => q.correction,
      });
    }

    // Arrondi : au millième ou à l'unité.
    function arrondi(niveau = 0) {
      if (!niveau) return choixNiveau('Arrondi éclair', ['Niveau 1 : au millième ou à l\'unité (l\'examen)', 'Niveau 2 : tous les rangs, du dix-millième à l\'unité'], arrondi);
      return sprint({
        cle: niveau > 1 ? 'arrondi-2' : 'arrondi', titre: `Arrondi éclair${niveau > 1 ? ' · niveau 2' : ''}`, retourVers: accueil, titreRetour: 'Jeux', rejouer: () => arrondi(niveau), aide: 'arrondi', clavier: 'decimal',
        consigne: 'Arrondissez au rang demandé : on regarde le chiffre SUIVANT ; 5 ou plus, on arrondit au-dessus. À l\'examen, la première moitié des multiplications et des divisions s\'arrondit au millième, la seconde à l\'unité : se tromper de rang coûte le point.',
        tirer: (prec) => tirerArrondi(prec, niveau),
        rendre: (q) => [h('div', {}, q.texte), h('div', { class: 'consigne-arrondi' }, `arrondir ${q.consigne}`)],
        juste: (q, texte) => { const r = lireReponse(texte, 4); return r === null ? null : arrondiJuste(q, r); },
        correction: (q) => `${q.texte} ${q.consigne} : ${q.correction}`,
      });
    }

    // Lecture du complément : le soroban affiche le complément d'un résultat négatif.
    function negatif() {
      const choix = h('div', { class: 'ligne' }, [2, 4, 8].map((c) => h('button', { class: 'btn principal', onclick: () => changer(() => partieNegatif(c)) }, `${c} tiges`)));
      el.append(retour(), h('h1', {}, 'Lire un résultat négatif'),
        h('p', { class: 'discret' }, 'Quand une colonne passe sous zéro, on emprunte un 1 imaginaire et le soroban affiche le COMPLÉMENT du résultat. Lecture : le complément à 9 de chaque chiffre, à 10 pour le dernier chiffre non nul. Ici, rien à calculer : le soroban s\'affiche, vous tapez le résultat (le signe moins est facultatif). 60 secondes.'),
        choix, h('p', { class: 'discret' }, recordJeu('negatif') ?? 'Pas encore de record.'));
      return null;
    }
    function partieNegatif(chiffres) {
      let vue = null;
      const fin = sprint({
        cle: `negatif-${chiffres}`, mode: 'negatif', titre: `Lire un résultat négatif · ${chiffres} tiges`, retourVers: negatif, titreRetour: 'Lire un résultat négatif', rejouer: () => partieNegatif(chiffres), aide: 'résultat',
        consigne: `Emprunt imaginaire de ${(10 ** chiffres).toLocaleString('fr-FR')} : le soroban affiche le complément. Tapez le résultat négatif.`,
        tirer: (prec) => tirerComplement(chiffres, prec),
        rendre: (q) => {
          vue?.detruire();
          const zone = h('div', { class: 'photo-soroban' });
          const s = new Soroban(chiffres);
          s.definirValeur(q.affiche);
          vue = new SorobanVue(zone, s, { interactif: false });
          return zone;
        },
        juste: (q, texte) => { const r = lireReponse(texte); return r === null ? null : complementJuste(q, r); },
        correction: (q) => q.correction,
      });
      return () => { fin(); vue?.detruire(); };
    }

    // ------------------------------------------------------------ lecture éclair
    function eclair() {
      const d = progression();
      const conseille = Math.min(10, Math.max(3, chiffresAppris(d) + 1));
      // 0.54 (audit des exercices 0.51) : report avec les séparateurs de milliers (« 12 345 678 »), exigés du 3e au 1er kyū.
      const caseSep = h('input', { type: 'checkbox', checked: !!eclairSeparateurs, onchange: (e) => { eclairSeparateurs = e.target.checked; } });
      const choix = h('div', { class: 'ligne', style: 'flex-wrap:wrap' }, [3, 4, 5, 6, 7, 8, 9, 10].map((c) => h('button', { class: c === conseille ? 'btn principal' : 'btn', onclick: () => changer(() => partieEclair(c, eclairSeparateurs)) }, `${c} chiffres`)),
        h('label', { style: 'flex-basis:100%' }, caseSep, ' écrire la réponse avec ses séparateurs (« 12 345 678 »), comme sur une feuille du 3e au 1er kyū'));
      el.append(retour(), h('h1', {}, 'Lecture éclair'),
        h('p', { class: 'discret' }, 'Un nombre s\'affiche un court instant, puis disparaît. Posez-le sur votre soroban, puis tapez ce que le soroban affiche. On ne lit pas chiffre par chiffre : on prend chaque tranche de 3 chiffres d\'un bloc (« 407 », « 258 »), repérée par les points de la barre. La durée d\'affichage raccourcit quand vous réussissez, et elle est gardée pour chaque longueur. Utile bien avant les colonnes longues.'),
        choix, h('p', { class: 'discret' }, recordJeu('eclair') ? `Durée atteinte : ${recordJeu('eclair')}` : `Conseillé à votre niveau : ${conseille} chiffres.`));
      return null;
    }
    function partieEclair(chiffres, separateurs = false) {
      const TOTAL = 8;
      let actif = true;
      let n = null;
      let k = 0;
      let justes = 0;
      let serie = 0;
      let phase = 'pret';
      let duree = progression().reglages?.eclair?.[chiffres] ?? dureeEclairDepart(chiffres);
      const ecran = h('div', { class: 'flash-ecran' });
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'ce que votre soroban affiche', 'aria-label': 'Ce que votre soroban affiche', disabled: true });
      const btn = h('button', { class: 'btn principal', onclick: () => action() });
      const info = h('span', { class: 'discret' });
      const retourEl = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
      const majBouton = (texte) => { remplir(btn, texte, ' ', h('kbd', {}, 'Entrée')); btn.style.display = texte ? '' : 'none'; };
      const majInfo = () => { info.textContent = `nombre ${Math.min(k + 1, TOTAL)} / ${TOTAL} · ${justes} juste${justes > 1 ? 's' : ''} · affichage ${duree.toLocaleString('fr-FR')} s`; };
      el.append(h('button', { class: 'lien', onclick: () => changer(eclair) }, '← Lecture éclair'), h('h1', {}, `Lecture éclair · ${chiffres} chiffres`),
        h('div', { class: 'ruban-entete' }, info), ecran, h('div', { class: 'ligne' }, saisie, btn), retourEl);
      async function montrer() {
        phase = 'affiche';
        majBouton('');
        remplir(retourEl);
        saisie.value = '';
        saisie.disabled = true;
        n = tirerGrandNombre(chiffres, n);
        const cible = n;
        ecran.textContent = formaterNombre(n);
        await new Promise((ok) => setTimeout(ok, duree * 1000));
        if (!actif || n !== cible) return;
        ecran.textContent = '· · ·';
        phase = 'reponse';
        saisie.disabled = false;
        saisie.focus();
        majBouton('Valider');
      }
      async function action() {
        if (phase === 'pret' || phase === 'suite') { montrer(); return; }
        if (phase !== 'reponse') return;
        const r = lireReponse(saisie.value);
        if (r === null) return;
        // Séparateurs exigés : des tranches de 3 chiffres séparées par une espace, la première de 1 à 3 chiffres.
        const bienEcrit = !separateurs || chiffres < 4 || /^\d{1,3}( \d{3})+$/.test(saisie.value.trim().replace(/[\u00a0\u202f]/g, ' '));
        const juste = r === n && bienEcrit;
        k += 1;
        if (juste) { justes += 1; serie += 1; } else serie = 0;
        await noterReponse(juste);
        duree = dureeEclairSuivante(duree, chiffres, juste, serie);
        await modifierReglages({ eclair: { ...(progression().reglages?.eclair ?? {}), [chiffres]: duree } });
        ecran.textContent = formaterNombre(n);
        saisie.disabled = true;
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        retourEl.textContent = juste ? '✓ Juste.' : r === n ? `✗ Le nombre est juste, mais écrivez-le avec ses séparateurs : « ${formaterNombre(n)} ».` : `✗ Vous avez tapé ${formaterNombre(r)}. Lisez par tranches de 3 chiffres, de gauche à droite.`;
        majInfo();
        if (k >= TOTAL) {
          phase = 'fin';
          majBouton('');
          await enregistrerSession({ module: 'jeux', mode: 'eclair', reglages: { chiffres }, total: TOTAL, justes, dureeMs: TOTAL * duree * 1000 });
          el.append(bilan(`${justes} / ${TOTAL}`, [`Affichage atteint : ${duree.toLocaleString('fr-FR')} s pour ${chiffres} chiffres. Vous repartirez de là.`], () => partieEclair(chiffres, separateurs)));
          return;
        }
        phase = 'suite';
        majBouton('Nombre suivant');
      }
      majInfo();
      majBouton('Afficher le premier nombre');
      const sans = raccourcis({ Enter: () => action() });
      return () => { actif = false; sans(); };
    }

    // ------------------------------------------------------------ survie anzan
    function survie() {
      // 0.52 : 1, 2 ou 3 chiffres, jusqu'au nombre de chiffres des leçons d'anzan validées.
      const max = progression().reglages?.decouverte ? 3 : Math.max(1, ...SOUS_PALIERS.filter((sp) => sp.type === 'anzan' && estValide(progression(), sp.id)).map((sp) => sp.chiffres ?? 1));
      let chiffres = Math.min(max, survieChiffres);
      const selCh = h('select', { onchange: (e) => { chiffres = Number(e.target.value); survieChiffres = chiffres; } }, [1, 2, 3].map((c) => h('option', { value: c, disabled: c > max }, `${c} chiffre${c > 1 ? 's' : ''}${c > max ? ' (après une leçon d\'anzan à ' + c + ' chiffres)' : ''}`)));
      selCh.value = String(chiffres);
      const choix = h('div', { class: 'ligne' }, selCh, [2.5, 2, 1.5, 1].map((d) => h('button', { class: d === 2 ? 'btn principal' : 'btn', onclick: () => changer(() => chaine(d, chiffres)) }, `${d.toLocaleString('fr-FR')} s par nombre`)));
      el.append(retour(), h('h1', {}, 'Survie anzan'),
        h('p', { class: 'discret' }, 'De tête, sans soroban (doigts dans l\'air). On commence à 2 nombres ; chaque réussite en ajoute un. La première erreur arrête la partie : votre score est la plus longue chaîne réussie. Un record par réglage.'),
        choix, h('p', { class: 'discret' }, recordJeu('survie') ?? 'Pas encore de record.'));
      return null;
    }
    function chaine(duree, chiffres = 1) {
      const appris = motifsAppris(progression());
      const amis = [...appris].filter((c) => !c.endsWith(':direct'));
      const memoire = creerMemoire(4);
      let longueur = 2;
      let meilleure = 0;
      let perdu = false;
      el.append(h('button', { class: 'lien', onclick: () => changer(survie) }, '← Survie anzan'), h('h1', {}, 'Survie anzan'));
      const serie = creerSerie(el, {
        generer: () => ({ ...genererColonneVariee({ chiffres, lignes: longueur, autorises: appris, cibles: amis.length ? amis : famille('direct'), premierCourt: chiffres === 1 }, memoire), motifs: undefined, flash: { duree, image: 0 } }),
        nombre: Infinity,
        defi: true,
        compteur: () => `chaîne de ${longueur} nombres`,
        fin: () => perdu,
        surExercice: (res) => { if (res.juste) { meilleure = longueur; longueur += 1; } else perdu = true; },
        surFin: async (b) => {
          serie.detruire();
          await enregistrerSession({ module: 'jeux', mode: 'survie', reglages: { duree, chiffres }, total: b.total, justes: b.justes, dureeMs: b.dureeMs });
          const ancien = chiffres === 1 && progression().records['jeu-survie']?.duree === duree ? progression().records['jeu-survie'].points : 0;
          const record = meilleure > ancien && await proposerMeilleurScore(`jeu-survie-${chiffres}c-${duree}`, meilleure, { duree, chiffres });
          el.append(bilan(`${meilleure} nombres`, [`Plus longue chaîne réussie à ${duree.toLocaleString('fr-FR')} s par nombre, ${chiffres} chiffre${chiffres > 1 ? 's' : ''}.`, record ? 'Nouveau record !' : recordJeu('survie')], () => chaine(duree, chiffres)), listeErreurs(b.resultats) ?? '');
        },
      });
      return () => serie.detruire();
    }

    // ------------------------------------------------------------ chasse à l'erreur
    function chasse() {
      const appris = motifsAppris(progression());
      const amis = [...appris].filter((c) => !c.endsWith(':direct'));
      const memoire = creerMemoire(10);
      const MANCHES = 10;
      let manche = 0;
      let justes = 0;
      let question = null;
      const debut = performance.now();
      const zone = h('div', {});
      const entete = h('div', { class: 'ruban-entete' });
      const retourEl = h('div', { class: 'retour' });
      el.append(retour(), h('h1', {}, 'Chasse à l\'erreur'),
        h('p', { class: 'discret' }, 'Refaites la colonne sur votre soroban en comparant à chaque ligne avec le sous-total affiché. Cliquez la PREMIÈRE ligne dont le sous-total est faux.'),
        entete, zone, retourEl);
      function nouvelle() {
        retourEl.className = 'retour';
        remplir(retourEl);
        entete.textContent = `Manche ${manche + 1} / ${MANCHES} · ${justes} juste${justes > 1 ? 's' : ''}`;
        const col = genererColonneVariee({ chiffres: 2, lignes: 7, autorises: appris, cibles: amis.length ? amis : famille('direct') }, memoire);
        const st = sousTotaux(col.lignes);
        // L'erreur : un geste raté (une boule, la céleste, une retenue) à partir d'une ligne.
        let k;
        let ecart;
        do {
          k = entier(1, col.lignes.length - 1);
          ecart = hasard([1, -1, 5, -5, 10, -10]);
        } while (st.slice(k).some((x) => x + ecart < 0));
        const affiches = st.map((x, i) => (i >= k ? x + ecart : x));
        question = { k, ecart, vrai: st[k] };
        remplir(zone, h('table', { class: 'colonne' }, col.lignes.map((l, i) => h('tr', { class: 'cliquable', onclick: () => choisir(i) },
          h('td', { class: 'signe' }, i === 0 ? '' : l.op === '+' ? '' : '−'),
          h('td', { class: 'nombre' }, formaterNombre(l.n)),
          h('td', { class: 'sous-total' }, `= ${formaterNombre(affiches[i])}`)))));
      }
      async function choisir(i) {
        if (!question) return;
        const juste = i === question.k;
        const q = question;
        question = null;
        if (juste) justes += 1;
        await noterReponse(juste);
        const nature = Math.abs(q.ecart) === 5 ? 'la céleste' : Math.abs(q.ecart) === 10 ? 'une retenue ou un emprunt' : 'une boule terrestre';
        retourEl.className = `retour ${juste ? 'ok' : 'erreur'}`;
        remplir(retourEl, `${juste ? '✓' : '✗'} L'erreur était à la ligne ${q.k + 1} : le sous-total juste est ${formaterNombre(q.vrai)} (écart de ${q.ecart > 0 ? '+' : ''}${q.ecart} : ${nature}).`);
        manche += 1;
        setTimeout(async () => {
          if (manche < MANCHES) { nouvelle(); return; }
          const dureeMs = performance.now() - debut;
          await enregistrerSession({ module: 'jeux', mode: 'chasse', total: MANCHES, justes, dureeMs });
          const record = await proposerMeilleurScore('jeu-chasse', justes, { dureeMs });
          remplir(zone);
          el.append(bilan(`${justes} / ${MANCHES}`, [`Temps : ${formaterDuree(dureeMs)}.`, record ? 'Nouveau record !' : recordJeu('chasse')], chasse));
        }, juste ? 900 : 2600);
      }
      nouvelle();
      return null;
    }

    // Complément éclair lancé directement à 5 ou à 10 (échauffement de la séance).
    const direct = params.jeu === 'complement' && params.cible ? () => partie(params.cible)
      : params.jeu === 'eclair' && params.chiffres ? () => partieEclair(params.chiffres)
        : { geste, complement, survie, chasse, reste, eclair, arrondi, negatif, verif }[params.jeu];
    changer(direct ?? accueil);
    return () => nettoyer?.();
  },
};
