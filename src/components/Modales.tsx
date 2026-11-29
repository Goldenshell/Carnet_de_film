import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EntreeCarnet, FilmDetails, FilmResume } from "../types";
import { detailsFilm, MODE_DEMO } from "../api/tmdb";
import { estAnnulation } from "../logic/erreurs";
import { Affiche, BoutonsStatut, Etoiles } from "./FicheFilm";

function Modale({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modale"
      aria-label={titre}
      onClose={onFermer}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <div className="modale-contenu">
        <button type="button" className="fermer" onClick={() => ref.current?.close()} aria-label="Fermer">
          ✕
        </button>
        {children}
      </div>
    </dialog>
  );
}

const formaterDuree = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;

export function ModaleDetails({
  film,
  entree,
  genres,
  onFermer,
}: {
  film: FilmResume;
  entree?: EntreeCarnet;
  genres: Map<number, string>;
  onFermer: () => void;
}) {
  const [details, setDetails] = useState<FilmDetails | undefined>();
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    detailsFilm(film.id, ctrl.signal)
      .then(setDetails)
      .catch((e: unknown) => {
        if (!estAnnulation(e)) setErreur(true);
      });
    return () => ctrl.abort();
  }, [film.id]);

  const f: FilmDetails = { ...film, ...details };
  return (
    <Modale titre={f.titre} onFermer={onFermer}>
      <div className="details">
        <Affiche film={f} taille="w500" />
        <div>
          <h2>{f.titre}</h2>
          <p className="fiche-meta">
            {[f.annee, f.dureeMin ? formaterDuree(f.dureeMin) : null, f.titreOriginal].filter(Boolean).join(" · ")}
          </p>
          <ul className="genres">
            {f.genreIds.map((id) => genres.get(id) && <li key={id}>{genres.get(id)}</li>)}
          </ul>
          <p>{f.resume ?? "Pas de résumé disponible."}</p>
          {erreur && <p className="note-discrete">Détails complémentaires indisponibles pour le moment.</p>}
          <BoutonsStatut film={film} entree={entree} />
          {entree?.statut === "vu" && <Etoiles entree={entree} />}
        </div>
      </div>
    </Modale>
  );
}

export function ModaleAPropos({ onFermer }: { onFermer: () => void }) {
  return (
    <Modale titre="À propos" onFermer={onFermer}>
      <h2>À propos</h2>
      <p>
        Carnet de films : un carnet personnel pour noter les films vus, ceux qui te tentent et ceux qui ne sont pas
        pour toi. Tes données restent dans ce navigateur.
      </p>
      <h3>Crédits</h3>
      <div className="credit-tmdb">
        {/* Logo officiel « Alt short (blue) », themoviedb.org/about/logos-attribution */}
        <img className="logo-tmdb" src={`${import.meta.env.BASE_URL}tmdb-logo.svg`} alt="TMDB" width={137} height={18} />
        <p>
          This product uses the TMDB API but is not endorsed or certified by TMDB. Données et images de films :{" "}
          <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
            The Movie Database (TMDB)
          </a>
          .
        </p>
      </div>
      {MODE_DEMO && (
        <p className="note-discrete">
          Mode démo actif : ajoute ton jeton TMDB dans <code>.env.local</code> pour chercher parmi tous les films.
        </p>
      )}
    </Modale>
  );
}
