import Dexie, { type EntityTable } from "dexie";
import type { Caracteristiques, Disponibilite, EntreeCarnet, FilmResume, Note, Plateforme, Reglage, Retrait, Statut } from "./types";
import { basculer, fusionner, lireImport, versExport } from "./logic/carnet";
import { entreesDemarrage, REGLAGE_DEMARRAGE } from "./logic/tri";
import { ajouterJour, changerJour, estJourValide, jourLocal, normaliserCommentaire, retirerJour } from "./logic/journal";
import { basculerPlateforme, lirePlateformes, REGLAGE_PLATEFORMES } from "./logic/plateformes";

export class CarnetDB extends Dexie {
  entrees!: EntityTable<EntreeCarnet, "filmId">;
  reglages!: EntityTable<Reglage, "cle">;
  caracteristiques!: EntityTable<Caracteristiques, "filmId">;
  retraits!: EntityTable<Retrait, "filmId">;
  disponibilites!: EntityTable<Disponibilite, "filmId">;

  constructor(nom = "carnet-de-film") {
    super(nom);
    this.version(1).stores({ entrees: "filmId, statut, majLe" });
    // V2 : ajout des réglages. Dexie garde les entrées existantes lors de la mise à jour.
    this.version(2).stores({ entrees: "filmId, statut, majLe", reglages: "cle" });
    // V3 : cache des mots-clés et réalisateurs des films du carnet (profil de goûts). Hors sauvegarde JSON.
    this.version(3).stores({ entrees: "filmId, statut, majLe", reglages: "cle", caracteristiques: "filmId" });
    // V4 : retraits datés, pour que la synchronisation par fichier propage aussi les films retirés.
    this.version(4).stores({
      entrees: "filmId, statut, majLe",
      reglages: "cle",
      caracteristiques: "filmId",
      retraits: "filmId",
    });
    // V5 : cache des offres de visionnage et des durées (7 jours). Hors sauvegarde JSON.
    this.version(5).stores({
      entrees: "filmId, statut, majLe",
      reglages: "cle",
      caracteristiques: "filmId",
      retraits: "filmId",
      disponibilites: "filmId",
    });
  }
}

export const db = new CarnetDB();

