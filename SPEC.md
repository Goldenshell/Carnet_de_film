# Carnet de films — Cahier des charges (V1 + V2 + V3)

## Objectif
Application web personnelle pour suivre ses films. Chaque film est une fiche avec trois statuts :
**✅ Déjà vu** (avec note sur 5) · **💛 Ça me tente** · **🚫 Pas pour moi**.
Les statuts servent aussi de base au moteur de recommandation (V3).

## Stack imposée
- TypeScript partout (mode `strict`)
- React + Vite
- Stockage local : IndexedDB via **Dexie** (+ `dexie-react-hooks`)
- Tests : **Vitest** (+ `fake-indexeddb` pour tester la couche de données)
- Pas de backend en V1

## Données de films : API TMDB
- API v3 : `https://api.themoviedb.org/3`, authentification par jeton « Read Access Token » (en-tête `Authorization: Bearer …`)
- Langue : `language=fr-FR`, `include_adult=false`
- Points d'accès utiles : `/search/movie`, `/genre/movie/list`, `/movie/{id}`, listes `/movie/popular`, `/movie/top_rated`, `/movie/now_playing`, `/movie/upcoming` (avec `region=FR`), `/discover/movie` (par genre)
- Résultats paginés par 20 ; TMDB refuse les pages au-delà de 500
- Images : `https://image.tmdb.org/t/p/w342{poster_path}`
- **Le jeton ne doit jamais être exposé dans le navigateur** :
  - en dev : proxy Vite `/tmdb/*` → `api.themoviedb.org`, qui ajoute l'en-tête à partir de la variable d'environnement `TMDB_TOKEN` (sans préfixe `VITE_`) lue dans `.env.local`
  - en prod : un Cloudflare Worker dans `worker/` qui fait la même chose (avec cache des réponses)
- **Mode démo** : si `TMDB_TOKEN` est absent, l'appli fonctionne avec un petit jeu de données local (fichier `src/api/demo.ts`), clairement signalé par un bandeau « Mode démo ».
- **Attribution obligatoire** (conditions TMDB, usage non commercial) : section « À propos » avec le logo TMDB et la mention « This product uses the TMDB API but is not endorsed or certified by TMDB. »

