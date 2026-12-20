import { describe, expect, it } from "vitest";
import type { Disponibilite, EntreeCarnet, Plateforme } from "../types";
import {
  basculerPlateforme,
  dispoChezMoi,
  dispoChezToi,
  DUREE_CACHE_DISPO_MS,
  estPerime,
  filmsAVerifier,
  filtrerDispo,
  lirePlateformes,
  plateformesAffichees,
  plateformesChezMoi,
} from "./plateformes";

const pf = (id: number, nom = `P${id}`): Plateforme => ({ id, nom });
const dispo = (filmId: number, abonnement: number[], majLe = 0, autres: Partial<Disponibilite> = {}): Disponibilite => ({
  filmId,
  abonnement: abonnement.map((id) => pf(id)),
  location: [],
  achat: [],
  majLe,
  ...autres,
});
const entree = (filmId: number, statut: EntreeCarnet["statut"] = "envie"): EntreeCarnet => ({
  filmId,
  statut,
  majLe: 0,
  film: { id: filmId, titre: `Film ${filmId}`, genreIds: [] },
});

describe("lirePlateformes", () => {
  it("garde les plateformes valides, sans doublons", () => {
    expect(lirePlateformes([pf(8), { id: 9, nom: "X", logo: "/a.png" }, pf(8), { id: "1", nom: "?" }, null, { id: 2 }])).toEqual([
      pf(8),
      { id: 9, nom: "X", logo: "/a.png" },
    ]);
  });
  it("renvoie une liste vide pour une valeur absente ou invalide", () => {
    expect(lirePlateformes(undefined)).toEqual([]);
    expect(lirePlateformes("8")).toEqual([]);
    expect(lirePlateformes([{ id: Number.NaN, nom: "x" }])).toEqual([]);
  });
});

describe("basculerPlateforme", () => {
  it("coche puis décoche", () => {
    const une = basculerPlateforme([], pf(8));
    expect(une).toEqual([pf(8)]);
    expect(basculerPlateforme(une, pf(8))).toEqual([]);
  });
});

describe("plateformesAffichees", () => {
  const toutes = [pf(1), pf(2), pf(3), pf(4), pf(5)];
  it("met les cochées en tête dans l'ordre TMDB, puis complète jusqu'au maximum", () => {
    expect(plateformesAffichees(toutes, [pf(4), pf(2)], 3).map((p) => p.id)).toEqual([2, 4, 1]);
  });
  it("n'écarte jamais une plateforme cochée, même absente de la liste TMDB ou au-delà du maximum", () => {
    expect(plateformesAffichees(toutes, [pf(5), pf(99)], 1).map((p) => p.id)).toEqual([5, 99]);
    expect(plateformesAffichees([], [pf(99)]).map((p) => p.id)).toEqual([99]);
  });
  it("montre tout sans maximum", () => {
    expect(plateformesAffichees(toutes, [])).toHaveLength(5);
  });
});

describe("estPerime et filmsAVerifier", () => {
  const maintenant = 10 * DUREE_CACHE_DISPO_MS;
  it("considère le cache périmé au-delà de 7 jours", () => {
    expect(estPerime(dispo(1, [], maintenant - DUREE_CACHE_DISPO_MS), maintenant)).toBe(false);
    expect(estPerime(dispo(1, [], maintenant - DUREE_CACHE_DISPO_MS - 1), maintenant)).toBe(true);
  });
  it("liste les films sans offres ou aux offres périmées, sans doublons ni exclus", () => {
    const cache = new Map([
      [1, dispo(1, [], maintenant)],
      [2, dispo(2, [], 0)],
    ]);
    expect(filmsAVerifier([1, 2, 3, 3, 4], cache, new Set([4]), maintenant)).toEqual([2, 3]);
  });
});

describe("dispoChezMoi", () => {
  const mes = new Set([8, 119]);
  it("ne compte que l'abonnement", () => {
    expect(dispoChezMoi(dispo(1, [8]), mes)).toBe(true);
    expect(dispoChezMoi(dispo(1, [337], 0, { location: [pf(8)], achat: [pf(119)] }), mes)).toBe(false);
  });
  it("reste inconnu tant que les offres ne sont pas chargées", () => {
    expect(dispoChezMoi(undefined, mes)).toBeUndefined();
  });
  it("donne mes plateformes qui proposent le film", () => {
    expect(plateformesChezMoi(dispo(1, [337, 119, 8]), mes).map((p) => p.id)).toEqual([119, 8]);
    expect(plateformesChezMoi(undefined, mes)).toEqual([]);
  });
});

describe("filtrerDispo", () => {
  it("garde les films inclus dans mes abonnements et écarte ceux pas encore vérifiés", () => {
    const dispos = new Map([
      [1, dispo(1, [8])],
      [2, dispo(2, [337])],
    ]);
    expect(filtrerDispo([entree(1), entree(2), entree(3)], dispos, new Set([8])).map((e) => e.filmId)).toEqual([1]);
  });
});

describe("dispoChezToi", () => {
  it("garde les films « Ça me tente » inclus dans mes abonnements, les plus récents d'abord", () => {
    const dispos = new Map([
      [1, dispo(1, [8])],
      [2, dispo(2, [8])],
      [3, dispo(3, [8])],
      [4, dispo(4, [337])],
    ]);
    const entrees = [{ ...entree(1), majLe: 10 }, { ...entree(2, "vu"), majLe: 50 }, { ...entree(3), majLe: 30 }, entree(4), entree(5)];
    expect(dispoChezToi(entrees, dispos, new Set([8])).map((e) => e.filmId)).toEqual([3, 1]);
  });
});
