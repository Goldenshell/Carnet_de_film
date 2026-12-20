import { describe, expect, it } from "vitest";
import type { EntreeCarnet, FilmResume } from "../types";
import { basculer, compterParStatut, filtrer, FILTRES_PAR_DEFAUT, fusionner, lireImport, trier, versExport } from "./carnet";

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
  it("garde les dates de visionnage seulement si le film reste « vu », et la note perso toujours", () => {
    const vu: EntreeCarnet = { ...e(f, "vu", 1, 4), vuesLe: ["2026-03-12"], commentaire: "Revoir en VO" };
    const envie = basculer(vu, f, "envie", 100);
    expect(envie?.vuesLe).toBeUndefined();
    expect(envie?.commentaire).toBe("Revoir en VO");
    const encoreVu = basculer({ ...vu, statut: "pas_pour_moi" }, f, "vu", 100);
    expect(encoreVu?.vuesLe).toEqual(["2026-03-12"]);
    expect(basculer(undefined, f, "vu", 100)?.vuesLe).toBeUndefined();
  });
  it("garde la marque « résumé en anglais » dans l'instantané", () => {
    const r = basculer(undefined, { ...f, resume: "An overview.", resumeEnAnglais: true }, "envie", 1);
    expect(r?.film.resumeEnAnglais).toBe(true);
  });
});

