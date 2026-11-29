import { describe, expect, it } from "vitest";
import type { Disponibilite, EntreeCarnet } from "../types";
import { candidatsTirage, FILTRES_TIRAGE_PAR_DEFAUT, tirer } from "./tirage";

const entree = (filmId: number, statut: EntreeCarnet["statut"], genreIds: number[] = []): EntreeCarnet => ({
  filmId,
  statut,
  majLe: 0,
  film: { id: filmId, titre: `Film ${filmId}`, genreIds },
});
const dispo = (filmId: number, dureeMin: number | undefined, abonnement: number[] = []): Disponibilite => ({
  filmId,
  abonnement: abonnement.map((id) => ({ id, nom: `P${id}` })),
  location: [],
  achat: [],
  majLe: 0,
  ...(dureeMin === undefined ? {} : { dureeMin }),
});

const carnet = [
  entree(1, "envie", [35]),
  entree(2, "envie", [18]),
  entree(3, "envie", [35, 18]),
  entree(4, "vu", [35]),
  entree(5, "pas_pour_moi", [35]),
];
const dispos = new Map([
  [1, dispo(1, 95, [8])],
  [2, dispo(2, 140, [337])],
  [3, dispo(3, undefined, [8])],
  [4, dispo(4, 80, [8])],
]);
const mes = new Set([8]);
const ids = (es: EntreeCarnet[]) => es.map((e) => e.filmId);

describe("candidatsTirage", () => {
  it("ne garde que les films « Ça me tente »", () => {
    expect(ids(candidatsTirage(carnet, FILTRES_TIRAGE_PAR_DEFAUT, dispos, mes))).toEqual([1, 2, 3]);
  });
  it("filtre par genre", () => {
    expect(ids(candidatsTirage(carnet, { ...FILTRES_TIRAGE_PAR_DEFAUT, genreId: 18 }, dispos, mes))).toEqual([2, 3]);
  });
  it("filtre par durée maximale et écarte une durée inconnue", () => {
    expect(ids(candidatsTirage(carnet, { ...FILTRES_TIRAGE_PAR_DEFAUT, dureeMax: 120 }, dispos, mes))).toEqual([1]);
    expect(ids(candidatsTirage(carnet, { ...FILTRES_TIRAGE_PAR_DEFAUT, dureeMax: 150 }, dispos, mes))).toEqual([1, 2]);
  });
  it("filtre par mes abonnements, offres inconnues écartées", () => {
    expect(ids(candidatsTirage(carnet, { ...FILTRES_TIRAGE_PAR_DEFAUT, dispo: true }, dispos, mes))).toEqual([1, 3]);
    expect(ids(candidatsTirage(carnet, { ...FILTRES_TIRAGE_PAR_DEFAUT, dispo: true }, new Map(), mes))).toEqual([]);
  });
  it("combine les filtres", () => {
    expect(ids(candidatsTirage(carnet, { dureeMax: 120, genreId: 35, dispo: true }, dispos, mes))).toEqual([1]);
  });
});

describe("tirer", () => {
  const c = [{ filmId: 1 }, { filmId: 2 }, { filmId: 3 }];
  it("choisit selon le hasard injecté", () => {
    expect(tirer(c, undefined, () => 0)?.filmId).toBe(1);
    expect(tirer(c, undefined, () => 0.5)?.filmId).toBe(2);
    expect(tirer(c, undefined, () => 0.999)?.filmId).toBe(3);
  });
  it("évite le film précédent", () => {
    expect(tirer(c, 1, () => 0)?.filmId).toBe(2);
    expect(tirer(c, 3, () => 0.999)?.filmId).toBe(2);
  });
  it("retire le même film s'il est le seul candidat", () => {
    expect(tirer([{ filmId: 7 }], 7, () => 0.3)?.filmId).toBe(7);
  });
  it("ne renvoie rien sans candidat et reste borné si le hasard déborde", () => {
    expect(tirer([], undefined, () => 0)).toBeUndefined();
    expect(tirer(c, undefined, () => 1)?.filmId).toBe(3);
  });
});
