import { useEffect, useReducer, useRef } from "react";
import { caracteristiquesFilm } from "../api/tmdb";
import { enregistrerCaracteristiques } from "../db";
import { filmsAAnalyser } from "../logic/gouts";
import type { Caracteristiques, EntreeCarnet } from "../types";

/** Films du carnet analysés au plus (mots-clés, réalisateurs) par visite de l'onglet, et en parallèle. */
const ANALYSE_MAX = 60;
const ANALYSE_PARALLELE = 3;

/**
 * V3 : récupère en arrière-plan mots-clés et réalisateurs des films du carnet qui n'en ont pas encore,
 * tant que `actif` est vrai. Renvoie le nombre de films qu'il reste à analyser (0 si inactif).
 *
 * `caracs` vaut undefined tant que le cache n'est pas lu : l'analyse attend, pour ne pas refaire
 * des films déjà en cache.
 */
export function useAnalyseCaracteristiques(
  actif: boolean,
  entrees: EntreeCarnet[],
  caracs: Map<number, Caracteristiques> | undefined,
): number {
  // Lues par les tâches en cours, qui doivent voir l'état courant.
  const entreesRef = useRef(entrees);
  entreesRef.current = entrees;
  const caracsRef = useRef(caracs);
  caracsRef.current = caracs;

  const ctrlRef = useRef<AbortController | null>(null);
  const enCours = useRef(new Set<number>());
  const echecs = useRef(new Set<number>());
  // Films déjà enregistrés pendant cette visite (le cache lu par useLiveQuery peut avoir un temps de retard).
  const faits = useRef(new Set<number>());
  const nbAnalysesRef = useRef(0);
  // Les compteurs vivent dans des refs : on force juste un rendu quand l'un d'eux bouge.
  const [, rafraichir] = useReducer((n: number) => n + 1, 0);
  const caracsChargees = caracs !== undefined;
  const aAnalyser = (max: number) =>
    filmsAAnalyser(
      entreesRef.current,
      new Set([...(caracsRef.current?.keys() ?? []), ...faits.current, ...echecs.current, ...enCours.current]),
      max,
    );

  // Déclaré avant l'effet de travail, qui lit le contrôleur posé ici.
  useEffect(() => {
    if (!actif) return;
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    return () => {
      ctrl.abort();
      ctrlRef.current = null;
      enCours.current.clear();
    };
  }, [actif]);

  useEffect(() => {
    const ctrl = ctrlRef.current;
    if (!actif || !caracsChargees || !ctrl) return;
    const travailler = async () => {
      while (!ctrl.signal.aborted && nbAnalysesRef.current < ANALYSE_MAX) {
        const [film] = aAnalyser(1);
        if (!film) return;
        enCours.current.add(film.id);
        nbAnalysesRef.current += 1;
        try {
          const c = await caracteristiquesFilm(film.id, ctrl.signal);
          if (ctrl.signal.aborted) return;
          await enregistrerCaracteristiques(c);
          faits.current.add(c.filmId);
        } catch {
          if (!ctrl.signal.aborted) echecs.current.add(film.id);
        } finally {
          // Interrompu (changement de source, démontage) : l'essai ne compte pas, le film sera repris.
          if (ctrl.signal.aborted) nbAnalysesRef.current -= 1;
          else enCours.current.delete(film.id);
          rafraichir();
        }
      }
    };
    // Relancé quand le carnet change ; les films déjà en cours ne sont pas repris.
    for (let i = enCours.current.size; i < ANALYSE_PARALLELE; i++) void travailler();
  }, [actif, caracsChargees, entrees]); // eslint-disable-line react-hooks/exhaustive-deps

  return actif && caracsChargees ? aAnalyser(Math.max(0, ANALYSE_MAX - nbAnalysesRef.current)).length + enCours.current.size : 0;
}
