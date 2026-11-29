import { describe, expect, it } from "vitest";
import type { EntreeCarnet, FilmResume } from "../types";
import { basculer, compterParStatut, filtrer, FILTRES_PAR_DEFAUT, lireImport, trier, versExport } from "./carnet";

const film = (id: number, titre: string, extra: Partial<FilmResume> = {}): FilmResume => ({
  id,
  titre,
  genreIds: [],
  ...extra,
});

const e = (f: FilmResume, statut: EntreeCarnet["statut"], majLe: number, note?: EntreeCarnet["note"]): EntreeCarnet => ({
  filmId: f.id,
  statut,
  majLe,
  film: f,
  ...(note ? { note } : {}),
});

const carnet: EntreeCarnet[] = [
  e(film(1, "Été 85", { genreIds: [18], annee: 2020 }), "vu", 10, 4),
  e(film(2, "amélie", { genreIds: [35, 10749], annee: 2001 }), "envie", 30),
  e(film(3, "Babel", { genreIds: [18], annee: 2006 }), "vu", 20, 5),
  e(film(4, "Zodiac", { genreIds: [53] }), "pas_pour_moi", 5),
];

describe("filtrer", () => {
  it("garde tout par défaut", () => {
    expect(filtrer(carnet, FILTRES_PAR_DEFAUT)).toHaveLength(4);
  });
  it("filtre par statut et par genre", () => {
    expect(filtrer(carnet, { ...FILTRES_PAR_DEFAUT, statut: "vu" }).map((x) => x.filmId)).toEqual([1, 3]);
    expect(filtrer(carnet, { ...FILTRES_PAR_DEFAUT, statut: "vu", genreId: 18 })).toHaveLength(2);
    expect(filtrer(carnet, { ...FILTRES_PAR_DEFAUT, genreId: 10749 }).map((x) => x.filmId)).toEqual([2]);
  });
  it("filtre par texte sans tenir compte des accents ni de la casse", () => {
    expect(filtrer(carnet, { ...FILTRES_PAR_DEFAUT, texte: "AMELIE" }).map((x) => x.filmId)).toEqual([2]);
    expect(filtrer(carnet, { ...FILTRES_PAR_DEFAUT, texte: "ete" }).map((x) => x.filmId)).toEqual([1]);
  });
});

describe("trier", () => {
  it("par date de modification, la plus récente d'abord", () => {
    expect(trier(carnet, "recent").map((x) => x.filmId)).toEqual([2, 3, 1, 4]);
  });
  it("par titre, en ordre alphabétique français", () => {
    expect(trier(carnet, "titre").map((x) => x.film.titre)).toEqual(["amélie", "Babel", "Été 85", "Zodiac"]);
  });
  it("par note, les films sans note à la fin", () => {
    expect(trier(carnet, "note").map((x) => x.filmId)).toEqual([3, 1, 2, 4]);
  });
  it("par année, les films sans année à la fin", () => {
    expect(trier(carnet, "annee").map((x) => x.filmId)).toEqual([1, 3, 2, 4]);
  });
  it("ne modifie pas le tableau d'origine", () => {
    const avant = carnet.map((x) => x.filmId);
    trier(carnet, "titre");
    expect(carnet.map((x) => x.filmId)).toEqual(avant);
  });
});

describe("compterParStatut", () => {
  it("compte chaque statut", () => {
    expect(compterParStatut(carnet)).toEqual({ tous: 4, vu: 2, envie: 1, pas_pour_moi: 1 });
  });
});

describe("basculer", () => {
  const f = film(9, "Test");
  it("crée une entrée", () => {
    expect(basculer(undefined, f, "envie", 100)).toMatchObject({ filmId: 9, statut: "envie", majLe: 100 });
  });
  it("retire le statut si on reclique dessus", () => {
    expect(basculer(e(f, "envie", 1), f, "envie", 100)).toBeNull();
  });
  it("efface la note quand on quitte « vu »", () => {
    expect(basculer(e(f, "vu", 1, 5), f, "envie", 100)?.note).toBeUndefined();
  });
  it("ne garde que les champs de l'instantané", () => {
    const r = basculer(undefined, { ...f, dureeMin: 120 } as FilmResume, "vu", 1);
    expect(r?.film).not.toHaveProperty("dureeMin");
  });
});

describe("import / export", () => {
  it("relit ce qu'il exporte", () => {
    const texte = JSON.stringify(versExport(carnet, new Date("2026-11-29T10:00:00Z")));
    const { entrees, ignorees } = lireImport(texte);
    expect(ignorees).toBe(0);
    expect(entrees).toEqual(carnet);
  });
  it("ignore les entrées invalides et la note d'un film non vu", () => {
    const texte = JSON.stringify({
      application: "carnet-de-film",
      version: 1,
      entrees: [
        { filmId: 1, statut: "envie", note: 5, majLe: 1, film: { id: 1, titre: "OK", genreIds: [] } },
        { filmId: 2, statut: "inconnu", majLe: 1, film: { id: 2, titre: "KO", genreIds: [] } },
        { filmId: 3, statut: "vu", majLe: 1, film: { id: 99, titre: "id incohérent", genreIds: [] } },
        "n'importe quoi",
      ],
    });
    const { entrees, ignorees } = lireImport(texte);
    expect(entrees).toHaveLength(1);
    expect(entrees[0]?.note).toBeUndefined();
    expect(ignorees).toBe(3);
  });
  it("refuse un fichier qui n'est pas une sauvegarde", () => {
    expect(() => lireImport("pas du json")).toThrow(/JSON valide/);
    expect(() => lireImport(JSON.stringify({ entrees: [] }))).toThrow(/sauvegarde/);
  });
});
