/**
 * Marathon ruban : une seule longue colonne, par tranches de 5 lignes, SANS remettre le soroban
 * à zéro. Après chaque tranche, on tape le sous-total ; s'il est juste, 5 nouvelles lignes
 * continuent à partir de ce nombre, déjà posé sur le soroban.
 *
 * Intérêt : on ne lâche pas le soroban, et les retenues tombent sur des tiges déjà chargées
 * (plus jamais de 1re ligne facile posée sur un soroban vide). Ciblé sur un geste, c'est le
 * drill d'automatisation : 30 à 50 lignes du même mouvement.
 *
 * Une erreur consomme le joker (on remet le soroban sur le bon sous-total et on continue) ;
 * une deuxième erreur arrête le marathon. Le chrono (discret) s'arrête à la première touche de
 * chaque sous-total, comme partout.
 */

import { ErreurGeneration } from '../core/generateur.js';
import { creerTranchesMarathon, TRANCHE } from '../core/marathonTranches.js';
import { localiserErreur } from '../core/diagnostic.js';
import { tropLong } from '../core/journal.js';
import { mediane, tempsParUnite } from '../core/maitrise.js';
import { noterColonnes, noterGestes, noterReponse, poidsAdaptatifs, noterVolume, noterRythme, MESSAGE_RYTHME, progression } from '../core/progression.js';
import { scoreRythme } from '../core/regularite.js';
import { notifier } from './toast.js';
import { lireReponse } from '../core/nombres.js';
import { creerCourse } from './course.js';
import { doigte } from './drill.js';
import { motifsAppris } from '../core/parcours.js';

import { h, raccourcis, formaterDuree, formaterNombre, remplir } from './dom.js';

export { TRANCHE };
/** 0.40 : sous-total toutes les 5 lignes par défaut, toutes les 10 aux stades avancés (o.tranche). */

/**
 * @param {HTMLElement} conteneur
 * @param {object} o
 * @param {{ autorises: Set|null, cibles: string[], libelle: string }} o.contraintes
 * @param {number} o.chiffres
 * @param {number} o.objectif         lignes à tenir (Infinity : jusqu'à l'erreur)
 * @param {number|null} o.recordMs    temps du record pour cet objectif (fantôme)
 * @param {boolean} [o.doigte]        rappel doigté à côté des lignes
 * @param {number} [o.tranche]        lignes entre deux sous-totaux (5 par défaut ; 10 aux stades avancés)
 * @param {boolean} [o.zeros]         des zéros internes dans les nombres (6e kyū et plus)
 * @param {number} [o.chiffresMax]    longueurs mêlées de o.chiffres à o.chiffresMax (dan)
 * @param {boolean} [o.cascade]       variante : soustractions en cascade (emprunts en chaîne)
 * @param {boolean} [o.sansJoker]     pas de joker : la première erreur arrête (0.54)
 * @param {(bilan) => any} o.surFin   { lignes, dureeMs, complet, jokerUtilise, resultats }
 */
