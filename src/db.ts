import Dexie, { type EntityTable } from "dexie";
import type { EntreeCarnet, FilmResume, Note, Statut } from "./types";
import { basculer, lireImport, versExport } from "./logic/carnet";

export class CarnetDB extends Dexie {
  entrees!: EntityTable<EntreeCarnet, "filmId">;

  constructor(nom = "carnet-de-film") {
    super(nom);
    this.version(1).stores({ entrees: "filmId, statut, majLe" });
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
