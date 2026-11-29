import type { Disponibilite, EntreeCarnet } from "../types";
import { dispoChezMoi } from "./plateformes";

export interface FiltresTirage {
  /** Durée maximale en minutes, ou null pour toutes */
  dureeMax: number | null;
  genreId: number | null;
  /** Seulement les films inclus dans un de mes abonnements */
  dispo: boolean;
}

export const FILTRES_TIRAGE_PAR_DEFAUT: FiltresTirage = { dureeMax: null, genreId: null, dispo: false };

export const DUREES_TIRAGE: readonly { minutes: number; libelle: string }[] = [
  { minutes: 90, libelle: "1 h 30 max" },
  { minutes: 120, libelle: "2 h max" },
  { minutes: 150, libelle: "2 h 30 max" },
];

/**
 * Films « Ça me tente » qui passent les filtres. Une durée ou des offres inconnues écartent le film
 * dès que le filtre correspondant est actif.
 */
export function candidatsTirage(
  entrees: EntreeCarnet[],
  f: FiltresTirage,
  dispos: Map<number, Disponibilite>,
  mes: Set<number>,
): EntreeCarnet[] {
  return entrees.filter((e) => {
    if (e.statut !== "envie") return false;
    if (f.genreId !== null && !e.film.genreIds.includes(f.genreId)) return false;
    const d = dispos.get(e.filmId);
    if (f.dureeMax !== null && (d?.dureeMin === undefined || d.dureeMin > f.dureeMax)) return false;
    if (f.dispo && dispoChezMoi(d, mes) !== true) return false;
    return true;
  });
}

/**
 * Un film au hasard parmi les candidats, en évitant le précédent s'il y a un autre choix.
 * `hasard` renvoie un nombre dans [0, 1[ (injecté dans les tests).
 */
export function tirer<T extends { filmId: number }>(
  candidats: T[],
  precedent?: number,
  hasard: () => number = Math.random,
): T | undefined {
  const pool = candidats.length > 1 ? candidats.filter((c) => c.filmId !== precedent) : candidats;
  if (pool.length === 0) return undefined;
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor(hasard() * pool.length)));
  return pool[i];
}
