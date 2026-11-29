import { describe, expect, it } from "vitest";
import type { Caracteristiques, EntreeCarnet, FilmResume, Note, Statut } from "../types";
import { statistiques } from "./stats";

const film = (id: number, extra: Partial<FilmResume> = {}): FilmResume => ({ id, titre: `Film ${id}`, genreIds: [], ...extra });
const e = (f: FilmResume, statut: Statut, note?: Note): EntreeCarnet => ({ filmId: f.id, statut, majLe: f.id, film: f, ...(note ? { note } : {}) });
const genres = new Map([
  [18, "Drame"],
  [35, "Comédie"],
  [28, "Action"],
]);
const real = (filmId: number, ...noms: [number, string][]): Caracteristiques => ({
  filmId,
  motsCles: [],
  realisateurs: noms.map(([id, nom]) => ({ id, nom })),
  majLe: 1,
});

describe("statistiques", () => {
  it("carnet vide : tout à zéro", () => {
    const s = statistiques([], genres, []);
    expect(s.total).toBe(0);
    expect(s.notes).toEqual({ nb: 0, moyenne: null, repartition: [0, 0, 0, 0, 0] });
    expect([s.genres, s.decennies, s.realisateurs.liste]).toEqual([[], [], []]);
  });

  it("compte par statut et calcule la moyenne des notes à une décimale", () => {
    const s = statistiques(
      [e(film(1), "vu", 5), e(film(2), "vu", 4), e(film(3), "vu", 4), e(film(4), "vu"), e(film(5), "envie"), e(film(6), "pas_pour_moi")],
      genres,
      [],
    );
    expect(s.total).toBe(6);
    expect(s.parStatut).toEqual({ vu: 4, envie: 1, pas_pour_moi: 1 });
    expect(s.notes).toEqual({ nb: 3, moyenne: 4.3, repartition: [0, 0, 0, 2, 1] });
  });

  it("classe les genres des films vus, ignore les genres inconnus et les autres statuts", () => {
    const s = statistiques(
      [
        e(film(1, { genreIds: [18, 35] }), "vu", 4),
        e(film(2, { genreIds: [18, 999] }), "vu", 2),
        e(film(3, { genreIds: [18] }), "vu"),
        e(film(4, { genreIds: [35, 28] }), "envie"),
      ],
      genres,
      [],
    );
    expect(s.genres).toEqual([
      { id: 18, nom: "Drame", nb: 3, moyenne: 3 },
      { id: 35, nom: "Comédie", nb: 1, moyenne: 4 },
    ]);
  });

  it("garde 5 genres au plus", () => {
    const noms = new Map([1, 2, 3, 4, 5, 6].map((i) => [i, `G${i}`]));
    const s = statistiques([e(film(1, { genreIds: [1, 2, 3, 4, 5, 6] }), "vu")], noms, []);
    expect(s.genres).toHaveLength(5);
  });

  it("répartit les films vus par décennie, sans trou, en écartant ceux sans année", () => {
    const s = statistiques(
      [
        e(film(1, { annee: 1972 }), "vu"),
        e(film(2, { annee: 1999 }), "vu"),
        e(film(3, { annee: 1990 }), "vu"),
        e(film(4), "vu"),
        e(film(5, { annee: 2020 }), "envie"),
      ],
      genres,
      [],
    );
    expect(s.decennies).toEqual([
      { decennie: 1970, nb: 1 },
      { decennie: 1980, nb: 0 },
      { decennie: 1990, nb: 2 },
    ]);
  });

  it("ne garde que les réalisateurs d'au moins 2 films vus analysés", () => {
    const s = statistiques(
      [e(film(1), "vu"), e(film(2), "vu"), e(film(3), "vu"), e(film(4), "vu"), e(film(5), "envie")],
      genres,
      [
        real(1, [10, "Agnès Varda"], [11, "Jacques Demy"]),
        real(2, [10, "Agnès Varda"]),
        real(3, [11, "Jacques Demy"], [11, "Jacques Demy"]),
        real(5, [10, "Agnès Varda"]),
      ],
    );
    expect(s.realisateurs.analyses).toBe(3);
    expect(s.realisateurs.vus).toBe(4);
    expect(s.realisateurs.liste).toEqual([
      { id: 10, nom: "Agnès Varda", nb: 2 },
      { id: 11, nom: "Jacques Demy", nb: 2 },
    ]);
  });
});
