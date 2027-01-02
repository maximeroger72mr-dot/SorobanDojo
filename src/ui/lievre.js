/**
 * Le lièvre : un rythme imposé, qui entraîne la LECTURE ANTICIPÉE (Leçon 0 : « l'œil a un nombre
 * d'avance sur la main »).
 *
 * Une colonne s'affiche ligne par ligne : la ligne en cours est surlignée, la suivante est déjà
 * visible (on la lit pendant que les doigts posent la ligne en cours), les autres sont cachées.
 * Toutes les T secondes, le surligneur descend et la ligne passée disparaît : si les doigts ont
 * du retard sur les yeux, la ligne est perdue. À la fin, on tape le résultat.
 *
 * 3 colonnes justes d'affilée : le lièvre accélère de 5 %. Une erreur : il ralentit de 10 %. (0.52 : 10 % à
 * l'accélération plaçait l'équilibre vers 75 % de colonnes justes ; à 5 %, vers 85 %, ce qu'il faut pour
 * automatiser.) Au format du grade (`pas` 3 %) : +3 % par colonne juste, −12 % par erreur.
 * La course ne s'arrête qu'à la DEUXIÈME erreur, ou quand l'élève le décide (« Arrêter ») : tant
 * qu'on tient, on continue. La cadence atteinte est rendue à chaque colonne (surCadence), pour
 * que la course suivante sur le même réglage reparte de là au lieu de repartir de zéro.
 * Option métronome : un clic à chaque ligne, pour garder un écart régulier entre les nombres.
 * Les gestes sont notés sur la carte de maîtrise, au temps de la cadence imposée.
 *
 * 0.65.1 (demande de l'élève) : « Je me suis perdu » (touche P) arrête la colonne tout de suite, au lieu d'attendre
 * la fin pour répondre faux. L'élève peut taper ce que montre son soroban : un sous-total juste = seulement en
 * retard ; sinon le geste raté, s'il est prouvé (diagnostic.analyserPerte). Elle compte comme une erreur.
 *
 * 0.60 : `escalier` (lièvre libre et de la séance, voir core/lievreEscalier.js) : approche à −10 %
 * par colonne juste jusqu'à la 1re erreur, puis vitesse et longueur en alternance (2 justes, une
 * marche ; une erreur annule la dernière), puis les nombres. Avec `duree` (séance), la course dure
 * ce temps et les erreurs ne l'arrêtent pas ; sans (lièvre libre, 0.60.1), elle s'arrête à la 3e
 * erreur, celle qui termine l'approche non comptée.
 */

import { genererMitori } from '../core/epreuves.js';
import { formatProbleme } from '../core/mesures.js';
import { genererColonneVariee, creerMemoire, ErreurGeneration } from '../core/generateur.js';
import { genererColonneGeste, creerMemoirePlanche } from '../core/colonneGeste.js';
import { motifsAppris } from '../core/parcours.js';
import { creerEscalier } from '../core/lievreEscalier.js';
import { noterReponse, noterGestes, poidsAdaptatifs, noterVolume, noterColonnes, progression } from '../core/progression.js';
import { localiserErreur, analyserPerte } from '../core/diagnostic.js';
import { nomMotif } from '../core/motifs.js';
import { lireReponse } from '../core/nombres.js';
import { Metronome } from './metronome.js';
import { h, raccourcis, formaterNombre, remplir } from './dom.js';

