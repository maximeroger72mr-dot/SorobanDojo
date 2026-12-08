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

import { genererColonneVariee, genererTerme, creerMemoire, ErreurGeneration, redondante, ligneDizainesDeblocage } from '../core/generateur.js';
import { localiserErreur } from '../core/diagnostic.js';
import { tempsParUnite } from '../core/maitrise.js';
import { noterGestes, noterReponse, poidsAdaptatifs, noterVolume, noterRythme, MESSAGE_RYTHME } from '../core/progression.js';
import { scoreRythme } from '../core/regularite.js';
import { notifier } from './toast.js';
import { lireReponse } from '../core/nombres.js';
import { creerCourse } from './course.js';
import { doigte } from './drill.js';
import { famille } from '../core/motifs.js';

const DIRECTS = new Set(famille('direct'));
import { h, raccourcis, formaterDuree, formaterNombre, remplir } from './dom.js';
import { alea } from '../core/hasard.js';

export const TRANCHE = 5;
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
  // 0.40 : longueurs mêlées (dan) et zéros internes (6e kyū et plus).
  const ch = () => (o.chiffresMax > o.chiffres ? o.chiffres + Math.floor(alea() * (o.chiffresMax - o.chiffres + 1)) : o.chiffres);
  const tiges = (v) => Math.max(String(Math.abs(v)).length, o.chiffresMax ?? o.chiffres) + 2;
  const extra = (v) => ({ nbTiges: tiges(v), zeros: !!o.zeros });
  const memoire = creerMemoire(6);
  let valeur = 0;
  let lignesTenues = 0;
  let joker = o.sansJoker ? 0 : 1; // 0.54 : sans joker, la première erreur arrête (sous-totaux justes d'affilée)
  let dureeTotale = 0;
  let debutTranche = 0;
  let dureeTranche = null;
  let tranche = null; // { lignes, motifs, resultat, depart }
  let phase = 'question';
  const resultats = [];
  const vus = {};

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

  // Anti-répétition : une tranche ne doit pas reproduire les précédentes, ni leur sous-total
  // (sinon on devine la réponse au lieu de la calculer).
  const recents = { signatures: [], resultats: [] };
  const signature = (lignes) => lignes.map((l) => `${l.op}${l.n}`).join(',');
  const nouvelle = (t) => !recents.signatures.includes(signature(t.lignes)) && !recents.resultats.includes(t.resultat);
  const retenir = (t) => {
    recents.signatures.push(signature(t.lignes));
    recents.resultats.push(t.resultat);
    if (recents.signatures.length > 3) recents.signatures.shift();
    if (recents.resultats.length > 3) recents.resultats.shift();
    return t;
  };

  /**
   * Une ligne du geste visé (ou, si coincé, avec les gestes appris). Elle tient compte des lignes
   * précédentes (variété) et n'est jamais redondante (même nombre, ou ping-pong +a −b +a −b) quand
   * une autre ligne est possible.
   */
  function ligne(v, precedents = []) {
    const deblocage = ligneDeblocage(v, precedents);
    if (deblocage) return deblocage;
    const poids = poidsAdaptatifs(c.cibles);
    const poidsLigne = Object.fromEntries(c.cibles.map((k) => [k, (poids[k] ?? 1) / (1 + (vus[k] ?? 0) % 6) ** 2]));
    let t;
    try {
      t = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: c.cibles, poids: poidsLigne, precedents });
    } catch (e) {
      if (!(e instanceof ErreurGeneration)) throw e;
      let r = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: null, cibles: null, precedents });
      for (let k = 0; k < 6 && redondante(precedents, r); k++) r = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: null, cibles: null, precedents });
      return r;
    }
    // 0.40.17 : 8 essais (avant 4), puis tout geste permis : le même nombre deux fois de suite restait
    // dans 2 % des lignes (+6 +6).
    for (let k = 0; k < 8 && redondante(precedents, t); k++) {
      try {
        const autre = genererTerme(v, { ...extra(v), chiffres: ch(), autorises: k < 6 ? c.autorises : null, cibles: c.cibles, viser: false, poids: poidsLigne, precedents });
        if (!redondante(precedents, autre)) t = autre;
      } catch (e) {
        if (!(e instanceof ErreurGeneration)) throw e;
      }
    }
    return t;
  }

  /** 0.40.13 : tige au-dessus des lignes pleine (ou vide) : une ligne de dizaines la débloque (voir core). */
  function ligneDeblocage(v, precedents) {
    if (o.chiffresMax > o.chiffres || o.cascade) return null;
    return ligneDizainesDeblocage(v, precedents, { chiffres: o.chiffres, cibles: c.cibles, autorises: c.autorises, nbTiges: tiges(v) + 1 });
  }

  /** Le geste visé peut-il partir de cette valeur (sans relâcher les contraintes) ? */
  function possible(v) {
    try { genererTerme(v, { ...extra(v), chiffres: ch(), autorises: c.autorises, cibles: c.cibles }); return true; } catch (e) {
      if (!(e instanceof ErreurGeneration)) throw e;
      return false;
    }
  }

  /**
   * Tranche à partir de v. Avec `relance`, la 1re ligne est un geste DIRECT qui déplace le soroban
   * sur une autre valeur : indispensable quand le geste visé tourne en rond (en mode pur sur un
   * seul geste à 1 chiffre, +4 et −4 petit ami ne font qu'aller et venir entre deux valeurs).
   */
  function construire(v0, relance) {
    const lignes = [];
    const motifs = [];
    let v = v0;
    if (relance) {
      // Un geste direct qui change la valeur ET d'où le geste visé reste possible.
      for (let k = 0; k < 30; k++) {
        const t = genererTerme(v0, { ...extra(v0), chiffres: ch(), autorises: DIRECTS, cibles: null });
        if (t.resultat === v0 || !possible(t.resultat)) continue;
        lignes.push({ op: t.op, n: t.n, relance: true });
        motifs.push(...t.motifs);
        v = t.resultat;
        break;
      }
    }
    // 0.40.17 : la dernière ligne de la tranche précédente compte (le même nombre revenait à la jonction).
    const avant = tranche?.lignes?.at(-1);
    while (lignes.length < T) {
      const t = ligne(v, [{ op: '+', n: v0 }, ...(avant && !lignes.length ? [avant] : []), ...lignes]);
      lignes.push(t.deblocage ? { op: t.op, n: t.n, deblocage: true } : { op: t.op, n: t.n });
      motifs.push(...t.motifs);
      v = t.resultat;
    }
    return { lignes, motifs, resultat: v, depart: v0 };
  }

  /** 5 lignes de plus, à partir de la valeur posée (la 1re tranche part de zéro). */
  function genererTranche() {
    if (valeur === 0 && lignesTenues === 0) {
      const col = genererColonneVariee({ chiffres: o.chiffres, lignes: T, zeros: !!o.zeros, autorises: c.autorises, cibles: c.cibles, poids: poidsAdaptatifs(c.cibles) }, memoire);
      return retenir({ lignes: col.lignes, motifs: col.motifs, resultat: col.resultat, depart: 0 });
    }
    let t = null;
    for (let essai = 0; essai < 32; essai++) {
      t = construire(valeur, essai >= 8);
      if (nouvelle(t)) break;
    }
    t.motifs.forEach((m) => { vus[m] = (vus[m] ?? 0) + 1; });
    return retenir(t);
  }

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
    tranche = genererTranche();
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
    const t = tempsParUnite({ type: 'addsub', lignes: tranche.lignes }, ms);
    resultats.push({ ex, reponse: rep, juste, dureeMs: ms, t });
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
    o.surFin?.({ lignes: lignesTenues, dureeMs: dureeTotale, complet, jokerUtilise: !o.sansJoker && joker === 0, resultats });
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