/** Pose le statut, ou le retire si on reclique sur le statut actif. Renvoie la nouvelle entrée ou null. */
export async function basculerStatut(film: FilmResume, statut: Statut, base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, base.retraits, async () => {
    const existante = await base.entrees.get(film.id);
    const maintenant = Date.now();
    const nouvelle = basculer(existante, film, statut, maintenant);
    if (nouvelle) await base.entrees.put(nouvelle);
    else await retirerDate(film.id, maintenant, base);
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

export type ResultatVisionnage = "ok" | "date_invalide" | "doublon" | "pas_vu";

/**
 * V6 : change les dates de visionnage d'un film « vu ». Refuse si le film n'est pas « vu », si une nouvelle
 * date est invalide ou dans le futur, ou si elle est déjà dans le journal (deux visionnages ne se fusionnent
 * jamais en silence). Sans date restante, le film repasse en « date inconnue ».
 */
async function modifierVisionnages(
  filmId: number,
  nouveaux: string[],
  changer: (jours: string[]) => string[],
  base: CarnetDB,
): Promise<ResultatVisionnage> {
  const maintenant = Date.now();
  if (!nouveaux.every((j) => estJourValide(j, jourLocal(maintenant)))) return "date_invalide";
  return base.transaction("rw", base.entrees, async (): Promise<ResultatVisionnage> => {
    const e = await base.entrees.get(filmId);
    if (!e || e.statut !== "vu") return "pas_vu";
    if (nouveaux.some((j) => e.vuesLe?.includes(j))) return "doublon";
    const jours = changer(e.vuesLe ?? []);
    if (jours.length) e.vuesLe = jours;
    else delete e.vuesLe;
    e.majLe = maintenant;
    await base.entrees.put(e);
    return "ok";
  });
}

export const ajouterVisionnage = (filmId: number, jour: string, base: CarnetDB = db) =>
  modifierVisionnages(filmId, [jour], (j) => ajouterJour(j, jour), base);

export const changerVisionnage = async (filmId: number, ancien: string, nouveau: string, base: CarnetDB = db) =>
  ancien === nouveau ? "ok" : modifierVisionnages(filmId, [nouveau], (j) => changerJour(j, ancien, nouveau), base);

export const retirerVisionnage = (filmId: number, jour: string, base: CarnetDB = db) =>
  modifierVisionnages(filmId, [], (j) => retirerJour(j, jour), base);

/** V6 : enregistre la note perso d'un film du carnet (vide = effacée). Ne touche à rien si elle n'a pas changé. */
export async function commenter(filmId: number, texte: string, base: CarnetDB = db) {
  return base.transaction("rw", base.entrees, async () => {
    const e = await base.entrees.get(filmId);
    if (!e) return;
    const commentaire = normaliserCommentaire(texte);
    if (commentaire === e.commentaire) return;
    if (commentaire) e.commentaire = commentaire;
    else delete e.commentaire;
    e.majLe = Date.now();
    await base.entrees.put(e);
  });
}

/** Retire un film et note la date du retrait (à appeler dans une transaction sur entrees et retraits). */
async function retirerDate(filmId: number, maintenant: number, base: CarnetDB) {
  await base.entrees.delete(filmId);
  await base.retraits.put({ filmId, retireLe: maintenant });
}

export async function retirer(filmId: number, base: CarnetDB = db) {
  await base.transaction("rw", base.entrees, base.retraits, () => retirerDate(filmId, Date.now(), base));
}

export async function exporterJson(base: CarnetDB = db): Promise<string> {
  const [entrees, retraits] = await base.transaction("r", base.entrees, base.retraits, () =>
    Promise.all([base.entrees.toArray(), base.retraits.toArray()]),
  );
  return JSON.stringify(versExport(entrees, retraits), null, 2);
}

/** V4 : fusionne une sauvegarde (le plus récent l'emporte pour chaque film, retraits compris), en une transaction. */
export async function importerJson(texte: string, base: CarnetDB = db) {
  const fichier = lireImport(texte);
  return base.transaction("rw", base.entrees, base.retraits, async () => {
    const f = fusionner(await base.entrees.toArray(), await base.retraits.toArray(), fichier);
    await base.entrees.bulkPut(f.aPoser);
    await base.entrees.bulkDelete(f.aRetirer);
    await base.retraits.bulkPut(f.retraitsAPoser);
    return { ajoutes: f.ajoutes, misAJour: f.misAJour, retires: f.retires, inchanges: f.inchanges, ignorees: fichier.ignorees };
  });
}

/** Nombre de retraits gardés (l'export reste utile après avoir retiré le dernier film). */
export const compterRetraits = (base: CarnetDB = db) => base.retraits.count();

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

/**
 * Remet une entrée exactement comme avant, ou la supprime si le film n'était pas dans le carnet.
 * Pas de retrait noté : c'est l'annulation d'une action locale, pas un choix à propager.
 */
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

/** V5 : met en cache les offres et la durée d'un film. */
export async function enregistrerDisponibilite(d: Disponibilite, base: CarnetDB = db) {
  await base.disponibilites.put(d);
}

/** V5 : enregistre mes plateformes (réglage propre à l'appareil, hors sauvegarde JSON). */
export async function poserPlateformes(liste: Plateforme[], base: CarnetDB = db) {
  await base.reglages.put({ cle: REGLAGE_PLATEFORMES, valeur: lirePlateformes(liste) });
}

export async function lireMesPlateformes(base: CarnetDB = db): Promise<Plateforme[]> {
  return lirePlateformes((await base.reglages.get(REGLAGE_PLATEFORMES))?.valeur);
}

/** V5 : coche ou décoche une de mes plateformes, d'après la valeur enregistrée (deux clics rapides ne s'écrasent pas). */
export async function basculerMaPlateforme(p: Plateforme, base: CarnetDB = db) {
  return base.transaction("rw", base.reglages, async () => {
    const liste = basculerPlateforme(await lireMesPlateformes(base), p);
    await poserPlateformes(liste, base);
    return liste;
  });
}
