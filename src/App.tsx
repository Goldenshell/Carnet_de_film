import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { EntreeCarnet, FilmResume, Genre } from "./types";
import { db } from "./db";
import { listeGenres, MODE_DEMO } from "./api/tmdb";
import { GENRES_PAR_DEFAUT } from "./api/genres";
import { Decouvrir } from "./components/Decouvrir";
import { Carnet } from "./components/Carnet";
import { ModaleAPropos, ModaleDetails } from "./components/Modales";

type Vue = "decouvrir" | "carnet";

export default function App() {
  const [vue, setVue] = useState<Vue>("decouvrir");
  const [genres, setGenres] = useState<Genre[]>(GENRES_PAR_DEFAUT);
  const [ouvert, setOuvert] = useState<FilmResume | null>(null);
  const [aPropos, setAPropos] = useState(false);

  const entrees = useLiveQuery(() => db.entrees.toArray(), [], [] as EntreeCarnet[]);
  const parId = useMemo(() => new Map(entrees.map((e) => [e.filmId, e])), [entrees]);
  const nomsGenres = useMemo(() => new Map(genres.map((g) => [g.id, g.nom])), [genres]);

  useEffect(() => {
    void listeGenres().then(setGenres);
  }, []);

  return (
    <div className="app">
      <header className="entete">
        <h1>
          <span aria-hidden="true">🎬</span> Carnet de films
        </h1>
        <nav className="navigation" aria-label="Sections">
          <button type="button" aria-current={vue === "decouvrir"} onClick={() => setVue("decouvrir")}>
            Découvrir
          </button>
          <button type="button" aria-current={vue === "carnet"} onClick={() => setVue("carnet")}>
            Mon carnet <span className="compteur">{entrees.length}</span>
          </button>
        </nav>
        {/* Aussi dans l'en-tête : avec le défilement infini, le pied de page devient difficile à atteindre. */}
        <button type="button" className="lien" onClick={() => setAPropos(true)}>
          À propos
        </button>
      </header>

      {MODE_DEMO && (
        <p className="bandeau-demo" role="note">
          Mode démo : 8 films d'exemple. Ajoute ton jeton TMDB dans <code>.env.local</code> pour accéder à tout le
          catalogue.
        </p>
      )}

      <main>
        {vue === "decouvrir" ? (
          <Decouvrir parId={parId} genres={nomsGenres} onOuvrir={setOuvert} />
        ) : (
          <Carnet entrees={entrees} genres={genres} nomsGenres={nomsGenres} onOuvrir={setOuvert} />
        )}
      </main>

      <footer className="pied">
        <button type="button" className="lien" onClick={() => setAPropos(true)}>
          À propos et crédits
        </button>
        <span>Données de films : TMDB</span>
      </footer>

      {ouvert && (
        <ModaleDetails film={ouvert} entree={parId.get(ouvert.id)} genres={nomsGenres} onFermer={() => setOuvert(null)} />
      )}
      {aPropos && <ModaleAPropos onFermer={() => setAPropos(false)} />}
    </div>
  );
}
