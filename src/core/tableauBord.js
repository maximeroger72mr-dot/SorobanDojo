/**
 * 0.56 (audit visuel) : le tableau de bord de l'accueil, en données (fonctions pures).
 *  - vitesseHebdo : la vitesse des colonnes semaine par semaine, AU MÊME FORMAT (lignes × chiffres) :
 *    le CPM brut dépend du format, mélanger les formats donnerait des creux trompeurs. On prend le
 *    format le plus pratiqué sur la période, et la médiane de ses temps par chiffre chaque semaine
 *    (les temps des gestes, tous gestes confondus : motifs[].semF).
 */

/** Lundi (AAAA-MM-JJ) de la semaine d'une date. */
function lundi(date) {
  const t = new Date(`${date}T12:00`);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
const mediane = (xs) => { const t = [...xs].sort((a, b) => a - b); return t.length ? (t.length % 2 ? t[(t.length - 1) / 2] : (t[t.length / 2 - 1] + t[t.length / 2]) / 2) : null; };

/** Temps retenus : au moins 3 par geste et par semaine, 5 par semaine en tout. */
export const TEMPS_MIN_GESTE = 3;
export const TEMPS_MIN_SEMAINE = 5;

/**
 * Les gestes changent d'une semaine à l'autre (des grands amis arrivent, plus lents) : comparer des
 * médianes brutes ferait croire à un recul. On compare donc chaque geste À LUI-MÊME : pour chaque
 * semaine, la médiane des rapports « temps du geste cette semaine / son temps habituel », appliquée au
 * temps habituel de tout le format.
 * @returns {{ format: string, lignes: number, chiffres: number, points: Array<{ semaine: string, cpm: number, n: number }> } | null}
 *   null : moins de 2 semaines mesurables au même format.
 */
export function vitesseHebdo(d, date, semaines = 8) {
  const fin = new Date(`${lundi(date)}T12:00`).getTime();
  const debut = fin - (semaines - 1) * 7 * 86400000;
  const parFormat = {}; // format -> geste -> semaine -> temps
  for (const [cle, f] of Object.entries(d.motifs ?? {})) {
    for (const [format, sem] of Object.entries(f.semF ?? {})) {
      for (const [k, ts] of Object.entries(sem)) {
        const t = new Date(`${k}T12:00`).getTime();
        const bons = ts.filter((x) => x > 0);
        if (t < debut || t > fin || bons.length < TEMPS_MIN_GESTE) continue;
        (((parFormat[format] ??= {})[cle] ??= {})[k] = bons);
      }
    }
  }
  const candidats = Object.entries(parFormat).map(([format, gestes]) => {
    const tous = Object.values(gestes).flatMap((sem) => Object.values(sem).flat());
    const habituel = mediane(tous);
    const refs = Object.fromEntries(Object.entries(gestes).map(([g, sem]) => [g, mediane(Object.values(sem).map(mediane))]));
    const parSemaine = {};
    for (const [g, sem] of Object.entries(gestes)) {
      for (const [k, ts] of Object.entries(sem)) {
        const x = (parSemaine[k] ??= { rapports: [], n: 0 });
        x.rapports.push(mediane(ts) / refs[g]);
        x.n += ts.length;
      }
    }
    const points = Object.entries(parSemaine).filter(([, x]) => x.n >= TEMPS_MIN_SEMAINE).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([semaine, x]) => ({ semaine, cpm: Math.round(60 / (habituel * mediane(x.rapports))), n: x.n }));
    return { format, points };
  }).filter((c) => c.points.length >= 2);
  if (!candidats.length) return null;
  // Le format suivi le plus de semaines (à égalité, le plus de mesures).
  const total = (c) => c.points.reduce((t, p) => t + p.n, 0);
  const c = candidats.sort((a, b) => b.points.length - a.points.length || total(b) - total(a))[0];
  const [lignes, chiffres] = c.format.split('x').map(Number);
  return { format: c.format, lignes, chiffres, points: c.points };
}
