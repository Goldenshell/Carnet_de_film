import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { basculerStatut, CarnetDB, exporterJson, importerJson, noter, retirer } from "./db";
import type { FilmResume } from "./types";

const film: FilmResume = { id: 42, titre: "La La Land", annee: 2016, genreIds: [10749] };
let base: CarnetDB;

beforeEach(() => {
  base = new CarnetDB(`test-${Math.random()}`);
});
afterEach(async () => {
  await base.delete();
});

describe("couche de données", () => {
  it("pose puis retire un statut", async () => {
    await basculerStatut(film, "envie", base);
    expect((await base.entrees.get(42))?.statut).toBe("envie");
    await basculerStatut(film, "envie", base);
    expect(await base.entrees.get(42)).toBeUndefined();
  });

  it("change de statut sans créer de doublon", async () => {
    await basculerStatut(film, "envie", base);
    await basculerStatut(film, "vu", base);
    expect(await base.entrees.count()).toBe(1);
    expect((await base.entrees.get(42))?.statut).toBe("vu");
  });

  it("note un film vu, et efface la note si on reclique dessus", async () => {
    await basculerStatut(film, "vu", base);
    await noter(42, 4, base);
    expect((await base.entrees.get(42))?.note).toBe(4);
    await noter(42, 4, base);
    expect((await base.entrees.get(42))?.note).toBeUndefined();
  });

  it("refuse de noter un film qui n'est pas « vu »", async () => {
    await basculerStatut(film, "envie", base);
    await noter(42, 5, base);
    expect((await base.entrees.get(42))?.note).toBeUndefined();
  });

  it("efface la note quand le film quitte « vu »", async () => {
    await basculerStatut(film, "vu", base);
    await noter(42, 5, base);
    await basculerStatut(film, "pas_pour_moi", base);
    expect((await base.entrees.get(42))?.note).toBeUndefined();
  });

  it("exporte puis réimporte le carnet dans une base vide", async () => {
    await basculerStatut(film, "vu", base);
    await noter(42, 3, base);
    const json = await exporterJson(base);
    await retirer(42, base);
    expect(await base.entrees.count()).toBe(0);
    expect(await importerJson(json, base)).toEqual({ importees: 1, ignorees: 0 });
    expect(await base.entrees.get(42)).toMatchObject({ statut: "vu", note: 3, film: { titre: "La La Land" } });
  });
});
