import { describe, expect, it } from "vitest";
import { urlAffiche, versFilm } from "./tmdb";
import { rechercherDemo } from "./demo";

describe("versFilm", () => {
  it("convertit un résultat de recherche TMDB", () => {
    expect(
      versFilm({
        id: 313369,
        title: "La La Land",
        original_title: "La La Land",
        release_date: "2016-11-29",
        poster_path: "/abc.jpg",
        genre_ids: [35, 18],
        overview: "  Un résumé.  ",
      }),
    ).toEqual({
      id: 313369,
      titre: "La La Land",
      titreOriginal: undefined,
      annee: 2016,
      affiche: "/abc.jpg",
      genreIds: [35, 18],
      resume: "Un résumé.",
      dureeMin: undefined,
    });
  });

  it("gère les détails (genres objets, durée) et les champs vides", () => {
    const f = versFilm({
      id: 1,
      title: "Il était temps",
      original_title: "About Time",
      release_date: "",
      poster_path: null,
      genres: [{ id: 10749, name: "Romance" }],
      overview: "",
      runtime: 123,
    });
    expect(f).toMatchObject({ titreOriginal: "About Time", genreIds: [10749], dureeMin: 123 });
    expect(f.annee).toBeUndefined();
    expect(f.affiche).toBeUndefined();
    expect(f.resume).toBeUndefined();
  });
});

describe("urlAffiche", () => {
  it("construit l'URL d'image ou renvoie undefined", () => {
    expect(urlAffiche("/x.jpg", "w185")).toBe("https://image.tmdb.org/t/p/w185/x.jpg");
    expect(urlAffiche(undefined)).toBeUndefined();
  });
});

describe("mode démo", () => {
  it("cherche sans tenir compte des accents, y compris dans le titre original", () => {
    expect(rechercherDemo("amelie").map((f) => f.id)).toEqual([-4]);
    expect(rechercherDemo("about").map((f) => f.id)).toEqual([-5]);
    expect(rechercherDemo("")).toHaveLength(8);
  });
});
