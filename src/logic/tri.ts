import type { EntreeCarnet, FilmResume, Statut } from "../types";
import { instantane } from "./carnet";
import { aUnePageSuivante } from "./decouverte";

/** Clé du réglage qui retient que l'écran de démarrage a été validé ou passé. */
export const REGLAGE_DEMARRAGE = "demarrageFait";

/** Sous ce nombre de films restants, le flux charge la page suivante. */
export const SEUIL_RECHARGE = 5;

/** Au-delà de ce nombre de pages de suite sans film nouveau, on considère la source épuisée. */
export const PAGES_VIDES_MAX = 5;

/**
 * Entrées à créer depuis l'écran de démarrage : chaque film coché devient « Déjà vu », sans note.
 * Un film déjà présent dans le carnet est ignoré, pour garder son statut et sa note.
 */
export function entreesDemarrage(coches: FilmResume[], dejaDansCarnet: Set<number>, maintenant: number): EntreeCarnet[] {
  const vus = new Set<number>();
  const entrees: EntreeCarnet[] = [];
  for (const film of coches) {
    if (dejaDansCarnet.has(film.id) || vus.has(film.id)) continue;
    vus.add(film.id);
    entrees.push({ filmId: film.id, statut: "vu", majLe: maintenant, film: instantane(film) });
  }
  return entrees;
}

/** Faut-il afficher l'écran de démarrage tout seul ? `undefined` tant que la base n'a pas répondu. */
export function afficherDemarrageAuto(etat: { fait: boolean; nbEntrees: number } | undefined): boolean | undefined {
  if (!etat) return undefined;
  return !etat.fait && etat.nbEntrees === 0;
}

/**
 * Films restant à proposer, dans l'ordre. Le premier est la carte courante.
 * - `traites` : films triés ou passés pendant la session (rempli tout de suite, sans attendre la base) ;
 * - `enTete` : film remis en tête par « Annuler ». Il passe devant même s'il figure encore
 *   dans le carnet, le temps que la base reflète l'annulation.
 */
export function fileSuggestions(
  candidats: FilmResume[],
  dansCarnet: Set<number>,
  traites: Set<number>,
  enTete?: FilmResume,
): FilmResume[] {
  const file: FilmResume[] = [];
  if (enTete && !traites.has(enTete.id)) file.push(enTete);
  for (const f of candidats) {
    if (f.id === enTete?.id || dansCarnet.has(f.id) || traites.has(f.id)) continue;
    file.push(f);
  }
  return file;
}

/** Le flux doit-il charger la page suivante de sa source ? */
export function doitRecharger(restants: number, page: number, totalPages: number, pagesVidesDeSuite: number): boolean {
  return restants < SEUIL_RECHARGE && aUnePageSuivante(page, totalPages) && pagesVidesDeSuite < PAGES_VIDES_MAX;
}

export type ActionTri = Statut | "passer";

export const ACTIONS_TRI: readonly ActionTri[] = ["vu", "envie", "pas_pour_moi", "passer"] as const;

export const TOUCHES: Record<ActionTri, string> = { vu: "1", envie: "2", pas_pour_moi: "3", passer: "0" };

/**
 * Traduit une touche du clavier en action du flux, ou null.
 * Ignorée avec une touche de modification ou quand on tape dans un champ (sinon « 1 » dans la recherche trierait un film).
 */
export function toucheVersAction(e: {
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  dansUnChamp?: boolean;
}): ActionTri | null {
  if (e.ctrlKey || e.altKey || e.metaKey || e.dansUnChamp) return null;
  return ACTIONS_TRI.find((a) => TOUCHES[a] === e.key) ?? null;
}

/** Dernier film trié, que le bouton Annuler peut remettre en tête. */
export interface DernierTri {
  film: FilmResume;
  action: ActionTri;
  /** Entrée du carnet avant l'action (undefined si le film n'y était pas). */
  avant?: EntreeCarnet;
}

/**
 * Annuler reste possible tant que le carnet montre encore le choix fait dans Trier.
 * Si le film a été modifié ou retiré ailleurs (onglet Carnet, fiche), annuler écraserait ce changement.
 * Une note ajoutée depuis ne bloque pas : elle fait partie du tri qu'on annule.
 * Un film passé puis ajouté au carnet ailleurs ne se remet pas en tête : le retrier écraserait ce choix.
 */
export function annulationValide(dernier: DernierTri, entree: EntreeCarnet | undefined): boolean {
  if (dernier.action === "passer") return entree === undefined;
  return entree?.statut === dernier.action;
}