export function creerMarathon(conteneur, o) {
  const c = o.contraintes;
  const T = o.tranche ?? TRANCHE;
  let valeur = 0;
  let lignesTenues = 0;
  let joker = o.sansJoker ? 0 : 1; // 0.54 : sans joker, la première erreur arrête (sous-totaux justes d'affilée)
  let dureeTotale = 0;
  let debutTranche = 0;
  let dureeTranche = null;
  let tranche = null; // { lignes, motifs, resultat, depart }
  let phase = 'question';
  const resultats = [];

  const compteur = h('strong', {});
  const infoJoker = h('span', { class: 'discret' });
  const chrono = h('span', { class: 'chrono-discret' });
  const course = o.recordMs && Number.isFinite(o.objectif) ? creerCourse({ total: o.objectif, msParUnite: o.recordMs / o.objectif, nom: 'votre record' }) : null;
  const zoneLignes = h('div', {});
  const consigne = h('p', { class: 'ruban-consigne' });
  const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'Sous-total', 'aria-label': 'Sous-total' });
  const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
  const racine = h('div', { class: 'marathon' },
    h('div', { class: 'ruban-entete' }, compteur, infoJoker, h('span', { style: 'flex:1' }), chrono),
    course?.el ?? null, consigne,
    // 0.56 (audit visuel) : la colonne au centre, le sous-total tapé sous la tige des unités.
    h('div', { class: 'colonne-enonce' }, h('div', { class: 'pile-calcul' }, zoneLignes, h('span', { class: 'pile-vide' }),
      h('div', { class: 'ligne ligne-saisie' }, saisie), h('div', { class: 'ligne actions-saisie' }, h('button', { class: 'btn principal', onclick: () => valider() }, 'Valider ', h('kbd', {}, 'Entrée')))),
    retour));
  conteneur.append(racine);
  racine.dataset.enCours = '1';

  saisie.addEventListener('input', () => {
    if (phase === 'question' && dureeTranche === null && saisie.value.trim()) dureeTranche = performance.now() - debutTranche;
  });
  const ecoule = () => dureeTotale + (phase === 'question' ? (dureeTranche ?? performance.now() - debutTranche) : 0);
  const minuterie = setInterval(() => {
    chrono.textContent = formaterDuree(ecoule());
    course?.maj(lignesTenues, ecoule());
  }, 100);

  // 0.58 : la génération des tranches est dans le cœur (core/marathonTranches.js), testée sans écran.
  const generateur = creerTranchesMarathon({ contraintes: c, chiffres: o.chiffres, chiffresMax: o.chiffresMax, tranche: T, zeros: o.zeros, cascade: o.cascade, acquis: motifsAppris(progression()), poids: poidsAdaptatifs });
  const genererTranche = () => generateur.suivante(valeur, valeur === 0 && lignesTenues === 0);

  function afficherTranche() {
    const premiere = tranche.depart === 0 && lignesTenues === 0;
    remplir(zoneLignes, h('table', { class: 'colonne' }, tranche.lignes.map((l, i) => h('tr', {},
      h('td', { class: 'signe' }, premiere && i === 0 ? '' : l.op === '+' ? '+' : '−'),
      h('td', { class: 'nombre' }, formaterNombre(l.n)),
      o.doigte ? h('td', { class: 'doigte' }, '') : null,
      l.relance ? h('td', { class: 'relance', title: 'Ligne de relance (geste direct) : elle déplace le soroban pour que la suite ne tourne pas en rond.' }, 'relance') : null,
      l.deblocage ? h('td', { class: 'relance', title: 'Ligne de dizaines : la tige des dizaines était dans un état où plus aucun geste visé n\'était possible (pleine, vide, ou demandant un geste pas au programme). Elle la débloque.' }, 'dizaines') : null))));
    consigne.textContent = premiere
      ? `Soroban à zéro : posez la 1re ligne, calculez les ${T} lignes, tapez le sous-total. Ensuite, on continue sans jamais remettre à zéro.`
      : 'Continuez sur le soroban tel qu\'il est (sans remettre à zéro), puis tapez le nouveau sous-total.';
  }

  function suivante() {
    if (lignesTenues >= o.objectif) { terminer(true); return; }
    try {
      tranche = genererTranche();
    } catch (e) {
      if (!(e instanceof ErreurGeneration)) throw e;
      // 0.58 (audit 0.57 A2-01) : plus d'écran vide : on dit pourquoi.
      phase = 'fin';
      delete racine.dataset.enCours;
      clearInterval(minuterie);
      saisie.disabled = true;
      remplir(zoneLignes);
      consigne.textContent = '';
      retour.className = 'retour erreur';
      remplir(retour, 'Ces réglages ne permettent pas de former une colonne (gestes choisis, nombre de chiffres). Changez de cible ou ajoutez un chiffre.');
      return;
    }
    phase = 'question';
    dureeTranche = null;
    saisie.value = '';
    saisie.disabled = false;
    remplir(retour);
    compteur.textContent = `${lignesTenues}${Number.isFinite(o.objectif) ? ` / ${o.objectif}` : ''} lignes`;
    infoJoker.textContent = o.sansJoker ? '· sans joker' : joker ? '· 1 joker' : '· plus de joker';
    afficherTranche();
    if (o.doigte) remplirDoigte();
    debutTranche = performance.now();
    saisie.focus();
  }

  /** Rappel doigté de la tranche (calculé depuis la valeur de départ). */
  function remplirDoigte() {
    let v = tranche.depart;
    const cases = zoneLignes.querySelectorAll('td.doigte');
    tranche.lignes.forEach((l, i) => {
      const premiere = tranche.depart === 0 && lignesTenues === 0 && i === 0;
      if (cases[i]) cases[i].textContent = premiere ? 'poser' : doigte(v, l.op, l.n).join(' / ');
      v = l.op === '+' ? v + l.n : v - l.n;
    });
  }

  async function valider() {
    if (phase === 'corrige') { suivante(); return; }
    if (phase !== 'question') return;
    const rep = lireReponse(saisie.value);
    if (rep === null) return;
    const ms = dureeTranche ?? performance.now() - debutTranche;
    phase = 'traitement';
    saisie.disabled = true;
    dureeTotale += ms;
    const ex = { type: 'addsub', lignes: tranche.depart === 0 && lignesTenues === 0 ? tranche.lignes : [{ op: '+', n: tranche.depart }, ...tranche.lignes], resultat: tranche.resultat };
    const juste = rep === tranche.resultat;
    const msTotal = performance.now() - debutTranche;
    // 0.66 : ordinateur quitté en pleine tranche : son temps ne renseigne aucun geste.
    const t = resultats.length >= 3 && tropLong(ms, mediane(resultats.map((x) => x.dureeMs))) ? null : tempsParUnite({ type: 'addsub', lignes: tranche.lignes }, ms);
    resultats.push({ ex, reponse: rep, juste, dureeMs: ms, t });
    await noterColonnes('marathon', [{ ex, reponse: rep, ms: msTotal, ms1: dureeTranche, d: ex.lignes.length > tranche.lignes.length }]);
    noterVolume(tranche.lignes.reduce((s, l) => s + String(l.n).length, 0));
    await noterReponse(juste);
    if (juste) {
      await noterGestes(tranche.motifs, [], t, { format: 'ruban' });
      lignesTenues += T;
      valeur = tranche.resultat;
      retour.className = 'retour ok';
      remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ` ${formaterNombre(valeur)} : on continue.`, course ? course.ecart(lignesTenues, dureeTotale) : null);
      phase = 'transition';
      setTimeout(() => { if (phase === 'transition') suivante(); }, 700);
      return;
    }
    const loc = localiserErreur(ex, rep);
    await noterGestes([], loc?.motifs ?? [], t, { colonne: tranche.motifs });
    valeur = tranche.resultat;
    retour.className = 'retour erreur';
    if (joker) {
      joker -= 1;
      lignesTenues += T;
      phase = 'corrige';
      remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ' Vous avez trouvé ', formaterNombre(rep), ', le sous-total est ', h('strong', {}, formaterNombre(valeur)), '.'),
        loc ? h('div', { class: 'discret' }, `Ligne ${loc.ligne + (ex.lignes.length > T ? 0 : 1)} : ${loc.raison}.`) : null,
        h('div', {}, 'Joker utilisé : remettez votre soroban sur ', h('strong', {}, formaterNombre(valeur)), ', puis Entrée pour continuer.'));
      return;
    }
    remplir(retour, h('div', {}, h('span', { class: 'grand-signe' }, '✗'), ' Vous avez trouvé ', formaterNombre(rep), ', le sous-total était ', h('strong', {}, formaterNombre(valeur)), '. Fin du marathon.'));
    phase = 'transition';
    setTimeout(() => terminer(false), 1600);
  }

  function terminer(complet) {
    // Régularité des tranches (temps par chiffre de chaque tranche réussie), si confirmée.
    const temps = resultats.filter((r) => r.juste && r.t).map((r) => r.t);
    if (temps.length >= 6) noterRythme(scoreRythme(temps)).then((oui) => { if (oui) notifier('Le rythme', MESSAGE_RYTHME, 15000); });
    phase = 'fin';
    delete racine.dataset.enCours;
    clearInterval(minuterie);
    saisie.disabled = true;
    o.surFin?.({ lignes: lignesTenues, dureeMs: dureeTotale, complet, jokerUtilise: !o.sansJoker && joker === 0, resultats, replis: generateur.replis() });
  }

  const sansRaccourcis = raccourcis({ Enter: () => valider() });
  suivante();
  return {
    detruire() {
      phase = 'fin';
      clearInterval(minuterie);
      sansRaccourcis();
      racine.remove();
    },
  };
}

