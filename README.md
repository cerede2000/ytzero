# sabr-test

Banc d'essai : collez un lien YouTube dans une page web, la vidéo est lue par le moteur SABR de TypeType.
Un seul conteneur (moteur Go, TypeType-Token et son Chromium), sans PostgreSQL ni Redis/Dragonfly.

## Démarrer et arrêter

```sh
docker compose up -d --build     # puis http://localhost:8099
docker compose logs -f
docker compose down
```

Autre port : `SABR_TEST_PORT=9000 docker compose up -d`.
Les sources amont sont téléchargées depuis GitHub à la construction.

## Révisions épinglées

| Composant | Révision |
|---|---|
| TypeType-Server | `9bbe9f1efaed4013a732baefb64572082bc618af` |
| TypeType-Player | `5247c8dda4ae8b0a4e6a3b24fc92827c724ecf44` |
| TypeType-Token | `1ca1c18b7e06c7e834e4e93bfab64941e91181c5` |

## Limites

- Aucun compte ni authentification : à ne pas exposer sur Internet.
- Aucune connexion YouTube : les vidéos qui l'exigent (âge, membres) sont refusées.
- Pas de préchargement, de sous-titres ni de mise en cache persistante ; le cache média est limité à 256 Mio.
- YouTube peut refuser ou ralentir l'adresse IP de la machine.

## Licences

Moteur (`engine/`, adapté de TypeType-Server) : AGPL-3.0. Lecteur et service de jeton : MIT.

## Constat du 1er janvier 2027

YouTube juge chaque session anonyme à sa création, et le verdict la suit. Même échantillon de 10 vidéos publiques, demandées vers le milieu :

- première session : 1 vidéo servie, 9 refusées (`attestation required`), seule la première minute environ étant lisible ;
- session suivante, après une reconstruction et un redémarrage du conteneur : 10 servies sur 10.

TypeType-Server masque ces refus en créant des identités anonymes jusqu'à ce que YouTube en accepte une (`internal/api/session_acceptance.go`). Ce mécanisme n'est pas repris ici : il revient à contourner le contrôle anti-robot de YouTube. Le service affiche le refus.

Tests approfondis du même jour : sur 5 sessions anonymes successives, 1 acceptée et 4 refusées (l'une jugée sur une seule vidéo). Une session dure environ 12 h, puis est remplacée : le verdict peut donc changer sans redémarrage.

## Tests

`tests/` pilote la page dans Microsoft Edge (Playwright pris dans un projet voisin, voir `PW_FROM`) : `4k.mjs`, `full.mjs`, `types.mjs`, `stress.mjs`, `load.mjs`, `multi.mjs`, `crash.mjs`. Ils demandent une session acceptée par YouTube, sauf `crash.mjs`. `crash.mjs` tue un processus du conteneur ; avec `bun`, la session YouTube change.
