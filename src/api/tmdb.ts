import type { Caracteristiques, Disponibilite, FilmDetails, FilmResume, Genre, Plateforme } from "../types";
import {
  CARACTERISTIQUES_DEMO,
  disponibiliteDemo,
  FILMS_DEMO,
  PLATEFORMES_DEMO,
  RECOMMANDATIONS_DEMO,
  rechercherDemo,
} from "./demo";
import { classer, clePiste, planPourToi, prochainLot, requetePiste, type Piste, type Profil, type Suggestion } from "../logic/gouts";
import { GENRES_PAR_DEFAUT } from "./genres";
import { filtreDispoPossible, requeteTmdb, type Source } from "../logic/decouverte";
import { dispoChezMoi } from "../logic/plateformes";
import { completerResumes, idsSansResume } from "../logic/resumes";

export const MODE_DEMO: boolean = typeof __MODE_DEMO__ !== "undefined" ? __MODE_DEMO__ : true;

/** En dev : proxy Vite « /tmdb ». En prod : URL du Worker Cloudflare. */
const BASE = (import.meta.env?.VITE_TMDB_PROXY || "/tmdb").replace(/\/$/, "");

const IMAGES = "https://image.tmdb.org/t/p";

export function urlAffiche(chemin: string | undefined, taille: "w185" | "w342" | "w500" = "w342") {
  return chemin ? `${IMAGES}/${taille}${chemin}` : undefined;
}

