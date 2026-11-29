import type { FilmDetails } from "../types";

/**
 * Petit catalogue utilisé quand aucun jeton TMDB n'est configuré.
 * Identifiants négatifs pour ne jamais entrer en collision avec de vrais ids TMDB.
 * Résumés rédigés pour la démo ; pas d'affiche (un visuel de remplacement est affiché).
 */
export const FILMS_DEMO: FilmDetails[] = [
  {
    id: -1,
    titre: "Coup de foudre à Notting Hill",
    titreOriginal: "Notting Hill",
    annee: 1999,
    genreIds: [10749, 35],
    resume: "Un libraire londonien voit sa vie bouleversée par la star de cinéma qui entre dans sa boutique.",
  },
  {
    id: -2,
    titre: "Orgueil et Préjugés",
    titreOriginal: "Pride & Prejudice",
    annee: 2005,
    genreIds: [10749, 18],
    resume: "Elizabeth Bennet et M. Darcy, que tout oppose au premier abord, apprennent à se connaître.",
  },
  {
    id: -3,
    titre: "La La Land",
    annee: 2016,
    genreIds: [10749, 35, 18, 10402],
    resume: "À Los Angeles, une actrice et un pianiste de jazz poursuivent leurs rêves et tombent amoureux.",
  },
  {
    id: -4,
    titre: "Le Fabuleux Destin d'Amélie Poulain",
    annee: 2001,
    genreIds: [35, 10749],
    resume: "Une serveuse de Montmartre décide d'améliorer en secret la vie des gens qui l'entourent.",
  },
  {
    id: -5,
    titre: "Il était temps",
    titreOriginal: "About Time",
    annee: 2013,
    genreIds: [10749, 35, 14],
    resume: "Un jeune homme découvre qu'il peut voyager dans le temps et s'en sert pour trouver l'amour.",
  },
  {
    id: -6,
    titre: "Before Sunrise",
    annee: 1995,
    genreIds: [10749, 18],
    resume: "Deux inconnus qui se rencontrent dans un train passent une nuit à parcourir Vienne en discutant.",
  },
  {
    id: -7,
    titre: "N'oublie jamais",
    titreOriginal: "The Notebook",
    annee: 2004,
    genreIds: [10749, 18],
    resume: "Un homme âgé lit à une femme l'histoire d'un amour d'été né dans les années 1940.",
  },
  {
    id: -8,
    titre: "Quand Harry rencontre Sally",
    titreOriginal: "When Harry Met Sally...",
    annee: 1989,
    genreIds: [10749, 35],
    resume: "Pendant des années, deux amis se demandent si un homme et une femme peuvent être simplement amis.",
  },
];

const normaliser = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function rechercherDemo(requete: string): FilmDetails[] {
  const q = normaliser(requete.trim());
  if (!q) return FILMS_DEMO;
  return FILMS_DEMO.filter(
    (f) => normaliser(f.titre).includes(q) || normaliser(f.titreOriginal ?? "").includes(q),
  );
}

/**
 * V3 : mots-clés et réalisateurs des films de démo, pour faire tourner « Pour toi » sans jeton.
 * Ids négatifs, comme pour les films.
 */
const R = (id: number, nom: string) => ({ id, nom });
const COMEDIE_ROMANTIQUE = R(-201, "romantic comedy");
const COUP_DE_FOUDRE = R(-202, "love at first sight");
const ADAPTATION = R(-203, "based on novel");
const LONDRES = R(-204, "london");
const CONVERSATION = R(-205, "conversation");
const RICHARD_CURTIS = R(-101, "Richard Curtis");

export const CARACTERISTIQUES_DEMO: Record<number, { motsCles: { id: number; nom: string }[]; realisateurs: { id: number; nom: string }[] }> = {
  [-1]: { motsCles: [COMEDIE_ROMANTIQUE, COUP_DE_FOUDRE, LONDRES], realisateurs: [R(-102, "Roger Michell")] },
  [-2]: { motsCles: [ADAPTATION], realisateurs: [R(-103, "Joe Wright")] },
  [-3]: { motsCles: [R(-206, "musical"), R(-207, "jazz")], realisateurs: [R(-104, "Damien Chazelle")] },
  [-4]: { motsCles: [COMEDIE_ROMANTIQUE, R(-208, "paris")], realisateurs: [R(-105, "Jean-Pierre Jeunet")] },
  [-5]: { motsCles: [COMEDIE_ROMANTIQUE, LONDRES, R(-209, "time travel")], realisateurs: [RICHARD_CURTIS] },
  [-6]: { motsCles: [COUP_DE_FOUDRE, CONVERSATION], realisateurs: [R(-106, "Richard Linklater")] },
  [-7]: { motsCles: [ADAPTATION], realisateurs: [R(-107, "Nick Cassavetes")] },
  [-8]: { motsCles: [COMEDIE_ROMANTIQUE, CONVERSATION], realisateurs: [R(-108, "Rob Reiner")] },
};

/** V3 : « films similaires » de démo, à la manière de /movie/{id}/recommendations. */
export const RECOMMANDATIONS_DEMO: Record<number, number[]> = {
  [-1]: [-5, -8, -4],
  [-2]: [-7, -6],
  [-3]: [-6, -4, -5],
  [-4]: [-3, -1],
  [-5]: [-1, -8, -3],
  [-6]: [-8, -2, -3],
  [-7]: [-2, -6],
  [-8]: [-1, -6, -5],
};
