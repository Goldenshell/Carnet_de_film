import { describe, expect, it } from "vitest";
import type { FilmResume } from "../types";
import { completerResumes, fusionnerDetails, idsSansResume } from "./resumes";

const film = (id: number, resume?: string): FilmResume => ({ id, titre: `Film ${id}`, genreIds: [], ...(resume ? { resume } : {}) });

describe("idsSansResume", () => {
  it("garde les films TMDB sans résumé, sans doublons", () => {
    expect(idsSansResume([film(1), film(2, "Un résumé."), film(3), film(1)])).toEqual([1, 3]);
  });

  it("ignore les films de démo (id négatif) et ceux déjà cherchés", () => {
    expect(idsSansResume([film(-4), film(5), film(6)], new Set([5]))).toEqual([6]);
  });
});

describe("completerResumes", () => {
  it("ajoute le résumé de repli aux films qui n'en ont pas", () => {
    const r = completerResumes([film(1), film(2)], new Map([[1, "  An English overview.  "]]));
    expect(r[0]?.resume).toBe("An English overview.");
    expect(r[0]?.resumeEnAnglais).toBe(true);
    expect(r[1]?.resume).toBeUndefined();
    expect(r[1]?.resumeEnAnglais).toBeUndefined();
  });

  it("ne remplace jamais un résumé français", () => {
    const r = completerResumes([film(1, "Résumé français.")], new Map([[1, "English."]]));
    expect(r[0]?.resume).toBe("Résumé français.");
    expect(r[0]?.resumeEnAnglais).toBeUndefined();
  });

  it("ignore un repli vide et garde les autres champs", () => {
    const f = { ...film(1), dureeMin: 120 };
    const r = completerResumes([f], new Map([[1, "   "]]));
    expect(r[0]).toBe(f);
  });
});

describe("fusionnerDetails", () => {
  const anglais: FilmResume = { ...film(1, "An overview."), resumeEnAnglais: true };

  it("sans détails, garde le film tel quel", () => {
    expect(fusionnerDetails(anglais, undefined)).toBe(anglais);
  });

  it("prend le résumé français des détails et retire la marque anglaise", () => {
    const r = fusionnerDetails(anglais, { ...film(1, "Un résumé."), dureeMin: 100 });
    expect(r.resume).toBe("Un résumé.");
    expect(r.resumeEnAnglais).toBeUndefined();
    expect(r).toMatchObject({ dureeMin: 100 });
  });

  it("garde le résumé connu et sa marque si les détails n'ont pas de résumé", () => {
    const r = fusionnerDetails(anglais, { ...film(1), resume: undefined, dureeMin: 100 });
    expect(r.resume).toBe("An overview.");
    expect(r.resumeEnAnglais).toBe(true);
    expect(r).toMatchObject({ dureeMin: 100 });
  });
});

describe("fusionnerDetails : champs absents chez TMDB", () => {
  it("ne remplace pas l'affiche, l'année ni le titre original connus par undefined", () => {
    const connu: FilmResume = { ...film(1, "Un résumé."), affiche: "/a.jpg", annee: 1999, titreOriginal: "Orig" };
    const r = fusionnerDetails(connu, { ...film(1), affiche: undefined, annee: undefined, titreOriginal: undefined, resume: undefined, dureeMin: 90 });
    expect(r).toMatchObject({ affiche: "/a.jpg", annee: 1999, titreOriginal: "Orig", resume: "Un résumé.", dureeMin: 90 });
  });

  it("garde le résumé connu quand la clé est absente des détails", () => {
    const { resume: _, ...sansResume } = film(1);
    const r = fusionnerDetails({ ...film(1, "An overview."), resumeEnAnglais: true }, sansResume);
    expect(r).toMatchObject({ resume: "An overview.", resumeEnAnglais: true });
  });
});
