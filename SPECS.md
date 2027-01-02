# SPECS — Soroban : cahier des charges et historique raisonné

**À lire d'abord (état au 0.66.0).** Ce document est né de l'audit 0.21.3 (sections 1 à 7 et annexes :
commit `13b1585`, 105 tests à l'époque). Ces sections sont gardées comme HISTORIQUE : plusieurs de leurs
constats sont résolus ou dépassés. L'état actuel est dans les entrées de version (fin du document) et dans
le tableau ci-dessous. Au 0.66.0 : 450 tests (+ 23 de masse), ESLint en CI (identifiants non définis, code mort), une simulation
d'élèves fidèle à l'écran (9 parcours) et deux robots des écrans. Un second audit indépendant (0.47.0) a
été traité en 0.48 : voir la section de version.

| Point de l'audit 0.21.3 | Statut au 0.47 |
|---|---|
| Conformité des épreuves « 5/10 » | Dépassé. Grille Nisshō conforme au règlement (shuzan.jp) et aux sujets modèles officiels (1er kyū, 準1, 3e, 6e, 9-10e kyū), recoupés en 0.47 : lignes, chiffres, nombres de problèmes, durées, seuils, places des problèmes mêlés. |
| X-1 à X-7 (écarts de format) | Résolus (0.24 à 0.36). Le tableau 5.1 est historique. |
| E-2 « opérandes sans zéro final (< 1 %) » | Abandonné en 0.36, à raison : les sujets modèles en ont 5 à 10 % (× : 2 facteurs sur 40 au 1er kyū, 4 sur 40 au 6e ; ÷ : quotients finissant par 0 au 6e). Le générateur (tirage uniforme) donne 5 à 10 %. `facteurExamen` et `serieMuldiv` n'existent pas, c'est voulu. |
| Décimaux du 1er au 3e kyū | 0.47 : exactement la moitié des × et des ÷, 5 par groupe de 10, jamais aux deux premières places, au moins un opérande à virgule ; les divisions entières tombent juste (sujets modèles). 0.50 : les divisions à virgule tiennent le compte 法商合わせて des sujets modèles (chiffres écrits du diviseur et du quotient, sans le « 0, » de tête ; 100 % au lieu de 15 %). |
| Résultat négatif (補数) aux 準2 et 準1 | Conforme : les sujets modèles officiels du 準1 et du 準2 (shuzan.jp, mihon) ont un résultat négatif au problème 9 (relu en 0.50 ; l'audit 0.47 en doutait). |
| Dan Nisshō | 0.48 : 準 seulement jusqu'au 3e dan (shuzan.jp/kentei/dani) ; 準四段 à 準六段 retirés. Le barème Zenkoren, fourni par l'élève, n'a pas pu être recoupé (site injoignable) : inchangé. |
| D-4 « une planche se reconstruit à l'identique par sa graine » | 0.49 : tout le hasard passe par `hasard.alea` (aucun `Math.random` ailleurs, un test le vérifie) ; `avecGraine` ne remplace plus `Math.random` pour tout le programme. Les sorties à graine fixe de 196 générateurs sont restées identiques au bit près. Le rejeu d'une planche par sa graine reste possible, pas encore proposé à l'élève. |
| Notation globale de la section 1 | Historique (0.21.3). |

Conventions de ce document :

- **[MESURÉ]** : chiffre obtenu en exécutant le code du dépôt (banc décrit en annexe A).
- **[LU]** : constaté dans le code source.
- **[SOURCE]** : règle d'examen recoupée par recherche web (pages officielles non ouvertes directement, voir annexe B).
- **[À VÉRIFIER]** : hypothèse à confirmer avant d'implémenter.

Contraintes non négociables :

1. Le soroban physique est le support **exclusif**. Le soroban à l'écran ne sert qu'à montrer. Pas de glisser de boules, pas de physique.
2. Le code reste en JavaScript (modules ES, JSDoc, `node --test`). Les types ci-dessous sont écrits en notation TypeScript pour la précision ; ils se traduisent en JSDoc, sans migration.
3. `Soroban.html` est généré (`npm run html`) et publié par la CI dans la release ; il n'est plus dans le dépôt (0.42). On ne le modifie jamais à la main.
4. Référentiel d'examen : Chambre de commerce et d'industrie du Japon (1er au 3e kyū) et Ligue japonaise du soroban, 日本珠算連盟 (4e au 10e kyū).

---

# 1. SYNTHÈSE EXÉCUTIVE & NOTATION

| Axe | Note | Commentaire |
|---|---|---|
| Moteur de gestes et modèle | 9/10 | État logique séparé du rendu, simulateur de gestes testé |
| Pédagogie du parcours | 8,5/10 | Progression fine, révision espacée, maîtrise « juste ET rapide » |
| Planches d'entraînement | 7,5/10 | Très bonnes sur un geste ; faiblesses sur les planches mélangées courtes |
| Conformité des épreuves officielles | 5/10 | Plusieurs écarts de format avec le référentiel choisi |
| Boucle de remédiation après planche | 6/10 | Diagnostic présent, mais rien n'enchaîne sur une reprise ciblée |
| Lisibilité de l'offre (≈ 40 activités) | 6,5/10 | Le « prof » compense ; l'entraînement libre reste touffu |
| **Global** | **7,5/10** | |

## Forces à préserver

- Classement de chaque opération en **motifs** (`+4:petit`, `-8:mixte`, `cascade+`) par simulation réelle, pas par règle approchée.
- Planches « un geste » construites par **rôles** (geste, piège, famille, direct) : c'est la meilleure idée du projet, elle force à regarder la tige avant d'agir.
- Diagnostic prudent : un geste n'est mis en cause que si l'écart le prouve.
- Charge très stable d'une planche à l'autre **[MESURÉ]** : coefficient de variation de 1,6 à 5,6 % par feuille.
- Génération rapide **[MESURÉ]** : 15 à 130 ms par planche. Aucun chantier de performance n'est justifié.

## Faiblesses bloquantes

1. **Épreuves officielles non conformes** au référentiel retenu (détail en section 5) : longueur des lignes du mitorizan, nombre de chiffres en × et ÷, type d'arrondi, problème à résultat négatif.
2. **Planches mélangées courtes incomplètes [MESURÉ]** : sur « tout mélangé », 2 chiffres × 5 lignes × 10 colonnes, la couverture moyenne est de 84 % des gestes. `+1 grand ami` manque dans 69 % des planches, `−1 grand ami` dans 63 %, `+2 grand ami` dans 57 %, l'emprunt en cascade dans 48 %.
3. **Planches non reproductibles [LU]** : pas de graine, sauf pour le défi de la semaine. Impossible de rejouer une planche ratée ou de comparer deux temps sur la même.
4. **Repli brutal [LU]** : dans `modules/planches.js`, si une seule colonne « geste » échoue après 5 essais, toute la planche bascule en « planche classique ». Taux d'échec par colonne **[MESURÉ]** : 2,1 %.
5. **Opérandes de × et ÷ trop faciles [MESURÉ]** : 11 à 15 % des problèmes d'examen ont un facteur qui finit par 0.

## Rectificatif par rapport à mon premier avis

J'avais avancé que le tirage uniforme des épreuves faisait varier la difficulté d'un sujet à l'autre. La mesure ne le confirme pas au niveau de la feuille (variation de 2 à 6 %). Le vrai problème des épreuves est la conformité du format, pas la variance.

## Trois chantiers prioritaires

1. **Conformité des épreuves** (tickets E-1 à E-4).
2. **Planificateur de planche** : quotas de gestes, graine, charge affichée (tickets P-1 à P-6).
3. **Boucle de remédiation** : reprise des colonnes fausses, puis planche ciblée (tickets R-1 à R-3).

---

# 2. BENCHMARK CONCURRENTIEL — Kani Math

Limite : le site `kani-math.com` n'est pas joignable depuis la session d'audit. Ce qui suit vient des extraits de moteur de recherche et reste **[À VÉRIFIER]** en ouvrant le site.

| Fonction annoncée par Kani Math | État dans Soroban | Action |
|---|---|---|
| Outils gratuits dans le navigateur, sans compte | Équivalent (`Soroban.html`) | — |
| Boulier virtuel jusqu'à 15 tiges | 13 tiges, démonstration seulement | Ne pas suivre (support physique exclusif) |
| 22 pages d'exercices par niveau, sprints chronométrés | Parcours + défis chrono | — |
| Générateur de fiches PDF (chiffres, lignes, opérations, nombre, corrigé) | Impression avec corrigé séparé | Égaler : en-tête d'examen, graine imprimée (P-2, E-4) |
| Flash anzan « par règle de boulier », vitesse, chiffres, nombre, voix | Anzan par geste, dictée séparée | Égaler : voix dans le flash (A-2) |
| Examens blancs de l'**anzan kentei** (暗算検定), 10e au 5e kyū gratuits | **Absent** | Rattraper (A-3) |
| Examen flash anzan par paliers, du 20e kyū au 20e dan | Paliers d'image et de vitesse, non gradés | Optionnel (A-4) |
| Niveaux supérieurs réservés à l'application payante | Tout gratuit, hors ligne | Avantage à conserver |

## Où Soroban surclasse déjà

- Pédagogie **au geste** avec piège et famille : rien d'équivalent n'apparaît dans les extraits.
- Diagnostic de l'erreur à partir du résultat, révision espacée, niveaux de maîtrise chronométrés.
- Public adulte francophone, soroban réel en main, aucune donnée envoyée.

## Où Soroban est en retard

- Pas d'épreuve d'anzan gradée.
- Pas de planche partageable (un code ou une graine suffirait).
- Épreuves de kyū moins fidèles au format officiel qu'un site qui s'en réclame.

---

# 3. ARCHITECTURE TECHNIQUE & MACHINES À ÉTATS

## 3.1 Existant à conserver tel quel [LU]

| Couche | Fichiers | Rôle |
|---|---|---|
| État logique | `core/soroban.js` | `tiges[] = { celeste: boolean, terrestres: 0..4 }`, valeur dérivée |
| Méthode | `core/gestes.js`, `core/motifs.js` | Décompose `± n` en mouvements et en motifs |
| Génération | `core/generateur.js`, `core/colonneGeste.js`, `core/epreuves.js`, `core/multiplication.js` | Colonnes, planches, sujets |
| Rendu | `ui/sorobanVue.js` | SVG, abonné à l'état, `transform` CSS |
| Écrans | `modules/*.js` | `{ id, titre, monter(conteneur, app) }` |

L'état et le rendu sont bien séparés. Il n'y a rien à refondre.

## 3.2 Décisions d'architecture

| N° | Décision | Raison |
|---|---|---|
| D-1 | Pas de glisser, pas de `pointermove` sur les boules | Support physique exclusif ; le clic suffit pour les démonstrations |
| D-2 | Remise à zéro : `soroban.definirValeur(0)` puis une seule transition CSS de 150 ms, coupée si `prefers-reduced-motion` | Suffisant pour un outil de démonstration |
| D-3 | Le hasard passe par un générateur injecté, plus par `Math.random` global | Reproductibilité et tests statistiques |
| D-4 | Toute planche est décrite par `(spec, graine)` et se reconstruit à l'identique | Rejouer, partager, imprimer avec corrigé cohérent |
| D-5 | Pas de migration TypeScript, pas de dépendance d'exécution | Fichier unique hors ligne |

## 3.3 Hasard reproductible (D-3)

Aujourd'hui `core/hasard.js` remplace temporairement `Math.random` (`avecGraine`). C'est acceptable en transition, fragile à terme (tout appel asynchrone pendant la génération casserait la reproductibilité).

```ts
// core/hasard.js
export type Rng = () => number;                 // dans [0, 1)
export function creerRng(graine: number): Rng;  // mulberry32, déjà présent
export function graineAleatoire(): number;      // entier 32 bits, via crypto.getRandomValues
export function codeDepuisGraine(g: number): string; // 6 caractères, base 32 sans 0/O/1/I
export function graineDepuisCode(code: string): number | null;

// core/aleatoire.js : même API, plus un rng optionnel en dernier argument
export function entier(min: number, max: number, rng?: Rng): number;
export function choisir<T>(liste: T[], rng?: Rng): T;
export function melanger<T>(liste: T[], rng?: Rng): T[];
export function tirerPondere<K extends string>(cles: K[], poids: Record<K, number>, rng?: Rng): K;
```

Étape 1 (P-1) : la planche s'exécute sous `avecGraine(graine, …)`. Étape 2 (P-6, facultative) : passage du `rng` en paramètre dans `generateur.js` et `colonneGeste.js`, suppression des `Math.random` de `src/core` (25 appels recensés hors `curriculum.js`).

## 3.4 Modèle de données des planches

```ts
type CleMotif = string;                 // '+4:petit', '-8:mixte', 'cascade+'
type Regle = 'direct' | 'petit' | 'grand' | 'mixte' | 'cascade';

interface Ligne { op: '+' | '-'; n: number }

interface Colonne {
  type: 'addsub';
  lignes: Ligne[];                      // la 1re est le nombre posé
  resultat: number;
  motifs: CleMotif[];
  motifsLignes: CleMotif[][];
  roles?: ('G' | 'P' | 'F' | 'D')[];    // planches « un geste »
  cout: number;                         // NOUVEAU, voir 4.2
  assoupli?: boolean;
}

interface SpecPlanche {
  version: 1;
  genre: 'geste' | 'melange' | 'examen';
  chiffres: number;                     // 1..6 ; ou [min, max]
  lignes: number;
  colonnes: number;
  cibles: CleMotif[];
  autorises: CleMotif[] | null;         // null = tout
  mode?: 'seul' | 'famille';
  zeros?: boolean;
  profil?: 'plat' | 'rampe';            // NOUVEAU, voir 4.4
}

interface Planche {
  spec: SpecPlanche;
  graine: number;
  code: string;                         // affiché et imprimé
  colonnes: Colonne[];
  bilan: BilanPlanche;                  // NOUVEAU, voir 4.3
}

interface BilanPlanche {
  occurrences: Record<CleMotif, number>;
  couverture: number;                   // part des cibles vues au moins quotaMin fois
  coutTotal: number;
  coutParColonne: { min: number; max: number; moyenne: number };
  replis: string[];                     // messages de repli, vide si aucun
}
```

## 3.5 Machine à états d'une feuille

```
PRETE ──(1re frappe ou « Commencer »)──▶ EN_COURS
EN_COURS ──(Entrée sur la dernière case | temps écoulé | « Corriger »)──▶ CORRIGEE
CORRIGEE ──(« Reprendre les fausses »)──▶ REPRISE ──(toutes justes ou abandon)──▶ BILAN
CORRIGEE ──(aucune fausse)──▶ BILAN
BILAN ──(« Rejouer cette planche » : même graine)──▶ PRETE
BILAN ──(« Nouvelle planche » : nouvelle graine)──▶ PRETE
```

Règles :

- Le chrono démarre à l'entrée dans `EN_COURS` et s'arrête à `CORRIGEE`. La reprise a son propre chrono, non compté dans le record.
- Seule la première passe alimente les statistiques de maîtrise. La reprise alimente seulement le compteur « corrigée du premier coup ».
- Clavier déjà en place **[LU]** : Entrée passe à la case suivante, puis corrige sur la dernière. À ajouter : flèches haut et bas entre cases, `Échap` ne quitte jamais sans confirmation.
- Pavé numérique : les chiffres, la virgule et `Entrée` du pavé doivent fonctionner dans toutes les cases (test manuel exigé sur Windows, où le séparateur du pavé envoie `.`). `core/nombres.js` accepte déjà virgule et point.

## 3.6 Minuterie du flash anzan

État **[LU]** : `setTimeout` avec affichage sur 85 % de la durée et blanc sur 15 % ; durées de 3 s à 0,3 s. À 0,3 s, une dérive de 16 ms représente 5 %.

Spécification (A-1) :

```ts
// ui/cadence.js
/** Appelle surTic(i) à des instants calés sur l'horloge, sans dérive cumulée. */
export function cadencer(opts: {
  periodeMs: number;        // 200..3000
  nombre: number;
  partVisible: number;      // 0.85
  surAfficher(i: number): void;
  surMasquer(i: number): void;
  signal?: AbortSignal;
}): Promise<{ ecartMaxMs: number }>;
```

- Calcul des échéances à partir de `performance.now()` au départ (échéance `i = t0 + i × période`), boucle `requestAnimationFrame`. Jamais de `setTimeout` enchaînés.
- Plancher à 200 ms. Le prompt initial demandait 50 ms : c'est trois images d'écran, illisible, et sans intérêt pour un adulte débutant.
- `ecartMaxMs` est journalisé ; au-delà de 25 ms, la série est marquée « non chronométrée » et ne compte pas pour un succès.

---

# 4. SPÉCIFICATIONS ALGORITHMIQUES

## 4.1 Planificateur de planche (remplace le tirage colonne par colonne)

Problème : chaque colonne équilibre ses gestes localement, personne ne regarde la planche entière. D'où les gestes rares absents (faiblesse n° 2).

Principe : **budgéter avant de tirer**. On fixe pour la planche un quota par geste, on le répartit entre colonnes, puis chaque colonne reçoit des poids qui reflètent ce qui lui reste à fournir.

```ts
// core/planche.js (nouveau)

export function quotas(spec: SpecPlanche, poidsEleve: Record<CleMotif, number>): Record<CleMotif, number> {
  // Opérations-chiffres disponibles : colonnes × (lignes − 1) × chiffres.
  // Part visée pour les cibles : 45 % (le reste revient aux gestes directs, inévitables).
  const capacite = spec.colonnes * (spec.lignes - 1) * chiffresMoyens(spec) * 0.45;
  // Plancher : chaque cible réalisable au moins 2 fois (1 fois si capacite < 2 × nbCibles).
  // Surplus : réparti au prorata de poidsEleve (dette d'erreurs, lenteur), plafonné à 4 × le plancher.
}

export function repartir(q: Record<CleMotif, number>, colonnes: number, rng: Rng): Record<CleMotif, number>[];
// Tourniquet mélangé : un même geste ne tombe pas deux fois de suite dans la même colonne
// tant que d'autres colonnes n'en ont pas reçu.

export function genererPlanche(spec: SpecPlanche, graine: number, eleve?: ProfilEleve): Planche {
  // 1. q = quotas(spec, poids) ; plan = repartir(q, spec.colonnes, rng)
  // 2. Pour chaque colonne k :
  //      poids_k[c] = 6 si plan[k][c] > 0, sinon 0.3     (cibles « dues » très favorisées)
  //      col = genererColonneVariee({ ...spec, poids: poids_k }, memoire)
  //      reste[c] -= occurrences réelles dans col
  // 3. Rattrapage : tant qu'un geste réalisable reste dû, régénérer la colonne la moins utile
  //    (celle dont le retrait coûte le moins de couverture), 3 passes au plus.
  // 4. Ordonner selon spec.profil (4.4) ; calculer le bilan (4.3).
}
```

Faisabilité : un geste est « réalisable » pour un format si `genererOperation` réussit avec ce geste seul comme cible. `cascade±` n'est pas réalisable à 1 chiffre : il sort des quotas et le repli est écrit dans `bilan.replis`.

Critères chiffrés (vérifiés par le banc, annexe A) :

| Format « tout mélangé » | Couverture actuelle | Cible |
|---|---|---|
| 2 chiffres × 5 lignes × 10 colonnes | 84 % en moyenne, minimum 72 % | ≥ 95 % en moyenne, minimum ≥ 89 % |
| 3 chiffres × 10 lignes × 10 colonnes | 99,5 % | 100 % |
| Tout format : geste réalisable absent | jusqu'à 69 % des planches | ≤ 5 % des planches |

Les planches « un geste » (`colonneGeste.js`) gardent leur construction par rôles. Seul change le repli : on régénère la colonne en échec (20 essais, puis mode sans piège) au lieu d'abandonner la planche.

## 4.2 Coût d'une colonne

Le dépôt possède déjà une pondération par famille (`core/drills.js`, `POIDS_GESTE`). On la réutilise.

```ts
// core/charge.js (nouveau)
export const POIDS_GESTE = { direct: 0.6, petit: 1, grand: 1.1, mixte: 1.4, cascade: 1.4 }; // déplacé depuis drills.js
export function coutColonne(lignes: Ligne[]): number {
  return occurrencesColonne(lignes).flat()
    .reduce((s, o) => s + POIDS_GESTE[analyserMotif(o.cle).regle], 0);
}
```

Usages :

- Affichage sur la planche : « charge 150 » avec repère par rapport à la moyenne du format.
- Temps cible d'une planche = `coutTotal × secondesParUnité(niveau)` au lieu d'un temps par chiffre. Calibrer `secondesParUnité` sur l'historique existant avant de remplacer quoi que ce soit **[À VÉRIFIER]**.
- Références mesurées, pour fixer des bornes de test : 15 par colonne (2 ch. × 5 l.), 44,5 (3 ch. × 10 l.), 67 (5 ch. × 10 l.).

## 4.3 Bilan de planche affiché à l'élève

Sous la planche, avant de commencer :

- gestes travaillés et nombre d'occurrences (les trois plus fréquents, « + n autres ») ;
- charge totale et temps cible aux trois niveaux ;
- code de la planche ;
- messages de repli éventuels, en clair.

## 4.4 Ordre des colonnes

- `plat` (défaut pour les planches « un geste ») : ordre du tirage.
- `rampe` (défaut pour les planches mélangées de 10 colonnes ou plus) : les 2 colonnes les moins coûteuses en tête (échauffement), les plus coûteuses aux positions 60 à 80 %, une colonne moyenne pour finir. Tri stable sur `cout`.

## 4.5 Variété : règles existantes et ajouts

Déjà en place **[LU]**, à conserver : pas de ligne répétée ni annulée, pas de ping-pong, au moins 3 valeurs par colonne, aucune valeur sur plus de la moitié des lignes, résultats et chiffres des unités variés sur la planche, formes de colonne uniques.

À ajouter dans `colonneValide` (mode strict) et à couvrir par test :

| Règle | Énoncé |
|---|---|
| V-1 | Aucun sous-total égal à 0 avant la dernière ligne |
| V-2 | Aucun sous-total « rond » (multiple de 10^chiffres) deux fois dans la colonne |
| V-3 | À 2 chiffres et plus : pas plus de 2 lignes de suite avec le même chiffre des unités |
| V-4 | À 3 chiffres et plus : pas de nombre à chiffres tous identiques (333) plus d'une fois par colonne |
| V-5 | Sur la planche : aucun premier nombre répété (déjà vrai pour « geste », à étendre) |

## 4.6 Opérandes de multiplication et de division

```ts
// core/multiplication.js
/** Facteur d'examen : pas de 0 final, pas de 1 en chiffre unique, au plus un 0 interne. */
export function facteurExamen(k: number, rng?: Rng): number;

/** Série équilibrée : sur n problèmes, chaque chiffre 2..9 apparaît comme multiplicateur
 *  à ±1 près ; les produits de table lents de l'élève sont sur-représentés (× 2, plafonné). */
export function serieMuldiv(spec: { type: 'mul' | 'div'; total: number; nb: number; maxDiviseur?: number },
                            statsTables?: StatsTables, rng?: Rng): Probleme[];
```

Critères : part des problèmes dont un opérande finit par 0 ≤ 1 % (actuel : 11 à 15 %) ; aucun doublon dans un sujet (déjà vrai).

## 4.7 Diagnostic des erreurs

Existant **[LU]** : ligne oubliée, comptée deux fois, signe inversé ; écart de 5 (boule céleste) ; écart de 1 (retenue ou emprunt) ; chiffres voisins inversés ; produit oublié, décalé, doublé ; quotient décalé ou ±1 ; virgule ; arrondi.

Ajouts, toujours avec la règle « on n'accuse que ce que le résultat prouve » :

```ts
type Cause =
  | { code: 'ligne-oubliee' | 'ligne-doublee' | 'signe'; ligne: number }
  | { code: 'celeste' | 'retenue'; rang: number; ligne?: number; motifs?: CleMotif[] }
  | { code: 'lecture-tige'; ligne: number; rang: number }      // NOUVEAU
  | { code: 'decalage-colonne'; ligne: number; sens: 'gauche' | 'droite' } // NOUVEAU
  | { code: 'deux-tiges'; rangs: [number, number] }            // NOUVEAU
  | { code: 'recopie' }                                        // chiffres voisins inversés
  | { code: 'inexpliquee' };

export function diagnostiquerColonne(ex: Colonne, reponse: number): Cause[]; // triées par vraisemblance
```

| Code | Détection | Message |
|---|---|---|
| `lecture-tige` | Il existe une ligne et un rang tels que remplacer UN chiffre de cette ligne par un autre explique exactement l'écart, et cette ligne est la seule dans ce cas | « Ligne 4 : avez-vous lu 478 au lieu de 498 ? » |
| `decalage-colonne` | Écart = 9 × ligne ou −0,9 × ligne (ligne posée une tige trop à gauche ou à droite), ligne unique | « Ligne 3 posée une tige trop à gauche » |
| `deux-tiges` | Écart = a × 10^i + b × 10^j avec a, b dans {±1, ±5} | « Deux tiges fausses : centaines et unités » ; aucun geste accusé |

Le format texte actuel est conservé par une fonction `libelleCause(cause)` ; les écrans ne changent pas.

## 4.8 Sélection adaptative

`poidsEquilibre` **[LU]** pondère selon le nombre d'essais et double le poids des gestes en dette. Deux ajouts :

- **Lenteur** : un geste dont le temps médian dépasse le seuil de son niveau reçoit × 1,5 (hors planches « points faibles », qui le font déjà).
- **Ancienneté** : un geste non vu depuis plus de 14 jours reçoit × 1,5. Champ `dernierEssai` à ajouter à la fiche du motif, avec migration de sauvegarde (version + 1) et test dans `tests/sauvegarde.test.js`.

---

# 5. MATRICE PÉDAGOGIQUE OFFICIELLE 10e ➔ 1er KYŪ

## 5.1 Format des épreuves : référentiel et écarts

Durée et barème : une seule durée pour les trois parties, aucun point négatif. Le prompt initial parlait de « 10 minutes » et de « pénalités » : c'est faux pour ce référentiel.

| Kyū | Organisme | Durée | Mitorizan (10 problèmes) | Multiplication | Division | Réussite |
|---|---|---|---|---|---|---|
| 1er | JCCI | 30 min | 10 lignes, **10 chiffres par ligne** (100 chiffres) ; **1 résultat négatif** en 2e moitié | 20 pb, 11 chiffres au total | 20 pb, 10 chiffres | 240/300 |
| 2e | JCCI | 30 min | 10 lignes, **8 chiffres** (80) ; résultat négatif possible | 20 pb, 9 chiffres | 20 pb, **8** | 240/300 |
| 3e | JCCI | 30 min | 10 lignes, **6 chiffres** (60) ; aucun négatif | 20 pb, **7** | 20 pb, **6** | 240/300 |
| 4e | Ligue | 30 min | 10 lignes, 50 chiffres au total | 20 pb, 7 | 20 pb, **6** | 210/300 |
| 5e | Ligue | 30 min | 10 lignes, 40 chiffres au total | 20 pb, 6 | 20 pb, **5** | 210/300 |
| 6e | Ligue | 30 min | 10 problèmes, 3 chiffres | 20 pb [À VÉRIFIER] | 20 pb, **4** | 210/300 [À VÉRIFIER] |
| 7e, 8e | Ligue | 20 min | 10 problèmes | 10 problèmes | 10 problèmes | [À VÉRIFIER] |
| 9e, 10e | Ligue | 20 min | 10 problèmes | 10 problèmes | **aucune** [À VÉRIFIER] | [À VÉRIFIER] |

En gras : valeurs qui diffèrent de `core/epreuves.js`. Tout est **[SOURCE]** sauf mention contraire.

Arrondis du 1er au 3e kyū **[SOURCE]** : en × comme en ÷, les 10 premiers problèmes sont des nombres sans unité, arrondis **à la 3e décimale** ; les 10 suivants sont des montants en yens, arrondis **à l'unité**.

Écarts constatés dans le code **[LU]** :

| N° | Code actuel | Référentiel |
|---|---|---|
| X-1 | Mitorizan 1er kyū : lignes de 8 à 10 chiffres ; 2e : 7 à 8 ; 3e : 6 à 7 | Longueur fixe : 10, 8, 6 |
| X-2 | Division 2e kyū : 9 chiffres ; 3e : 8 ; 4e : 7 ; 5e : 6 ; 6e : 5 | 8, 6, 6, 5, 4 |
| X-3 | Multiplication 3e kyū : 8 chiffres | 7 |
| X-4 | Seconde moitié des × et ÷ en décimaux, arrondie au millième (dix-millième en ÷ au 1er kyū) | Première moitié au millième, seconde moitié à l'unité |
| X-5 | Aucun résultat négatif en examen ; la leçon `p8-n` est « facultative » | Exigé au 1er kyū, présent au 2e : la leçon devient prérequis de ces deux grades |
| X-6 | 9e kyū avec division | À confirmer sur la fiche officielle avant de toucher |
| X-7 | Seuils `0.7` et `0.8` | Corrects (210 et 240 sur 300) |

Règle de mise en œuvre : `GRADES` devient la seule source de vérité, chaque ligne porte un champ `source` (URL et date de consultation) et un champ `verifie: boolean`. L'écran Grades affiche « format indicatif » tant que `verifie` est faux.

## 5.2 Matrice grade ➔ compétences ➔ leçons

| Kyū | Opérations | Gestes et savoir-faire clés | Leçons du parcours | Critère de passage dans l'application |
|---|---|---|---|---|
| 20e à 11e prép. | Additions et soustractions, 1 à 3 chiffres | Directs, petits amis, grands amis, combinaisons, cascades | `p1` à `p5` | 20 colonnes, 70 %, temps fixe (existant) |
| 10e | Mitorizan 2 chiffres ; × 2 par 1 | Tous les gestes ± ; produit sur deux tiges (« 06 ») | `p5-5`, `p6-a` à `p6-1` | Épreuve ≥ 70 % |
| 9e | Idem, colonnes plus longues | Endurance sur 6 lignes | + `p7-0`, `p7-1` si division confirmée | Épreuve ≥ 70 % |
| 8e | × à 4 chiffres au total ; ÷ à 3 | Placement du premier produit et du quotient | `p6-2`, `p7-2` | Épreuve ≥ 70 % |
| 7e | Mitorizan 10 lignes ; ÷ à 4 | Division par 2 chiffres : estimer, corriger | `p6-3`, `p7-e` à `p7-4` | Épreuve ≥ 70 % |
| 6e | Mitorizan 3 chiffres × 10 lignes ; × 5 ; ÷ 4 | Lecture anticipée, zéros | `p8-t1`, `p6-4` | 210/300, gestes « confirmés » |
| 5e | Mitorizan 4 chiffres ; × 6 ; ÷ 5 | Zéros internes en × et ÷ | `p8-t2`, `p8-1`, `p8-2`, `p8-4`, `p8-6` | 210/300 |
| 4e | Mitorizan 5 chiffres ; × 7 ; ÷ 6 | Division par 3 chiffres | `p8-3`, `p8-5`, `p8-7` | 210/300 |
| 3e | Mitorizan 6 chiffres ; × 7 ; ÷ 6 ; décimaux | Point des unités, arrondi au millième et à l'unité | Palier décimaux complet | 240/300 |
| 2e | Mitorizan 8 chiffres ; × 9 ; ÷ 8 | Résultat négatif par le complément | + `p8-n` (obligatoire) | 240/300 |
| 1er | Mitorizan 10 chiffres ; × 11 ; ÷ 10 | Endurance, 1 négatif garanti | + nouvelles leçons 7 à 10 chiffres (C-2) | 240/300 |

Trou du parcours **[LU]** : les colonnes s'arrêtent à 6 chiffres (`p8-3`) alors que le 3e kyū en demande 6, le 2e 8 et le 1er 10. Il manque les marches 7-8 et 9-10 chiffres (ticket C-2).

## 5.3 Règles de doigté (méthode à deux doigts)

Le code les applique déjà **[LU]** (`core/gestes.js`). Formalisation pour les tests :

```ts
type Doigt = 'pouce' | 'index';
type Mouvement =
  | { perle: 'terrestre'; sens: 'monte' }     // vers la barre : +1
  | { perle: 'terrestre'; sens: 'descend' }   // −1
  | { perle: 'celeste'; sens: 'descend' }     // vers la barre : +5
  | { perle: 'celeste'; sens: 'monte' };      // −5

const DOIGT = (m: Mouvement): Doigt =>
  m.perle === 'terrestre' && m.sens === 'monte' ? 'pouce' : 'index';
```

| Règle | Énoncé |
|---|---|
| Y-1 | Le pouce ne fait que monter des terrestres |
| Y-2 | L'index descend les terrestres et manœuvre la céleste dans les deux sens |
| Y-3 | Pincée (+6 à +9 direct) : index sur la céleste et pouce sur les terrestres, en un seul temps |
| Y-4 | −6 à −9 direct : l'index relève la céleste et descend les terrestres d'un seul mouvement |
| Y-5 | Ordre de choix sur une tige : direct, puis petit ami, puis grand ami |
| Y-6 | Grand ami en addition : complément d'abord, retenue ensuite ; en soustraction : emprunt d'abord |
| Y-7 | Calcul de gauche à droite |

Vocabulaire : les termes *Torite*, *Ishikiri* et *Reiten* du prompt initial ne sont pas attestés ; ne pas les introduire dans l'interface. Le point des unités se dit 定位点 (*teiiten*).

---

# 6. EXPÉRIENCE DE L'APPRENANT

## 6.1 Les quatre modes demandés et l'existant

| Mode demandé | Existant | Verdict |
|---|---|---|
| Dojo Découverte | « Apprendre » : leçons, démonstrations, mini-tests (15 exercices, 13 justes) | Conserver |
| Atelier gestuel | « S'entraîner » : planches, marathon, lièvre, drills | Conserver, simplifier l'entrée (U-1) |
| Arène Anzan | Piste parallèle + entraînement libre | Compléter (A-1 à A-3) |
| Examen blanc | « Se mesurer » : passage de kyū, épreuves officielles | Mettre en conformité (E-1 à E-4) |

Le menu à 5 entrées et la séance du jour sont meilleurs que l'arborescence à 4 modes proposée : ne pas réorganiser.

## 6.2 Propositions pédagogiques

1. **Reprise des fausses** (R-1). Après correction, l'élève refait seulement les colonnes fausses, sans voir sa première réponse. C'est le gain d'apprentissage le plus rentable du document.
2. **Planche de remédiation en un clic** (R-2). Le bilan propose une planche de 5 colonnes sur les gestes mis en cause, à 1 chiffre de moins.
3. **Journal d'erreurs** (R-3). Les colonnes fausses reviennent en révision espacée (J+1, J+3, J+7), comme les leçons.
4. **Allure d'examen** (E-3). Pendant une épreuve, une barre discrète indique l'avance ou le retard sur le rythme nécessaire. Désactivable.
5. **Stratégie d'examen** (C-3). Une leçon courte : ordre des parties, quand sauter un problème, relire sa saisie. Rien de tel aujourd'hui.
6. **Double passe** (P-5). Option de planche : chaque colonne est calculée deux fois ; on ne saisit que si les deux résultats concordent. C'est la méthode de vérification enseignée en classe au Japon **[À VÉRIFIER]**, et elle réduit les erreurs de recopie.
7. **Entrée simplifiée dans l'entraînement** (U-1). Trois boutons en tête de « S'entraîner » : *Ce que le prof conseille*, *Un geste précis*, *Comme à l'examen*. Les cartes actuelles passent en dessous.

---

# 7. FEUILLE DE ROUTE D'IMPLÉMENTATION

Ordre conseillé : P-0, puis E-1 à E-2 (corrections de fond), puis P-1 à P-4, puis R-1 à R-2, puis le reste. Chaque ticket se termine par `npm test` au vert et `npm run html`.

## Lot P — Planches

### P-0 · Banc de qualité des planches
- **Objectif** : mesurer avant de modifier.
- **Fichiers** : `scripts/banc-planches.mjs` (nouveau), `package.json` (script `banc`).
- **DoD** :
  - reproduit les mesures de l'annexe A à ±2 points avec une graine fixe ;
  - sort un JSON : couverture, gestes absents, coût (moyenne, dispersion), répartition des chiffres, taux de repli, durée de génération ;
  - `npm run banc -- --seuils` échoue si un seuil de la section 4.1 ou 4.6 n'est pas tenu.

### P-1 · Graine et code de planche
- **Objectif** : toute planche se rejoue à l'identique.
- **Fichiers** : `core/hasard.js`, `modules/planches.js`, `ui/feuille.js`, `tests/planche.test.js` (nouveau).
- **DoD** :
  - même `(spec, graine)` ⇒ mêmes colonnes (test sur 50 graines) ;
  - code à 6 caractères affiché et imprimé ; champ « Rejouer un code » ;
  - boutons « Rejouer cette planche » et « Nouvelle planche » dans le bilan ;
  - le record n'est proposé que sur une planche jouée pour la première fois.

### P-2 · Planificateur par quotas
- **Objectif** : aucun geste réalisable absent d'une planche mélangée.
- **Fichiers** : `core/planche.js` (nouveau), `modules/planches.js`, `core/examen.js` (`sujetExamen`), `tests/planche.test.js`.
- **DoD** : seuils du tableau 4.1 tenus au banc ; durée de génération ≤ 250 ms par planche ; les 105 tests existants restent verts.

### P-3 · Coût, bilan et ordre des colonnes
- **Objectif** : rendre la charge visible et régulière.
- **Fichiers** : `core/charge.js` (nouveau), `core/drills.js` (import), `core/planche.js`, `ui/feuille.js`.
- **DoD** : `cout` présent sur chaque colonne ; bilan affiché avant le départ (4.3) ; profil `rampe` testé ; dispersion du coût total ≤ 5 % au banc pour tout format de 10 colonnes.

### P-4 · Repli par colonne et règles V-1 à V-5
- **Objectif** : supprimer le basculement en « planche classique » et les colonnes devinables.
- **Fichiers** : `modules/planches.js`, `core/colonneGeste.js`, `core/generateur.js`, `tests/generateur.test.js`.
- **DoD** : sur 1 000 planches « un geste » (tous gestes, 1 et 2 chiffres), 0 basculement complet ; un test par règle V ; tout repli figure dans `bilan.replis`.

### P-5 · Option « double passe »
- **Objectif** : entraîner la vérification.
- **Fichiers** : `ui/feuille.js`, `modules/planches.js`.
- **DoD** : case à cocher ; deux cases par colonne ; correction seulement si elles concordent ; temps par unité divisé par 2 pour les statistiques.

### P-6 · Générateur injecté (facultatif)
- **Objectif** : retirer `Math.random` de `src/core`.
- **Fichiers** : `core/aleatoire.js`, `core/generateur.js`, `core/colonneGeste.js`, `core/epreuves.js`, `core/multiplication.js`.
- **DoD** : `grep -r "Math.random" src/core` ne renvoie que `hasard.js` ; reproductibilité de P-1 inchangée.

## Lot E — Épreuves officielles

### E-1 · Table des grades conforme et sourcée
- **Objectif** : corriger X-1 à X-5.
- **Fichiers** : `core/epreuves.js`, `tests/epreuves.test.js`, `README.md` (section Épreuves).
- **DoD** :
  - valeurs du tableau 5.1 ; champs `source` et `verifie` sur chaque grade ;
  - mitorizan à longueur fixe du 1er au 3e kyū ; pour 4e et 5e, total de chiffres exact (50 et 40) ;
  - × et ÷ du 1er au 3e kyū : problèmes 1 à 10 arrondis à 3 décimales, 11 à 20 à l'unité, consigne affichée en tête de chaque moitié ;
  - 1er kyū : exactement 1 mitorizan à résultat négatif parmi les problèmes 6 à 10 ; 2e kyū : 0 ou 1 ;
  - les lignes **[À VÉRIFIER]** restent inchangées et marquées `verifie: false`.

### E-2 · Opérandes d'examen
- **Objectif** : supprimer les problèmes trop faciles, équilibrer les tables.
- **Fichiers** : `core/multiplication.js`, `core/epreuves.js`, `tests/multiplication.test.js`.
- **DoD** : seuils de 4.6 tenus au banc ; `facteurExamen` et `serieMuldiv` testés.

### E-3 · Conditions d'examen
- **Objectif** : rapprocher l'épreuve du réel.
- **Fichiers** : `modules/epreuves.js`, `ui/feuille.js`.
- **DoD** : une seule minuterie pour les trois parties ; libre passage d'une partie à l'autre ; barre d'allure désactivable ; aucune correction avant la fin ; bilan par partie (points, temps, problèmes non faits) ; saisie complète au pavé numérique vérifiée.

### E-4 · Sujet imprimable
- **Objectif** : passer l'épreuve sur papier.
- **Fichiers** : `ui/feuille.js`, `src/styles.css` (règles d'impression).
- **DoD** : une page par partie, en-tête (grade, durée, code du sujet), corrigé sur page séparée, saisie ultérieure des réponses par le code.

## Lot R — Remédiation

### R-1 · Reprise des colonnes fausses
- **Fichiers** : `ui/feuille.js`, `modules/planches.js`, `core/progression.js`.
- **DoD** : machine à états de 3.5 ; première réponse masquée pendant la reprise ; seule la première passe compte pour la maîtrise ; compteur « corrigée à la reprise » enregistré.

### R-2 · Diagnostic étendu et planche de remédiation
- **Fichiers** : `core/diagnostic.js`, `tests/diagnostic.test.js`, `modules/planches.js`.
- **DoD** : causes `lecture-tige`, `decalage-colonne`, `deux-tiges` avec 3 tests positifs et 3 négatifs chacune ; aucune régression des messages existants ; bouton « 5 colonnes sur ces gestes » dans le bilan.

### R-3 · Journal d'erreurs espacé
- **Fichiers** : `core/progression.js`, `core/revision.js`, `modules/revisions.js`, `core/sauvegarde.js`, `tests/sauvegarde.test.js`.
- **DoD** : colonnes fausses stockées (plafond 200, les plus anciennes sortent) ; retour à J+1, J+3, J+7 ; sorties après 2 réussites ; migration de sauvegarde testée dans les deux sens (import d'une ancienne sauvegarde, fusion).

## Lot A — Anzan

### A-1 · Cadence exacte
- **Fichiers** : `ui/cadence.js` (nouveau), `modules/anzan.js`, `ui/serie.js`.
- **DoD** : dérive cumulée ≤ 1 image sur 20 nombres à 300 ms ; durées de 3 s à 0,2 s ; série marquée « non chronométrée » au-delà de 25 ms d'écart.

### A-2 · Voix dans le flash
- **Fichiers** : `modules/anzan.js`, réutilisation de `modules/dictee.js`.
- **DoD** : option « lire à voix haute » ; masquée si aucune voix française n'est disponible ; indisponible sous 0,7 s par nombre.

### A-3 · Épreuves d'anzan gradées
- **Objectif** : rattraper le concurrent.
- **Fichiers** : `core/epreuvesAnzan.js` (nouveau), `modules/epreuves.js`.
- **DoD** : formats du 暗算検定 de la Ligue, chaque ligne sourcée et `verifie` ; aucun format inventé : sans source, le grade n'est pas proposé.

### A-4 · Échelle flash par paliers (facultatif)
- **DoD** : paliers internes nommés « niveau 1 à 20 », sans se réclamer d'un grade officiel.

## Lot C — Cours

### C-1 · Leçon « résultats négatifs » obligatoire avant le 2e kyū
- **Fichiers** : `core/curriculum.js`, `core/parcours.js` (`PREREQUIS`), `tests/parcours.test.js`.

### C-2 · Marches 7-8 et 9-10 chiffres
- **Fichiers** : `core/curriculum.js`, `tests/curriculum.test.js`.
- **DoD** : deux leçons d'endurance après `p8-3` ; prérequis des 2e et 1er kyū.

### C-3 · Leçon « stratégie d'examen »
- **Fichiers** : `core/curriculum.js` (type `theorie`), `core/conseils.js`.

## Lot U — Interface

### U-1 · Entrée à trois boutons dans « S'entraîner »
- **Fichiers** : `modules/hubs.js`, `src/styles.css`.
- **DoD** : trois actions en tête, cartes existantes conservées dessous ; `npm run verifier` au vert.

---

# ANNEXE A — Banc de mesure

Méthode : import direct des modules de `src/core`, tirages avec `Math.random` (non reproductible à ce stade, d'où le ticket P-0).

| Mesure | Échantillon | Résultat |
|---|---|---|
| Mitorizan 10e kyū, coût par feuille | 300 sujets | moyenne 108, dispersion 5,6 % |
| Mitorizan 1er kyū, coût par feuille | 300 sujets | moyenne 1 018, dispersion 2,0 % |
| Familles de gestes dans un mitorizan | 4 grades | directs 57 à 63 %, grands amis 22 à 24 %, petits amis 7 à 10 %, combinés 6 à 7 %, cascades 1 à 3 % |
| × et ÷ : opérande finissant par 0 | 300 sujets, 3 grades | 11,3 à 15,5 % |
| × et ÷ : doublons dans un sujet | 300 sujets | 0 |
| Planche mélangée 2 ch. × 5 l. | 200 planches | couverture 83,7 % (72 à 97), 15 ms |
| Planche mélangée 3 ch. × 10 l. | 200 planches | couverture 99,5 %, 46 ms |
| Planche mélangée 5 ch. × 10 l. | 200 planches | couverture 100 %, 64 ms |
| Planches « un geste », 1 et 2 chiffres | 680 colonnes | 2,1 % d'échecs, 131 ms par planche |

# ANNEXE B — Sources des règles d'examen

Les pages n'ont pas pu être ouvertes depuis la session d'audit (hôtes bloqués) ; les valeurs viennent des extraits renvoyés par la recherche. À rouvrir et à dater dans le ticket E-1.

- Ligue japonaise du soroban, examen : https://www.shuzan.jp/kentei/shuzan/
- Ligue, principes de l'examen : https://www.shuzan.jp/kentei/shuzan/kihon.html
- Chambre de commerce de Nagasaki (contenu par grade, arrondis) : https://nagasakicci.jp/publics/index/75/
- Wikipédia japonais, 日本商工会議所主催珠算能力検定 : https://ja.wikipedia.org/wiki/日本商工会議所主催珠算能力検定
- Synthèse par grade : https://seo-sem.co.jp/contents/sorobanfukyu/count/exam1.html
- Concurrent : https://www.kani-math.com/ , /tools , /tools/flash-anzan , /tools/abacus-worksheet-generator

# ANNEXE C — Avancement et corrections du document

## Lot P livré (branche `claude/audit-specs`)

| Ticket | État | Résultat mesuré (`npm run banc`) |
|---|---|---|
| P-0 Banc de qualité | Fait | `npm run banc`, `--json`, `--seuils` ; graines fixes |
| P-1 Graine et code | Fait | Code à 6 signes sur la planche et à l'impression ; « Rejouer cette planche » ; rejeu par code (20 dernières planches gardées) ; record seulement sur une planche découverte |
| P-2 Planificateur | Fait | Couverture à 2 chiffres × 5 lignes : 84 % → 100 % ; plus aucun geste réalisable absent à 2 chiffres et plus |
| P-3 Charge, bilan, rampe | Fait | Charge par colonne et par planche, résumé avant de commencer, colonnes en rampe ; dispersion de la charge 2,2 à 4,3 % |
| P-4 Repli par colonne, variété | Fait | Planches « un geste » abandonnées : 0 % (colonne simple en remplacement) ; règles V-1, V-3, V-4 |
| P-5 Double passe | À faire | |
| P-6 Générateur injecté | À faire (facultatif) | |

Écarts par rapport à la spécification :

- Le rejeu par code passe par la mémoire des 20 dernières planches, pas par une reconstruction depuis la graine : les poids dépendent de la progression de l'élève, qui change entre deux séances. La graine reste la source du tirage (tests, banc).
- V-1 (passage par zéro) ne s'applique qu'à partir de 2 chiffres : à 1 chiffre, les colonnes possibles sont trop peu nombreuses. V-2 n'est pas implémentée (cas trop rare pour justifier un rejet).
- Les planches « un geste » demandent 360 ms en moyenne (130 ms avant), à cause des essais supplémentaires avant repli.
- À 1 chiffre × 5 lignes, la couverture « tout mélangé » est de 99,4 % : quelques gestes rares n'ont pas toujours leur place.

## Corrections de l'audit

- **Test instable découvert** : `tests/jeux.test.js` (« −2 petit ami », variété de la planche) échouait environ une fois sur trois sur le commit d'origine (9 échecs sur 25 lancements). L'annonce « 105 tests sur 105 » en tête de ce document reposait sur deux lancements chanceux. Le test tourne maintenant sur une graine fixe.
- **Cause réelle** : certains gestes à 1 chiffre n'offrent presque aucune colonne par rôles. « −1 petit ami » échouait sur 22 % des colonnes et répétait ses formes sur 99 % des planches. Le repli par colonne règle l'abandon ; la répétition des formes à 1 chiffre reste une limite du geste lui-même (conseil : le travailler à 2 chiffres).
- **R-3 existe en partie** : les colonnes fausses sont déjà gardées et rejouées le lendemain (`noterErreurColonne`, écran `erreurs.js`, 30 colonnes sur 14 jours). Le ticket R-3 se réduit à étendre l'espacement (J+3, J+7) au lieu d'un seul rappel.

## Suite livrée (version 0.22.0)

| Lot | État |
|---|---|
| Lièvre : mémoire par réglage, arrêt à la 2e erreur ou sur demande | Fait |
| Parcours : prérequis par grade, décimaux déplacés, palier « Vers le 1er kyū », zéros finaux retirés | Fait |
| Épreuves : formats alignés sur le référentiel (E-1), opérandes sans zéro final (E-2) | Fait, `verifie: false` partout |
| Mini-tests et leçons équilibrés (0 % de mini-tests incomplets, contre 94 % pour la Révision générale) | Fait |
| Reprise des colonnes dont l'erreur est identifiée ; rappels à J+3 et J+7 | Fait |
| Allure par grade, affichage optionnel, examen pur, leçon de stratégie | Fait |
| Dictée anzan par paliers, anzan × et ÷, épreuves d'anzan | Fait (formats d'anzan indicatifs) |
| Non fait : cadence exacte du flash (A-1), sujet d'examen imprimable avec saisie différée (E-4), double passe (P-5), entrée à trois boutons (U-1), générateur injecté (P-6) | À faire |

## Version 0.22.1

| Changement | État |
|---|---|
| Anzan × et ÷ : exercices « de tête » (plus de case « Mains sur le soroban », textes adaptés), option « énoncé masqué après 4 s » | Fait |
| Diagnostic : petit ami ou grand ami fait à l'envers (écart de deux fois le complément) ; le geste n'est accusé que si aucune autre explication ne tient | Fait |
| Piste anzan : marche « 2 chiffres, sans retenue » (`pa-6`) avant les 2 chiffres complets | Fait |
| Flash anzan : cadence calée sur l'horloge (`ui/cadence.js`), sans dérive cumulée | Fait |
| Leçon `p7-e` : bouton vers le sprint d'estimation du quotient | Fait |

## Version 0.23.0

| Changement | État |
|---|---|
| Sprint « division avec reste », relié à `p7-1` | Fait |
| Démonstration « rattraper un quotient trop grand » dans `p7-e` et `p8-7` | Fait |
| Débordement à gauche signalé dans les explications de multiplication ; exemple dédié dans `p6-3` | Fait |
| Sprint « lire un résultat négatif », relié à `p8-n` | Fait |
| Lecture éclair de grands nombres (3 à 10 chiffres), reliée à `p1-4`, `p8-t2`, `p9-1`, `p9-2` | Fait |
| Arrondi éclair, relié à `pd-5` et `pd-6` | Fait |
| Dictée : niveau automatique sur soroban, meilleure voix installée, moins de temps mort au départ | Fait (qualité de la voix non vérifiable ici) |

## Version 0.24.0

| Changement | État |
|---|---|
| Épreuves : formes imposées (2 × 1, 3 × 1, 2 × 2, 3 × 2 ou 2 × 3 ; ÷ 1 chiffre aux 8e et 7e kyū, 2 ÷ 2 au 6e), plus de 4 × 1 | Fait |
| Épreuves : 6 mitorizan d'additions seules puis 4 mêlés ; 10e kyū en additions seules, sans division aux 10e et 9e | Fait |
| Épreuves : seuils 60 / 200 (10e), 120 / 200 (9e au 7e), 210 / 300, 240 / 300 ; résultat négatif imposé au 2e kyū ; tous les × et ÷ arrondis dès le 3e kyū | Fait (`verifie: false` : chiffres donnés par l'utilisateur, sites officiels inaccessibles d'ici) |
| Séparateurs de milliers exigés en « examen pur », du 1er au 3e kyū (`milliersCorrects`) | Fait (espace ou point : la virgule reste le signe décimal) |
| Prérequis des grades réalignés sur les nouvelles formes (`PREREQUIS`) | Fait |
| Flash : décompte en points discrets, nombre toujours centré (signe hors centrage) | Fait |
| Grades de flash en temps total, 20 marches du 10e kyū au 10e dan (`core/flashGrades.js`) | Fait, échelle indicative |
| Épreuves d'anzan : chaque épreuve a son propre temps (`parEpreuve`) | Fait (temps total partagé à parts égales, format indicatif) |
| Piste anzan : `pa-7` (2 chiffres, 6 nombres), `pa-8` (3 chiffres), `pa-m3` (2 × 2), `pa-d2` (÷ 2 chiffres) | Fait |
| Séance : leçon limitée à un tiers de l'objectif, puis planche d'ancrage (3 dernières leçons et gestes faibles), anzan dans l'essentiel | Fait |
| Prof : la dernière leçon doit être « débutant » (toujours) ; l'avant-dernière « confirmé », sinon ancrage, 7 jours de pratique au plus | Fait |
| Examen de la semaine : rappelé en tête de « Pour compléter », adapté au niveau (colonnes à 3-6 chiffres, × et ÷ de la dernière leçon validée) ; le jour où on le passe, il remplace leçon et ancrage | Fait |
| Mini-test des leçons avancées : vitesse à 70 % de la cadence du grade visé ; l'épreuve est conseillée à 100 % | Fait (effet à partir des leçons du 4e kyū ; avant, « débutant » est plus strict) |
| Planches : additions seules, longueurs mêlées, format d'examen, négatifs, décimaux ; jusqu'à 10 chiffres, 20 lignes, 30 colonnes | Fait |
| Feuilles × et ÷ : zéros, arrondi au millième ou à l'unité, mélange d'examen | Fait |
| Erreurs de × et ÷ suivies par type (placement, zéro, quotient trop grand ou trop petit, arrondi, produit), alimentées par les leçons, les feuilles et les épreuves ; entraînement proposé à la 3e en 21 jours | Fait |
| Non fait : montants en yens dans les énoncés, grille officielle des grades de flash, ciblage des feuilles × et ÷ par produit de table | À faire |

## Version 0.24.1

| Changement | État |
|---|---|
| Flash anzan : un flash relancé (second « Commencer », nouveau réglage) restait bloqué après le décompte | Corrigé |
| Planches : création limitée dans le temps (`avecDelai`), repli sur une planche réalisable ; plus d'écran figé à 10 chiffres sur un geste | Corrigé |
| Planches : genre « longueurs mêlées » retiré (le mitorizan est toujours à longueur fixe) ; choix des gestes, mode et zéros masqués pour les genres d'examen | Fait |
| Additions seules : tous les gestes d'addition appris sont permis ; le titre annonce la planche réellement créée | Fait |
| Feuilles : largeur des colonnes selon le plus long nombre (10 chiffres au 1er kyū) | Corrigé |
| Feuilles : vitesse calculée sur les seules réponses saisies ; une feuille incomplète n'entre pas dans les moyennes | Corrigé |

## Version 0.24.2

| Changement | État |
|---|---|
| Mitorizan d'examen : total de chiffres par problème (字数) et longueurs imposées : 35 (5 × 3, 5 × 4), 45, 55, 65 (1 × 5, 3 × 6, 6 × 7), 75 (1 × 6, 4 × 7, 4 × 8, 1 × 9), 90 (1 × 7, 1 × 8, 5 × 9, 3 × 10) ; ordre des lignes tiré au hasard | Fait (règle donnée par l'utilisateur ; au 3e kyū, le total de 65 a été préféré à l'exemple 2 / 6 / 2 qui n'en fait que 60) |

## Version 0.24.3

| Changement | État |
|---|---|
| Feuilles (planches, épreuves, examens) : calées en haut de l'écran dès leur création, quelle que soit la taille de la fenêtre | Fait |

## Version 0.25.0

| Changement | État |
|---|---|
| Tables : criblage (36 produits de 2 × 2 à 9 × 9, 60 s) | Fait |
| Tables : acharnement (4 pires produits ; faux ou plus de 2 s : retour 3 questions plus tard ; fin à 3 réussites de suite en moins de 1,5 s, temps à la première touche ; plafond de 80 questions) | Fait |
| Diagnostic du franchissement (99 → 100) quand l'écart est de 10, 100, 1 000 et que la colonne franchit ce rang | Fait (cité après une ligne oubliée ou doublée si elle explique aussi l'écart) |
| Flash : nombre centré, seul sur un grand écran vide ; titre et réglages masqués pendant le défilement | Fait |
| Flash : vitesse automatique par réglage (un cran plus vite après une série sans faute, un cran moins vite sous 60 %) | Fait |
| Anzan : tapis roulant ; colonne qui s'efface ligne à ligne | Fait |
| Distracteurs : éclats au bord de l'écran ; voix qui lit d'autres nombres au rythme du flash | Fait (voix non vérifiable ici) |
| Sprint de surcharge (une colonne d'environ 20 s à 115 % du meilleur rythme), proposé seulement sur le plateau d'un geste | Fait (rien n'est noté sur la carte de maîtrise) |

## Version 0.25.1

| Changement | État |
|---|---|
| Tapis roulant : mouvement piloté par le script ; il ne s'affichait pas quand le système réduit les animations | Corrigé |
| Colonne qui s'efface : taille des chiffres adaptée pour que toute la colonne tienne à l'écran | Corrigé |
| Acharnement : les 4 produits et leur résultat affichés 5 secondes avant le départ | Fait |
| Distracteurs visuels : « mouches » (petites formes discrètes qui se promènent) à la place des éclats lumineux | Fait |
| Franchissement raté plus une autre erreur : hypothèse à deux causes, donnée seulement si elle est unique et que rien d'autre n'explique l'écart | Fait |

## Version 0.26.0

Idées reprises du site ishizaki88-training.net (lecture des pages de réglages uniquement).

| Changement | État |
|---|---|
| Multiplication : 4 marches devant « 2 chiffres × 1 chiffre » (`p6-1a` à `p6-1d` : sans retenue, avec retenue, produit à un chiffre, produit finissant par 0) | Fait |
| Division : 4 marches devant « ÷ 1 chiffre, quotient 2 et 3 chiffres » (`p7-2a` à `p7-2d` : petits produits, produits à deux chiffres, emprunt, dividende finissant par 0) | Fait |
| Marches héritées : validées d'office si la leçon d'arrivée l'est déjà (`heriterMarches`) | Fait |
| Planches : pyramide de chiffres ou de lignes (3 paliers) ; part de colonnes avec soustractions au format d'examen | Fait |
| Feuilles × et ÷ : part de calculs avec zéro, part de calculs à arrondir, rang de l'arrondi | Fait |
| Flash et tapis roulant : profils de vitesse (constante, qui accélère, départ rapide, accélère puis ralentit), durée totale inchangée | Fait |
| Vitesse automatique à chaque réponse (5 % plus vite si juste, 10 % moins vite si faux), gardée par réglage | Fait |
| Après une erreur en flash : refaire le même calcul, à la même vitesse ou plus lentement (2 reprises), sans recompter | Fait (pas en passage de grade) |
| Non fait : part de divisions avec reste sur les feuilles (la réponse demanderait deux cases : quotient et reste) | À faire |

## Version 0.26.1

| Changement | État |
|---|---|
| Pyramide : jusqu'à 5 paliers en partant de 1 chiffre (ou 3 lignes), 2 colonnes au moins par palier, un titre par palier sur la feuille | Fait |
| Tapis roulant : vitesse de traversée calculée pour que deux nombres ne se chevauchent jamais (0,3 s, profil qui accélère) | Corrigé |
| Leçons : bouton « Un autre exemple (au hasard) », tiré dans les calculs de la leçon et joué pas à pas | Fait |
| Leçons de × et ÷ des paliers 6 et 7 : 50 répétitions (30 pour « deux petits produits », qui n'a que 34 cas) ; placement et table inchangés | Fait |

## Version 0.27.0

| Changement | État |
|---|---|
| Marches 2 × 2 (`p6-3a` à `p6-3c` : sans retenue, avec retenues, retenue qui déborde) ; division par 2 chiffres (`p7-ea` : estimation juste ; `p7-4a`, `p7-4b` : quotient à 2 chiffres, estimations justes puis à corriger) | Fait |
| Leçons de × et ÷ : 30 répétitions au moins partout (leçons longues des paliers 8 et 9 montées de 20 à 30) | Fait |
| Leçons : « Un exemple à faire moi-même » (énoncé seul, puis résultat et démonstration sur demande) | Fait |
| Planches : départ de la pyramide réglable | Fait |
| Feuilles de division : part de divisions avec reste, deux cases (quotient, reste) | Fait (feuille seulement, pas en « une par une ») |
| Séance : la leçon prend la moitié de l'objectif du jour (un tiers avant) | Fait |
| Prof : une leçon de colonnes compte comme « confirmée » (ou « débutant ») si tous ses gestes le sont sur la carte de maîtrise, même sans avoir refait la leçon | Corrigé |
| Échauffement « complément éclair » : un jour sur deux, et plus du tout après un record de 25 | Corrigé |
| Anzan des leçons : case « sans le petit soroban d'aide » (réglage gardé) | Fait |
| Flash sans image : plein écran pendant le défilement, nombre au centre exact de la fenêtre | Corrigé |
| Icône du `.exe` (`build/icon.png`) | Fait |

## Version 0.28.0

| Changement | État |
|---|---|
| Séance du jour en 5 blocs, calibrée sur l'objectif de temps : échauffement, révision (10 calculs mélangés + « À revoir »), leçon (5 à 10 min, une partie seulement si elle est longue), volume ou vitesse (remplit le temps restant), anzan (temps réservé) | Fait |
| Prof : la dernière leçon doit être en or (acquis confirmé) pour ouvrir la suivante ; en argent, on l'automatise (isolé et mélangé, volume et vitesse), au plus 10 jours de pratique, puis on avance (sous l'argent : on attend) | Fait |
| Bloc volume / vitesse (`core/blocs.js`) : une séance sur deux au fil des jours pratiqués (un jour manqué ne décale rien) ; toujours isolé ET mélangé ; la variante faite il y a le plus longtemps d'abord | Fait |
| Examen blanc du vendredi au dimanche, à la place de la leçon, tant qu'il n'est pas passé dans la semaine | Fait |
| Révision mélangée : 10 calculs sur les leçons dues (5 au plus, les plus en retard), chaque leçon garde sa boîte | Fait |
| Anzan du jour : marches (chaîne puis chiffres), on monte après 2 séries ≥ 90 % à ≤ 1,5 s par nombre, on redescend après 2 séries < 70 % ; gestes déjà vus seulement | Fait |
| Piste anzan : chaque leçon attend sa leçon soroban et UNE leçon d'anzan qui la prépare (`BASE_ANZAN`), plus la précédente de la liste ; une leçon validée n'est jamais grisée ; raison du verrou affichée | Corrigé |
| Planches proposées : ciblée et mélangée en alternance ; la cible de vitesse est toujours au-dessus de la vitesse actuelle | Corrigé |
| Mot du prof : thème du jour, constats tirés des données (distance à l'or, écart de vitesse, progrès, erreur qui revient, régularité, anzan), conseil lié à la leçon | Fait |
| Apprendre : frise du parcours (où j'en suis, ce qui vient) ; Progression : courbes anzan (chaîne tenue, vitesse d'affichage) | Fait |

## Version 0.30.0

| Changement | État |
|---|---|
| Grille Nisshō corrigée d'après le récapitulatif fourni : 10 lignes au mitorizan dès le 10e kyū (1 à 2 chiffres aux 10e et 9e, 2 au 8e), 10e kyū = même épreuve que le 9e (seuil 60 / 200), 3e kyū 60 chiffres, 1er kyū 100 chiffres, un résultat négatif dès le 3e kyū | Corrigé (à confirmer sur les sujets officiels) |
| Système Zenkoren (`GRADES_ZENKOREN`) : 7 minutes par épreuve sans report, 15 problèmes à 10 points, 10 / 15 exigés dans CHAQUE épreuve ; ordre ×, ÷, additions ; 10e kyū : additions A et B ; 9e : × et additions | Fait |
| Zenkoren, nombres de chiffres : ceux du même grade Nisshō (le format officiel n'est pas connu) ; colonnes raccourcies (`LIGNES_ZENKOREN`) pour exiger 1,4 à 1,6 fois la cadence Nisshō en colonnes, la même en × et ÷ | Fait (format indicatif) |
| Choix du système de grades (Nisshō par défaut) : Épreuves officielles et Réglages ; chaque système garde ses records ; grade, frise, objectif daté et succès suivent le système choisi | Fait |
| Examen blanc en alternance d'une semaine à l'autre : un sujet de 20 minutes, puis deux sprints de 7 minutes (70 % dans chacun) ; l'autre format reste disponible | Fait |
| Options Zenkoren du 1er au 3e kyū (calcul mental, denpyōzan, calcul appliqué) | À faire |

## Version 0.31.0 (contenu prévu « 0.29 » : les cours)

| Changement | État |
|---|---|
| Marche « Endurance : 10 lignes de 1 à 2 chiffres » (`p5-e`) avant la multiplication, exigée dès le 10e kyū ; validée d'office pour qui a déjà commencé la multiplication | Fait |
| Marche « Diviser par 11 à 19 : l'arrondi trompe de 2 crans » (`p7-4c`, au moins 2 corrections par calcul), exigée au 6e kyū ; textes de `p7-e` et `p7-3` : on corrige autant de fois qu'il faut | Fait |
| Palier p8 réordonné par grade : 6e (`p8-t1`), 5e (`p8-t2, 1, 2, 4, 6`), puis 4e (`p8-3, 5, 7`) ; p9 : bloc du 2e kyū puis du 1er | Fait |
| Résultats négatifs (`p8-n`) déplacés dans le palier des décimaux, exigés au 3e kyū, avec une marche au format d'examen (`p8-n2`, 8 chiffres) | Fait |
| Jalons « 🎯 Xe kyū à votre portée » dans la liste des leçons, après la dernière leçon exigée par chaque grade du système choisi | Fait |

## Version 0.32.0

Corrections de la séance du jour (audit de la 0.31) et organisation.

- **Examen blanc dans la séance :** du vendredi au dimanche, il garde toujours sa place dans
  l'essentiel, même s'il dépasse l'objectif (l'anzan lui cède alors la sienne). Avec un objectif
  de moins de 10 minutes, il reste proposé « pour compléter » et la leçon garde sa place.
- **Séance du débutant :** le bloc volume / vitesse existe dès les gestes directs (lièvre et
  marathon, isolé puis mélangé ; les planches s'ouvrent avec « Le 5 et la pincée »). Une leçon
  coupée reprend le temps libre de l'objectif. Sans geste de colonne dans la dernière leçon
  (× ÷, parcours terminé), le bloc travaille les gestes les plus lents.
- **Planches proposées :** 10 minutes au plus (8 dans un bloc) ; au-delà, on retire des colonnes
  puis des lignes (`propositions.plafonner`). La durée affichée est celle de la planche lancée.
- **« Vérifier mes gestes » :** marge de 10 % (`MARGE_VERIFICATION`) : plus d'alerte à vitesse égale.
- **Argent entre les leçons, or en fin d'étape :** à l'intérieur d'une étape, l'argent suffit
  pour ouvrir la leçon suivante. En fin d'étape, les leçons de l'étape passent en or (la moins
  avancée d'abord, `prof.leconsADorer`), 10 jours de pratique au plus.
- **Examen blanc d'un élève avancé :** le grade le plus élevé dont toutes les leçons sont
  validées et qui n'est pas encore réussi, kyū officiels compris (« 6e kyū (blanc) », record
  `blanc-<système>-<grade>`). Réussir un grade donne par équivalence tous ceux d'en dessous
  (préparatoires et officiels, lus à l'affichage : `prekyuObtenu`, `kyuPasse`). Le kyū officiel
  lui-même se passe toujours en « Épreuve officielle ».
- **Deux exercices au plus sur le geste seul** (`blocs.MAX_ISOLES`, bloc « automatiser »
  compris) : le suivant est obligatoirement mélangé.
- **Réflexes qui s'éteignent :** le placement disparaît une fois le parcours terminé (ou 14 jours
  après l'étape de la division) ; les tables ne reviennent que deux fois par semaine quand il
  n'y a plus de produit à retravailler.
- (La table des grands amis en soustraction, ajoutée ici, a été retirée en 0.33.)
- **Séance en 5 blocs visibles :** une barre de temps (répartition des blocs) et chaque bloc
  repliable ; un bloc terminé se referme. Un seul bouton « Continuer ».
- **Bilan de la semaine** (replié, sous la séance) : pratique des 7 derniers jours, gestes passés
  en or, leçons validées, ce qui stagne, grade à portée (`bilan.bilanHebdo`).
- **Frise du parcours :** le dernier grade obtenu et le PROCHAIN seulement, sur l'étape où ils
  se gagnent, avec les leçons restantes et une estimation en jours si elle est à moins de 60
  jours (`examen.prochainJalon`). Jamais d'objectif lointain.

## Version 0.33.0

- **Un kyū réussi vaut un test de niveau :** épreuve officielle, examen blanc ou grade
  préparatoire réussi valide toutes les leçons que ce grade exige (`examen.leconsParEquivalence`,
  `progression.validerParEquivalence`), au lancement pour les grades déjà obtenus, puis dès
  qu'un grade est réussi. Leçons marquées `parEquivalence`, sans niveau mesuré ; révisions
  étalées sur un mois.
- **Test de niveau :** on choisit d'abord ce que l'on sait faire ; le test commence à ce niveau
  (6 paliers, multiplication et division comprises). Réussi : ce palier et ceux d'en dessous sont
  validés, on peut tenter le suivant. Raté : on redescend d'un palier (`positionnement.suiteTest`).
- **Feuilles et examens :** Entrée sur la dernière case demande « Avez-vous terminé ? » (Entrée
  confirme, Échap revient à la case) au lieu de corriger tout de suite.
- **Tables de multiplication avant la multiplication :** diagnostic des 81 produits à l'ouverture
  de « Grands amis en soustraction », puis tables une séance sur deux pendant cette étape et
  « Combinaisons ». Pendant × et ÷ : chaque jour tant qu'il reste des produits à retravailler.
- **Estimation du quotient :** une séance sur deux dès la première leçon de division par 1
  chiffre (au lieu d'attendre « estimer et corriger »), en alternance avec les tables.
- **Placement (réflexe) :** s'éteint dès qu'il est maîtrisé en Expert.
- **Défi de la semaine :** jusqu'à 5-6 chiffres une fois les additions-soustractions terminées ;
  multiplications jusqu'à 3 × 2, divisions par 2 chiffres, selon les leçons validées.
- **Table des 36 soustractions :** retirée (Drills › Tables et séance).
- **Succès :** noms des chapitres mis à jour (« Décimaux, arrondis et négatifs », « Vers le 6e,
  le 5e et le 4e kyū »).

## Version 0.33.1

- **Arrêt du chrono uniforme :** dans les séries comme dans les drills, Espace OU le premier
  chiffre tapé arrête le chrono (et le métronome), toujours, sans réglage. L'option « Mains sur
  le soroban (Espace) » est supprimée. Dans un drill, la case « Nombre lu » reste visible
  pendant l'exécution.
- **Anzan avec le petit soroban d'aide :** le soroban est en bas à droite de l'écran, hors de l'axe du
  regard, pâle et flou (opacité plafonnée à 0,45, jamais net) ; plus de trait au-dessus du
  nombre ; la réponse se tape au centre.

## Version 0.34.0

- **Drill sur mesure** (Drills de gestes) : longueur du pas (1 à 9 chiffres, ou au hasard de 3 à
  9), le même nombre à chaque ligne ou un nombre différent, 5 à 50 additions, avec ou sans
  retour à 0, et un sous-total affiché toutes les 3, 5 ou 10 lignes (`drills.drillPerso`,
  option `tousLes` de `ui/drill.js`). Médaille à l'allure ; ni record ni validation.
- **Voix de la dictée :** les nombres sont dits en toutes lettres avec septante, huitante,
  nonante (`core/motsNombre.js`) ; case à décocher dans la dictée pour revenir à la lecture
  classique. La voix parasite de l'anzan suit la même règle.
- **Dictée dans la séance :** le mardi et le jeudi, dès « Gestes directs à 2 et 3 chiffres »,
  quand une voix est disponible.
- **Test de grade de flash anzan :** barème de la 日本フラッシュ暗算検定協会 (40 grades, 20e kyū
  au 20e dan ; grille relevée sur kentei.soroban-soft.com/about_test.cgi et
  flash-anzan.jp/school). 10 questions : 7 justes = réussi, 5 ou 6 = presque (on repasse le même
  grade), pas de saut de grade. Du 20e au 11e kyū, « sans retenue » est rendu par des additions
  et soustractions mêlées, chaque tige restant entre 0 et 9 (interprétation : la grille ne
  précise pas le tirage). Records `flash-kentei-<id>` (l'ancienne échelle indicative est abandonnée).
- **Test de flash dans la séance :** le mercredi, une semaine sur deux, sur le grade qui suit le
  meilleur obtenu ; il prend la place de l'anzan du jour.

## Version 0.34.1

- **Drill sur mesure, pas répété :** le nombre peut être SAISI (ex. 789) ; sinon il est tiré
  avec des chiffres tous distincts et sans zéro (`drills.nombreDistinct`).
- **Descente :** troisième forme du drill sur mesure, soustractions seules depuis le total déjà
  posé sur le soroban jusqu'à 0 (`depart` du drill ; `controles(ops, depart)`).

## Version 0.35.0

- **Planche « pincée pure »** (cible `pincee`) : gestes directs seulement, avec les 6 à 9 posés ou
  retirés d'un seul mouvement. Diagnostic automatique (`motifs.diagnosticPincee`) : plus de 30 %
  d'erreurs sur ces gestes (10 essais au moins) ajoute 8 colonnes de rattrapage à la séance et
  aux planches proposées.
- **Endurance par marches :** deux leçons, 7 puis 8 lignes (`p5-e7`, `p5-e8`), avant les 10 lignes.
- **Examen préparatoire en deux temps** (20e, 19e et 18e kyū prép.) : phase 1, le socle, 10
  colonnes sans chrono à 80 %, qui donne le grade ; phase 2, facultative, le format complet
  chronométré à 70 % (`examen.SOCLE`, record `prekyu-<id>-complet`).
- **Entraînement au grade de flash** (menu Flash) : le format exact d'un grade, tous grades
  ouverts, avec l'allure (150 % à 80 % du temps du grade), 5 à 20 questions, vitesse automatique,
  distracteurs, voix parasite, et reprise du même calcul après une erreur.
- **Flash avec instantané du total :** après chaque nombre, l'image fixe du total, de 1,2 s à
  0,3 s (plus court à chaque réussite). Mode d'entraînement seulement, jamais dans un test.
- **Ponts vers l'anzan sans image** (`conseils.PONTS_ANZAN`) : quatre techniques de
  reconstruction dans « Comprendre » ; en leçon, après une erreur une fois l'image presque
  disparue, une consigne s'affiche et le calcul suivant rend l'image très légère, une fois.
- **Décimaux :** exemples déroulés pas à pas dans « Comprendre » (champ `exemples`) pour le
  compte des chiffres, la multiplication et la division de décimaux.

## Version 0.35.1

- **Séance qui ne finissait pas :** les exercices des blocs « automatiser » et « volume /
  vitesse » sont figés au début de la séance (`seance.blocIds`, `seance.gesteBloc`). Avant, un
  exercice fait libérait son temps dans le calibrage, et le « geste le plus lent » changeait une
  fois travaillé : un nouvel exercice prenait la place, sans fin.
- La séance se termine d'elle-même quand tout l'essentiel est fait et que 70 % de l'objectif de
  temps est atteint ; en dessous, un bouton « Terminer la séance » est proposé.

## Version 0.36.0

Audit de la 0.35.1, puis corrections. Sources des examens : règlement de 日本珠算連盟
(shuzan.jp : 珠算能力検定試験, 暗算検定試験) et sujets modèles officiels (見本 : 1er, 2e, 3e,
4e, 6e, 7e et 9e kyū de soroban, 1er kyū d'anzan).

- **Tableau Nisshō conforme :** 10e/9e 5 lignes de 2 chiffres (même sujet) ; 8e 8 lignes ; 7e
  10 lignes ; puis 10 lignes de 3, 4, 5, 6, 8, 10 chiffres (6e → 1er). Les nombres d'un
  problème ont la même longueur, comme dans tous les sujets modèles (le règlement ne fixe que
  le total, 字数). Problèmes 3, 5, 7, 9 mêlés : 4 lignes négatives (3 au 7e, 2 au 8e,
  interpolé, 1 aux 9e/10e), jamais en 1re, 2e ni dernière ligne. Résultat négatif au problème 9,
  1er et 2e kyū seulement. Facteurs terminés par 0 permis ; dès le 3e kyū, moitié de décimaux.
  Grades 準1, 準2, 準3 (facultatifs, hors frise). Prérequis : 8 lignes au 8e, 10 au 7e,
  négatifs au 2e.
- **Anzan conforme :** 7e à 10e un seul sujet de 50 (3, 4, 5 nombres) ; 1er à 6e : 3けた10口,
  7口, 5口, 2けた5口, 5口8字, 5口6字 ; × ÷ 5/4/4/3/3/3 chiffres ; 準 ; 12 minutes pour tout.
  Piste anzan prolongée jusqu'au format du 1er kyū d'anzan.
- **Planches au format du grade visé** (`propositions.formatsPlanche`) : ~70 % au format du
  prochain kyū (dans la limite des leçons validées), ~15 % au format suivant, ~15 % courtes ;
  planches de geste à 4 chiffres au plus. Durée constante : un quart de l'objectif du jour (4 à
  8 min), le nombre de colonnes suit la vitesse mesurée. En fin de feuille au format d'un kyū,
  projection du temps des colonnes de l'examen face à l'allure du grade.
- **Kyū préparatoires** jamais plus durs que le 10e kyū ; examen de la semaine au format visé.
- **Révisions qui finissent :** réussie en boîte 5, une leçon est acquise ; une leçon dont tous
  les gestes sont repris par une leçon plus avancée (boîte 3 ou plus) sort des révisions.
- **Une seule échelle :** bronze, argent, or, platine partout (avant : « acquis débutant /
  confirmé / expert » et médailles) ; argent ≈ allure du 6e kyū, or ≈ 4e, platine ≈ 2e.
- **Robot** réparé (blocs repliés, confirmation de fin de feuille) et exécuté avant toute
  publication ; mobile : « Leçons » dans la barre, raccourcis clavier masqués au toucher, mot du
  prof replié après deux points, doubles filets retirés.

## Version 0.37.0

Suites de `docs/historique/AUDIT-PARCOURS-0.36.md`.

- **Toutes les formes de × et ÷ des sujets vues en leçon** (B-1), adaptées au grade :
  5e (3 × 3, 4 × 2, ÷ 5 chiffres au total ; nouvelle leçon `p8-5a`), 4e (4 × 3, 5 × 2,
  ÷ 6 chiffres ; nouvelle leçon `p8-8`), 準2/2e (`p9-3`, `p9-5`), 準1/1er (`p9-4`, `p9-6`).
  Test : chaque forme de chaque sujet (10e au 1er, 準) apparaît dans les leçons exigées.
- **× et ÷ « au format du kyū »** (écran Multiplication et division, par défaut) : tirés dans
  des sujets du grade visé, donc dans les mêmes proportions (`core/formatKyu.js`).
- **Zéros finaux** (15 %) après les leçons sur les zéros ; **premier nombre à la longueur
  annoncée** après les grands amis (leçons et planches) ; **anti-répétition** des × et ÷ sur les
  30 derniers calculs d'une leçon.
- **Anzan :** division de tête à 4 chiffres (`pa-d4`), `pa-d3` élargie ; gestes de chaque colonne
  comptés à part (`gestesAnzan`), « ce qui lâche » dans Progression.
- **Échelle après le 3e kyū :** tout monte d'un cran (argent = ancien or, or = ancien platine,
  platine = allure du 1er kyū avec 10 % de marge : 0,52 s par chiffre, 1,05 s par produit).
- **Volume au format du kyū visé**, par semaine, dans Progression (aucune source sérieuse ne
  publie le volume des élèves japonais : pas de comparaison).
- **Porte de fin d'étape** souple à partir des grands amis : or partout, ou argent partout avec
  le volume de l'étape fait, ou 10 jours de pratique.
- **Examen complet** (sujet officiel entier du prochain grade) une fois par semaine dans la séance,
  dès le 6e kyū passé ; les planches ciblées passent alors en tête.
- **Séries de placement** sur les formes nouvelles (`p8-pl`, `p9-pl`).

## Version 0.38.0

Suites de `docs/historique/PLAN-ACTION-0.38.md` (deux audits externes de la 0.37.0). Lots 1 à 6 validés.

- **Lot 1, bugs confirmés.**
  - Anzan : le tirage et les mini-tests équilibrent les gestes **mesurés en anzan**
    (`poidsAnzan`, `fluxEquilibre` étendu). Dans p3-a, « +1 grand ami » passe de 1 à environ
    80 apparitions sur 400 chaînes.
  - Divisions décimales à la longueur du sujet (diviseur de 4 à 6 chiffres au 1er kyū ; avant,
    plafonné à 4).
  - Flash et chaînes d'anzan sans nombre répété deux fois de suite.
  - pa-5 ne vise plus les cascades (impossibles à 1 chiffre) ; p7-4c sans quotient en 0.
  - Mention « format indicatif » reformulée ; bascule de l'échelle après le 3e kyū annoncée une
    fois, et rappelée dans la légende des médailles.
- **Lot 2, révisions.** Absorption limitée : une leçon n'en retire une autre des révisions que si
  elle est de la même étape ou de la suivante et vise 18 gestes au plus (19 leçons absorbées sur
  35 au lieu de 27). Révision mélangée : 3 leçons au plus, 5 calculs chacune à 2 leçons, 4 à 3.
- **Lot 3, séance.**
  - À partir du 7e kyū (8e réussi), **un bloc de vitesse par jour** sur colonnes, × ou ÷ : la
    partie la plus loin de l'allure deux jours de pratique sur trois, la rotation le troisième
    (`core/hakari.js`). Pour × et ÷ : une feuille chronométrée au format du kyū, à la longueur du
    temps restant ; son temps médian par produit est enregistré et sert de mesure.
  - **Séance longue** : l'examen blanc n'entre dans la séance qu'à partir de 20 min d'objectif,
    l'examen complet à partir de 30 ; sinon il est proposé à part, à faire à la place de la
    séance, sans compter comme manqué.
  - Sous 20 min : **3 blocs au plus** (leçon, révision, puis volume ou anzan un jour sur deux).
  - 25 min par défaut pour les nouveaux élèves, choisi à l'accueil ; une carte, une fois, propose
    25 min à ceux qui sont à 15.
  - **Mini-tests longs en séries de 5** (plus de 12 min au seuil : p5-5, p5-e, p8-t1, p8-t2,
    p8-1, p8-2, p8-3, p8-5, p8-n2, p9-1, p9-2) ; même exigence au total ; séries valables
    jusqu'au lendemain.
- **Lot 4, de la leçon à l'allure.**
  - **Marches d'allure** (`core/marches.js`, écran « Marches d'allure » dans Se mesurer) : 5 par
    grade, du 6e au 1er kyū, de 70 % de l'allure à l'allure avec 10 % de marge ; feuille courte
    au format (environ 5 min), 90 % de justes, deux jours différents. Proposée dans la séance un
    jour de pratique sur deux une fois les leçons du grade validées. Fractionné : 4 × 90 s.
  - Score projeté et date projetée (d'après le rythme des marches ; rien avant la première).
  - **Naoshi** : « Reprendre mes erreurs » après une épreuve, un examen blanc ou une marche.
- **Lot 5, avancés.** Rythme jusqu'à 10 chiffres ; dictée jusqu'à 6 ; × ÷ libres jusqu'à 7 × 5
  et ÷ 6 chiffres, quotient 6 ; défis au format du kyū visé ; anzan guidé jusqu'à 3 chiffres et
  15 nombres, flash jusqu'à 0,1 s par nombre. Après le 1er kyū : examen complet du 1er kyū
  chaque semaine et planche au format en entretien (au lieu d'un marathon de 30 lignes).
  Dan d'entraînement : **non fait**, format officiel non vérifiable (sources secondaires
  contradictoires).
- **Correctif :** une colonne contient toujours au moins un geste visé par la leçon (environ une
  colonne sur 600 de la leçon « cascades » n'en avait aucune : cause du test intermittent en CI).
- **Lot 6, débutants.** **10e kyū express** : les colonnes (p1 à p5) suffisent, la séance le
  propose ; la multiplication reste exigée au 9e. Défi de la semaine au format du kyū visé dès
  le 7e kyū (même feuille toute la semaine). Porte « or » chiffrée (« 2 leçons sur 3 en or »).
  **Clinique du doigté** : un geste qui lâche, le bon mouvement puis 6 colonnes lentes avec
  rappel doigté, tous les 3 jours au plus. La dictée existait déjà dès p1-4.

## Version 0.38.1

- **Dan d'entraînement** (barème Nisshō fourni par l'utilisateur, `core/dan.js`) : ×, ÷ et
  mitorizan, 10 minutes et 300 points chacun ; 60 × de 11 chiffres au total, 60 ÷ de 10, entiers,
  décimaux au millième et montants à l'unité ; 30 mitorizan de 10 lignes de 5 à 10 chiffres
  (85 au total), mêlés comme aux kyū, un résultat négatif tous les 10 problèmes. Seuils par
  épreuve, sans compensation : 準初段 90, 初段 100, 準二段 110, 二段 120… 七段 220, 八段 240,
  九段 260, 十段 290. Écran Épreuves officielles, avec naoshi.
- **Après le 1er kyū** : l'examen de la semaine devient l'examen de dan (vers le prochain dan
  plein) ; les marches d'allure visent ce dan au lieu de s'éteindre.
- **Projection épreuve par épreuve** (Zenkoren et dan) : chaque épreuve a son temps et son seuil ;
  un total global pouvait annoncer « réussi » avec une division trop lente. L'écran des marches
  montre l'épreuve qui bloque.
- Dan Zenkoren (7 min, 40 ×, 40 ÷, 20 mitori, 20 denpyōzan) : non fait, seuils non fournis et
  denpyōzan sur liasses papier.

## Version 0.38.2

Défauts signalés après la 0.38.1.

- **Mini-test en séries planifié en entier** au départ (équilibré sur ses 15 ou 20 calculs, puis
  découpé) : la révision générale (54 gestes) en oubliait un dans 23 % des tests en séries.
- **pa-5 vise ses 34 amis** (les gestes directs viennent d'eux-mêmes) : avec 52 gestes visés et
  15 chaînes à 1 chiffre, presque tous les mini-tests en oubliaient un ; maintenant aucun.
- **Le mot du prof décrit les exercices retenus** dans la séance, au lieu de recalculer son propre
  geste du jour (il pouvait annoncer +8 grand ami quand les blocs portaient sur les petits amis).
- **Délai de l'objectif à votre rythme** : leçons restantes à votre rythme des 4 dernières
  semaines, et temps pour combler l'écart de vitesse avec l'allure du grade (hypothèse : 2 % par
  semaine) ; le plus long des deux. Le repère général ne sert plus que sans mesure.
- **Défaut de 25 min partout** (une durée de planche retombait sur 15) ; la carte « 15 ou 25
  minutes » ne s'affichait jamais aux anciennes sauvegardes (fusion des réglages par défaut).
- **Examen du week-end** : il ne prend la place de la leçon qu'au premier jour pratiqué de la
  fenêtre ; pas fait ce jour-là, la leçon revient et l'examen reste proposé à part.

## Version 0.38.3

- **Dan d'entraînement Zenkoren** (règles et barèmes fournis par l'utilisateur, `core/danZenkoren.js`),
  dans Épreuves officielles quand le système Zenkoren est choisi :
  - 珠算段位 : multiplication, division, mitorizan (obligatoires) et, au choix, denpyōzan et anzan ;
    30 problèmes à 10 points, 7 minutes par matière (anzan : 3). La plus basse note fixe le dan
    (準初段 80 … 十段 280), sur le meilleur score de chaque matière parmi la session et les deux
    précédentes. L'ōyō keisan et le kaihō ne sont pas proposés : le dan se calcule sur les
    matières passées.
  - Denpyōzan : une liasse de 20 bordereaux de 5 lignes, tournée à l'écran (flèches, Page
    suivante / précédente) ; chaque problème additionne une ligne sur 10 bordereaux.
  - 暗算段位 : 40 ×, 40 ÷, 40 mitori de tête, 5 points, 3 minutes chacun, décimaux ; la plus basse
    fixe le grade (準初段 70 … 十段 190), même règle des 3 sessions.
  - Taille des nombres d'après les annales (fournie par l'utilisateur) : 珠算 × 11 puis 12 chiffres
    (6 × 5, 7 × 4 ; 6 × 6, 7 × 5), ÷ 10 puis 11, mitorizan de 10 lignes de 3–6 à 5–10 chiffres ;
    暗算 × 2 × 2 à 4 × 4 et ÷ de 4 à 8 chiffres par blocs, mitori de 3 chiffres sur 5 lignes puis
    des nombres à 4 chiffres et 6 lignes, soustractions sur les 10 derniers. Estimés et signalés :
    part de décimaux, denpyōzan, anzan au choix.
  - Après le 1er kyū Zenkoren : marches d'allure et examen de la semaine vers le dan Zenkoren.
- **Régularité en semaines tenues** (5 jours sur 7) dans la séance et dans Progression ; la série
  de jours reste en info-bulle.
- **Rappel d'export** tous les 7 jours (version navigateur) ; **compte à rebours** (J−n) vers
  l'objectif daté ; **feuille de la semaine** proposée chaque jour dans « Pour compléter » (le même
  sujet toute la semaine, à battre).

## Version 0.38.4

- **Kyū Zenkoren du 3e au 1er : deux matières au choix**, le denpyōzan (liasse de 20 bordereaux
  à l'écran, 15 problèmes, nombres de 3 à 5, 6 puis 7 chiffres) et l'anzan (5 ×, 5 ÷, 5 mitori de
  tête au format du kyū d'anzan Nisshō du même rang, 3 minutes). Cochées (par défaut, choix
  gardé), elles entrent dans l'examen et COMPTENT : 10 justes sur 15 dans chacune. Format estimé ;
  le calcul appliqué n'est pas proposé. Chacune peut aussi se passer seule.
- **Jour d'examen** : quand l'examen prend la place de la leçon, la leçon du jour passe en tête de
  « Pour compléter » et le mot du prof le dit (avant, elle disparaissait des deux listes).
- **Vitesse vers un grade** (objectif daté, allure des épreuves, prochain grade) :
  - les colonnes se mesurent sur les planches AU FORMAT du grade (au moins ses lignes et ses
    chiffres ; médiane des 5 dernières, 3 s de lecture retirées par colonne) ; sans elles,
    l'estimation par geste reste, marquée « à confirmer sur une planche au format » ;
  - × et ÷ jamais mesurés : « pas encore mesurés », plus jamais « vous tenez déjà l'allure ».
- **Mini-test en séries** : une série finie après minuit ne fait plus perdre le plan ; le morceau
  fait passe en tête du plan, la série suivante prend un morceau pas encore fait.
- **Dan d'anzan Zenkoren** : × décimaux exacts à 3 décimales au plus (jusqu'à 9 avant).
- Le barème du dan d'anzan garde 準初段 puis les dan pleins (barème fourni, sans 準弐段 à 準八段).
- Un essai qui fait plus de points ne retire plus une réussite déjà obtenue (record d'épreuve).

## Version 0.39.0

### Lot 1 · Des mesures de vitesse fiables
- **Mesures sur de vraies feuilles** (`core/mesures.js`) : planches, feuilles des marches, × et ÷ au
  format du kyū, premier passage de la feuille de la semaine (« entraînement ») ; examens blancs et
  épreuves (« sous examen »). Chaque mesure garde son format (lignes × chiffres, ou type et chiffres
  au total). Une feuille réussie à moins de 70 % n'est pas une mesure ; une feuille avec de l'anzan
  ou du denpyō non plus.
- **Vitesse au format du grade partout** : allure des épreuves, objectif daté, score projeté des
  marches, choix de la matière du jour (hakari). Les gestes isolés ne servent plus qu'en secours,
  « à confirmer ». Un examen de ce grade de moins de 3 semaines prime (vitesse sous examen).
- **Temps hebdomadaires par format** (gestes et leçons) : les plateaux se comparent à format égal.
- **Projection du délai** : le repère de 2 % par semaine, puis le gain réel lissé sur 6 à 8
  semaines (pente, bornée à 0,5–4 %), d'autant plus pris en compte que les semaines s'accumulent
  (plein poids à 8). Aucun gain sur 3 semaines : « en plateau », pas de date pour la vitesse.
- **Socle** (examen court des premiers grades) : il ne remplace la leçon qu'au premier jour pratiqué
  du vendredi au dimanche ; les autres jours, il attend en tête de « Pour compléter ».
- **p4-4** : lignes de 2 chiffres, premier nombre de 3 chiffres assez grand pour toutes les
  soustractions (avant : 4 chiffres une fois sur deux).
- **Révisions** : une micro-marche de × ou ÷ sort dès que sa leçon complète est validée, une petite
  leçon dès qu'un format plus grand du même type est solide (les zéros gardent leur révision) ;
  les révisions dues se trient par fragilité (fluidité à reprendre, boîte basse) puis par retard,
  3 au plus par séance.

### Lot 2 · La vitesse progresse pendant les leçons
- **Marches anticipées** : marches 1 et 2 dès 70 % des leçons du grade validées, un jour sur deux,
  sur les seules parties (colonnes, ×, ÷) dont toutes les leçons sont validées ; marches 3 à 5 après
  les leçons.
- **Test flash de révision** : 9 justes ET 85 % au moins de la vitesse habituelle (médiane des 10
  derniers essais réussis), jamais plus exigeant que la médaille de la leçon. Juste mais lent : la
  carte reste dans sa boîte, la leçon est « fluidité à reprendre » et passe en priorité dans les
  blocs de vitesse (et le choix de la matière du jour pour × ÷), jusqu'à l'or. Les leçons sorties
  d'une étape sans l'or y passent aussi (la « dette de vitesse »). Révision mélangée : justesse seule.
- **Plateaux** : la détection reste active au-delà du platine tant que le geste n'a pas 10 % de marge
  sur l'allure du grade ou du dan visé. × et ÷ : plateau sur les feuilles mesurées ; la séance
  propose alors 4 blocs de 90 s à 115 % de la meilleure cadence, justesse sur le cumul.
- **Détecteur de recul** : un geste 15 % plus lent deux semaines de suite (10 essais par semaine au
  moins, même format, 6 dernières semaines) déclenche un bloc « réveil ».
- **Feuille de la semaine** au format du grade : environ 7 minutes à l'allure de l'examen ; seul le
  premier passage de la semaine est une mesure.
- **Lièvre au format du grade** : quand la rotation tombe sur les colonnes un jour de vitesse, des
  colonnes de l'examen au tempo imposé, départ à 100 % de la vitesse mesurée, +3 % après chaque
  colonne juste ; la ligne suivante reste visible (lecture anticipée). Les colonnes courtes restent
  pour les jours de volume.

### Lot 3 · Un vrai mode entretien
- **Rotation séance par séance** (`core/entretien.js`) : colonnes, ×, ÷, anzan et flash (et le
  denpyōzan en Zenkoren quand le grade l'a) ; une séance sur deux, la matière la plus en retard.
  Durée : 40 % de l'objectif du jour (5 à 20 min).
- **Examen de la semaine en alternance** : une semaine l'examen complet chronométré (le seul qui
  compte pour le record), l'autre deux sprints de 7 minutes (colonnes, puis la partie la plus
  lente) et la reprise des erreurs.
- **Format des dan après le 1er kyū** : planches d'entretien en colonnes mêlées de 5 à 10 chiffres.
- **Maintien pur** (plus rien à viser) : l'examen complet du week-end, et à tour de rôle un sprint
  sur la matière la plus faible, le rejeu de la planche la plus récente, le flash anzan.
- **Contrôle tous les 90 jours** des leçons acquises à règle rare (négatifs, décimaux, arrondis) et
  de 4 synthèses (p5-5, p8-3, p9-4, p9-6), sauté après une épreuve du mois qui les contenait ;
  raté ou 15 % plus lent : retour en révision (boîte 3).
- **Fiche facultative « deux mains »** en bas des épreuves, à partir de la préparation du 3e kyū,
  sans seuil ni incitation.
- Écartés à la demande : dictée jusqu'à 10 chiffres, tranches de 3 chiffres surlignées.

## Version 0.40.0

### Bugs
- **Écrans vides après un rechargement** (le jour où une leçon était commencée) : la séance
  n'enregistre plus que l'identifiant de la leçon, retrouvée ensuite dans le curriculum (sa liste de
  gestes autorisés revenait vide à la lecture) ; une séance enregistrée illisible est recalculée, et
  la barre de séance ne peut plus empêcher un écran de s'afficher.
- **Faux records des drills** : un temps de moins de 0,15 s par chiffre, ou plus de 3 fois plus
  rapide que la médiane du drill, ne compte pas (ni record, ni médaille, ni validation) ; Entrée est
  ignorée la première seconde après l'ouverture du drill ; l'écran rappelle de remettre le soroban au
  nombre de départ (le drill finit toujours sur le même nombre). Au chargement, les faux records sont
  recalculés depuis l'historique (meilleur temps plausible) et les validations à tort retirées ;
  bouton « Supprimer ce record ».
- **Bouton « Passer le mini-test »** : place fixe, en tête du bandeau ; largeurs stables.
- Les réglages proposés par la séance (lièvre, marathon) ne restent plus dans l'écran libre ;
  une proposition part des valeurs par défaut.
- **Échauffement** : 3 minutes au plus (record de l'élève, sinon temps bronze + 30 %).
- **Plateaux** : à 5 chiffres et plus, les petits amis ne sont plus suivis.
- **Entre deux grades préparatoires** (le suivant pas encore ouvert) : l'examen de la semaine sur les
  leçons validées, avec un score, au lieu de repasser le grade obtenu ou de rien.
- **Contrôle à 90 jours** : chaque synthèse est reliée au grade qui contient son format (p5-5 :
  10e kyū ; p8-3 : 3e kyū ; p9-4 et p9-6 : 1er kyū ; un examen de dan contient tout).

### Lièvre et marathon qui grandissent (`core/rythmeStade.js`)
- Directs et petits amis : lièvre 1 chiffre × 5 lignes, marathon 1 chiffre (30 à 40 lignes) ;
  grands amis : 2 chiffres × 7 lignes, marathon 2 chiffres ; 10e kyū : lièvre 2 ou 3 chiffres × 10
  lignes, marathon 3 chiffres avec sous-total toutes les 10 lignes ; 6e kyū : lièvre au format du
  grade moins 1 chiffre, marathon 4 ou 5 chiffres avec zéros internes ; dan : lièvre 5 à 7 chiffres
  mêlés, marathon 5 à 10 chiffres mêlés, 20 lignes au moins.
- Durée fixe d'environ 3 min 30 : le nombre de lignes (marathon) ou de colonnes (lièvre) suit la
  vitesse mesurée.
- Variantes tournées d'une séance à l'autre : lièvre qui accélère dans la colonne, lièvre contre son
  fantôme (sa meilleure cadence) ; marathon de soustractions en cascade (après p5-4).

### Progression à l'intérieur des leçons (`core/phases.js`)
- Petits et grands amis (p2 à p4), leçons « 2 et 3 chiffres », colonnes d'endurance (p8, p9) :
  un cycle de formats autour du format de RÉFÉRENCE (celui du mini-test, inchangé).
  - Référence → montée (2 chiffres, 7 à 8 lignes ; 3 chiffres pour les « 2 et 3 chiffres ») après
    6 colonnes justes d'affilée à l'allure argent au départ, après 6 colonnes (justes ou non) au
    retour → endurance (10 lignes) après 6 colonnes justes → retour en référence après 6 colonnes
    justes ; montée et endurance rendent la main à la référence au bout de 12 colonnes.
  - Endurance p8, p9 : 6 lignes, 8 lignes, puis 10 lignes (la référence).
  - Filet : 2 colonnes fausses d'affilée → 3 colonnes au format de référence, doigté affiché.
  - Pas de cascades à 2 chiffres et plus avant p5-4 ; option « Je connais déjà : commencer à 2
    chiffres ».
- Seules les colonnes de référence comptent pour la médaille, le coupe-file (15 premières colonnes
  de référence justes au niveau or) et les temps des gestes ; hors référence, une colonne compte
  pour la justesse et la mesure par format.
- Jauge en gestes visés (répétitions × gestes visés moyens d'une colonne de référence) ; mini-test
  ouvert avec la jauge pleine ET au moins 20 colonnes de référence.
- Leçons « 2 et 3 chiffres » : une colonne sur deux à 3 chiffres, en alternance (mini-test compris),
  au lieu d'un tirage au hasard.

## Version 0.40.1

### Leçons à phases (`core/phases.js`)
- **Minimum de colonnes de référence** avant le mini-test : 40 % des répétitions de la leçon (20 pour
  p2 à p4, 12 pour p8, 8 pour p9) au lieu de 20 partout (une leçon p9 de 20 colonnes passait à près
  de 80).
- **Leçons d'endurance** (p8, p9) : la rampe 6 lignes → 8 lignes → 10 lignes est faite UNE fois, puis
  on reste à 10 lignes (la référence) ; une rampe jamais réussie avance d'une marche au bout de
  12 colonnes. Rampe sautée quand la leçon d'endurance précédente est validée à l'argent ou mieux.
- **Filet** au format le plus simple de la leçon : la référence pour les amis, 6 lignes pour
  l'endurance (avant : 10 lignes, plus dur que la phase remplacée). Il se déclenche après 2 erreurs
  de suite SUR UN GESTE VISÉ (erreur localisée sur un autre geste : ne compte pas ; erreur non
  localisée : compte si la colonne contient un geste visé).
- **Jauge pleine** : on ne remonte plus ; la fin de la leçon se fait au format du mini-test (avant,
  l'élève parfait faisait la leçon la plus longue).
- Coupe-file : les 15 premières colonnes de référence, quel que soit le nombre de colonnes faites.
- La ligne du bouton du mini-test est réservée dès le début (« Le mini-test s'ouvrira ici. »).

### Séance
- **Un seul exercice par geste et par séance** hors bloc « automatiser » : sur un geste en plateau,
  le sprint de surcharge remplace le lièvre ; un geste déjà travaillé (ou reporté) n'a plus de bloc
  ni de planche « pour compléter ».
- Plateaux des petits amis ignorés au-delà de 4 chiffres de travail : le plus grand des formats des
  leçons validées et du grade visé (un élève positionné haut n'a pas forcément validé les leçons à
  5 chiffres).

## Version 0.40.2

- **Jauge des leçons à phases** : les gestes visés des colonnes fausses comptent aussi, comme les
  anciennes répétitions.
- **Endurance de p2 à p4** (et des leçons « 2 et 3 chiffres ») : le mini-test demande 6 colonnes
  faites en endurance (2 chiffres, 10 lignes ; justes ou fausses). Garde : gestes suffisants sans
  endurance faite, la référence passe à l'endurance au bout de 6 colonnes (et la montée tout de
  suite), sans devoir réussir la montée.
- **Dette de vitesse** (`core/fluidite.js`) : une leçon de colonnes sort de la liste quand tous ses
  gestes sont en or (les blocs de vitesse les entraînent ; la médaille de la leçon n'avance qu'en
  leçon : avant, une leçon sortie à l'argent y restait pour toujours). Seule une leçon marquée lente
  en révision force la séance en vitesse (avant, n'importe quelle leçon validée sans l'or la forçait :
  plus aucun jour de volume).
- **Dictée** : paliers sur soroban jusqu'à 10 chiffres (5, 6, 8, 10), ouverts selon les chiffres de
  travail ; mode libre de 1 à 10 chiffres.
- **Entre deux grades préparatoires**, objectif court : au premier jour du créneau (vendredi au
  dimanche), la feuille de la semaine entre dans la séance (l'examen blanc reste proposé à part).

## Version 0.40.3

- **Feuille de la semaine dans la séance principale** : une semaine sans examen dans la séance
  (examen blanc proposé à part, ou aucun examen blanc disponible), la feuille de la semaine y entre au
  premier jour pratiqué du créneau (le vendredi si l'on s'entraîne ce jour-là, sinon samedi ou
  dimanche), sauf si elle est déjà faite cette semaine. Elle garde sa place même avec un objectif court
  (le calibrage la renvoyait dans « Pour compléter »). En 0.40.2, elle n'y entrait que si l'examen
  hebdomadaire était proposé à part.

## Version 0.40.4

### Flash anzan (`ui/cadence.js`)
- À l'écran, la cadence se compte en IMAGES : une seule boucle de rafraîchissement
  (requestAnimationFrame), chaque appel est une image ; une image sautée compte quand même (la série
  ne ralentit pas). La fréquence de l'écran est mesurée une fois (médiane de 20 intervalles), mais ne
  sert qu'à convertir les durées voulues en nombres d'images : ce qui est garanti l'est en images.
- Au moins 1 image vide entre deux nombres, réellement affichée (un nombre n'apparaît jamais dans
  l'image où le précédent a été masqué). Au 20e dan à 60 Hz : 100 ms = 6 images, 5 affichées, 1 vide.
- Pendant le flash, aucun élément n'est créé : le nombre et son signe sont créés une fois par écran,
  seuls le texte et la visibilité changent.
- Écran trop lent pour la vitesse (moins de 2 images d'écran vide voulues entre deux nombres, par
  exemple 60 Hz à 200 ms par nombre et en dessous) : un avertissement sous l'exercice, jamais un blocage.
- Sans affichage (tests, onglet en arrière-plan) : minuterie calée sur l'horloge, comme avant.

### Examens et contenus
- Mitorizan : les lignes à 1 chiffre vont de 1 à 9 (le 1 n'apparaissait jamais : le tirage
  commençait à 2, comme pour × et ÷).
- × ÷ du 3e au 1er kyū : 60 % de décimaux dans la seconde moitié (montants arrondis à l'unité), au lieu
  de la moitié. L'allure du 1er kyū en devient un peu plus serrée : le platine de l'échelle avancée
  passe à 0,51 s par chiffre et 1,02 s par produit (0,52 et 1,05 avant).
- Dictée de tête : paliers jusqu'à 3 chiffres × 10 nombres, puis 4 chiffres × 3 et × 5.
- Anzan des gestes directs (p1-a) : tous les gestes directs, en addition et en soustraction, le 5 et
  la pincée (6 à 9) compris (avant : +1 à +4 seulement).

### Leçons
- Phases : sur une leçon d'introduction à 1 chiffre (p2-1, p3-1…), la montée (7 à 8 lignes) et
  l'endurance (10 lignes) allongent la colonne SANS passer à 2 chiffres ; les leçons à 2 chiffres et
  plus (« 2 et 3 chiffres », synthèses) gardent leur format. « Je connais déjà : commencer aux
  colonnes longues » sur ces leçons.
- Coupe-file : 14 justes sur les 15 premiers exercices (au lieu de 15 sur 15), médiane à l'allure de
  l'or.

### Séance
- Ordre des blocs : échauffement, ANZAN, révision, leçon, volume / vitesse.
- Blocs de 5 minutes au moins : l'anzan dure 5 à 8 minutes (15 % de l'objectif) ; un bloc de volume /
  vitesse de moins de 5 minutes (rien n'y est encore fait) passe dans « Pour compléter », la leçon
  reprend le temps. L'échauffement (3 min au plus), les révisions dues et la leçon ne sont pas
  concernés.
- Plus de jeu dans « Pour compléter » à partir du 6e kyū (les jeux restent dans le menu).

## Version 0.40.5

- **Feuille de 10 d'une leçon à phases** : au « Corriger », chaque colonne entre dans la jauge comme
  en mode « Une par une » (gestes visés, colonnes fausses comprises) et compte comme colonne de
  référence (la feuille est au format du mini-test). Avant, la feuille comptait partout (statistiques,
  réussite, vitesse, coupe-file, gestes) sauf dans la jauge et les compteurs de colonnes.
- La feuille n'a pas de colonnes d'endurance : sous le bilan, un message dit combien il en reste et
  qu'elles se font en mode « Une par une ».
- Au-dessus de la feuille : « Les colonnes de la feuille comptent au moment de « Corriger » : une
  feuille abandonnée avant ne compte pas. »

## Version 0.40.6

- **Feuille de 10 avec l'endurance** : tant que des colonnes d'endurance restent à faire (leçons d'amis
  et « 2 et 3 chiffres »), la feuille en contient, 6 au plus, dans une section à part (« Endurance :
  3 chiffres, 10 lignes ») ; les autres sont au format du mini-test. Au « Corriger », les colonnes du
  format du mini-test comptent comme colonnes de référence, celles d'endurance comme colonnes
  d'endurance (hors médaille et hors temps des gestes, comme en mode « Une par une ») ; toutes entrent
  dans la jauge.
- Sur une feuille, le temps se répartit entre les colonnes au prorata de leur longueur (avant : à
  parts égales, ce qui faussait la vitesse d'une feuille aux colonnes de longueurs différentes).

## Version 0.40.7 : variété des colonnes (sens des lignes)

Constat (mesuré) : le générateur construisait déjà chaque ligne tige par tige à partir du total en
cours, dans les gestes autorisés ; le biais venait du SENS des lignes : une ligne qui vise un geste de
la leçon prend son sens, et en p3 tous les gestes visés sont des additions. En p3-4 : 1 % de
soustractions et des colonnes jusqu'à 4 000 ; en p3-1 à p3-3 : 10 à 15 %, aucune sur les dizaines.

- **Part de sens inverse** (`PART_INVERSE` = 25 %, réglage du générateur `partInverse`) dans une
  leçon ou une planche dont tous les gestes visés vont dans le même sens : soustractions dans une
  leçon d'addition (p3, +9 grand ami…), additions dans une leçon de soustraction (p4, −2 petit ami…).
  Le nombre de lignes inverses d'une colonne est fixé au départ et réparti au hasard sur les lignes
  restantes (pas toujours la même ligne). Leçons mixtes et de synthèse : rien ne change. Anzan : rien
  ne change (chaînes courtes).
  - Leçon d'addition : jamais deux soustractions de suite (lignes de préparation et ligne ajoutée
    pour varier le résultat comprises).
  - Leçon de soustraction : les soustractions s'enchaînent librement ; jamais sous zéro.
  - Format de référence à 1 chiffre : la ligne inverse se fait sur les unités, sans emprunt (−1 à −4,
    −5 direct…) ; impossible à cet endroit : la ligne garde le sens de la leçon.
- **Lignes de dizaines** (−10 à −40 dans une leçon d'addition, +10 à +40 en soustraction) : hors
  format de référence seulement (montée, endurance, planches à 1 chiffre), une par colonne au plus, à
  une position tirée au hasard. Planches ciblées : une ligne directe devient, si possible, une ligne
  de dizaines (les derniers niveaux de repli s'en passent).
- Planches ciblées : les lignes directes changent plus souvent de sens que le geste, jamais deux
  lignes de sens inverse de suite (sauf repli).
- **Total plafonné** à une tige au-dessus du format de la colonne (avant : trois) ; le format d'examen
  garde sa règle. Plafond « souple » : une ligne au-dessus n'est prise que si aucune autre n'est
  possible.
- Mesures (200 colonnes) : soustractions en p3-1 de 10 à 24 %, p3-4 de 1 à 24 % ; p4-1, additions de
  12 à 27 % ; aucune soustraction consécutive en p3 ; aucun total sous zéro. La jauge : moins de gestes
  visés par colonne (p3-1 : 2,28 → 1,75) ; l'objectif de la jauge est calculé sur le même générateur,
  il baisse d'autant : la leçon garde à peu près le même nombre de colonnes.
- Planches ciblées : jamais deux colonnes de même forme sur une planche (les niveaux de repli du
  générateur pouvaient en redonner une ; le robot le relevait environ une fois sur 20 avant la 0.40.7) ;
  niveaux de repli sans répétition et sans ligne de dizaines avant d'autoriser une forme répétée.

## Version 0.40.8

- **Quota de lignes inverses dans les planches ciblées** : atteint (25 % des lignes), plus de ligne
  de dizaines ni de ligne directe inverse favorisée. Les planches de petits amis à 1 chiffre, qui
  avaient déjà beaucoup de soustractions d'elles-mêmes, passent de 36-46 % à 25-35 % de lignes
  inverses (le mode « famille » garde ses autres amis, qui portent leurs propres soustractions).
  Dans les leçons, la ligne de dizaines compte dans la part inverse et n'est pas ajoutée quand la
  part est atteinte ; une ligne de préparation de sens inverse compte aussi.
- **Planches de soustraction à 2 chiffres et plus** : le nombre de départ a toujours une tige de plus
  en tête, haute (5 à 9) : −9 grand ami à 2 chiffres passe de 36-45 % à 27-31 % d'additions.
- **Places des lignes inverses uniformes** : le plan (nombre et places des lignes inverses) est tiré
  UNE fois par colonne et gardé d'un essai à l'autre (`planInverses`). Retiré à chaque essai, il
  favorisait les places les plus faciles : en p3-2 et p3-3, la 3e ligne recevait deux fois plus de
  lignes inverses que les autres. Les premiers essais exigent chaque ligne inverse à sa place ; en
  dernier recours seulement, elle est reportée plus loin.

## Version 0.40.9 : les autres amis en endurance

- **Format de référence inchangé** (mini-test, médaille) ; **montée et planches « seul »** : les lignes
  sans geste visé restent des gestes directs (le geste en cours d'apprentissage reste le seul qui
  demande une décision).
- **Endurance** (leçons d'amis et « 2 et 3 chiffres ») : une ligne au plus par colonne avec un AUTRE
  ami déjà appris (petits amis dans une leçon de grands amis, grands amis des leçons précédentes…), à
  une place tirée au hasard. Il ne compte pas dans la jauge (pas un geste visé) ; une erreur sur lui ne
  déclenche pas le filet. Première leçon de petits amis : aucun autre ami, rien ne change.
- **Jamais de combinaison de deux amis ni de cascade avant p5**, dans aucune phase (garanti par les
  gestes autorisés, vérifié par un test sur toutes les leçons de p1 à p4).

## Version 0.40.10 : plus d'autres amis à partir des grands amis, colonnes longues cadrées

- **À partir des grands amis (p3, p4)**, montée et endurance : les lignes sans geste visé deviennent
  des AUTRES amis déjà appris (petits amis, grands amis des leçons précédentes) chaque fois que la tige
  le permet, au lieu de gestes directs de remplissage. Le nombre d'autres amis est tiré pour CHAQUE
  colonne : 20 à 40 % des lignes en montée, 45 à 65 % en endurance (plafond : pas de proportion fixe).
  Ils ne prennent jamais la place du geste visé (sa part ne baisse pas, la leçon ne s'allonge pas) ; de
  préférence un ami après lequel le geste visé reste possible. En leçon d'addition, quand seul le sens
  inverse permet un ami, une soustraction de plus au plus est admise (≈ 30 % au lieu de 25 %) ;
  jamais deux soustractions de suite. En leçon de soustraction, les additions restent à 25 %. Mesure (1 chiffre, endurance) : environ 30 % de
  geste visé, 35 à 50 % d'autres amis, le reste en directs (dont la ligne de dizaines) : à 1 chiffre,
  une tige vide (0) ou presque pleine n'admet souvent aucun autre ami.
- **Référence, mini-test, planches « seul »** : inchangés. **Petits amis (p2)** : inchangé (une ligne
  au plus en endurance) : trop peu d'amis appris.
- **Colonnes longues** (9 lignes et plus) : lignes resserrées, et la page se cale d'elle-même pour
  montrer la colonne entière et la saisie (la case déjà active ne faisait pas défiler la page).

## Version 0.40.11 : endurance à 2 chiffres, première ligne au hasard, pas de 11 à 99

- **Endurance à 2 chiffres** pour les leçons de grands amis à 1 chiffre (p3-1 à p3-3, p4-1 à p4-3) ;
  la montée reste à 1 chiffre (7 à 8 lignes). Les lignes sans aucun ami deviennent rares, le geste
  visé tombe sur l'une ou l'autre tige ; un grand ami peut porter sur les deux tiges (jamais de
  cascade avant p5). Petits amis (p2), « 2 et 3 chiffres » et synthèses : inchangés.
- **Première ligne tirée comme les autres** en montée et en endurance (départ quelconque, puis geste
  visé si la tige le permet, sinon un autre ami ou un direct). Avant, la 1re ligne portait le geste
  visé dans 100 % des colonnes, et la 2e presque jamais. Référence (mini-test) inchangée.
- **Nombres à chiffres identiques** (11, 22 … 99, 333) : écartés au tirage partout (lignes, départ,
  première opération), gardés seulement quand rien d'autre n'est possible ; un au plus par colonne
  dès 2 chiffres (avant : dès 3). À 2 chiffres, ils faisaient 13 à 26 % des nombres.

## Version 0.40.12 : corrections de l'audit 0.40.11, places réservées aux autres amis

**Bugs**
- p4-4 en endurance (10 lignes) : le départ valait 999 dans 100 % des colonnes (borne basse mal
  plafonnée). Il est tiré entre 600 et 999, jamais à chiffres identiques.
- Anzan p4-a (grands amis en soustraction) à 2 nombres : départ à 1 chiffre, aucun grand ami possible
  → toutes les chaînes en mode dégradé. Départ à 2 chiffres quand aucun geste visé n'est possible de 1 à 9.
- Autres amis : décomptés sur la ligne gardée (avant : avant le remplacement d'une ligne redondante).
- Lignes inverses : une ligne inverse posée hors de sa place (dizaines, ami, préparation) libère la
  place prévue et repousse celle d'après (colonnes rejetées pour rien, places favorisées).
- Ligne ajoutée pour un résultat neuf : liste des gestes par ligne à jour, ni répétition ni total nul.
- Planches « seul » et « famille » à 2 chiffres : plus de 44, 88 (le chiffre du geste recopié sur
  toutes les tiges). Départ au format d'examen : pas de chiffres identiques non plus.
- Téléphone : le cadrage d'une colonne longue tient compte de la barre de menu du bas (84 px).
- Générateur : sortie plus tôt de la boucle quand seul un repli est possible.

**Colonnes**
- Autres amis (p3, p4) : PLACES RÉSERVÉES tirées au hasard (45 à 65 % en endurance, 20 à 40 % en
  montée), où l'on ne vise pas le geste visé ; une ligne de préparation devenue ami prend une place
  réservée tirée au hasard. Avant, le geste visé passait toujours devant (60 à 70 % des lignes en
  p3-1 et p4-1 à 2 chiffres).
- Au moins 2 lignes avec le geste visé en montée et en endurance (3 en endurance à 2 chiffres).
- Départ libre aussi en référence (donc au mini-test) et dans toutes les phases des leçons d'amis à
  1 chiffre, petits amis compris : la 1re ligne ne porte plus toujours le geste visé. Au moins 1 ligne
  visée en référence (en exiger 2 sur 4 opérations recréait des places fixes).
- Départ à 2 chiffres (et non 3) en leçon d'addition à 2 chiffres ; un chiffre de plus en soustraction.

**Filet** : en endurance, une erreur qu'on ne sait pas localiser ne déclenche plus le filet.

## Version 0.40.13 : marathon, la tige des dizaines ne bloque plus les grands amis

- Marathon à longueur fixe avec des grands amis : chaque retenue monte la tige au-dessus des lignes
  (les dizaines à 1 chiffre) ; arrivée à 9, la retenue suivante serait une cascade (interdite avant
  p5) : plus aucun grand ami possible, le marathon finissait en petits mouvements sur les unités
  (18 marathons de 40 lignes sur 30 sans grand ami sur les 20 dernières lignes). Désormais une LIGNE
  DE DIZAINES la débloque, marquée « dizaines » : de préférence un ami appris sur cette tige (+60 à
  +90 : la retenue ouvre une 3e tige, les centaines), sinon un geste direct qui la fait redescendre
  (−10 à −90). Symétrique pour les grands amis en soustraction (tige à 0). Jamais deux de suite.
  Mesure : 0 marathon sur 30 sans grand ami en fin de parcours, 5,7 grands amis en moyenne sur les
  20 dernières lignes, environ 2 lignes de dizaines par marathon, aucune cascade.

## Version 0.40.14 : Entrée pour finir une feuille

- Feuilles (planches, feuille de 10, examens) : Entrée sur la question « Avez-vous terminé ? » est
  traitée par la question elle-même (avant : l'activation par défaut du bouton « Oui », qu'un
  raccourci clavier resté actif d'un autre écran pouvait annuler). Entrée hors d'une case (focus perdu
  après un clic ou un défilement) ouvre la question quand toutes les cases sont remplies, et y répond.

## Version 0.40.15 : plus de « Accélérer mes gestes directs » chaque jour

- La vérification de vitesse (une famille plus lente que la suivante) comparait la famille mesurée
  SEULE à la suivante mesurée EN SITUATION (souvent des mesures anciennes, prises dans des colonnes
  courtes). Cas réel : directs seuls à 1,21 s par chiffre (50 CPM), petits amis seuls à 1,17 s, mais
  petits amis en situation à 1,15 s : « Accélérer mes gestes directs » revenait chaque jour, devant
  les grands amis à 28 CPM. Désormais : comparaison seule contre seule quand la suivante a assez de
  mesures seules ; rien à accélérer si la famille n'est pas plus lente (à 10 % près) ou si elle est
  déjà à l'allure de l'or mesurée seule (1,5 s par chiffre).

## Version 0.40.16 : corrections de l'audit 0.40.14

- **Filet** (leçons à phases) : 2 erreurs de suite sur le geste visé, OU 3 colonnes fausses de suite
  quelle qu'en soit la cause. En montée et en endurance (plusieurs amis par colonne, erreur presque
  jamais localisée), une erreur non localisée ne compte plus sur le geste visé. Avant : en montée,
  deux fautes quelconques menaient au filet ; en endurance, il ne se déclenchait presque jamais.
  Message selon la cause.
- **Planches « seul » et « famille » à 1 chiffre** : ±1 petit ami, +3 petit ami, +7 combiné en 5 lignes
  n'avaient presque qu'une forme de colonne et dépassaient le délai (« Ce geste ne permet pas… »,
  planche classique). Désormais : résultats d'opérations mémorisés (générateur 3 à 5 fois plus rapide),
  premier nombre réutilisable aux derniers niveaux de repli, forme déjà présente acceptée au 3e essai,
  colonne allongée d'une ou deux lignes s'il le faut, délai de 2 s.
- **Planches d'addition par rôles** : jamais deux soustractions de suite, et plus de soustraction une
  fois le quota atteint (avant : 34 à 95 paires sur 120 colonnes de +9 grand ami à 10 lignes, 34 à
  42 % de lignes inverses ; maintenant 0 paire, 25 à 30 %).
- **Planches à 2 chiffres** : trois nombres ronds sur quatre écartés (18 à 33 % des lignes → 10 %).
  Colonnes de 8 lignes et plus : le geste 2 à 4 fois, au hasard (avant : toujours 2).
- **Départ libre** étendu à toutes les leçons de colonnes hors format d'examen, hors départ imposé et
  hors zéros (p1, p5-1, p5-2, « 2 et 3 chiffres »…) : en p5-1 et p5-2, la 1re ligne portait le geste
  dans 100 % des colonnes, la 2e jamais. En soustraction à 2 chiffres et plus, colonne courte : départ
  de la longueur des lignes, haut, une tige de plus une fois sur deux.
- **Défilement** : hauteur vraiment visible (clavier virtuel), et le message de correction sous la
  saisie reste visible après une erreur.
- **Feuille de 10 d'une leçon** : colonnes de référence tirées en série équilibrée (chaque geste visé y
  passe), comme en « Une par une ».

## Version 0.40.17 : corrections de l'audit 0.40.16

- **Planches « seul » et « famille » à plusieurs chiffres** : nombres construits TIGE PAR TIGE (une tige
  reçoit le geste du rôle, les autres un chiffre qui y fait un geste direct ; une ligne sur deux amène
  une tige là où le geste suivant sera possible). Avant : 50 nombres au hasard par ligne ; « +1 petit ami,
  3 chiffres, 10 lignes » ne se formait pas en 10 s. Banc de 1 632 planches (34 gestes × 2 façons × 1 à
  6 chiffres × 5, 7, 10 lignes) : 0 planche impossible (14 % avant), médiane 13 ms, pire cas 0,75 s.
- **Planches à 1 chiffre** : la fin de la colonne est vérifiée faisable avant chaque ligne (recherche en
  profondeur), tirage pondéré sans remise, une valeur directe peut revenir une fois en dernier recours ;
  les colonnes suivantes partent du niveau de repli où la précédente a abouti. Colonnes allongées :
  35 % → moins de 2 % ; une ligne de moins est essayée avant une de plus. Résultats : un même total
  deux fois au plus tant que c'est possible ; fin sur le geste évitée à partir de 6 lignes.
- **Planches** : nombres ronds à 2 chiffres pénalisés (±1 grand ami : 31 % → 24 %, les autres 4 à 10 %) ;
  planches d'addition courtes : la ligne inverse passe devant quand il ne reste qu'elle pour tenir la
  part ; planches de soustraction à 7 lignes et plus : jamais deux additions de suite (35-46 % → 29-34 %).
- **Planche « cascades »** : tous les gestes appris permis (une cascade naît d'un grand ami) ; à 1 chiffre,
  directement à 2 chiffres. Elle était toujours impossible.
- **Leçons** : nombres ronds pénalisés (p2-3 18 % → 4 %, p2-6 17 % → 5 %, p4-4 18 % → 8 %) ; 1re ligne
  libre et sans geste visé 4 fois sur 10 quand le départ est posé (ligne 1 visée : p3-1 75 % → 45 %, p4-1
  75 % → 50 %, p4-4 94 % → 64 %) ; p5-4 : départ libre, souvent à 3 chiffres avec un 0 dessous
  (cascades 221/71 → environ 250/145). Colonnes de montée et d'endurance 7 à 10 fois plus rapides à
  créer (75-150 ms → 6-25 ms) : un autre ami impossible n'est plus cherché 2 500 fois.
- **Marathon** : la dernière ligne de la tranche précédente compte ; 8 essais puis tout geste permis
  pour ne jamais redonner le même nombre deux fois de suite.
- **Filet** : une faute hors geste visé coupe la série « deux erreurs de suite sur le geste visé ».
- **Séance** : l'anzan cède sa place quand l'examen (blanc ou complet) remplit déjà l'objectif (vendredi :
  36-37 min → 31 min pour 30). Pas de flash anzan en complément quand la séance a son bloc d'anzan.
- **Roulement des propositions** : planche en complément choisie à tour de rôle parmi les 4 premières
  (une planche faite hier passe en dernier ; un geste qui se trompe garde la tête) ; 3 gestes lents
  au lieu de 2 ; feuille de la semaine, une fois tentée, un jour sur deux. Simulation de 10 jours sur
  une vraie sauvegarde : 4 planches différentes (avant : la même 7 jours sur 10).
- **Téléphone** : la saisie passe avant le haut de la série ; cadrage refait après la mise en page ;
  colonnes longues plus petites sur écran bas (moins de 820, 660, 540 px), et toutes les colonnes sous
  560 px. À 390 × 500, 390 × 664, 390 × 844 : colonne et « Valider » visibles en entier.
- **Planche minutée** (nouveau) : « Planche de 3, 5, 10 ou 15 min » : le nombre de colonnes suit la
  vitesse des dernières feuilles ; les 3 gestes les plus lents (×2,5) et les gestes fragiles (×3) y
  tombent plus souvent, annoncés avant de commencer.
- p9-2 : 14 répétitions (56 min à l'allure de l'or avec 20). Texte « (30 CPM (2,0 s par chiffre)) »
  sans parenthèses doublées.
- **Tests** : un test statistique (lignes de dizaines) qui échouait une fois sur dix par hasard est rendu
  robuste ; mini-test : 6 essais (avant 3) pour placer un geste encore absent en seconde moitié (0 mini-test
  incomplet sur 800). Planche « cascade+ » seule à 1 chiffre : repli vers tous les gestes appris rétabli.

## Version 0.40.18 : drills bloqués, leçons restées sous l'argent

- **Drills** : le compte de validations est RECALCULÉ sur l'historique (passages justes, plausibles,
  sous le temps bronze). Avant, un passage impossible (soroban pas remis à zéro) était soustrait à
  CHAQUE chargement : le compteur retombait à 0 et le drill revenait chaque jour (« 1 × 9 fois », 8
  passages justes sous l'or). Les drills ainsi bloqués se valident à l'ouverture de la version.
  Plus rien à valider qui tienne en 3 minutes : l'échauffement tourne entre les 4 derniers drills
  validés (avant : toujours le dernier).
- **Leçons sous l'argent** (moins de 90 % de justes sur leur PROPRE historique, ou trop lentes pour
  l'argent), même quand leurs gestes sont en or ailleurs : ce qui manque alors, ce sont les nombres
  longs (lecture, tige gardée).
  - Rattrapage dans la séance, juste après la révision, un jour sur deux : 5 minutes d'entraînement
    de la leçon, jusqu'à l'argent (la plus basse d'abord).
  - Porte d'argent avant chaque nouvelle étape : toutes les leçons déjà faites au moins en argent
    (20 jours de pratique au plus, puis on avance quand même). L'or reste visé par la dette de
    vitesse, sans bloquer.
  - Liste des leçons : « à repasser en argent ».
  - Médaille à jour : les calculs des révisions (test flash, révision mélangée) comptent dans
    l'historique de la leçon (avant : figée sur l'entraînement de l'apprentissage).

## Version 0.41.0 : structure des cours (audit 0.40.18)

- **Une seule échelle de kyū** : 20e au 11e kyū (passage de kyū de l'application, plus de « prép. »),
  puis 10e au 1er kyū, obtenus quand les DEUX épreuves sont réussies, Nisshō et Zenkoren (frise :
  « à moitié » quand une seule l'est ; l'examen blanc se passe dans le système qui manque). Les grades
  de flash s'appellent « flash 17e kyū ». (Le Zenkoren a aussi des 15e à 11e kyū, avec × et ÷ dès le
  15e : formats non reproduits, faute de source fiable.)
- **Piste × ÷ en parallèle des colonnes**. La leçon des tables s'ouvre dès les grands amis en
  soustraction ; la multiplication sur le soroban attend les gestes d'addition (grands amis,
  combinaisons, cascades) en argent, la leçon des tables, le diagnostic des 81 produits et 2 produits
  au plus encore faux ou lents (tables chaque jour d'ici là) ; la division attend aussi les gestes de
  soustraction. Les deux pistes alternent d'un jour à l'autre ; les portes se jugent sur la piste.
  « Stratégie d'épreuve » déplacée à la fin de la division. Test de positionnement : × et ÷ en deux
  paliers chacun.
- **Leçons rangées par grade** (« Vers le 16e kyū… », « Vers le 10e kyū : colonnes, ×, ÷ »), ou par thème.
- **Portes** : seuils de justesse par CHIFFRE pour les colonnes longues (argent 0,4 %, or 0,2 %,
  platine 0,1 % d'erreur par chiffre ; inchangé jusqu'à 15 à 25 chiffres) ; 7 jours de pratique au
  plus derrière une porte, puis la leçon suivante s'ouvre et l'ancienne reste en rattrapage ; plus
  d'étape à l'or obligatoire (argent avec le volume partout) ; « encore environ 12 colonnes justes,
  soit 1 séance » ; après un mini-test raté, reprise ciblée de 5 colonnes sur les gestes fautifs ;
  mode précision (rapide mais imprécis : chrono masqué, vérification).
- **Endurance continue** (p5-e7, p5-e8, p5-e) : +1 ligne après 3 justes, −1 après une erreur.
- **Révisions** : boîte à 90 jours, 8 leçons au plus par révision (avant 3), et toutes les leçons
  contrôlées ensuite (90 jours pour les règles rares, 180 pour les autres) : aucune n'est close.
- **Séance** : « Pas le temps ? 5 minutes seulement » ; une phrase « où j'en suis » ; ma semaine
  (équilibre du temps, ce qui manque) et mon mois (leçons prévues, examens) ; termes japonais en
  infobulle ; invitation à importer sa sauvegarde dans une nouvelle copie de la version navigateur.
- **Feuilles et planches** : vérification (見直し) avant correction, chronométrée, avec les fautes
  retrouvées ; option papier aux examens chronométrés ; impression de la feuille seule (Nom, Date,
  Temps ; corrigé sur une page à part) ; colonnes jamais en double ; réglages impossibles grisés
  (pincée en additions seules sans grands amis, décimaux au-delà de 6 chiffres, format des dan) ;
  « planche ajustée : … » quand la planche diffère de la demande ; délai de création 5 s.
- **Divers** : Leçon 0 enregistrée dès « Tout est juste » ; même compte de leçons partout ;
  accessibilité (menu, jauge, objectif, en-têtes) ; durées arrondies ; signe moins homogène ; ÷ par
  11 à 19 toujours à quotient de 2 chiffres ; pourcentages plus variés (bases non rondes, 12,5 %,
  TVA 10 et 5,5 %) ; × et ÷ des petites leçons moins répétés ; test de mémoire visuelle (empan de
  Corsi) qui règle le départ des chaînes d'anzan ; séances de plus de 180 jours fusionnées par jour.

## Version 0.41.1 : piste × ÷ plus lisible, tables plus tôt

- La leçon des tables (« 1 × 1 ») s'ouvre dès « Les paires qui font 10 » (début des grands amis), et non plus
  après les grands amis en soustraction. La séance propose les tables chaque jour pendant les grands amis tant que
  plus de 2 produits sont faux ou lents.
- Le « cours de multiplication » (réflexe de placement) commence au placement du premier produit (p6-0), plus à
  la leçon des tables.
- Liste des leçons : les conditions d'ouverture de la multiplication (puis de la division) sont listées une fois,
  cochées, au-dessus de la leçon qui ouvre la partie ; chaque ligne fermée ne montre qu'un résumé court
  (« attend : 3 leçons de gestes d'addition en argent, … ») ou la leçon d'avant.

## Version 0.42.0 : vitesse grade par grade (audit 0.41)

- Mini-test : 80 % de la cadence de l'examen du premier grade qui exige la leçon (`PART_CADENCE_LECON`, avant 70 %).
- Médailles des leçons après le 6e kyū : l'argent = la vitesse du mini-test (allure du grade préparé), l'or 80 % de ce
  seuil (jamais plus facile que l'or de l'échelle), le platine 80 % de l'or. Avant le 6e kyū : 3 s par chiffre, inchangé.
  Seuils en s par chiffre : p8-t1 3,0 ; p8-1 et p8-2 2,67 ; p8-3 2,04 ; p8-3c 1,56 ; p9-1 et p8-n2 1,00 ; p9-2 0,71
  (`minitest.seuilVitesseLecon`, inscrit dans `curriculum.evaluerLecon` sans import circulaire).
- Nouvelle leçon p8-3c « 6 et 7 chiffres, 10 lignes (format du 3e kyū) » entre p8-3 et la suite, exigée au 3e kyū.
  p8-3 prépare le 4e kyū (contrôle de synthèse : p8-3 au 4e, p8-3c au 3e).
- Mini-test par chiffre : réussites exigées = ⌊15 × justesse de l'argent pour la longueur des colonnes⌋, 10 au moins
  (13 jusqu'à 30 chiffres par colonne, 12 à 40 et 55, 11 à 75, 10 à 95).
- Mode précision : seulement plus rapide que 60 % du seuil de la leçon et sous la justesse de l'argent ; 3 séances au
  plus par leçon (`paliers[id].precision`) ; chrono visible, objectif chiffré.
- Pistes : `parcours.choisirPiste` suit les leçons qui manquent au prochain grade (que des × ÷ : × ÷ ; que des
  colonnes : colonnes ; sinon un jour sur deux ; la leçon des tables alterne toujours ; une leçon commencée d'abord).
- Porte × ÷ : les leçons de gestes doivent être validées ; leur argent n'est attendu que 7 jours de pratique après la
  validation (`JOURS_PORTE_MULDIV`), ensuite rattrapage. Les conditions sur les tables restent entières.
- Bugs : coefficients des pourcentages en entier (0,125 ; 1,055) et « 12,5 % » ; planches : 5 s au total pour toutes
  les tentatives (dernier repli : 1 s), affichage « Préparation de la planche… » ; contraste ≥ 4,5:1 (cartes
  atténuées, gestes pas vus) ; Ctrl+P imprime la feuille seule (beforeprint) ; Soroban.html retiré du dépôt.

## Version 0.42.1 : sortie d'une leçon bloquée (audit 0.42)

- `parcours.leconBloquee` : une leçon commencée avec 3 mini-tests ratés (`paliers[id].echecsTest`) ou 7 jours de
  pratique depuis son début perd la priorité « leçon commencée » de `choisirPiste` ; les pistes alternent, et la
  séance la propose chaque jour en rattrapage (5 min) jusqu'au mini-test réussi.
- `choisirPiste` regarde le grade à PRÉPARER (`gradeAPreparer` : premier grade dont les leçons ne sont pas toutes
  validées), et non le prochain grade réussi à l'examen.
- Séance : « l'examen vous attend » seulement si le plan le propose ; sinon « l'examen se passe quand vous voulez »
  et un lien pour le passer.
- Planches : la première tentative prend 60 % du budget de 5 s ; un repli identique à la tentative précédente est sauté.
- Textes : en-tête des leçons (réussites exigées selon la leçon), « Anzan : Anzan : » dans Apprendre, README
  (Soroban.html), en-tête de colonne « À faire » dans Progression.

## Version 0.43.0 : leçons qui résistent, cascades construites (audit 0.42.1)

- `choisirPiste` : quand la leçon désignée (par le grade à préparer ou l'alternance) est bloquée, l'autre piste avance,
  sur les leçons du grade suivant s'il le faut ; la leçon bloquée reste en rattrapage 5 min par jour.
- Séance : une leçon n'apparaît qu'une fois (le rattrapage saute quand la leçon est déjà au plan).
- Leçons de découverte (`decouverte: true`, p8-n et pd-1) : allure du grade précédent (p8-n 1,56 s, pd-1 2,04 s par
  chiffre) ; les leçons de format qui suivent gardent l'allure de leur grade.
- Mini-tests : 2 par jour au plus sur une leçon non validée (`MINI_TESTS_PAR_JOUR`, un test en séries compte une fois) ;
  après un échec pour lenteur, l'écart au seuil et la tendance des derniers essais (`paliers[id].essaisTest`), et le
  lièvre au format de la leçon, de l'allure mesurée vers l'allure visée (+3 % par colonne juste).
- Générateur : la retenue / l'emprunt en cascade est construit (`chiffresCascade`) au lieu d'être cherché au hasard ;
  `cleDe` mis en cache ; une soustraction d'un nombre plus long que la valeur n'est plus tentée. 10 colonnes d'additions
  de 8 chiffres sur 10 lignes : 5,6 s → 0,9 s ; emprunts en cascade à 5 chiffres : 23 s → 0,7 s.
- Flash anzan : les 20 derniers flash ratés sont gardés (`flashRates`) et se rejouent à leur vitesse ; juste, un flash
  sort de la liste.

## Version 0.43.1

- Leçons de découverte : pd-3 (multiplier des décimaux) et pd-4 (diviser des décimaux) à l'allure du 4e kyū
  (4,07 s par produit) ; pd-5, pd-6 et p8-2 gardent l'allure de leur grade.
- Test des nombres ronds (0.40.17) stabilisé : 240 colonnes, seuil 13 %.

## Version 0.44.0 : voix, vérification, cas limites

- Lecture à voix haute des colonnes pendant l'entraînement des leçons de colonnes (« Lire à voix haute », réglage
  `voixLecons`) : les yeux restent sur le soroban. Allure (`core/voixLecon.js`) : départ 5 % plus vite que l'allure
  habituelle de la leçon (ou l'allure gardée `paliers[id].allureVoix`, 5 % plus lente) ; +3 % par colonne juste, −8 %
  par erreur, deux erreurs de suite : retour à l'allure habituelle ; plafond : l'or de la leçon ; plancher : l'allure
  habituelle. Débit de la voix jusqu'à 1,6 ; quand la voix ne suit plus, l'allure n'accélère plus et l'écran le dit.
  « Répéter la colonne », « Voir la colonne » (compte comme une aide). Le temps de ces colonnes n'entre ni dans les
  vitesses ni dans les gestes ; la justesse et le volume comptent. Le mini-test reste à l'écran.
- Vérification (見直し) : leçon à lire p5-v « Vérifier vite, sans tout refaire » (contrôle des unités, ordre de grandeur,
  preuve par 9, colonnes douteuses, recalcul de bas en haut ; quiz), hors des prérequis d'examen ; jeu « Juste ou
  faux ? » (`core/controles.js`, 60 s, J / F) ; feuilles : case « ? » pour marquer une colonne douteuse, bandeau qui dit
  quoi faire pendant la vérification, bilan des colonnes marquées.
- Pièges (`generateur.estPiege`, `piegesLigne`), selon la liste de l'élève : petits amis +1 sur 4, −1 sur 5, +4 ;
  grands amis ±5, +1 sur 9, −1 sur 0, +6 à +9 sur une tige sous 5, −6 à −9 sur une tige à 5 ou plus ; tous les
  combinés ; sur la tige de gauche, retenue sur un 4, emprunt sur un 5, retenue sur un 9 et emprunt sur un 0
  (cascades) ; un combiné avec une retenue sur un 4 compte double. Surpondérés LÉGÈREMENT, pendant l'entraînement des
  cours seulement (`ctx.pieges` depuis modules/lecons.js ; pas le mini-test, ni les révisions, ni les planches) :
  position du geste visé ×2 sur une tige piège, +1,5 point par piège de la ligne (2 au plus), +2 à la ligne qui
  prépare un piège du geste le moins vu. Lignes avec un piège : p3-4 40 → 51 %, p4-5 67 → 79 %, p5-5 81 → 94 %.
  L'équilibre entre gestes d'une leçon est conservé (test d'équilibrage).

## Version 0.44.1 : les cas qui piègent expliqués, colonne visible pendant la voix

- **Les cas qui piègent** (`core/piegesCours.js`) : dans « Comprendre » de chaque leçon d'addition et de
  soustraction (p2-1 à p5-5), une carte explique les cas surpondérés de la leçon (la liste de la 0.44), avec un
  exemple et un bouton « Voir le geste » qui le joue dans le panneau de démonstration. Un exemple n'est donné que
  s'il peut arriver dans la leçon (la tige de gauche à partir des cascades, les doubles pièges en révision
  générale). Un test vérifie le calcul de chaque exemple, qu'il est bien un piège et qu'il est possible dans la leçon.
- **Voix en leçon** : la colonne reste affichée pendant la lecture, la ligne lue surlignée ; le bouton « Voir la
  colonne » disparaît. Les colonnes lues restent hors des vitesses (c'est la voix qui donne l'allure).

## Version 0.45.0 : retenir les tables, séance qui garde son plan

- **Bug : le bloc « Volume, vitesse, réflexes » disparaissait en cours de séance.** Un point fait en plus (une
  révision) gardait son temps ; recalculé, le budget ne laissait plus assez au bloc de volume, qui passait sous
  5 minutes et partait entier dans « Pour compléter ». Désormais, une séance commencée garde les points prévus au
  début (`prevus`, `minutesPrevues`, enregistrés par `commencerSeance`), avec leurs durées ; les exercices du bloc
  sont repris par leur identifiant (`exercicesBloc({ imposes })`) ; un point nouveau, pas encore fait, va dans
  « Pour compléter ». Les séances commencées avant la 0.45 gardent l'ancien calcul.
- **Retenir un produit** (`core/memoTables.js`, `ui/retenir.js`, Tables → « Retenir (sans chrono) ») :
  - déclenché par les erreurs : au moins 2 fautes sur les 6 derniers essais (comptés après un « retenu ») ;
  - sans chrono, sans erreur : le produit, son repère (une astuce pour chacun des 36 produits) et ses voisins à ne
    pas confondre (le plus proche par le résultat, le plus proche dans la même table, et la mauvaise réponse la plus
    fréquente de l'élève, désormais enregistrée : `tables[cle].fausses`) ; à recopier, puis caché ; « Je ne sais
    pas » (touche ?) redonne la réponse ;
  - répétition progressive : le produit revient entre 1, 2, … 5 produits sûrs (les voisins sûrs d'abord) ; raté, on
    le revoit et le palier recommence ; 3 produits nouveaux par jour au plus ;
  - les jours suivants, une question à froid : juste du premier coup 3 jours différents → retenu ; raté → on
    repart de zéro et il est réappris le jour même ;
  - la phrase dite à voix haute (« 7 fois 8, 56 », réglage `voixTables`) ;
  - tant qu'il n'est pas retenu, le produit sort du criblage, de l'acharnement, des « plus lents » et des tables
    mélangées ; la séance propose « Tables · retenir » chaque jour à la place des tables de vitesse ; la page
    Révisions le signale.

## Version 0.46.0 : gestes directs mesurés seuls, anzan par paliers, acharnement de mémoire

- **Temps des gestes** (`progression.noterGestes`) : le temps d'une colonne ne compte que pour son geste le plus
  difficile (direct < petit ami < grand ami < combiné < cascade) ; les autres gestes de la colonne gardent la
  justesse. Avant, un geste direct prenait le temps des colonnes de grands amis où il se trouvait (directs en
  argent, petits amis en or, « réveil · +1 direct : ralenti de 43 % »). Correction unique (`corrigerDirects`,
  `correctifs: ['directs-0.46']`) : l'historique des gestes directs reprend leurs mesures seuls (`isole`), leurs
  semaines repartent. Le détecteur de recul (`reculs`) ignore les gestes directs.
- **Anzan par paliers** (`chaineAnzan`, `imageChaine`) : 6 calculs au moins à chaque longueur ; +1 quand 5 des 6
  derniers sont justes dont 3 sans image ou presque (≤ 0,15) ; −1 seulement après 2 erreurs sur les 4 derniers ;
  l'image revient estompée à chaque nouvelle longueur et s'efface avec les réussites à cette longueur (avant : par
  les réussites cumulées de la leçon) ; reprise à la dernière longueur bien tenue. Simulation (87 % de justes) :
  18 changements de longueur sur 200 calculs, contre 55 avant.
- **Acharnement de mémoire** (`creerAcharnementMemo`, `ui/retenir.js`) : rappel à froid des produits de la
  dernière séance ; un seul produit nouveau par jour, aucun tant que 3 produits en cours ont moins de 2 jours
  réussis ; le produit difficile (nouveau, raté au rappel ou appris aujourd'hui) revient après 3, puis 4, 5, 6, 7
  questions, 5 réussites d'affilée pour le jour ; raté, il est revu (à recopier) et repart à 3 ; les produits en
  cours reviennent au milieu (2 réussites chacun) ; les produits sûrs remplissent, chronométrés (ils
  s'accélèrent) ; 80 questions au plus. Une séance quittée en cours de route est enregistrée.


## Version 0.47.0 : simulation d'élèves, batterie de tests, séance qui garde son plan

- **Simulation de parcours** (`tests/outils/simulateur.mjs`, `tests/outils/simulation.sim.js`) : 3 profils (rapide :
  97 % de justes, 0,75 du seuil de vitesse, tous les jours, 30 min ; lent : 88 %, 1,25 du seuil, 9 jours sur 10,
  20 min ; irrégulier : 92 %, au seuil, un jour sur deux, 15 min, abandons en cours de séance) × 3 départs
  (débutant, intermédiaire jusqu'aux grands amis, avancé jusqu'au 5e kyū). Chaque jour : le vrai plan, puis
  chaque point fait comme l'écran l'enregistrerait, et le plan recalculé. Invariants : pas d'exception, pas de
  texte parasite, durées valides, pas de point en double, séance qui tient dans l'objectif, point fait marqué
  fait, point prévu jamais disparu, séance qui se termine, un geste rappelé une fois par jour. Mis au point sur
  8 graines × 90 jours ; le test tourne 45 jours sur une graine fixe (`npm run test:masse`, avec la batterie, dans une étape à part de la CI : leur charge faisait dépasser leur délai aux tests de vitesse).
- **Bugs trouvés par la simulation, corrigés :**
  - la décision du jour (« Automatiser… », leçon pas encore commencée) était recalculée après chaque exercice :
    le bloc pouvait changer ou disparaître en cours de séance. Elle est figée pour la séance (une leçon pas
    commencée et validée ailleurs cède seulement la place) ;
  - leçon validée en cours de séance : le geste figé du bloc était recalculé, ses exercices disparaissaient
    (`exercicesBloc` garde le geste figé avec `imposes`) ;
  - un point prévu qui n'est plus proposé (rattrapage d'une leçon débloquée…) reste affiché, tel qu'au début,
    jusqu'à ce qu'il soit fait (`pointsPrevus`, `faitGenerique`) ;
  - un socle réussi faisait croire à une séance remplacée par l'examen (le grade obtenu change l'examen de la
    semaine) : les points de volume partaient dans « Pour compléter » ;
  - un même geste visé deux fois dans la séance (lièvre et marathon d'emprunts en cascade) : `gesteDe` ;
  - « Planche « +null parmi les cascade » » dans « Pour compléter » (cascades sans voisins) ;
  - élève lent bloqué sans fin (25 jours et plus sur « Ajouter 1 à 4 ») : au 3e mini-test raté pour la seule
    vitesse, la leçon est validée avec une DETTE DE VITESSE (`valideeAvecDette`, `validerAvecDette` : marquée
    « fluidité », reprise dans les blocs de vitesse jusqu'à l'or) ;
  - séances de 6 minutes pour 20 au tout début : le bloc de volume prend les gestes de la leçon en cours.
- **Robot sur progressions simulées** (`scripts/verifier-sauvegardes.cjs`, `SIM_SORTIE`) : les 9 progressions
  après 60 jours, toutes les pages et cartes, la séance, les onglets de la leçon en cours, tables, révisions
  (320 écrans). Trouvé : un onglet demandé que la leçon n'a pas (« Reconnaître » sur les paires) plantait l'écran.
- **Batterie de tests en masse** (`tests/outils/batterie.sim.js`, `npm run test:masse`) : intégrité du parcours ; chaque leçon 150 fois
  (énoncés justes, totaux partiels jamais négatifs, formats, gestes permis) ; chaque grade 40 fois (Nisshō,
  Zenkoren, dan : nombres de problèmes, lignes, chiffres, justesse) ; décimaux conformes aux sujets modèles ;
  chaîne d'anzan, acharnement de mémoire, verdict du mini-test et dette de vitesse tirés des milliers de fois.

## Version 0.48.0 : corrections de l'audit indépendant 0.47.0

Audit sans orientation (prompt « zéro influence ») : moteur de gestes vérifié contre un simulateur de perles
indépendant (4 millions d'opérations, aucune divergence), 300 000 problèmes d'examen, formats officiels
conformes. Les défauts étaient dans le planificateur, le début du parcours, la mesure des faiblesses et la
sauvegarde. Tous les points retenus sont corrigés :

- **Contrôle à 90 jours** : `enregistrerControle` appelée sans être importée (`ReferenceError`, rien
  d'enregistré, le contrôle revenait sans fin). Corrigé, vérifié dans Electron (10/10, carte notée). Garde-fou :
  **ESLint** (`npm run lint`, `no-undef` et code mort, zéro avertissement) avant les tests en CI ; 25 restes de
  code mort retirés ; le test de mémoire visuelle (`corsi.js`) s'arrête quand on quitte l'écran.
- **Import « fusionner »** : ne fusionnait que 6 catégories (tables, mémoire des tables, drills, planches,
  mesures, lièvre, volume… perdus). Désormais tout : absent ici, repris ; listes réunies sans doublon ;
  dictionnaires, l'entrée la plus fournie ; réglages, séance et avis de l'appareil actuel.
- **Médailles des gestes directs** : régression de la 0.46 (le temps d'une colonne n'allant qu'au geste le plus
  dur, un direct presque toujours mêlé à des amis n'avait plus de temps : des milliers d'essais justes, et
  pourtant le bronze). `ajouterEssai` retire d'abord les essais SANS temps tant que les mesures ne remplissent pas la
  fenêtre ; `evaluer` prend les dernières mesures connues quand les récentes manquent ; `retimerDirects`
  (une fois) remet les mesures des colonnes de directs seuls (`isole`).
- **« Ajouter 1 à 4 » et « Retirer 1 à 4 »** : `vus` démarrait avec TOUS les directs, si bien que ces leçons
  en cumul posaient la céleste et la pincée avant leur leçon (26 % et 56 % des colonnes) ; et +4 n'était
  jamais posé en p1-1 (sur une tige, après +4, plus aucune addition n'est possible). Nouveau générateur
  `colonnesDirectes.js` : toutes les suites possibles sur la tige des unités, le geste tiré d'abord (à parts
  égales, poids adaptatifs), puis la colonne la plus longue qui le contient, hors formes récentes ; premier
  nombre à une ou deux tiges. Mesuré : chaque geste visé dans 25 % des colonnes environ, aucun geste non enseigné.
- **Erreurs probables** : une colonne fausse sans erreur localisable n'était notée nulle part (presque aucune
  erreur par geste chez un élève qui ratait pourtant des colonnes : le ciblage par geste était aveugle). Le ou les gestes
  les plus durs de la colonne reçoivent une erreur PROBABLE (partagée), effacée de 0,15 par colonne juste,
  annulée si l'élève désigne la ligne ; un premier soupçon localisé en est une aussi. Elles comptent pour moitié
  dans la dette du CIBLAGE (`detteEffective` : tirage deux fois plus, « à retravailler »), jamais dans la
  justesse ni les médailles.
- **Diagnostic des tables jamais en bonus** (`garder`) : porte de toute la piste × ÷, il partait dans « Pour
  compléter » (budget, bloc trop court, séance courte) ; l'élève qui ne fait que l'essentiel finissait les
  colonnes jusqu'au 1er kyū sans jamais ouvrir la multiplication. Et pas de réflexe de placement d'une leçon
  dont la porte × ÷ est fermée quand la piste des colonnes est devant (`placementDuJour`).
- **« Demain : … »** calculé comme le plan de demain (piste du jour suivant, portes) : avant, la leçon de la
  piste du jour, quand le plan du lendemain proposait l'autre piste. « N révisions » devient « N leçons à réviser ».
  Première leçon de la piste × ÷ : « Première leçon de la piste multiplication et division : elle vient de
  s'ouvrir » (avant : « On commence le parcours »).
- **Anzan** : jauge pleine, le point de la séance mène au mini-test (avant : l'entraînement seul, la jauge
  dépassée plusieurs fois sans qu'aucun mini-test soit proposé).
- **Grades de dan Nisshō** : 準四段, 準五段, 準六段 retirés (un ancien grade obtenu compte pour le dan plein
  en dessous).
- **Sauvegarde** : forme vérifiée au chargement (`reparer`) : une partie au mauvais type est remise à zéro, le
  reste gardé, l'élève prévenu (avant : écran blanc) ; un fichier qui n'est pas une progression aussi. Les avis
  (sauvegarde illisible mise de côté…) s'affichent sur l'écran d'accueil (avant : jamais). Copie du jour datée
  en heure locale (`main.cjs`).
- **Petites incohérences** : objectif de la jauge indépendant des colonnes déjà tirées (`objectifLecon` sur une
  mémoire neuve : p3-4 donnait 218, 220 ou 223) ; « depuis lundi 2 / 5 jours » et « Bilan des 7 derniers jours »
  (deux fenêtres, deux noms) ; en-têtes des révisions (6 boîtes, sortie à J+90).
- **Simulateur fidèle** (`tests/outils/simulateur.mjs`) : les 6 remarques de l'audit. Erreurs et vitesse par
  famille de gestes, en valeur absolue, avec apprentissage ; une colonne fausse donne une réponse vraisemblable
  (±5, ±10, ±1 sur une tige), localisée ou non par le vrai diagnostic ; vraie porte du mini-test
  (`testOuvertLecon`, coupe-file) et 2 mini-tests par jour ; phases réelles (`apresColonne`, `noterPhaseLecon`) ;
  leçon menée pendant le temps prévu. Limites : mini-tests longs passés d'un bloc (pas en séries) ; les autres
  modules enregistrent une séance type.
  Campagne 0.48 (6 profils × 3 départs × 2 graines × 90 jours, 36 parcours) : aucune anomalie ; la piste × ÷
  s'ouvre pour les débutants entre le jour 29 (rapide) et le jour 89 (10 min par jour) ; pas encore au jour 90 pour l'élève
  qui pratique un jour sur deux (il en est aux petits amis). Reste ouvert (repli de l'élève
  en échec répété, à concevoir) : un élève imprécis ou à 10 min par jour peut rester 40 à 60 séances sur
  « 5 et 6 chiffres, 10 lignes » (p8-3), 30 à 60 mini-tests ratés.
- **Non retenu** (choix de l'élève) : grade validé avec Nisshō ET Zenkoren ; « septante, huitante, nonante »
  par défaut. Reportés : repli de l'élève en échec répété, allègement de l'écran d'exercice, générateur aléatoire
  passé en paramètre, équivalences « ≈ kyū » des médailles mesurées sur des colonnes courtes.

## Version 0.49.0 : repli de l'élève en échec, écran d'exercice allégé, vérification (見直し)

- **Repli de l'élève en échec de JUSTESSE** (`core/remediation.js`). L'échec de vitesse avait sa dette (0.47) ;
  l'échec de justesse ne changeait rien (mêmes colonnes, même test). Désormais :
  - au 2e échec de justesse (puis à chaque échec), **diagnostic** du mini-test raté : un geste dans la moitié
    au moins des colonnes fausses (localisé, ou le plus dur de la colonne) → « geste » ; réponses rapides (85 %
    du seuil au plus) → « précision » ; colonnes de 15 chiffres et plus → « longueur » ; sinon « précision » ;
  - **remédiation** avant le mini-test suivant, d'environ 5 minutes (le nombre de colonnes suit leur longueur :
    20 colonnes courtes, 5 colonnes de 10 lignes à 6 chiffres) et plafonnée à 3 fois cette durée : geste six
    fois plus fréquent ; colonnes raccourcies de 2 lignes qui regagnent une ligne toutes les 3 justes de suite ;
    colonnes justes d'affilée en relisant (10 courtes, 3 longues). Colonnes hors format : ni médaille, ni
    colonne de référence. Le mini-test attend la fin de la remédiation ;
  - **dette de justesse** (choix de l'élève : 85 %) pour les leçons de FORMAT seulement (aucun geste nouveau :
    révision générale, endurance, colonnes longues, × ÷ au format d'examen) : au 5e échec de justesse, si les 30
    dernières colonnes d'entraînement sont justes à 85 %, la leçon est validée et revient en rattrapage jusqu'à
    l'argent. Au mini-test, 85 % vaut déjà la réussite (13 sur 15 = 87 %) : c'est donc l'entraînement qui compte.
  - Simulation ciblée (6 profils en difficulté × 2 graines × 90 jours) : 20 à 50 % de mini-tests ratés en moins
    (un test ne se repasse plus aussitôt), aucune anomalie ; mais la durée des blocages ne baisse pas (elle
    s'allonge pour les élèves moyens sur « 5 et 6 chiffres, 10 lignes »), et aucune dette de justesse : l'élève
    simulé ne progresse que par le volume (le simulateur ne sait pas représenter l'effet d'un travail ciblé), et
    il plafonne vers 70 % de colonnes justes à ce format, où les passages se faisaient surtout « à la chance ».
    À recalibrer sur des données réelles.
- **Erreurs de lecture du résultat** (`core/lectureResultat.js`) : deux chiffres voisins inversés, un zéro sauté
  ou ajouté : aucun geste ne l'explique ; la colonne n'accuse aucun geste et l'erreur compte comme erreur de
  lecture. Touche « Mon soroban était juste » (L) après une colonne fausse (entraînement, mini-test, révision) :
  erreur de lecture, erreurs probables de la colonne annulées.
- **Vérification (見直し)**, le mercredi et le samedi, 4 à 9 minutes (`modules/minaoshi.js`, `core/minaoshi.js`) :
  le but n'est pas de refaire ses erreurs mais de les DÉTECTER vite en examen :
  1. lecture éclair : un soroban de 5 à 10 chiffres affiché moins d'une seconde ; pièges de lecture dosés (5 et
     0, zéros internes, 4 et 9, chiffres répétés) ; affichage qui raccourcit, un chiffre de plus après 3 justes
     de suite ; chaque erreur classée (céleste, zéro, inversion, longueur) avec la technique de lecture ;
  2. juste ou faux chronométré (contrôles des unités et de l'ordre de grandeur) : 12 s par colonne au départ,
     une de moins à chaque bonne réponse (4 au plus court) ;
  3. mini-feuille de 5 colonnes à 90 % du temps, puis une relecture courte ; bilan : fautes détectées,
     manquées, bonnes réponses changées à tort, effet net de la relecture.
  Plus de lecture la fois suivante si les erreurs de lecture dominent ; niveau repris d'une séance à l'autre.
- **Écran d'exercice allégé** : mode concentration (dès la première réponse, l'en-tête se replie en une ligne :
  la leçon, l'entraînement en %, « Tout afficher » ou Échap) : l'énoncé commence à 118 px au lieu de 321 (1280 ×
  800) ; jauge en clair (un pourcentage, 100 % : mini-test ; le détail au survol) ; phases en mots simples
  (« colonnes plus longues », « 3 colonnes plus simples, avec le doigté ») ; chiffres plus gros en exercice
  (2,6 rem, 2,1 rem pour les colonnes longues, quel que soit le thème) ; correction à côté de l'énoncé sur écran
  large.
- **Hasard en un seul point d'entrée** (`hasard.alea`), voir le tableau en tête.

## Version 0.50.0 : vérification plus progressive, divisions au compte officiel, coût des gestes

- **Vérification (retour de l'élève sur la 0.49)** :
  - lecture éclair : départ à 3 chiffres affichés 2 s, sur un soroban de 3 tiges de plus que le nombre (13 tiges
    d'office : 4 erreurs sur 10 étaient des longueurs fausses, on cherchait le début du nombre) ; un chiffre de
    plus après 3 justes de suite à 1,2 s au plus, un de moins après 2 erreurs de suite ; niveau repris, un cran
    plus bas sous 60 % ; les niveaux de la 0.49 ne sont pas repris ;
  - juste ou faux : la méthode sur un exemple avant de commencer (sans chrono), la correction en deux étapes
    (unités, ordre de grandeur) avec la colonne, et le détail de la dernière erreur au bilan ; 20 s par colonne
    au départ (5 à 25) ;
  - mini-feuille : UN chrono (allure de l'élève sur des colonnes du même genre, médiane de ses 5 dernières
    mesures, plus 25 % pour relire) ; sous chaque réponse « Bonne » / « Fausse » ; bilan : erreurs détectées
    (jugée fausse, ou corrigée), manquées (une colonne fausse non jugée l'est aussi, choix de l'élève), fausses
    alertes, bonnes réponses cassées, non jugées ;
  - bug : le bilan pouvait s'enregistrer deux fois (bouton encore actif après le chrono) ; le doublon de la
    0.49 est retiré une fois au chargement (`dedoublerVerifications`).
- **Divisions à virgule des examens** : le générateur fixait le dividende, pas le compte 法商 ; 15 % seulement des
  divisions à virgule le tenaient. Règle relue sur le sujet modèle officiel du 2e kyū (38,55423 ÷ 0,0817 =
  471,9 : 4 + 4 ; 5,624129 ÷ 0,291 = 19,327 : 3 + 5 ; 0,755044 ÷ 0,78462 = 0,962 : 5 + 3 ; 567 ÷ 0,0625 = 9 072 :
  4 + 4) : chiffres écrits, sans le « 0, » de tête, quotient tel qu'il s'écrit. 100 % désormais
  (`chiffresEcrits`, `divisionAuCompte`). Les sujets du 3e au 1er kyū sont un peu plus légers : allure du 1er kyū
  0,59 s par chiffre (0,57 avant), seuils des leçons au format du 3e kyū 1,69 s (1,57), platine avancé 0,53 s.
- **Leçons d'un ami à un chiffre** (« +4 et +3 », « −9 et −8 »…) : le geste visé ne tombait que sur 27 à 41 % des
  lignes. Nouveau générateur (`genererColonneAmi`) : les PLACES du geste visé d'abord (2 sur 4 lignes le plus
  souvent, au hasard), puis une colonne qui les respecte (recherche en profondeur), les autres lignes en gestes
  directs ; pièges du cours en premier ; pas d'aller-retour, jamais deux lignes de l'autre sens de suite ; départ
  à deux chiffres pour les grands amis en soustraction. Mesuré : 38 à 50 % des lignes (1,5 à 2 gestes visés par
  colonne), places réparties. L'objectif de la jauge suit (plus de gestes par colonne).
- **Coût de chaque famille de gestes** (`core/coutGestes.js`) : le temps d'une colonne est mesuré, pas celui d'un
  geste. Les 300 dernières colonnes justes (chiffres, gestes par famille, secondes) donnent, par moindres carrés
  positifs, le temps d'un chiffre en geste direct et le surcoût d'un petit ami, d'un grand ami, d'un combiné,
  d'une cascade (une famille vue moins de 15 fois n'est pas estimée). Affiché dans Progression ; le constat du
  jour (« c'est là que vos colonnes ralentissent ») s'en sert. La médaille d'un geste reste celle des colonnes où
  il est le geste le plus dur, et le dit.
- **Médailles et kyū** : plus de « Or (≈ 4e kyū) » dans la légende des gestes (une allure de 4e kyū sur des
  colonnes de 5 lignes à 2 chiffres n'est pas le 4e kyū) : le seuil réel (3, 1,5, 0,8 s par chiffre). Le kyū
  n'est dit, après une série, que si ses colonnes ont au moins le format de ce kyū (`equivalenceKyuAuFormat`).
- **Electron** : aucune navigation hors des fichiers de l'application, aucune nouvelle fenêtre ; la sauvegarde
  n'accepte qu'une progression bien formée, venue de la fenêtre de l'application.

## Version 0.51.0 : ce qui demande de la vitesse ralentit après des échecs répétés

Retour de l'élève : dictée (yomiage) à 0 sur 5, voix trop rapide, aucun ralentissement. Principe retenu : hors
examens et tests, tout exercice à vitesse imposée ralentit après des échecs répétés (challenger, pas décourager).
`core/allegement.js` (fonctions pures).

- **Inventaire** : ralentissaient déjà après une erreur le flash d'anzan (vitesse automatique, +10 % de temps),
  le lièvre (−10 % de cadence, arrêt à la 2e erreur, reprise à la cadence atteinte), la lecture éclair (+20 %
  d'affichage), l'instantané, la vérification (0.50). Ne ralentissaient pas : la dictée pendant une série, le
  sprint de surcharge du lièvre, les blocs de 90 s des marches (fractionné, surcharge × ÷). Restent à vitesse
  fixe, volontairement : les tests (grades de flash, mini-tests, révisions, examens, feuilles de validation des
  marches) et les jeux à score (survie, sprints de 60 s).
- **Dictée** (`dicteeApresReponse`) : chaque erreur ralentit la dictée suivante (voix 10 % plus lente jusqu'à
  « lent », 0,3 s de pause en plus jusqu'à 2 s) ; deux erreurs de suite font redescendre d'un palier tout de
  suite, gardé même si la série est quittée ; une réponse juste ne réaccélère pas (la montée reste par palier,
  4 justes sur 5) ; pas de seconde descente en fin de série. Une série quittée en cours est enregistrée.
  Paliers sur soroban : un palier à 7 nombres entre 5 et 10 (le saut de 5 nombres, pause 0,8 s, à 10 nombres,
  pause 0,6 s, était trop brutal) ; les indices gardés pointent un palier plus facile (voulu, pas de
  migration). Bug : le bouton disait « Dictée suivante » au lieu de « Voir le bilan » après la dernière dictée.
- **Sprint de surcharge du lièvre** : après 2 sprints ratés de suite sur le même geste, +4 % de temps par sprint
  raté (au plus +12 % : 103 % du meilleur rythme au lieu de 115 %).
- **Marches** (fractionné, surcharge × ÷) : après 2 blocs de 90 s sous 90 % de suite, le suivant laisse 5 % de
  temps en plus (au plus 15 %) ; un bloc réussi garde l'allure atteinte ; les blocs ratés de suite les jours
  précédents allègent déjà le premier.

## Version 0.52.0 : corrections de l'audit des exercices 0.51

- **Bloquant : une réponse fausse sur une colonne décimale figeait l'exercice** (leçons pd, ticket de caisse,
  planche « Décimaux ») : `localiserErreur` passait des nombres à virgule au calcul des gestes (« Entier naturel
  attendu »). Une colonne décimale se localise désormais sur ses lignes entières (`echelles`). `diagnostiquer`
  ne suppose plus de lignes (exercices de placement). Testé sur toutes les sources de décimaux.
- **Colonnes décimales alignées sur la virgule** (`nombreAligne`) : les décimales manquantes sont complétées en
  invisible ; avant, l'unité de 3 955 tombait sous le dixième de 28,1, contre la consigne de pd-1.
- **Dictées** : jamais plus de nombres ET plus vite d'un même pas (dictée anzan : le saut « 7 nombres → 10
  nombres, voix rapide, 0,3 s » est coupé en trois ; dictée sur soroban : idem, et 10 nombres avant le débit
  rapide) ; paliers ajoutés 2 chiffres × 10 nombres et 3 chiffres × 10 nombres voix posée puis normale. Le
  palier gardé est migré une fois vers son équivalent (`migrerPaliersDictee`, `palierMigre`). Deux justes de
  suite ramènent la voix au débit du palier ; on ne monte que si la série finit au débit du palier.
- **Vitesses automatiques vers 80 % de réussite** (l'équilibre était vers 65 à 75 % : une erreur sur trois) :
  flash anzan −2 % de temps par réponse juste (−5 %) ; lièvre +5 % toutes les 3 colonnes justes (+10 %), −10 %
  par erreur, au format du grade −12 % par erreur (−3 %) ; instantané : raccourcit 4 fois moins qu'il ne
  rallonge ; lecture éclair de la vérification −7 % / +30 % (−10 % / +25 %) ; « juste ou faux » −0,5 s / +2 s
  (−1 s) ; lecture éclair des jeux −10 % après 3 réussites (2).
- **Drills** : le tour des petits amis (621 chiffres, deux passages sans faute : 8 % de réussite par passage à
  0,4 % d'erreur par chiffre) devient un défi facultatif hors de la chaîne ; au-delà de 150 chiffres, un seul
  passage valide un drill (`validationsDrill`) ; le premier drill des grands amis s'ouvre par la leçon des
  grands amis, sans attendre la chaîne des petits amis.
- **Survie anzan** à 1, 2 ou 3 chiffres (jusqu'aux leçons d'anzan validées), un record par réglage.
- **Division réflexe** (jeu de 60 s) : « 56 ÷ 7 » ou « 7 × ? = 56 », la table à l'envers qui donne chaque
  chiffre du quotient.

## Version 0.53.0 : équilibre du parcours (audit des exercices 0.51)

- **Porte × ÷** : la porte exigeait le diagnostic et les tables, mais seuls le diagnostic restait dans
  l'essentiel ; « Tables (réflexe) » et « Tables · retenir » partaient en bonus. Tant que les tables ferment la
  porte de la multiplication, leurs exercices restent dans l'essentiel (`garder`), et l'écran des Tables dit ce
  qui manque (« encore 13 produits »).
- **Plafond de la piste colonnes** (`plafondColonnes`, `kyuDeLecon`) : une leçon de colonnes exigée à partir du
  6e kyū ne s'ouvre que si les leçons × ÷ du kyū deux crans en dessous sont validées (p8-t1 attend les × ÷ du
  8e kyū, p8-3 celles du 6e, p9-1 celles du 4e). Simulation de l'audit : sans cela, la majorité des profils
  faisait les colonnes de 10 chiffres sans pouvoir passer un kyū à partir du 8e.
- **Anzan rattaché aux chiffres maîtrisés** : pa-7 (2 chiffres) et pa-8 (3 chiffres) après p5-5 (3 chiffres au
  soroban), pa-9 et pa-10 après p8-t1 (10 lignes de 3 chiffres), au lieu de p8-1, p8-3 et p9-1 ; pa-7 à pa-10
  s'enchaînent. pa-5 passe de 1,5 à 2 s par nombre (le pic de charge de la piste). L'allure exigée « douce » de
  l'anzan proposée par l'audit n'est PAS ajoutée : elle bloquerait encore les profils lents (risque de régression).
- **Rampe d'allure après deux mini-tests ratés pour la seule lenteur** (leçons de colonnes du 6e kyū et
  au-delà) : le lièvre au format de la leçon, de l'allure du dernier mini-test à l'allure visée, entre dans
  l'essentiel (bloc de vitesse).
- **Grades de flash** : deux tests du même grade ratés de suite proposent l'entraînement au grade à 110 % du
  temps, puis à 105 % une fois tenu à 8 sur 10 (allures ajoutées).
- **Acharnement des tables (retour de l'élève)** : c'était le seul endroit qui exigeait 1,5 s, et pour SORTIR de
  l'exercice. Seuil relatif au produit (`seuilAcharnement`) : 80 % de son temps médian récent, entre 1,5 et 2 s
  (1,5 s reste l'objectif, sur plusieurs jours) ; un produit est acquis à 3 réponses rapides sur ses 4
  dernières (avant : 3 de suite, une hésitation remettait à zéro) ; à la limite de questions, la fin montre le
  gain de chaque produit (« 7 × 8 : 2,3 s → 1,8 s ») au lieu d'un simple « Arrêt ».
- **Vérification : fautes invisibles** : 20 % des résultats faux de « juste ou faux » sont des fautes qu'aucun
  contrôle ne voit (une tige du milieu fausse de 1 ou de 5 : 72 % des fautes réalistes passent les deux
  contrôles). Montrées, expliquées (« refaites la colonne dans l'autre sens s'il reste du temps »), non
  comptées. Dans la mini-feuille, une réponse fausse qui passe les contrôles est comptée à part, pas reprochée.

## Version 0.54.0 : rampes, leçons et exercices manquants (audit des exercices 0.51)

- **Rampe d'allure en p9** : l'allure doublait en deux leçons (1,69 s par chiffre au 3e kyū, 1,07 au 2e,
  0,74 au 1er) et la rampe n'allongeait que les lignes. Trois leçons de transition : p9-t1 (7 à 8 chiffres,
  6 lignes, allure du 3e kyū), p9-t2 (8 lignes, allure intermédiaire), p9-t3 (9 à 10 chiffres, 8 lignes,
  intermédiaire entre le 2e et le 1er). Allure intermédiaire (`allureMilieu`) : moyenne géométrique des deux
  grades. Seuils : 1,69 → 1,69 → 1,34 → 1,07 → 0,89 → 0,74 s par chiffre.
- **× ÷ à l'allure du 3e kyū** (p8-5c, p8-8c, exigées au 3e kyū) : 4,1 → 3,38 → 2,13 s par produit, au lieu
  de sauter de 4,1 à 2,13 avec 60 % de produits en plus.
- **p4-5 et p5-3 lissées** : p4-5a (tous les grands amis à 2 chiffres) et p5-3a (combinaisons des deux sens à
  1 chiffre). Les leçons ajoutées sont validées d'office chez l'élève qui a déjà validé la suivante
  (`LECONS_AJOUTEES`).
- **Colonnes devinables** : p1-1 se fait une fois sur deux sur deux tiges (21 + 12 + 11 : gestes directs sur
  chaque tige) : 188 formes au lieu de 112 ; dans les leçons à 1 chiffre, un total net (résultat − départ)
  déjà vu 2 fois sur les 10 dernières colonnes est retiré : 16 % au plus (57 % en p1-1, 33 % en p2-2 avant).
  Le test de la part de soustractions en p3 (sans graine) passe à 300 colonnes (il échouait 1 fois sur 20).
- **Exercices ajoutés** :
  - **Denpyō (伝票算)** en exercice (S'entraîner) : liasse de 20 bordereaux, 5 à 15 problèmes, nombres de 2-3
    à 3-7 chiffres, chronomètre ; avant, seulement dans les épreuves Zenkoren ;
  - **feuille mêlée de 5 minutes** (Épreuves, kyū avec × et ÷) : 3 colonnes, 3 ×, 3 ÷ du sujet, mêlés ;
  - **lecture éclair avec séparateurs** (« 12 345 678 », exigés du 3e au 1er kyū), en option ;
  - **multiplication de tête en flash** : l'énoncé s'efface après une durée qui raccourcit de 3 % à chaque
    réponse juste et s'allonge de 15 % après une erreur (6 s à 1 s), gardée par nombre de chiffres.
- **Jeux à niveaux** : Le bon geste avec la cascade (99 + 1, 100 − 1) une fois apprise ; Division avec reste
  niveau 2 (diviseur de 11 à 29) ; Arrondi niveau 2 (tous les rangs, du dix-millième à l'unité) ; un record par
  niveau.
- **Au quotidien, niveau 2** : tickets de 8 à 12 articles, remises en cascade (qui ne s'additionnent pas),
  prix hors taxes retrouvé à partir du TTC, factures de 4 à 6 lignes.
- **Marathon sans joker** : sous-totaux justes d'affilée (la première erreur arrête).
- **Planches sur un geste à 3 chiffres et plus** : le geste plus souvent sur deux tiges d'une même ligne
  (−22) : 0,19 → 0,21 geste visé par chiffre à 3 chiffres, 0,15 → 0,20 à 4 chiffres.
- **Non retenu** : l'examen blanc transformé en diagnostic quand la porte × ÷ est fermée (il garde son rôle de
  mesure ; les tables restent dans l'essentiel depuis la 0.53) ; une allure exigée en anzan (0.53).

## Version 0.55.0 : le badge et la porte séparés

Constat (sauvegarde d'élève, données gardées hors du dépôt) : plus aucune leçon proposée pendant des jours.
Une ancienne leçon de 5 lignes à 3 chiffres restait à 80 % de justes ; la porte d'argent (90 %) gelait la
nouvelle étape jusqu'à 7 jours de pratique. 90 % de colonnes de 15 chiffres, c'est 0,7 % d'erreur par
chiffre : la précision qui réussit le 4e kyū, exigée d'un élève qui prépare les grades préparatoires.

- **Le badge** (argent, 90 %) dit « vous maîtrisez » : inchangé, il reste l'objectif, travaillé en
  rattrapage (séance, un jour sur deux).
- **La porte** (ce qui bloque la leçon suivante) dit « vous pouvez avancer sans danger » (`porteLecon`) :
  - justesse : l'erreur par chiffre que tolère l'examen du kyū préparé (seuil et format du mitorizan),
    dont on garde 75 % (`MARGE_PORTE` : en examen, on va plus vite et sous pression), rapportée aux
    chiffres d'une colonne de la leçon ; au plus bas le 7e kyū (`KYU_PORTE_MIN`), jamais plus que
    l'argent. Colonnes de 15 chiffres : 75 % au début, 87 % vers le 6e kyū, 90 % à partir du 5e ;
  - un geste de la leçon qui accroche (erreurs avérées ou probables, `detteEffective` > 2) garde la porte
    fermée : il se travaille seul (marathon sur lui) avant qu'on construise dessus ;
  - erreurs diffuses (lecture, tige, nombres longs) : la porte s'ouvre au seuil, ou après 20 colonnes
    faites sur la leçon pendant la porte (`COLONNES_PORTE` : on compte le travail, pas les jours) ;
  - la vitesse reste celle de l'argent ; les 7 jours de pratique restent un filet de sécurité.
- S'applique aux deux portes « argent » : dans une étape (la dernière leçon validée) et avant une nouvelle
  étape (les leçons déjà faites). La porte « or » de fin d'étape ne change pas (elle a déjà sa sortie au volume).
- Les messages ne parlent plus de porte : « On consolide X avant Y : 70 % de justes, il en faut 75. Y
  s'ouvre dès 75 %, ou après 12 colonnes de plus sur cette leçon. » « Ses gestes vont bien » n'est plus
  affirmé sans vérification.

## Version 0.66.0 : la planche du jour, et le journal des colonnes

- **Constat** : le temps d'un geste était celui de toute sa colonne ; le classement des gestes lents
  changeait d'une semaine à l'autre. Simulée, cette mesure trouvait un geste lent connu d'avance une fois sur cinq.
- **Planche du jour** (`core/enquete.js`, bloc « gestes » de la séance) : 16 colonnes de 5 lignes à 2 chiffres, dont 12 où un
  seul ami revient, 2 fois au moins, au milieu de gestes directs (4 gestes suivis par jour, 2 pour la vitesse, 2 pour la
  justesse), et 4 ordinaires. Les gestes suivis sont tirés d'une pondération et de son incertitude. L'écran n'en dit rien :
  c'est une planche ordinaire. Aucun verdict affiché : les données sont relues avant de décider de la suite. Elle remplace
  les deux gestes travaillés (0.63) dès 8 amis appris et 2 chiffres ; `reglages.enquete: false` revient à l'ancien choix.
- **Temps par colonne** sur toutes les feuilles : d'une Entrée à la suivante.
- **Temps absurdes** (`core/journal.js`) : plus de 3 fois le temps habituel et 15 s de plus. Feuilles sans limite de temps : la
  colonne compte pour le temps habituel de la feuille ; séries et marathon : aucun geste n'est chronométré. Jamais à l'examen.
- **Journal** (`colonnesJournal`, 4 000 dernières colonnes) : lignes, réponse tapée, temps jusqu'à la première touche et jusqu'à
  Entrée, rang, retours, fenêtre quittée, aide ; planches, feuilles, examens, séries, marathon et lièvre. Rien n'y est
  interprété, les temps absurdes y restent et sont écartés à la lecture.

## Version 0.65.1 : quatre retours de l'élève

- **578 − 78** (`generateur.ouvertureAEviter`) : en « Grands amis en soustraction, 2 chiffres », une colonne sur cinq
  commençait par une soustraction tombant sur une centaine ronde, sans aucun grand ami. Le tirage aimait 500, qui les permet
  tous à la ligne suivante. Avec un départ à 3 chiffres, la première opération contient toujours un ami ; dans toutes les
  colonnes d'amis à 2 chiffres et plus, une centaine ronde sans ami est écartée, et avec un ami elle ne revient pas avant
  5 colonnes.
- **Lièvre, « Je me suis perdu »** (touche P) : la colonne s'arrête tout de suite et compte comme une erreur (le lièvre
  ralentit). L'élève peut taper ce que montre son soroban (`diagnostic.analyserPerte`) : en retard, ligne sautée, geste
  raté si c'est prouvé. Aucun geste soupçonné sinon. Les pertes sont gardées dans la session (`reglages.perdus`).
- **« Tenir une image »** sort des révisions (auto-évaluée, toujours réussie), et « Photo : 1 tige » dès que « 2 tiges » est
  validée ; les cartes déjà en cours aussi (`progression.absorbee`).
- **Leçons par grade** : p2-0, p3-0, p4-5a et p5-3a manquaient dans `PREKYU` et s'affichaient sous « Vers le 10e kyū ·
  colonnes, ×, ÷ ». Rangées aux 18e, 16e, 13e et 12e kyū ; un test compare la liste au parcours.

## Version 0.65.0 : la vitesse des tables, une fois les tables maîtrisées

Demande de l'élève : continuer la vitesse après la maîtrise (2 s de moyenne, 95 à 97 % de justes, pas d'erreur redondante).
Critères proposés à partir de ses données, puis approuvés : la moyenne seule cache les produits qui freinent.

- **Nouvelle étape « Vitesse des tables »** (`core/vitesseTables.js`) : commence quand la leçon des tables est validée, le
  diagnostic fait, et qu'il reste 2 produits à retravailler au plus. Elle remplace « Tables (réflexe) ».
- **Objectif**, quatre critères ensemble : moyenne à 2 s au plus ; chaque produit à 2 s au plus ; 95 % de justes sur les 100
  dernières réponses ; aucun produit faux 2 fois sur ses 10 derniers essais. Pas de seuil sous 1,5 s : lire et taper comptent.
- **Série** (3 min) : 4 produits visés (2 au plus pour leurs erreurs, les autres pour leur lenteur), 5 fois chacun, au milieu
  de tous les autres. Un produit faux revient une fois. Les produits à retenir n'y sont pas.
- **Rythme** : 3 fois par semaine, jamais deux jours de suite ; objectif atteint : 1 fois par semaine. Elle a sa place
  à elle dans la séance (`regulier`, cinqBlocs.js) : « retenir » et les révisions gardent leur tour. Rien n'est mémorisé : un objectif reperdu fait remonter le rythme.
- **Test des tables** : le contrôle mensuel ne s'arrête plus. Le test redevient hebdomadaire si un produit est faux 2 fois de
  plus depuis le dernier contrôle, dont 2 sur ses 6 derniers essais.

## Version 0.64.3 : le barème des tables

Retour de l'élève sur le barème ; trois réglages proposés, puis approuvés.

- **Test des tables** (`testTables.js`) : réussi avec 2 faux au plus ET 5 lents au plus, comptés à part (avant : 2 fautes,
  faux et lents ensemble). Un essai par produit : quelques hésitations sur 36 sont normales. Texte unique : `CRITERE_TEST`.
- **À retenir** : un produit faux au test n'y passe que si l'erreur se répète (2 sur ses 6 derniers essais, test compris).
  Ceux qu'une seule erreur y avait envoyés, jamais commencés, en sortent d'eux-mêmes (`memoTables.produitsARetenir`).
- **Temps habituel d'un produit** (`tables.js`, `medianeTriee`) : la vraie médiane, moyenne des deux temps du milieu quand
  leur nombre est pair (avant : le plus lent des deux). Le seuil de 2,5 s ne change pas, ni la porte du « × 2 ».
- **Révision trop longue** (défaut ancien, vu en simulation) : 8 leçons dues le même jour à 57 s par calcul donnaient 23 min
  de révision dans une séance de 20. Elle tient désormais dans les trois quarts de la séance (`leconsMelange`), 4 leçons
  au moins ; les autres passent au lendemain. Rien ne change à une vitesse courante.

## Version 0.64.2 : les gestes combinés, plus souvent une fois vus

Demande de l'élève : « +8 grand ami » ne donnait que 14 + 8, presque jamais 16 + 8. L'ordre des leçons ne change pas ;
rien ne change non plus tant que « +6 à +9 combinés » (puis « −6 à −9 combinés ») n'est pas validée. Ensuite :

- Planches et lièvre sur un grand ami (±6 à ±9) : le piège est le cas combiné trois fois sur quatre. À 1 chiffre et 5
  lignes, il prend la place d'un des deux gestes : 13 à 16 % des colonnes avant, 60 à 73 % maintenant.
- Marathon sur plusieurs gestes : leurs cas combinés s'ajoutent (+5 et +8 : aucun avant, 2 lignes sur 20 maintenant).
- Exercices mélangés : l'équilibrage vise 1,6 fois plus de passages pour un geste combiné (PART_COMBINES). Beaucoup de
  combinés juste après la leçon, puis environ un tiers des amis (un quart avant).
- Inchangés : examens, épreuves, leçons de combinés seuls.
- Placement (réflexe) : proposé sans cesse alors qu'il était su. Il demandait 30 justes sur 30 (platine) ; il quitte
  maintenant la séance dès l'or, leçon validée, et ne double plus sa révision du jour. Les 10 clics s'arrêtent à 10.

## Version 0.64.1 : avant le 10e kyū, 20 minutes mais moins de travail

Le 14e kyū demandait 43 colonnes et 31 justes, bien plus que le 10e. Choix de l'élève : garder les 20 minutes, pour
s'habituer à la durée, avec un effort plus faible qu'au 10e.

- Sujets (colonnes / justes demandées) : 20e 20/12, 19e 14/8, 18e et 17e 12/7, 16e 20/12 (1 chiffre), 15e 13/7,
  14e 14/8, 13e 15/9, 12e 16/9, 11e 17/10. Le socle des 20e à 18e ne change pas.
- Effort simulé à 3,2 s par chiffre : 10e Nisshō 11,1 min de calcul ; 14e 8,2 ; 11e 9,9. Réussite à 76 % de colonnes
  justes : 95 % ou plus à chaque grade.
- Toujours 20 minutes avant le 10e : plus de semaine à deux sprints. L'examen de la semaine sans grade en jeu suit la
  même règle (17 colonnes, ou 10 colonnes et 10 opérations) tant qu'aucun kyū officiel n'est à portée.
- Inchangés : épreuves officielles, examens blancs à partir du 10e, grades déjà obtenus.

## Version 0.64.0 : données sûres, suivi juste

Regroupe les lots « fiabilité » et « suivi » du plan issu de l'audit 0.62 (défauts B1 à B17, textes D1 à D3).

- **Justesse estimée** (`core/justesse.js`) : une colonne fausse, le plus souvent, ne dit pas quel geste a lâché ;
  l'erreur est partagée entre ses amis (1/n), ou mise sur le geste situé. Historique séparé (`motifs[c].estime`,
  80 colonnes), sans effet sur les médailles. Dès 30 colonnes, « fragile » : 5 % d'erreurs au moins, 1,5 fois la
  moyenne et 2,5 écarts-types. Tirages au hasard : un geste signalé à tort dans 10 % des profils ; un geste raté
  une fois sur cinq trouvé dans 82 % des profils (34 % si les autres sont ratés à 6 %).
- **Gestes du jour** : ceux déjà commencés, puis les fragiles, puis les plus lents.
- **« D'où venait l'erreur ? »** : facultatif, une erreur sur trois ; décompte dans Progression (`causes`).
- **Import** : préparé et réparé sur une copie, aperçu (dates, séries perdues), progression d'avant gardée 30 jours.
- **Réparation** : blocs et éléments à null, gestes inconnus. **Écran de secours** si la sauvegarde ou l'accueil
  ne s'ouvre pas : copie automatique, import, export. Les copies sont aussi dans Réglages (application).
- **Séries interrompues** : au quotidien, vitesse, à revoir, tables, × ÷ : ce qui est fait est enregistré, avec
  `interrompue`, sans cocher le point ni compter pour un record. Restent non gardés : marathon, lièvre, révisions.
- **Or** : daté une fois (`motifs[c].orLe`) ; le bilan n'annonce que l'or de la semaine.
- **Semaine et mois** : leçons d'anzan comptées en anzan, dictée sur soroban en vitesse ; le plan du mois ouvre
  × ÷ par la même porte que la leçon du jour (`porteMulDiv`).
- Plus de CPM pour les leçons au flash ; une seule durée d'opération en examen ; champs étiquetés ; titres ;
  téléphone sans débordement ; deux rangées de colonnes à 850 px ; trois textes de leçons corrigés.
- Règles d'examen inchangées. Tests : `tests/v064.test.js`.

## Version 0.63.0 : la séance en 5 blocs

Constat de l'élève : trop de petites activités par jour, et des colonnes lentes dès qu'il y a plus de
chiffres. La sauvegarde montre surtout des gestes encore lents (grands amis en addition).

- **Cinq blocs** (`core/cinqBlocs.js`), pour 30 min : réveil 2, deux gestes 8, leçon 10, colonnes 6, rotation 4.
  Dès 20 min d'objectif, s'il reste un geste appris plus lent que l'or. Sinon : séance classique.
- **Deux gestes à la fois**, les plus lents, gardés d'un jour à l'autre. Étapes : isoler (1 chiffre), choisir
  (parmi sa famille, 2 chiffres), allonger (3 chiffres, si le format visé les a), accélérer (planche et lièvre
  en alternance). Une étape se passe à 90 % de colonnes justes.
- **Acquis** : 90 % de colonnes justes à l'allure de l'or, deux jours différents. Après 8 jours sans y arriver, le
  geste se repose 14 jours.
- **Paliers de chiffres** : départ un chiffre sous le format visé ; deux planches à 90 % sans perdre plus de
  0,3 s par chiffre : un de plus ; sous 70 % : un de moins. Une fois sans faute, la fois suivante au chrono.
- **Rotation** : erreurs et révisions un jour sur deux ; sinon ce qui attend depuis le plus longtemps. Contrepartie :
  l'anzan revient moins souvent (simulation, élève rapide, 30 jours : 13 leçons d'anzan au lieu de 15).
- Une grosse révision prend la place des colonnes, puis d'un geste (séance limitée à l'objectif + 6 min).
- L'examen blanc prend la place de toute la séance (réveil compris avant).
- Rien de nouveau dans la sauvegarde, sauf `reglages.formatSeance` (« classique » pour revenir en arrière, en bas du plan)
  et `seance.gestesCibles` : tout se relit dans les propositions des planches.
- Seuils (90 %, 0,3 s, 8 jours, 14 jours) : choisis, pas mesurés ; à revoir après deux semaines.
- Tests : `tests/v063.test.js`.

## Version 0.62.0 : dictée, ne plus rester bloqué sur un palier trop dur

Constat de l'élève : « je commence, 3 opérations après je suis perdu, ça me saoule et je quitte ».
Cause : quitter pendant la PREMIÈRE dictée d'une série n'enregistrait rien ; le palier restait le
même (10 nombres, 0,6 s entre deux nombres), on retombait dessus à chaque fois.

- **« Je suis perdu »** (pendant la lecture ou avant de répondre) : la voix s'arrête, la dictée compte
  comme ratée, on redescend d'un palier tout de suite (la voix garde le ralentissement accordé), on
  montre ce qui a été dicté ; la suivante part quand l'élève est prêt. Être perdu n'est pas une
  erreur de calcul : on allège au lieu d'insister.
- **Quitter en pleine dictée** (lecture ou réponse) compte de même : un palier en dessous, et la série
  est enregistrée (interrompue).
- **Échauffement** (`palierEchauffement`) : après plus de 3 jours sans dictée (même façon), la série
  commence un palier en dessous.
- **Palier de 8 nombres** entre 7 et 10 (1 à 4 chiffres, voix normale, 0,8 s) ; le palier gardé
  est converti une fois (`migrerPaliersDictee`, correctif `dictee-0.62`) : même contenu.
- Tests : `tests/v062.test.js`.

## Version 0.61.2 : le lièvre du circuit, un chiffre sous le format

Constat de l'élève : le lièvre du circuit était trop dur. Il partait à la vitesse MÉDIANE mesurée sur
feuilles (une allure qu'on ne tient qu'une fois sur deux), sans marge ni approche, au format d'examen.

- Le lièvre du circuit travaille la vitesse et la lecture anticipée : **un chiffre sous le format**
  (1 chiffre pour un examen à 2 chiffres, jamais moins de 1) ; les planches et le marathon portent
  le format. Ses points : lignes × ses chiffres (`chiffresLievre`).
- Départ prudent : cadence gardée du circuit + 10 %, sinon vitesse mesurée à ce nombre de chiffres
  + 20 %, sinon départ lent ; approche : 10 % plus vite à chaque colonne juste jusqu'à la 1re
  erreur, qui annule la dernière accélération ; ensuite 5 % plus vite par colonne juste, 10 % plus
  lent sur une erreur. La cadence change dès la colonne suivante (`cadenceSuivante` du lièvre).
- Le lièvre hors circuit (libre, séance) ne change pas (choix de l'élève).
- Tests : `tests/v0611.test.js` (approche, chiffres du lièvre).

## Version 0.61.1 : plus de « +86 −87 », lièvre à 2 chiffres réglé à 2 chiffres

- **Quasi-annulations** (`quasiAnnulation`, `core/generateur.js`) : deux lignes de suite de sens
  contraires, de même longueur (2 chiffres et plus), qui diffèrent d'au plus une dizaine (une
  centaine à 3 chiffres) : « +86 −87 », « 89 −84 ». Le soroban revient presque où il était, la paire
  ne fait rien calculer. Écartées dès le choix des lignes (`genererTerme` : en dernier recours
  seulement ; `colonneGeste` : jamais), vérifiées par `colonneValide` (niveau strict), et refusées
  dans les sujets d'épreuve (`genererMitori`). Mesuré avant : 49 % des colonnes de planche à
  2 chiffres sur 5 lignes en contenaient une, 73 % sur 8 lignes, 57 % des colonnes « un geste » à
  2 chiffres, 79 % des colonnes de « +1 à +4 et −1 à −4, 2 chiffres » ; après : 0 %, sans
  ralentir la génération. À 1 chiffre, rien ne change (« +3 −4 » reste un vrai calcul).
- **Lièvre à 2 chiffres** : il ne se règle plus sur la vitesse à 1 chiffre.
  `cadenceAuFormat(d, chiffres)` : médiane des 5 dernières feuilles d'au moins 5 lignes à ce nombre
  de chiffres (lecture et écriture retirées) × chiffres.
  - Circuit : départ à la cadence gardée du circuit à ce nombre de chiffres (`circuit|2`), sinon
    à `cadenceAuFormat`, sinon départ prudent ; 5 % plus vite par colonne juste, 10 % plus lent
    sur une erreur ; la cadence est gardée (avant : vitesse médiane des gestes, surtout à 1 chiffre,
    et 3 % par marche).
  - Escalier du lièvre : la marche « un chiffre de plus » prend la cadence gardée à ce nombre de
    chiffres, sinon `cadenceAuFormat`, et seulement à défaut × 1,6 ; l'annuler rend la cadence d'avant.
- Tests : `tests/v0611.test.js` ; allure des leçons de décimaux 4,10 → 4,11 (sujet type du 4e kyū
  tiré sans quasi-annulation) ; objectif de jauge comparé à lui-même plutôt qu'à une valeur figée.

## Version 0.61.0 : le circuit (planches, lièvre et marathon mêlés)

Nouvel écran « Circuit » (Se mesurer ; `core/circuit.js`, `modules/circuit.js`) : le plus de points
possible en 7 minutes, en pratique mélangée (entrelacée : changer de mode à chaque exercice, comme
dans un sujet d'examen ; Rohrer et Taylor, 2007).

- Format : celui de l'examen du niveau de l'élève (`examenDeLaSemaine`), nombres plafonnés à
  2 chiffres (format du 10e kyū) et aux chiffres des leçons validées ; gestes des leçons validées
  seulement.
- Ordre tournant : planche (une colonne, à son rythme), lièvre (2 colonnes au surligneur, cadence
  fixe), planche, marathon (2 sous-totaux sans remise à zéro, sans joker).
- Barème au temps prévu : une colonne ou un sous-total juste vaut lignes × chiffres ; fixe (scores
  comparables d'une semaine à l'autre) ; une erreur, 0 point ; pas de bouton « passer » ; à la fin
  du temps, l'exercice en cours ne compte pas.
- Escalier : départ une ligne sous le format, 2 justes d'affilée, une ligne de plus (jusqu'à 10)
  et le lièvre 3 % plus vite ; une erreur, une marche en dessous.
- Record par format (`circuit-2-5`) ; carte dans « Se mesurer » avec le record.
- Séance : proposé en complément seulement (`circuitPropose`), un jour sur trois, jamais deux jours
  de suite, jamais dans la séance principale.
- Lièvre : `surColonne` (résultat de chaque colonne) et compteur « colonne k sur n » en cadence imposée.
- Tests : `tests/v061.test.js`.

## Version 0.60.1 : lièvre libre sans chrono

- Le lièvre de la séance garde sa course de 3 min 30 (paramètre `chrono`, posé par `core/blocs.js`).
- Le lièvre libre (écran Lièvre, « Lièvre sur ce geste », remèdes de plateau) n'est plus coupé au
  temps : la course s'arrête à la 3e erreur, ou quand l'élève le décide. L'erreur qui termine
  l'approche ne compte pas (elle sert à trouver l'allure). 3 et non 2 : l'escalier se stabilise vers
  70 % de colonnes justes, 2 erreurs couperaient la course après quelques colonnes.

## Version 0.60.0 : le lièvre en escalier (plus vite, plus long, plus de chiffres)

Constat : sur un geste neuf, le départ (temps médian du geste en leçon, × 1,3) est souvent bien plus
lent que l'allure tenue au lièvre sur les gestes voisins ; la montée (5 % toutes les 3 colonnes
justes), 8 colonnes par course en séance (plafond fixe) et une erreur qui coûte deux accélérations
demandaient des dizaines de colonnes justes d'affilée pour rejoindre son allure. Et environ la
moitié des lignes étaient creuses (« +1 », « +20 » : lignes de dizaines qui rechargent la tige pour
le grand ami suivant).

- **Escalier** (`core/lievreEscalier.js`, lièvre libre et de la séance) :
  - départ prudent gardé (un geste neuf peut être lent : choix de l'élève) ;
  - approche : −10 % de temps par ligne à chaque colonne juste, jusqu'à la 1re erreur, qui annule la
    dernière accélération (allure de travail trouvée) ;
  - escalier : 2 colonnes justes d'affilée, une marche, en alternance vitesse (−7 %) et longueur
    (+1 ligne) ; une erreur annule SEULEMENT la dernière marche, la suivante essaie l'autre axe ;
  - à 10 lignes, les nombres prennent un chiffre (6 lignes, ×1,6 de temps par ligne de 1 à 2
    chiffres), jusqu'à 2 chiffres de plus que le réglage (4 au plus) ;
  - « 2 pour monter, 1 pour descendre » : équilibre vers 70 % de colonnes justes (test simulé) ;
  - la course dure 3 min 30 (`SECONDES_RYTHME`), les erreurs ne l'arrêtent plus ; le niveau atteint
    (temps, lignes, chiffres) est gardé par réglage, la course suivante repart une marche en dessous ;
  - un record de cadence par format réellement couru (`lievre-1-7`…).
  Le lièvre au format d'examen (rampes, allure du mini-test) et le sprint de surcharge gardent leurs règles.
- **Colonnes** (`genererColonneGeste`, option `acquis`, lièvre seulement, 1 chiffre) : les lignes
  directes deviennent si possible un AUTRE geste appris (+9 grand ami, −3 petit ami…), au lieu de
  « +1 » ou d'une ligne de dizaines. Sur −9 grand ami à 1 chiffre, lignes « directes
  seules » d'environ 50 % à environ 10 % à 5 lignes (20 à 30 % à 7 et 10 lignes), aucun geste hors acquis. Planches et marathon inchangés.
- Séance : texte du lièvre (« 3 min 30, colonnes de 5 lignes au départ, plus rapides et plus
  longues tant que vous tenez »), 4 min estimées.
- Tests : `tests/v060.test.js`.

## Version 0.59.1 : examen de la semaine, présentation avant et verdict clair après

- **Bug** : un passage réussi de l'examen de la semaine (ou d'un examen blanc de kyū) était annoncé
  « Meilleur passage cette semaine : x / y. Pas encore » sur la page Passage de kyū : seule la
  réussite d'un grade préparatoire était regardée. Le record de la semaine garde aussi « réussi » si
  un essai raté fait ensuite plus de justes (cas des sprints, où le total ne suffit pas).
- **Avant l'examen** : un écran de présentation (le chrono ne part qu'au clic sur « Commencer
  l'examen », Entrée) : format (un sujet de 20 min ou deux sprints de 7 min), contenu exact
  (nombre de colonnes, lignes, chiffres, × et ÷ par partie), justes demandées, ce que la réussite
  donne (rien pour l'examen de la semaine : il entretient le rythme), consignes.
- **Après l'examen** : un bloc verdict en tête du bilan (`ui/verdict.js`) : « Réussi » ou « Pas
  encore réussi » en grand, score et pourcentage, jauge avec le trait du seuil, justes demandées
  et manquantes (ou marge), une ligne par sprint, temps et cases vides. Le pourcentage est arrondi
  vers le bas (`chiffresVerdict`) : un échec ne s'affiche jamais « 70 % ». L'écran descend au début
  du bilan ; le chrono figé « Temps restant » devient « Corrigé · x / y ».
- Tests : `tests/v0591.test.js`.

## Version 0.59.0 : anzan des leçons, monter plus vite, tester après du travail à la bonne longueur

Retour de l'élève : le mini-test d'anzan « grands amis » lui était proposé alors qu'il n'avait presque jamais
calculé à 5 nombres. Cause : le coupe-file (14 justes sur les 15 premiers calculs, rapides) avait été accordé sur
des chaînes de 2 nombres avec l'image d'aide, et le test (5 nombres, sans image) s'ouvrait aussi après 30 calculs,
quelle que soit la longueur. Mesure : il fallait au moins 7 calculs par longueur (image effacée au 7e juste ;
montée : 5 justes sur 6 dont 3 sans image), 21 pour passer de 2 à 5 nombres, et le test arrivait avec au mieux 9
calculs à la longueur complète. Décisions de l'élève :

- **Mini-test** : il s'ouvre après **15 calculs à la longueur complète** (celle du test). Plus de coupe-file en
  anzan, et les 30 calculs ne suffisent plus (`lecons.testOuvertLecon`, `progression.noterChaineComplete`,
  `CHAINE.completeAvantTest`). La leçon affiche le compte (« à 5 nombres : 7 / 15 calculs »).
- **Montée plus rapide** : l'image s'efface d'un cran par calcul juste (aucune dès le 4e) ; on monte après 5
  calculs, dont 4 justes et 2 sans image ou presque. Sans faute : 5 nombres au 15e calcul (avant : 21e).
- **Anti-yoyo** : une longueur d'où l'on est redescendu exige l'ancienne preuve pour y remonter (6 calculs, 5
  justes, 3 sans image) ; deux descentes depuis la même longueur : en plus 8 calculs au niveau du dessous. On ne
  redescend toujours qu'après 2 erreurs sur 4, d'un seul cran.
- **Départ d'une leçon** jamais commencée : la longueur tenue dans la leçon d'anzan précédente moins 1 (au moins
  la longueur de départ prévue).

## Version 0.58.0 : corrections de l'audit 0.57 et générateurs unifiés

Audit indépendant de la 0.57.0 (4 axes : acquis, qualité des exercices dans la durée, écrans, prof sur 6 mois ;
rapport hors dépôt). Constats retenus et corrections :

- **A2-01 / A4-03 (bloquant) — marathon de soustractions en cascade impossible.** `contraintesCibles` n'autorisait
  que les gestes directs et la cascade : 0 colonne sur 40 essais, écran vide, erreur non rattrapée. Correction :
  source unique des gestes permis, `core/permis.js:gestesPermis` (une cascade emporte les acquis et les grands
  amis, comme les planches de cascades) ; une cascade ne se forme pas à 1 chiffre : le marathon passe à 2 ; une
  génération impossible affiche un message au lieu d'un écran vide. Les cascades restaient ensuite absentes après
  la 2e tranche (le total ne permettait plus d'emprunt) : ligne de PRÉPARATION quand le geste n'est plus faisable
  (`marathonTranches.preparation`) : 15 à 25 % de lignes de cascade sur 40 tranches (avant : 0 dès la 3e).
- **A4-02 (important) — parcours figé.** Un produit des tables était « à revoir » dès une erreur dans ses 3
  derniers essais (4 en moyenne avec 3 % d'inattention ; porte du « × 2 » : 2 au plus) et le plafond des colonnes
  attendait les × ÷ : 34 à 44 jours sans leçon en simulation, « Entretien » affiché. Corrections : « faux
  récemment » = dernière réponse fausse ou 2 erreurs sur les 6 dernières (`tables.etatProduit`) ; les colonnes
  avancent quand SEULES les tables retiennent la piste × ÷ (`parcours.mulDivRetenueParTables`) ; s'il reste des
  leçons sans qu'aucune ne soit ouverte, le prof dit pourquoi (« En attendant », `parcours.blocageParcours`).
  Simulation 6 mois après correction : plus longue série sans leçon 10 à 17 jours, 0 jour « En attendant ».
- **A1-01 (important) — endurance validée sans pratique.** Le rattrapage des leçons ajoutées ne suit plus une
  leçon d'une autre piste (p5-e « suivie » de p6-a, 1 × 1) ; une leçon rattrapée à tort et jamais pratiquée se rouvre.
- **A1-02 (important) — épreuve réussie = leçons du kyū validées.** Une épreuve (ou un examen blanc) réussie
  enregistre ce qu'elle démontre (`permis.epreuveDemontree` : gestes et types d'opérations réussis) ; l'équivalence
  ne valide que les leçons démontrées (chaque famille de gestes réussie au moins une fois ; une × juste pour les
  leçons de ×…). Élève des petits amis qui réussit le 10e kyū : 1 leçon validée (avant : 17). Les réussites
  d'avant la 0.58 gardent l'ancienne règle.
- **A2-02 (important) — marathon sur un geste.** Tranches construites PAR RÔLES (`colonneGeste`, nouvelle option
  `depart` : la colonne part de la valeur posée ; `nGeste` : 2 et 3 en alternance, 2 quand 3 est impossible),
  comme les planches et le lièvre. Mesuré contre le générateur ligne à ligne de la 0.57 (30 marathons × 40 tranches) :
  part du geste à peu près égale à 1 chiffre (+4 petit ami 35 → 36 %, +8 grand ami 43 → 41 %), plus basse à 2
  chiffres (−3 petit ami 55 → 41 %, −6 combiné 49 → 42 %) ; en échange, des pièges réguliers (lignes piège 1-4 % →
  4-20 %, tranches avec un piège 3-19 % → 22-100 %) et une variété égale ou meilleure (valeurs de lignes
  différentes 93 → 130, 146 → 156 ; 41 → 37 pour +8 grand ami à 1 chiffre). Choix de l'élève : les rôles (« le
  geste répété, mais jamais à l'aveugle »). La part du geste (environ 40 %) reste stable de la 1re à la 40e tranche.
- **A2-03 — total du marathon qui grimpe.** Au-delà d'un chiffre de plus que les lignes, les lignes de dizaines
  préfèrent faire redescendre le total ; l'en-tête le dit.
- **A1-03** test de grade de flash proposé après les petits amis (p2-7) ; **A1-04** défi de la semaine : plus de
  multiplication à combiné ou cascade non appris ; **A1-05** replis du marathon, de l'anzan et de la dictée : les
  acquis (`permis.repliPermis`), « tout permis » seulement en tout dernier recours, et comptés (marathon).
- **A3-01** colonne de 10 lignes : interligne serré (1,04) et chiffres à 4,9 vh (−21 % au lieu de −37 % en
  1366 × 768) ; **A3-02** titre (lecteur d'écran) pendant l'examen.
- **A4-01** simulateur du dépôt : diagnostic des 81 produits, test des tables enregistré, drill des produits
  lents ciblé comme l'écran ; chaque marathon proposé y est réellement généré (8 tranches, sans geste hors acquis).

**Générateurs unifiés.** `core/permis.js` : gestes permis, repli, contrôle `horsAcquis` (colonnes et ×),
gestes démontrés. `core/marathonTranches.js` : la génération du marathon sort de l'interface (testable). Le
générateur par rôles sert aux planches, au lièvre et au marathon.

**Garde-fous permanents** (`npm run test:masse`, CI) : `tests/outils/invariants.sim.js` (5 élèves ; leçons,
planches, examen et défi de la semaine sans geste hors acquis ; marathons possibles, dans les acquis, le geste
visé sur au moins 20 % des lignes dans chaque fenêtre de 10 tranches, 12 % pour une cascade) ;
`simulation.sim.js` : 6 mois, jamais plus de 21 jours pratiqués sans nouvelle leçon. Vérifié par mutation : sans
le marathon par rôles et la préparation, le garde-fou tombe (cascades 0 %).

Non retenus (avec la raison) : gestes directs réputés acquis sans leçon (choix voulu) ; positionnement qui valide
les paliers inférieurs (son rôle) ; mode découverte (son contrat) ; résultats répétés dans les séries à 1 chiffre
(la comparaison au hasard uniforme ne vaut pas pour des leçons à peu de résultats possibles).

## Version 0.57.0 : le test des tables, chaque semaine puis à un mois

Proposition de l'élève (core/testTables.js) :
- **Contenu** : les 36 produits de base (2 × 2 à 9 × 9, sans la table par 1 : la liste de serieCriblage),
  chacun une fois, dans le désordre et dans un sens tiré au hasard ; pas de limite de temps globale ; chaque
  réponse chronométrée jusqu'à la première touche, validée dès que le bon nombre de chiffres est tapé. ~1 min 30.
- **Réussi** : au plus 2 produits faux ou lents (au-dessus de SEUIL_PRODUIT_S, 2,5 s), comptés ensemble : le
  critère de la porte du « × 2 ».
- **Rythme** : départ 1 semaine après la leçon des tables (p6-a) ; réussi : encore 1 semaine ; 2 réussites de
  suite : contrôle à 1 mois ; contrôle réussi : suivi arrêté. Un échec, à toute étape : 1 semaine, compteur à 0.
- **Séance** : le jour du test, il REMPLACE l'étape « Tables » (même durée, même « garder ») ; jamais le
  diagnostic des 81, qui passe d'abord. Les autres jours, rien ne change.
- **Ce qu'il alimente** : un produit faux part « à retenir » (memoTables ; déjà en cours : inchangé ; retenu
  autrefois : recommence). Les temps entrent dans les statistiques des tables, marqués `test` : un temps lent
  du test ne compte pour « à retravailler » que si le produit était déjà lent, ou le redevient (tables.tempsComptes).
- **Reprise** : après l'arrêt, un même produit faux 2 fois dans les exercices de tables (statistiques des
  tables, toutes activités) relance le test hebdomadaire. Les multiplications ne disent pas encore quel produit
  est faux : piste pour plus tard (diagnostiquerMultiplication, quand une seule explication est possible).
- **Affichage** : tuile « Tables » du tableau de bord (justes et rapides, faux, lents, prochain test ; rien une
  fois le suivi arrêté) ; dans Progression, le tableau des tests ; carte dans l'écran des tables.
- **Données** : donnees.testTables = { etape, reussites, dernier, prochain, erreursArret, historique }.

## Version 0.56.6 : la multiplication « × 1 » s'ouvre avec les grands amis en addition

Question de l'élève : pourquoi attendre les combinés (p5-1) et les cascades (p5-4) pour commencer la
multiplication ? Mesuré (4 000 calculs par format, produits ajoutés dans l'ordre de etapesMultiplication) :
part des calculs qui demandent au moins un combiné / une cascade / un grand ami : 2 × 1 : 3 % / 0 % / 15 % ;
3 × 1 : 5 % / 1 % / 24 % ; 2 × 2 : 20 % / 7 % / 66 % ; 3 × 2 : 31 % / 15 % / 81 %. Proposition de l'élève, retenue :

- p6-0 à p6-2 (placement et « × 1 ») : grands amis en addition (p3-1 à p3-4) validés et en argent (ou 7 jours
  de pratique après), leçon des tables validée. Plus de diagnostic ni de limite de produits lents : les
  tables lentes continuent de se travailler chaque jour dans la séance.
- Tant que p5-1 et p5-4 ne sont pas validées, les exercices de multiplication écartent ceux qui demandent
  un combiné ou une cascade (curriculum.mulInterdite, gestesMultiplication).
- p6-3 et la suite (« × 2 ») : la porte complète, inchangée (combinés, cascades, diagnostic, 2 produits au
  plus) ; l'étape « Tables (réflexe) » de la séance reste dans l'essentiel tant que les tables la ferment.
- Division : inchangée.
- Le 10e kyū n'en est pas accéléré (la séance donne la priorité aux colonnes tant qu'il en manque) ; le
  « × 1 » devient possible en complément, et le 9e kyū (2 × 1 exigé) vient plus vite ensuite.

## Version 0.56.5 : le marathon garde le geste visé jusqu'au bout

Retour de l'élève : « les premières tranches ont le geste visé, puis ce n'est que du comblage (+9 −8 −1 +7 −5) ».
Simulé (200 marathons de 40 lignes, grands amis en addition, 1 chiffre) : 0,37 geste visé par ligne à la 1re
tranche, 0,10 à la 3e, 0,00 dès la 7e. Cause : chaque retenue monte la tige des dizaines ; arrivée à 4, la
retenue suivante est un petit ami (+1 = +5 −4), non permis dans un marathon ciblé : plus aucun grand ami
possible, et des lignes à 1 chiffre ne font plus bouger les dizaines. La ligne de dizaines de déblocage (0.40.13)
ne servait qu'à la tige pleine (9). En soustraction, le total s'épuisait (sous 10) : plus rien à emprunter.

- La ligne de dizaines débloque toute tige où la retenue (ou l'emprunt) n'est pas un geste permis (4 en
  addition, 5 en soustraction sans les petits amis), et une tige vide en soustraction même sans rien au-dessus
  (elle recharge les dizaines) ; jamais vers une autre tige bloquée.
- Après : grands amis en addition 0,45 à 0,74 par ligne sur toutes les tranches ; +7 seul 0,44 à 0,51 (avant :
  0,01 à la fin) ; grands amis en soustraction 0,41 à 0,53 (avant : 0,00 dès la 3e tranche) ; combinaisons
  0,29 à 0,32 (avant : 0,01). Petits amis : inchangés (0,33 à 0,37).

## Version 0.56.4 : l'anzan des leçons garde le même écran ; la chaîne ne redescend plus sans faute

Retours de l'élève sur la leçon d'anzan :
- « Parfois j'ai le menu Options, parfois non. » Le flash passait en PLEIN ÉCRAN dès que l'image d'aide
  avait disparu (après quelques réussites à une longueur, et toujours au mini-test) : écran vide, nombres plus
  petits, sans en-tête ni « Options ». Le plein écran est retiré : le flash reste dans la page, au même
  endroit et à la même taille. « Options » est aussi affiché au mini-test (sans le rappel doigté, une aide).
  Le module Flash anzan garde son plein écran (choisi pour toute la partie, il ne change pas en cours).
- « J'étais à 3 nombres et je redescends à 2 sans m'être trompé. » La reprise se faisait à la dernière
  longueur BIEN TENUE (celle d'où l'on était monté) : monté à 3 sans faute, on rouvrait la leçon à 2. Elle se
  fait maintenant à la longueur atteinte tant qu'aucune erreur n'y a été faite (sinon, comme avant, à la
  dernière bien tenue). L'image d'aide revient de toute façon, estompée, à chaque reprise.

## Version 0.56.3 : le lièvre en grand et au centre

Retour de l'élève : la colonne du lièvre était petite et collée à gauche (oubliée par la refonte 0.56). Même
disposition que le marathon : colonne centrée, chiffres à la taille de l'écran (et du réglage « Grande
colonne »), résultat tapé sous la tige des unités, « Colonne suivante » et « Arrêter » à côté, correction
dessous.

## Version 0.56.2 : un geste jamais vu ne s'invite plus dans les planches

Retour de l'élève : une planche « −2 petit ami » lui donnait un −2 par grand ami (806 − 21), qu'il n'avait jamais
vu. Cause : le rattrapage des leçons ajoutées après coup (0.21) valide une leçon ajoutée quand la leçon qui la
SUIT est validée. L'endurance p5-e était « suivie » de p6-a (1 × 1), qui se fait sur une autre piste, en
parallèle des colonnes : valider 1 × 1 validait p5-e, p5-e7 et p5-e8, dont les cibles sont TOUS les gestes. Les
planches (pièges), le lièvre et tout ce qui lit les gestes appris croyaient les grands amis en soustraction et
les combinaisons acquis.

- Le rattrapage exige maintenant que la leçon qui PRÉCÈDE la leçon ajoutée, sur sa piste (sans les leçons à
  lire), soit validée (p5-e : p5-5).
- Réparation au chargement : une leçon rattrapée à tort et jamais pratiquée se rouvre.
- Contrôle : à chaque étape des colonnes (p1 à p5), planches « un geste » (seul, famille) et classiques, à 1,
  2 et 3 chiffres, sur les gestes appris : 3 342 planches, aucune ligne hors acquis. Le générateur était sain.

## Version 0.56.1 : plus rien n'apparaît sous la saisie pendant le calcul

Retour de l'élève : la consigne « Calculez sur votre soroban, puis Espace… » s'affichait sous la saisie une à
deux secondes après l'énoncé (et revenait après 10 s sans réponse), ce qui dérangeait l'œil. Elle est retirée de
sous la saisie et rangée dans « Options » ; sous la saisie, seulement la correction.

## Version 0.56.0 : refonte visuelle (audit visuel 0.55)

Audit visuel et ergonomique (portable 1366 × 768, tablette, clair et sombre, daltonisme), plus les retours de
l'élève sur ses captures (colonne trop chargée et pas assez centrée, feuille trop petite, marathon et denpyō).
Tous les chantiers en une version.

- **Écran d'exercice** (série) : une colonne centrée. L'énoncé, puis la saisie dessous, ALIGNÉS À DROITE (la
  réponse se tape sous la tige des unités) ; « Valider » à côté ; la correction juste sous la saisie (avant :
  450 px à droite). Un seul chrono : le temps du calcul (« 15,4 s / 22,5 s », l'origine de l'objectif en
  info-bulle) ; en épreuve, le temps total seul. La consigne aux 3 premiers calculs, puis après 10 s sans
  réponse. Les chiffres suivent la hauteur de l'écran (jusqu'à 3,6 rem ; colonnes longues entières).
  Leçons : l'en-tête se replie dès le début de l'entraînement (avant : à la première réponse).
- **Grande colonne** (réglage, Options de la série ou Réglages › Apparence) : façon téléprompteur, jusqu'à
  5,2 rem. Les feuilles, l'examen et le denpyō gardent leur taille réelle. **Masquer le chrono pendant
  l'apprentissage** (réglage) : le temps reste mesuré, et affiché en épreuve, défi et jeu.
- **Progression d'une série** : une case par calcul, à remplir (pleine bleue : juste ; creuse vermillon :
  faux ; grise : à venir). Les jauges deviennent des barres qui se remplissent. **Meilleur temps battu**
  (leçons) : « Meilleur temps : 52 CPM (avant 48) », après la réponse, 3 s, jamais pendant le calcul ; sur les
  colonnes justes récentes de la leçon (10 au moins).
- **Feuilles** : chiffres à la taille des nombres (2,4 rem jusqu'à 4 chiffres, 1,6 rem au-delà de 12
  caractères), cases élargies d'autant ; jusqu'à 1 500 px de large sur grand écran.
- **Denpyō** : le bordereau en grand (2 rem), à gauche, qui reste en vue ; flèches et numéro dessous ; la ligne
  du problème en cours repérée. Chaque problème : « Ligne 3 » en grand, « bordereaux 1 à 10 » dessous.
- **Marathon** : la colonne au centre, le sous-total sous les unités ; l'explication repliée pendant la course ;
  « lignes de 1 chiffre (départ à 2 possible) ».
- **Flash anzan et dictée** : réglages et explications repliés pendant l'exercice (bouton « Réglages ») : le
  flash tient dans l'écran en 1366 × 768. Un seul « Commencer » (avant : un second attendait sous un écran
  vide). « À mon niveau » en un clic (la marche du moment, comme dans la séance) ; les réglages sous
  « Personnaliser ».
- **Séance** : la barre devient une ligne fine (« Séance ▬▬▬▬▭▭▭ 4 / 7 · Anzan ») ; pendant une étape,
  « Aujourd'hui » reste actif dans le menu et le fil dit « Aujourd'hui › Séance du jour · étape 4 / 7 : … ».
- **Accueil** : une ligne (« 15e kyū → 14e kyū · encore 4 leçons ») ; le mot du prof en 3 phrases (aujourd'hui,
  pourquoi, la veille), le reste dans « En savoir plus » ; un **tableau de bord** : la barre vers le prochain kyū
  (leçons faites sur exigées) et la vitesse des 8 dernières semaines au même format (chaque geste comparé à
  lui-même : un geste plus lent qui arrive ne fait pas croire à un recul, `core/tableauBord.js`). L'objectif
  lointain passe en bas. L'examen blanc à la place de la leçon : la raison de la leçon n'est plus dite (elle
  contredisait « Aujourd'hui : l'examen blanc »). **Bilan de séance** en tuiles (exercices, justesse en barre,
  minutes, records) et la liste de ce qui a progressé.
- **Couleurs** : l'action principale en encre pleine ; le vermillon pour l'erreur et l'attention seulement ; le
  juste en bleu (#005ea8 ; #7cc4ff en sombre), aussi la bonne tige du placement (le vert se confondait avec
  le vermillon en protanopie et deutéranopie). Fond papier #faf9f6 et encre #141414 ; sombre #121212 et
  #ebe9e4 (plus de noir et blanc purs). Option **fond crème** (Réglages › Apparence). Le menu garde la marque
  vermillon. Niveaux (argent, or) : texte à l'encre, le métal sur une pastille.
- **Cibles** : choix des tables en boutons bascule ; « ? » des feuilles à 28 px ; au doigt (écran tactile) :
  cases de 26 px dans une ligne de 44 px, boutons et liens de 44 px. Touches lisibles dans les boutons.
- **Pages de choix** : une phrase, puis « Comment ça marche ? » replié (Leçons, Drills, Tables, Flash anzan) ;
  un seul bouton plein par écran (Tables : « Retenir » quand il y a des produits à retenir).

## Annexe D (0.47) — Les seuils et leur statut

SOURCÉ : règlement ou sujets modèles officiels (shuzan.jp). ÉLÈVE : choix de l'élève, après discussion.
CONCEPTION : choix de l'agent, sans source ; à recalibrer sur des données quand il y en aura.

| Seuil | Valeur | Statut |
|---|---|---|
| Grille des examens (lignes, chiffres, nombres, durées, points, seuils 0,6 / 0,7 / 0,8) | `epreuves.js` | SOURCÉ |
| Décimaux du 1er au 3e kyū : moitié, places, au moins une virgule ; ÷ entières exactes | `epreuves.js` | SOURCÉ (sujets modèles) |
| Arrondi : millième (nombres sans unité), yen (montants) | `arrondiDuProbleme` | SOURCÉ (règle 1-3 kyū) |
| Vitesse d'une leçon : 80 % de la cadence d'examen du grade qui l'exige | `PART_CADENCE_LECON` | ÉLÈVE (0.42) |
| Argent = seuil du mini-test ; or 80 % ; platine 80 % de l'or | `minitest.js` | ÉLÈVE (0.42) pour l'argent ; CONCEPTION pour or et platine |
| Mini-test : 15 calculs, 13 justes (réduit par chiffre au-delà) | `testMin` | CONCEPTION |
| Leçon bloquée : 3 mini-tests ratés ou 7 jours | `ECHECS_TEST_MAX`, `JOURS_LECON_MAX` | CONCEPTION, validé par l'élève (0.42.1) |
| Dette de vitesse : 3e échec pour la seule vitesse | `LENTEURS_AVANT_DETTE` | CONCEPTION (0.47, simulation) |
| 2 mini-tests par jour | `MINI_TESTS_PAR_JOUR` | CONCEPTION, validé par l'élève (0.43) |
| Porte × ÷ : 7 jours de pratique | `JOURS_PORTE_MULDIV` | ÉLÈVE (0.42) |
| Porte d'une leçon : 75 % de l'erreur par chiffre du kyū préparé (7e au plus bas), geste endetté, 20 colonnes | `porteLecon` | ÉLÈVE (0.55) |
| Révisions : J+1, 3, 7, 14, 30, 90 | `revision.js` | CONCEPTION (boîtes de Leitner classiques) |
| Recul d'un geste : 15 % plus lent deux semaines de suite | `RECUL` | CONCEPTION |
| Plateau : moins de 5 % de gain en 2 à 3 semaines | `maitrise.js` | CONCEPTION |
| Produit des tables « à retravailler » : faux ou plus de 2,5 s | `SEUIL_PRODUIT_S` | CONCEPTION |
| Produit « à retenir » : 2 erreurs sur 6 ; retenu : 3 jours justes à froid | `MEMO` | CONCEPTION, à la demande de l'élève (0.45) |
| Acharnement de mémoire : 1 nouveau par jour, 3 fragiles au plus, écarts 3 → 7, 5 réussites | `MEMO` | ÉLÈVE pour le principe (0.46), CONCEPTION pour les nombres |
| Chaîne d'anzan : 6 calculs, 5 justes sur 6 dont 3 sans image, −1 après 2 erreurs sur 4 | `CHAINE` | ÉLÈVE pour le principe (0.46), CONCEPTION pour les nombres |
| Erreur probable : le geste le plus dur d'une colonne fausse non localisée ; −0,15 par colonne juste ; moitié du poids d'une erreur avérée dans le ciblage | `DECROISSANCE_PROBABLE`, `detteEffective` | CONCEPTION (0.48) |
| Repli : remédiation au 2e échec de justesse ; ~5 min (5 à 20 colonnes), plafond ×3 ; geste ×6 ; −2 lignes, +1 toutes les 3 justes ; 10 (ou 3) justes d'affilée | `remediation.js` | CONCEPTION (0.49) |
| Dette de justesse : leçons de format, 5e échec de justesse, 85 % sur 30 colonnes d'entraînement | `remediation.js` | ÉLÈVE pour les 85 % (0.49), CONCEPTION pour le reste |
| Vérification : mercredi et samedi ; lecture 3 chiffres à 2 s au départ, ×0,9 / ×1,25, +1 chiffre après 3 justes à 1,2 s, −1 après 2 erreurs ; détection 20 s, −1 / +2 ; feuille : allure de l'élève + 25 % | `minaoshi.js` | ÉLÈVE pour la fréquence, la progressivité et le chrono unique (0.49-0.50), CONCEPTION pour les nombres |
| Coût des gestes : 300 colonnes, 40 au moins, une famille estimée à partir de 15 occurrences | `coutGestes.js` | CONCEPTION (0.50) |
| Pièges surpondérés en cours : +1,5 par piège (2 au plus), +2 au geste le moins vu | `generateur.js` | ÉLÈVE pour la liste (0.44), CONCEPTION pour les poids |
