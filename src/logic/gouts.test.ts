import { describe, expect, it } from "vitest";
import type { Caracteristiques, EntreeCarnet, FilmResume, Note, Statut } from "../types";
import {
  assezDeGouts,
  classer,
  clePiste,
  construireProfil,
  explication,
  filmsAAnalyser,
  planPourToi,
  poidsEntree,
  prochainLot,
  requetePiste,
  scorer,
  type Graine,
  type Piste,
} from "./gouts";

const film = (id: number, genreIds: number[] = []): FilmResume => ({ id, titre: `Film ${id}`, genreIds });
const entree = (id: number, statut: Statut, note?: Note, genreIds: number[] = [], majLe = id): EntreeCarnet => ({
  filmId: id,
  statut,
  majLe,
  film: film(id, genreIds),
  ...(note ? { note } : {}),
});
const caracs = (id: number, realisateurs: [number, string][], motsCles: number[] = []): Caracteristiques => ({
  filmId: id,
  realisateurs: realisateurs.map(([rid, nom]) => ({ id: rid, nom })),
  motsCles: motsCles.map((m) => ({ id: m, nom: `mot ${m}` })),
  majLe: 0,
});
const carte = (...c: Caracteristiques[]) => new Map(c.map((x) => [x.filmId, x]));
const SF = 878;
const DRAME = 18;
const HORREUR = 27;
const noms = new Map([
  [SF, "Science-Fiction"],
  [DRAME, "Drame"],
]);

describe("poidsEntree", () => {
  it("pondère selon le statut et la note, 3 étoiles étant neutre", () => {
    expect(poidsEntree(entree(1, "vu", 5))).toBe(2);
    expect(poidsEntree(entree(1, "vu", 3))).toBe(0);
    expect(poidsEntree(entree(1, "vu", 1))).toBe(-2);
    expect(poidsEntree(entree(1, "vu"))).toBe(0.5);
    expect(poidsEntree(entree(1, "envie"))).toBe(1);
    expect(poidsEntree(entree(1, "pas_pour_moi"))).toBe(-1.5);
  });
});

describe("assezDeGouts", () => {
  it("demande au moins 3 films aimés ou tentants", () => {
    expect(assezDeGouts([entree(1, "vu"), entree(2, "envie"), entree(3, "pas_pour_moi"), entree(4, "vu", 3)])).toBe(false);
    expect(assezDeGouts([entree(1, "vu"), entree(2, "envie"), entree(3, "vu", 4)])).toBe(true);
  });
});

describe("construireProfil", () => {
  it("donne un goût moyen par genre, lissé, et négatif pour un genre rejeté", () => {
    const p = construireProfil(
      [entree(1, "vu", 5, [SF]), entree(2, "vu", 5, [SF]), entree(3, "pas_pour_moi", undefined, [HORREUR])],
      new Map(),
    );
    expect(p.genres.get(SF)).toBeCloseTo(4 / 4);
    expect(p.genres.get(HORREUR)).toBeCloseTo(-1.5 / 3);
  });

  it("un genre très fréquent mais tiède ne passe pas devant un genre adoré", () => {
    const tiedes = [1, 2, 3, 4, 5, 6].map((i) => entree(i, "vu", undefined, [DRAME]));
    const p = construireProfil([...tiedes, entree(10, "vu", 5, [SF]), entree(11, "vu", 5, [SF])], new Map());
    expect(p.genres.get(SF)!).toBeGreaterThan(p.genres.get(DRAME)!);
  });

  it("garde les graines aimées ou tentantes, de la plus forte à la plus faible, jamais les rejetées", () => {
    const p = construireProfil(
      [entree(1, "vu"), entree(2, "vu", 5), entree(3, "envie"), entree(4, "pas_pour_moi"), entree(5, "vu", 2), entree(6, "vu", 3)],
      new Map(),
    );
    expect(p.graines.map((g) => [g.film.id, g.aime])).toEqual([
      [2, true],
      [3, false],
      [1, true],
    ]);
  });

  it("additionne réalisateurs et mots-clés, avec le film aimé le plus fort comme exemple", () => {
    const p = construireProfil(
      [entree(1, "vu", 4), entree(2, "vu", 5), entree(3, "pas_pour_moi")],
      carte(caracs(1, [[7, "Denis Villeneuve"]], [50]), caracs(2, [[7, "Denis Villeneuve"]], [50]), caracs(3, [[7, "Denis Villeneuve"]])),
    );
    const r = p.realisateurs.get(7)!;
    expect(r.poids).toBeCloseTo(1 + 2 - 1.5);
    expect(r.positifs).toBe(2);
    expect(r.meilleur?.film.id).toBe(2);
    expect(p.motsCles.get(50)?.positifs).toBe(2);
  });
});

