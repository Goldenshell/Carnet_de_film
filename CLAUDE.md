# Carnet de films

## Stack
- TypeScript strict, React 19 + Vite 8, Dexie (IndexedDB), Vitest + fake-indexeddb
- Proxy TMDB : Vite en dev, Cloudflare Worker (`worker/`) en prod

## Commandes
- Installer : `npm install`
- Tests : `npm test`
- Typecheck : `npm run typecheck`
- Build : `npm run build`
- Lancer : `npm run dev` (mode démo sans `TMDB_TOKEN`)
- Lint : aucun configuré

## Règles
- Utilise l'agent `perso:recherche` pour chercher dans le repo.
- Avant de dire qu'une tâche est finie, suis le skill `perso:verifier-avant-fin` (relecture par l'agent `perso:audit`, avec la liste des fichiers modifiés).
- Consulte l'advisor avant de valider un plan, quand une même erreur revient deux fois, et avant de déclarer la tâche finie. Pas pour les tâches triviales.
- N'utilise jamais Fable ni une variante 1M de contexte.
- Ne commit et ne push jamais sans demande explicite.
- `SPEC.md` fait foi ; interface en français.
- Le jeton TMDB ne doit jamais arriver dans le navigateur (pas de préfixe `VITE_`).
- Logique métier en fonctions pures dans `src/logic/`, avec tests.