const ACCELERATION = 0.95;
const RALENTISSEMENT = 0.9;
export const CADENCE_MIN = 0.5;
export const CADENCE_MAX = 6;
const borne = (x) => Math.min(CADENCE_MAX, Math.max(CADENCE_MIN, Math.round(x * 100) / 100));
const sec = (x) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} s`;

/**
 * @param {HTMLElement} conteneur
 * @param {object} o
 * @param {{ autorises: Set|null, cibles: string[], libelle: string }} o.contraintes
 * @param {number} o.chiffres
 * @param {number} o.lignes          lignes par colonne
 * @param {number} o.cadence         secondes par ligne au départ
 * @param {number} [o.erreursMax=2] la course s'arrête à cette erreur
 * @param {number} [o.colonnes]      nombre de colonnes au plus (par défaut : sans limite)
 * @param {boolean} [o.fixe]         cadence imposée : ni accélération ni ralentissement (sprint de surcharge)
 * @param {number} [o.pas]           accélération relative (le ralentissement est 4 fois plus fort) : 3 % au format du grade (0.39)
 * @param {number} [o.serie]         colonnes justes d'affilée pour accélérer : 3 par défaut, 1 au format du grade
 * @param {number} [o.chiffresMax]   longueurs mêlées de o.chiffres à o.chiffresMax chiffres (dan, 0.40)
 * @param {number} [o.accelLigne]    variante : la cadence raccourcit de cette part à chaque ligne de la colonne (0.40)
 * @param {number} [o.fantome]       variante : la meilleure cadence passée, affichée en face de la vôtre (0.40)
 * @param {boolean} [o.sansNotation] ne rien inscrire sur la carte de maîtrise (cadence volontairement trop haute)
 * @param {boolean} [o.metronome]
 * @param {(cadence:number, niveau?:{cadence:number, lignes:number, chiffres:number}) => any} [o.surCadence]  après chaque colonne : la cadence (et le niveau) à retenir
 * @param {() => number} [o.cadenceSuivante]  0.61.2 : cadence de la colonne qui commence (circuit)
 * @param {(juste:boolean) => any} [o.surColonne]  0.61 : après chaque colonne corrigée (circuit)
 * @param {(chiffres:number) => (number|null)} [o.cadenceChiffres]  0.61.1 : cadence de départ à ce nombre de chiffres (escalier)
 * @param {boolean} [o.escalier]     0.60 : approche puis escalier vitesse / longueur / nombres
 * @param {number} [o.duree]         escalier : durée de la course (secondes)
 * @param {number} [o.chiffresPlafond] escalier : les nombres grandissent jusque-là (o.chiffres : jamais)
 * @param {(bilan) => any} o.surFin  { justes, total, erreurs, arret, cadenceDepart, meilleureCadence, cadenceFin, niveauFin, parFormat, perdus, dureeMs }
 */
export function creerLievre(conteneur, o) {
  const memoire = creerMemoire(6);
  const memoireGeste = creerMemoirePlanche();
  const metronome = o.metronome ? new Metronome() : null;
  let cadence = borne(o.cadence);
  const esc = o.escalier && !o.fixe ? creerEscalier({ cadence, lignes: o.lignes, chiffres: o.chiffres, chiffresMax: o.chiffresMax > o.chiffres ? o.chiffres : o.chiffresPlafond ?? o.chiffres }) : null;
  const niveau = () => (esc ? esc.etat : { cadence, lignes: o.lignes, chiffres: o.chiffres });
  const parFormat = {}; // escalier : meilleure cadence d'une colonne réussie, par format (« 1-6 »)
  let debutCourse = null;
  let meilleure = null; // cadence la plus rapide d'une colonne réussie
  let serie = 0;
  let k = 0;
  let justes = 0;
  let erreurs = 0;
  // 0.60.1 : escalier chronométré (séance) : les erreurs n'arrêtent pas la course ; en libre, elle
  // s'arrête à la 3e erreur (celle qui termine l'approche ne compte pas : elle trouve l'allure).
  const erreursMax = esc ? (o.duree ? Infinity : o.erreursMax ?? 3) : o.erreursMax ?? 2;
  const colonnesMax = o.colonnes ?? Infinity;
  let col = null;
  let phase = 'pret';
  let ligneEnCours = -1;
  const perdus = []; // colonnes abandonnées : { ligne, sur, type, cadence }
  let minuterie = null;

  const infoCadence = h('strong', {});
  const compteur = h('span', { class: 'discret' });
  const zone = h('div', {});
  const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', placeholder: 'Résultat', 'aria-label': 'Résultat', disabled: true });
  const btn = h('button', { class: 'btn principal', onclick: () => action() });
  const btnArret = h('button', { class: 'btn', style: 'display:none', title: 'Finir la course maintenant : la cadence atteinte est gardée pour la prochaine fois.', onclick: () => finir('choix') }, 'Arrêter');
  const btnPerdu = h('button', { class: 'btn', style: 'display:none', title: 'Arrêter cette colonne maintenant, sans deviner le résultat.', onclick: () => perdu() }, 'Je me suis perdu ', h('kbd', {}, 'P'));
  const retour = h('div', { class: 'retour', role: 'status', 'aria-live': 'polite' });
  const racine = h('div', { class: 'lievre-jeu' },
    h('div', { class: 'ruban-entete' }, infoCadence, compteur),
    h('p', { class: 'ruban-consigne' }, 'Posez la ligne surlignée en lisant déjà la suivante. Le surligneur n\'attend pas : la ligne passée disparaît.'),
    // 0.56.3 : comme le marathon, la colonne au centre, en grand, le résultat tapé sous la tige des unités.
    h('div', { class: 'colonne-enonce' }, h('div', { class: 'pile-calcul' }, zone, h('span', { class: 'pile-vide' }),
      h('div', { class: 'ligne ligne-saisie' }, saisie), h('div', { class: 'ligne actions-saisie' }, btn, btnPerdu, btnArret)),
    retour));
  conteneur.append(racine);
  const majBouton = (t) => { remplir(btn, t, ' ', h('kbd', {}, 'Entrée')); btn.style.display = t ? '' : 'none'; };
  const resteS = () => Math.max(0, Math.round(o.duree - (performance.now() - (debutCourse ?? performance.now())) / 1000));
  const majEntete = () => {
    const nv = niveau();
    if (esc) {
      infoCadence.textContent = `Lièvre : ${sec(cadence)} par ligne · ${nv.lignes} lignes · ${nv.chiffres} chiffre${nv.chiffres > 1 ? 's' : ''}${o.fantome ? ` · fantôme : ${sec(o.fantome)}${cadence <= o.fantome ? ' (dépassé !)' : ''}` : ''}${o.accelLigne ? ' · accélère dans la colonne' : ''}`;
      const r = resteS();
      compteur.textContent = `colonne ${k + 1} · ${justes} juste${justes > 1 ? 's' : ''}${o.duree ? ` · encore ${Math.floor(r / 60)} min ${String(r % 60).padStart(2, '0')}` : ` · ${erreursMax - erreurs > 1 ? `${erreursMax - erreurs} erreurs permises` : 'plus qu\'une erreur permise'}`}${nv.phase === 'approche' ? ' · le lièvre cherche votre allure' : ''}`;
      return;
    }
    infoCadence.textContent = `Lièvre : ${sec(cadence)} par ligne${o.fantome ? ` · fantôme : ${sec(o.fantome)}${cadence <= o.fantome ? ' (dépassé !)' : ''}` : ''}${o.accelLigne ? ' · accélère dans la colonne' : ''}`;
    const reste = erreursMax - erreurs;
    compteur.textContent = o.fixe ? (colonnesMax > 1 && Number.isFinite(colonnesMax) ? `cadence imposée · colonne ${Math.min(k + 1, colonnesMax)} sur ${colonnesMax}` : 'cadence imposée, une seule colonne') : `colonne ${k + 1} · ${justes} juste${justes > 1 ? 's' : ''} · ${reste > 1 ? `${reste} erreurs permises` : 'plus qu\'une erreur permise'}`;
  };

  function colonne() {
    const g = o.contraintes.geste;
    const { lignes: nL, chiffres: nC } = niveau();
    col = null;
    // Un geste : colonnes par rôles (le geste 2 fois, un piège, des directs…), variées sur la série.
    // 0.60 : lignes de remplissage prises dans les gestes appris (plus de « +10 », « +20 » secs).
    if (g) for (let e = 0; e < 5 && !col; e++) { try { col = genererColonneGeste({ ...g, chiffres: nC, lignes: nL, appris: motifsAppris(progression()), acquis: true }, memoireGeste); } catch (err) { if (!(err instanceof ErreurGeneration)) throw err; } }
    if (!col && o.chiffresMax > o.chiffres) col = genererMitori({ lignes: nL, min: o.chiffres, max: o.chiffresMax, soustractions: true, moins: Math.max(1, Math.floor(nL / 3)) });
    col ??= genererColonneVariee({ chiffres: nC, lignes: nL, autorises: o.contraintes.autorises, cibles: o.contraintes.cibles, poids: poidsAdaptatifs(o.contraintes.cibles) }, memoire);
    const lignes = col.lignes.map((l, i) => h('tr', { class: 'avenir' },
      h('td', { class: 'signe' }, i === 0 ? '' : l.op === '+' ? '+' : '−'),
      h('td', { class: 'nombre' }, formaterNombre(l.n))));
    remplir(zone, h('table', { class: 'colonne lievre' }, lignes));
    return lignes;
  }

  /** Fait défiler le surligneur : ligne i en cours, i+1 visible, le reste caché. */
  function lancerColonne() {
    phase = 'defile';
    ligneEnCours = -1;
    btnPerdu.style.display = '';
    saisie.placeholder = 'Résultat';
    debutCourse ??= performance.now();
    // 0.61.2 (circuit) : la cadence peut être redonnée avant chaque colonne.
    if (o.cadenceSuivante) cadence = borne(o.cadenceSuivante());
    racine.dataset.enCours = '1';
    majEntete();
    majBouton('');
    btnArret.style.display = 'none';
    remplir(retour);
    saisie.value = '';
    saisie.disabled = true;
    const lignes = colonne();
    let i = -1;
    const etape = () => {
      i += 1;
      ligneEnCours = Math.min(i, lignes.length - 1);
      lignes.forEach((tr, j) => { tr.className = j < i ? 'passee' : j === i ? 'courante' : j === i + 1 ? 'suivante' : 'avenir'; });
      if (i < lignes.length) metronome?.clic(i === 0);
      if (i >= lignes.length) {
        clearInterval(minuterie);
        clearTimeout(minuterie);
        phase = 'reponse';
        saisie.disabled = false;
        saisie.focus();
        majBouton('Valider');
      }
    };
    // Un temps d'avance : la 1re ligne est visible (« suivante ») avant le premier temps.
    lignes[0].className = 'suivante';
    metronome && (metronome.ctx ??= new (window.AudioContext || window.webkitAudioContext)());
    // Variante (0.40) : la cadence raccourcit à chaque ligne de la colonne.
    if (o.accelLigne) {
      let t = cadence;
      const suite = () => { etape(); if (phase === 'defile') { minuterie = setTimeout(suite, t * 1000); t = Math.max(0.3, t * (1 - o.accelLigne)); } };
      minuterie = setTimeout(suite, 1200);
    } else minuterie = setTimeout(() => { etape(); minuterie = setInterval(etape, cadence * 1000); }, 1200);
  }

  /** Colonne abandonnée : tout s'arrête, et l'élève dit (s'il le veut) ce que montre son soroban. */
  function perdu() {
    if (phase !== 'defile' && phase !== 'reponse') return;
    clearTimeout(minuterie);
    clearInterval(minuterie);
    // Perdu pendant la réponse : toutes les lignes sont passées.
    ligneEnCours = phase === 'reponse' ? col.lignes.length - 1 : Math.max(0, ligneEnCours);
    phase = 'perdu';
    btnPerdu.style.display = 'none';
    zone.querySelectorAll('tr').forEach((tr, j) => { tr.className = j === ligneEnCours ? 'courante' : j < ligneEnCours ? 'passee' : 'avenir'; });
    saisie.value = '';
    saisie.disabled = false;
    saisie.placeholder = 'Soroban';
    saisie.focus();
    retour.className = 'retour';
    remplir(retour, `Arrêt à la ligne ${ligneEnCours + 1}. Que montre votre soroban ? Tapez-le pour savoir où ça a lâché, ou Entrée pour passer.`);
    majBouton('Continuer');
  }

  /** Ce que la perte apprend, en une phrase. */
  function textePerte(a) {
    const nb = ligneEnCours + 1;
    const ici = ` À la ligne ${nb}, il fallait ${formaterNombre(a.attendu)}.`;
    if (a.type === 'juste') return ' Votre soroban était juste : vous n\'étiez pas perdu, continuez à lui faire confiance.';
    if (a.type === 'retard') return ` Vos gestes étaient bons : le soroban était resté à la ligne ${a.ligne + 1}. C'est la vitesse, pas le calcul.${ici}`;
    if (a.type === 'oubliee') return ` La ligne ${a.ligne + 1} n'a pas été posée ; le reste était bon.${ici}`;
    if (a.type === 'geste') return ` Le geste qui a lâché : ${a.motifs.map(nomMotif).join(', ')}, à la ligne ${a.ligne + 1}.${ici}`;
    return ici;
  }

  async function action() {
    if (phase === 'pret' || phase === 'suite') { lancerColonne(); return; }
    if (phase !== 'reponse' && phase !== 'perdu') return;
    const rep = lireReponse(saisie.value);
    const abandon = phase === 'perdu';
    if (rep === null && !abandon) return;
    const perte = abandon ? analyserPerte(col, ligneEnCours, rep ?? NaN) : null;
    phase = 'correction'; // une seconde touche Entrée ne compte pas la colonne deux fois
    btnPerdu.style.display = 'none';
    const juste = !abandon && rep === col.resultat;
    if (abandon) perdus.push({ ligne: ligneEnCours + 1, sur: col.lignes.length, type: rep === null ? 'passe' : perte.type, cadence });
    noterVolume(col.lignes.slice(0, abandon ? ligneEnCours + 1 : undefined).reduce((s, l) => s + String(l.n).length, 0));
    await noterColonnes('lievre', [{ ex: { ...col, type: 'addsub' }, reponse: rep, ms: 0, c: cadence, perdu: abandon ? ligneEnCours + 1 : null }]);
    await noterReponse(juste);
    // Carte de maîtrise : une colonne juste crédite ses gestes, au temps de la cadence imposée
    // (on l'a tenue, donc au moins aussi vite) ; une erreur n'accuse qu'un geste prouvé.
    const nv = niveau();
    const t = cadence / nv.chiffres;
    if (o.sansNotation || !col.motifs) { /* surcharge, ou longueurs mêlées sans suivi des gestes */ } else if (juste) await noterGestes(col.motifs, [], t, { format: formatProbleme(col) });
    // Perdu : seul un geste prouvé est noté ; en retard ou sans preuve, aucun geste n'est soupçonné.
    else if (abandon) { if (perte.type === 'geste') await noterGestes([], perte.motifs, t, { format: formatProbleme(col) }); }
    else await noterGestes([], localiserErreur(col, rep)?.motifs ?? [], t, { format: formatProbleme(col), colonne: col.motifs });
    k += 1;
    o.surColonne?.(juste);
    saisie.disabled = true;
    zone.querySelectorAll('tr').forEach((tr) => { tr.className = ''; });
    if (juste) {
      justes += 1;
      serie += 1;
      meilleure = meilleure === null ? cadence : Math.min(meilleure, cadence);
      const f = `${nv.chiffres}-${nv.lignes}`;
      parFormat[f] = Math.min(parFormat[f] ?? Infinity, cadence);
      let texte = '';
      if (esc) {
        const marche = esc.juste();
        // 0.61.1 : nombres plus grands : la cadence vient de la vitesse à ce nombre de chiffres, si elle est connue.
        if (marche === 'chiffres') { const c = o.cadenceChiffres?.(esc.etat.chiffres); if (c) esc.fixerCadence(c); }
        const n = esc.etat;
        cadence = n.cadence;
        texte = marche === 'vitesse' ? ` Le lièvre accélère : ${sec(cadence)} par ligne.` : marche === 'longueur' ? ` La colonne s'allonge : ${n.lignes} lignes.`
          : marche === 'chiffres' ? ` Les nombres grandissent : ${n.chiffres} chiffres, ${n.lignes} lignes, ${sec(cadence)} par ligne.` : ' Encore une juste, et le lièvre monte d\'une marche.';
      } else {
        const accelere = !o.fixe && serie % (o.serie ?? 3) === 0;
        if (accelere) cadence = borne(cadence * (o.pas != null ? 1 - o.pas : ACCELERATION));
        texte = accelere ? ` Le lièvre accélère : ${sec(cadence)} par ligne.` : '';
      }
      retour.className = 'retour ok';
      remplir(retour, h('span', { class: 'grand-signe' }, '✓'), ` Juste : ${formaterNombre(col.resultat)}.`, texte);
    } else {
      serie = 0;
      erreurs += 1;
      let texte = '';
      if (esc) {
        const { annule, finApproche } = esc.erreur();
        if (finApproche && Number.isFinite(erreursMax)) erreurs -= 1;
        const n = esc.etat;
        cadence = n.cadence;
        texte = finApproche ? ` Votre allure de travail est trouvée : ${sec(cadence)} par ligne. Maintenant, le lièvre monte d'une marche toutes les 2 colonnes justes${Number.isFinite(erreursMax) ? ' (cette erreur-là ne compte pas)' : ''}.`
          : ` ${annule === 'longueur' ? `On revient à ${n.lignes} lignes, même vitesse.` : annule === 'chiffres' ? `On revient à ${n.chiffres} chiffre${n.chiffres > 1 ? 's' : ''}.` : `Le lièvre ralentit : ${sec(cadence)} par ligne.`}`;
      } else if (!o.fixe) {
        cadence = borne(cadence / (o.pas != null ? 1 - 4 * o.pas : RALENTISSEMENT));
        texte = ` Le lièvre ralentit : ${sec(cadence)} par ligne.`;
      }
      retour.className = 'retour erreur';
      remplir(retour, h('span', { class: 'grand-signe' }, abandon ? '·' : '✗'), `${abandon ? textePerte(perte) : ` Le résultat était ${formaterNombre(col.resultat)}.`}${texte}`,
        erreurs < erreursMax && Number.isFinite(erreursMax) ? ` Encore ${erreursMax - erreurs} erreur${erreursMax - erreurs > 1 ? 's' : ''} permise${erreursMax - erreurs > 1 ? 's' : ''} : on continue.` : '');
    }
    o.surCadence?.(cadence, niveau());
    if (erreurs >= erreursMax) { finir('erreurs'); return; }
    if (k >= colonnesMax) { finir('fin'); return; }
    if (esc && o.duree && resteS() <= 0) { finir('temps'); return; }
    phase = 'suite';
    majEntete();
    majBouton('Colonne suivante');
    btnArret.style.display = '';
  }

  /** Fin de la course : à la dernière erreur permise, ou parce que l'élève l'a décidé. */
  function finir(arret) {
    if (phase === 'fin' || phase === 'defile') return;
    phase = 'fin';
    delete racine.dataset.enCours;
    majBouton('');
    btnArret.style.display = 'none';
    btnPerdu.style.display = 'none';
    saisie.disabled = true;
    o.surFin?.({ justes, total: k, erreurs, arret, cadenceDepart: borne(o.cadence), meilleureCadence: meilleure, cadenceFin: cadence,
      niveauFin: niveau(), parFormat, perdus, dureeMs: debutCourse ? performance.now() - debutCourse : 0 });
  }

  majEntete();
  majBouton('Partir');
  const sansRaccourcis = raccourcis({ Enter: () => action(), p: () => (['defile', 'reponse'].includes(phase) ? perdu() : false), P: () => (['defile', 'reponse'].includes(phase) ? perdu() : false) });
  return {
    detruire() {
      clearTimeout(minuterie);
      clearInterval(minuterie);
      metronome?.arreter();
      sansRaccourcis();
      racine.remove();
    },
    demarrer: () => action(),
  };
}

