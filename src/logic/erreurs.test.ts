import { describe, expect, it } from "vitest";
import { estAnnulation } from "./erreurs";

describe("estAnnulation", () => {
  it("reconnaît une requête annulée", () => {
    expect(estAnnulation(new DOMException("Annulé", "AbortError"))).toBe(true);
    expect(estAnnulation({ name: "AbortError" })).toBe(true);
  });
  it("laisse passer les autres erreurs", () => {
    expect(estAnnulation(new Error("réseau"))).toBe(false);
    expect(estAnnulation(new DOMException("x", "NetworkError"))).toBe(false);
    expect(estAnnulation("AbortError")).toBe(false);
    expect(estAnnulation(null)).toBe(false);
    expect(estAnnulation(undefined)).toBe(false);
  });
});
