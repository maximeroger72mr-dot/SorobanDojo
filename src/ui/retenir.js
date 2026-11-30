/**
 * Écran « Retenir un produit » (voir core/memoTables.js).
 * 0.46 : un acharnement de mémoire : le produit difficile au milieu de produits qui vont bien.
 *  1. contrôles à froid des produits en cours (travaillés un autre jour) ;
 *  2. le produit du jour (UN nouveau au plus, et les produits ratés au contrôle) : le voir avec son
 *     repère, le recopier, le retrouver caché ;
 *  3. l'acharnement : il revient après 3 questions, puis 4, 5, 6, 7 ; entre-temps, des produits sûrs
 *     (chronométrés, pour les accélérer) et les produits à valider (déjà réussis à froid).
 * Sans chrono pour le produit difficile. Quitter en cours de route garde ce qui est fait.
 */

import { h, remplir } from './dom.js';
import { parler, taire, voixDisponible } from './voix.js';
import { statsTables, memoTables, noterMemo, noterProduit, enregistrerSession, aujourdhui, reglagesUtilisateur, modifierReglages } from '../core/progression.js';
import { programmeDuJour, apresControle, astuce, voisins, reponseFrequente, produitsSurs, question, phrase, produitsARetenir, creerAcharnementMemo, MEMO } from '../core/memoTables.js';

const fois = (cle) => cle.replace('x', ' × ');
const valeur = (cle) => cle.split('x').map(Number).reduce((a, b) => a * b);
const nf = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/**
 * @param {HTMLElement} el
 * @param {{ retour: () => void, surFin?: () => void }} o
 * @returns {() => void}  nettoyage
 */
