# Partition vers MIDI

Application web locale : on importe une photo, un scan ou un PDF de partition imprimée, on l'écoute
dans le navigateur, puis on télécharge le `.mid` (et le `.musicxml` pour corriger dans MuseScore).

Ce dossier est indépendant de l'application Soroban du reste du dépôt.

## Version Windows, sans installation

Télécharger
[`Partition-MIDI.exe`](https://github.com/maximeroger72mr-dot/SorobanDojo/releases/download/partition-midi/Partition-MIDI.exe)
et double-cliquer dessus. Une fenêtre noire s'ouvre, puis l'application apparaît dans le navigateur ;
fermer la fenêtre noire pour quitter. Au premier lancement, Windows peut afficher « Windows a protégé
votre ordinateur » : *Informations complémentaires*, puis *Exécuter quand même* (le programme n'est
pas signé). Aucune image n'est envoyée sur Internet.

Le fichier est construit et essayé par `.github/workflows/partition-midi.yml`.

## Lancer l'application avec Docker

Il faut [Docker Desktop](https://www.docker.com/products/docker-desktop/) (ou Docker Engine avec
Compose), environ 3 Go de disque et 4 Go de mémoire.

1. Ouvrir un terminal dans ce dossier :

   ```bash
   cd partition-midi
   ```

2. Construire et démarrer (plusieurs minutes la première fois : 110 Mo de modèles à télécharger) :

   ```bash
   docker compose up --build -d
   ```

3. Ouvrir <http://localhost:8080>.

Arrêter :

```bash
docker compose down
```

Suivre les journaux en cas de problème :

```bash
docker compose logs -f backend
```

### Depuis un téléphone du même réseau

L'application n'écoute par défaut que sur l'ordinateur. Pour l'ouvrir au réseau local, puis aller
sur `http://<adresse IP de l'ordinateur>:8080` avec le téléphone :

```bash
BIND=0.0.0.0 docker compose up -d
```

Il n'y a pas de comptes : ne l'exposez pas telle quelle sur Internet.

## Arborescence

```
partition-midi/
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt          dépendances du serveur et d'oemer
│   ├── requirements-omr.txt      oemer, installé avec --no-deps
│   ├── requirements-dev.txt      tests
│   ├── desktop.py, desktop.spec  version Windows autonome
│   ├── scripts/                  modèles, essai de la version Windows
│   ├── app/
│   │   ├── main.py               API HTTP
│   │   ├── jobs.py               file d'attente, suivi, annulation, nettoyage
│   │   ├── config.py             réglages (variables d'environnement)
│   │   ├── errors.py             messages d'erreur destinés à l'utilisateur
│   │   └── services/
│   │       ├── converter.py      service de conversion : enchaîne les étapes
│   │       ├── imaging.py        lecture des fichiers, prétraitement OpenCV, contrôle qualité
│   │       ├── omr.py            lance le moteur, progression, délai maximal
│   │       ├── omr_worker.py     processus séparé qui exécute oemer
│   │       └── score.py          recalage des mesures, MusicXML final, MIDI
│   └── tests/
└── frontend/
    ├── Dockerfile, nginx.conf    site statique et relais vers /api
    └── src/
        ├── App.tsx               enchaînement des écrans
        ├── components/           import, retouche, progression, lecteur, piano roll
        └── lib/                  API, retouches d'image, lecture Tone.js
```

## Fonctionnement

1. **Navigateur** : rotation, recadrage, contraste. Les PDF sont convertis en images sur place.
2. **OpenCV** : perspective, éclairage, redressement, débruitage. Une image floue, couchée, trop
   petite ou sans portée est refusée tout de suite, avec un conseil.
3. **oemer** : reconnaissance, MusicXML brut (environ une minute par page sur 4 cœurs, sans carte
   graphique).
4. **music21 et mido** : reconstruction des mesures, MusicXML propre, MIDI.

Quatre choix qui ne vont pas de soi :

- **Le moteur reçoit des niveaux de gris, pas l'image binarisée.** Celle-ci sert à trouver
  l'inclinaison et les portées. Envoyée au moteur, elle fait tomber les notes bien placées de 100 %
  à moins de 10 % sur la partition de référence.
- **Les mesures sont recalées.** oemer ne lit pas le chiffrage, et un seul silence mal lu décale tout
  le reste du morceau. Le chiffrage est donc déduit (ou imposé dans l'interface) et chaque mesure
  ramenée à sa longueur. Sur la même partition, cela fait passer les notes bien placées de 33 % à
  100 %.
- **Les pages sont mises à l'échelle d'après l'écart entre les lignes de portée**, et non d'après leur
  surface comme le fait oemer : sinon, recadrer une image dégrade la lecture.
- **Des versions sont figées** (`onnxruntime`, `scikit-learn`, Python 3.11) : les versions récentes
  d'onnxruntime refusent le modèle d'oemer.

## Limites

- Partitions **imprimées** seulement, avec une ou deux portées par système (mélodie ou piano).
- oemer ne lit que les clés de sol et de fa, et ne reconnaît pas les triolets, les nuances, les
  reprises ni les liaisons. Une partition dense donnera des erreurs à corriger dans MuseScore.
- Les pourcentages ci-dessus viennent de partitions simples et de photos simulées. Ils ne prédisent
  pas la précision sur une vraie photo.
- Le chiffrage déduit ne distingue pas 3/4 de 6/8 : choisissez-le avant la conversion si besoin.
- Les conversions sont en mémoire : redémarrer le serveur les efface. Sinon, elles sont supprimées
  après 6 heures, au dépôt suivant.

## API

| Requête | Effet |
|---|---|
| `POST /api/conversions` | dépose `files` (plusieurs possibles) ; options `title`, `bpm`, `time_signature`, `black_and_white` ; répond `202` avec un identifiant |
| `GET /api/conversions/{id}` | état, étape, progression, erreur ou résultat |
| `DELETE /api/conversions/{id}` | annule |
| `GET /api/conversions/{id}/score.mid?bpm=90` | MIDI au tempo voulu |
| `GET /api/conversions/{id}/score.musicxml` | MusicXML |
| `GET /api/conversions/{id}/pages/{n}.png` | page nettoyée |

Réglages du backend : `OMR_TIMEOUT_S` et `JOB_TTL_S` se passent à `docker compose` ; les autres sont
dans `backend/app/config.py`.

## Développer sans Docker

Backend, avec Python 3.11 :

```bash
cd backend
python3.11 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt && pip install --no-deps -r requirements-omr.txt
python scripts/download_models.py
uvicorn app.main:app --reload
```

Frontend, dans un autre terminal, avec Node 22 :

```bash
cd frontend
npm install
npm run dev
```

Tests (la seconde commande lance le vrai moteur, quelques minutes ; `cairosvg` demande la
bibliothèque système Cairo) :

```bash
cd backend
pytest
pytest -m omr
```

## Licences

oemer est sous licence MIT, music21 sous BSD, Tone.js sous MIT.
