import { describe, expect, it } from "vitest";
import type { EntreeCarnet, Statut } from "../types";
import {
  ajouterJour,
  changerJour,
  COMMENTAIRE_MAX,
  estJourValide,
  formaterJour,
  jourLocal,
  journal,
  normaliserCommentaire,
  resumeVisionnages,
  retirerJour,
} from "./journal";

const entree = (filmId: number, statut: Statut, vuesLe?: string[]): EntreeCarnet => ({
  filmId,
  statut,
  majLe: 1,
  film: { id: filmId, titre: `Film ${filmId}`, genreIds: [] },
  ...(vuesLe ? { vuesLe } : {}),
});

describe("jourLocal", () => {
  it("donne le jour local au format AAAA-MM-JJ", () => {
    expect(jourLocal(new Date(2026, 2, 5, 23, 30).getTime())).toBe("2026-03-05");
  });
});

describe("estJourValide", () => {
  const auj = "2026-12-20";
  it("accepte un jour passé ou aujourd'hui", () => {
    expect(estJourValide("2026-03-12", auj)).toBe(true);
    expect(estJourValide(auj, auj)).toBe(true);
  });
  it("refuse le futur, un jour qui n'existe pas, un mauvais format", () => {
    expect(estJourValide("2026-12-21", auj)).toBe(false);
    expect(estJourValide("2026-02-30", auj)).toBe(false);
    expect(estJourValide("2026-3-12", auj)).toBe(false);
    expect(estJourValide(20260312, auj)).toBe(false);
    expect(estJourValide("1500-01-01", auj)).toBe(false);
  });
});

describe("liste de jours", () => {
  it("ajoute en gardant l'ordre et sans doublon", () => {
    expect(ajouterJour(["2026-05-01"], "2025-01-01")).toEqual(["2025-01-01", "2026-05-01"]);
    expect(ajouterJour(["2026-05-01"], "2026-05-01")).toEqual(["2026-05-01"]);
  });
  it("change une date et retrie, en fusionnant un doublon", () => {
    expect(changerJour(["2025-01-01", "2026-05-01"], "2026-05-01", "2024-01-01")).toEqual(["2024-01-01", "2025-01-01"]);
    expect(changerJour(["2025-01-01", "2026-05-01"], "2026-05-01", "2025-01-01")).toEqual(["2025-01-01"]);
  });
  it("retire une date", () => {
    expect(retirerJour(["2025-01-01", "2026-05-01"], "2025-01-01")).toEqual(["2026-05-01"]);
  });
});

describe("normaliserCommentaire", () => {
  it("retire les espaces et vide → undefined", () => {
    expect(normaliserCommentaire("  Génial  ")).toBe("Génial");
    expect(normaliserCommentaire("   ")).toBeUndefined();
    expect(normaliserCommentaire(42)).toBeUndefined();
  });
  it("coupe à 500 caractères", () => {
    expect(normaliserCommentaire("a".repeat(COMMENTAIRE_MAX + 20))).toHaveLength(COMMENTAIRE_MAX);
  });
});

describe("affichage des dates", () => {
  it("formate en français", () => {
    expect(formaterJour("2026-03-12")).toBe("12 mars 2026");
  });
  it("résume les visionnages, rien sans date", () => {
    expect(resumeVisionnages(undefined)).toBeNull();
    expect(resumeVisionnages([])).toBeNull();
    expect(resumeVisionnages(["2026-03-12"])).toBe("Vu le 12 mars 2026");
    expect(resumeVisionnages(["2020-01-01", "2026-03-12"])).toBe("Vu 2 fois · dernière fois le 12 mars 2026");
  });
});

describe("journal", () => {
  const entrees = [
    entree(1, "vu", ["2025-12-31", "2026-12-01"]),
    entree(2, "vu", ["2026-12-15"]),
    entree(3, "vu"),
    entree(4, "vu", []),
    entree(5, "envie"),
    entree(6, "vu", ["2023-06-01"]),
  ];
  const j = journal(entrees, "2026-12-20");

  it("compte les visionnages des 12 derniers mois, sans trou", () => {
    expect(j.parMois).toHaveLength(12);
    expect(j.parMois[0]).toEqual({ mois: "2026-01", libelle: "janv. 2026", n: 0 });
    expect(j.parMois[11]).toEqual({ mois: "2026-12", libelle: "déc. 2026", n: 2 });
  });

  it("compte par année sans trou, les revisionnages et les films sans date", () => {
    expect(j.parAnnee).toEqual([
      { annee: 2023, n: 1 },
      { annee: 2024, n: 0 },
      { annee: 2025, n: 1 },
      { annee: 2026, n: 2 },
    ]);
    expect(j.visionnages).toBe(4);
    expect(j.revisionnages).toBe(1);
    expect(j.sansDate).toBe(2);
  });

  it("passe d'une année à l'autre pour les 12 derniers mois", () => {
    const k = journal([entree(1, "vu", ["2025-12-31"])], "2026-01-10");
    expect(k.parMois[0]!.mois).toBe("2025-02");
    expect(k.parMois[10]).toEqual({ mois: "2025-12", libelle: "déc. 2025", n: 1 });
  });

  it("carnet vide", () => {
    const k = journal([], "2026-12-20");
    expect(k.parAnnee).toEqual([]);
    expect(k.visionnages).toBe(0);
  });
});
