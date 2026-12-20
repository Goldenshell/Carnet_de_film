import { estJourValide, jourLocal, normaliserCommentaire } from "./journal";
import { STATUTS, type EntreeCarnet, type ExportCarnet, type FilmResume, type Note, type Retrait, type Statut } from "../types";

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
  const { id, titre, titreOriginal, annee, affiche, genreIds, resume, resumeEnAnglais } = f;
  return { id, titre, titreOriginal, annee, affiche, genreIds: [...genreIds], resume, resumeEnAnglais };
}

/**
 * Calcule la nouvelle entrée quand on clique sur un statut.
 * Recliquer sur le statut actif le retire (renvoie null).
 * La note et les dates de visionnage ne sont conservées que si le film reste « vu » ; la note perso est toujours gardée.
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
  if (statut === "vu" && existante?.vuesLe?.length) entree.vuesLe = [...existante.vuesLe];
  if (existante?.commentaire) entree.commentaire = existante.commentaire;
  return entree;
}

// ---------- Import / export ----------

const estNote = (n: unknown): n is Note => n === 1 || n === 2 || n === 3 || n === 4 || n === 5;

function valider(e: unknown, aujourdhui: string): EntreeCarnet | null {
  if (typeof e !== "object" || e === null) return null;
  const x = e as Record<string, unknown>;
  const film = x.film as Record<string, unknown> | undefined;
  if (typeof x.filmId !== "number" || !STATUTS.includes(x.statut as Statut)) return null;
  if (!film || typeof film.titre !== "string" || film.id !== x.filmId) return null;
  const genreIds = Array.isArray(film.genreIds) ? film.genreIds.filter((g): g is number => typeof g === "number") : [];
  const entree: EntreeCarnet = {
    filmId: x.filmId,
    statut: x.statut as Statut,
    // Sans date, l'entrée passe après tout ce qui est daté : elle ne doit pas écraser le local à l'import.
    majLe: typeof x.majLe === "number" ? x.majLe : 0,
    film: instantane({
      id: x.filmId,
      titre: film.titre,
      titreOriginal: typeof film.titreOriginal === "string" ? film.titreOriginal : undefined,
      annee: typeof film.annee === "number" ? film.annee : undefined,
      affiche: typeof film.affiche === "string" ? film.affiche : undefined,
      genreIds,
      resume: typeof film.resume === "string" ? film.resume : undefined,
      resumeEnAnglais: typeof film.resume === "string" && film.resumeEnAnglais === true ? true : undefined,
    }),
  };
  if (entree.statut === "vu" && estNote(x.note)) entree.note = x.note;
  if (entree.statut === "vu" && Array.isArray(x.vuesLe)) {
    // Les dates invalides ou futures sont ignorées, les autres rangées sans doublon.
    const jours = [...new Set(x.vuesLe.filter((j) => estJourValide(j, aujourdhui)))].sort();
    if (jours.length) entree.vuesLe = jours;
  }
  const commentaire = normaliserCommentaire(x.commentaire);
  if (commentaire) entree.commentaire = commentaire;
  return entree;
}

function validerRetrait(r: unknown): Retrait | null {
  if (typeof r !== "object" || r === null) return null;
  const x = r as Record<string, unknown>;
  if (typeof x.filmId !== "number" || typeof x.retireLe !== "number") return null;
  return { filmId: x.filmId, retireLe: x.retireLe };
}

/** Sauvegarde : le carnet et les retraits qu'aucune entrée plus récente ne remplace. */
export function versExport(entrees: EntreeCarnet[], retraits: Retrait[] = [], date = new Date()): ExportCarnet {
  const parId = new Map(entrees.map((e) => [e.filmId, e]));
  const utiles = retraits.filter((r) => {
    const e = parId.get(r.filmId);
    return !e || e.majLe < r.retireLe;
  });
  return { application: "carnet-de-film", version: 2, exporteLe: date.toISOString(), entrees, retraits: utiles };
}

