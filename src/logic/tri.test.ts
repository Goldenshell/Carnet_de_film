import { describe, expect, it } from "vitest";
import type { EntreeCarnet, FilmResume } from "../types";
import {
  afficherDemarrageAuto,
  annulationValide,
  doitRecharger,
  entreesDemarrage,
  fileSuggestions,
  PAGES_VIDES_MAX,
  SEUIL_RECHARGE,
  toucheVersAction,
} from "./tri";

const film = (id: number): FilmResume => ({ id, titre: `Film ${id}`, genreIds: [] });

describe("entreesDemarrage", () => {
  it("crée des entrées « vu » sans note, avec un instantané", () => {
    const r = entreesDemarrage([film(1), film(2)], new Set(), 1000);
    expect(r).toEqual([
      { filmId: 1, statut: "vu", majLe: 1000, film: expect.objectContaining({ id: 1, titre: "Film 1" }) },
      { filmId: 2, statut: "vu", majLe: 1000, film: expect.objectContaining({ id: 2 }) },
    ]);
    expect(r[0]).not.toHaveProperty("note");
  });

  it("ignore les films déjà dans le carnet et les doublons", () => {
    const r = entreesDemarrage([film(1), film(2), film(2), film(3)], new Set([1]), 0);
    expect(r.map((e) => e.filmId)).toEqual([2, 3]);
  });
});

describe("afficherDemarrageAuto", () => {
  it("attend la base avant de décider", () => {
    expect(afficherDemarrageAuto(undefined)).toBeUndefined();
  });

  it("s'affiche seulement pour un carnet vide et un écran jamais validé", () => {
    expect(afficherDemarrageAuto({ fait: false, nbEntrees: 0 })).toBe(true);
    expect(afficherDemarrageAuto({ fait: true, nbEntrees: 0 })).toBe(false);
    expect(afficherDemarrageAuto({ fait: false, nbEntrees: 3 })).toBe(false);
  });
});

describe("fileSuggestions", () => {
  const candidats = [film(1), film(2), film(3), film(4)];

  it("écarte les films du carnet et ceux traités pendant la session", () => {
    const r = fileSuggestions(candidats, new Set([2]), new Set([1]));
    expect(r.map((f) => f.id)).toEqual([3, 4]);
  });

  it("traiter la carte courante fait passer à la suivante, sans en sauter une", () => {
    const traites = new Set<number>();
    const vus: number[] = [];
    for (let i = 0; i < 4; i++) {
      const courant = fileSuggestions(candidats, new Set(), traites)[0];
      if (!courant) break;
      vus.push(courant.id);
      traites.add(courant.id);
    }
    expect(vus).toEqual([1, 2, 3, 4]);
  });

  it("remet le film annulé en tête, même s'il est encore dans le carnet", () => {
    const r = fileSuggestions(candidats, new Set([1, 2]), new Set([1, 3]), film(2));
    expect(r.map((f) => f.id)).toEqual([2, 4]);
  });

  it("ne remet pas en tête un film retraité depuis", () => {
    const r = fileSuggestions(candidats, new Set(), new Set([2]), film(2));
    expect(r.map((f) => f.id)).toEqual([1, 3, 4]);
  });
});

describe("doitRecharger", () => {
  it("recharge quand il reste peu de films et qu'il y a une page suivante", () => {
    expect(doitRecharger(SEUIL_RECHARGE - 1, 1, 10, 0)).toBe(true);
    expect(doitRecharger(SEUIL_RECHARGE, 1, 10, 0)).toBe(false);
    expect(doitRecharger(0, 10, 10, 0)).toBe(false);
  });

  it("s'arrête après trop de pages vides de suite", () => {
    expect(doitRecharger(0, 3, 10, PAGES_VIDES_MAX - 1)).toBe(true);
    expect(doitRecharger(0, 3, 10, PAGES_VIDES_MAX)).toBe(false);
  });
});

describe("toucheVersAction", () => {
  it("associe 1, 2, 3 et 0 aux actions", () => {
    expect(toucheVersAction({ key: "1" })).toBe("vu");
    expect(toucheVersAction({ key: "2" })).toBe("envie");
    expect(toucheVersAction({ key: "3" })).toBe("pas_pour_moi");
    expect(toucheVersAction({ key: "0" })).toBe("passer");
    expect(toucheVersAction({ key: "a" })).toBeNull();
  });

  it("ignore les touches de modification et la saisie dans un champ", () => {
    expect(toucheVersAction({ key: "1", ctrlKey: true })).toBeNull();
    expect(toucheVersAction({ key: "1", altKey: true })).toBeNull();
    expect(toucheVersAction({ key: "1", metaKey: true })).toBeNull();
    expect(toucheVersAction({ key: "1", dansUnChamp: true })).toBeNull();
  });
});

describe("annulationValide", () => {
  const entree = (statut: EntreeCarnet["statut"], note?: EntreeCarnet["note"]): EntreeCarnet => ({
    filmId: 1,
    statut,
    majLe: 0,
    film: film(1),
    ...(note ? { note } : {}),
  });

  it("accepte tant que le carnet montre le choix fait dans Trier, note comprise", () => {
    expect(annulationValide({ film: film(1), action: "vu" }, entree("vu"))).toBe(true);
    expect(annulationValide({ film: film(1), action: "vu" }, entree("vu", 4))).toBe(true);
  });

  it("refuse si le statut a changé ailleurs ou si le film a été retiré", () => {
    expect(annulationValide({ film: film(1), action: "vu" }, entree("envie"))).toBe(false);
    expect(annulationValide({ film: film(1), action: "envie" }, undefined)).toBe(false);
  });

  it("accepte un « passer » tant que le film n'a pas été ajouté au carnet ailleurs", () => {
    expect(annulationValide({ film: film(1), action: "passer" }, undefined)).toBe(true);
    expect(annulationValide({ film: film(1), action: "passer" }, entree("envie"))).toBe(false);
  });
});
