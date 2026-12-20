import { useState } from "react";
import { STATUTS, type EntreeCarnet, type FilmResume, type Note, type Statut } from "../types";
import { urlAffiche } from "../api/tmdb";
import { basculerStatut, noter } from "../db";
import { resumeVisionnages } from "../logic/journal";

export const LIBELLES: Record<Statut, { icone: string; texte: string }> = {
  vu: { icone: "✅", texte: "Déjà vu" },
  envie: { icone: "💛", texte: "Ça me tente" },
  pas_pour_moi: { icone: "🚫", texte: "Pas pour moi" },
};

export function Affiche({ film, taille = "w342" }: { film: FilmResume; taille?: "w185" | "w342" | "w500" }) {
  const url = urlAffiche(film.affiche, taille);
  // V5 : hors connexion (ou image introuvable), on montre le visuel de remplacement.
  const [casse, setCasse] = useState<string | undefined>();
  if (url && casse !== url) {
    return <img className="affiche" src={url} alt={`Affiche de ${film.titre}`} loading="lazy" onError={() => setCasse(url)} />;
  }
  return (
    <div className="affiche affiche-vide" aria-hidden="true">
      <span>{film.titre.slice(0, 1)}</span>
    </div>
  );
}

/** Indique que le résumé affiché vient du repli anglais de TMDB. */
export function MentionLangue({ film }: { film: FilmResume }) {
  return film.resume && film.resumeEnAnglais ? <p className="note-discrete resume-langue">Résumé en anglais</p> : null;
}

export function BoutonsStatut({ film, entree }: { film: FilmResume; entree?: EntreeCarnet }) {
  return (
    <div className="statuts" role="group" aria-label={`Statut de ${film.titre}`}>
      {STATUTS.map((s) => {
        const actif = entree?.statut === s;
        return (
          <button
            key={s}
            type="button"
            className={`statut statut-${s}${actif ? " actif" : ""}`}
            aria-pressed={actif}
            onClick={() => void basculerStatut(film, s)}
            title={actif ? "Recliquer pour retirer" : LIBELLES[s].texte}
          >
            <span aria-hidden="true">{LIBELLES[s].icone}</span> {LIBELLES[s].texte}
          </button>
        );
      })}
    </div>
  );
}

export function Etoiles({ entree }: { entree: EntreeCarnet }) {
  return (
    <div className="etoiles" role="group" aria-label="Ma note">
      {([1, 2, 3, 4, 5] as Note[]).map((n) => {
        const pleine = (entree.note ?? 0) >= n;
        return (
          <button
            key={n}
            type="button"
            className={`etoile${pleine ? " pleine" : ""}`}
            aria-pressed={entree.note === n}
            aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 5`}
            onClick={() => void noter(entree.filmId, n)}
          >
            {pleine ? "★" : "☆"}
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  film: FilmResume;
  entree?: EntreeCarnet;
  genres: Map<number, string>;
  onOuvrir: (film: FilmResume) => void;
}

export function FicheFilm({ film, entree, genres, onOuvrir }: Props) {
  const noms = film.genreIds.map((id) => genres.get(id)).filter(Boolean).slice(0, 3);
  const vuLe = entree?.statut === "vu" ? resumeVisionnages(entree.vuesLe) : null;
  return (
    <article className={`fiche${entree ? ` fiche-${entree.statut}` : ""}`}>
      <button type="button" className="fiche-visuel" onClick={() => onOuvrir(film)} aria-label={`Détails de ${film.titre}`}>
        <Affiche film={film} />
      </button>
      <div className="fiche-corps">
        <h3 className="fiche-titre">{film.titre}</h3>
        <p className="fiche-meta">
          {film.annee ?? "Année inconnue"}
          {film.titreOriginal && <span className="titre-original"> · {film.titreOriginal}</span>}
        </p>
        {noms.length > 0 && (
          <ul className="genres">
            {noms.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {film.resume && <p className="fiche-resume">{film.resume}</p>}
        <MentionLangue film={film} />
        <div className="fiche-actions">
          <BoutonsStatut film={film} entree={entree} />
          {entree?.statut === "vu" && <Etoiles entree={entree} />}
          {vuLe && <p className="fiche-vu-le">{vuLe}</p>}
        </div>
      </div>
    </article>
  );
}

