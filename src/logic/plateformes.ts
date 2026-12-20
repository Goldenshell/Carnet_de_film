import type { Disponibilite, EntreeCarnet, Plateforme } from "../types";

/** Clé du réglage qui garde mes plateformes (avec nom et logo, pour l'affichage hors connexion). */
export const REGLAGE_PLATEFORMES = "mesPlateformes";

/** Durée de vie du cache des offres : au-delà, elles sont redemandées. */
export const DUREE_CACHE_DISPO_MS = 7 * 24 * 3600 * 1000;

/** Nombre de plateformes montrées avant « Afficher toutes les plateformes ». */
export const PLATEFORMES_VISIBLES = 24;

const estPlateforme = (x: unknown): x is Plateforme => {
  const p = x as Partial<Plateforme> | null;
  return (
    typeof p === "object" &&
    p !== null &&
    typeof p.id === "number" &&
    Number.isFinite(p.id) &&
    typeof p.nom === "string" &&
    (p.logo === undefined || typeof p.logo === "string")
  );
};

/** Relit le réglage enregistré : ignore ce qui n'est pas une plateforme et les doublons. */
export function lirePlateformes(valeur: unknown): Plateforme[] {
  if (!Array.isArray(valeur)) return [];
  const vus = new Set<number>();
  return valeur.filter(estPlateforme).filter((p) => {
    if (vus.has(p.id)) return false;
    vus.add(p.id);
    return true;
  });
}

/** Coche ou décoche une plateforme. */
export function basculerPlateforme(mes: Plateforme[], p: Plateforme): Plateforme[] {
  return mes.some((m) => m.id === p.id) ? mes.filter((m) => m.id !== p.id) : [...mes, p];
}

/**
 * Liste à afficher dans « Mes plateformes » : mes plateformes d'abord (dans l'ordre de TMDB, puis celles
 * que TMDB ne renvoie plus), puis les autres, jusqu'à `max` au total (sans jamais cacher une plateforme cochée).
 */
export function plateformesAffichees(toutes: Plateforme[], mes: Plateforme[], max = Infinity): Plateforme[] {
  const ids = new Set(mes.map((m) => m.id));
  const connues = new Set(toutes.map((p) => p.id));
  const cochees = [...toutes.filter((p) => ids.has(p.id)), ...mes.filter((m) => !connues.has(m.id))];
  const autres = toutes.filter((p) => !ids.has(p.id));
  return [...cochees, ...autres.slice(0, Math.max(0, max - cochees.length))];
}

export const estPerime = (d: Disponibilite, maintenant: number) => maintenant - d.majLe > DUREE_CACHE_DISPO_MS;

/** Films dont les offres manquent ou sont périmées, sans doublons, en sautant `exclus` (en cours, en échec). */
export function filmsAVerifier(
  ids: Iterable<number>,
  cache: Map<number, Disponibilite>,
  exclus: Set<number>,
  maintenant: number,
): number[] {
  const res = new Set<number>();
  for (const id of ids) {
    const d = cache.get(id);
    if (!exclus.has(id) && (!d || estPerime(d, maintenant))) res.add(id);
  }
  return [...res];
}

/** Mes plateformes d'abonnement qui proposent ce film. */
export const plateformesChezMoi = (d: Disponibilite | undefined, mes: Set<number>): Plateforme[] =>
  d ? d.abonnement.filter((p) => mes.has(p.id)) : [];

/** Le film est-il inclus dans un de mes abonnements ? `undefined` tant que ses offres sont inconnues. */
export function dispoChezMoi(d: Disponibilite | undefined, mes: Set<number>): boolean | undefined {
  if (!d) return undefined;
  return plateformesChezMoi(d, mes).length > 0;
}

/** Filtre « Dispo chez moi » du carnet : un film pas encore vérifié n'est pas gardé. */
export const filtrerDispo = (entrees: EntreeCarnet[], dispos: Map<number, Disponibilite>, mes: Set<number>) =>
  entrees.filter((e) => dispoChezMoi(dispos.get(e.filmId), mes) === true);

/** V6 : encart « Dispo chez toi » : les films « Ça me tente » inclus dans mes abonnements, les plus récents d'abord. */
export const dispoChezToi = (entrees: EntreeCarnet[], dispos: Map<number, Disponibilite>, mes: Set<number>) =>
  filtrerDispo(
    entrees.filter((e) => e.statut === "envie"),
    dispos,
    mes,
  ).sort((a, b) => b.majLe - a.majLe);
