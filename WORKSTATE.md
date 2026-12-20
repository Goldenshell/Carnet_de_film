# État du travail

_Mis à jour le 2026-12-20._

## Tâche
Résumés des films : repli sur le résumé anglais de TMDB quand il n'y a pas de version française, avec une mention « Résumé en anglais ».

## Étape
Terminée, commitée et poussée sur main.

## Critères validés
- Un film sans résumé français affiche le résumé anglais de TMDB (cartes, fenêtre de détail, Trier).
- La mention « Résumé en anglais » n'apparaît que sous ces résumés.
- La mention reste après « Ça me tente » + rechargement (Mon carnet) et à l'export/import.
- Ouvrir la fiche d'un film du carnet n'efface plus son résumé, son affiche, son année ni son titre original si TMDB ne les renvoie pas.
- Typecheck OK, 149 tests OK, relecture `perso:audit` : OK.

## Décisions
- Champ `resumeEnAnglais?: true` dans `FilmResume` (aussi dans SPEC.md), gardé dans la fiche enregistrée au carnet.
- Repli dans `src/api/tmdb.ts` (`avecResumesAnglais`) : cache en mémoire, délai max de 4 s, jamais en mode démo.
- Logique pure dans `src/logic/resumes.ts` (`idsSansResume`, `completerResumes`, `fusionnerDetails`).
- Les films déjà au carnet sans résumé gardent leur fiche telle quelle.

## Prochaine action
- Aucune. `.claude/launch.json` (config locale du serveur de dev) reste hors du dépôt.