describe("import / export", () => {
  it("relit ce qu'il exporte", () => {
    const texte = JSON.stringify(versExport(carnet, [{ filmId: 9, retireLe: 50 }], new Date("2026-11-29T10:00:00Z")));
    const { entrees, retraits, ignorees } = lireImport(texte);
    expect(ignorees).toBe(0);
    expect(entrees).toEqual(carnet);
    expect(retraits).toEqual([{ filmId: 9, retireLe: 50 }]);
  });
  it("n'exporte pas un retrait remplacé par une entrée plus récente", () => {
    const x = versExport(carnet, [{ filmId: 2, retireLe: 29 }, { filmId: 3, retireLe: 25 }]);
    expect(x.version).toBe(2);
    expect(x.retraits).toEqual([{ filmId: 3, retireLe: 25 }]);
  });
  it("accepte une sauvegarde de version 1 (sans retraits)", () => {
    const texte = JSON.stringify({ application: "carnet-de-film", version: 1, exporteLe: "x", entrees: carnet });
    expect(lireImport(texte)).toEqual({ entrees: carnet, retraits: [], ignorees: 0 });
  });
  it("compte les retraits invalides comme ignorés, et date à 0 une entrée sans date", () => {
    const texte = JSON.stringify({
      application: "carnet-de-film",
      version: 2,
      entrees: [{ filmId: 1, statut: "vu", film: { id: 1, titre: "Sans date", genreIds: [] } }],
      retraits: [{ filmId: 2, retireLe: 5 }, { filmId: "3", retireLe: 5 }, { filmId: 4 }],
    });
    const r = lireImport(texte);
    expect(r.entrees[0]?.majLe).toBe(0);
    expect(r.retraits).toEqual([{ filmId: 2, retireLe: 5 }]);
    expect(r.ignorees).toBe(2);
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
  it("relit la marque « résumé en anglais » seulement si elle vaut true et qu'il y a un résumé", () => {
    const entree = (filmId: number, film: Record<string, unknown>) => ({
      filmId,
      statut: "envie",
      majLe: 1,
      film: { id: filmId, titre: `F${filmId}`, genreIds: [], ...film },
    });
    const texte = JSON.stringify({
      application: "carnet-de-film",
      version: 2,
      entrees: [
        entree(1, { resume: "An overview.", resumeEnAnglais: true }),
        entree(2, { resume: "Un résumé.", resumeEnAnglais: "oui" }),
        entree(3, { resumeEnAnglais: true }),
      ],
      retraits: [],
    });
    const { entrees } = lireImport(texte);
    expect(entrees.map((x) => x.film.resumeEnAnglais)).toEqual([true, undefined, undefined]);
  });
  it("relit les dates de visionnage valides d'un film vu et la note perso", () => {
    const base = { majLe: 1, film: { titre: "F", genreIds: [] } };
    const texte = JSON.stringify({
      application: "carnet-de-film",
      version: 2,
      entrees: [
        { ...base, filmId: 1, film: { ...base.film, id: 1 }, statut: "vu", vuesLe: ["2026-03-12", "2025-01-01", "2026-03-12", "2027-01-01", "2026-02-30", 5], commentaire: "  Génial  " },
        { ...base, filmId: 2, film: { ...base.film, id: 2 }, statut: "envie", vuesLe: ["2026-03-12"], commentaire: "   " },
        { ...base, filmId: 3, film: { ...base.film, id: 3 }, statut: "vu", vuesLe: "2026-03-12" },
      ],
      retraits: [],
    });
    const { entrees } = lireImport(texte, "2026-12-20");
    expect(entrees[0]).toMatchObject({ vuesLe: ["2025-01-01", "2026-03-12"], commentaire: "Génial" });
    expect(entrees[1]).not.toHaveProperty("vuesLe");
    expect(entrees[1]).not.toHaveProperty("commentaire");
    expect(entrees[2]).not.toHaveProperty("vuesLe");
  });
  it("refuse un fichier qui n'est pas une sauvegarde", () => {
    expect(() => lireImport("pas du json")).toThrow(/JSON valide/);
    expect(() => lireImport(JSON.stringify({ entrees: [] }))).toThrow(/sauvegarde/);
  });
});

describe("fusionner", () => {
  const f1 = film(1, "Un");
  const f2 = film(2, "Deux");
  const f3 = film(3, "Trois");

  it("ajoute les films absents et garde la version la plus récente de chaque film", () => {
    const r = fusionner([e(f1, "envie", 10), e(f2, "vu", 50, 4)], [], {
      entrees: [e(f1, "vu", 20, 5), e(f2, "vu", 40, 2), e(f3, "envie", 5)],
      retraits: [],
    });
    expect(r.aPoser.map((x) => [x.filmId, x.statut])).toEqual([
      [1, "vu"],
      [3, "envie"],
    ]);
    expect([r.ajoutes, r.misAJour, r.retires, r.inchanges]).toEqual([1, 1, 0, 1]);
    expect(r.aRetirer).toEqual([]);
  });

  it("propage un retrait plus récent, et garde sa trace", () => {
    const r = fusionner([e(f1, "vu", 10)], [], { entrees: [], retraits: [{ filmId: 1, retireLe: 20 }] });
    expect(r.aRetirer).toEqual([1]);
    expect(r.retraitsAPoser).toEqual([{ filmId: 1, retireLe: 20 }]);
    expect(r.retires).toBe(1);
  });

  it("un vieux fichier ne fait pas revenir un film retiré ici depuis", () => {
    const r = fusionner([], [{ filmId: 1, retireLe: 30 }], { entrees: [e(f1, "vu", 10)], retraits: [] });
    expect(r.aPoser).toEqual([]);
    expect(r.inchanges).toBe(1);
  });

  it("un film remis dans le carnet après son retrait l'emporte sur ce retrait", () => {
    const ici = fusionner([e(f1, "envie", 40)], [], { entrees: [], retraits: [{ filmId: 1, retireLe: 30 }] });
    expect(ici.aRetirer).toEqual([]);
    const ailleurs = fusionner([], [{ filmId: 1, retireLe: 30 }], { entrees: [e(f1, "envie", 40)], retraits: [] });
    expect(ailleurs.aPoser.map((x) => x.filmId)).toEqual([1]);
    expect(ailleurs.ajoutes).toBe(1);
  });

  it("à égalité, le local l'emporte", () => {
    const r = fusionner([e(f1, "envie", 10)], [], { entrees: [e(f1, "vu", 10)], retraits: [{ filmId: 1, retireLe: 10 }] });
    expect([r.aPoser, r.aRetirer, r.inchanges]).toEqual([[], [], 1]);
  });

  it("un film en double dans le fichier : sa version la plus récente compte", () => {
    const r = fusionner([e(f1, "envie", 15)], [], {
      entrees: [e(f1, "vu", 20, 3), e(f1, "pas_pour_moi", 10)],
      retraits: [{ filmId: 1, retireLe: 12 }, { filmId: 1, retireLe: 18 }],
    });
    expect(r.aPoser.map((x) => x.statut)).toEqual(["vu"]);
    expect(r.misAJour).toBe(1);
  });

  it("note le retrait d'un film déjà absent ici, sans le compter comme retiré", () => {
    const r = fusionner([], [], { entrees: [], retraits: [{ filmId: 1, retireLe: 10 }] });
    expect(r.retraitsAPoser).toEqual([{ filmId: 1, retireLe: 10 }]);
    expect([r.retires, r.inchanges]).toEqual([0, 1]);
  });
});
