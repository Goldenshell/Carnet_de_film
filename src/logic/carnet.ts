import { STATUTS, type EntreeCarnet, type ExportCarnet, type FilmResume, type Note, type Statut } from "../types";

export type FiltreStatut = Statut | "tous";
export type Tri = "recent" | "titre" | "note" | "annee";

export interface Filtres {
  statut: FiltreStatut;
  genreId: number | null;
  texte: string;
}

export const FILTRES_PAR_DEFAUT: Filtres = { statut: "tous", genreId: null, texte: "" };

const normaliser = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function filtrer(entrees: EntreeCarnet[], f: Filtres): EntreeCarnet[] {
  const q = normaliser(f.texte.trim());
  return entrees.filter(
    (e) =>
      (f.statut === "tous" || e.statut === f.statut) &&
      (f.genreId === null || e.film.genreIds.includes(f.genreId)) &&
      (!q || normaliser(e.film.titre).includes(q) || normaliser(e.film.titreOriginal ?? "").includes(q)),
  );
}

const comparerTitre = (a: EntreeCarnet, b: EntreeCarnet) =>
  a.film.titre.localeCompare(b.film.titre, "fr", { sensitivity: "base" });

export function trier(entrees: EntreeCarnet[], tri: Tri): EntreeCarnet[] {
  const copie = [...entrees];
  switch (tri) {
    case "recent":
      return copie.sort((a, b) => b.majLe - a.majLe);
    case "titre":
      return copie.sort(comparerTitre);
    case "note":
      // Les mieux notés d'abord, les films sans note à la fin.
      return copie.sort((a, b) => (b.note ?? 0) - (a.note ?? 0) || comparerTitre(a, b));
    case "annee":
      return copie.sort((a, b) => (b.film.annee ?? -Infinity) - (a.film.annee ?? -Infinity) || comparerTitre(a, b));
  }
}

export function compterParStatut(entrees: EntreeCarnet[]): Record<FiltreStatut, number> {
  const c: Record<FiltreStatut, number> = { tous: entrees.length, vu: 0, envie: 0, pas_pour_moi: 0 };
  for (const e of entrees) c[e.statut]++;
  return c;
}

/** Garde uniquement les champs de FilmResume (pas la durée, etc.) pour l'instantané. */
export function instantane(f: FilmResume): FilmResume {
  const { id, titre, titreOriginal, annee, affiche, genreIds, resume } = f;
  return { id, titre, titreOriginal, annee, affiche, genreIds: [...genreIds], resume };
}

/**
 * Calcule la nouvelle entrée quand on clique sur un statut.
 * Recliquer sur le statut actif le retire (renvoie null).
 * La note n'est conservée que si le film reste « vu ».
 */
export function basculer(
  existante: EntreeCarnet | undefined,
  film: FilmResume,
  statut: Statut,
  maintenant: number,
): EntreeCarnet | null {
  if (existante?.statut === statut) return null;
  const entree: EntreeCarnet = { filmId: film.id, statut, majLe: maintenant, film: instantane(film) };
  if (statut === "vu" && existante?.note) entree.note = existante.note;
  return entree;
}

// ---------- Import / export ----------

const estNote = (n: unknown): n is Note => n === 1 || n === 2 || n === 3 || n === 4 || n === 5;

function valider(e: unknown): EntreeCarnet | null {
  if (typeof e !== "object" || e === null) return null;
  const x = e as Record<string, unknown>;
  const film = x.film as Record<string, unknown> | undefined;
  if (typeof x.filmId !== "number" || !STATUTS.includes(x.statut as Statut)) return null;
  if (!film || typeof film.titre !== "string" || film.id !== x.filmId) return null;
  const genreIds = Array.isArray(film.genreIds) ? film.genreIds.filter((g): g is number => typeof g === "number") : [];
  const entree: EntreeCarnet = {
    filmId: x.filmId,
    statut: x.statut as Statut,
    majLe: typeof x.majLe === "number" ? x.majLe : Date.now(),
    film: instantane({
      id: x.filmId,
      titre: film.titre,
      titreOriginal: typeof film.titreOriginal === "string" ? film.titreOriginal : undefined,
      annee: typeof film.annee === "number" ? film.annee : undefined,
      affiche: typeof film.affiche === "string" ? film.affiche : undefined,
      genreIds,
      resume: typeof film.resume === "string" ? film.resume : undefined,
    }),
  };
  if (entree.statut === "vu" && estNote(x.note)) entree.note = x.note;
  return entree;
}

export function versExport(entrees: EntreeCarnet[], date = new Date()): ExportCarnet {
  return { application: "carnet-de-film", version: 1, exporteLe: date.toISOString(), entrees };
}

export interface ResultatImport {
  entrees: EntreeCarnet[];
  ignorees: number;
}

export function lireImport(texte: string): ResultatImport {
  let data: unknown;
  try {
    data = JSON.parse(texte);
  } catch {
    throw new Error("Ce fichier n'est pas un JSON valide.");
  }
  const brut = (data as { entrees?: unknown })?.entrees;
  if ((data as { application?: unknown })?.application !== "carnet-de-film" || !Array.isArray(brut)) {
    throw new Error("Ce fichier n'est pas une sauvegarde du Carnet de films.");
  }
  const entrees = brut.map(valider).filter((e): e is EntreeCarnet => e !== null);
  return { entrees, ignorees: brut.length - entrees.length };
}
