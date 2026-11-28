/**
 * 0.44.1 : les cas qui piègent, expliqués dans chaque leçon d'addition et de soustraction, avec un
 * exemple qu'on peut voir geste par geste. Ce sont les cas surpondérés pendant l'entraînement des
 * cours (core/generateur.js, estPiege et piegesLigne) : l'élève sait pourquoi il les voit souvent.
 *
 * Chaque cas : { cas, texte, demo: { depart, op, n } }. Un exemple n'est donné que s'il peut
 * arriver dans la leçon (les gestes de la tige de gauche, par exemple, n'arrivent qu'à partir des
 * cascades, quand petits et grands amis se mélangent).
 */
export const PIEGES_LECON = {
  'p2-1': [
    { cas: '+4 sur 1, 2, 3 ou 4',
      texte: 'Sur 1, il reste 3 terrestres libres : « presque assez », et la main part vers le haut. Il en faut 4 : c\'est le petit ami, sur 1 comme sur 4. Exemple : 1 + 4 = 5 : l\'index abaisse la céleste (+5), puis descend 1 terrestre (−1) ; il ne reste que la céleste.',
      demo: { depart: 1, op: '+', n: 4 } },
  ],
  'p2-2': [
    { cas: '+1 sur 4',
      texte: 'Les 4 terrestres sont contre la barre : la tige paraît pleine, et l\'on est tenté de poser une retenue à gauche (10 au lieu de 5). Elle ne l\'est pas : il reste la céleste. Exemple : 4 + 1 = 5 : l\'index abaisse la céleste (+5) et descend les 4 terrestres (−4).',
      demo: { depart: 4, op: '+', n: 1 } },
  ],
  'p2-3': [
    { cas: '+1 sur 4 et +4 sur 1 à 4, sur n\'importe quelle tige',
      texte: 'Exemple : 14 + 41 = 55 : sur les dizaines, +4 sur 1 (+5 −1) ; sur les unités, +1 sur 4 (+5 −4). Deux petits amis dans la même ligne, chacun sur sa tige.',
      demo: { depart: 14, op: '+', n: 41 } },
  ],
  'p2-5': [
    { cas: '−1 sur 5',
      texte: 'La céleste seule : on cherche une terrestre à descendre, il n\'y en a pas. −1 = +4 −5 : le pouce monte les 4 terrestres, puis l\'index relève la céleste. Exemple : 5 − 1 = 4.',
      demo: { depart: 5, op: '-', n: 1 } },
  ],
  'p2-6': [
    { cas: '−1 sur 5, sur n\'importe quelle tige',
      texte: 'Exemple : 55 − 11 = 44 : sur chaque tige, le pouce monte les 4 terrestres, puis l\'index relève la céleste.',
      demo: { depart: 55, op: '-', n: 11 } },
  ],
  'p2-7': [
    { cas: 'Les petits amis qui trompent : +1 sur 4, +4 sur 1 à 4, −1 sur 5',
      texte: 'Exemple : 41 + 14 = 55 : sur les dizaines, +1 sur 4 ; sur les unités, +4 sur 1. Puis 55 − 11 = 44 : −1 sur 5, deux fois. Ce sont les cas où l\'œil voit « presque assez de boules » : c\'est le petit ami quand même.',
      demo: { depart: 41, op: '+', n: 14 } },
  ],
  'p3-1': [
    { cas: '+8 sur 2 à 4, +9 sur 1 à 4 : la céleste libre trompe',
      texte: 'Sur 3, la céleste est en haut, libre, et l\'on croit pouvoir faire 5 + 4 sur la tige. Mais 3 + 9 = 12 : ça ne tient pas sur une tige. La question n\'est pas « reste-t-il des boules libres ? » mais « le chiffre plus ce que j\'ajoute dépasse-t-il 9 ? ». Exemple : 3 + 9 = 12 : l\'index descend 1 terrestre (−1), puis le pouce monte 1 terrestre sur les dizaines (+10).',
      demo: { depart: 3, op: '+', n: 9 } },
  ],
  'p3-2': [
    { cas: '+6 sur 4, +7 sur 3 ou 4 : la céleste libre trompe',
      texte: 'Même piège : la céleste est libre, mais 4 + 6 = 10. Exemple : 4 + 6 = 10 : l\'index descend les 4 terrestres (−4), puis +1 sur les dizaines. La tige des unités finit vide.',
      demo: { depart: 4, op: '+', n: 6 } },
  ],
  'p3-3': [
    { cas: '+5 sur 5 à 9',
      texte: 'La céleste est déjà en bas : +5 ne peut pas se faire en l\'abaissant. 5 = 10 − 5 : l\'index la relève, puis +1 sur les dizaines. Exemple : 7 + 5 = 12.',
      demo: { depart: 7, op: '+', n: 5 } },
    { cas: '+1 sur 9',
      texte: 'Tout est posé : 9 + 1 = 10. 1 = 10 − 9 : l\'index relève la céleste et descend les 4 terrestres d\'un même geste, puis +1 sur les dizaines.',
      demo: { depart: 9, op: '+', n: 1 } },
  ],
  'p3-4': [
    { cas: 'Les mêmes pièges sur 2 et 3 chiffres',
      texte: '+5 sur 5 à 9, +1 sur 9, +6 à +9 sur une tige sous 5 : sur chaque tige, la même question avant de bouger. Exemple : 24 + 18 = 42 : sur les dizaines, +1 direct ; sur les unités, +8 sur 4 (la céleste est libre, mais 4 + 8 = 12) : −2, puis la retenue sur les dizaines.',
      demo: { depart: 24, op: '+', n: 18 } },
  ],
  'p4-1': [
    { cas: '−8 sur 5 à 7, −9 sur 5 à 8 : la céleste posée trompe',
      texte: 'Sur 17, retirer 8 : la céleste est posée, on a l\'impression qu\'il y a « de quoi ». Mais 7 − 8 est impossible : c\'est le grand ami. La question : le chiffre est-il plus petit que ce que je retire ? Exemple : 17 − 8 = 9 : l\'index retire 1 dizaine (−10), puis le pouce monte 2 terrestres (+2).',
      demo: { depart: 17, op: '-', n: 8 } },
  ],
  'p4-2': [
    { cas: '−6 sur 5, −7 sur 5 ou 6 : la céleste posée trompe',
      texte: 'Exemple : 15 − 6 = 9 : 5 − 6 est impossible, même avec la céleste posée. L\'index retire 1 dizaine (−10), puis le pouce monte les 4 terrestres (+4).',
      demo: { depart: 15, op: '-', n: 6 } },
  ],
  'p4-3': [
    { cas: '−5 sur 0 à 4',
      texte: 'La céleste est en haut : on ne peut pas la relever. −5 = −10 + 5. Exemple : 13 − 5 = 8 : −1 sur les dizaines, puis l\'index abaisse la céleste.',
      demo: { depart: 13, op: '-', n: 5 } },
    { cas: '−1 sur 0',
      texte: 'Une tige vide : rien à retirer. −1 = −10 + 9 : −1 sur les dizaines, puis la pincée de 9 (la céleste et les 4 terrestres). Exemple : 10 − 1 = 9.',
      demo: { depart: 10, op: '-', n: 1 } },
  ],
  'p4-4': [
    { cas: 'Les mêmes pièges sur 2 chiffres',
      texte: '−5 sur 0 à 4, −1 sur 0, −6 à −9 sur une tige de 5 à 8. Exemple : 85 − 26 = 59 : sur les dizaines, −2 direct (8 → 6) ; sur les unités, −6 sur 5 (la céleste est posée, mais 5 − 6 est impossible) : −1 sur les dizaines, puis +4.',
      demo: { depart: 85, op: '-', n: 26 } },
  ],
  'p4-5': [
    { cas: 'En addition : la céleste libre trompe',
      texte: '+5 sur 5 à 9, +1 sur 9, et +6 à +9 sur une tige sous 5. Exemple : 264 + 158 = 422 : centaines, +1 direct ; dizaines, +5 sur 6 (relever la céleste, retenue) ; unités, +8 sur 4 (−2, retenue).',
      demo: { depart: 264, op: '+', n: 158 } },
    { cas: 'En soustraction, le miroir : la céleste posée trompe',
      texte: '−5 sur 0 à 4, −1 sur 0, et −6 à −9 sur une tige de 5 à 8. Exemple : 832 − 158 = 674 : centaines, −1 direct ; dizaines, −5 sur 3 (emprunt, puis la céleste) ; unités, −8 sur 2 (emprunt, puis +2).',
      demo: { depart: 832, op: '-', n: 158 } },
  ],
  'p5-1': [
    { cas: '+8 sur 6 (et ses voisins)',
      texte: 'La tige montre 6 : la céleste et UNE terrestre. Ajouter 8, c\'est retirer 2 et ajouter 10. Mais une seule terrestre est posée : on ne peut pas en descendre 2, et l\'on finit souvent à 13 ou 15. Le −2 passe par le petit ami : +3 −5. Exemple : 6 + 8 = 14 : le pouce monte 3 terrestres (+3), l\'index relève la céleste (−5), puis le pouce monte 1 terrestre sur les dizaines (+10). Même cas : +6 sur 5 à 8, +7 sur 5 à 7, +8 sur 5 ou 6, +9 sur 5.',
      demo: { depart: 6, op: '+', n: 8 } },
  ],
  'p5-2': [
    { cas: '−9 sur 4 (et ses voisins)',
      texte: 'On emprunte 1 dizaine, puis il faut ajouter 1 sur un 4 : les 4 terrestres sont posées, c\'est le petit ami (+5 −4). Exemple : 14 − 9 = 5 : −1 sur les dizaines, l\'index abaisse la céleste et descend les 4 terrestres. Même cas : −6 sur 1 à 4, −7 sur 2 à 4, −8 sur 3 ou 4, −9 sur 4.',
      demo: { depart: 14, op: '-', n: 9 } },
  ],
  'p5-3': [
    { cas: 'Deux combinés dans la même ligne',
      texte: 'Exemple : 65 + 77 = 142 : sur les dizaines, +7 sur 6 (−3 par le petit ami, puis la retenue sur les centaines) ; sur les unités, +7 sur 5 (pareil, et la retenue sur les dizaines).',
      demo: { depart: 65, op: '+', n: 77 } },
  ],
  'p5-4': [
    { cas: 'La retenue qui tombe sur un 9',
      texte: 'Exemple : 93 + 8 = 101 : sur les unités, −2 (il reste 1) ; la retenue tombe sur le 9 des dizaines : 9 + 1 ne tient pas, c\'est un grand ami : le 9 devient 0 et la retenue passe aux centaines. Avec deux 9 de suite : 995 + 7 = 1 002.',
      demo: { depart: 93, op: '+', n: 8 } },
    { cas: 'L\'emprunt qui tombe sur un 0',
      texte: 'Exemple : 102 − 4 = 98 : l\'emprunt se prend sur les dizaines, qui valent 0 : −1 sur 0, grand ami : on emprunte aux centaines (1 → 0) et le 0 devient 9 ; puis +6 sur les unités (2 → 8). Avec deux 0 de suite : 1 003 − 5 = 998.',
      demo: { depart: 102, op: '-', n: 4 } },
    { cas: 'La retenue sur un 4, l\'emprunt sur un 5',
      texte: 'La retenue est un +1 comme un autre : sur un 4, c\'est un petit ami (+5 −4). Exemple : 46 + 7 = 53 : sur les unités, +7 sur 6 (combiné) ; la retenue sur le 4 : l\'index abaisse la céleste et descend les 4 terrestres. En miroir, l\'emprunt sur un 5 : 53 − 7 = 46.',
      demo: { depart: 46, op: '+', n: 7 } },
  ],
  'p5-5': [
    { cas: 'Deux pièges dans la même ligne',
      texte: 'Exemple : 45 + 6 = 51 : sur les unités, +6 sur 5 (combiné : −4 par +1 −5, puis la retenue) ; la retenue tombe sur le 4 : petit ami. De même 45 + 7, 45 + 8, 45 + 9.',
      demo: { depart: 45, op: '+', n: 6 } },
    { cas: 'Et en soustraction',
      texte: 'Exemple : 51 − 6 = 45 : sur les unités, −6 sur 1, combiné : l\'emprunt d\'abord, et il tombe sur le 5 : −1 sur 5, petit ami ; puis +4 sur 1, petit ami aussi. De même 52 − 7, 53 − 8, 54 − 9.',
      demo: { depart: 51, op: '-', n: 6 } },
    { cas: 'Le réflexe, avant chaque tige',
      texte: 'Le chiffre plus (ou moins) ce que j\'ajoute tient-il entre 0 et 9 ? Non : grand ami. Oui, mais les boules manquent : petit ami. Les deux à la fois : combiné. Et la retenue (ou l\'emprunt) se traite de la même façon sur la tige de gauche.' },
  ],
};
