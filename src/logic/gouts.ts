import type { Caracteristiques, EntreeCarnet, Etiquette, FilmResume } from "../types";

/**
 * V3 : moteur de recommandation « Pour toi ».
 * Le profil de goûts est calculé à partir du carnet (statuts et notes), pondéré par genres,
 * mots-clés et réalisateurs. Les suggestions viennent de requêtes TMDB tirées de ce profil ;
 * l'origine de chaque suggestion sert à la classer et à l'expliquer (« Parce que tu as aimé… »).
 */

/** Poids d'un film du carnet dans le profil. Une note de 3 est neutre. */
export function poidsEntree(e: EntreeCarnet): number {
  if (e.statut === "envie") return 1;
  if (e.statut === "pas_pour_moi") return -1.5;
  if (e.note === undefined) return 0.5;
  return e.note - 3; // 5 → 2, 4 → 1, 3 → 0, 2 → −1, 1 → −2
}

/** Un film « Déjà vu » compte comme aimé sans note ou avec 4 ou 5 étoiles. */
export function estAime(e: EntreeCarnet): boolean {
  return e.statut === "vu" && (e.note === undefined || e.note >= 4);
}

/** Il faut au moins ce nombre de films aimés ou tentants pour proposer « Pour toi » par défaut. */
export const MIN_GOUTS = 3;

export function assezDeGouts(entrees: Iterable<EntreeCarnet>): boolean {
  let n = 0;
  for (const e of entrees) if (poidsEntree(e) > 0 && ++n >= MIN_GOUTS) return true;
  return false;
}

export interface Signal {
  etiquette: Etiquette;
  /** Somme des poids des films du carnet qui portent ce mot-clé ou ce réalisateur. */
  poids: number;
  /** Nombre de films à poids positif qui le portent. */
  positifs: number;
  /** Film à poids positif le plus fort qui le porte, pour l'explication. */
  meilleur?: { film: FilmResume; poids: number };
}

export interface Graine {
  film: FilmResume;
  poids: number;
  /** « Déjà vu » aimé, plutôt que « Ça me tente » : l'explication n'est pas la même. */
  aime: boolean;
}

export interface Profil {
  /** Goût moyen par genre, tiré vers 0 quand peu de films le portent (un genre fréquent ne gagne pas d'office). */
  genres: Map<number, number>;
  realisateurs: Map<number, Signal>;
  motsCles: Map<number, Signal>;
  /** Films aimés ou tentants dont on demande les recommandations TMDB, du plus fort au plus faible. */
  graines: Graine[];
}

/** Lissage des genres : un genre porté par un seul film ne pèse qu'un tiers de son poids. */
const LISSAGE_GENRE = 2;
/** Un mot-clé ou un réalisateur ne sert de piste qu'à partir de ce nombre de films aimés. */
export const MIN_FILMS_SIGNAL = 2;
export const MAX_GRAINES = 10;
const MAX_PISTES = 3;

function ajouterSignal(carte: Map<number, Signal>, etiquette: Etiquette, film: FilmResume, poids: number) {
  const s = carte.get(etiquette.id) ?? { etiquette, poids: 0, positifs: 0 };
  s.poids += poids;
  if (poids > 0) {
    s.positifs += 1;
    if (!s.meilleur || poids > s.meilleur.poids) s.meilleur = { film, poids };
  }
  carte.set(etiquette.id, s);
}

export function construireProfil(entrees: EntreeCarnet[], caracteristiques: Map<number, Caracteristiques>): Profil {
  // Du plus récent au plus ancien : à poids égal, le film le plus récent sert d'exemple.
  const triees = [...entrees].sort((a, b) => b.majLe - a.majLe);
  const sommes = new Map<number, { somme: number; n: number }>();
  const realisateurs = new Map<number, Signal>();
  const motsCles = new Map<number, Signal>();
  const graines: Graine[] = [];

  for (const e of triees) {
    const poids = poidsEntree(e);
    if (poids === 0) continue;
    for (const g of new Set(e.film.genreIds)) {
      const s = sommes.get(g) ?? { somme: 0, n: 0 };
      s.somme += poids;
      s.n += 1;
      sommes.set(g, s);
    }
    const c = caracteristiques.get(e.filmId);
    for (const r of c?.realisateurs ?? []) ajouterSignal(realisateurs, r, e.film, poids);
    for (const m of c?.motsCles ?? []) ajouterSignal(motsCles, m, e.film, poids);
    if (poids > 0) graines.push({ film: e.film, poids, aime: estAime(e) });
  }

  const genres = new Map<number, number>();
  for (const [g, { somme, n }] of sommes) genres.set(g, somme / (n + LISSAGE_GENRE));
  graines.sort((a, b) => b.poids - a.poids);
  return { genres, realisateurs, motsCles, graines: graines.slice(0, MAX_GRAINES) };
}

/** Une requête TMDB tirée du profil. C'est aussi l'origine des films qu'elle renvoie. */
export type Piste =
  | { type: "film"; graine: Graine }
  | { type: "realisateur"; realisateur: Etiquette }
  | { type: "motCle"; motCle: Etiquette; exemple: FilmResume }
  | { type: "genre"; genreId: number };

export function clePiste(p: Piste): string {
  if (p.type === "film") return `film:${p.graine.film.id}`;
  if (p.type === "realisateur") return `realisateur:${p.realisateur.id}`;
  if (p.type === "motCle") return `motCle:${p.motCle.id}`;
  return `genre:${p.genreId}`;
}

const signauxForts = (carte: Map<number, Signal>) =>
  [...carte.values()]
    .filter((s) => s.positifs >= MIN_FILMS_SIGNAL && s.poids > 0 && s.meilleur)
    .sort((a, b) => b.poids - a.poids)
    .slice(0, MAX_PISTES);