describe("planPourToi", () => {
  const profil = construireProfil(
    [entree(1, "vu", 5, [SF]), entree(2, "vu", 4, [SF]), entree(3, "envie", undefined, [DRAME]), entree(4, "vu", 5)],
    carte(caracs(1, [[7, "Denis Villeneuve"]], [50]), caracs(2, [[7, "Denis Villeneuve"]], [50]), caracs(4, [[8, "Seul"]], [60])),
  );

  it("entremêle films, réalisateurs, mots-clés et genres, sans piste trop faible", () => {
    expect(planPourToi(profil).map(clePiste)).toEqual([
      "film:4",
      "realisateur:7",
      "film:1",
      "motCle:50",
      "film:3",
      "genre:878",
      "film:2",
      "genre:18",
    ]);
  });

  it("un profil vide ne donne aucune piste", () => {
    expect(planPourToi(construireProfil([entree(1, "pas_pour_moi", undefined, [SF])], new Map()))).toEqual([]);
  });

  it("prochainLot saute les pistes déjà interrogées", () => {
    const plan = planPourToi(profil);
    expect(prochainLot(plan, new Set(["film:4", "motCle:50"]), 3).map(clePiste)).toEqual(["realisateur:7", "film:1", "film:3"]);
    expect(prochainLot(plan, new Set(plan.map(clePiste)), 3)).toEqual([]);
  });
});

describe("scorer et classer", () => {
  const profil = construireProfil(
    [entree(1, "vu", 5, [SF]), entree(2, "vu", 5, [SF]), entree(3, "pas_pour_moi", undefined, [HORREUR]), entree(4, "envie", undefined, [DRAME])],
    new Map(),
  );
  const [g1, g2] = profil.graines as [Graine, Graine];
  const parFilm = (g = g1): Piste => ({ type: "film", graine: g });

  it("un film recommandé par deux films aimés passe devant un film trouvé par le seul genre", () => {
    const deuxFois = scorer(film(10, [DRAME]), [parFilm(g1), parFilm(g2)], profil);
    const parGenre = scorer(film(11, [SF]), [{ type: "genre", genreId: SF }], profil);
    expect(deuxFois).toBeGreaterThan(parGenre);
  });

  it("classe, fusionne les doublons et écarte ce qui va contre les goûts", () => {
    const r = classer(
      [
        { piste: { type: "genre", genreId: SF }, films: [film(10, [SF]), film(12, [HORREUR])] },
        { piste: parFilm(), films: [film(11, [SF]), film(10, [SF])] },
      ],
      profil,
      noms,
    );
    expect(r.map((s) => s.film.id)).toEqual([10, 11]);
    expect(r[0]?.explication).toBe("Parce que tu as aimé Film 2");
  });
});

describe("explication", () => {
  const graineAimee = { film: film(1), poids: 2, aime: true };
  const graineTente = { film: film(2), poids: 1, aime: false };

  it("préfère un film aimé, puis un réalisateur, puis un film tentant, puis un mot-clé, puis le genre", () => {
    const real: Piste = { type: "realisateur", realisateur: { id: 7, nom: "Agnès Varda" } };
    const mot: Piste = { type: "motCle", motCle: { id: 5, nom: "time travel" }, exemple: film(3) };
    expect(explication([real, { type: "film", graine: graineAimee }], noms)).toBe("Parce que tu as aimé Film 1");
    expect(explication([{ type: "film", graine: graineTente }, real], noms)).toBe("Parce que tu aimes les films de Agnès Varda");
    expect(explication([mot, { type: "film", graine: graineTente }], noms)).toBe("Proche de Film 2, qui te tente");
    expect(explication([{ type: "genre", genreId: SF }, mot], noms)).toBe("Dans la même veine que Film 3");
    expect(explication([{ type: "genre", genreId: SF }], noms)).toBe("Parce que tu aimes le genre Science-Fiction");
    expect(explication([{ type: "genre", genreId: 1 }], noms)).toBe("Selon tes goûts");
  });

  it("n'affiche jamais le nom d'un mot-clé (TMDB les donne en anglais)", () => {
    expect(explication([{ type: "motCle", motCle: { id: 5, nom: "time travel" }, exemple: film(3) }], noms)).not.toContain("time");
  });
});

describe("filmsAAnalyser", () => {
  it("prend les films les plus parlants d'abord et saute les neutres et ceux déjà faits", () => {
    const entrees = [entree(1, "vu", undefined, [], 10), entree(2, "vu", 5), entree(3, "vu", 3), entree(4, "pas_pour_moi"), entree(5, "envie")];
    expect(filmsAAnalyser(entrees, new Set([5]), 10).map((f) => f.id)).toEqual([2, 4, 1]);
    expect(filmsAAnalyser(entrees, new Set(), 2).map((f) => f.id)).toEqual([2, 4]);
  });
});

describe("requetePiste", () => {
  it("interroge les recommandations d'un film, ou discover filtré par réalisateur, mot-clé ou genre", () => {
    expect(requetePiste({ type: "film", graine: { film: film(550), poids: 2, aime: true } }).chemin).toBe("/movie/550/recommendations");
    expect(requetePiste({ type: "realisateur", realisateur: { id: 7, nom: "x" } }).params).toMatchObject({ with_crew: "7", sort_by: "popularity.desc" });
    expect(requetePiste({ type: "motCle", motCle: { id: 5, nom: "x" }, exemple: film(1) }).params).toMatchObject({ with_keywords: "5" });
    expect(requetePiste({ type: "genre", genreId: SF })).toMatchObject({ chemin: "/discover/movie", params: { with_genres: "878" } });
  });
});
