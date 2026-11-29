/**
 * Vrai si l'erreur vient d'une requête annulée (AbortController). Lit seulement `name`, sans `instanceof`,
 * pour ne pas dépendre de la façon dont l'environnement implémente DOMException.
 */
export const estAnnulation = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { name?: unknown }).name === "AbortError";