/**
 * Cadence de départ du lièvre (secondes par ligne), d'après le temps médian des gestes visés :
 * un peu plus lente que votre rythme actuel, pour commencer à l'aise ; `accelere` part plus vite
 * (surentraînement pour casser un plateau).
 * @param {number|null} tParChiffre  temps médian par chiffre (null : inconnu)
 */
export function cadenceDepart(tParChiffre, chiffres, accelere = false) {
  const base = tParChiffre ? tParChiffre * chiffres * 1.3 : 1.6 + chiffres;
  return borne(base * (accelere ? 0.85 : 1));
}

/**
 * Cadence de reprise : la dernière cadence atteinte sur ce réglage, un peu ralentie (5 %) pour
 * se remettre en main. `accelere` (surentraînement) repart à la cadence atteinte, sans marge.
 * @param {number} memorisee  dernière cadence gardée (secondes par ligne)
 */
export function cadenceReprise(memorisee, accelere = false) {
  return borne(memorisee * (accelere ? 1 : 1.05));
}

/** Clé de la mémoire du lièvre : un réglage = les gestes visés, la façon, les chiffres, les lignes. */
export function cleLievre({ cibles, mode = '', chiffres, lignes }) {
  return `${[...cibles].sort().join(' ')}|${mode}|${chiffres}|${lignes}`;
}
