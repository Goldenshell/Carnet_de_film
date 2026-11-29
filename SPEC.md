# Carnet de films — Cahier des charges (V1 + V2)

## Objectif
Application web personnelle pour suivre ses films. Chaque film est une fiche avec trois statuts :
**✅ Déjà vu** (avec note sur 5) · **💛 Ça me tente** · **🚫 Pas pour moi**.
Les statuts servent aussi de base au futur moteur de recommandation (V3).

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
   - Source au choix, comme dans Découvrir : une sélection ou un genre (Populaires par défaut). Aucune pondération par les goûts : c'est la V3.
   - Les pages suivantes se chargent toutes seules quand il reste peu de films. Si une page ne contient que des films déjà triés, on passe à la suivante (au plus 5 de suite). En fin de source, un message invite à choisir une autre liste.
   - Le dernier film trié reste affiché sous la carte avec « Annuler », qui remet l'entrée exactement comme avant et refait de ce film la carte courante. S'il a été marqué « Déjà vu », on peut le noter sans bloquer la carte suivante.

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
Le passage de la version 1 à la version 2 de la base conserve toutes les entrées du carnet (testé). L'export JSON ne contient que le carnet.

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

## Hors périmètre (pour plus tard)
- V3 : moteur de recommandation (profil de goûts pondéré genres/mots-clés/réalisateurs, explication « parce que tu as aimé… »)
- V4 : où voir le film en France, statistiques, tirage au sort, PWA installable, synchronisation multi-appareils
