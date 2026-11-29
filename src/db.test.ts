import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ajouterVus,
  basculerStatut,
  CarnetDB,
  enregistrerCaracteristiques,
  exporterJson,
  importerJson,
  noter,
  poserStatut,
  restaurerEntree,
  retirer,
  validerDemarrage,
} from "./db";
import { REGLAGE_DEMARRAGE } from "./logic/tri";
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

describe("V2", () => {
  it("garde le carnet lors du passage de la base v1 à la v2", async () => {
    const nom = `migration-${Math.random()}`;
    const v1 = new Dexie(nom);
    v1.version(1).stores({ entrees: "filmId, statut, majLe" });
    await v1.table("entrees").put({ filmId: 42, statut: "vu", note: 4, majLe: 1, film });
    v1.close();

    const v2 = new CarnetDB(nom);
    expect(await v2.entrees.get(42)).toMatchObject({ statut: "vu", note: 4 });
    await v2.reglages.put({ cle: "demarrageFait", valeur: true });
    expect((await v2.reglages.get("demarrageFait"))?.valeur).toBe(true);
    await v2.delete();
  });

  it("poserStatut ne retire jamais le statut et renvoie l'entrée d'avant", async () => {
    expect(await poserStatut(film, "envie", base)).toBeUndefined();
    const avant = await poserStatut(film, "envie", base);
    expect(avant?.statut).toBe("envie");
    expect((await base.entrees.get(42))?.statut).toBe("envie");
  });

  it("annuler supprime un film qui n'était pas dans le carnet", async () => {
    const avant = await poserStatut(film, "vu", base);
    await restaurerEntree(42, avant, base);
    expect(await base.entrees.get(42)).toBeUndefined();
  });

  it("annuler remet l'entrée d'avant à l'identique, note comprise", async () => {
    await basculerStatut(film, "vu", base);
    await noter(42, 5, base);
    const avant = await poserStatut(film, "pas_pour_moi", base);
    await restaurerEntree(42, avant, base);
    expect(await base.entrees.get(42)).toEqual(avant);
    expect(avant?.note).toBe(5);
  });

  it("ajouterVus garde le statut et la note des films déjà présents", async () => {
    await basculerStatut(film, "envie", base);
    const autre: FilmResume = { id: 7, titre: "Amélie", genreIds: [] };
    expect(await ajouterVus([film, autre], base)).toBe(1);
    expect((await base.entrees.get(42))?.statut).toBe("envie");
    expect(await base.entrees.get(7)).toMatchObject({ statut: "vu" });
  });

  it("validerDemarrage écrit les films et le réglage ensemble", async () => {
    expect(await validerDemarrage([film], base)).toBe(1);
    expect((await base.entrees.get(42))?.statut).toBe("vu");
    expect((await base.reglages.get(REGLAGE_DEMARRAGE))?.valeur).toBe(true);
  });

  it("validerDemarrage sans film retient quand même l'écran comme fait", async () => {
    expect(await validerDemarrage([], base)).toBe(0);
    expect(await base.entrees.count()).toBe(0);
    expect((await base.reglages.get(REGLAGE_DEMARRAGE))?.valeur).toBe(true);
  });

  it("poserStatut de « vu » vers « envie » retire la note", async () => {
    await poserStatut(film, "vu", base);
    await noter(42, 4, base);
    await poserStatut(film, "envie", base);
    expect(await base.entrees.get(42)).not.toHaveProperty("note");
  });
});

describe("V3", () => {
  it("garde carnet et réglages lors du passage de la base v2 à la v3", async () => {
    const nom = `migration3-${Math.random()}`;
    const v2 = new Dexie(nom);
    v2.version(2).stores({ entrees: "filmId, statut, majLe", reglages: "cle" });
    await v2.table("entrees").put({ filmId: 42, statut: "vu", note: 5, majLe: 1, film });
    await v2.table("reglages").put({ cle: REGLAGE_DEMARRAGE, valeur: true });
    v2.close();

    const v3 = new CarnetDB(nom);
    expect(await v3.entrees.get(42)).toMatchObject({ statut: "vu", note: 5 });
    expect((await v3.reglages.get(REGLAGE_DEMARRAGE))?.valeur).toBe(true);
    await enregistrerCaracteristiques({ filmId: 42, motsCles: [{ id: 1, nom: "jazz" }], realisateurs: [], majLe: 2 }, v3);
    expect((await v3.caracteristiques.get(42))?.motsCles).toHaveLength(1);
    await v3.delete();
  });

  it("la sauvegarde JSON ne contient que le carnet, pas le cache", async () => {
    await basculerStatut(film, "vu", base);
    await enregistrerCaracteristiques({ filmId: 42, motsCles: [], realisateurs: [{ id: 3, nom: "Damien Chazelle" }], majLe: 2 }, base);
    const json = await exporterJson(base);
    expect(json).not.toContain("Chazelle");
    expect(JSON.parse(json).entrees).toHaveLength(1);
  });
});
