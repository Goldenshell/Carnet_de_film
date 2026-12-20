import type { EntreeCarnet } from "../types";

/** V6 : longueur maximale de la note perso. */
export const COMMENTAIRE_MAX = 500;

const deux = (n: number) => String(n).padStart(2, "0");

/** Le jour local d'un instant, au format "AAAA-MM-JJ". */
export function jourLocal(maintenant: number): string {
  const d = new Date(maintenant);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

/** Un jour "AAAA-MM-JJ" qui existe vraiment et n'est pas après `aujourdhui`. */
export function estJourValide(s: unknown, aujourdhui: string): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [a, m, j] = s.split("-").map(Number) as [number, number, number];
  const d = new Date(a, m - 1, j);
  const existe = d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j;
  return existe && a >= 1888 && s <= aujourdhui;
}

/** Liste triée, sans doublon (le format "AAAA-MM-JJ" se trie comme du texte). */
const ranger = (jours: Iterable<string>) => [...new Set(jours)].sort();

export const ajouterJour = (jours: readonly string[], jour: string) => ranger([...jours, jour]);

export const retirerJour = (jours: readonly string[], jour: string) => jours.filter((j) => j !== jour);

export const changerJour = (jours: readonly string[], ancien: string, nouveau: string) =>
  ranger(jours.map((j) => (j === ancien ? nouveau : j)));

/** Note perso : espaces retirés, coupée à 500 caractères, `undefined` si vide. */
export function normaliserCommentaire(s: unknown): string | undefined {
  if (typeof s !== "string") return undefined;
  const t = s.trim().slice(0, COMMENTAIRE_MAX).trim();
  return t || undefined;
}

/** « 12 mars 2026 » */
export function formaterJour(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  return new Date(a, m - 1, j).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** Ligne de la carte du carnet : rien si aucune date. */
export function resumeVisionnages(jours: readonly string[] | undefined): string | null {
  if (!jours?.length) return null;
  const dernier = formaterJour(jours[jours.length - 1]!);
  return jours.length === 1 ? `Vu le ${dernier}` : `Vu ${jours.length} fois · dernière fois le ${dernier}`;
}

const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export interface Journal {
  /** Visionnages des 12 derniers mois, du plus ancien au mois en cours, sans trou. */
  parMois: { mois: string; libelle: string; n: number }[];
  /** Visionnages par année, de la première à la dernière, sans trou. */
  parAnnee: { annee: number; n: number }[];
  visionnages: number;
  /** Visionnages au-delà du premier, pour chaque film. */
  revisionnages: number;
  /** Films « Déjà vu » sans aucune date. */
  sansDate: number;
}

/** V6 : statistiques du journal, à partir des dates de visionnage. */
export function journal(entrees: readonly EntreeCarnet[], aujourdhui: string): Journal {
  const jours: string[] = [];
  let revisionnages = 0;
  let sansDate = 0;
  for (const e of entrees) {
    if (e.statut !== "vu") continue;
    const v = e.vuesLe ?? [];
    if (v.length === 0) sansDate++;
    revisionnages += Math.max(0, v.length - 1);
    jours.push(...v);
  }

  const [a0, m0] = aujourdhui.split("-").map(Number) as [number, number];
  const parMois: Journal["parMois"] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(a0, m0 - 1 - i, 1);
    const mois = `${d.getFullYear()}-${deux(d.getMonth() + 1)}`;
    const libelle = `${MOIS_COURTS[d.getMonth()]} ${d.getFullYear()}`;
    parMois.push({ mois, libelle, n: jours.filter((j) => j.startsWith(mois)).length });
  }

  const annees = jours.map((j) => Number(j.slice(0, 4)));
  const parAnnee: Journal["parAnnee"] = [];
  if (annees.length) {
    for (let a = Math.min(...annees); a <= Math.max(...annees); a++) {
      parAnnee.push({ annee: a, n: annees.filter((x) => x === a).length });
    }
  }

  return { parMois, parAnnee, visionnages: jours.length, revisionnages, sansDate };
}
