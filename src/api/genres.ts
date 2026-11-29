import type { Genre } from "../types";

/**
 * Genres de films TMDB (identifiants stables).
 * Sert de liste par défaut en mode démo et de secours si l'appel réseau échoue.
 */
export const GENRES_PAR_DEFAUT: Genre[] = [
  { id: 28, nom: "Action" },
  { id: 12, nom: "Aventure" },
  { id: 16, nom: "Animation" },
  { id: 35, nom: "Comédie" },
  { id: 80, nom: "Crime" },
  { id: 99, nom: "Documentaire" },
  { id: 18, nom: "Drame" },
  { id: 10751, nom: "Familial" },
  { id: 14, nom: "Fantastique" },
  { id: 36, nom: "Histoire" },
  { id: 27, nom: "Horreur" },
  { id: 10402, nom: "Musique" },
  { id: 9648, nom: "Mystère" },
  { id: 10749, nom: "Romance" },
  { id: 878, nom: "Science-Fiction" },
  { id: 10770, nom: "Téléfilm" },
  { id: 53, nom: "Thriller" },
  { id: 10752, nom: "Guerre" },
  { id: 37, nom: "Western" },
];
