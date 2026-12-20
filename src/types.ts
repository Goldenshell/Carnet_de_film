export type Statut = "vu" | "envie" | "pas_pour_moi";

export const STATUTS: readonly Statut[] = ["vu", "envie", "pas_pour_moi"] as const;

export type Note = 1 | 2 | 3 | 4 | 5;

/** État d'une liste chargée depuis TMDB. */
export type EtatChargement = "chargement" | "ok" | "erreur";

/** Les infos d'un film dont l'appli a besoin, indépendamment de TMDB. */
export interface FilmResume {
  id: number;
  titre: string;
  titreOriginal?: string;
  annee?: number;
  /** poster_path TMDB, par ex. "/abc.jpg" */
  affiche?: string;
  genreIds: number[];
  resume?: string;
  /** Le résumé vient du repli anglais de TMDB (pas de résumé français). */
  resumeEnAnglais?: true;
}

export interface FilmDetails extends FilmResume {
  dureeMin?: number;
}

/** Un mot-clé ou un réalisateur TMDB. */
export interface Etiquette {
  id: number;
  nom: string;
}

/** V3 : mots-clés et réalisateurs d'un film du carnet, mis en cache pour le profil de goûts. */
export interface Caracteristiques {
  filmId: number;
  motsCles: Etiquette[];
  realisateurs: Etiquette[];
  majLe: number;
}

export interface EntreeCarnet {
  filmId: number;
  statut: Statut;
  /** Seulement si statut === "vu" */
  note?: Note;
  /** V6 : jours de visionnage "AAAA-MM-JJ", triés, sans doublon. Seulement si statut === "vu" ; absent = date inconnue */
  vuesLe?: string[];
  /** V6 : note perso (500 caractères max), quel que soit le statut */
  commentaire?: string;
  /** Timestamp de la dernière modification */
  majLe: number;
  /** Instantané du film, pour afficher le carnet hors ligne */
  film: FilmResume;
}

export interface Genre {
  id: number;
  nom: string;
}

/** V2 : petits réglages persistants (clé → valeur). */
export interface Reglage {
  cle: string;
  valeur: unknown;
}

/** V4 : trace d'un film retiré du carnet, pour que le retrait voyage avec la sauvegarde. */
export interface Retrait {
  filmId: number;
  retireLe: number;
}

/** Fichier de sauvegarde. La version 1 (avant la V4) n'a pas de retraits. */
export interface ExportCarnet {
  application: "carnet-de-film";
  version: 2;
  exporteLe: string;
  entrees: EntreeCarnet[];
  retraits: Retrait[];
}

/** V5 : une plateforme de visionnage (provider TMDB, données JustWatch). */
export interface Plateforme {
  id: number;
  nom: string;
  /** logo_path TMDB */
  logo?: string;
}

/** V5 : où voir un film en France, et sa durée. Cache local, hors sauvegarde. */
export interface Disponibilite {
  filmId: number;
  abonnement: Plateforme[];
  location: Plateforme[];
  achat: Plateforme[];
  /** Page TMDB qui liste toutes les offres */
  lien?: string;
  dureeMin?: number;
  majLe: number;
}
