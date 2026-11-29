import Dexie, { type EntityTable } from "dexie";
import type { Caracteristiques, EntreeCarnet, FilmResume, Note, Reglage, Statut } from "./types";
import { basculer, lireImport, versExport } from "./logic/carnet";
import { entreesDemarrage, REGLAGE_DEMARRAGE } from "./logic/tri";

export class CarnetDB extends Dexie {
  entrees!: EntityTable<EntreeCarnet, "filmId">;
  reglages!: EntityTable<Reglage, "cle">;
  caracteristiques!: EntityTable<Caracteristiques, "filmId">;

  constructor(nom = "carnet-de-film") {
    super(nom);
    this.version(1).stores({ entrees: "filmId, statut, majLe" });
    // V2 : ajout des réglages. Dexie garde les entrées existantes lors de la mise à jour.
    this.version(2).stores({ entrees: "filmId, statut, majLe", reglages: "cle" });
    // V3 : cache des mots-clés et réalisateurs des films du carnet (profil de goûts). Hors sauvegarde JSON.
    this.version(3).stores({ entrees: "filmId, statut, majLe", reglages: "cle", caracteristiques: "filmId" });
  }
}

export const db = new CarnetDB();

/** Pose le statut, ou le retire si on reclique sur le statut actif. Renvoie la nouvelle entrée ou null. */
export async function basculerStatut(film: FilmResume, statut: Statut, base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, async () => {
    const existante = await base.entrees.get(film.id);
    const nouvelle = basculer(existante, film, statut, Date.now());
    if (nouvelle) await base.entrees.put(nouvelle);
    else await base.entrees.delete(film.id);
    return nouvelle;
  });
}

/** Note un film « vu ». Recliquer sur la même note l'efface. */
export async function noter(filmId: number, note: Note, base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, async () => {
    const e = await base.entrees.get(filmId);
    if (!e || e.statut !== "vu") return;
    if (e.note === note) {
      delete e.note;
    } else {
      e.note = note;
    }
    e.majLe = Date.now();
    await base.entrees.put(e);
  });
}

export async function retirer(filmId: number, base: CarnetDB = db) {
  await base.entrees.delete(filmId);
}

export async function exporterJson(base: CarnetDB = db): Promise<string> {
  const entrees = await base.entrees.toArray();
  return JSON.stringify(versExport(entrees), null, 2);
}

/** Fusionne une sauvegarde : les films du fichier remplacent ceux déjà présents avec le même id. */
export async function importerJson(texte: string, base: CarnetDB = db) {
  const { entrees, ignorees } = lireImport(texte);
  await base.entrees.bulkPut(entrees);
  return { importees: entrees.length, ignorees };
}

/** Pose un statut sans jamais le retirer (flux de tri). Renvoie l'entrée d'avant, pour pouvoir annuler. */
export async function poserStatut(film: FilmResume, statut: Statut, base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, async () => {
    const avant = await base.entrees.get(film.id);
    if (avant?.statut !== statut) {
      const nouvelle = basculer(avant, film, statut, Date.now());
      if (nouvelle) await base.entrees.put(nouvelle);
    }
    return avant;
  });
}

/** Remet une entrée exactement comme avant, ou la supprime si le film n'était pas dans le carnet. */
export async function restaurerEntree(filmId: number, avant: EntreeCarnet | undefined, base: CarnetDB = db) {
  if (avant) await base.entrees.put(avant);
  else await base.entrees.delete(filmId);
}

/** Écran de démarrage : ajoute les films cochés en « Déjà vu », sans toucher à ceux déjà présents. */
export async function ajouterVus(films: FilmResume[], base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, async () => {
    const presents = new Set((await base.entrees.bulkGet(films.map((f) => f.id))).flatMap((e) => (e ? [e.filmId] : [])));
    const entrees = entreesDemarrage(films, presents, Date.now());
    await base.entrees.bulkPut(entrees);
    return entrees.length;
  });
}

/**
 * Valide l'écran de démarrage : ajoute les films cochés en « Déjà vu » et retient que l'écran est fait,
 * dans une seule transaction (sinon l'appli verrait un instant un carnet rempli sans le réglage).
 */
export async function validerDemarrage(films: FilmResume[], base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, base.reglages, async () => {
    const n = await ajouterVus(films, base);
    await base.reglages.put({ cle: REGLAGE_DEMARRAGE, valeur: true });
    return n;
  });
}

/** V3 : met en cache les mots-clés et réalisateurs d'un film, récupérés sur TMDB. */
export async function enregistrerCaracteristiques(c: Caracteristiques, base: CarnetDB = db) {
  await base.caracteristiques.put(c);
}
