/**
 * 0.49 : erreurs de LECTURE du résultat. Le soroban montre le bon nombre, mais l'élève tape autre chose
 * en allant vite : deux chiffres voisins inversés, un zéro sauté ou ajouté. Aucun geste n'explique ces
 * écarts : la colonne n'accuse alors aucun geste (ni erreur probable), et l'erreur compte comme une
 * erreur de lecture. L'élève peut aussi le dire lui-même (« Mon soroban était juste », touche L) ; une
 * céleste mal lue (5 pour 0) ressemble à un petit ami raté : seul l'élève peut le dire.
 * Fonctions pures.
 */

/** Type d'erreur de lecture que montre l'écart, ou null. */
export function erreurLecture(attendu, reponse) {
  if (!Number.isInteger(attendu) || !Number.isInteger(reponse) || attendu === reponse || attendu < 0 || reponse < 0) return null;
  const a = String(attendu);
  const r = String(reponse);
  if (a.length === r.length) {
    const diff = [...a].map((c, i) => (c === r[i] ? -1 : i)).filter((i) => i >= 0);
    if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === r[diff[1]] && a[diff[1]] === r[diff[0]]) return 'inversion';
    return null;
  }
  // Un zéro sauté (attendu plus long d'un 0) ou ajouté.
  const [long, court] = a.length > r.length ? [a, r] : [r, a];
  if (long.length !== court.length + 1) return null;
  for (let i = 0; i < long.length; i++) if (long[i] === '0' && long.slice(0, i) + long.slice(i + 1) === court) return a.length > r.length ? 'zero-saute' : 'zero-ajoute';
  return null;
}

export const NOMS_LECTURE = {
  inversion: 'deux chiffres voisins inversés',
  'zero-saute': 'un zéro sauté',
  'zero-ajoute': 'un zéro en trop',
  eleve: 'résultat mal lu sur le soroban',
};

/** Erreurs de lecture des `jours` derniers jours : { total, parType }. */
export function lectureRecente(liste = [], date, jours = 14) {
  const [a, m, j] = date.split('-').map(Number);
  const d = new Date(a, m - 1, j - jours, 12);
  const p = (x) => String(x).padStart(2, '0');
  const depuis = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const recentes = liste.filter((x) => x.date > depuis);
  const parType = {};
  for (const x of recentes) parType[x.type] = (parType[x.type] ?? 0) + 1;
  return { total: recentes.length, parType };
}
