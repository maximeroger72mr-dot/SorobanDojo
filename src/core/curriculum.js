/**
 * Parcours des leçons guidées : paliers et sous-paliers.
 *
 * Les exercices se font sur un VRAI soroban : l'application affiche la colonne (ou l'opération),
 * l'élève tape le résultat, l'application corrige et explique si besoin.
 *
 * Champs d'un sous-palier :
 *  - type        : 'addsub' (colonne), 'mul' ou 'div'
 *  - cibles      : motifs travaillés (chaque ligne en contient au moins un quand c'est possible)
 *  - cumul       : false (défaut) → seuls les gestes directs + les cibles sont permis : on répète
 *                  CE geste et aucun autre ami ; true → tous les motifs déjà vus sont permis (révision)
 *  - chiffres    : chiffres par ligne ; lignes : lignes par colonne (la 1re est posée)
 *  - repetitions : nombre de colonnes justes ou fausses à faire avant le mini-test
 *  - pourquoi    : explication du geste ; demos : exemples animés
 *  - type 'theorie'  : leçon à lire (Leçon 0), validée par « J'ai lu et compris » ;
 *  - type 'table'    : produit de la table à écrire sur DEUX chiffres (2 × 3 = « 06 ») ;
 *  - types décimaux  : 'addsubdec', 'muldec', 'divdec', 'divarrondi', 'arrondiunite', placement op 'muldec' ;
 *  - type 'placement': réflexe de position (sur quelle tige commence la multiplication / division) ;
 *  - zeros : exercices avec zéros internes ; chiffresMax : alterne entre chiffres et chiffresMax ;
 *  - type 'anzan' : calcul mental en flash (nombres montrés un par un : `duree` secondes chacun),
 *                   avec les gestes vus jusqu'à la leçon `apres` ; testMin : réussites exigées au mini-test ;
 *                   lignesDepart : longueur de chaîne au départ (2 par défaut), elle s'allonge ensuite
 *  - type 'photo' : un soroban s'affiche `duree` secondes, on tape le nombre (visualisation) ;
 *  - type 'tenir' : un nombre en chiffres, on le pose sur le soroban imaginaire `tenir` secondes,
 *                   puis on compare avec le vrai (auto-évalué : O / N) ;
 *  - palier `mental` : piste parallèle (anzan), qui ne bloque pas le parcours soroban ; chaque
 *                   leçon s'ouvre quand la leçon soroban `apres` est validée.
 *
 * Pour modifier la progression : éditer PALIERS. Tout le reste (déblocage, génération,
 * révisions, suggestions) s'adapte.
 */

import { D, famille, TOUS_LES_MOTIFS, analyserMotif } from './motifs.js';
import { genererColonneVariee, creerMemoire, avecCasLimites, casLimitesActifs, estPiege, analyserOperation } from './generateur.js';
import { genererColonneDirecte, genererColonneAmi, leconAmiSimple } from './colonnesDirectes.js';
import { objectifGestes } from './phases.js';
import { evaluer } from './maitrise.js';
import {
  genererMultiplication, genererDivision, aideDivision, genererPlacement, genererPlacementDecimal,
  genererColonneDecimale, genererMultiplicationDecimaleSimple, genererDivisionDecimaleExacte, genererDivisionDecimale, genererMultiplicationDecimale, genererMarche, avecZeroFinal, etapesMultiplication } from './multiplication.js';
import { alea } from './hasard.js';

const DIRECT = famille('direct');
const PETIT = famille('petit');
const GRAND = famille('grand');
const MIXTE = famille('mixte');
const plus = (cles) => cles.filter((c) => c.startsWith('+'));
const moins = (cles) => cles.filter((c) => c.startsWith('-'));

/** Mini-test : nombre d'exercices et minimum de réussites. */
export const TEST = { exercices: 15, reussitesMin: 13 };

