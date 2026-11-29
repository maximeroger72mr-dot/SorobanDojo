/**
 * 0.45 : écran « Retenir un produit » (voir core/memoTables.js). Sans chrono, sans erreur :
 * contrôles à froid des produits travaillés les jours précédents, puis, pour 3 produits au plus :
 * le produit et son repère (à recopier), caché (à retrouver), puis la répétition progressive au
 * milieu de produits sûrs. La phrase est dite à voix haute (九九), si la voix est active.
 */

import { h, remplir } from './dom.js';
import { parler, taire, voixDisponible } from './voix.js';
import { statsTables, memoTables, noterMemo, enregistrerSession, aujourdhui, reglagesUtilisateur, modifierReglages } from '../core/progression.js';
import { programmeDuJour, apresControle, astuce, voisins, reponseFrequente, produitsSurs, suiteProgressive, question, phrase, produitsARetenir, MEMO } from '../core/memoTables.js';

const fois = (cle) => cle.replace('x', ' × ');
const valeur = (cle) => cle.split('x').map(Number).reduce((a, b) => a * b);

/**
 * @param {HTMLElement} el
 * @param {{ retour: () => void, surFin?: () => void }} o
 * @returns {() => void}  nettoyage
 */
export function creerRetenir(el, o) {
  const date = aujourdhui();
  const debut = performance.now();
  let fini = false;
  let questions = 0;
  let justes = 0;
  const caseVoix = voixDisponible() ? h('label', { class: 'discret' },
    h('input', { type: 'checkbox', checked: reglagesUtilisateur().voixTables !== false, onchange: (e) => { modifierReglages({ voixTables: e.target.checked }); if (!e.target.checked) taire(); } }),
    ' Dire la phrase à voix haute (« sept fois huit, cinquante-six »)') : null;
  const dire = (a, b) => { if (!caseVoix || reglagesUtilisateur().voixTables === false) return; taire(); parler(phrase(a, b)); };
  const etape = h('div', { class: 'discret etape-retenir' });
  const zone = h('div', { class: 'carte retenir' });
  const suivi = h('div', { class: 'ligne suivi-retenir' });
  el.append(h('button', { class: 'lien', onclick: () => { fini = true; taire(); o.retour(); } }, '← Tables'),
    h('h1', {}, 'Retenir un produit'),
    h('p', { class: 'discret' }, `Sans chrono. Ces produits sont souvent faux : ce n'est pas la vitesse qui manque, c'est la mémoire. Ne devinez jamais : « Je ne sais pas » redonne la réponse, sans erreur. Un produit est retenu quand il revient juste du premier coup ${MEMO.jours} jours différents ; il retourne alors dans les exercices de vitesse, d'ici là il en est retiré.`),
    caseVoix, etape, zone, suivi);

  const majSuivi = () => {
    const memo = memoTables();
    const liste = produitsARetenir(statsTables(), memo);
    remplir(suivi, liste.map((c) => h('span', { class: 'pastille-table', title: `${(memo[c]?.jours ?? []).length} jour(s) réussi(s) à froid sur ${MEMO.jours}` },
      `${fois(c)} `, '●'.repeat((memo[c]?.jours ?? []).length) + '○'.repeat(Math.max(0, MEMO.jours - (memo[c]?.jours ?? []).length)))));
  };

  /**
   * Une question : énoncé, saisie validée dès que le bon nombre de chiffres est tapé, et
   * « Je ne sais pas ». Résout { juste, aide, reponse }.
   */
  function poser(q, { visible = false, consigne = null, aide = true } = {}) {
    return new Promise((ok) => {
      const saisie = h('input', { type: 'text', inputmode: 'numeric', class: 'saisie-nombre', autocomplete: 'off', 'aria-label': 'Produit' });
      let fait = false;
      const finir = (r) => { if (fait) return; fait = true; saisie.disabled = true; ok(r); };
      const valider = () => { const v = Number(saisie.value.replace(/\D/g, '')); finir({ juste: v === q.resultat, aide: false, reponse: v }); };
      saisie.addEventListener('input', () => { if (saisie.value.replace(/\D/g, '').length >= String(q.resultat).length) valider(); });
      saisie.addEventListener('keydown', (e) => {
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

  /** Présenter le produit : visible, à recopier. */
  async function presenter(cle) {
    const q = question(cle);
    dire(q.a, q.b);
    for (;;) {
      const r = await poser(q, { visible: true, consigne: 'Lisez le produit et son repère, dites-le, puis recopiez-le.', aide: false });
      if (fini) return;
      if (r.juste) return;
      await montrer(`Recopiez exactement : ${q.resultat}.`, 'retour erreur', 900);
    }
  }

  /** Une question de rappel (le produit caché). Faux ou « Je ne sais pas » : la réponse, puis on la recopie. */
  async function rappel(cle, consigne) {
    const q = question(cle);
    const r = await poser(q, { consigne });
    if (fini) return false;
    questions += 1;
    if (r.juste) {
      justes += 1;
      dire(q.a, q.b);
      await montrer(`✓ ${q.a} × ${q.b} = ${q.resultat}`, 'retour ok', 650);
      return true;
    }
    await montrer(r.aide ? `${q.a} × ${q.b} = ${q.resultat}` : `✗ ${q.a} × ${q.b} = ${q.resultat}${Number.isFinite(r.reponse) ? ` (et non ${r.reponse})` : ''}`, 'retour erreur', 700);
    return false;
  }

  async function lancer() {
    majSuivi();
    const stats = statsTables();
    const prog = programmeDuJour(stats, memoTables(), date);
    if (!prog.tous.length) {
      remplir(zone, h('p', {}, 'Aucun produit à retenir : ils sont tous en mémoire. Ici reviendront ceux qui seraient faux deux fois sur six essais.'));
      return;
    }
    // 1. Contrôles à froid : les produits travaillés un autre jour.
    for (const [k, cle] of prog.controles.entries()) {
      if (fini) return;
      etape.textContent = `Contrôle à froid ${k + 1} sur ${prog.controles.length} : du premier coup, sans repère.`;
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
        await montrer(`${fois(cle)} = ${q.resultat}. On le reprend aujourd'hui.`, 'retour erreur', 1100);
      }
    }
    // 2. Apprendre : 3 produits au plus.
    const apprendre = programmeDuJour(statsTables(), memoTables(), date).apprendre;
    const exclus = new Set(produitsARetenir(statsTables(), memoTables()));
    const surs = produitsSurs(statsTables(), exclus);
    for (const [k, cle] of apprendre.entries()) {
      if (fini) return;
      const titre = `Produit ${k + 1} sur ${apprendre.length} : ${fois(cle)}`;
      etape.textContent = `${titre} · le voir`;
      await presenter(cle);
      // Caché : à retrouver, jusqu'à ce qu'il vienne.
      etape.textContent = `${titre} · le retrouver`;
      while (!fini && !(await rappel(cle, 'Caché : retrouvez-le.'))) await presenter(cle);
      // Répétition progressive : il revient au milieu de produits sûrs, de plus en plus espacé.
      const suite = suiteProgressive(cle, surs, voisins(cle));
      const paliers = suite.filter((c) => c === cle).length;
      let palier = 0;
      for (let i = 0; i < suite.length && !fini; i++) {
        const c = suite[i];
        if (c === cle) palier += 1;
        etape.textContent = `${titre} · répétition ${palier} sur ${paliers} : il revient entre des produits que vous savez`;
        const ok = await rappel(c, null);
        if (!ok && c === cle) {
          // Raté : on le revoit, puis on reprend ce palier depuis le début.
          await presenter(cle);
          i = suite.lastIndexOf(cle, i) - 1;
          palier -= 1;
        }
      }
      if (fini) return;
      const m = memoTables()[cle] ?? {};
      await noterMemo(cle, { ...m, debut: m.debut ?? date, vu: date, jours: m.jours ?? [] });
      majSuivi();
    }
    await terminer(prog, apprendre);
  }

  async function terminer(prog, apprendre) {
    if (fini) return;
    fini = true;
    taire();
    await enregistrerSession({ module: 'drills', mode: 'tables-retenir', total: questions, justes, dureeMs: performance.now() - debut });
    etape.textContent = '';
    const reste = produitsARetenir(statsTables(), memoTables());
    remplir(zone,
      h('div', { class: 'grand' }, 'Terminé'),
      h('p', {}, prog.controles.length ? `${prog.controles.length} contrôle${prog.controles.length > 1 ? 's' : ''} à froid. ` : '',
        apprendre.length ? `Travaillé${apprendre.length > 1 ? 's' : ''} aujourd'hui : ${apprendre.map(fois).join(', ')}.` : 'Rien de nouveau à apprendre aujourd\'hui.'),
      reste.length ? h('p', {}, `Demain : une question à froid pour chacun${reste.length > apprendre.length ? ', et les suivants à apprendre' : ''}. Restent à retenir : ${reste.map(fois).join(', ')}.`)
        : h('p', { class: 'retour ok' }, 'Tous vos produits sont retenus : ils retournent dans les exercices de vitesse.'),
      h('div', { class: 'ligne' }, h('button', { class: 'btn principal', onclick: () => o.retour() }, 'Retour aux tables')));
    o.surFin?.();
  }

  lancer();
  return () => { fini = true; taire(); };
}
