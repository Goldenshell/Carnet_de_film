import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ajouterVisionnage,
  ajouterVus,
  changerVisionnage,
  commenter,
  retirerVisionnage,
  basculerStatut,
  CarnetDB,
  enregistrerCaracteristiques,
  enregistrerDisponibilite,
  exporterJson,
  importerJson,
  lireMesPlateformes,
  noter,
  basculerMaPlateforme,
  poserPlateformes,
  poserStatut,
  restaurerEntree,
  retirer,
  validerDemarrage,
} from "./db";
import { REGLAGE_DEMARRAGE } from "./logic/tri";
import { jourLocal } from "./logic/journal";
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
    const autre = new CarnetDB(`autre-${Math.random()}`);
    expect(await importerJson(json, autre)).toEqual({ ajoutes: 1, misAJour: 0, retires: 0, inchanges: 0, ignorees: 0 });
    expect(await autre.entrees.get(42)).toMatchObject({ statut: "vu", note: 3, film: { titre: "La La Land" } });
    await autre.delete();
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

describe("V4 : synchronisation par fichier", () => {
  const attendre = () => new Promise((r) => setTimeout(r, 2));

  it("note un retrait quand on retire un film (second clic ou retirer), pas quand on annule un tri", async () => {
    await basculerStatut(film, "vu", base);
    await basculerStatut(film, "vu", base);
    expect(await base.entrees.get(42)).toBeUndefined();
    expect(await base.retraits.get(42)).toBeDefined();

    const autre = { ...film, id: 7 };
    await basculerStatut(autre, "envie", base);
    await retirer(7, base);
    expect(await base.retraits.get(7)).toBeDefined();

    const trie = { ...film, id: 8 };
    const avant = await poserStatut(trie, "envie", base);
    await restaurerEntree(8, avant, base);
    expect(await base.retraits.get(8)).toBeUndefined();
  });

  it("aller-retour : un vieux fichier ne défait pas les changements locaux, un retrait plus récent se propage", async () => {
    const f2 = { ...film, id: 43, titre: "Whiplash" };
    await basculerStatut(film, "vu", base);
    await basculerStatut(f2, "envie", base);
    const vieux = await exporterJson(base);
    await attendre();
    await noter(42, 5, base);
    await basculerStatut(f2, "envie", base); // retiré
    expect(await importerJson(vieux, base)).toMatchObject({ ajoutes: 0, misAJour: 0, retires: 0, inchanges: 2 });
    expect((await base.entrees.get(42))?.note).toBe(5);
    expect(await base.entrees.get(43)).toBeUndefined();

    // Sur un autre appareil qui a encore les deux films, le retrait de f2 se propage.
    const autre = new CarnetDB(`autre-${Math.random()}`);
    await importerJson(vieux, autre);
    expect(await importerJson(await exporterJson(base), autre)).toMatchObject({ misAJour: 1, retires: 1 });
    expect(await autre.entrees.get(43)).toBeUndefined();
    expect((await autre.entrees.get(42))?.note).toBe(5);
    // … et repart dans la sauvegarde de cet appareil.
    expect(JSON.parse(await exporterJson(autre)).retraits.map((r: { filmId: number }) => r.filmId)).toEqual([43]);
    await autre.delete();
  });

  it("garde carnet, réglages et cache lors du passage de la base v3 à la v4", async () => {
    const nom = `migration4-${Math.random()}`;
    const v3 = new Dexie(nom);
    v3.version(3).stores({ entrees: "filmId, statut, majLe", reglages: "cle", caracteristiques: "filmId" });
    await v3.table("entrees").put({ filmId: 42, statut: "vu", note: 5, majLe: 1, film });
    await v3.table("reglages").put({ cle: REGLAGE_DEMARRAGE, valeur: true });
    await v3.table("caracteristiques").put({ filmId: 42, motsCles: [], realisateurs: [], majLe: 1 });
    v3.close();

    const v4 = new CarnetDB(nom);
    expect(await v4.entrees.get(42)).toMatchObject({ statut: "vu", note: 5 });
    expect((await v4.reglages.get(REGLAGE_DEMARRAGE))?.valeur).toBe(true);
    expect(await v4.caracteristiques.get(42)).toBeDefined();
    expect(await v4.retraits.count()).toBe(0);
    await v4.delete();
  });

  it("garde carnet, réglages, caches et retraits lors du passage de la base v4 à la v5", async () => {
    const nom = `migration5-${Math.random()}`;
    const v4 = new Dexie(nom);
    v4.version(4).stores({ entrees: "filmId, statut, majLe", reglages: "cle", caracteristiques: "filmId", retraits: "filmId" });
    await v4.table("entrees").put({ filmId: 42, statut: "vu", note: 5, majLe: 1, film });
    await v4.table("reglages").put({ cle: REGLAGE_DEMARRAGE, valeur: true });
    await v4.table("caracteristiques").put({ filmId: 42, motsCles: [], realisateurs: [], majLe: 1 });
    await v4.table("retraits").put({ filmId: 43, retireLe: 2 });
    v4.close();

    const v5 = new CarnetDB(nom);
    expect(await v5.entrees.get(42)).toMatchObject({ statut: "vu", note: 5 });
    expect((await v5.reglages.get(REGLAGE_DEMARRAGE))?.valeur).toBe(true);
    expect(await v5.caracteristiques.get(42)).toBeDefined();
    expect(await v5.retraits.get(43)).toEqual({ filmId: 43, retireLe: 2 });
    expect(await v5.disponibilites.count()).toBe(0);
    await v5.delete();
  });

  it("V5 : enregistre mes plateformes et les offres, hors de la sauvegarde JSON", async () => {
    expect(await lireMesPlateformes(base)).toEqual([]);
    await poserPlateformes([{ id: 8, nom: "Netflix", logo: "/n.png" }, { id: 8, nom: "Netflix" }, { id: 119, nom: "Prime Video" }], base);
    expect(await lireMesPlateformes(base)).toEqual([{ id: 8, nom: "Netflix", logo: "/n.png" }, { id: 119, nom: "Prime Video" }]);
    await basculerStatut(film, "envie", base);
    await enregistrerDisponibilite({ filmId: 42, abonnement: [], location: [], achat: [], dureeMin: 128, majLe: 1 }, base);
    expect((await base.disponibilites.get(42))?.dureeMin).toBe(128);
    await Promise.all([basculerMaPlateforme({ id: 337, nom: "Disney Plus" }, base), basculerMaPlateforme({ id: 8, nom: "Netflix" }, base)]);
    expect((await lireMesPlateformes(base)).map((x) => x.id)).toEqual([119, 337]);
    const sauvegarde = await exporterJson(base);
    expect(sauvegarde).not.toContain("Netflix");
    expect(sauvegarde).not.toContain("dureeMin");
  });
});

