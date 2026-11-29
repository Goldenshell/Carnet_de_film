import { useCallback, useEffect, useRef, useState } from "react";
import type { EtatChargement, FilmResume } from "../types";
import { chargerPage, MODE_DEMO } from "../api/tmdb";
import { aUnePageSuivante, fusionnerSansDoublons } from "../logic/decouverte";
import { estAnnulation } from "../logic/erreurs";
import { validerDemarrage } from "../db";
import { Affiche } from "./FicheFilm";

/** Écran « Coche les films que tu connais » : les films cochés deviennent « Déjà vu », sans note. */
export function Demarrage({ onFini }: { onFini: () => void }) {
  const [films, setFilms] = useState<FilmResume[]>([]);
  const [coches, setCoches] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [etat, setEtat] = useState<EtatChargement>("chargement");
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreurEnregistrement, setErreurEnregistrement] = useState(false);
  const ctrlRef = useRef<AbortController | null>(null);
  // Garde synchrone : deux clics rapides ne lancent qu'un enregistrement.
  const enregistrementRef = useRef(false);

  // Une « page » de l'écran = une page des mieux notés + une page des populaires (environ 40 films connus).
  const charger = useCallback((numero: number) => {
    const ctrl = ctrlRef.current;
    if (!ctrl) return;
    setEtat("chargement");
    Promise.all([
      chargerPage({ type: "mieux_notes" }, numero, ctrl.signal),
      chargerPage({ type: "populaires" }, numero, ctrl.signal),
    ])
      .then(([a, b]) => {
        if (ctrl.signal.aborted) return;
        setFilms((avant) => fusionnerSansDoublons(avant, [...a.films, ...b.films]));
        setPage(numero);
        setTotalPages(Math.max(a.totalPages, b.totalPages));
        setEtat("ok");
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted || estAnnulation(e)) return;
        setEtat("erreur");
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    charger(1);
    return () => ctrl.abort();
  }, [charger]);

  const basculer = (id: number) =>
    setCoches((avant) => {
      const s = new Set(avant);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });

  async function terminer(enregistrer: boolean) {
    if (enregistrementRef.current) return;
    enregistrementRef.current = true;
    setEnregistrement(true);
    setErreurEnregistrement(false);
    try {
      await validerDemarrage(enregistrer ? films.filter((f) => coches.has(f.id)) : []);
    } catch {
      enregistrementRef.current = false;
      setEnregistrement(false);
      setErreurEnregistrement(true);
      return;
    }
    onFini();
  }

  const n = coches.size;
  return (
    <section className="demarrage" aria-labelledby="titre-demarrage">
      <div className="demarrage-entete">
        <div>
          <h2 id="titre-demarrage">Coche les films que tu connais</h2>
          <p className="note-discrete">
            Ils seront ajoutés à ton carnet en <strong>✅ Déjà vu</strong>. Tu pourras les noter ensuite.
            {MODE_DEMO && " (Films de démo.)"}
          </p>
        </div>
        <div className="demarrage-actions">
          <button type="button" className="bouton-secondaire" onClick={() => void terminer(false)} disabled={enregistrement}>
            Passer
          </button>
          <button type="button" className="bouton-principal" onClick={() => void terminer(true)} disabled={enregistrement || n === 0}>
            Ajouter à mon carnet ({n})
          </button>
        </div>
      </div>

      {erreurEnregistrement && (
        <p className="alerte" role="alert">
          Impossible d'enregistrer dans le carnet. Réessaie.
        </p>
      )}

      {etat === "erreur" && films.length === 0 && (
        <p className="alerte">Impossible de charger les films. Tu peux réessayer ou passer cette étape.</p>
      )}

      <ul className="grille-demarrage" aria-busy={etat === "chargement"}>
        {films.map((f) => {
          const coche = coches.has(f.id);
          return (
            <li key={f.id}>
              <button
                type="button"
                className={`case-film${coche ? " cochee" : ""}`}
                aria-pressed={coche}
                aria-label={f.annee ? `${f.titre} (${f.annee})` : f.titre}
                onClick={() => basculer(f.id)}
              >
                <Affiche film={f} taille="w185" />
                <span className="case-titre" aria-hidden="true">
                  {f.titre}
                </span>
                <span className="case-coche" aria-hidden="true">
                  ✓
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {(aUnePageSuivante(page, totalPages) || etat === "erreur") && (
        <div className="suite">
          <button type="button" className="bouton-secondaire" onClick={() => charger(page + 1)} disabled={etat === "chargement"}>
            {etat === "chargement" ? "Chargement…" : etat === "erreur" ? "Réessayer" : "Charger d'autres films"}
          </button>
        </div>
      )}
    </section>
  );
}
