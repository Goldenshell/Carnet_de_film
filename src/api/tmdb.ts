import type { FilmDetails, FilmResume, Genre } from "../types";
import { FILMS_DEMO, rechercherDemo } from "./demo";
import { GENRES_PAR_DEFAUT } from "./genres";
import { requeteTmdb, type Source } from "../logic/decouverte";

export const MODE_DEMO: boolean = typeof __MODE_DEMO__ !== "undefined" ? __MODE_DEMO__ : true;

/** En dev : proxy Vite « /tmdb ». En prod : URL du Worker Cloudflare. */
const BASE = (import.meta.env?.VITE_TMDB_PROXY || "/tmdb").replace(/\/$/, "");

const IMAGES = "https://image.tmdb.org/t/p";

export function urlAffiche(chemin: string | undefined, taille: "w185" | "w342" | "w500" = "w342") {
  return chemin ? `${IMAGES}/${taille}${chemin}` : undefined;
}

/** Forme brute renvoyée par TMDB (champs utilisés seulement). */
export interface TmdbFilm {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  overview?: string;
  runtime?: number | null;
}

export function versFilm(f: TmdbFilm): FilmDetails {
  const annee = f.release_date ? Number.parseInt(f.release_date.slice(0, 4), 10) : NaN;
  return {
    id: f.id,
    titre: f.title,
    titreOriginal: f.original_title && f.original_title !== f.title ? f.original_title : undefined,
    annee: Number.isFinite(annee) ? annee : undefined,
    affiche: f.poster_path ?? undefined,
    genreIds: f.genre_ids ?? f.genres?.map((g) => g.id) ?? [],
    resume: f.overview?.trim() || undefined,
    dureeMin: f.runtime || undefined,
  };
}

export class ErreurTmdb extends Error {}

async function appel<T>(chemin: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams({ language: "fr-FR", ...params });
  const rep = await fetch(`${BASE}/3${chemin}?${qs}`, { signal });
  if (!rep.ok) {
    throw new ErreurTmdb(
      rep.status === 401
        ? "Jeton TMDB refusé : vérifie TMDB_TOKEN dans .env.local."
        : `Erreur TMDB (${rep.status}).`,
    );
  }
  return (await rep.json()) as T;
}

export interface PageFilms {
  films: FilmResume[];
  page: number;
  totalPages: number;
}

/** Une page (20 films) d'une liste, d'un genre ou d'une recherche. En mode démo : une seule page. */
export async function chargerPage(source: Source, page: number, signal?: AbortSignal): Promise<PageFilms> {
  if (MODE_DEMO) {
    const films =
      source.type === "recherche"
        ? rechercherDemo(source.requete)
        : source.type === "genre"
          ? FILMS_DEMO.filter((f) => f.genreIds.includes(source.genreId))
          : FILMS_DEMO;
    return { films, page: 1, totalPages: 1 };
  }
  if (source.type === "recherche" && !source.requete.trim()) return { films: [], page: 1, totalPages: 0 };
  const { chemin, params } = requeteTmdb(source, page);
  const data = await appel<{ results: TmdbFilm[]; page: number; total_pages: number }>(chemin, params, signal);
  return { films: data.results.map(versFilm), page: data.page, totalPages: data.total_pages };
}

export async function detailsFilm(id: number, signal?: AbortSignal): Promise<FilmDetails | undefined> {
  if (MODE_DEMO || id < 0) return FILMS_DEMO.find((f) => f.id === id);
  return versFilm(await appel<TmdbFilm>(`/movie/${id}`, {}, signal));
}

export async function listeGenres(): Promise<Genre[]> {
  if (MODE_DEMO) return GENRES_PAR_DEFAUT;
  try {
    const data = await appel<{ genres: { id: number; name: string }[] }>("/genre/movie/list");
    return data.genres.map((g) => ({ id: g.id, nom: g.name }));
  } catch {
    return GENRES_PAR_DEFAUT;
  }
}
