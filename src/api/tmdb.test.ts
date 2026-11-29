import { describe, expect, it } from "vitest";
import {
  caracteristiquesFilm,
  chargerLotPourToi,
  chargerPage,
  disponibiliteFilm,
  listePlateformes,
  urlAffiche,
  urlLogo,
  versCaracteristiques,
  versDisponibilite,
  versFilm,
  versPlateformes,
} from "./tmdb";
import { CARACTERISTIQUES_DEMO, FILMS_DEMO, PLATEFORMES_DEMO, RECOMMANDATIONS_DEMO, rechercherDemo } from "./demo";
import { dispoChezMoi } from "../logic/plateformes";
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

describe("V5 : offres de visionnage", () => {
  const p = (provider_id: number, provider_name: string, display_priority: number, logo_path: string | null = null) => ({
    provider_id,
    provider_name,
    display_priority,
    logo_path,
  });

  it("garde les offres françaises, triées par importance et sans doublons, avec la durée et le lien", () => {
    const d = versDisponibilite(
      313369,
      {
        runtime: 128,
        "watch/providers": {
          results: {
            US: { flatrate: [p(15, "Hulu", 1)] },
            FR: {
              link: "https://www.themoviedb.org/movie/313369-la-la-land/watch?locale=FR",
              flatrate: [p(381, "Canal+", 9, "/c.jpg"), p(8, "Netflix", 0, "/n.jpg"), p(8, "Netflix", 0, "/n.jpg")],
              rent: [p(2, "Apple TV Store", 7)],
            },
          },
        },
      },
      5,
    );
    expect(d).toEqual({
      filmId: 313369,
      abonnement: [
        { id: 8, nom: "Netflix", logo: "/n.jpg" },
        { id: 381, nom: "Canal+", logo: "/c.jpg" },
      ],
      location: [{ id: 2, nom: "Apple TV Store" }],
      achat: [],
      lien: "https://www.themoviedb.org/movie/313369-la-la-land/watch?locale=FR",
      dureeMin: 128,
      majLe: 5,
    });
  });

  it("renvoie des groupes vides sans offre en France, et sans durée nulle", () => {
    expect(versDisponibilite(1, { runtime: 0, "watch/providers": { results: {} } }, 0)).toEqual({
      filmId: 1,
      abonnement: [],
      location: [],
      achat: [],
      majLe: 0,
    });
    expect(versDisponibilite(1, {}, 0).abonnement).toEqual([]);
  });

  it("trie la liste des plateformes par importance en France", () => {
    expect(
      versPlateformes([
        { ...p(337, "Disney Plus", 1), display_priorities: { FR: 5, US: 1 } },
        { ...p(8, "Netflix", 3), display_priorities: { FR: 0 } },
        p(999, "Sans priorité FR", 2),
      ]).map((x) => x.id),
    ).toEqual([8, 999, 337]);
  });

  it("construit l'adresse d'un logo", () => {
    expect(urlLogo("/n.jpg")).toBe("https://image.tmdb.org/t/p/w92/n.jpg");
    expect(urlLogo(undefined)).toBeUndefined();
  });

  it("en démo : offres et durées pour les 8 films, plateformes de démo", async () => {
    expect(await listePlateformes()).toBe(PLATEFORMES_DEMO);
    expect(PLATEFORMES_DEMO.every((x) => x.id < 0 && !x.logo)).toBe(true);
    for (const f of FILMS_DEMO) {
      const d = await disponibiliteFilm(f.id);
      expect(d.filmId).toBe(f.id);
      expect(d.dureeMin).toBe(f.dureeMin);
      expect(d.dureeMin).toBeGreaterThan(0);
    }
  });

  it("en démo : le filtre par plateformes écarte des films, et chaque plateforme d'abonnement en écarte au moins un", async () => {
    const tous = (await chargerPage({ type: "populaires" }, 1)).films;
    for (const pf of PLATEFORMES_DEMO) {
      const filtres = (await chargerPage({ type: "populaires" }, 1, undefined, [pf.id])).films;
      expect(filtres.length).toBeLessThan(tous.length);
      for (const f of filtres) expect(dispoChezMoi(await disponibiliteFilm(f.id), new Set([pf.id]))).toBe(true);
    }
    const netflix = PLATEFORMES_DEMO.find((x) => x.nom === "Netflix")!.id;
    expect((await chargerPage({ type: "populaires" }, 1, undefined, [netflix])).films.map((f) => f.id)).toEqual([-1, -3, -7]);
    // Sans effet sur une recherche
    expect((await chargerPage({ type: "recherche", requete: "a" }, 1, undefined, [netflix])).films).toEqual(
      (await chargerPage({ type: "recherche", requete: "a" }, 1)).films,
    );
  });
});