export interface ResultatImport {
  entrees: EntreeCarnet[];
  retraits: Retrait[];
  ignorees: number;
}

/** Lit une sauvegarde de version 1 (sans retraits) ou 2. Les éléments invalides sont comptés dans `ignorees`. */
export function lireImport(texte: string, aujourdhui = jourLocal(Date.now())): ResultatImport {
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
  const brutRetraits = (data as { retraits?: unknown }).retraits;
  const listeRetraits: unknown[] = Array.isArray(brutRetraits) ? brutRetraits : [];
  const entrees = brut.map((x) => valider(x, aujourdhui)).filter((e): e is EntreeCarnet => e !== null);
  const retraits = listeRetraits.map(validerRetrait).filter((r): r is Retrait => r !== null);
  return {
    entrees,
    retraits,
    ignorees: brut.length - entrees.length + listeRetraits.length - retraits.length,
  };
}

// ---------- Fusion (V4 : synchronisation par fichier) ----------

export interface Fusion {
  /** Entrées à écrire dans le carnet */
  aPoser: EntreeCarnet[];
  /** Films à retirer du carnet */
  aRetirer: number[];
  /** Retraits à noter (pour qu'ils repartent dans la prochaine sauvegarde) */
  retraitsAPoser: Retrait[];
  ajoutes: number;
  misAJour: number;
  retires: number;
  /** Films du fichier pour lesquels la version locale était déjà la plus récente */
  inchanges: number;
}

/**
 * Pour chaque film du fichier, garde la version la plus récente parmi l'entrée locale, le retrait local,
 * l'entrée du fichier et le retrait du fichier. À égalité, le local l'emporte.
 */
export function fusionner(
  locales: EntreeCarnet[],
  retraitsLocaux: Retrait[],
  fichier: { entrees: EntreeCarnet[]; retraits: Retrait[] },
): Fusion {
  const entreeLocale = new Map(locales.map((e) => [e.filmId, e]));
  const retraitLocal = new Map(retraitsLocaux.map((r) => [r.filmId, r.retireLe]));
  // Un même film en double dans le fichier : on garde sa version la plus récente.
  const entreeFichier = new Map<number, EntreeCarnet>();
  for (const e of fichier.entrees) {
    const avant = entreeFichier.get(e.filmId);
    if (!avant || e.majLe > avant.majLe) entreeFichier.set(e.filmId, e);
  }
  const retraitFichier = new Map<number, number>();
  for (const r of fichier.retraits) retraitFichier.set(r.filmId, Math.max(r.retireLe, retraitFichier.get(r.filmId) ?? -Infinity));

  const r: Fusion = { aPoser: [], aRetirer: [], retraitsAPoser: [], ajoutes: 0, misAJour: 0, retires: 0, inchanges: 0 };
  for (const id of new Set([...entreeFichier.keys(), ...retraitFichier.keys()])) {
    const local = entreeLocale.get(id);
    const tLocal = Math.max(local?.majLe ?? -Infinity, retraitLocal.get(id) ?? -Infinity);
    const distante = entreeFichier.get(id);
    const tRetrait = retraitFichier.get(id) ?? -Infinity;
    // Égalité entre l'entrée et le retrait du fichier : l'entrée l'emporte (elle a pu être remise le même instant).
    const tDistant = Math.max(distante?.majLe ?? -Infinity, tRetrait);
    if (tDistant <= tLocal) {
      r.inchanges++;
    } else if (distante && distante.majLe >= tRetrait) {
      r.aPoser.push(distante);
      if (local) r.misAJour++;
      else r.ajoutes++;
    } else {
      r.retraitsAPoser.push({ filmId: id, retireLe: tRetrait });
      if (local) {
        r.aRetirer.push(id);
        r.retires++;
      } else {
        // Déjà absent ici : on garde la trace du retrait, sans rien compter.
        r.inchanges++;
      }
    }
  }
  return r;
}