export const PALIERS = [
  {
    id: 'p0', titre: 'Bien commencer',
    sousPaliers: [
      { id: 'p0-1', titre: 'Leçon 0 : tenue, lecture et vitesse', type: 'theorie', repetitions: 0,
        pourquoi: 'Quelques réglages qui changent tout, à lire une fois puis à garder en tête.',
        sections: [
          ['Le soroban', 'Posé à plat, la barre horizontale devant vous, les boules célestes en haut. Choisissez une tige marquée d\'un point, vers la droite, comme tige des unités : tous les nombres s\'alignent dessus. À l\'écran, l\'application montre moins de tiges que votre soroban (13, 17, 23 ou 27 selon les modèles) et place les unités sur la tige la plus à droite : sur le vôtre, gardez votre tige des unités et alignez-vous dessus.'],
          ['La main gauche', 'Elle tient le bord gauche du soroban pour qu\'il ne glisse pas, sans cacher les tiges. En multiplication et en division, son index sert de repère : il marque la tige où l\'on travaille, pour ne jamais perdre sa place.'],
          ['La main droite et le crayon', 'Seuls le pouce et l\'index bougent les boules : le pouce MONTE les terrestres ; l\'index les DESCEND et manœuvre la céleste dans les deux sens. Le crayon reste dans la main droite, serré entre la paume et l\'annulaire (ou l\'auriculaire), pointe vers l\'extérieur : on écrit le résultat sans le reprendre et sans lâcher le soroban.'],
          ['Gaucher ?', 'Inversez simplement les mains : la main gauche manipule (pouce et index, mêmes rôles), la main droite tient le bord droit et sert de repère. Les règles de calcul ne changent pas : on lit et on pose toujours les nombres de gauche à droite. Beaucoup de gauchers gardent toutefois la main droite pour les boules, comme on l\'enseigne au Japon : essayez les deux une semaine, puis gardez la plus naturelle.'],
          ['Lire une colonne : nombre par nombre', 'Pour 300 + 156 + 228, on pose 300, puis on AJOUTE 156 en entier (1 aux centaines, 5 aux dizaines, 6 aux unités, de gauche à droite), puis 228 de la même façon. On ne fait PAS colonne par colonne comme sur papier : le total est sur le soroban, il suffit d\'ajouter chaque nombre tel qu\'on le lit.'],
          ['Pourquoi de gauche à droite', 'On lit un nombre de gauche à droite : on le pose dans le même ordre, sans rien retenir de tête. Les retenues tombent sur des tiges déjà traitées, elles s\'ajoutent simplement.'],
          ['Remise à zéro', 'Inclinez le soroban vers vous (les terrestres tombent), reposez-le à plat, puis faites glisser l\'index de gauche à droite le long de la barre pour écarter les célestes. Deux secondes.'],
        ],
        pourquoiCaMarche: [
          ['La mémoire de travail est petite', 'De tête, on ne garde qu\'un petit nombre d\'éléments à la fois (environ 4 selon les études de psychologie cognitive, avec de grandes différences entre personnes). Sur papier, retenues et chiffres intermédiaires l\'encombrent vite. Le soroban la décharge : le total est posé sur les boules, la tête n\'a rien à retenir à part le nombre qu\'on lit.'],
          ['Pourquoi 5 et 4 boules', 'L\'œil reconnaît d\'un coup, sans compter, jusqu\'à 3 ou 4 objets (c\'est la « subitisation », bien étudiée en psychologie). Une tige se lit donc en un regard : la céleste (5 ou rien) plus un petit groupe de terrestres. C\'est aussi pour cela qu\'on lit les grands nombres par tranches de 3 chiffres.'],
          ['Du geste au réflexe', 'Au début, chaque ami demande une réflexion (« 4 = 5 − 1 »). Avec la répétition, le cerveau transforme cette règle en geste automatique, qui ne coûte plus d\'attention. D\'où les volumes d\'entraînement, et la vitesse qui vient d\'elle-même : on ne peut pas aller vite tant qu\'on réfléchit.'],
          ['Pourquoi les révisions espacées', 'Revoir une leçon juste avant de l\'oublier (après 1, 3, 7, 14, 30, puis 90 jours) la fixe bien mieux que de la répéter le même jour. C\'est le rôle des révisions du jour.'],
          ['Pourquoi mélanger ensuite', 'Répéter un geste en bloc l\'installe vite ; le mélanger ensuite avec les autres oblige à le CHOISIR, comme dans un vrai calcul. C\'est ce qui le rend durable : d\'où les séances de consolidation après chaque leçon.'],
          ['Et la tête dans tout ça ?', 'À force de manipuler, l\'image du soroban s\'installe dans la tête : c\'est l\'anzan. Le calcul mental des bons joueurs n\'est pas un don, c\'est ce soroban imaginaire, construit geste après geste.'],
        ],
        // Vérification : on valide la leçon en répondant juste à toutes les questions.
        quiz: [
          { q: 'Quel doigt fait MONTER les boules terrestres ?', choix: ['Le pouce', 'L\'index', 'Le majeur'], bonne: 0, pourquoi: 'Le pouce monte les terrestres ; l\'index les descend et manœuvre la céleste (« La main droite et le crayon »).' },
          { q: 'Et l\'index, que fait-il ?', choix: ['Il descend les terrestres et manœuvre la céleste', 'Il monte les terrestres', 'Il ne sert qu\'à tenir le crayon'], bonne: 0, pourquoi: 'L\'index DESCEND les terrestres et bouge la céleste dans les deux sens.' },
          { q: 'Quelle tige prendre comme tige des unités ?', choix: ['Une tige marquée d\'un point, vers la droite', 'La tige la plus à gauche', 'N\'importe laquelle, elle change à chaque calcul'], bonne: 0, pourquoi: 'Une tige marquée d\'un point, vers la droite, toujours la même : tous les nombres s\'alignent dessus (« Le soroban »).' },
          { q: 'Pour 300 + 156, comment pose-t-on 156 ?', choix: ['En entier, de gauche à droite : 1, puis 5, puis 6', 'Colonne par colonne, en partant des unités, comme sur papier', 'On calcule le total de tête, puis on le pose'], bonne: 0, pourquoi: 'Nombre par nombre, de gauche à droite : le total est sur le soroban, la tête n\'a rien à retenir (« Lire une colonne »).' },
          { q: 'À quoi sert la main gauche ?', choix: ['Elle tient le bord du soroban et sert de repère', 'Elle bouge les boules célestes', 'Elle tient le crayon'], bonne: 0, pourquoi: 'Elle tient le soroban sans cacher les tiges, et son index marque la tige de travail en multiplication et en division.' },
          { q: 'Comment remettre le soroban à zéro ?', choix: ['L\'incliner vers soi, le reposer, puis glisser l\'index le long de la barre', 'Le secouer', 'Repousser chaque boule une à une'], bonne: 0, pourquoi: 'Inclinez-le (les terrestres tombent), reposez-le, puis écartez les célestes d\'un glissé de l\'index : deux secondes.' },
        ],
        demos: [] },
      { id: 'p0-2', titre: 'Lire et poser un nombre', type: 'lire', repetitions: 30, sansRevision: true,
        pourquoi: 'C\'est la base de tout : une erreur de lecture (céleste prise pour une terrestre, mauvaise tige des unités) ressemble à une erreur de geste, et l\'on retravaille alors ce qui n\'est pas en cause.',
        regles: [
          'Chaque tige porte un chiffre. De droite à gauche : unités, dizaines, centaines…',
          'Seules les boules qui touchent la barre du milieu comptent.',
          'La boule du haut (céleste) vaut 5 ; chacune des 4 boules du bas (terrestres) vaut 1.',
          'Une tige sans boule contre la barre vaut 0.',
          'Les nombres s\'alignent sur la tige des unités (marquée d\'un point) : on les pose de gauche à droite.',
        ],
        demos: [] },
    ],
  },
  {
    id: 'p1', titre: 'Gestes directs',
    sousPaliers: [
      { id: 'p1-1', titre: 'Ajouter 1 à 4', cibles: D('+', [1, 2, 3, 4], 'direct'), chiffres: 1, lignes: 3, ops: ['+'], repetitions: 20, cumul: true, directsCourts: true, deuxTiges: true,
        pourquoi: 'Ajouter, c\'est faire monter des boules terrestres contre la barre, avec le POUCE, placé sous les boules : un seul mouvement vers le haut. Condition : les boules nécessaires doivent être libres (en bas).',
        demos: [{ depart: 0, op: '+', n: 3 }, { depart: 1, op: '+', n: 3 }] },
      { id: 'p1-2', titre: 'Retirer 1 à 4', cibles: D('-', [1, 2, 3, 4], 'direct'), chiffres: 1, lignes: 4, repetitions: 20, cumul: true, directsCourts: true,
        pourquoi: 'Retirer, c\'est éloigner des boules terrestres de la barre avec l\'INDEX, qui les pousse vers le bas. Pouce pour monter, index pour descendre : les deux doigts ne se gênent jamais.',
        demos: [{ depart: 4, op: '-', n: 3 }, { depart: 3, op: '-', n: 2 }] },
      { id: 'p1-3', titre: 'Le 5 et la pincée (6 à 9)', cibles: [...D('+', [5, 6, 7, 8, 9], 'direct'), ...D('-', [5, 6, 7, 8, 9], 'direct')], chiffres: 1, lignes: 4, repetitions: 20, cumul: true,
        pourquoi: 'La boule céleste vaut 5 et c\'est toujours l\'INDEX qui la manœuvre. Pour 6 à 9 (5 + 1 … 5 + 4), on fait UN seul geste : l\'index abaisse la céleste pendant que le pouce monte les terrestres, comme une pince. Pour retirer 6 à 9, c\'est l\'index seul, en UN SEUL mouvement : il relève la céleste et descend les terrestres dans la même trajectoire, sans s\'arrêter entre les deux.',
        demos: [{ depart: 2, op: '+', n: 5 }, { depart: 0, op: '+', n: 7 }, { depart: 9, op: '-', n: 6 }] },
      { id: 'p1-4', titre: 'Gestes directs à 2 et 3 chiffres', cibles: DIRECT, chiffres: 2, lignes: 4, repetitions: 20, cumul: true,
        pourquoi: 'On calcule NOMBRE PAR NOMBRE et de GAUCHE À DROITE : pour 12 + 35, on pose 12, puis on ajoute 35 en entier, d\'abord le 3 sur les dizaines, puis le 5 sur les unités, dans l\'ordre de lecture. Jamais colonne par colonne comme sur papier : le total courant est sur le soroban. Chaque tige se traite indépendamment.',
        demos: [{ depart: 12, op: '+', n: 35 }, { depart: 87, op: '-', n: 32 }] },
    ],
  },
  {
    id: 'p2', titre: 'Petits amis (compléments à 5)',
    sousPaliers: [
      { id: 'p2-0', titre: 'Les paires qui font 5', type: 'complement', cible: 5, repetitions: 20, testNombre: 20, testMin: 19, testSecondes: 60, sansRevision: true,
        pourquoi: 'Les petits amis reposent sur les paires qui font 5 : 1 et 4, 2 et 3. Au moment du geste, le complément doit venir tout seul, sinon la main s\'arrête et l\'on finit par calculer de tête.',
        demos: [] },
      { id: 'p2-1', titre: '+4 et +3', cibles: D('+', [4, 3], 'petit'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 3, ajouter 4 : il ne reste qu\'une terrestre libre. Astuce : 4 = 5 − 1. L\'index abaisse la céleste (+5), puis descend 1 terrestre (−1). 1 et 4 sont « petits amis » (leur somme fait 5), de même 2 et 3.',
        demos: [{ depart: 3, op: '+', n: 4 }, { depart: 2, op: '+', n: 3 }] },
      { id: 'p2-2', titre: '+2 et +1', cibles: D('+', [2, 1], 'petit'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '2 = 5 − 3 et 1 = 5 − 4. Sur 4, ajouter 1 : l\'index abaisse la céleste et descend les 4 terrestres.',
        demos: [{ depart: 4, op: '+', n: 1 }, { depart: 3, op: '+', n: 2 }] },
      { id: 'p2-3', titre: 'Petits amis en addition, 2 et 3 chiffres', cibles: D('+', [1, 2, 3, 4], 'petit'), chiffres: 2, lignes: 5, repetitions: 50,
        pourquoi: 'Le petit ami peut tomber sur n\'importe quelle tige. Toujours de gauche à droite : chaque tige choisit son geste, direct ou petit ami.',
        demos: [{ depart: 34, op: '+', n: 43 }] },
      { id: 'p2-4', titre: '−4 et −3', cibles: D('-', [4, 3], 'petit'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 5, retirer 4 : aucune terrestre n\'est contre la barre. −4 = +1 − 5 : le pouce monte 1 terrestre, puis l\'index relève la céleste. On ajoute d\'abord le petit ami, puis on enlève le 5.',
        demos: [{ depart: 5, op: '-', n: 4 }, { depart: 6, op: '-', n: 3 }] },
      { id: 'p2-5', titre: '−2 et −1', cibles: D('-', [2, 1], 'petit'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '−2 = +3 − 5 et −1 = +4 − 5. Sur 5, retirer 1 : le pouce monte les 4 terrestres, l\'index relève la céleste.',
        demos: [{ depart: 5, op: '-', n: 1 }, { depart: 6, op: '-', n: 2 }] },
      { id: 'p2-6', titre: 'Petits amis en soustraction, 2 et 3 chiffres', cibles: D('-', [1, 2, 3, 4], 'petit'), chiffres: 2, lignes: 5, repetitions: 50,
        pourquoi: 'Même geste sur chaque tige concernée, de gauche à droite.',
        demos: [{ depart: 65, op: '-', n: 32 }] },
      { id: 'p2-7', titre: 'Tous les petits amis, 3 chiffres', cibles: PETIT, chiffres: 3, lignes: 5, repetitions: 50,
        pourquoi: 'Additions et soustractions mélangées : si les boules manquent sur une tige, le petit ami s\'impose. Avec la répétition, le geste devient un réflexe associé au chiffre.',
        demos: [{ depart: 342, op: '+', n: 413 }] },
    ],
  },
  {
    id: 'p3', titre: 'Grands amis en addition (compléments à 10)',
    sousPaliers: [
      { id: 'p3-0', titre: 'Les paires qui font 10', type: 'complement', cible: 10, repetitions: 20, testNombre: 20, testMin: 19, testSecondes: 60, sansRevision: true,
        pourquoi: 'Les grands amis reposent sur les paires qui font 10 : 1 et 9, 2 et 8, 3 et 7, 4 et 6, 5 et 5. Si l\'on hésite (« 10 − 7, ça fait… 3 »), la main s\'arrête : automatisez-les avant le geste.',
        demos: [] },
      { id: 'p3-1', titre: '+9 et +8', cibles: D('+', [9, 8], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 3, ajouter 9 donnerait 12 : impossible sur une tige. 9 = 10 − 1 : on retire 1 sur les unités, puis on ajoute 1 sur les dizaines (la retenue). 9 et 1 sont « grands amis » (leur somme fait 10). Ordre standard : d\'abord le complément, ensuite la retenue.',
        demos: [{ depart: 3, op: '+', n: 9 }, { depart: 4, op: '+', n: 8 }] },
      { id: 'p3-2', titre: '+7 et +6', cibles: D('+', [7, 6], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '7 = 10 − 3 et 6 = 10 − 4. Sur 8, ajouter 7 : l\'index descend 3 terrestres, puis le pouce monte 1 terrestre sur les dizaines.',
        demos: [{ depart: 8, op: '+', n: 7 }, { depart: 4, op: '+', n: 6 }] },
      { id: 'p3-3', titre: '+5 à +1', cibles: D('+', [5, 4, 3, 2, 1], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '5 = 10 − 5, 4 = 10 − 6 … 1 = 10 − 9. Le complément à retirer contient la céleste : l\'index la relève (et descend les terrestres d\'un même geste), puis la retenue.',
        demos: [{ depart: 7, op: '+', n: 5 }, { depart: 8, op: '+', n: 4 }, { depart: 9, op: '+', n: 1 }] },
      { id: 'p3-4', titre: 'Grands amis en addition, 2 et 3 chiffres', cibles: plus(GRAND), chiffres: 2, lignes: 5, repetitions: 50,
        pourquoi: 'La retenue tombe sur la tige de gauche, déjà calculée : c\'est pour cela qu\'on travaille de gauche à droite, la retenue s\'ajoute simplement.',
        demos: [{ depart: 39, op: '+', n: 85 }] },
    ],
  },
  {
    id: 'p4', titre: 'Grands amis en soustraction',
    sousPaliers: [
      { id: 'p4-1', titre: '−9 et −8', cibles: D('-', [9, 8], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 12, retirer 9 : les unités ne valent que 2. −9 = −10 + 1 : on retire d\'abord 1 sur les dizaines (l\'emprunt), puis on ajoute 1 sur les unités. En soustraction, l\'ordre s\'inverse : l\'emprunt d\'abord, le complément ensuite.',
        demos: [{ depart: 12, op: '-', n: 9 }, { depart: 11, op: '-', n: 8 }] },
      { id: 'p4-2', titre: '−7 et −6', cibles: D('-', [7, 6], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '−7 = −10 + 3 et −6 = −10 + 4. Sur 15, retirer 7 : l\'index retire 1 dizaine, puis le pouce monte 3 terrestres sur les unités.',
        demos: [{ depart: 15, op: '-', n: 7 }, { depart: 10, op: '-', n: 6 }] },
      { id: 'p4-3', titre: '−5 à −1', cibles: D('-', [5, 4, 3, 2, 1], 'grand'), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: '−5 = −10 + 5 … −1 = −10 + 9. On emprunte 1 dizaine, puis on ajoute le grand complément (céleste, ou pincée céleste + terrestres).',
        demos: [{ depart: 13, op: '-', n: 5 }, { depart: 10, op: '-', n: 1 }] },
      // 0.39 : premier nombre à 3 chiffres, assez grand pour toutes les soustractions de la colonne
      // (avant : 4 chiffres une fois sur deux, quand les lignes passaient à 3 chiffres).
      { id: 'p4-4', titre: 'Grands amis en soustraction, 2 chiffres (départ à 3 chiffres)', cibles: moins(GRAND), chiffres: 2, departChiffres: 3, lignes: 5, repetitions: 50,
        pourquoi: 'L\'emprunt se prend sur la tige de gauche, déjà calculée. Toujours de gauche à droite.',
        demos: [{ depart: 95, op: '-', n: 17 }] },
      // 0.54 (audit des exercices 0.51) : p4-5 doublait la part d'amis par chiffre (0,32 → 0,56) : une marche à 2 chiffres.
      { id: 'p4-5a', titre: 'Tous les grands amis, 2 chiffres', cibles: GRAND, chiffres: 2, lignes: 5, repetitions: 40,
        pourquoi: 'Additions et soustractions mêlées, sur deux tiges : à chaque chiffre, la question « la tige peut-elle l\'absorber ? ». Oui : geste direct. Non : le grand ami.',
        demos: [{ depart: 23, op: '+', n: 19 }, { depart: 96, op: '-', n: 27 }] },
      { id: 'p4-5', titre: 'Tous les grands amis, 3 chiffres', cibles: GRAND, chiffres: 3, lignes: 5, repetitions: 50,
        pourquoi: 'Repérez le passage de la dizaine avant de bouger : si la tige ne peut pas absorber le chiffre, c\'est le grand ami. Complément d\'abord en addition, emprunt d\'abord en soustraction.',
        demos: [{ depart: 876, op: '+', n: 285 }, { depart: 952, op: '-', n: 663 }] },
    ],
  },
  {
    id: 'p5', titre: 'Combinaisons et révision générale',
    sousPaliers: [
      { id: 'p5-1', titre: '+6 à +9 combinés (grand ami + petit ami)', cibles: plus(MIXTE), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 5, ajouter 6 : grand ami, il faut retirer 4… mais aucune terrestre n\'est posée. Le −4 se fait par le petit ami (+1 −5). Geste complet : pouce +1, index relève la céleste, puis pouce +1 sur les dizaines.',
        demos: [{ depart: 5, op: '+', n: 6 }, { depart: 6, op: '+', n: 8 }] },
      { id: 'p5-2', titre: '−6 à −9 combinés', cibles: moins(MIXTE), chiffres: 1, lignes: 5, repetitions: 50,
        pourquoi: 'Sur 13, retirer 8 : on emprunte 1 dizaine, puis il faut ajouter 2 sur un 3 : pas assez de terrestres, petit ami +5 −3. Geste : index −1 sur les dizaines, index abaisse la céleste, index descend 3 terrestres.',
        demos: [{ depart: 13, op: '-', n: 8 }, { depart: 12, op: '-', n: 6 }] },
      // 0.54 : p5-3 (le coût par chiffre le plus haut du parcours) arrivait juste après les combinaisons à 1 chiffre
      // d'UN sens : les deux sens mêlés à 1 chiffre d'abord.
      { id: 'p5-3a', titre: 'Combinaisons +6 à +9 et −6 à −9 mêlées, 1 chiffre', cibles: MIXTE, chiffres: 1, lignes: 5, repetitions: 40,
        pourquoi: 'Les deux sens à la suite : en addition, grand ami puis petit ami ; en soustraction, l\'emprunt puis le petit ami. Dites-vous le geste avant de bouger.',
        demos: [{ depart: 6, op: '+', n: 8 }, { depart: 13, op: '-', n: 8 }] },
      { id: 'p5-3', titre: 'Combinaisons, 2 et 3 chiffres', cibles: MIXTE, chiffres: 2, lignes: 5, repetitions: 50,
        pourquoi: 'Les combinaisons arrivent sur n\'importe quelle tige. Décomposez calmement : grand ami d\'abord, et son complément par le petit ami.',
        demos: [{ depart: 56, op: '+', n: 67 }] },
      { id: 'p5-4', titre: 'Retenues et emprunts en cascade', cibles: ['cascade+', 'cascade-'], chiffres: 2, lignes: 4, repetitions: 30, cumul: true,
        pourquoi: 'Une retenue qui tombe sur un 9 : ce 9 devient 0 (grand ami, −9) et la retenue continue plus à gauche. Un emprunt sur un 0 le transforme en 9 et continue. C\'est la même règle, répétée.',
        demos: [{ depart: 99, op: '+', n: 1 }, { depart: 100, op: '-', n: 1 }, { depart: 95, op: '+', n: 17 }] },
      // Mini-test de 20 colonnes (17 justes) : 15 ne suffisent pas à poser les 54 gestes.
      { id: 'p5-5', titre: 'Révision générale, 3 chiffres', cibles: TOUS_LES_MOTIFS, chiffres: 3, lignes: 5, repetitions: 50, cumul: true, testNombre: 20, testMin: 17,
        pourquoi: 'Tous les gestes sont permis : chaque tige choisit le sien. C\'est le calcul courant.',
        demos: [{ depart: 478, op: '+', n: 685 }] },
      // 0.44 : vérifier sans tout refaire (見直し). À lire, avec un quiz ; le jeu « Juste ou faux ? » l'entraîne.
      { id: 'p5-v', titre: 'Vérifier vite (見直し), sans tout refaire', type: 'theorie', repetitions: 0,
        pourquoi: 'Recalculer toute une planche pour la vérifier coûte autant que la faire. Quelques contrôles de quelques secondes attrapent l\'essentiel des erreurs ; on ne recalcule que ce qui est douteux.',
        sections: [
          ['Le contrôle des unités (2 à 3 secondes)', 'Additionnez seulement les chiffres des unités de la colonne, avec leurs signes. Pour 47 + 38 − 25 + 61 : 7 + 8 − 5 + 1 = 11. Le résultat doit finir par 1 : 121 passe, 131 aussi (ce contrôle ne voit pas les dizaines), mais 124 est faux. Il attrape une ligne oubliée (sauf si elle finit par 0) et un geste raté sur la tige des unités.'],
          ['L\'ordre de grandeur (3 à 5 secondes)', 'Arrondissez chaque nombre à son premier chiffre et additionnez : 472 + 385 − 251 + 618 ≈ 500 + 400 − 300 + 600 = 1 200. Le résultat (1 224) doit en être proche. Un résultat de 2 224 ou de 224 trahit une retenue perdue ou une tige décalée : l\'erreur la plus chère, car elle porte sur le premier chiffre.'],
          ['La preuve par 9, pour × et ÷', 'Réduisez chaque facteur à la somme de ses chiffres (jusqu\'à un seul chiffre, 9 compte pour 0). 347 × 26 = 9 022 : 3 + 4 + 7 = 14 → 1 + 4 = 5 ; 2 + 6 = 8 ; 5 × 8 = 40 → 4 ; et 9 + 0 + 2 + 2 = 13 → 4. Les deux côtés donnent 4 : c\'est cohérent. Pour une division, on vérifie diviseur × quotient (+ reste) = dividende. La preuve par 9 ne voit pas deux chiffres inversés (9 202 au lieu de 9 022).'],
          ['Marquer les colonnes douteuses', 'Pendant le calcul, une hésitation, une ligne relue, une retenue pas nette : marquez la colonne d\'un point (dans les feuilles de l\'application : la case « ? » sous la réponse). La vérification commence par elles : ce sont les seules qu\'on recalcule, en entier.'],
          ['Recalculer dans l\'autre sens', 'Une colonne à recalculer se refait de bas en haut : on ne refait pas la même erreur au même endroit. Si les deux résultats diffèrent, un troisième calcul tranche.'],
          ['Ce que les contrôles ne voient pas', 'Deux erreurs qui se compensent, une erreur de dizaines quand les unités sont justes, deux chiffres inversés. C\'est pourquoi on recalcule quand même les colonnes douteuses. À l\'examen : d\'abord tout faire, puis les contrôles rapides sur tout, puis le recalcul des douteuses s\'il reste du temps.'],
        ],
        quiz: [
          { q: '58 + 27 − 14 + 33 : par quel chiffre le résultat doit-il finir ?', choix: ['4', '8', '6'], bonne: 0, pourquoi: '8 + 7 − 4 + 3 = 14 : le résultat finit par 4 (c\'est 104).' },
          { q: 'Le contrôle des unités passe. La colonne est-elle juste à coup sûr ?', choix: ['Non : une erreur sur les dizaines ou au-delà lui échappe', 'Oui, toujours', 'Oui, si la colonne a moins de 10 lignes'], bonne: 0, pourquoi: 'Il ne regarde que les unités : il faut aussi l\'ordre de grandeur, et recalculer les colonnes douteuses.' },
          { q: 'Une colonne à recalculer : dans quel sens ?', choix: ['De bas en haut', 'De haut en bas, comme la première fois', 'Peu importe'], bonne: 0, pourquoi: 'Dans l\'autre sens, on ne refait pas la même erreur au même endroit.' },
          { q: 'Par quelles colonnes commencer la vérification ?', choix: ['Celles marquées douteuses pendant le calcul', 'La première de la feuille', 'Les plus longues'], bonne: 0, pourquoi: 'Les colonnes où l\'on a hésité sont celles qui ont le plus de chances d\'être fausses.' },
        ] },
      // Du format d'entraînement (5 lignes) au format d'examen (10 lignes) : deux marches, 7 puis 8.
      { id: 'p5-e7', titre: 'Endurance : 7 lignes de 1 à 2 chiffres', cibles: TOUS_LES_MOTIFS, chiffres: 1, chiffresMax: 2, lignes: 7, repetitions: 20, cumul: true,
        pourquoi: 'Jusqu\'ici, vos colonnes avaient 5 lignes, le format des 10e et 9e kyū ; au 8e kyū, elles en ont 8, au 7e, 10. On allonge par marches : 7 lignes d\'abord. Rien de nouveau dans les gestes : c\'est l\'attention qui apprend à tenir un peu plus longtemps.',
        demos: [] },
      { id: 'p5-e8', titre: 'Endurance : 8 lignes de 1 à 2 chiffres', cibles: TOUS_LES_MOTIFS, chiffres: 1, chiffresMax: 2, lignes: 8, repetitions: 20, cumul: true,
        pourquoi: 'Une ligne de plus. Gardez le même rythme de la première à la dernière ligne : c\'est le signe que l\'endurance s\'installe. C\'est le format du 8e kyū ; la marche suivante, 10 lignes, est celui du 7e.',
        demos: [] },
      { id: 'p5-e', titre: 'Endurance : 10 lignes de 1 à 2 chiffres', cibles: TOUS_LES_MOTIFS, chiffres: 1, chiffresMax: 2, lignes: 10, repetitions: 30, cumul: true,
        pourquoi: 'À partir du 7e kyū, une colonne d\'examen a 10 lignes (5 aux 10e et 9e kyū, 8 au 8e). Le geste ne change pas : c\'est l\'attention qui doit tenir jusqu\'au bout. Gardez le même rythme de la 1re à la 10e ligne, et lisez la ligne suivante pendant que la main finit.',
        demos: [] },
    ],
  },
  {
    id: 'p6', titre: 'Multiplication (両落とし)',
    sousPaliers: [
      { id: 'p6-a', titre: '1 × 1 : un produit, deux tiges (« 06 »)', type: 'table', repetitions: 40,
        pourquoi: 'En multiplication japonaise, chaque produit de la table occupe TOUJOURS deux tiges : la dizaine et l\'unité. 7 × 8 = « 56 », mais 2 × 3 = « 06 » : la tige des dizaines reste vide, et c\'est elle qui garde le décalage juste pour la suite. Ici, tapez chaque produit sur deux chiffres (06, 00, 56) : c\'est la convention à ancrer, et en même temps un entraînement de vitesse sur la table.',
        demos: [{ a: 2, b: 3 }, { a: 7, b: 8 }] },
      { id: 'p6-0', titre: 'Où poser le premier produit ?', type: 'placement', op: 'mul', repetitions: 40,
        pourquoi: 'Avant de multiplier, il faut savoir OÙ commencer, sans réfléchir. Règle : comptez les chiffres des deux nombres (37 × 85 : 2 + 2 = 4). La dizaine du premier produit se pose sur la 4e tige en comptant la tige des unités comme la 1re. Cliquez la bonne tige le plus vite possible : ce réflexe doit devenir automatique, c\'est lui qui évite les résultats décalés. L\'index gauche se pose ensuite sur cette tige et la marque pendant tout le calcul.',
        demos: [] },
      { id: 'p6-1a', titre: '2 × 1 : deux produits, sans retenue', type: 'mul', m: 2, n: 1, marche: 'mul-direct', marcheDe: 'p6-1', repetitions: 50,
        pourquoi: 'On ne pose ni le multiplicande ni le multiplicateur : on les lit sur la feuille, et l\'on ne pose que les produits de la table, chacun sur DEUX tiges. Pour 46 × 3 : 4 × 3 = 12 d\'abord, puis 6 × 3 = 18 une tige plus à droite. Dans cette première marche, les deux produits ont deux chiffres et s\'ajoutent sans aucune retenue : toute votre attention va à la place des produits. On avancera par petites marches, une difficulté à la fois.',
        demos: [{ a: 46, b: 3 }] },
      { id: 'p6-1b', titre: '2 × 1 : deux produits, avec retenue', type: 'mul', m: 2, n: 1, marche: 'mul-retenue', marcheDe: 'p6-1', repetitions: 50,
        pourquoi: 'Même placement, mais le second produit fait maintenant une retenue en s\'ajoutant au premier. Pour 67 × 8 : 48, puis 56 une tige à droite ; le 5 s\'ajoute au 8 et la retenue remonte sur la tige de gauche. C\'est un grand ami ordinaire : le geste est connu, il se fait simplement au milieu d\'une multiplication.',
        demos: [{ a: 67, b: 8 }] },
      { id: 'p6-1c', titre: '2 × 1 : un produit à un seul chiffre (« 06 »)', type: 'mul', m: 2, n: 1, marche: 'mul-court', marcheDe: 'p6-1', repetitions: 50,
        pourquoi: 'Quand un produit n\'a qu\'un chiffre (2 × 4 = 8), il occupe quand même deux tiges : « 08 ». Sa tige des dizaines reste vide, et le chiffre se pose sur la suivante. C\'est l\'erreur de placement la plus fréquente : on pose le 8 une tige trop à gauche. Pour 72 × 4 : 28, puis « 08 » : le 8 tombe sur la tige des unités.',
        demos: [{ a: 72, b: 4 }, { a: 23, b: 3 }] },
      { id: 'p6-1d', titre: '2 × 1 : un produit qui finit par 0', type: 'mul', m: 2, n: 1, marche: 'mul-zero', marcheDe: 'p6-1', repetitions: 50,
        pourquoi: 'Un produit comme 5 × 6 = 30 ne pose rien sur sa seconde tige. Il faut pourtant la compter : la main passe dessus sans rien toucher. Pour 45 × 6 : 24, puis 30 une tige à droite ; le 3 s\'ajoute au 4, et les unités restent à 0. Résultat 270.',
        demos: [{ a: 45, b: 6 }] },
      { id: 'p6-1', titre: '2 chiffres × 1 chiffre', type: 'mul', m: 2, n: 1, repetitions: 50,
        pourquoi: 'Méthode japonaise actuelle, 両落とし (« les deux tombent ») : on ne pose ni le multiplicande ni le multiplicateur, on les lit sur la feuille. On ne pose que les produits de la table, chacun sur DEUX tiges (dizaine, unité ; 2 × 3 s\'écrit « 06 »). On commence à gauche. Position du premier produit : 2 + 1 = 3 chiffres au total, donc sa dizaine va sur la 3e tige en partant des unités. Chaque produit suivant se décale d\'une tige vers la droite.',
        demos: [{ a: 37, b: 8 }, { a: 23, b: 3 }] },
      { id: 'p6-2', titre: '3 et 4 chiffres × 1 chiffre', type: 'mul', m: 3, n: 1, repetitions: 50,
        pourquoi: 'Même principe : 3 + 1 = 4 chiffres, donc premier produit sur la 4e tige (sa dizaine). Exemple 372 × 8 : 24, puis 56 une tige plus à droite, puis 16.',
        demos: [{ a: 372, b: 8 }] },
      { id: 'p6-3a', titre: '2 × 2 : quatre produits, sans retenue', type: 'mul', m: 2, n: 2, marche: 'mul22-direct', marcheDe: 'p6-3', repetitions: 30,
        pourquoi: 'Quatre produits au lieu de deux. Pour 24 × 12 : on prend le 2 et on le multiplie par 1 puis par 2 (02, puis 04 une tige à droite) ; on passe au 4, qui commence une tige plus à droite que le 2 : 4 × 1 = 04, puis 4 × 2 = 08. Dans cette marche, aucun produit ne fait de retenue : toute votre attention va à l\'ordre des produits et à leur place. Dites les produits à voix basse en les posant.',
        demos: [{ a: 24, b: 12 }, { a: 43, b: 51 }] },
      { id: 'p6-3b', titre: '2 × 2 : avec des retenues', type: 'mul', m: 2, n: 2, marche: 'mul22-retenue', marcheDe: 'p6-3', repetitions: 30,
        pourquoi: 'Même ordre, mêmes places, mais les produits font maintenant des retenues en s\'ajoutant. Elles restent à l\'intérieur des deux tiges du produit : la main ne sort pas de sa zone. Pour 93 × 31 : 27, puis 09 ; puis 09 qui s\'ajoute au 9 déjà posé (grand ami), puis 03.',
        demos: [{ a: 93, b: 31 }] },
      { id: 'p6-3c', titre: '2 × 2 : la retenue qui déborde à gauche', type: 'mul', m: 2, n: 2, marche: 'mul22-deborde', marcheDe: 'p6-3', repetitions: 30,
        pourquoi: 'Le cas qui fait perdre sa place : en s\'ajoutant, un produit fait monter une retenue sur une TROISIÈME tige, à gauche de ses deux tiges. L\'index gauche ne doit pas la suivre : il reste sur la tige du produit en cours. Dans l\'exemple animé, regardez le produit signalé « déborde » : la retenue part à gauche, puis on reprend exactement où l\'on était.',
        demos: [{ a: 37, b: 65 }, { a: 69, b: 31 }] },
      { id: 'p6-3', titre: '2 chiffres × 2 chiffres', type: 'mul', m: 2, n: 2, repetitions: 50,
        pourquoi: 'Pour 37 × 85 : 4 chiffres au total. On prend le 3 et on le multiplie par 8 puis par 5 (24, puis 15 une tige à droite) ; on passe au 7 : 7 × 8 = 56 se pose là où commençait le 15 (une tige à droite du 24), puis 7 × 5 = 35. Regardez bien le 56 dans l\'exemple animé : en s\'ajoutant, il fait DÉBORDER une retenue sur la tige de gauche. C\'est le moment où l\'on perd sa place : l\'index gauche ne suit pas la retenue, il reste sur sa tige. Plus d\'une multiplication sur deux en contient une.',
        demos: [{ a: 37, b: 85 }, { a: 68, b: 79 }] },
      { id: 'p6-4', titre: '3 chiffres × 2 chiffres', type: 'mul', m: 3, n: 2, repetitions: 50,
        pourquoi: '5 chiffres au total : premier produit sur la 5e tige. Chaque chiffre du multiplicande commence une tige plus à droite que le précédent.',
        demos: [{ a: 246, b: 37 }] },
    ],
  },
  {
    id: 'p7', titre: 'Division (片落とし)',
    sousPaliers: [
      { id: 'p7-0', titre: 'Où poser le premier chiffre du quotient ?', type: 'placement', op: 'div', repetitions: 40,
        pourquoi: 'Le dividende est posé à droite. On compare son début au diviseur : s\'il est plus grand ou égal (156 ÷ 12 : 15 ≥ 12), le premier chiffre du quotient se pose DEUX tiges à gauche du premier chiffre du dividende ; s\'il est plus petit (108 ÷ 12 : 10 < 12), JUSTE à gauche. Cliquez la bonne tige : ce réflexe doit être immédiat. L\'index gauche se pose ensuite sur cette tige.',
        demos: [] },
      { id: 'p7-1', titre: '÷ 1 chiffre, quotient 1 chiffre', type: 'div', nd: 1, nq: 1, repetitions: 50,
        pourquoi: 'Méthode 片落とし : on pose seulement le dividende ; le diviseur se lit sur la feuille. On compare le début du dividende au diviseur : plus grand ou égal → le chiffre du quotient se pose DEUX tiges à gauche (une tige libre) ; plus petit → JUSTE à gauche. Puis on retire le produit (quotient × diviseur, sur deux tiges) juste à droite du quotient.',
        demos: [{ a: 14, b: 2 }, { a: 72, b: 8 }] },
      { id: 'p7-2a', titre: 'Quotient à 2 chiffres : deux petits produits', type: 'div', nd: 1, nq: 2, marche: 'div-court', marcheDe: 'p7-2', repetitions: 30,
        pourquoi: 'On répète le geste de la leçon précédente pour chaque chiffre du quotient. Pour 84 ÷ 4 : 8 ÷ 4 = 2, on retire 2 × 4 = 8 ; puis 4 ÷ 4 = 1, on retire 4. Dans cette première marche, les produits à retirer n\'ont qu\'un chiffre : toute votre attention va à la place des chiffres du quotient.',
        demos: [{ a: 84, b: 4 }] },
      { id: 'p7-2b', titre: 'Quotient à 2 chiffres : produits à deux chiffres', type: 'div', nd: 1, nq: 2, marche: 'div-direct', marcheDe: 'p7-2', repetitions: 50,
        pourquoi: 'Les produits à retirer ont maintenant deux chiffres, mais se retirent sans emprunt. Pour 252 ÷ 7 : 25 ÷ 7 = 3, on retire 21, il reste 4 ; puis 42 ÷ 7 = 6, on retire 42. Le reste du premier pas devient le début du second : c\'est lui qu\'il faut lire sur le soroban, pas sur la feuille.',
        demos: [{ a: 252, b: 7 }] },
      { id: 'p7-2c', titre: 'Quotient à 2 chiffres : retirer avec un emprunt', type: 'div', nd: 1, nq: 2, marche: 'div-emprunt', marcheDe: 'p7-2', repetitions: 50,
        pourquoi: 'Le produit se retire cette fois avec un emprunt. Pour 216 ÷ 8 : 21 ÷ 8 = 2, on retire 16 de 21 : le 6 ne se retire pas du 1, on emprunte une dizaine (grand ami). Il reste 5, donc 56 ÷ 8 = 7. Le geste est connu : il se fait simplement au milieu d\'une division.',
        demos: [{ a: 216, b: 8 }] },
      { id: 'p7-2d', titre: 'Quotient à 2 chiffres : dividende finissant par 0', type: 'div', nd: 1, nq: 2, marche: 'div-zero', marcheDe: 'p7-2', repetitions: 50,
        pourquoi: 'Quand le dividende finit par 0, le dernier produit finit par 0 lui aussi (5 × 6 = 30) : on ne retire rien sur la dernière tige. Pour 150 ÷ 6 : 15 ÷ 6 = 2, on retire 12, il reste 3 ; puis 30 ÷ 6 = 5, on retire 30. Ne cherchez pas un chiffre de plus au quotient : le calcul est fini quand le dividende est vide.',
        demos: [{ a: 150, b: 6 }] },
      { id: 'p7-2', titre: '÷ 1 chiffre, quotient 2 et 3 chiffres', type: 'div', nd: 1, nq: 2, repetitions: 50,
        pourquoi: 'On répète pour chaque chiffre du quotient, avec le reste. L\'unité du quotient se trouve 2 tiges à gauche de l\'unité du dividende (1 chiffre au diviseur + 1).',
        demos: [{ a: 156, b: 4 }] },
      { id: 'p7-ea', titre: 'Diviser par 2 chiffres : l\'estimation tombe juste', type: 'div', nd: 2, nq: 1, marche: 'div21-direct', marcheDe: 'p7-e', repetitions: 30,
        pourquoi: 'Le diviseur a deux chiffres : on retire donc DEUX produits pour chaque chiffre du quotient. Pour 176 ÷ 44 : on arrondit 44 à 40, 176 ÷ 40 ≈ 4. On retire 4 × 4 = 16, puis 4 × 4 = 16 une tige plus à droite : le dividende est vide. Dans cette marche, l\'estimation est toujours la bonne : vous apprenez seulement le geste des deux produits. Les corrections viennent à la leçon suivante.',
        demos: [{ a: 176, b: 44 }, { a: 567, b: 63 }] },
      { id: 'p7-e', titre: 'Diviser par 2 chiffres : estimer et corriger', type: 'div', nd: 2, nq: 1, repetitions: 50, corrections: true,
        pourquoi: 'Personne ne connaît la table de 18 : on ESTIME. On arrondit le diviseur à sa dizaine (18 → 20, 43 → 40 ; on arrondit au-dessus dès que le 2e chiffre vaut 5 ou plus) et on divise le début du dividende par ce nombre rond : 144 ÷ 20 ≈ 7. Puis on vérifie avec les vrais produits : 7 × 1 = 7 et 7 × 8 = 56, donc 7 × 18 = 126, qui tient dans 144. On retire 126 : il reste 18, qui n\'est pas plus petit que 18 → l\'estimation était trop petite : on ajoute 1 au quotient (8) et on retire encore 18. Si au contraire le produit ne tient pas (arrondi au-dessous : 112 ÷ 14, 14 ≈ 10 donne 11, on plafonne à 9 ; 9 × 14 = 126 > 112), on diminue de 1 de tête AVANT de poser (de 2 ou 3 si besoin : avec un diviseur de 11 à 19, l\'arrondi peut tromper de plusieurs crans). Et si vous avez posé un chiffre trop grand sans le voir (le deuxième produit ne peut plus être retiré), inutile de tout effacer : on retire 1 au quotient, on REND le premier chiffre du diviseur sur la tige où il vient d\'être retiré en trop, et on continue (voir le 4e exemple animé). En cas de blocage pendant un exercice, le bouton « Je suis bloqué » déroule ce raisonnement et affiche la table du diviseur.',
        demos: [{ a: 144, b: 18 }, { a: 112, b: 14 }, { a: 156, b: 12 }, { a: 168, b: 24, rattrapage: true }] },
      { id: 'p7-3', titre: '÷ 2 chiffres, quotient 1 chiffre', type: 'div', nd: 2, nq: 1, repetitions: 50,
        pourquoi: 'On compare les deux premiers chiffres du dividende au diviseur entier. Le chiffre du quotient s\'estime exactement comme à la leçon précédente : diviseur arrondi à sa dizaine (12 → 10, 18 → 20), puis vérification avec le vrai produit. On retire ensuite quotient × chaque chiffre du diviseur, en décalant d\'une tige. Si le produit ne peut pas être retiré, le chiffre était trop grand : on le diminue de 1 ; s\'il reste au moins le diviseur, il était trop petit : on ajoute 1. On recommence tant qu\'il le faut : avec un diviseur de 11 à 19, l\'écart peut être de 2 ou 3 crans.',
        demos: [{ a: 108, b: 12 }] },
      { id: 'p7-4a', titre: '÷ 2 chiffres, quotient 2 chiffres : estimations justes', type: 'div', nd: 2, nq: 2, marche: 'div22-direct', marcheDe: 'p7-4', repetitions: 30,
        pourquoi: 'On enchaîne deux fois le geste de la leçon précédente : un chiffre du quotient, ses deux produits à retirer, puis le suivant avec ce qui reste. Pour 5 103 ÷ 63 : 510 ÷ 60 ≈ 8, on retire 48 puis 24 ; il reste 63, donc 1. Ici, les deux estimations tombent juste : toute l\'attention va au reste, qu\'il faut lire sur le soroban avant d\'estimer le second chiffre.',
        demos: [{ a: 5103, b: 63 }] },
      { id: 'p7-4b', titre: '÷ 2 chiffres, quotient 2 chiffres : avec une correction', type: 'div', nd: 2, nq: 2, marche: 'div22-corrige', marcheDe: 'p7-4', repetitions: 30,
        pourquoi: 'Cette fois, une estimation au moins est à corriger : trop grande (le produit ne se retire pas, on diminue le chiffre de 1) ou trop petite (le reste est encore plus grand que le diviseur, on ajoute 1). Corrigez sans effacer : c\'est le geste de « estimer et corriger », placé au milieu d\'un calcul plus long.',
        demos: [{ a: 2479, b: 67 }] },
      { id: 'p7-4c', titre: 'Diviser par 11 à 19 : l\'arrondi trompe de 2 crans', type: 'div', nd: 2, marche: 'div-1x', marcheDe: 'p7-4', repetitions: 30, nq: 2,
        pourquoi: 'Avec un diviseur de 11 à 19, l\'arrondi à la dizaine trompe beaucoup : une fois sur six, l\'estimation tombe à 2 ou 3 crans du vrai chiffre (136 ÷ 17 : 17 ≈ 20 donne 6, mais la réponse est 8). La bonne méthode : estimez avec le VRAI diviseur, dont les multiples sont faciles (17, 34, 51, 68, 85, 102, 119, 136, 153). Et si vous arrondissez quand même, corrigez autant de fois qu\'il faut, sans paniquer : un cran, puis un autre.',
        demos: [{ a: 136, b: 17 }, { a: 104, b: 13 }] },
      { id: 'p7-4', titre: '÷ 2 chiffres, quotient 2 chiffres', type: 'div', nd: 2, nq: 2, repetitions: 50,
        pourquoi: 'L\'unité du quotient est 3 tiges à gauche de l\'unité du dividende (2 chiffres au diviseur + 1).',
        demos: [{ a: 156, b: 12 }] },
      // 0.41 : la stratégie d'épreuve arrive quand les épreuves (colonnes, ×, ÷) sont à portée.
      { id: 'p5-6', titre: 'Passer une épreuve : la stratégie', type: 'theorie', repetitions: 0,
        pourquoi: 'Une épreuve ne se gagne pas seulement avec de bons gestes : il faut aussi savoir par où commencer, quoi laisser, et comment ne pas perdre de points en recopiant. À lire avant votre premier passage de kyū.',
        sections: [
          ['Un seul chronomètre', 'Le temps est donné pour TOUT le sujet (20 minutes du 10e au 7e kyū, 30 minutes ensuite) : les additions et soustractions, les multiplications, les divisions. Vous passez d\'une partie à l\'autre quand vous voulez. Il n\'y a aucun point négatif : une réponse fausse vaut zéro, comme une case vide.'],
          ['Viser le seuil, pas la perfection', 'Il faut 60 % des points du 9e au 7e kyū (30 % au 10e), 70 % du 6e au 4e, 80 % à partir du 3e. Vous pouvez donc laisser des problèmes. Mieux vaut 8 colonnes justes que 10 colonnes bâclées : chaque colonne vaut autant, et une colonne fausse a coûté le même temps qu\'une juste.'],
          ['Par où commencer', 'Commencez par la partie où vous êtes le plus sûr : elle rapporte vite et met la main en route. Gardez pour la fin celle qui vous coûte le plus. Fixez-vous une heure de bascule (par exemple : à mi-temps, je quitte les colonnes), et tenez-la.'],
          ['Sauter sans regret', 'Vous perdez votre place, une ligne vous échappe, le soroban vous paraît faux : n\'essayez pas de « rattraper ». Remettez à zéro et recommencez la colonne une fois ; si cela se reproduit, passez à la suivante. S\'acharner sur un problème en coûte deux.'],
          ['La remise à zéro compte', 'Entre deux problèmes : incliner, reposer, glisser l\'index. Deux secondes, toujours le même geste. Une boule oubliée de la colonne précédente fausse la suivante, et c\'est l\'erreur la plus bête de l\'épreuve.'],
          ['Recopier sans se tromper', 'Lisez le résultat sur le soroban de gauche à droite, par tranches de 3 chiffres, et écrivez-le dans le même mouvement, crayon déjà en main. Vérifiez seulement le nombre de chiffres : un chiffre en trop ou en moins se voit d\'un coup d\'œil.'],
          ['L\'allure', 'L\'écran des épreuves indique, pour chaque grade, la cadence à tenir et la vôtre. Pendant une épreuve d\'entraînement, vous pouvez afficher votre avance ou votre retard. Le jour où vous voulez vous tester pour de bon, cochez « Examen pur » : le sujet, le temps, et rien d\'autre.'],
          ['S\'il reste du temps', 'Refaites d\'abord les problèmes sautés. Ensuite seulement, vérifiez ceux dont vous doutiez en les recalculant entièrement : relire un résultat ne détecte rien.'],
        ],
        quiz: [
          { q: 'Une réponse fausse à l\'examen, c\'est :', choix: ['Zéro point, comme une case vide', 'Des points retirés', 'L\'élimination'], bonne: 0, pourquoi: 'Aucun point négatif : fausse ou vide, la case vaut zéro. On peut donc tenter, mais pas bâcler.' },
          { q: 'Vous perdez votre place au milieu d\'une colonne. Que faire ?', choix: ['Remettre à zéro et la recommencer une fois, sinon passer', 'Essayer de retrouver où vous en étiez', 'Deviner la fin'], bonne: 0, pourquoi: 'On ne « rattrape » pas une colonne : on la refait une fois, ou on passe à la suivante (« Sauter sans regret »).' },
          { q: 'Par quelle partie commencer ?', choix: ['Celle où vous êtes le plus sûr', 'Toujours la plus difficile', 'Peu importe'], bonne: 0, pourquoi: 'La partie la plus sûre rapporte vite et met la main en route ; la plus coûteuse se garde pour la fin.' },
          { q: 'Il vous reste deux minutes et tout est rempli. Que faire ?', choix: ['Recalculer entièrement un problème dont vous doutiez', 'Relire les résultats écrits', 'Poser le crayon'], bonne: 0, pourquoi: 'Relire un résultat ne détecte rien : seule une colonne recalculée confirme ou corrige.' },
        ],
        demos: [] },
    ],
  },
  {
    id: 'p8', titre: 'Vers le 6e, le 5e et le 4e kyū',
    sousPaliers: [
      { id: 'p8-t1', titre: '3 chiffres, 10 lignes (format du 6e kyū)', cibles: TOUS_LES_MOTIFS, chiffres: 3, lignes: 10, repetitions: 30, cumul: true,
        pourquoi: 'Le format du 6e kyū : 10 lignes de 3 chiffres, 30 chiffres par colonne. Des nombres que vous connaissez déjà, mais deux fois plus de lignes qu\'en leçon : gardez le même rythme d\'un bout à l\'autre de la colonne, et lisez la ligne suivante pendant que la main finit.',
        demos: [{ depart: 472, op: '+', n: 358 }] },
      { id: 'p8-t2', titre: 'Transition : 4 chiffres, 6 à 7 lignes', cibles: TOUS_LES_MOTIFS, chiffres: 4, lignes: 6, lignesMax: 7, repetitions: 30, cumul: true,
        pourquoi: 'Le 4e chiffre ajoute une tranche : repérez les milliers avec le point de la barre, lisez le nombre d\'un bloc, posez-le de gauche à droite.',
        demos: [{ depart: 4721, op: '+', n: 3586 }] },
      { id: 'p8-1', titre: 'Additions et soustractions à 4 chiffres, 10 lignes', cibles: TOUS_LES_MOTIFS, chiffres: 4, lignes: 10, repetitions: 30, cumul: true,
        pourquoi: 'Le format du 5e kyū : 10 lignes de 4 chiffres. La difficulté n\'est plus le geste mais la lecture et le rythme : lisez chaque nombre d\'un bloc, posez-le de gauche à droite, et lisez déjà le suivant.',
        demos: [{ depart: 4721, op: '+', n: 3586 }] },
      { id: 'p8-2', titre: 'Zéros internes', cibles: TOUS_LES_MOTIFS, chiffres: 4, lignes: 8, repetitions: 30, cumul: true, zeros: true,
        pourquoi: 'Un zéro au milieu d\'un nombre (3 058, 7 040) est le piège n° 1 : on saute une tige de trop ou de moins, et tout le reste est décalé. Le zéro ne se pose pas, mais il se COMPTE : dites-le intérieurement (« trois, zéro, cinq, huit ») et faites avancer le doigt d\'une tige.',
        demos: [{ depart: 3058, op: '+', n: 4070 }] },
      { id: 'p8-4', titre: 'Multiplication avec des zéros (406 × 7)', type: 'mul', m: 3, n: 1, mMax: 4, zeros: true, repetitions: 30,
        pourquoi: 'Avec 両落とし, un zéro dans un facteur donne un produit « 00 » : on ne pose rien, MAIS on avance d\'une tige. Pour 406 × 7 : 4 × 7 = 28, puis 0 × 7 = 00 (rien, on avance), puis 6 × 7 = 42.',
        demos: [{ a: 406, b: 7 }, { a: 37, b: 208 }] },
      { id: 'p8-6', titre: 'Division : quotient avec un zéro (304)', type: 'div', nd: 1, nq: 3, ndMax: 2, zeros: true, repetitions: 30,
        pourquoi: 'Quand le reste est plus petit que le diviseur, le chiffre du quotient est 0 : la tige reste vide MAIS elle compte, le chiffre suivant se pose une tige plus à droite. Ne « tassez » jamais le quotient.',
        demos: [{ a: 2128, b: 7 }, { a: 3672, b: 12 }] },
      { id: 'p8-5a', titre: 'Multiplication à 6 chiffres au total (3 × 3, 4 × 2)', type: 'mul', m: 3, n: 3, formes: [[3, 3], [4, 2], [2, 4]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Le format du 5e kyū : 6 chiffres au total, découpés de plusieurs façons (246 × 375, 4 827 × 36, 58 × 7 041). Même méthode, mais la place du premier produit change avec le découpage : comptez les chiffres des DEUX facteurs, c\'est ce total qui donne la tige du premier produit. Un facteur peut finir par 0 (4 820 × 36) : son produit « 00 » ne se pose pas, mais on avance d\'une tige.',
        demos: [{ a: 246, b: 375 }, { a: 4827, b: 36 }] },
      { id: 'p8-7', titre: 'Division à 5 chiffres au total (÷ 3 chiffres, ÷ 2 chiffres et quotient de 3)', type: 'div', nd: 3, nq: 2, formes: [[3, 2], [2, 3]], zerosFinaux: 0.15, repetitions: 30, corrections: true,
        pourquoi: 'Le format du 5e kyū : diviseur et quotient font 5 chiffres (5 832 ÷ 243 = 24, ou 8 694 ÷ 23 = 378). Même estimation qu\'avec 2 chiffres : on arrondit le diviseur sur son premier chiffre (243 → 200, 268 → 300), on estime, puis on corrige de ±1 si besoin. On compare le début du dividende au diviseur pour savoir où poser le quotient. Un chiffre trop grand peut ne se révéler qu\'au DERNIER produit : on retire alors 1 au quotient et on rend les produits déjà retirés.',
        demos: [{ a: 5832, b: 243 }, { a: 1950, b: 249, rattrapage: true }] },
      { id: 'p8-3', titre: '5 et 6 chiffres, 10 lignes (endurance)', cibles: TOUS_LES_MOTIFS, chiffres: 5, chiffresMax: 6, lignes: 10, repetitions: 20, cumul: true,
        pourquoi: 'Le format du 4e kyū (10 lignes de 5 chiffres, parfois 6) : 10 lignes sans perdre le rythme. Repérez les tranches de 3 chiffres avec les points de la barre.',
        demos: [{ depart: 52708, op: '+', n: 39415 }] },
      // 0.42 : aucune leçon de colonnes ne préparait l'allure du 3e kyū (la vitesse exigée chutait
      // d'un coup entre p8-3 et p9-1).
      { id: 'p8-3c', titre: '6 et 7 chiffres, 10 lignes (format du 3e kyū)', cibles: TOUS_LES_MOTIFS, chiffres: 6, chiffresMax: 7, lignes: 10, repetitions: 20, cumul: true,
        pourquoi: 'Le format du 3e kyū : 10 lignes de 6 à 7 chiffres, et une allure nettement plus rapide qu\'au 4e. Lisez chaque nombre en deux tranches (milliers, unités) repérées par les points de la barre, posez la première pendant que l\'œil prend la seconde, et gardez le même rythme jusqu\'à la dernière ligne.',
        demos: [{ depart: 527083, op: '+', n: 394156 }] },
      { id: 'p8-5', titre: 'Multiplication à 7 chiffres au total (4 × 3, 5 × 2)', type: 'mul', m: 4, n: 3, formes: [[4, 3], [3, 4], [5, 2], [2, 5]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Le format du 4e kyū : 7 chiffres au total (3 506 × 701, 74 213 × 25, 872 × 6 279). Plus le multiplicateur est court, plus le multiplicande est long : avec 5 × 2, ce sont 10 produits sur une seule ligne de tiges. L\'index gauche avance d\'une tige à chaque chiffre du multiplicande ; les produits du même chiffre glissent d\'une tige chacun.',
        demos: [{ a: 3506, b: 701 }, { a: 74213, b: 25 }] },
      { id: 'p8-8', titre: 'Division à 6 chiffres au total (÷ 3 et quotient de 3, ÷ 2 et quotient de 4, ÷ 4 et quotient de 2)', type: 'div', nd: 3, nq: 3, formes: [[3, 3], [2, 4], [4, 2]], zerosFinaux: 0.15, repetitions: 30, corrections: true,
        pourquoi: 'Le format du 4e kyū : diviseur et quotient font 6 chiffres (140 866 ÷ 674 = 209 ; 265 118 ÷ 29 = 9 142 ; 289 153 ÷ 3 961 = 73). Avec un diviseur court, le quotient est long : quatre estimations à la suite, sans perdre la tige. Avec un diviseur à 4 chiffres, une seule estimation, mais quatre produits à retirer pour chaque chiffre.',
        demos: [{ a: 140866, b: 674 }, { a: 289153, b: 3961 }] },
      // 0.54 (audit des exercices 0.51) : la piste des entiers sautait l'allure du 3e kyū (4,1 s par produit au
      // 4e kyū, puis 2,13 au 2e, avec 60 % de produits en plus) : les mêmes formats, à l'allure du 3e kyū.
      { id: 'p8-5c', titre: 'Multiplication à 7 chiffres au total, à l\'allure du 3e kyū', type: 'mul', m: 4, n: 3, formes: [[4, 3], [3, 4], [5, 2], [2, 5]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Le même format qu\'au 4e kyū, plus vite : c\'est la marche entre le 4e kyū et les 8 à 9 chiffres du 2e. Aucun geste nouveau : l\'index gauche ne quitte pas sa tige, et chaque produit de table sort sans hésiter.',
        demos: [{ a: 4172, b: 503 }] },
      { id: 'p8-8c', titre: 'Division à 6 chiffres au total, à l\'allure du 3e kyū', type: 'div', nd: 3, nq: 3, formes: [[3, 3], [2, 4], [4, 2]], zerosFinaux: 0.15, repetitions: 30, corrections: true,
        pourquoi: 'Le format du 4e kyū, plus vite : l\'estimation du quotient doit devenir un réflexe (diviseur arrondi sur son premier chiffre, puis ±1), pour que la main ne s\'arrête plus entre deux chiffres.',
        demos: [{ a: 140866, b: 674 }] },
      { id: 'p8-pl', titre: 'Placement : les formes du 5e et du 4e kyū', type: 'placement', op: 'mul', repetitions: 30,
        formes: [['mul', 3, 3], ['mul', 4, 2], ['mul', 2, 4], ['mul', 4, 3], ['mul', 3, 4], ['mul', 5, 2], ['mul', 2, 5], ['div', 3, 2], ['div', 2, 3], ['div', 3, 3], ['div', 2, 4], ['div', 4, 2]],
        pourquoi: 'Une série courte, sans calculer : on ne pose que le PREMIER chiffre du produit ou du quotient. Les découpages inhabituels (5 × 2, diviseur à 4 chiffres et quotient à 2) piègent surtout là : une tige de travers, et tout le calcul est décalé. Multiplication : chiffres des deux facteurs au total = tige de la dizaine du premier produit. Division : on compare le début du dividende au diviseur.',
        demos: [] },
    ],
  },
  {
    id: 'pd', titre: 'Décimaux et arrondis (3e kyū), négatifs (2e kyū)',
    sousPaliers: [
      // 0.43 : `decouverte` : leçon qui introduit une technique, à l'allure du grade précédent (minitest.seuilVitesseLecon).
      { id: 'pd-1', titre: 'Le point des unités : additions et soustractions de décimaux', type: 'addsubdec', repetitions: 30, decouverte: true,
        pourquoi: 'Les points de la barre servent de repère : on choisit l\'un d\'eux comme tige des unités, et TOUTES les virgules s\'alignent dessus. Les décimales se posent sur les tiges à sa droite (dixièmes, centièmes…). Pour 12,5 + 3,075 : 12 avant le point, 5 sur la 1re tige après ; puis 3 sur les unités, 0, 7, 5 sur les trois tiges suivantes. Rien d\'autre ne change : mêmes gestes, mêmes amis.',
        demos: [] },
      { id: 'pd-2', titre: 'Placer un produit décimal (compte des chiffres)', type: 'placement', op: 'muldec', repetitions: 30,
        exemples: [
          ['D\'abord, pourquoi ce n\'est pas une formule', [
            'En additions de décimaux (leçon précédente), rien ne bouge : chaque chiffre a SA tige, à gauche ou à droite du point des unités.',
            'En multiplication, le résultat n\'a pas la taille des facteurs : 37 × 85 a 4 chiffres, 3,7 × 8,5 n\'en a que 2 avant la virgule. Il faut donc savoir OÙ va le premier produit.',
            'Le « compte » d\'un nombre, c\'est simplement sa taille : combien de tiges il occupe à gauche de la virgule. 37,2 → 2. 5,04 → 1. 0,85 → 0 (rien à gauche). 0,04 → −1 (il commence encore une tige plus à droite).',
            'Multiplier, c\'est additionner les tailles : un nombre « à 2 tiges » fois un nombre « à 1 tige » donne un produit qui commence 3 tiges à gauche de la virgule. C\'est la règle m + n des entiers, rien de plus.',
          ]],
          ['37,2 × 0,85', [
            'Comptes : 37,2 → 2 ; 0,85 → 0. Somme : 2.',
            'Le premier produit (3 × 8 = 24) pose donc sa DIZAINE sur la 2e tige à gauche de la virgule, son unité sur la 1re.',
            'On multiplie ensuite comme des entiers (372 × 85) : le soroban montre 31,62 par rapport au point des unités.',
            'Contrôle de bon sens : 37 × 0,85, c\'est un peu moins que 37. 31,62 : cohérent.',
          ]],
          ['0,04 × 2,5', [
            'Comptes : 0,04 → −1 ; 2,5 → 1. Somme : 0.',
            'Somme 0 : la dizaine du premier produit (4 × 2 = 08) va sur la 1re tige à DROITE de la virgule.',
            'Résultat : 0,100. Contrôle : 4 centièmes fois 2,5, c\'est 10 centièmes, soit 0,1.',
          ]],
        ],
        pourquoi: 'La méthode la plus rapide ne place pas la virgule à la fin : elle pose le premier produit directement au bon endroit. On compte les chiffres de chaque facteur AVEC SIGNE : 37,2 compte 2 (chiffres avant la virgule), 0,85 compte 0, 0,04 compte −1 (un zéro juste après la virgule). On additionne : la dizaine du premier produit va sur la tige de ce rang (2 → 2e tige avant la virgule ; 0 → 1re tige après la virgule ; −1 → 2e tige après). C\'est la règle « m + n » des entiers, prolongée.',
        demos: [] },
      { id: 'pd-3', titre: 'Multiplier des décimaux', type: 'muldec', repetitions: 30, decouverte: true,
        exemples: [
          ['6,4 × 1,25 en trois temps', [
            'Placer : comptes 1 et 1, somme 2. La dizaine du premier produit va sur la 2e tige à gauche de la virgule.',
            'Calculer : 64 × 125 comme des entiers, sans plus penser à la virgule.',
            'Lire et contrôler : le soroban montre 8,000. Estimation : 6 × 1,25 = 7,5, donc un peu plus : 8. Les décimales : 1 + 2 = 3, on en lit bien trois.',
          ]],
        ],
        pourquoi: 'Compte des chiffres, puis 両落とし exactement comme avec des entiers. Le résultat se lit directement par rapport au point des unités. Vérification rapide : le nombre de décimales du résultat est la somme de celles des facteurs.',
        demos: [] },
      { id: 'pd-4', titre: 'Diviser des décimaux', type: 'divdec', repetitions: 30, decouverte: true,
        exemples: [
          ['L\'idée, avant la règle', [
            'Diviser, c\'est l\'inverse : les tailles se SOUSTRAIENT. Un nombre « à 3 tiges » divisé par un nombre « à 1 tige » donne un quotient d\'environ 2 tiges.',
            '« Environ » : il y a une tige de plus quand le début du dividende est au moins aussi grand que le diviseur (le diviseur « entre » tout de suite). C\'est exactement le test que vous faites déjà pour poser le premier chiffre du quotient.',
          ]],
          ['1,56 ÷ 0,12', [
            'Comptes : 1,56 → 1 ; 0,12 → 0. Différence : 1.',
            'Le début du dividende (15) est plus grand que le diviseur (12) : une tige de plus. Le quotient a donc 2 chiffres avant la virgule.',
            'On divise comme des entiers (156 ÷ 12 = 13) et on lit 13.',
            'Contrôle : 13 × 0,12 = 1,56.',
          ]],
          ['0,36 ÷ 4,5', [
            'Comptes : 0,36 → 0 ; 4,5 → 1. Différence : −1.',
            'Le début du dividende (36) est plus petit que le diviseur (45) : pas de tige en plus. Le quotient commence donc à la 2e tige après la virgule.',
            '36 ÷ 45 donne 8 : on lit 0,08. Contrôle : 0,08 × 4,5 = 0,36.',
          ]],
        ],
        pourquoi: 'Le quotient a q chiffres avant la virgule, avec q = compte(dividende) − compte(diviseur), plus 1 si le début du dividende est plus grand ou égal au diviseur (le même test que pour poser le premier chiffre). Exemple : 1,56 ÷ 0,12 : 1 − 0 + 1 = 2 chiffres → 13. On divise comme d\'habitude, et on lit le quotient avec ce compte.',
        demos: [] },
      { id: 'pd-5', titre: 'Arrondir au millième', type: 'divarrondi', repetitions: 30,
        pourquoi: 'Pour arrondir au millième, on calcule UNE décimale de plus (la 4e), puis on arrondit. Astuce rapide au soroban : on ajoute 5 sur la tige de cette 4e décimale ; si elle valait 5 ou plus, la retenue monte toute seule sur le millième. On lit ensuite jusqu\'au millième, sans rien effacer.',
        demos: [] },
      { id: 'pd-6', titre: 'Arrondir à l\'unité (les montants)', type: 'arrondiunite', repetitions: 30,
        pourquoi: 'Dans la seconde moitié des multiplications et des divisions d\'examen, les nombres sont des montants : le résultat s\'arrondit à l\'UNITÉ. Même geste que pour le millième, un cran plus haut : on calcule UNE décimale (le dixième), on ajoute 5 sur sa tige, et on lit jusqu\'aux unités. En multiplication, les décimales du produit se posent normalement ; seul le premier chiffre après le point des unités décide de l\'arrondi. Lisez bien la consigne en tête de chaque série : l\'erreur la plus fréquente est d\'arrondir au mauvais rang.',
        demos: [] },
      { id: 'p8-n', titre: 'Résultats négatifs : le complément', type: 'negatif', chiffres: 2, lignes: 4, repetitions: 20, decouverte: true,
        pourquoi: 'Aux 1er et 2e kyū, un problème de mitorizan (le 9e du sujet) finit sous zéro. Quand une soustraction « dépasse » (il faut retirer plus que ce qui est posé), on emprunte un 1 IMAGINAIRE sur la tige à gauche de la colonne (100 pour une colonne à 2 chiffres) et on continue normalement. À la fin, le soroban affiche le COMPLÉMENT du résultat : s\'il affiche 63 après un emprunt de 100, le résultat est −(100 − 63) = −37. Lecture rapide : complément à 9 de chaque chiffre, à 10 pour le dernier (63 → 3 et 7 → −37). Si le calcul repasse au-dessus de zéro, la retenue rend le 1 emprunté. Tapez le résultat avec le signe moins.',
        demos: [] },
      { id: 'p8-n2', titre: 'Résultats négatifs au format d\'examen (8 chiffres)', type: 'negatif', chiffres: 8, lignes: 6, repetitions: 20,
        pourquoi: 'Le même geste qu\'à la leçon précédente, sur des nombres d\'examen : on emprunte un 1 imaginaire à gauche des 8 tiges (100 000 000), et le soroban affiche le complément. Lisez-le d\'un coup, tige par tige : complément à 9 sur chaque tige, sauf la dernière qui porte un chiffre : complément à 10.',
        demos: [] },
    ],
  },
  {
    id: 'p9', titre: 'Vers le 1er kyū',
    sousPaliers: [
      // 0.54 (audit des exercices 0.51) : l'allure doublait en deux leçons (1,69 s par chiffre au 3e kyū, 1,07 au
      // 2e, 0,74 au 1er) et la rampe n'allongeait que les lignes. Ici, l'allure monte avec les lignes.
      { id: 'p9-t1', titre: 'Transition : 7 et 8 chiffres, 6 lignes (allure du 3e kyū)', cibles: TOUS_LES_MOTIFS, chiffres: 7, chiffresMax: 8, lignes: 6, repetitions: 20, cumul: true, decouverte: true,
        pourquoi: 'Une tranche de plus à lire (les millions), à l\'allure que vous tenez déjà : on apprend la lecture en trois tranches avant d\'accélérer.',
        demos: [{ depart: 4072581, op: '+', n: 3964207 }] },
      { id: 'p9-t2', titre: 'Transition : 7 et 8 chiffres, 8 lignes (allure intermédiaire)', cibles: TOUS_LES_MOTIFS, chiffres: 7, chiffresMax: 8, lignes: 8, repetitions: 20, cumul: true, allureMilieu: true,
        pourquoi: 'À mi-chemin entre l\'allure du 3e kyū et celle du 2e : posez une tranche pendant que l\'œil prend la suivante, sans jamais revenir en arrière.',
        demos: [{ depart: 5280417, op: '-', n: 1964072 }] },
      { id: 'p9-1', titre: '7 et 8 chiffres, 10 lignes', cibles: TOUS_LES_MOTIFS, chiffres: 7, chiffresMax: 8, lignes: 10, repetitions: 20, cumul: true,
        pourquoi: 'Le format du 2e kyū : 10 lignes de 8 chiffres. Aucun geste nouveau : ce qui change, c\'est la lecture. Lisez par tranches de 3 chiffres, repérées par les points de la barre (millions, milliers, unités), et posez chaque tranche pendant que l\'œil prend la suivante. Ne revenez jamais en arrière sur une ligne : mieux vaut une colonne refaite qu\'une ligne « rattrapée ».',
        demos: [{ depart: 4072581, op: '+', n: 3964207 }] },
      { id: 'p9-3', titre: 'Multiplication à 8 et 9 chiffres au total (4 × 4, 5 × 3, 5 × 4, 6 × 3)', type: 'mul', m: 4, n: 4, formes: [[4, 4], [5, 3], [3, 5], [5, 4], [4, 5], [6, 3], [3, 6]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Les formats du 準2 (8 chiffres au total) et du 2e kyū (9 chiffres), dans tous leurs découpages. Même méthode, plus de produits : jusqu\'à 20 produits de table. L\'index gauche avance d\'une tige à chaque chiffre du multiplicande ; ne le lâchez jamais, c\'est lui qui garde la place.',
        demos: [{ a: 2468, b: 3751 }] },
      { id: 'p9-5', titre: 'Division à 7 et 8 chiffres au total (diviseur de 2 à 5 chiffres)', type: 'div', nd: 4, nq: 3, formes: [[4, 3], [3, 4], [5, 2], [2, 5], [4, 4], [5, 3], [3, 5]], zerosFinaux: 0.15, repetitions: 30, corrections: true,
        pourquoi: 'On estime toujours avec le diviseur arrondi sur son premier chiffre (2 431 → 2 000, 2 780 → 3 000), puis on corrige de ±1. Avec 4 chiffres au diviseur, chaque chiffre du quotient demande 4 retraits : vérifiez l\'estimation de tête avant de poser.',
        demos: [{ a: 1110967, b: 2431 }] },
      { id: 'p9-t3', titre: 'Transition : 9 et 10 chiffres, 8 lignes (allure intermédiaire)', cibles: TOUS_LES_MOTIFS, chiffres: 9, chiffresMax: 10, lignes: 8, repetitions: 14, cumul: true, allureMilieu: true,
        pourquoi: 'La quatrième tranche (les milliards), à mi-chemin entre l\'allure du 2e kyū et celle du 1er : un rythme égal d\'un bout à l\'autre.',
        demos: [{ depart: 407258136, op: '+', n: 396420715 }] },
      { id: 'p9-2', titre: '9 et 10 chiffres, 10 lignes', cibles: TOUS_LES_MOTIFS, chiffres: 9, chiffresMax: 10, lignes: 10, repetitions: 14, cumul: true, // 0.40.17 : 14 (avant 20 : 56 min à l'allure de l'or)
        pourquoi: 'Le format du 1er kyū : 10 lignes de 10 chiffres, soit 100 chiffres par colonne. C\'est une épreuve d\'endurance : gardez un rythme égal du premier au dernier chiffre, sans accélérer sur les lignes faciles. La main gauche suit la ligne sur la feuille pour ne pas en sauter une.',
        demos: [{ depart: 407258136, op: '+', n: 396420715 }] },
      { id: 'p9-4', titre: 'Multiplication à 10 et 11 chiffres au total (5 × 5, 6 × 4, 6 × 5, 7 × 4)', type: 'mul', m: 6, n: 5, formes: [[5, 5], [6, 4], [4, 6], [6, 5], [5, 6], [7, 4], [4, 7]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Les formats du 準1 (10 chiffres au total) et du 1er kyū (11 chiffres) : jusqu\'à 30 produits de table à la suite. La difficulté est de ne perdre ni sa place sur la feuille ni sa tige sur le soroban. Dites intérieurement le chiffre du multiplicande en cours.',
        demos: [{ a: 246813, b: 37519 }] },
      { id: 'p9-6', titre: 'Division à 9 et 10 chiffres au total (diviseur de 3 à 6 chiffres)', type: 'div', nd: 5, nq: 5, formes: [[5, 4], [4, 5], [6, 3], [3, 6], [5, 5], [6, 4], [4, 6]], zerosFinaux: 0.15, repetitions: 30,
        pourquoi: 'Les formats du 準1 (9 chiffres au total) et du 1er kyū (10 chiffres) : diviseur de 3 à 6 chiffres. Avec 5 chiffres au diviseur, l\'unité du quotient est 6 tiges à gauche de l\'unité du dividende (chiffres du diviseur + 1). Comparez les 5 premiers chiffres du dividende au diviseur pour savoir où poser le premier chiffre.',
        demos: [{ a: 760107726, b: 24318 }] },
      { id: 'p9-pl', titre: 'Placement : les formes du 2e et du 1er kyū', type: 'placement', op: 'mul', repetitions: 30,
        formes: [['mul', 5, 3], ['mul', 6, 3], ['mul', 3, 6], ['mul', 5, 4], ['mul', 6, 4], ['mul', 7, 4], ['mul', 4, 7], ['mul', 6, 5], ['div', 5, 2], ['div', 3, 5], ['div', 5, 3], ['div', 4, 4], ['div', 6, 3], ['div', 6, 4], ['div', 4, 6], ['div', 5, 5]],
        pourquoi: 'Le premier chiffre seulement, sur les grands découpages du 2e et du 1er kyū (7 × 4, diviseur à 6 chiffres et quotient à 4). Avec 10 ou 11 chiffres au total, la tige du premier produit se compte vite de travers : comptez les chiffres des deux facteurs, et repérez la tige avec les points de la barre.',
        demos: [] },
    ],
  },
  {
    // Piste parallèle : elle ne bloque pas le parcours soroban, et le suit AVEC RETARD (`apres`) :
    // l'anzan d'un geste ne s'ouvre qu'une fois ce geste bien acquis sur le vrai soroban.
    id: 'pa', titre: 'Anzan et visualisation (piste parallèle)', mental: true,
    sousPaliers: [
      { id: 'pa-0', titre: 'Le cours : voir le soroban dans sa tête', type: 'theorie', apres: 'p1-4', repetitions: 0,
        pourquoi: 'L\'anzan, c\'est calculer avec un soroban imaginaire. Ce n\'est pas du calcul mental « avec des mots » : on VOIT les boules bouger. Cette piste avance à son rythme, en parallèle des leçons sur le vrai soroban, et toujours un peu en retard sur elles : on n\'imagine bien que des gestes déjà automatiques.',
        sections: [
          ['Les étapes', '1. Prendre la « photo » d\'un soroban : le voir une seconde et lire le nombre. 2. Tenir une image : poser un nombre sur le soroban imaginaire et le garder net. 3. Calculer avec une image d\'aide qui s\'estompe peu à peu. 4. Calculer de tête, en allongeant la chaîne de nombres, puis en accélérant.'],
          ['Toujours le même soroban', 'Imaginez VOTRE soroban, avec sa couleur, la taille de ses boules et sa barre. Toujours le même : l\'image se renforce à chaque séance. Ne visualisez que les tiges utiles (une ou deux au début), pas tout le cadre.'],
          ['Garder l\'image du TOTAL', 'Le nombre lu ne sert qu\'à déclencher un geste, puis on l\'oublie. Ce qu\'on garde en tête, c\'est l\'état du soroban : le total. À la fin, on ne calcule rien, on LIT le soroban imaginaire.'],
          ['Les doigts dans l\'air', 'À chaque nombre, faites le geste avec le pouce et l\'index, comme sur le vrai soroban. Au début, c\'est le mouvement des doigts qui « porte » l\'image. Les doigts s\'effacent d\'eux-mêmes beaucoup plus tard.'],
          ['Pas de phrase intérieure', 'Ne vous dites pas « 4 plus 3 égale 7 » : on voit la céleste descendre et deux terrestres s\'en aller. Si une voix intérieure compte, ralentissez jusqu\'à voir les boules.'],
          ['Les yeux', 'En mitori-anzan (colonne affichée), fermer les yeux un instant entre deux nombres aide au début. En flash, regardez le nombre, puis l\'image intérieure.'],
          ['Quand l\'image se brouille', 'On réduit le NOMBRE de nombres, pas la vitesse : mieux vaut 3 nombres nets que 5 flous. Quand on est perdu, on ne devine pas : on le note faux et on recommence. L\'application allonge la chaîne quand vous réussissez, et la raccourcit après une erreur.'],
          ['Peu, mais tous les jours', '5 minutes d\'anzan chaque jour valent mieux que 20 minutes une fois par semaine. L\'image se construit par la répétition, entre les séances.'],
        ],
        pourquoiCaMarche: [
          ['Une image plutôt que des mots', 'Garder « 47 » en mots occupe la mémoire de travail, déjà petite. Une image de soroban se garde mieux : c\'est une forme, pas une suite de sons. C\'est pourquoi on évite la voix intérieure.'],
          ['Les doigts aident la tête', 'D\'après l\'imagerie cérébrale, les zones qui commandent un geste s\'activent en partie quand on l\'imagine. Bouger les doigts dans l\'air relie l\'image au geste appris sur le vrai soroban.'],
          ['Pourquoi aller lentement', 'Si l\'image se brouille, on s\'entraîne à… deviner. Mieux vaut des chaînes courtes et nettes : la longueur vient ensuite, puis la vitesse.'],
        ],
        quiz: [
          { q: 'Pendant un calcul de tête, que garde-t-on en tête ?', choix: ['L\'image du soroban, avec le total', 'La liste des nombres lus', 'La phrase « 4 plus 3 égale 7 »'], bonne: 0, pourquoi: 'Le nombre lu déclenche un geste, puis on l\'oublie : on garde l\'état du soroban, le total (« Garder l\'image du TOTAL »).' },
          { q: 'L\'image se brouille : que faire ?', choix: ['Réduire le nombre de nombres', 'Aller plus vite pour finir avant d\'oublier', 'Deviner le résultat'], bonne: 0, pourquoi: 'On réduit le NOMBRE de nombres, pas la vitesse : 3 nombres nets valent mieux que 5 flous.' },
          { q: 'Et les doigts ?', choix: ['On fait le geste dans l\'air, comme sur le vrai soroban', 'On les garde immobiles', 'On compte sur ses doigts'], bonne: 0, pourquoi: 'Au début, c\'est le mouvement des doigts qui porte l\'image (« Les doigts dans l\'air »).' },
          { q: 'Quel soroban imaginer ?', choix: ['Toujours le même : le vôtre', 'Un nouveau à chaque séance', 'Peu importe'], bonne: 0, pourquoi: 'Toujours le même : l\'image se renforce à chaque séance.' },
        ],
        demos: [] },
      { id: 'pa-1', titre: 'Photo du soroban : 1 tige', type: 'photo', apres: 'p1-4', chiffres: 1, duree: 1.5, repetitions: 20,
        pourquoi: 'Un soroban s\'affiche un court instant : tapez le nombre qu\'il montrait. Ne comptez pas les boules une à une : prenez une « photo » d\'un coup d\'œil, céleste puis terrestres. C\'est la brique de base de la visualisation.',
        demos: [] },
      { id: 'pa-2', titre: 'Photo du soroban : 2 tiges', type: 'photo', apres: 'p1-4', chiffres: 2, duree: 2, repetitions: 20,
        pourquoi: 'Deux tiges : on photographie la tige des dizaines puis celle des unités, de gauche à droite, comme on lit un nombre.',
        demos: [] },
      { id: 'pa-3', titre: 'Tenir une image', type: 'tenir', apres: 'p1-4', chiffres: 2, duree: 1.5, tenir: 3, repetitions: 15, testMin: 12, sansRevision: true,
        pourquoi: 'Un nombre s\'affiche en chiffres. Fermez les yeux et posez-le sur votre soroban imaginaire, avec les doigts dans l\'air. Gardez l\'image nette quelques secondes. Ensuite le vrai soroban s\'affiche : votre image était-elle la même ? Vous répondez honnêtement, O ou N.',
        demos: [] },
      { id: 'p1-a', titre: 'Anzan : gestes directs', type: 'anzan', apres: 'p1-4', image: true, cibles: DIRECT, chiffres: 1, lignes: 5, duree: 3, repetitions: 30, testMin: 12,
        pourquoi: 'Les nombres s\'affichent un par un. À chaque nombre, faites le geste avec les doigts dans l\'air et voyez les boules bouger. Au début, un petit soroban montre le TOTAL qui évolue : suivez-le, puis il s\'estompe à mesure que vous réussissez. La chaîne commence à 2 nombres et s\'allonge quand vous réussissez. Tous les gestes directs y passent, en addition et en soustraction : le 5 et la pincée (6 à 9) compris.',
        demos: [] },
      { id: 'p2-a', titre: 'Anzan : petits amis', type: 'anzan', apres: 'p2-7', image: true, cibles: PETIT, chiffres: 1, lignes: 5, duree: 2.5, repetitions: 30, testMin: 12,
        pourquoi: 'Mêmes gestes qu\'au soroban : le petit ami se « voit » (la céleste descend, des terrestres s\'en vont). Gardez les doigts actifs. Si l\'image se brouille, la chaîne se raccourcit d\'elle-même : ne devinez pas.',
        demos: [] },
      { id: 'p3-a', titre: 'Anzan : grands amis (addition)', type: 'anzan', apres: 'p3-4', image: true, cibles: plus(GRAND), chiffres: 1, lignes: 5, duree: 2.5, repetitions: 30, testMin: 12,
        pourquoi: 'Une deuxième tige apparaît dans l\'image : la retenue monte sur la tige des dizaines. Voyez le complément partir des unités, puis la boule monter à gauche.',
        demos: [] },
      { id: 'p4-a', titre: 'Anzan : grands amis (soustraction)', type: 'anzan', apres: 'p4-5', image: true, cibles: moins(GRAND), chiffres: 1, lignes: 5, duree: 2, repetitions: 30, testMin: 12,
        pourquoi: 'L\'emprunt se voit sur la tige des dizaines avant le complément sur les unités : même ordre qu\'au soroban.',
        demos: [] },
      { id: 'pa-5', titre: 'Anzan : 6 nombres, tous les amis', type: 'anzan', apres: 'p5-5', image: true, cibles: TOUS_LES_MOTIFS.filter((c) => !c.startsWith('cascade') && !c.endsWith(':direct')), chiffres: 1, lignes: 6, duree: 2, repetitions: 30, testMin: 12, lignesDepart: 3,
        pourquoi: 'Avant de passer à deux chiffres, on consolide à un chiffre : tous les gestes mélangés, des chaînes de 6 nombres, un peu plus vite. C\'est ici que l\'image devient vraiment stable.',
        demos: [] },
      { id: 'pa-6', titre: 'Anzan : 2 chiffres, sans retenue', type: 'anzan', apres: 'p1-4', image: true, cibles: DIRECT, chiffres: 2, lignes: 4, duree: 3, repetitions: 30, testMin: 12,
        pourquoi: 'Deux tiges dans la tête, mais rien que des gestes directs : aucune retenue, aucun ami. Les dizaines et les unités bougent chacune de leur côté. C\'est la marche entre un chiffre et le vrai calcul à deux chiffres : on y apprend seulement à tenir deux tiges nettes, de gauche à droite.',
        demos: [] },
      { id: 'p5-a', titre: 'Anzan : 2 chiffres', type: 'anzan', apres: 'p5-5', image: true, cibles: TOUS_LES_MOTIFS, chiffres: 2, lignes: 4, duree: 3, repetitions: 30, testMin: 12,
        pourquoi: 'Deux tiges, et maintenant tous les gestes : la retenue passe d\'une tige à l\'autre dans l\'image. On revient à des chaînes courtes et à un affichage lent, avec l\'image d\'aide : la difficulté a changé, on repart doucement.',
        demos: [] },
      { id: 'pa-m1', titre: 'Anzan : multiplier 2 chiffres par 1', type: 'mul', m: 2, n: 1, apres: 'p6-1', repetitions: 30, testMin: 12,
        pourquoi: 'Soroban rangé. La multiplication se fait dans la tête exactement comme sur les boules : on voit le premier produit se poser sur ses deux tiges, puis le second une tige plus à droite, et on LIT le total. Pour 37 × 8 : 24 d\'abord (2 et 4), puis 56 une tige à droite : le 5 s\'ajoute au 4 (geste direct : 9), et le 6 se pose à droite : 296. Faites les gestes dans l\'air. Si l\'image se brouille, ne devinez pas : reprenez depuis le premier produit.',
        demos: [{ a: 37, b: 8 }] },
      { id: 'pa-m2', titre: 'Anzan : multiplier 3 chiffres par 1', type: 'mul', m: 3, n: 1, apres: 'p6-2', repetitions: 30, testMin: 12,
        pourquoi: 'Un produit de plus, donc une tige de plus dans l\'image : quatre tiges à tenir. Gardez les yeux (intérieurs) sur la tige où tombe le produit en cours ; les tiges de gauche, déjà finies, ne bougent plus.',
        demos: [{ a: 372, b: 8 }] },
      { id: 'pa-d1', titre: 'Anzan : diviser par 1 chiffre', type: 'div', nd: 1, nq: 2, apres: 'p7-2', repetitions: 30, testMin: 12,
        pourquoi: 'Le dividende est posé dans la tête ; on y retire les produits, comme sur le soroban, et l\'on voit le quotient apparaître à gauche. Pour 156 ÷ 4 : 3 (on retire 12, il reste 36), puis 9 (on retire 36). Voyez le reste diminuer : c\'est lui qu\'il faut garder net.',
        demos: [{ a: 156, b: 4 }] },
      { id: 'pa-7', titre: 'Anzan : 2 chiffres, 6 nombres', type: 'anzan', apres: 'p5-5', image: true, cibles: TOUS_LES_MOTIFS, chiffres: 2, lignes: 6, duree: 2, repetitions: 30, testMin: 12, lignesDepart: 4,
        pourquoi: 'Même image à deux tiges, mais la chaîne s\'allonge et le rythme monte. C\'est le format des premiers grades d\'anzan à deux chiffres : on vise la régularité, pas la vitesse pure.',
        demos: [] },
      { id: 'pa-8', titre: 'Anzan : 3 chiffres, 5 nombres', type: 'anzan', apres: 'p5-5', image: true, cibles: TOUS_LES_MOTIFS, chiffres: 3, lignes: 5, duree: 3, repetitions: 30, testMin: 12, lignesDepart: 3,
        pourquoi: 'Une troisième tige dans la tête. La difficulté change de nature : on repart de chaînes courtes, à affichage lent, avec l\'image d\'aide. Lisez chaque nombre de gauche à droite et posez-le dans cet ordre : centaines, dizaines, unités. 5 nombres de 3 chiffres : le format du 3e kyū d\'anzan (3けた5口).',
        demos: [] },
      { id: 'pa-9', titre: 'Anzan : 3 chiffres, 7 nombres', type: 'anzan', apres: 'p8-t1', image: true, cibles: TOUS_LES_MOTIFS, chiffres: 3, lignes: 7, duree: 2.5, repetitions: 30, testMin: 12, lignesDepart: 5,
        pourquoi: 'Le format du 2e kyū d\'anzan (3けた7口) : deux nombres de plus à tenir. Le total grandit vite : relisez l\'image du soroban entre deux nombres, une seule fois, puis passez au suivant sans revenir en arrière.',
        demos: [] },
      { id: 'pa-10', titre: 'Anzan : 3 chiffres, 10 nombres', type: 'anzan', apres: 'p8-t1', image: true, cibles: TOUS_LES_MOTIFS, chiffres: 3, lignes: 10, duree: 2, repetitions: 30, testMin: 12, lignesDepart: 7,
        pourquoi: 'Le format du 1er kyū d\'anzan (3けた10口, 30 chiffres) : c\'est une épreuve d\'endurance de l\'image. Gardez le même rythme jusqu\'au dixième nombre ; si l\'image se brouille, reprenez la colonne plutôt que de deviner.',
        demos: [] },
      { id: 'pa-m3', titre: 'Anzan : multiplier 2 chiffres par 2', type: 'mul', m: 2, n: 2, apres: 'p6-3', repetitions: 30, testMin: 12,
        pourquoi: 'Quatre produits au lieu de deux, sur quatre tiges. On prend d\'abord le premier chiffre du multiplicande par les deux chiffres du multiplicateur, puis on recommence une tige plus à droite avec le second. Entre les deux passes, « relisez » l\'image une fois : c\'est ce total intermédiaire qu\'il faut tenir.',
        demos: [{ a: 37, b: 46 }] },
      { id: 'pa-d2', titre: 'Anzan : diviser par 2 chiffres', type: 'div', nd: 2, nq: 1, apres: 'p7-3', repetitions: 30, testMin: 12,
        pourquoi: 'On estime le chiffre du quotient avec le premier chiffre du diviseur, puis on retire les deux produits dans la tête. Un seul chiffre au quotient pour commencer : tout l\'effort va à l\'estimation et à la soustraction mentale.',
        demos: [{ a: 168, b: 24 }] },
      { id: 'pa-d4', titre: 'Anzan : diviser, 4 chiffres au total', type: 'div', nd: 2, nq: 2, formes: [[2, 2], [3, 1], [1, 3]], apres: 'p7-4', repetitions: 30, testMin: 12,
        pourquoi: 'Le format des 3e et 2e kyū d\'anzan : diviseur et quotient font 4 chiffres (1 512 ÷ 24 = 63 ; 5 712 ÷ 816 = 7 ; 2 856 ÷ 7 = 408). Deux estimations au plus, mais il faut garder le reste dans la tête entre les deux : relisez-le une fois avant d\'estimer le chiffre suivant.',
        demos: [{ a: 1512, b: 24 }] },
      { id: 'pa-m4', titre: 'Anzan : multiplier 3 chiffres par 2', type: 'mul', m: 3, n: 2, apres: 'p6-4', repetitions: 30, testMin: 12,
        pourquoi: 'Le format du 1er kyū d\'anzan : 5 chiffres au total (607 × 38, 24 × 480). Six produits, sur cinq tiges : faites une passe complète par chiffre du multiplicande, et relisez le total intermédiaire entre deux passes.',
        demos: [{ a: 607, b: 38 }] },
      { id: 'pa-d3', titre: 'Anzan : diviser, 5 chiffres au total', type: 'div', nd: 2, nq: 3, formes: [[2, 3], [3, 2]], apres: 'p8-7', repetitions: 30, testMin: 12,
        pourquoi: 'Le format du 1er kyū d\'anzan : diviseur et quotient font 5 chiffres (38 857 ÷ 49 = 793, ou 35 778 ÷ 534 = 67). Jusqu\'à trois estimations à la suite : après chaque chiffre du quotient, relisez le reste dans l\'image avant d\'estimer le suivant.',
        demos: [{ a: 38857, b: 49 }] },
    ],
  },
];

/**
 * Liste à plat des sous-paliers, enrichis :
 *  - autorises : Set des motifs permis (directs + cibles, ou cumul de tout ce qui a été vu)
 *  - palier, ordre
 */
export const SOUS_PALIERS = (() => {
  const liste = [];
  // 0.48 : rien de vu au départ (avant : tous les gestes directs, si bien que « Ajouter 1 à 4 », en
  // cumul, posait déjà la céleste et la pincée dans 26 % de ses colonnes, et « Retirer 1 à 4 » dans 56 %).
  const vus = new Set();
  const vusApres = {}; // gestes vus à la fin de chaque leçon (pour l'anzan, qui suit avec retard)
  for (const palier of PALIERS) {
    for (const sp of palier.sousPaliers) {
      const type = sp.type ?? 'addsub';
      const mental = !!palier.mental;
      if (['theorie', 'placement', 'photo', 'tenir', 'lire', 'complement'].includes(type)) {
        liste.push({ type, ...sp, autorises: null, palier, mental, ordre: liste.length });
        continue;
      }
      let autorises = null;
      if (type === 'addsub') {
        sp.cibles.forEach((c) => vus.add(c));
        autorises = sp.cumul ? new Set(vus) : new Set([...DIRECT, ...sp.cibles]);
      }
      // Anzan : les gestes vus jusqu'à la leçon soroban qu'il suit.
      if (type === 'anzan') autorises = new Set(vusApres[sp.apres] ?? vus);
      // `appris` : tous les gestes vus jusqu'à cette leçon comprise (0.40.9, ligne d'un autre ami en endurance).
      liste.push({ type, ops: ['+', '-'], ...sp, autorises, appris: type === 'addsub' ? new Set(vus) : null, palier, mental, ordre: liste.length });
      vusApres[sp.id] = new Set(vus);
    }
  }
  return liste;
})();

export const sousPalier = (id) => SOUS_PALIERS.find((s) => s.id === id);

/** Famille de seuils de vitesse d'une leçon (voir maitrise.js). */
/**
 * 0.41 : trois pistes. « colonnes » (additions et soustractions), « muldiv » (tables, × et ÷,
 * placement, décimaux de × ÷, stratégie d'épreuve), « anzan » (calcul de tête). Chaque piste a sa
 * propre suite de leçons : × et ÷ avancent EN PARALLÈLE des colonnes, une fois les gestes
 * nécessaires maîtrisés et les tables travaillées (voir parcours.porteMulDiv).
 */
const TYPES_MULDIV = ['mul', 'div', 'table', 'placement', 'muldec', 'divdec', 'divarrondi', 'arrondiunite'];
export const pisteDe = (sp) => (sp.mental ? 'anzan' : TYPES_MULDIV.includes(sp.type) || sp.id === 'p5-6' ? 'muldiv' : 'colonnes');

/** Chiffres d'une colonne de la leçon (lignes × chiffres, en moyenne) ; null hors colonnes. */
export function chiffresColonne(sp) {
  if (!sp || !['addsub', 'addsubdec', 'negatif'].includes(sp.type ?? 'addsub') || sp.mental) return null;
  const ch = ((sp.chiffres ?? 1) + (sp.chiffresMax ?? sp.chiffres ?? 1)) / 2 + (/2 et 3 chiffres/.test(sp.titre ?? '') ? 0.5 : 0);
  const li = ((sp.lignes ?? 5) + (sp.lignesMax ?? sp.lignes ?? 5)) / 2;
  return Math.round(ch * li);
}
/** Niveau d'une leçon sur son historique, seuil de justesse par chiffre (0.41, voir maitrise.reussiteExigee). */
// 0.42 : l'argent et l'or d'une leçon avancée suivent l'allure du grade qu'elle prépare. Le calcul vit
// dans minitest.js (il lui faut les grades et leurs prérequis), qui l'inscrit ici à son chargement
// (parcours.js le charge toujours) : pas d'import circulaire au chargement des modules.
let seuilsLecon = () => null;
export function definirSeuilsLecon(f) { seuilsLecon = f; }
export const evaluerLecon = (hist, sp) => evaluer(hist ?? [], familleLecon(sp), { chiffres: chiffresColonne(sp), seuils: sp ? seuilsLecon(sp) : null });

/** 0.64 (audit 0.62, B8) : leçons au flash : l'élève répond après l'affichage, son temps n'est pas une vitesse. */
export const sansVitesse = (sp) => ['photo', 'tenir', 'lire', 'anzan'].includes(sp?.type);

export function familleLecon(sp) {
  if (sp.type === 'placement' || sp.type === 'table') return sp.type;
  if (sp.type === 'photo' || sp.type === 'tenir' || sp.type === 'lire') return 'photo';
  if (sp.type === 'complement') return 'table';
  if (['addsub', 'anzan', 'addsubdec', 'negatif'].includes(sp.type)) return 'addsub';
  // Leçon à lire : aucun exercice, donc aucune vitesse (elle comptait comme × et ÷).
  if (sp.type === 'theorie') return 'theorie';
  return 'muldiv';
}

// Une mémoire anti-répétition par leçon, pour toute la durée d'utilisation de l'application.
const memoires = new Map();
const memoireDe = (id) => { if (!memoires.has(id)) memoires.set(id, creerMemoire(6)); return memoires.get(id); };

/**
 * 0.48 : objectif en gestes visés d'une leçon à phases, calculé sur une mémoire anti-répétition
 * NEUVE : avant, il dépendait des colonnes déjà tirées dans la session (p3-4 : 218, 220 ou 223).
 */
export function objectifLecon(sp) {
  const avant = memoires.get(sp.id);
  const avantMD = recentsMulDiv.get(sp.id);
  memoires.delete(sp.id);
  recentsMulDiv.delete(sp.id);
  try {
    return objectifGestes(sp, () => genererExercice(sp));
  } finally {
    if (avant) memoires.set(sp.id, avant); else memoires.delete(sp.id);
    if (avantMD) recentsMulDiv.set(sp.id, avantMD); else recentsMulDiv.delete(sp.id);
  }
}

/**
 * Produit de la table (1 × 1), à écrire sur deux chiffres. Les produits récents sont évités,
 * et 0 n'apparaît que rarement (pour « 00 »).
 */
function produitTable(memoire) {
  for (;;) {
    const a = alea() < 0.05 ? 0 : 1 + Math.floor(alea() * 9);
    const b = 1 + Math.floor(alea() * 9);
    const cle = `${a}x${b}`;
    if (memoire.signatures.includes(cle)) continue;
    memoire.signatures.push(cle);
    if (memoire.signatures.length > 12) memoire.signatures.shift();
    return { type: 'table', a, b, resultat: a * b, attendu: String(a * b).padStart(2, '0') };
  }
}

/**
 * Colonne dont le résultat est NÉGATIF (calcul par complément). Le résultat reste au-dessus de
 * −10^chiffres : un seul emprunt imaginaire suffit. ex.astuce explique la lecture du complément.
 */
export function genererNegatif(chiffres, lignes) {
  const k = 10 ** chiffres;
  const nombre = () => 10 ** (chiffres - 1) + Math.floor(alea() * (k - 10 ** (chiffres - 1)));
  for (;;) {
    const l = [{ op: '+', n: nombre() }];
    for (let i = 1; i < lignes; i++) l.push({ op: alea() < 0.7 ? '-' : '+', n: nombre() });
    let v = 0;
    const sous = l.map((x) => (v = x.op === '+' ? v + x.n : v - x.n));
    const r = sous.at(-1);
    if (r >= 0 || r <= -k || sous.slice(0, -1).some((x) => x <= -k || x >= k)) continue;
    const c = k + r;
    return {
      type: 'addsub', negatif: true, lignes: l, resultat: r,
      astuce: `On emprunte un 1 imaginaire de ${k} quand la soustraction dépasse : le soroban affiche ${c}, le complément. Résultat : −(${k} − ${c}) = ${String(r).replace('-', '−')}.`,
    };
  }
}

/**
 * « Photo du soroban » : un nombre de `chiffres` chiffres (sans répéter les derniers), montré en
 * boules pendant `duree` secondes. Avec 2 chiffres, la tige des dizaines n'est jamais vide.
 */
export function genererPhoto(chiffres, duree, memoire) {
  for (let essai = 0; ; essai++) {
    const min = chiffres === 1 ? 1 : 10 ** (chiffres - 1);
    const n = min + Math.floor(alea() * (10 ** chiffres - min));
    if (essai < 50 && memoire?.resultats.includes(n)) continue;
    if (memoire) { memoire.resultats.push(n); if (memoire.resultats.length > memoire.taille) memoire.resultats.shift(); }
    return { type: 'photo', n, chiffres, resultat: n, flash: { duree, photo: true } };
  }
}

const NOMS_TIGES = ['unités', 'dizaines', 'centaines'];
/**
 * « Lire et poser un nombre » : lire un soroban (on tape le nombre), ou poser un nombre sur son
 * soroban puis donner le chiffre d'une tige tirée au hasard (la pose devient vérifiable).
 * rang : exercices déjà faits dans la leçon (20 lectures, puis 10 poses, puis mélangé) ; sans
 * rang (mini-test), moitié-moitié.
 */
export function genererLecture(rang, memoire) {
  const pose = rang === undefined ? alea() < 0.5 : rang < 20 ? false : rang < 30 ? true : alea() < 1 / 3;
  for (let essai = 0; ; essai++) {
    const chiffres = 1 + Math.floor(alea() * 3);
    const min = chiffres === 1 ? 0 : 10 ** (chiffres - 1);
    const n = min + Math.floor(alea() * (10 ** chiffres - min));
    if (pose && n < 10) continue; // poser 1 chiffre : la question serait évidente
    if (essai < 50 && memoire?.resultats.includes(n)) continue;
    if (memoire) { memoire.resultats.push(n); if (memoire.resultats.length > memoire.taille) memoire.resultats.shift(); }
    if (!pose) return { type: 'lire', n, resultat: n };
    const t = Math.floor(alea() * String(n).length);
    const chiffre = Number(String(n).at(-1 - t));
    return { type: 'poser', n, tige: t, nomTige: NOMS_TIGES[t], resultat: chiffre };
  }
}

/** Paire qui fait 5 ou 10 : « 3 et ? font 5 ». Jamais deux fois de suite le même nombre. */
export function genererComplement(cible, memoire) {
  for (;;) {
    const a = 1 + Math.floor(alea() * (cible - 1));
    if (memoire && memoire.resultats.at(-1) === a) continue;
    memoire?.resultats.push(a);
    if (memoire && memoire.resultats.length > memoire.taille) memoire.resultats.shift();
    return { type: 'complement', a, cible, resultat: cible - a };
  }
}

/**
 * Exercice d'un sous-palier (colonne, multiplication ou division).
 * @param {object} [ctx]  anzan seulement : { lignes, image } (voir plus bas)
 */
/**
 * × et ÷ des leçons : pas deux fois le même calcul parmi les 30 derniers de la leçon (les leçons
 * à petit espace, comme ÷ 1 chiffre et quotient 1 chiffre, en répétaient 15 sur 50). Après 30
 * essais sans calcul neuf (espace épuisé), on accepte une répétition.
 */
const RECENTS_MULDIV = 60; // 0.41 : 60 (avant 30) : p6-1b et p7-1 répétaient 3 à 5 calculs par bloc de 50
const recentsMulDiv = new Map();
/**
 * 0.54 (audit des exercices 0.51) : dans les leçons à 1 chiffre, le même « total net » (résultat − départ)
 * revenait dans 30 à 57 % des colonnes (p1-1 : départ + 4 ; p2-2 : départ + 1) : la réponse se devinait.
 * Un total net déjà vu 2 fois sur les 10 dernières colonnes est retiré (jusqu'à 15 essais).
 */
const NETS_RECENTS = 10;
const recentsNets = new Map();
function sansNetRepete(sp, generer) {
  if (sp.chiffres !== 1 || sp.mental || sp.type !== 'addsub') return generer();
  if (!recentsNets.has(sp.id)) recentsNets.set(sp.id, []);
  const recents = recentsNets.get(sp.id);
  const net = (ex) => ex.resultat - ex.lignes[0].n;
  let ex = generer();
  for (let i = 0; i < 15 && recents.filter((x) => x === net(ex)).length >= 2; i++) ex = generer();
  recents.push(net(ex));
  if (recents.length > NETS_RECENTS) recents.shift();
  return ex;
}

/**
 * 0.56.6 : gestes d'addition d'une multiplication sur le soroban (produits partiels ajoutés dans
 * l'ordre de etapesMultiplication).
 */
export function gestesMultiplication(a, b) {
  const { macros, nbTiges } = etapesMultiplication(a, b);
  const motifs = new Set();
  let v = 0;
  for (const m of macros) {
    if (!m.valeur) continue;
    const r = analyserOperation(v, '+', m.valeur, nbTiges + 1);
    r.motifs.forEach((x) => motifs.add(x));
    v = r.resultat;
  }
  return motifs;
}
/**
 * 0.56.6 : la multiplication « × 1 » s'ouvre avant les combinés (p5-1) et les cascades (p5-4) : tant
 * qu'ils ne sont pas appris, ses exercices les écartent (3 à 5 % des 2 × 1 et 3 × 1). Fixé par
 * progression.js : { mixte: bool, cascade: bool } (true : écarter).
 */
let exclusMul = () => ({ mixte: false, cascade: false });
export function definirExclusMul(f) { exclusMul = f; }
export const mulInterdite = (ex, excl = exclusMul()) => {
  if (ex?.type !== 'mul' || !(excl.mixte || excl.cascade)) return false;
  for (const m of gestesMultiplication(ex.a, ex.b)) if ((excl.mixte && m.endsWith(':mixte')) || (excl.cascade && m.startsWith('cascade'))) return true;
  return false;
};

export function genererExercice(sp, poids = {}, ctx = {}) {
  // 0.44 : entraînement d'un COURS (ctx.pieges, voir modules/lecons.js) : ses pièges légèrement plus souvent
  // (generateur.estPiege, piegesLigne). Ni le mini-test, ni les révisions, ni les planches.
  if (sp.type === 'addsub' && !sp.mental && ctx?.pieges) return sansNetRepete(sp, () => avecCasLimites(() => genererExerciceBrut(sp, poids, ctx)));
  if (sp.type !== 'mul' && sp.type !== 'div') return sansNetRepete(sp, () => genererExerciceBrut(sp, poids, ctx));
  if (!recentsMulDiv.has(sp.id)) recentsMulDiv.set(sp.id, []);
  const recents = recentsMulDiv.get(sp.id);
  let ex;
  const excl = sp.type === 'mul' && !sp.mental ? exclusMul() : null;
  let secours = null;
  for (let i = 0; i < 200; i++) {
    ex = genererExerciceBrut(sp, poids, ctx);
    if (excl && mulInterdite(ex, excl)) { if (i === 199 && secours) ex = secours; continue; }
    secours = ex;
    if (!recents.includes(`${ex.a}|${ex.b}`) || i >= 60) break;
  }
  recents.push(`${ex.a}|${ex.b}`);
  if (recents.length > RECENTS_MULDIV) recents.shift();
  return ex;
}

function genererExerciceBrut(sp, poids = {}, ctx = {}) {
  const alterner = (k) => (/et \d chiffres/.test(sp.titre) && alea() < 0.5 ? k + 1 : k);
  const entre = (a, b) => (b && alea() < 0.5 ? b : a);
  if (sp.type === 'placement' && sp.formes) { const [op, x, y] = sp.formes[Math.floor(alea() * sp.formes.length)]; return genererPlacement(op, 1, [x, y]); }
  if (sp.type === 'placement') return sp.op === 'muldec' ? genererPlacementDecimal() : genererPlacement(sp.op, 1 + Math.floor(alea() * 3));
  if (sp.type === 'table') return produitTable(memoireDe(sp.id));
  if (sp.type === 'addsubdec') return genererColonneDecimale(5, 4, 2);
  if (sp.type === 'muldec') return genererMultiplicationDecimaleSimple(2, entre(1, 2));
  if (sp.type === 'divdec') return genererDivisionDecimaleExacte(entre(1, 2), 2);
  if (sp.type === 'divarrondi') return genererDivisionDecimale(entre(1, 2), 2, 3);
  // Arrondi à l'unité (montants) : une multiplication sur deux, une division sur deux.
  if (sp.type === 'arrondiunite') return alea() < 0.5 ? genererMultiplicationDecimale(3, 2, 0) : genererDivisionDecimale(2, 3, 0);
  // Piste anzan : × et ÷ de tête (ex.mental : soroban rangé, pas de mode « mains sur le soroban »).
  if (sp.mental && (sp.type === 'mul' || sp.type === 'div')) {
    if (sp.formes) {
      const [x, y] = sp.formes[Math.floor(alea() * sp.formes.length)];
      return { ...(sp.type === 'mul' ? genererMultiplication(x, y) : genererDivision(x, y)), mental: true };
    }
    return { ...(sp.type === 'mul' ? genererMultiplication(sp.m, sp.n) : genererDivision(sp.nd, alterner(sp.nq))), mental: true };
  }
  // Marches : une seule difficulté à la fois (voir multiplication.MARCHES_MUL / MARCHES_DIV).
  if (sp.marche) return genererMarche(sp.marche);
  // Leçons à plusieurs découpages (`formes`) : chaque forme du sujet d'examen, tirée à égalité ;
  // `zerosFinaux` : part des problèmes dont un facteur (ou le diviseur, ou le quotient) finit par 0.
  const forme = () => sp.formes[Math.floor(alea() * sp.formes.length)];
  if (sp.type === 'mul' && sp.formes) { const [m, n] = forme(); return avecZeroFinal(genererMultiplication(m, n), sp.zerosFinaux); }
  if (sp.type === 'mul') return sp.mMax ? genererMultiplication(entre(sp.m, sp.mMax), sp.n, sp.zeros) : genererMultiplication(alterner(sp.m), sp.n);
  if (sp.type === 'div') {
    if (sp.zeros) return genererDivision(entre(sp.nd, sp.ndMax), sp.nq, true);
    const tirer = () => (sp.formes ? avecZeroFinal(genererDivision(...forme()), sp.zerosFinaux) : genererDivision(sp.nd, alterner(sp.nq)));
    if (!sp.corrections) return tirer();
    // Leçon d'estimation : 2 fois sur 3, une division dont l'estimation demande une correction.
    const voulue = alea() < 2 / 3;
    for (let i = 0; i < 200; i++) {
      const ex = tirer();
      const corrige = aideDivision(ex.a, ex.b).etapes.some((e) => e.essais.length > 1);
      if (corrige === voulue) return ex;
    }
    return tirer();
  }
  if (sp.type === 'photo') return genererPhoto(sp.chiffres, ctx.duree ?? sp.duree, memoireDe(sp.id));
  if (sp.type === 'lire') return genererLecture(ctx.rang, memoireDe(sp.id));
  if (sp.type === 'complement') return genererComplement(sp.cible, memoireDe(sp.id));
  if (sp.type === 'negatif') return genererNegatif(sp.chiffres, sp.lignes);
  if (sp.type === 'tenir') {
    const ex = genererPhoto(entre(1, sp.chiffres), sp.duree, memoireDe(sp.id));
    return { ...ex, type: 'tenir', flash: { duree: sp.duree, tenir: sp.tenir } };
  }
  if (sp.type === 'anzan') {
    // Anzan : colonne avec les gestes vus, montrée en flash ; pas de suivi par geste (calcul mental).
    // ctx.lignes : longueur de chaîne du moment (elle s'allonge avec les réussites) ;
    // ctx.image : opacité du petit soroban d'aide qui montre le TOTAL (0 = pas d'image).
    // Sans ctx (mini-test, révision) : chaîne complète, sans image.
    // Jamais deux fois le même nombre de suite (en flash, l'écran ne changerait pas).
    let col;
    for (let i = 0; i < 20; i++) {
      col = genererColonneVariee({
        // 0.40.7 : pas de lignes de sens inverse en anzan (chaînes courtes : elles raréfiaient les gestes rares).
        chiffres: sp.chiffres, lignes: ctx.lignes ?? sp.lignes, autorises: sp.autorises, cibles: sp.cibles, poids, premierCourt: true, partInverse: 0,
      }, memoireDe(sp.id));
      if (!col.lignes.some((l, k) => k > 0 && l.n === col.lignes[k - 1].n)) break;
    }
    // Les gestes de la colonne restent connus (`gestesAnzan`), mais à part : ils ne comptent pas
    // dans les niveaux des gestes sur soroban (voir progression.noterGestesAnzan).
    return { ...col, motifs: undefined, gestesAnzan: col.motifs, flash: { duree: sp.duree, image: ctx.image ?? 0 } };
  }
  // Les sous-paliers « 2 et 3 chiffres » ALTERNENT les deux longueurs, une colonne sur deux (0.40 ;
  // avant : au hasard), au mini-test comme à l'entraînement.
  const m = memoireDe(sp.id);
  // 0.48 : les deux premières leçons (une tige, ±1 à ±4) : colonnes énumérées (voir colonnesDirectes.js).
  if (sp.directsCourts) return genererColonneDirecte(sp, m, poids, ctx.format?.lignes ?? sp.lignes);
  // 0.50 : leçons d'un ami à un chiffre, au format du cours (pas en montée ni en endurance) : le geste visé
  // à deux places de la colonne le plus souvent (avant : 1,1 à 1,6 par colonne).
  if (!ctx.format && leconAmiSimple(sp)) {
    const col = genererColonneAmi(sp, m, poids, { pieges: casLimitesActifs(), piege: estPiege, analyser: analyserMotif });
    if (col) return col;
  }
  let chiffres = sp.chiffres === 2 && /2 et 3 chiffres/.test(sp.titre) ? ((m.alterne = !m.alterne) ? 3 : 2) : sp.chiffres;
  if (sp.chiffresMax) chiffres = entre(sp.chiffres, sp.chiffresMax);
  // Phase de la leçon (0.40, voir core/phases.js) : un autre format que la référence.
  const f = ctx.format;
  if (f) chiffres = f.chiffresMax ? entre(f.chiffres, f.chiffresMax) : f.chiffres;
  const lignes = f ? entre(f.lignes, f.lignesMax) : entre(sp.lignes, sp.lignesMax);
  // Après les grands amis (toutes les retenues apprises), les colonnes à plusieurs chiffres suivent
  // le format d'examen : premier nombre à la longueur annoncée.
  // 0.40.17 : sauf la leçon des cascades (p5-4) : un départ à 2 chiffres ne permet presque jamais l'emprunt
  // en cascade (105 − 7) ; 221 cascades en addition pour 71 en soustraction. Départ libre (voir generateur.js).
  const cascades = sp.cibles?.length && sp.cibles.every((c) => c.startsWith('cascade'));
  const longueurFixe = chiffres >= 2 && !cascades && sp.ordre > (SOUS_PALIERS.find((x) => x.id === 'p4-5')?.ordre ?? Infinity);
  // 0.40.7 : hors format de référence (montée, endurance), une ligne de dizaines au plus (±10 à ±40).
  // 0.40.9 : en endurance, une ligne au plus avec un autre ami déjà appris (voir amisAppris).
  // 0.40.10 : à partir des grands amis, une part d'autres amis tirée par colonne (`partAmis`).
  const amis = f?.amis ? amisAppris(sp) : null;
  // 0.40.12 : départ libre aussi en référence (et donc au mini-test) des leçons d'amis à 1 chiffre :
  // la 1re ligne ne porte plus toujours le geste visé (et la 2e presque jamais). Au moins 1 ligne avec
  // le geste visé (en exiger 2 sur 4 opérations recréait des places fixes : lignes 1 et 4).
  // Petits amis (p2) compris, dans toutes les phases (en montée et en endurance, la 1re ligne portait
  // le geste visé dans 100 % des colonnes, les 2e et 3e jamais).
  // 0.40.16 : toutes les leçons de colonnes hors format d'examen (p1, p5-1, p5-2, « 2 et 3 chiffres »…) :
  // ni départ imposé (p4-4), ni zéros internes, ni longueur fixe (format d'examen, qui passe devant).
  const departLibre = !!f?.partAmis || (!sp.departChiffres && !sp.zeros && !longueurFixe);
  return genererColonneVariee({ ...(amis ? { ligneAmi: amis, partAmis: f.partAmis ?? null } : {}), premierLibre: departLibre, minVises: f?.minVises ?? 1, chiffres, lignes, autorises: f?.autorises ?? sp.autorises, cibles: sp.cibles, poids, ops: sp.ops, zeros: sp.zeros, longueurFixe, departChiffres: f ? f.departChiffres : sp.departChiffres, dizaines: !!f }, m);
}

/**
 * Autres amis déjà appris à cette leçon (0.40.9) : ni gestes directs, ni gestes visés par la leçon ;
 * jamais de combinaison de deux amis (mixte) ni de cascade avant les combinaisons (p5). Null s'il
 * n'y en a pas (première leçon de petits amis).
 */
export function amisAppris(sp) {
  const avantP5 = ['p2', 'p3', 'p4'].includes(sp.palier?.id);
  const l = [...(sp.appris ?? [])].filter((m) => !m.endsWith(':direct') && !sp.cibles?.includes(m)
    && !(avantP5 && (m.endsWith(':mixte') || m.startsWith('cascade'))));
  return l.length ? l : null;
}

/**
 * Suite d'exercices ÉQUILIBRÉE sur un bloc (mini-test, ou tranche d'entraînement) : chaque geste
 * visé de la leçon doit apparaître dans le bloc. Tirés un par un, les exercices oubliaient
 * souvent les gestes rares (+1 grand ami, qui exige un 9 sur la tige) : la « Révision générale »
 * validait ainsi des gestes que son mini-test n'avait pas posés.
 * Ici, un geste pas encore vu dans le bloc passe devant ; dans la seconde moitié du bloc, les
 * gestes encore absents deviennent prioritaires, et l'on garde le meilleur de trois tirages.
 * Les leçons qui ne sont pas des colonnes sont tirées comme avant.
 * @param {object} sp  sous-palier
 * @param {number} taille  longueur du bloc (15 pour un mini-test, 10 pour une tranche)
 * @param {() => object} [poidsDe]  poids adaptatifs du moment
 * @returns {(ctx?: object) => object}  l'exercice suivant
 */
export function fluxEquilibre(sp, taille, poidsDe = () => ({})) {
  // Anzan aussi (0.38) : les gestes de la chaîne sont dans `gestesAnzan` au lieu de `motifs`.
  if (sp.type !== 'addsub' && sp.type !== 'anzan') return (ctx) => genererExercice(sp, poidsDe(), ctx);
  const gestes = (ex) => ex.motifs ?? ex.gestesAnzan ?? [];
  let vus = {};
  let rang = 0;
  return (ctx) => {
    if (rang >= taille) { vus = {}; rang = 0; }
    const base = poidsDe();
    const absents = sp.cibles.filter((c) => !vus[c]);
    const urgent = absents.length > 0 && rang >= taille / 2;
    const poids = Object.fromEntries(sp.cibles.map((c) => {
      const w = base[c] ?? 1;
      if (urgent) return [c, vus[c] ? 0.2 * w : 40 * w];
      return [c, vus[c] ? w / (1 + vus[c]) : 4 * w];
    }));
    let meilleur = null;
    // 0.40.17 : 6 essais (avant 3) quand un geste manque encore en seconde moitié : un geste pouvait
    // rester absent d'un mini-test (rare ; un test l'attrapait de temps en temps).
    for (let e = 0; e < (urgent ? 6 : 1); e++) {
      const ex = genererExercice(sp, poids, ctx);
      const gain = absents.filter((c) => gestes(ex).includes(c)).length;
      if (!meilleur || gain > meilleur.gain) meilleur = { ex, gain };
      if (gain >= Math.min(absents.length, 2)) break;
    }
    for (const m of gestes(meilleur.ex)) vus[m] = (vus[m] ?? 0) + 1;
    rang += 1;
    return meilleur.ex;
  };
}

/**
 * Image d'aide de l'anzan : elle s'estompe à mesure que les réussites s'accumulent dans la leçon
 * (estompée, légère, très légère, puis plus d'image du tout). Elle n'est jamais nette, et
 * s'affiche en bas de l'écran, hors de l'axe du regard.
 * @returns {{ opacite: number, nom: string }}
 */
export function imageAnzan(sp, justes) {
  if (!sp.image) return { opacite: 0, nom: 'sans image' };
  // Jamais d'image nette : trop tentant de la lire au lieu de la voir dans sa tête.
  if (justes < 8) return { opacite: 0.45, nom: 'image estompée' };
  if (justes < 16) return { opacite: 0.3, nom: 'image légère' };
  if (justes < 24) return { opacite: 0.15, nom: 'image très légère' };
  return { opacite: 0, nom: 'sans image' };
}

/**
 * Longueur de chaîne de l'anzan : on commence court (2 nombres) ; 3 réussites de suite ajoutent
 * un nombre, une erreur en retire un. La longueur est sauvegardée avec la progression (voir
 * progression.memoriserChaine) : à la reprise, on repart de la dernière longueur moins un
 * nombre (échauffement).
 * @param {number} [sauvee]  dernière longueur sauvegardée pour cette leçon
 */
/**
 * Durée d'affichage de la « photo du soroban », qui s'adapte : on commence vers 1 s ; deux
 * réponses justes de suite la raccourcissent de 15 % (jusqu'à 0,2 s), une erreur la rallonge de
 * 25 % (sans dépasser la durée de départ de la leçon). Sauvegardée avec la progression
 * (progression.memoriserDureePhoto) : à la reprise, on repart un peu plus lentement (+15 %).
 * @param {number} [sauvee]  dernière durée sauvegardée (secondes)
 */
export const DUREE_PHOTO_MIN = 0.2;
const durees = new Map();
export function dureePhoto(sp, sauvee) {
  const max = sp.duree;
  const depart = Math.min(max, 1 + 0.2 * ((sp.chiffres ?? 1) - 1));
  const arrondi = (x) => Math.round(x * 100) / 100;
  if (!durees.has(sp.id)) durees.set(sp.id, { s: sauvee ? arrondi(Math.min(max, sauvee * 1.15)) : depart, serie: 0 });
  const c = durees.get(sp.id);
  return {
    get secondes() { return c.s; },
    noter(juste) {
      if (juste) {
        c.serie += 1;
        if (c.serie >= 2) { c.s = arrondi(Math.max(DUREE_PHOTO_MIN, c.s * 0.85)); c.serie = 0; }
      } else {
        c.serie = 0;
        c.s = arrondi(Math.min(max, c.s * 1.25));
      }
    },
  };
}

const chaines = new Map();
/**
 * Chaîne de l'anzan par PALIERS (0.46), plus rapide en 0.59 (retour de l'élève : il fallait 7 calculs par
 * longueur, 21 pour passer de 2 à 5 nombres, et le test arrivait avec au mieux 9 calculs à la longueur
 * complète). Règles :
 *  - on monte après 5 calculs à une longueur, dont 4 justes et 2 au moins sans image ou presque (image
 *    refusée : la condition tombe) ;
 *  - ANTI-YOYO : une longueur d'où l'on est déjà redescendu exige l'ancienne preuve pour y remonter (6
 *    calculs, 5 justes, 3 sans image) ; redescendu deux fois, il faut en plus 8 calculs au niveau du dessous ;
 *  - on ne redescend qu'après 2 erreurs sur les 4 dernières, d'un seul cran (une erreur isolée : on reste) ;
 *  - l'image revient, estompée, à chaque NOUVELLE longueur et s'efface au fil des réussites (imageChaine) ;
 *  - reprise : la longueur atteinte si aucune erreur n'y a été faite (0.56.4), sinon la dernière bien tenue ;
 *  - départ d'une leçon jamais commencée : la longueur tenue dans la leçon d'anzan précédente moins 1 (0.59),
 *    ou l'empan visuel mesuré moins 2, au moins la longueur de départ de la leçon.
 * @param {number} [sauvee]  dernière longueur tenue, sauvegardée pour cette leçon
 */
export const CHAINE = {
  minColonnes: 5, justes: 4, sansImage: 2, erreurs: 2, fenetreErreurs: 4,
  apresEchec: { minColonnes: 6, justes: 5, sansImage: 3 }, attenteDeuxEchecs: 8,
  completeAvantTest: 15,
};
export function chaineAnzan(sp, sauvee, empan = null, { sansImage = false, precedente = null } = {}) {
  const min = Math.min(sp.lignesDepart ?? 2, sp.lignes);
  const borne = (x) => Math.min(sp.lignes, Math.max(min, x));
  // 0.41 : sans chaîne mémorisée, le départ suit l'empan visuo-spatial mesuré (test de Corsi) : empan − 2 ;
  // 0.59 : ou la longueur tenue dans la leçon d'anzan précédente, moins 1 (même exercice, gestes nouveaux).
  const depart = sauvee ? borne(sauvee) : precedente ? borne(precedente - 1) : empan ? borne(empan - 2) : min;
  if (!chaines.has(sp.id)) chaines.set(sp.id, { lignes: depart, stable: depart, res: [], justesA: {}, echecs: {} });
  const c = chaines.get(sp.id);
  return {
    get lignes() { return c.lignes; },
    /** Longueur bien tenue. */
    get stable() { return c.stable; },
    /**
     * 0.56.4 : longueur où reprendre la prochaine fois (à sauvegarder). La longueur atteinte tant
     * qu'aucune erreur n'y a été faite ; sinon la dernière bien tenue.
     */
    get reprise() { return c.res.some((x) => !x.ok) ? c.stable : c.lignes; },
    max: sp.lignes,
    /** 0.59 : la chaîne est-elle à la longueur complète (celle du mini-test) ? */
    get complete() { return c.lignes >= sp.lignes; },
    /** Réussites à la longueur actuelle (pour l'image d'aide). */
    get justesLongueur() { return c.justesA[c.lignes] ?? 0; },
    noter(juste, image = 0) {
      c.res.push({ ok: !!juste, image });
      if (juste) c.justesA[c.lignes] = (c.justesA[c.lignes] ?? 0) + 1;
      const erreurs = c.res.slice(-CHAINE.fenetreErreurs).filter((x) => !x.ok).length;
      if (erreurs >= CHAINE.erreurs && c.lignes > min) {
        c.echecs[c.lignes] = (c.echecs[c.lignes] ?? 0) + 1;
        c.lignes -= 1; c.res = [];
        c.stable = Math.min(c.stable, c.lignes);
        return;
      }
      // La preuve demandée pour monter : plus forte vers une longueur déjà ratée (anti-yoyo).
      const vers = c.echecs[c.lignes + 1] ?? 0;
      const r = vers ? CHAINE.apresEchec : CHAINE;
      const derniers = c.res.slice(-r.minColonnes);
      const montee = c.res.length >= Math.max(r.minColonnes, vers >= 2 ? CHAINE.attenteDeuxEchecs : 0)
        && derniers.filter((x) => x.ok).length >= r.justes
        && (sansImage || !sp.image || derniers.filter((x) => x.ok && x.image <= 0.15).length >= r.sansImage);
      if (montee && c.lignes < sp.lignes) { c.stable = c.lignes; c.lignes += 1; c.res = []; }
      else if (montee) c.stable = c.lignes;
    },
  };
}

/** Image d'aide selon les réussites à la longueur actuelle : estompée, légère, très légère, puis aucune (0.46 ; 0.59 : plus vite). */
export function imageChaine(sp, justesLongueur) {
  // 0.59 : un cran par calcul juste (avant : deux) : plus d'image dès le 4e juste à une longueur.
  if (!sp.image) return { opacite: 0, nom: 'sans image' };
  if (justesLongueur < 1) return { opacite: 0.45, nom: 'image estompée' };
  if (justesLongueur < 2) return { opacite: 0.3, nom: 'image légère' };
  if (justesLongueur < 3) return { opacite: 0.15, nom: 'image très légère' };
  return { opacite: 0, nom: 'sans image' };
}
