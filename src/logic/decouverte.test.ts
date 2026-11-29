import { describe, expect, it } from "vitest";
import type { FilmResume } from "../types";
import {
  aUnePageSuivante,
  cleSource,
  decoderChoix,
  filtreDispoPossible,
  fusionnerSansDoublons,
  genresParNom,
  libelleSource,
  PAGE_MAX_TMDB,
  requeteTmdb,
} from "./decouverte";

const film = (id: number, titre = `Film ${id}`): FilmResume => ({ id, titre, genreIds: [] });

describe("genresParNom", () => {
  it("trie par nom en ordre alphabétique français, sans toucher la Map", () => {
    const genres = new Map([
      [878, "Science-Fiction"],
      [18, "Drame"],
      [12, "Aventure"],
      [99, "Écologie"],
    ]);
    expect(genresParNom(genres)).toEqual([
      [12, "Aventure"],
      [18, "Drame"],
      [99, "Écologie"],
      [878, "Science-Fiction"],
    ]);
    expect([...genres.keys()]).toEqual([878, 18, 12, 99]);
  });
});

describe("decoderChoix", () => {
  it("reconnaît les listes fixes et les genres", () => {
    expect(decoderChoix("mieux_notes")).toEqual({ type: "mieux_notes" });
    expect(decoderChoix("genre:28")).toEqual({ type: "genre", genreId: 28 });
  });

  it("retombe sur les populaires pour une valeur inconnue", () => {
    expect(decoderChoix("n'importe quoi")).toEqual({ type: "populaires" });
    expect(decoderChoix("genre:abc")).toEqual({ type: "populaires" });
  });
});

describe("cleSource", () => {
  it("distingue chaque source", () => {
    const cles = [
      cleSource({ type: "populaires" }),
      cleSource({ type: "a_l_affiche" }),
      cleSource({ type: "genre", genreId: 28 }),
      cleSource({ type: "genre", genreId: 35 }),
      cleSource({ type: "recherche", requete: "amelie" }),
    ];
    expect(new Set(cles).size).toBe(cles.length);
  });

  it("inclut le filtre et les plateformes triées, seulement quand le filtre s'applique", () => {
    expect(cleSource({ type: "populaires" }, [])).toBe(cleSource({ type: "populaires" }));
    expect(cleSource({ type: "populaires" }, [119, 8])).toBe(cleSource({ type: "populaires" }, [8, 119, 8]));
    expect(cleSource({ type: "populaires" }, [8])).not.toBe(cleSource({ type: "populaires" }));
    expect(cleSource({ type: "populaires" }, [8])).not.toBe(cleSource({ type: "populaires" }, [8, 119]));
    expect(cleSource({ type: "genre", genreId: 35 }, [8])).not.toBe(cleSource({ type: "genre", genreId: 35 }));
    expect(cleSource({ type: "a_l_affiche" }, [8])).toBe(cleSource({ type: "a_l_affiche" }));
    expect(cleSource({ type: "recherche", requete: "x" }, [8])).toBe(cleSource({ type: "recherche", requete: "x" }));
  });
});

describe("filtreDispoPossible", () => {
  it("vaut pour les populaires, les mieux notés et les genres", () => {
    expect(filtreDispoPossible({ type: "populaires" })).toBe(true);
    expect(filtreDispoPossible({ type: "mieux_notes" })).toBe(true);
    expect(filtreDispoPossible({ type: "genre", genreId: 1 })).toBe(true);
    expect(filtreDispoPossible({ type: "a_l_affiche" })).toBe(false);
    expect(filtreDispoPossible({ type: "prochainement" })).toBe(false);
    expect(filtreDispoPossible({ type: "recherche", requete: "x" })).toBe(false);
  });
});

describe("libelleSource", () => {
  const genres = new Map([[28, "Action"]]);
  it("donne un titre lisible", () => {
    expect(libelleSource({ type: "mieux_notes" }, genres)).toBe("Les mieux notés");
    expect(libelleSource({ type: "genre", genreId: 28 }, genres)).toBe("Genre : Action");
    expect(libelleSource({ type: "recherche", requete: "dune" }, genres)).toBe("Résultats pour « dune »");
  });
});

