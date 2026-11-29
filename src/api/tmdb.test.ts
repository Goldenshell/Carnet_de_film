import { describe, expect, it } from "vitest";
import { caracteristiquesFilm, chargerLotPourToi, chargerPage, urlAffiche, versCaracteristiques, versFilm } from "./tmdb";
import { CARACTERISTIQUES_DEMO, FILMS_DEMO, RECOMMANDATIONS_DEMO, rechercherDemo } from "./demo";
import { construireProfil } from "../logic/gouts";
import type { EntreeCarnet } from "../types";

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

  it("renvoie une seule page pour les listes, les genres et la recherche", async () => {
    expect(await chargerPage({ type: "mieux_notes" }, 1)).toMatchObject({ page: 1, totalPages: 1 });
    expect((await chargerPage({ type: "populaires" }, 1)).films).toHaveLength(8);
    const romance = await chargerPage({ type: "genre", genreId: 10749 }, 1);
    expect(romance.films.length).toBeGreaterThan(0);
    expect(romance.films.every((f) => f.genreIds.includes(10749))).toBe(true);
    expect((await chargerPage({ type: "recherche", requete: "amelie" }, 1)).films.map((f) => f.id)).toEqual([-4]);
  });
});

describe("V3 : caractéristiques", () => {
  it("garde les mots-clés et les seuls réalisateurs, sans doublons", () => {
    const c = versCaracteristiques(
      1726,
      {
        keywords: { keywords: [{ id: 9715, name: "superhero" }, { id: 9715, name: "superhero" }] },
        credits: {
          crew: [
            { id: 15277, name: "Jon Favreau", job: "Director" },
            { id: 15277, name: "Jon Favreau", job: "Executive Producer" },
            { id: 99, name: "Quelqu'un", job: "Screenplay" },
          ],
        },
      },
      5,
    );
    expect(c).toEqual({ filmId: 1726, motsCles: [{ id: 9715, nom: "superhero" }], realisateurs: [{ id: 15277, nom: "Jon Favreau" }], majLe: 5 });
  });

  it("supporte une réponse sans mots-clés ni équipe", () => {
    expect(versCaracteristiques(1, {}, 0)).toMatchObject({ motsCles: [], realisateurs: [] });
  });

  it("les données de démo couvrent les 8 films et ne recommandent que des films de démo", async () => {
    const ids = new Set(FILMS_DEMO.map((f) => f.id));
    for (const f of FILMS_DEMO) {
      expect(CARACTERISTIQUES_DEMO[f.id]?.realisateurs.length).toBeGreaterThan(0);
      expect(RECOMMANDATIONS_DEMO[f.id]?.every((id) => ids.has(id) && id !== f.id)).toBe(true);
    }
    expect((await caracteristiquesFilm(-5)).realisateurs[0]?.nom).toBe("Richard Curtis");
  });
});

describe("V3 : Pour toi en démo", () => {
  const vu = (i: number): EntreeCarnet => {
    const film = FILMS_DEMO[i]!;
    return { filmId: film.id, statut: "vu", note: 5, majLe: i, film };
  };

  it("propose des films expliqués, lot par lot, jusqu'à épuiser le plan", async () => {
    const entrees = [vu(0), vu(4), vu(7)];
    const caracs = new Map(await Promise.all(entrees.map(async (e) => [e.filmId, await caracteristiquesFilm(e.filmId)] as const)));
    const profil = construireProfil(entrees, caracs);
    const faites = new Set<string>();
    const noms = new Map([[10749, "Romance"]]);

    const premier = await chargerLotPourToi(profil, faites, noms);
    expect(premier.lot).toHaveLength(3);
    expect(premier.reste).toBe(true);
    expect(premier.suggestions.length).toBeGreaterThan(0);
    expect(premier.suggestions[0]?.explication).toMatch(/^Parce que tu as aimé /);

    let n = 0;
    for (let r = premier; r.reste; n++) {
      r.lot.forEach((c) => faites.add(c));
      r = await chargerLotPourToi(profil, faites, noms);
      expect(n).toBeLessThan(10);
      if (!r.reste) r.lot.forEach((c) => faites.add(c));
    }
    expect((await chargerLotPourToi(profil, faites, noms)).lot).toEqual([]);
  });
});