export function creerRetenir(el, o) {
  const date = aujourdhui();
  const debut = performance.now();
  let fini = false;
  let enregistre = false;
  let questions = 0;
  let justes = 0;
  let acharne = null;
  const caseVoix = voixDisponible() ? h('label', { class: 'discret' },
    h('input', { type: 'checkbox', checked: reglagesUtilisateur().voixTables !== false, onchange: (e) => { modifierReglages({ voixTables: e.target.checked }); if (!e.target.checked) taire(); } }),
    ' Dire la phrase à voix haute (« sept fois huit, cinquante-six »)') : null;
  const dire = (a, b) => { if (!caseVoix || reglagesUtilisateur().voixTables === false) return; taire(); parler(phrase(a, b)); };
  const etape = h('div', { class: 'discret etape-retenir' });
  const zone = h('div', { class: 'carte retenir' });
  const suivi = h('div', { class: 'ligne suivi-retenir' });
  el.append(h('button', { class: 'lien', onclick: () => { quitter(); o.retour(); } }, '← Tables'),
    h('h1', {}, 'Retenir un produit'),
    h('p', { class: 'discret' }, `Le produit qui pose problème revient au milieu de produits qui vont bien : après 3 questions, puis 4, 5, 6, 7 à chaque réussite. Pour lui, pas de chrono, et ne devinez jamais : « Je ne sais pas » redonne la réponse. Un nouveau produit à la fois, et pas avant que les précédents tiennent. Un produit est retenu quand il revient juste du premier coup ${MEMO.jours} jours différents ; il retourne alors dans les exercices de vitesse.`),
    caseVoix, etape, zone, suivi);

  /** Suivi : la série du jour des produits difficiles, les jours réussis des autres. */
  const majSuivi = () => {
    const memo = memoTables();
    const e = acharne?.etat();
    const liste = produitsARetenir(statsTables(), memo);
    remplir(suivi, liste.map((c) => {
      const jours = (memo[c]?.jours ?? []).length;
      const serie = e?.difficiles?.[c];
      return h('span', { class: `pastille-table${serie != null ? ' en-cours' : ''}`, title: serie != null ? `Aujourd'hui : ${serie} réussite(s) d'affilée sur ${MEMO.series}` : `${jours} jour(s) réussi(s) à froid sur ${MEMO.jours}` },
        `${fois(c)} `, serie != null ? `${'●'.repeat(Math.min(serie, MEMO.series))}${'○'.repeat(Math.max(0, MEMO.series - serie))} aujourd'hui`
          : memo[c]?.vu ? `${'●'.repeat(jours)}${'○'.repeat(Math.max(0, MEMO.jours - jours))} jours` : 'à venir');
    }));
  };

  /**
   * Une question : énoncé, saisie validée dès que le bon nombre de chiffres est tapé, et
   * « Je ne sais pas ». Résout { juste, aide, reponse, t } (t : jusqu'à la première touche).
   */
  function poser(q, { visible = false, consigne = null, aide = true } = {}) {
    return new Promise((ok) => {
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', 'aria-label': 'Produit' });
      const t0 = performance.now();
      let premiere = null;
      let fait = false;
      const finir = (r) => { if (fait) return; fait = true; saisie.disabled = true; ok({ ...r, t: ((premiere ?? performance.now()) - t0) / 1000 }); };
      const valider = () => { const v = Number(saisie.value.replace(/\D/g, '')); finir({ juste: v === q.resultat, aide: false, reponse: v }); };
      saisie.addEventListener('input', () => { if (saisie.value.replace(/\D/g, '').length >= String(q.resultat).length) valider(); });
      saisie.addEventListener('keydown', (e) => {
        if (/^\d$/.test(e.key)) premiere ??= performance.now();
        if (e.key === 'Enter' && saisie.value) { e.preventDefault(); valider(); }
        if (e.key === '?' && aide) { e.preventDefault(); finir({ juste: false, aide: true, reponse: null }); }
      });
      remplir(zone,
        consigne ? h('p', { class: 'consigne' }, consigne) : null,
        h('div', { class: 'operation estimation' }, `${q.a} × ${q.b} = `, visible ? h('strong', {}, String(q.resultat)) : '?'),
        visible ? fiche(q.cle) : null,
        h('div', { class: 'ligne' }, saisie, aide ? h('button', { class: 'btn', onclick: () => finir({ juste: false, aide: true, reponse: null }) }, 'Je ne sais pas ', h('kbd', {}, '?')) : null));
      saisie.focus();
    });
  }

  /** Le repère et les voisins d'un produit. */
  function fiche(cle) {
    const f = statsTables()[cle]?.fausses ?? [];
    const freq = reponseFrequente(f);
    const v = voisins(cle, f);
    return h('div', { class: 'fiche-produit' },
      astuce(cle) ? h('p', {}, h('strong', {}, 'Repère : '), astuce(cle)) : null,
      freq != null ? h('p', {}, h('strong', {}, 'Attention : '), `vous avez souvent répondu ${freq}${v[0] && valeur(v[0]) === freq ? `, c'est ${fois(v[0])}` : ''}.`) : null,
      v.length ? h('p', {}, h('strong', {}, 'Ne pas confondre : '), v.map((c) => `${fois(c)} = ${valeur(c)}`).join(' · ')) : null);
  }

  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function montrer(texte, classe = 'retour ok', ms = 900) {
    zone.append(h('div', { class: classe, role: 'status' }, texte));
    await pause(ms);
  }

  /** Présenter le produit : visible, à recopier. Il est noté « vu aujourd'hui » dès maintenant. */
  async function presenter(cle) {
    const m = memoTables()[cle] ?? {};
    if (m.vu !== date || !m.debut) await noterMemo(cle, { ...m, debut: m.debut ?? date, vu: date, jours: m.jours ?? [] });
    const q = question(cle);
    dire(q.a, q.b);
    for (;;) {
      const r = await poser(q, { visible: true, consigne: 'Lisez le produit et son repère, dites-le, puis recopiez-le.', aide: false });
      if (fini) return;
      if (r.juste) return;
      await montrer(`Recopiez exactement : ${q.resultat}.`, 'retour erreur', 900);
    }
  }

  async function lancer() {
    majSuivi();
    const prog = programmeDuJour(statsTables(), memoTables(), date);
    if (!prog.tous.length) {
      remplir(zone, h('p', {}, 'Aucun produit à retenir : ils sont tous en mémoire. Ici reviendront ceux qui seraient faux deux fois sur six essais.'));
      return;
    }
    // 1. Contrôles à froid : les produits travaillés un autre jour.
    for (const [k, cle] of prog.controles.entries()) {
      if (fini) return;
      etape.textContent = `Rappel de la dernière séance ${k + 1} sur ${prog.controles.length} : de mémoire, du premier coup.`;
      const q = question(cle);
      const r = await poser(q, { consigne: 'D\'abord, de mémoire :' });
      if (fini) return;
      questions += 1;
      const m = apresControle(memoTables()[cle], r.juste, date, statsTables()[cle]?.essais ?? 0);
      await noterMemo(cle, m);
      majSuivi();
      if (r.juste) {
        justes += 1;
        dire(q.a, q.b);
        await montrer(m.retenu ? `✓ ${fois(cle)} = ${q.resultat} : retenu ! Il retourne dans les exercices de vitesse.` : `✓ ${fois(cle)} = ${q.resultat} · ${m.jours.length} jour${m.jours.length > 1 ? 's' : ''} sur ${MEMO.jours}`, 'retour ok', m.retenu ? 1600 : 900);
      } else {
        await montrer(`${fois(cle)} = ${q.resultat}. On le rabâche aujourd'hui.`, 'retour erreur', 1100);
      }
    }
    // 2. Les produits difficiles du jour : les voir, puis les retrouver cachés.
    const difficiles = prog.difficiles(memoTables());
    const aValider = prog.aValider(memoTables()).filter((c) => !memoTables()[c]?.retenu);
    for (const cle of difficiles) {
      if (fini) return;
      etape.textContent = `${fois(cle)} : le voir et le recopier`;
      await presenter(cle);
    }
    // 3. L'acharnement : le difficile au milieu de produits qui vont bien.
    const exclus = new Set(produitsARetenir(statsTables(), memoTables()));
    acharne = creerAcharnementMemo({ difficiles, aValider, surs: produitsSurs(statsTables(), exclus) });
    majSuivi();
    for (;;) {
      if (fini) return;
      const x = acharne.suivant();
      if (!x) break;
      const q = question(x.cle);
      etape.textContent = x.role === 'difficile' ? `${fois(x.cle)} revient : sans chrono, de mémoire`
        : x.role === 'valider' ? `${fois(x.cle)}, à valider : du premier coup` : 'Un produit sûr : le plus vite possible';
      const r = await poser(q, { aide: x.role !== 'sur' });
      if (fini) return;
      questions += 1;
      acharne.repondre(x.cle, r.juste);
      // Les produits sûrs s'accélèrent : leur temps compte (comme dans les exercices de vitesse).
      if (x.role === 'sur') await noterProduit(x.cle, r.juste, r.t, r.reponse);
      majSuivi();
      if (r.juste) {
        justes += 1;
        if (x.role !== 'sur') dire(q.a, q.b);
        const serie = acharne.etat().difficiles[x.cle];
        await montrer(x.role === 'difficile' ? `✓ ${q.a} × ${q.b} = ${q.resultat} · ${serie} d'affilée sur ${MEMO.series}` : `✓ ${nf(r.t)} s`, 'retour ok', x.role === 'sur' ? 350 : 750);
      } else {
        await montrer(r.aide ? `${q.a} × ${q.b} = ${q.resultat}` : `✗ ${q.a} × ${q.b} = ${q.resultat}${Number.isFinite(r.reponse) ? ` (et non ${r.reponse})` : ''}`, 'retour erreur', 900);
        // Raté : sa série du jour repart de zéro ; on le revoit (à recopier) avant qu'il ne revienne.
        if (x.role === 'difficile') { etape.textContent = `${fois(x.cle)} : sa série repart de zéro. On le revoit.`; await presenter(x.cle); }
      }
    }
    await terminer(prog, difficiles, aValider);
  }

  /** Enregistre la séance, même interrompue : ce qui est fait compte. */
  async function enregistrer() {
    if (enregistre || !questions) return;
    enregistre = true;
    await enregistrerSession({ module: 'drills', mode: 'tables-retenir', total: questions, justes, dureeMs: performance.now() - debut });
  }

  function quitter() {
    if (fini) return;
    fini = true;
    taire();
    enregistrer();
  }

  async function terminer(prog, difficiles, aValider) {
    if (fini) return;
    fini = true;
    taire();
    await enregistrer();
    etape.textContent = '';
    const reste = produitsARetenir(statsTables(), memoTables());
    const e = acharne?.etat();
    const tenus = difficiles.filter((c) => (e?.difficiles?.[c] ?? 0) >= MEMO.series);
    remplir(zone,
      h('div', { class: 'grand' }, 'Terminé'),
      h('p', {}, prog.controles.length ? `${prog.controles.length} rappel${prog.controles.length > 1 ? 's' : ''} de la dernière séance. ` : '',
        difficiles.length ? `Rabâché${difficiles.length > 1 ? 's' : ''} aujourd'hui : ${difficiles.map(fois).join(', ')}${tenus.length === difficiles.length ? ` (${MEMO.series} réussites d'affilée)` : ''}. ` : '',
        aValider.length ? `Revus au milieu : ${aValider.map(fois).join(', ')}.` : ''),
      reste.length ? h('p', {}, `Demain : une question à froid pour chacun${prog.nouveau || !difficiles.length ? '' : ''}. Restent à retenir : ${reste.map(fois).join(', ')}. Un nouveau produit n'arrive que quand moins de ${MEMO.fragilesMax} produits ont moins de 2 jours réussis.`)
        : h('p', { class: 'retour ok' }, 'Tous vos produits sont retenus : ils retournent dans les exercices de vitesse.'),
      h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => o.retour() }, 'Retour aux tables')));
    o.surFin?.();
  }

  lancer();
  return () => quitter();
}
