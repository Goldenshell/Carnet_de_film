import type { FilmResume } from "../types";

/** Genres [id, nom] triés par nom, en ordre alphabétique français (pour les listes déroulantes). */
export const genresParNom = (genres: Map<number, string>): [number, string][] =>
  [...genres].sort((a, b) => a[1].localeCompare(b[1], "fr"));

/** TMDB refuse les pages au-delà de 500, même si total_pages est plus grand. */
export const PAGE_MAX_TMDB = 500;

export type ListeFixe = "populaires" | "mieux_notes" | "a_l_affiche" | "prochainement";

/** Ce que l'onglet Découvrir affiche : une liste, un genre ou une recherche. */
export type Source =
  | { type: ListeFixe }
  | { type: "genre"; genreId: number }
  | { type: "recherche"; requete: string };

export const LISTES: readonly { id: ListeFixe; libelle: string }[] = [
  { id: "populaires", libelle: "Populaires en ce moment" },
  { id: "mieux_notes", libelle: "Les mieux notés" },
  { id: "a_l_affiche", libelle: "À l'affiche" },
  { id: "prochainement", libelle: "Prochainement" },
];

const CHEMINS: Record<ListeFixe, string> = {
  populaires: "/movie/popular",
  mieux_notes: "/movie/top_rated",
  a_l_affiche: "/movie/now_playing",
  prochainement: "/movie/upcoming",
};

/** Valeur d'option du sélecteur (« populaires », « genre:28 ») vers une source. Valeur inconnue → populaires. */
export function decoderChoix(valeur: string): Source {
  const genre = /^genre:(\d+)$/.exec(valeur);
  if (genre) return { type: "genre", genreId: Number(genre[1]) };
  return LISTES.some((l) => l.id === valeur) ? { type: valeur as ListeFixe } : { type: "populaires" };
}

/** Clé stable d'une source : quand elle change, la grille repart de la page 1. */
export function cleSource(s: Source): string {
  if (s.type === "genre") return `genre:${s.genreId}`;
  if (s.type === "recherche") return `recherche:${s.requete}`;
  return s.type;
}

export function libelleSource(s: Source, genres: Map<number, string>): string {
  if (s.type === "recherche") return `Résultats pour « ${s.requete} »`;
  if (s.type === "genre") return `Genre : ${genres.get(s.genreId) ?? "inconnu"}`;
  return LISTES.find((l) => l.id === s.type)?.libelle ?? "";
}

/** Point d'accès TMDB et paramètres pour une page d'une source. */
export function requeteTmdb(s: Source, page: number): { chemin: string; params: Record<string, string> } {
  const p = String(Math.min(Math.max(1, Math.floor(page)), PAGE_MAX_TMDB));
  if (s.type === "recherche") {
    return { chemin: "/search/movie", params: { query: s.requete.trim(), include_adult: "false", page: p } };
  }
  if (s.type === "genre") {
    return {
      chemin: "/discover/movie",
      params: { with_genres: String(s.genreId), sort_by: "popularity.desc", include_adult: "false", page: p },
    };
  }
  return { chemin: CHEMINS[s.type], params: { region: "FR", page: p } };
}

export function aUnePageSuivante(page: number, totalPages: number): boolean {
  return page < Math.min(totalPages, PAGE_MAX_TMDB);
}

/** Ajoute une page à la grille sans doublons (les listes TMDB bougent entre deux requêtes). */
export function fusionnerSansDoublons(existants: FilmResume[], nouveaux: FilmResume[]): FilmResume[] {
  const vus = new Set(existants.map((f) => f.id));
  const resultat = [...existants];
  for (const f of nouveaux) {
    if (!vus.has(f.id)) {
      vus.add(f.id);
      resultat.push(f);
    }
  }
  return resultat;
}
