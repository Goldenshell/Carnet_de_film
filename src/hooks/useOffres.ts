import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { disponibiliteFilm } from "../api/tmdb";
import { db, enregistrerDisponibilite, lireMesPlateformes } from "../db";
import { estAnnulation } from "../logic/erreurs";
import { estPerime, filmsAVerifier } from "../logic/plateformes";
import type { Disponibilite, Plateforme } from "../types";

/** Offres vérifiées en parallèle en arrière-plan. */
const VERIFICATION_PARALLELE = 3;

/** V5 : mes plateformes, relues en direct depuis les réglages. */
export const useMesPlateformes = (): Plateforme[] => useLiveQuery(() => lireMesPlateformes(), [], [] as Plateforme[]);

/** V5 : cache des offres, par film. `undefined` tant que la base n'a pas répondu. */
export function useCacheDisponibilites(): Map<number, Disponibilite> | undefined {
  const liste = useLiveQuery(() => db.disponibilites.toArray(), []);
  return useMemo(() => (liste ? new Map(liste.map((d) => [d.filmId, d])) : undefined), [liste]);
}

/**
 * V5 : récupère en arrière-plan les offres manquantes ou périmées des films `ids`, tant que `actif` est vrai.
 * Renvoie le nombre de films qu'il reste à vérifier et ceux en échec pendant cette visite (pas réessayés).
 */
export function useVerificationDisponibilites(
  actif: boolean,
  ids: number[],
  cache: Map<number, Disponibilite> | undefined,
): { restants: number; echecs: number } {
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const ctrlRef = useRef<AbortController | null>(null);
  const enCours = useRef(new Set<number>());
  const echecs = useRef(new Set<number>());
  // Enregistrés pendant cette visite (le cache lu par useLiveQuery peut avoir un temps de retard).
  const faits = useRef(new Set<number>());
  const [, rafraichir] = useReducer((n: number) => n + 1, 0);
  const cacheCharge = cache !== undefined;
  const aVerifier = () =>
    filmsAVerifier(
      idsRef.current,
      cacheRef.current ?? new Map(),
      new Set([...faits.current, ...echecs.current, ...enCours.current]),
      Date.now(),
    );

  useEffect(() => {
    if (!actif) return;
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    return () => {
      ctrl.abort();
      ctrlRef.current = null;
      enCours.current.clear();
    };
  }, [actif]);

  const cleIds = ids.join(",");
  useEffect(() => {
    const ctrl = ctrlRef.current;
    if (!actif || !cacheCharge || !ctrl) return;
    const travailler = async () => {
      while (!ctrl.signal.aborted) {
        const [id] = aVerifier();
        if (id === undefined) return;
        enCours.current.add(id);
        try {
          const d = await disponibiliteFilm(id, ctrl.signal);
          if (ctrl.signal.aborted) return;
          await enregistrerDisponibilite(d);
          faits.current.add(id);
        } catch (e) {
          if (!ctrl.signal.aborted && !estAnnulation(e)) echecs.current.add(id);
        } finally {
          if (!ctrl.signal.aborted) enCours.current.delete(id);
          rafraichir();
        }
      }
    };
    for (let i = enCours.current.size; i < VERIFICATION_PARALLELE; i++) void travailler();
  }, [actif, cacheCharge, cleIds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!actif || !cacheCharge) return { restants: 0, echecs: 0 };
  const demandes = new Set(ids);
  return {
    restants: aVerifier().length + enCours.current.size,
    echecs: [...echecs.current].filter((id) => demandes.has(id)).length,
  };
}

export type EtatOffres = "chargement" | "ok" | "erreur";

/**
 * V5 : offres d'un film pour la fenêtre de détails. Le cache frais est utilisé tel quel ; sinon on redemande,
 * et en cas d'échec (hors connexion) on affiche le cache même périmé.
 */
export function useDisponibilite(filmId: number): { dispo: Disponibilite | undefined; etat: EtatOffres } {
  const enCache = useLiveQuery(() => db.disponibilites.get(filmId), [filmId]);
  const [etat, setEtat] = useState<EtatOffres>("chargement");

  useEffect(() => {
    const ctrl = new AbortController();
    setEtat("chargement");
    void (async () => {
      const cache = await db.disponibilites.get(filmId).catch(() => undefined);
      if (ctrl.signal.aborted) return;
      if (cache && !estPerime(cache, Date.now())) {
        setEtat("ok");
        return;
      }
      try {
        const d = await disponibiliteFilm(filmId, ctrl.signal);
        if (ctrl.signal.aborted) return;
        await enregistrerDisponibilite(d);
        setEtat("ok");
      } catch (e) {
        if (ctrl.signal.aborted || estAnnulation(e)) return;
        setEtat(cache ? "ok" : "erreur");
      }
    })();
    return () => ctrl.abort();
  }, [filmId]);

  return { dispo: enCache, etat: enCache ? "ok" : etat };
}
