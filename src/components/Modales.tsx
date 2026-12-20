import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Disponibilite, EntreeCarnet, FilmDetails, FilmResume, Plateforme } from "../types";
import { detailsFilm, MODE_DEMO } from "../api/tmdb";
import { estAnnulation } from "../logic/erreurs";
import { fusionnerDetails } from "../logic/resumes";
import { Affiche, BoutonsStatut, Etoiles, MentionLangue } from "./FicheFilm";
import { useDisponibilite, type EtatOffres } from "../hooks/useOffres";
import { LogoPlateforme, MentionJustWatch } from "./Plateformes";
import { JournalVisionnages, NotePerso } from "./Journal";

export function Modale({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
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

export const formaterDuree = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;

const GROUPES: { cle: "abonnement" | "location" | "achat"; titre: string }[] = [
  { cle: "abonnement", titre: "Abonnement" },
  { cle: "location", titre: "Location" },
  { cle: "achat", titre: "Achat" },
];

/** V5 : où voir le film en France (abonnement, location, achat), mes plateformes mises en avant. */
function OuLeVoir({ dispo, etat, mes }: { dispo?: Disponibilite; etat: EtatOffres; mes: Set<number> }) {
  const groupes = dispo ? GROUPES.filter((g) => dispo[g.cle].length > 0) : [];
  return (
    <section className="ou-voir" aria-labelledby="titre-ou-voir">
      <h3 id="titre-ou-voir">Où le voir en France</h3>
      {!dispo ? (
        <p className="note-discrete">
          {etat === "erreur" ? "Offres de streaming indisponibles pour le moment." : "Recherche des offres…"}
        </p>
      ) : groupes.length === 0 ? (
        <p className="note-discrete">Pas d'offre de streaming connue en France pour ce film.</p>
      ) : (
        groupes.map((g) => (
          <div key={g.cle} className="groupe-offres">
            <h4>{g.titre}</h4>
            <ul>
              {dispo[g.cle].map((p: Plateforme) => {
                const chezMoi = g.cle === "abonnement" && mes.has(p.id);
                return (
                  <li key={p.id} className={chezMoi ? "chez-moi" : undefined}>
                    <LogoPlateforme p={p} />
                    <span>{p.nom}</span>
                    {chezMoi && <span className="badge-chez-moi">✓ chez toi</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
      {dispo?.lien && (
        <p className="note-discrete">
          <a href={dispo.lien} target="_blank" rel="noreferrer">
            Toutes les offres
          </a>
        </p>
      )}
      <MentionJustWatch />
    </section>
  );
}

export function ModaleDetails({
  film,
  entree,
  genres,
  mes,
  onFermer,
}: {
  film: FilmResume;
  entree?: EntreeCarnet;
  genres: Map<number, string>;
  mes: Plateforme[];
  onFermer: () => void;
}) {
  const { dispo, etat } = useDisponibilite(film.id);
  const mesIds = new Set(mes.map((m) => m.id));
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

  const f: FilmDetails = fusionnerDetails(film, details);
  const duree = f.dureeMin ?? dispo?.dureeMin;
  return (
    <Modale titre={f.titre} onFermer={onFermer}>
      <div className="details">
        <Affiche film={f} taille="w500" />
        <div>
          <h2>{f.titre}</h2>
          <p className="fiche-meta">
            {[f.annee, duree ? formaterDuree(duree) : null, f.titreOriginal].filter(Boolean).join(" · ")}
          </p>
          <ul className="genres">
            {f.genreIds.map((id) => genres.get(id) && <li key={id}>{genres.get(id)}</li>)}
          </ul>
          <p>{f.resume ?? "Pas de résumé disponible."}</p>
          <MentionLangue film={f} />
          {erreur && <p className="note-discrete">Détails complémentaires indisponibles pour le moment.</p>}
          <BoutonsStatut film={film} entree={entree} />
          {entree?.statut === "vu" && <Etoiles entree={entree} />}
          {entree?.statut === "vu" && <JournalVisionnages entree={entree} />}
          {entree && <NotePerso key={entree.filmId} entree={entree} />}
          <OuLeVoir dispo={dispo} etat={etat} mes={mesIds} />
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
      <p>
        Offres de streaming en France :{" "}
        <a href="https://www.justwatch.com/fr" target="_blank" rel="noreferrer">
          données JustWatch
        </a>
        , via TMDB.
      </p>
      {MODE_DEMO && (
        <p className="note-discrete">
          Mode démo actif : ajoute ton jeton TMDB dans <code>.env.local</code> pour chercher parmi tous les films.
        </p>
      )}
    </Modale>
  );
}