/** V5 : logo d'une plateforme. */
export function urlLogo(chemin: string | undefined) {
  return chemin ? `${IMAGES}/w92${chemin}` : undefined;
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

/** Résumés anglais déjà demandés (vides si TMDB n'en a pas non plus), pour ne pas les redemander. */
const resumesAnglais = new Map<number, string>();
const DELAI_REPLI_MS = 4000;

/**
 * Repli : pour les films sans résumé français, va chercher le résumé anglais de TMDB.
 * Au mieux : une requête qui échoue laisse simplement le film sans résumé.
 */
async function avecResumesAnglais<T extends FilmResume>(films: T[], signal?: AbortSignal): Promise<T[]> {
  const ids = idsSansResume(films, new Set(resumesAnglais.keys()));
  if (ids.length === 0) return films;
  // Délai max : une requête de repli lente ne doit pas bloquer l'affichage de la liste.
  const delai = AbortSignal.timeout(DELAI_REPLI_MS);
  const limite = signal ? AbortSignal.any([signal, delai]) : delai;
  const reponses = await Promise.allSettled(
    ids.map((id) => appel<TmdbFilm>(`/movie/${id}`, { language: "en-US" }, limite)),
  );
  if (signal?.aborted) throw new DOMException("Annulé", "AbortError");
  reponses.forEach((r, i) => {
    const id = ids[i];
    if (r.status === "fulfilled" && id !== undefined) resumesAnglais.set(id, r.value.overview?.trim() ?? "");
  });
  return completerResumes(films, resumesAnglais);
}

export interface PageFilms {
  films: FilmResume[];
  page: number;
  totalPages: number;
}

/** Une page (20 films) d'une liste, d'un genre ou d'une recherche. En mode démo : une seule page. */
export async function chargerPage(
  source: Source,
  page: number,
  signal?: AbortSignal,
  plateformes?: readonly number[],
): Promise<PageFilms> {
  if (MODE_DEMO) {
    let films =
      source.type === "recherche"
        ? rechercherDemo(source.requete)
        : source.type === "genre"
          ? FILMS_DEMO.filter((f) => f.genreIds.includes(source.genreId))
          : FILMS_DEMO;
    if (plateformes && plateformes.length > 0 && filtreDispoPossible(source)) {
      const mes = new Set(plateformes);
      films = films.filter((f) => dispoChezMoi(disponibiliteDemo(f.id, 0), mes));
    }
    return { films, page: 1, totalPages: 1 };
  }
  if (source.type === "recherche" && !source.requete.trim()) return { films: [], page: 1, totalPages: 0 };
  const { chemin, params } = requeteTmdb(source, page, plateformes);
  const data = await appel<{ results: TmdbFilm[]; page: number; total_pages: number }>(chemin, params, signal);
  const films = await avecResumesAnglais(data.results.map(versFilm), signal);
  return { films, page: data.page, totalPages: data.total_pages };
}

export async function detailsFilm(id: number, signal?: AbortSignal): Promise<FilmDetails | undefined> {
  if (MODE_DEMO || id < 0) return FILMS_DEMO.find((f) => f.id === id);
  const film = versFilm(await appel<TmdbFilm>(`/movie/${id}`, {}, signal));
  return (await avecResumesAnglais([film], signal))[0];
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

/** Réponse de /movie/{id}?append_to_response=keywords,credits (champs utilisés seulement). */
export interface TmdbCaracteristiques {
  keywords?: { keywords?: { id: number; name: string }[] };
  credits?: { crew?: { id: number; name: string; job?: string }[] };
}

/** V3 : mots-clés et réalisateurs d'un film, sans doublons. Les noms de mots-clés sont en anglais : jamais affichés. */
export function versCaracteristiques(filmId: number, d: TmdbCaracteristiques, maintenant: number): Caracteristiques {
  const uniques = (l: { id: number; name: string }[]) => [...new Map(l.map((x) => [x.id, { id: x.id, nom: x.name }])).values()];
  return {
    filmId,
    motsCles: uniques(d.keywords?.keywords ?? []),
    realisateurs: uniques((d.credits?.crew ?? []).filter((c) => c.job === "Director")),
    majLe: maintenant,
  };
}

export async function caracteristiquesFilm(id: number, signal?: AbortSignal): Promise<Caracteristiques> {
  if (MODE_DEMO || id < 0) {
    const c = CARACTERISTIQUES_DEMO[id];
    return { filmId: id, motsCles: c?.motsCles ?? [], realisateurs: c?.realisateurs ?? [], majLe: Date.now() };
  }
  const d = await appel<TmdbCaracteristiques>(`/movie/${id}`, { append_to_response: "keywords,credits" }, signal);
  return versCaracteristiques(id, d, Date.now());
}

function filmsPisteDemo(p: Piste): FilmResume[] {
  if (p.type === "film") {
    const ids = RECOMMANDATIONS_DEMO[p.graine.film.id] ?? [];
    return ids.flatMap((id) => FILMS_DEMO.filter((f) => f.id === id));
  }
  if (p.type === "genre") return FILMS_DEMO.filter((f) => f.genreIds.includes(p.genreId));
  const porte = (f: FilmResume) => {
    const c = CARACTERISTIQUES_DEMO[f.id];
    return p.type === "realisateur"
      ? c?.realisateurs.some((r) => r.id === p.realisateur.id)
      : c?.motsCles.some((m) => m.id === p.motCle.id);
  };
  return FILMS_DEMO.filter(porte);
}

/** Films renvoyés par une piste. Une piste tirée d'un film de démo ne donne rien avec un vrai jeton. */
export async function filmsPiste(p: Piste, signal?: AbortSignal): Promise<FilmResume[]> {
  if (MODE_DEMO) return filmsPisteDemo(p);
  const id = p.type === "film" ? p.graine.film.id : p.type === "realisateur" ? p.realisateur.id : p.type === "motCle" ? p.motCle.id : p.genreId;
  if (id < 0) return [];
  const { chemin, params } = requetePiste(p);
  const data = await appel<{ results: TmdbFilm[] }>(chemin, params, signal);
  return avecResumesAnglais(data.results.map(versFilm), signal);
}

/** Plateforme telle que renvoyée par TMDB (offres d'un film ou liste des plateformes). */
export interface TmdbPlateforme {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
  display_priority?: number;
  display_priorities?: Record<string, number>;
}

/** Réponse de /movie/{id}?append_to_response=watch/providers (champs utilisés seulement). */
export interface TmdbDisponibilite {
  runtime?: number | null;
  "watch/providers"?: {
    results?: Record<string, { link?: string; flatrate?: TmdbPlateforme[]; rent?: TmdbPlateforme[]; buy?: TmdbPlateforme[] }>;
  };
}

const versPlateforme = (p: TmdbPlateforme): Plateforme => ({
  id: p.provider_id,
  nom: p.provider_name,
  ...(p.logo_path ? { logo: p.logo_path } : {}),
});

/** Trie par importance en France (display_priorities.FR, sinon display_priority) et retire les doublons. */
const parPriorite = (l: TmdbPlateforme[]): Plateforme[] => {
  const prio = (p: TmdbPlateforme) => p.display_priorities?.FR ?? p.display_priority ?? Number.MAX_SAFE_INTEGER;
  const tries = [...l].sort((a, b) => prio(a) - prio(b));
  return [...new Map(tries.map((p) => [p.provider_id, versPlateforme(p)])).values()];
};

/** V5 : offres en France et durée d'un film. */
export function versDisponibilite(filmId: number, d: TmdbDisponibilite, maintenant: number): Disponibilite {
  const fr = d["watch/providers"]?.results?.FR;
  return {
    filmId,
    abonnement: parPriorite(fr?.flatrate ?? []),
    location: parPriorite(fr?.rent ?? []),
    achat: parPriorite(fr?.buy ?? []),
    ...(fr?.link ? { lien: fr.link } : {}),
    ...(d.runtime ? { dureeMin: d.runtime } : {}),
    majLe: maintenant,
  };
}

/** V5 : liste des plateformes disponibles en France, par importance. */
export const versPlateformes = (results: TmdbPlateforme[]): Plateforme[] => parPriorite(results);

export async function disponibiliteFilm(id: number, signal?: AbortSignal): Promise<Disponibilite> {
  if (MODE_DEMO || id < 0) return disponibiliteDemo(id, Date.now());
  const d = await appel<TmdbDisponibilite>(`/movie/${id}`, { append_to_response: "watch/providers" }, signal);
  return versDisponibilite(id, d, Date.now());
}

/** Lève une erreur si TMDB ne répond pas : l'écran propose alors « Réessayer ». */
export async function listePlateformes(signal?: AbortSignal): Promise<Plateforme[]> {
  if (MODE_DEMO) return PLATEFORMES_DEMO;
  const data = await appel<{ results: TmdbPlateforme[] }>("/watch/providers/movie", { watch_region: "FR" }, signal);
  return versPlateformes(data.results);
}

/** Taille d'un lot : nombre de pistes interrogées à chaque chargement de « Pour toi ». */
export const PISTES_PAR_LOT = 3;

/**
 * V3 : un lot de suggestions « Pour toi ». Le plan est recalculé à partir du profil du moment,
 * en sautant les pistes déjà faites. Une piste en échec est ignorée ; erreur seulement si toutes échouent.
 */
export async function chargerLotPourToi(
  profil: Profil,
  faites: Set<string>,
  nomsGenres: Map<number, string>,
  signal?: AbortSignal,
): Promise<{ suggestions: Suggestion[]; lot: string[]; reste: boolean }> {
  const plan = planPourToi(profil);
  const lot = prochainLot(plan, faites, PISTES_PAR_LOT);
  const cles = lot.map(clePiste);
  const reste = plan.some((p) => !faites.has(clePiste(p)) && !cles.includes(clePiste(p)));
  if (lot.length === 0) return { suggestions: [], lot: [], reste: false };
  const reponses = await Promise.allSettled(lot.map((p) => filmsPiste(p, signal)));
  if (signal?.aborted) throw new DOMException("Annulé", "AbortError");
  if (reponses.every((r) => r.status === "rejected")) throw (reponses[0] as PromiseRejectedResult).reason;
  const resultats = lot.flatMap((piste, i) => {
    const r = reponses[i];
    return r?.status === "fulfilled" ? [{ piste, films: r.value }] : [];
  });
  return { suggestions: classer(resultats, profil, nomsGenres), lot: cles, reste };
}
