import type { Caracteristiques, EntreeCarnet, Statut } from "../types";

export interface StatGenre {
  id: number;
  nom: string;
  nb: number;
  /** Note moyenne des films vus et notés de ce genre, ou null s'il n'y en a pas */
  moyenne: number | null;
}

export interface StatRealisateur {
  id: number;
  nom: string;
  nb: number;
}

export interface Statistiques {
  total: number;
  parStatut: Record<Statut, number>;
  notes: {
    nb: number;
    /** Arrondie à une décimale, ou null si aucun film n'est noté */
    moyenne: number | null;
    /** repartition[i] = nombre de films notés i + 1 étoiles */
    repartition: [number, number, number, number, number];
  };
  /** Les 5 genres les plus fréquents parmi les films vus (genres inconnus ignorés) */
  genres: StatGenre[];
  /** Films vus par décennie de sortie, de la plus ancienne à la plus récente, sans trou */
  decennies: { decennie: number; nb: number }[];
  realisateurs: {
    /** Films vus dont les réalisateurs sont en cache */
    analyses: number;
    vus: number;
    /** Les 5 réalisateurs les plus présents, seulement ceux d'au moins 2 films vus */
    liste: StatRealisateur[];
  };
}

const arrondi1 = (x: number) => Math.round(x * 10) / 10;

/** Trie par nombre décroissant, puis par nom, pour un ordre stable. */
const parNbPuisNom = <T extends { nb: number; nom: string }>(a: T, b: T) =>
  b.nb - a.nb || a.nom.localeCompare(b.nom, "fr");

export function statistiques(
  entrees: EntreeCarnet[],
  nomsGenres: Map<number, string>,
  caracs: Caracteristiques[],
): Statistiques {
  const parStatut: Record<Statut, number> = { vu: 0, envie: 0, pas_pour_moi: 0 };
  for (const e of entrees) parStatut[e.statut]++;
  const vus = entrees.filter((e) => e.statut === "vu");

  // Notes (seuls les films vus peuvent être notés)
  const repartition: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let somme = 0;
  let nbNotes = 0;
  for (const e of vus) {
    if (e.note === undefined) continue;
    repartition[e.note - 1] = (repartition[e.note - 1] ?? 0) + 1;
    somme += e.note;
    nbNotes++;
  }

  // Genres des films vus
  const genres = new Map<number, { nb: number; somme: number; notes: number }>();
  for (const e of vus) {
    for (const id of new Set(e.film.genreIds)) {
      if (!nomsGenres.has(id)) continue;
      const g = genres.get(id) ?? { nb: 0, somme: 0, notes: 0 };
      g.nb++;
      if (e.note !== undefined) {
        g.somme += e.note;
        g.notes++;
      }
      genres.set(id, g);
    }
  }
  const topGenres = [...genres]
    .map(([id, g]) => ({ id, nom: nomsGenres.get(id) ?? "", nb: g.nb, moyenne: g.notes ? arrondi1(g.somme / g.notes) : null }))
    .sort(parNbPuisNom)
    .slice(0, 5);

  // Décennies (films sans année écartés)
  const parDecennie = new Map<number, number>();
  for (const e of vus) {
    if (typeof e.film.annee !== "number") continue;
    const d = Math.floor(e.film.annee / 10) * 10;
    parDecennie.set(d, (parDecennie.get(d) ?? 0) + 1);
  }
  const decennies: { decennie: number; nb: number }[] = [];
  if (parDecennie.size) {
    const cles = [...parDecennie.keys()];
    for (let d = Math.min(...cles); d <= Math.max(...cles); d += 10) decennies.push({ decennie: d, nb: parDecennie.get(d) ?? 0 });
  }

  // Réalisateurs, d'après le cache de la V3
  const cache = new Map(caracs.map((c) => [c.filmId, c]));
  const realisateurs = new Map<number, StatRealisateur>();
  let analyses = 0;
  for (const e of vus) {
    const c = cache.get(e.filmId);
    if (!c) continue;
    analyses++;
    for (const r of new Map(c.realisateurs.map((x) => [x.id, x])).values()) {
      const s = realisateurs.get(r.id) ?? { id: r.id, nom: r.nom, nb: 0 };
      s.nb++;
      realisateurs.set(r.id, s);
    }
  }
  const listeReal = [...realisateurs.values()].filter((r) => r.nb >= 2).sort(parNbPuisNom).slice(0, 5);

  return {
    total: entrees.length,
    parStatut,
    notes: { nb: nbNotes, moyenne: nbNotes ? arrondi1(somme / nbNotes) : null, repartition },
    genres: topGenres,
    decennies,
    realisateurs: { analyses, vus: vus.length, liste: listeReal },
  };
}
