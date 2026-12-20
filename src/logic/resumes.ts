import type { FilmResume } from "../types";

/**
 * Films dont il faut chercher le résumé dans une autre langue : sans résumé,
 * venant de TMDB (id positif) et pas déjà cherchés. Sans doublons, dans l'ordre.
 */
export function idsSansResume(films: readonly FilmResume[], dejaCherches: ReadonlySet<number> = new Set()): number[] {
  const ids = films.filter((f) => !f.resume && f.id > 0 && !dejaCherches.has(f.id)).map((f) => f.id);
  return [...new Set(ids)];
}

/**
 * Combine un film déjà connu (souvent la fiche du carnet) et ses détails frais de TMDB.
 * Les valeurs définies des détails l'emportent ; un champ absent chez TMDB (affiche, résumé…)
 * n'efface pas celui de la fiche. La marque de langue suit le résumé retenu.
 */
export function fusionnerDetails<T extends FilmResume>(film: FilmResume, details: T | undefined): FilmResume | T {
  if (!details) return film;
  const definis = Object.fromEntries(Object.entries(details).filter(([, v]) => v !== undefined)) as Partial<T>;
  return {
    ...film,
    ...definis,
    resumeEnAnglais: details.resume ? details.resumeEnAnglais : film.resumeEnAnglais,
  };
}

/**
 * Ajoute les résumés de repli (anglais) aux films qui n'en ont pas, en les marquant `resumeEnAnglais`.
 * Ne remplace jamais un résumé existant.
 */
export function completerResumes<T extends FilmResume>(films: readonly T[], resumes: ReadonlyMap<number, string>): T[] {
  return films.map((f) => {
    const repli = resumes.get(f.id)?.trim();
    return !f.resume && repli ? { ...f, resume: repli, resumeEnAnglais: true } : f;
  });
}
