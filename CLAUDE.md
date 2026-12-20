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
- Au début d'une tâche, lis `WORKSTATE.md` (et `TASK.md`) à la racine s'ils existent.
- Pour un bug, reproduis-le avant de modifier le code, et écris le critère de « terminé » comme un comportement observable.
- Utilise l'agent `perso:recherche` pour chercher dans le repo.
- Avant de dire qu'une tâche est finie, suis le skill `perso:verifier-avant-fin` (relecture par l'agent `perso:audit`, avec la liste des fichiers modifiés).
- Pour une tâche qui touche plus de 2-3 fichiers ou dont l'approche n'est pas claire, propose de passer en mode plan (Opus) avant de coder.
- Si une même erreur revient deux fois, arrête-toi et expose le blocage (critère qui échoue, pistes écartées) au lieu de réessayer au hasard.
- N'utilise jamais Fable ni une variante 1M de contexte.
- Ne commit et ne push jamais sans demande explicite.
- `SPEC.md` fait foi ; interface en français.
- Le jeton TMDB ne doit jamais arriver dans le navigateur (pas de préfixe `VITE_`).
- Logique métier en fonctions pures dans `src/logic/`, avec tests.