/**
 * Toutes les pistes du profil, entremêlées pour varier les suggestions :
 * deux recommandations de films pour une piste réalisateur, mot-clé ou genre.
 */
export function planPourToi(profil: Profil): Piste[] {
  const files: Piste[][] = [
    profil.graines.map((graine) => ({ type: "film", graine })),
    signauxForts(profil.realisateurs).map((s) => ({ type: "realisateur", realisateur: s.etiquette })),
    signauxForts(profil.motsCles).map((s) => ({ type: "motCle", motCle: s.etiquette, exemple: s.meilleur!.film })),
    [...profil.genres]
      .filter(([, g]) => g > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_PISTES)
      .map(([genreId]) => ({ type: "genre", genreId })),
  ];
  // Motif d'un tour : film, réalisateur, film, mot-clé, film, genre.
  const motif = [0, 1, 0, 2, 0, 3];
  const plan: Piste[] = [];
  while (files.some((f) => f.length > 0)) {
    for (const i of motif) {
      const p = files[i]?.shift();
      if (p) plan.push(p);
    }
  }
  return plan;
}

/** Les prochaines pistes à interroger, en sautant celles déjà faites (le plan évolue au fil du tri). */
export function prochainLot(plan: Piste[], faites: Set<string>, taille: number): Piste[] {
  return plan.filter((p) => !faites.has(clePiste(p))).slice(0, taille);
}

const BONUS_FILM_MAX = 3;

/** Score d'un film suggéré : goût pour ses genres, plus un bonus par piste qui l'a trouvé. */
export function scorer(film: FilmResume, origines: Piste[], profil: Profil): number {
  const genres = [...new Set(film.genreIds)];
  const gouts = genres.length ? genres.reduce((s, g) => s + (profil.genres.get(g) ?? 0), 0) / genres.length : 0;
  let bonus = 0;
  let films = 0;
  for (const o of origines) {
    if (o.type === "film") {
      if (films++ < BONUS_FILM_MAX) bonus += 1 + 0.5 * o.graine.poids;
    } else if (o.type === "realisateur") bonus += 1.5;
    else if (o.type === "motCle") bonus += 1;
  }
  return 2 * gouts + bonus;
}

/** Phrase courte qui dit pourquoi le film est proposé, d'après sa meilleure origine. */
export function explication(origines: Piste[], nomsGenres: Map<number, string>): string {
  const films = origines.flatMap((o) => (o.type === "film" ? [o.graine] : []));
  const aime = films.filter((g) => g.aime).sort((a, b) => b.poids - a.poids)[0];
  if (aime) return `Parce que tu as aimé ${aime.film.titre}`;
  const realisateur = origines.find((o) => o.type === "realisateur");
  if (realisateur) return `Parce que tu aimes les films de ${realisateur.realisateur.nom}`;
  const tente = films.sort((a, b) => b.poids - a.poids)[0];
  if (tente) return `Proche de ${tente.film.titre}, qui te tente`;
  const motCle = origines.find((o) => o.type === "motCle");
  if (motCle) return `Dans la même veine que ${motCle.exemple.titre}`;
  const genre = origines.find((o) => o.type === "genre");
  const nom = genre && nomsGenres.get(genre.genreId);
  return nom ? `Parce que tu aimes le genre ${nom}` : "Selon tes goûts";
}

export interface Suggestion {
  film: FilmResume;
  score: number;
  explication: string;
}

/** Regroupe les films renvoyés par plusieurs pistes, les classe et écarte ceux qui vont contre tes goûts. */
export function classer(
  resultats: { piste: Piste; films: FilmResume[] }[],
  profil: Profil,
  nomsGenres: Map<number, string>,
): Suggestion[] {
  const parId = new Map<number, { film: FilmResume; origines: Piste[] }>();
  for (const { piste, films } of resultats) {
    for (const film of films) {
      const c = parId.get(film.id) ?? { film, origines: [] };
      c.origines.push(piste);
      parId.set(film.id, c);
    }
  }
  return [...parId.values()]
    .map(({ film, origines }) => ({ film, score: scorer(film, origines, profil), explication: explication(origines, nomsGenres) }))
    .filter((s) => s.score >= 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * Films du carnet dont il faut encore récupérer mots-clés et réalisateurs,
 * les plus parlants d'abord (poids fort, puis plus récents). Les films neutres sont ignorés.
 */
export function filmsAAnalyser(entrees: EntreeCarnet[], dejaFaits: Set<number>, max: number): FilmResume[] {
  return entrees
    .filter((e) => !dejaFaits.has(e.filmId) && poidsEntree(e) !== 0)
    .sort((a, b) => Math.abs(poidsEntree(b)) - Math.abs(poidsEntree(a)) || b.majLe - a.majLe)
    .slice(0, Math.max(0, max))
    .map((e) => e.film);
}

/** Requête TMDB d'une piste (page 1 seulement : les pistes suivantes prennent le relais). */
export function requetePiste(p: Piste): { chemin: string; params: Record<string, string> } {
  if (p.type === "film") return { chemin: `/movie/${p.graine.film.id}/recommendations`, params: { page: "1" } };
  const filtre: Record<string, string> =
    p.type === "realisateur"
      ? { with_crew: String(p.realisateur.id) }
      : p.type === "motCle"
        ? { with_keywords: String(p.motCle.id) }
        : { with_genres: String(p.genreId) };
  return { chemin: "/discover/movie", params: { ...filtre, sort_by: "popularity.desc", include_adult: "false", page: "1" } };
}