describe("requeteTmdb", () => {
  it("cible le bon point d'accès pour les listes, avec la région FR", () => {
    expect(requeteTmdb({ type: "populaires" }, 2)).toEqual({ chemin: "/movie/popular", params: { region: "FR", page: "2" } });
    expect(requeteTmdb({ type: "mieux_notes" }, 1).chemin).toBe("/movie/top_rated");
    expect(requeteTmdb({ type: "a_l_affiche" }, 1).chemin).toBe("/movie/now_playing");
    expect(requeteTmdb({ type: "prochainement" }, 1).chemin).toBe("/movie/upcoming");
  });

  it("utilise discover pour un genre, trié par popularité et sans contenu adulte", () => {
    expect(requeteTmdb({ type: "genre", genreId: 35 }, 3)).toEqual({
      chemin: "/discover/movie",
      params: { with_genres: "35", sort_by: "popularity.desc", include_adult: "false", page: "3" },
    });
  });

  it("pagine la recherche", () => {
    expect(requeteTmdb({ type: "recherche", requete: "  dune " }, 4)).toEqual({
      chemin: "/search/movie",
      params: { query: "dune", include_adult: "false", page: "4" },
    });
  });

  it("filtre par mes plateformes d'abonnement via discover", () => {
    expect(requeteTmdb({ type: "populaires" }, 2, [119, 8])).toEqual({
      chemin: "/discover/movie",
      params: {
        with_watch_providers: "8|119",
        watch_region: "FR",
        with_watch_monetization_types: "flatrate",
        sort_by: "popularity.desc",
        include_adult: "false",
        page: "2",
      },
    });
    const notes = requeteTmdb({ type: "mieux_notes" }, 1, [8]).params;
    expect(notes.sort_by).toBe("vote_average.desc");
    expect(notes["vote_count.gte"]).toBe("300");
    const genre = requeteTmdb({ type: "genre", genreId: 35 }, 1, [8]).params;
    expect(genre.with_genres).toBe("35");
    expect(genre.with_watch_providers).toBe("8");
  });

  it("ignore les plateformes quand le filtre ne s'applique pas ou qu'aucune n'est choisie", () => {
    expect(requeteTmdb({ type: "a_l_affiche" }, 1, [8])).toEqual(requeteTmdb({ type: "a_l_affiche" }, 1));
    expect(requeteTmdb({ type: "recherche", requete: "dune" }, 1, [8])).toEqual(requeteTmdb({ type: "recherche", requete: "dune" }, 1));
    expect(requeteTmdb({ type: "populaires" }, 1, [])).toEqual(requeteTmdb({ type: "populaires" }, 1));
  });

  it("borne la page entre 1 et 500", () => {
    expect(requeteTmdb({ type: "populaires" }, 0).params.page).toBe("1");
    expect(requeteTmdb({ type: "populaires" }, 9999).params.page).toBe(String(PAGE_MAX_TMDB));
  });
});

describe("aUnePageSuivante", () => {
  it("s'arrête à la dernière page ou à la limite de TMDB", () => {
    expect(aUnePageSuivante(0, 0)).toBe(false);
    expect(aUnePageSuivante(1, 3)).toBe(true);
    expect(aUnePageSuivante(3, 3)).toBe(false);
    expect(aUnePageSuivante(499, 40000)).toBe(true);
    expect(aUnePageSuivante(500, 40000)).toBe(false);
  });
});

describe("fusionnerSansDoublons", () => {
  it("ajoute les nouveaux films à la suite, sans doublons, dans l'ordre", () => {
    const r = fusionnerSansDoublons([film(1), film(2)], [film(2, "doublon"), film(3), film(3), film(4)]);
    expect(r.map((f) => f.id)).toEqual([1, 2, 3, 4]);
    expect(r[1]?.titre).toBe("Film 2");
  });

  it("ne modifie pas la liste d'origine", () => {
    const avant = [film(1)];
    fusionnerSansDoublons(avant, [film(2)]);
    expect(avant).toHaveLength(1);
  });
});