## Fonctionnalités V1
1. **Recherche** de films (avec délai de frappe ~300 ms), résultats en grille de fiches
2. **Fiche film** : affiche, titre, année, durée si dispo, genres, résumé, et les trois boutons de statut
3. **Statut** : un clic pose le statut, un second clic sur le même l'enlève. « Déjà vu » affiche une note de 1 à 5 étoiles
4. **Mon carnet** : onglet listant les films enregistrés, filtres par statut et par genre, tri (date d'ajout, titre, note)
5. **Persistance** dans IndexedDB : on stocke le statut, la note, la date de mise à jour **et un instantané** des infos du film (pour que le carnet s'affiche sans réseau)
6. **Export / import JSON** du carnet (sauvegarde)
7. **Listes à parcourir** (onglet Découvrir, quand la recherche est vide) : Populaires, Les mieux notés, À l'affiche, Prochainement, ou un genre (films du genre triés par popularité)
8. **Défilement infini** : la page suivante de la liste ou des résultats de recherche se charge automatiquement en bas de la grille. Un bouton « Afficher plus de films » fait la même chose au clavier et sert à réessayer en cas d'erreur. Pas de doublons dans la grille. L'accès à « À propos » reste dans l'en-tête pour ne pas dépendre du pied de page

## Fonctionnalités V2
9. **Écran de démarrage « Coche les films que tu connais »**
   - Affiché au premier lancement, quand le carnet est vide et que l'écran n'a pas encore été validé ni passé. Un carnet importé ne le déclenche donc pas.
   - Rien ne s'affiche tant que la base n'a pas répondu (pas de clignotement pour un carnet déjà rempli).
   - Une grille de films connus (Les mieux notés puis Populaires, sans doublons), titre toujours visible. Un clic coche ou décoche le film (`aria-pressed`).
   - « Charger d'autres films » ajoute une page.
   - « Ajouter à mon carnet (N) » enregistre les films cochés en **✅ Déjà vu, sans note**. Un film déjà présent dans le carnet garde son statut et sa note.
   - « Passer » ferme l'écran sans rien enregistrer. Dans les deux cas, l'écran ne revient plus tout seul.
   - Il reste accessible depuis l'onglet « Trier » (« Refaire l'écran de démarrage »).
10. **Onglet « Trier » : flux de suggestions**
   - Un film à la fois (affiche, titre, année, genres, résumé) et quatre actions : ✅ Déjà vu, 💛 Ça me tente, 🚫 Pas pour moi, ⏭ Passer.
   - Raccourcis clavier `1`, `2`, `3` et `0`, indiqués sur les boutons. Ils sont ignorés dans un champ, dans une liste déroulante, dans une fenêtre ouverte ou avec une touche de modification.
   - Les films déjà dans le carnet et ceux passés pendant la session ne sont pas proposés. « Passer » ne s'enregistre pas : le film peut revenir à la session suivante.
   - Source au choix, comme dans Découvrir : une sélection ou un genre. Depuis la V3, la source « ✨ Pour toi » s'ajoute et devient celle par défaut quand le carnet a assez de goûts (sinon Populaires).
   - Les pages suivantes se chargent toutes seules quand il reste peu de films. Si une page ne contient que des films déjà triés, on passe à la suivante (au plus 5 de suite). En fin de source, un message invite à choisir une autre liste.
   - Le dernier film trié reste affiché sous la carte avec « Annuler », qui remet l'entrée exactement comme avant et refait de ce film la carte courante. S'il a été marqué « Déjà vu », on peut le noter sans bloquer la carte suivante.

## Fonctionnalités V3
11. **Profil de goûts** (calculé à partir du carnet, jamais saisi)
   - Poids d'un film : ✅ Déjà vu noté 5 → +2, 4 → +1, 3 → 0, 2 → −1, 1 → −2 ; Déjà vu sans note → +0,5 ; 💛 Ça me tente → +1 ; 🚫 Pas pour moi → −1,5. Un film à poids 0 ne compte pas.
   - **Genres** : goût moyen par genre, tiré vers 0 quand peu de films le portent (somme des poids ÷ (nombre de films + 2)). Un genre fréquent mais tiède ne passe pas devant un genre adoré.
   - **Réalisateurs et mots-clés** : somme des poids des films qui les portent. Ils ne servent qu'à partir de **2 films à poids positif**, et seulement si la somme est positive.
   - Mots-clés et réalisateurs viennent de TMDB (`/movie/{id}?append_to_response=keywords,credits`). Ils sont récupérés en arrière-plan pour les films du carnet (les plus parlants d'abord, 60 au plus par visite de l'onglet, 3 à la fois) et gardés en cache dans la base. Un message discret indique l'analyse en cours. Un film en échec est ignoré pour la visite.
   - Les noms de mots-clés TMDB sont en anglais : ils ne sont **jamais affichés**.
12. **Source « ✨ Pour toi » dans l'onglet Trier**
   - Elle est en tête de la liste des sources, et **choisie par défaut quand le carnet compte au moins 3 films à poids positif**. Si le carnet se remplit après l'ouverture de l'onglet (écran de démarrage), on y bascule une fois, tant que l'utilisateur n'a ni changé de source ni trié de film.
   - Les suggestions viennent de **pistes** tirées du profil : recommandations TMDB d'un film aimé ou tentant (les 10 plus forts), films d'un réalisateur, d'un mot-clé (3 plus forts chacun), et genres préférés (3 au plus). Les pistes sont entremêlées : film, réalisateur, film, mot-clé, film, genre, puis on recommence.
   - Chaque chargement interroge les **3 pistes suivantes** (page 1 de chacune). Le profil est relu à chaque chargement : ce qu'on vient de trier et l'analyse en cours comptent pour la suite. Une piste en échec est ignorée ; erreur (avec « Réessayer ») seulement si les 3 échouent.
   - **Classement** au sein d'un lot : 2 × le goût moyen pour les genres du film, plus un bonus par piste qui l'a trouvé (film : 1 + 0,5 × poids du film d'origine, 3 au plus ; réalisateur : 1,5 ; mot-clé : 1 ; genre : 0). Un film trouvé par plusieurs pistes n'apparaît qu'une fois ; un score négatif est écarté. Les lots suivants s'ajoutent à la suite, sans reclasser les films déjà en file.
   - **Explication** affichée sur la carte, d'après la meilleure piste : « Parce que tu as aimé X » ; sinon « Parce que tu aimes les films de N » ; sinon « Proche de X, qui te tente » ; sinon « Dans la même veine que X » (mot-clé, illustré par le film aimé qui le porte) ; sinon « Parce que tu aimes le genre G » ; sinon « Selon tes goûts ». Elle reste attachée au film après « Annuler ».
   - Profil vide : « Pas encore assez de goûts : marque quelques films « Déjà vu » ou « Ça me tente », puis reviens ici. » Pistes épuisées : message qui invite à trier d'autres listes pour affiner les goûts. Dans les deux cas, dès que de nouvelles pistes apparaissent (carnet modifié, analyse en arrière-plan), le chargement reprend tout seul.
   - Le reste du flux (actions, raccourcis, Annuler, films déjà triés écartés) est celui de la V2.
   - Mode démo : mêmes règles, avec mots-clés, réalisateurs et « films similaires » de démo pour les 8 films.

## Modèle de données
```ts
type Statut = "vu" | "envie" | "pas_pour_moi";

interface FilmResume {
  id: number;            // id TMDB
  titre: string;
  titreOriginal?: string;
  annee?: number;
  affiche?: string;      // poster_path
  genreIds: number[];
  resume?: string;
}

interface EntreeCarnet {
  filmId: number;        // clé primaire
  statut: Statut;
  note?: 1 | 2 | 3 | 4 | 5; // seulement si statut === "vu"
  majLe: number;         // timestamp
  film: FilmResume;      // instantané
}

// V2 : table « reglages » (clé → valeur), base Dexie en version 2
interface Reglage {
  cle: string;           // clé primaire, ex. "demarrageFait"
  valeur: unknown;
}
```
```ts
// V3 : table « caracteristiques » (cache, clé filmId), base Dexie en version 3
interface Etiquette { id: number; nom: string }   // mot-clé ou réalisateur TMDB
interface Caracteristiques {
  filmId: number;        // clé primaire
  motsCles: Etiquette[];
  realisateurs: Etiquette[];
  majLe: number;
}
```
Le passage de la version 1 à la version 2, puis de la version 2 à la version 3 de la base, conserve le carnet et les réglages (testé). L'export JSON ne contient que le carnet : le cache se reconstruit tout seul.

## Organisation du code
```
src/
  types.ts
  api/tmdb.ts        # appels via /tmdb, conversion vers FilmResume
  api/demo.ts        # données du mode démo
  db.ts              # Dexie + fonctions setStatut, setNote, retirer, exporter, importer
  logic/carnet.ts    # fonctions pures : filtrer, trier (testées)
  logic/decouverte.ts # fonctions pures : sources de listes, pagination, fusion sans doublons (testées)
  logic/tri.ts       # fonctions pures : entrées du démarrage, file de suggestions, annulation (testées)
  logic/gouts.ts     # fonctions pures V3 : profil de goûts, pistes, classement, explications (testées)
  components/        # FicheFilm, BoutonsStatut, Etoiles, Decouvrir, Carnet, Modales, Demarrage, Trier
  App.tsx, main.tsx, styles.css
worker/              # proxy Cloudflare (prod)
```

## Design
- Interface en français, sobre et soignée, responsive (utilisable sur téléphone)
- Code couleur des statuts : vert (vu), jaune/doré (envie), gris/rouge doux (pas pour moi)
- Accessible : boutons avec `aria-pressed`, contrastes suffisants, navigation clavier

## Critères de fin de V1
- `npm run typecheck`, `npm test` et `npm run build` passent
- Tests sur : filtres/tri (`logic/carnet.ts`), couche Dexie (poser/retirer un statut, note effacée si on quitte « vu »), conversion TMDB → `FilmResume`
- README en français : installation, obtention du jeton TMDB, lancement en dev, mode démo, déploiement du Worker

## Critères de fin de V2
- Mêmes commandes au vert ; tests sur `logic/tri.ts`, sur la migration de la base et sur l'annulation
- Vérifié dans le navigateur en mode démo (flux jusqu'à la fin de la source) et avec le jeton TMDB

## Critères de fin de V3
- Mêmes commandes au vert ; tests sur `logic/gouts.ts` (poids, profil, plan, classement, explications), sur la conversion des mots-clés et réalisateurs TMDB, sur « Pour toi » en mode démo et sur la migration v2 → v3
- Vérifié dans le navigateur en mode démo et avec le jeton TMDB : « Pour toi » par défaut, explications sur les cartes, analyse en arrière-plan

## Hors périmètre (pour plus tard)
- V4 : où voir le film en France, statistiques, tirage au sort, PWA installable, synchronisation multi-appareils
