# 🎬 Carnet de films

Un carnet personnel pour suivre tes films : **✅ Déjà vu** (avec une note sur 5), **💛 Ça me tente** ou **🚫 Pas pour moi**.
Les données restent dans ton navigateur (IndexedDB).

- **Découvrir** : recherche et listes TMDB (populaires, mieux notés, par genre…) en défilement infini.
- **Trier** : un film à la fois, à classer en ✅ / 💛 / 🚫 ou à passer, au clic ou au clavier (1, 2, 3, 0), avec « Annuler » sur le dernier choix.
- **✨ Pour toi** (dans Trier) : des suggestions tirées de tes goûts (genres, réalisateurs, mots-clés des films que tu as aimés), chacune expliquée : « Parce que tu as aimé… ».
- **Mon carnet** : filtres, tri, notes, export et import JSON. L'import **fusionne** : pour passer d'un appareil à l'autre, exporte sur l'un et importe sur l'autre ; pour chaque film, la version la plus récente l'emporte, retraits compris.
- **Statistiques** : compteurs, notes, genres les plus vus, films vus par décennie, réalisateurs les plus vus.
- Au premier lancement, un écran « Coche les films que tu connais » remplit le carnet en quelques clics (on peut le refaire depuis l'onglet Trier).

Le cahier des charges complet est dans [`SPEC.md`](SPEC.md).

## Démarrer

```bash
npm install
npm run dev
```

Sous Windows, le plus simple est de **double-cliquer sur `lancer.cmd`**. Le script installe les dépendances si besoin, arrête un ancien serveur de ce projet resté ouvert (ce qui évite l'erreur « Found another Vite dev process »), puis démarre l'appli et ouvre le navigateur. Ctrl+C ou la fermeture de la fenêtre l'arrêtent, et on peut le relancer aussitôt.

| Commande | Rôle |
|---|---|
| `lancer.cmd` | Démarre (ou redémarre) l'appli et ouvre le navigateur |
| `lancer.cmd -SansNavigateur` | Pareil, sans ouvrir le navigateur |
| `lancer.cmd -Arreter` | Arrête seulement le serveur de ce projet |

Le script ne change aucun réglage de Windows : la politique d'exécution n'est contournée que pour lui.

Sans configuration, l'appli démarre en **mode démo**, avec 8 films d'exemple et un bandeau « Mode démo » sous l'en-tête.

### Brancher TMDB (tout le catalogue)

1. Crée un compte gratuit sur [themoviedb.org](https://www.themoviedb.org/), puis va dans *Paramètres → API* et demande une clé « Developer » (usage non commercial).
2. Copie le **« API Read Access Token »**, le jeton long, pas la clé courte.
3. Copie `.env.example` (le modèle fourni) en `.env.local`, puis colle le jeton après `TMDB_TOKEN=` :
   ```powershell
   Copy-Item .env.example .env.local
   ```
   ```
   TMDB_TOKEN=eyJhbGciOi...
   ```
   `.env.local` est ignoré par Git : le jeton n'est jamais commité.
4. Relance l'appli (double-clic sur `lancer.cmd`, ou `npm run dev`). Le message « mode démo » ne doit plus apparaître.

Le jeton n'est **jamais envoyé au navigateur**. En développement, le serveur Vite le lit et l'ajoute lui-même aux requêtes vers TMDB (proxy `/tmdb`).

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm test` | Tests Vitest (logique, base de données, conversion TMDB) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run build` | Build de production dans `dist/` |

## Déploiement

L'appli est un site statique (`dist/`), à héberger par exemple sur Cloudflare Pages, Netlify ou GitHub Pages.
En production, le jeton passe par un petit **Cloudflare Worker** (dossier `worker/`) :

```bash
cd worker
npx wrangler login
npx wrangler secret put TMDB_TOKEN     # colle ton jeton
# Dans wrangler.toml, mets l'URL de ton site dans ALLOWED_ORIGIN
npx wrangler deploy
```

Puis, au moment du build du site, définis `VITE_TMDB_PROXY=https://carnet-films-proxy.<ton-sous-domaine>.workers.dev`.

## Structure

```
src/
  types.ts            Modèle de données
  api/tmdb.ts         Appels TMDB et conversion en FilmResume
  api/demo.ts         Films du mode démo
  api/genres.ts       Liste des genres par défaut
  db.ts               Base IndexedDB (Dexie) : statuts, notes, retraits, export/import (fusion), cache des goûts
  logic/carnet.ts     Fonctions pures : filtrer, trier, basculer, lire et fusionner une sauvegarde
  logic/decouverte.ts Fonctions pures : listes à parcourir, pagination, fusion sans doublons, genres triés
  logic/tri.ts        Fonctions pures : écran de démarrage, file de suggestions, raccourcis clavier
  logic/gouts.ts      Fonctions pures : profil de goûts, pistes « Pour toi », classement, explications
  logic/stats.ts      Fonctions pures : statistiques du carnet
  logic/erreurs.ts    Fonction pure : reconnaître une requête annulée
  hooks/              Hooks React de Trier : analyse des goûts en arrière-plan, raccourcis clavier
  components/         Interface (découvrir, trier, démarrage, carnet, statistiques, fiches, modales)
worker/               Proxy Cloudflare pour la production
```

## Crédits

This product uses the TMDB API but is not endorsed or certified by TMDB.
La fenêtre « À propos » affiche le logo officiel TMDB (`public/tmdb-logo.svg`, variante « Alt short (blue) » de [la page des logos TMDB](https://www.themoviedb.org/about/logos-attribution)), comme l'exigent les conditions d'utilisation de l'API.

## Prochaines étapes

- **V5** : où voir le film en France, tirage au sort, appli installable (PWA), synchronisation automatique entre appareils (avec serveur).