describe("V6 : journal", () => {
  it("ajoute, change et retire des dates de visionnage d'un film vu", async () => {
    await basculerStatut(film, "vu", base);
    expect((await base.entrees.get(42))?.vuesLe).toBeUndefined();
    expect(await ajouterVisionnage(42, "2026-03-12", base)).toBe("ok");
    expect(await ajouterVisionnage(42, "2026-03-12", base)).toBe("doublon");
    await ajouterVisionnage(42, "2020-01-01", base);
    expect((await base.entrees.get(42))?.vuesLe).toEqual(["2020-01-01", "2026-03-12"]);
    await changerVisionnage(42, "2020-01-01", "2021-05-05", base);
    expect((await base.entrees.get(42))?.vuesLe).toEqual(["2021-05-05", "2026-03-12"]);
    // Changer une date vers une autre déjà notée ne fusionne pas les deux visionnages.
    expect(await changerVisionnage(42, "2021-05-05", "2026-03-12", base)).toBe("doublon");
    expect((await base.entrees.get(42))?.vuesLe).toEqual(["2021-05-05", "2026-03-12"]);
    await retirerVisionnage(42, "2021-05-05", base);
    await retirerVisionnage(42, "2026-03-12", base);
    expect(await base.entrees.get(42)).not.toHaveProperty("vuesLe");
  });

  it("refuse une date future ou invalide, et un film qui n'est pas vu", async () => {
    await basculerStatut(film, "vu", base);
    const demain = jourLocal(Date.now() + 2 * 24 * 3600 * 1000);
    expect(await ajouterVisionnage(42, demain, base)).toBe("date_invalide");
    expect(await ajouterVisionnage(42, "2026-02-30", base)).toBe("date_invalide");
    expect((await base.entrees.get(42))?.vuesLe).toBeUndefined();
    await basculerStatut({ ...film, id: 7 }, "envie", base);
    expect(await ajouterVisionnage(7, "2026-03-12", base)).toBe("pas_vu");
  });

  it("enregistre la note perso, l'efface si vide, et la garde au changement de statut", async () => {
    await basculerStatut(film, "envie", base);
    await commenter(42, "  Conseillé par Léa  ", base);
    expect((await base.entrees.get(42))?.commentaire).toBe("Conseillé par Léa");
    await basculerStatut(film, "vu", base);
    expect((await base.entrees.get(42))?.commentaire).toBe("Conseillé par Léa");
    await commenter(42, "   ", base);
    expect(await base.entrees.get(42)).not.toHaveProperty("commentaire");
  });

  it("dates et note perso passent par l'export et l'import", async () => {
    await basculerStatut(film, "vu", base);
    await ajouterVisionnage(42, "2026-03-12", base);
    await commenter(42, "Magnifique", base);
    const texte = await exporterJson(base);
    const autre = new CarnetDB(`test-${Math.random()}`);
    try {
      await importerJson(texte, autre);
      expect(await autre.entrees.get(42)).toMatchObject({ vuesLe: ["2026-03-12"], commentaire: "Magnifique" });
    } finally {
      autre.close();
      await Dexie.delete(autre.name);
    }
  });
});
