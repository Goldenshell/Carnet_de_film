import { useMemo, useState } from "react";
import type { Disponibilite, EntreeCarnet, FilmResume, Genre, Plateforme } from "../types";
import { candidatsTirage, DUREES_TIRAGE, FILTRES_TIRAGE_PAR_DEFAUT, tirer, type FiltresTirage } from "../logic/tirage";
import { useVerificationDisponibilites } from "../hooks/useOffres";
import { Affiche } from "./FicheFilm";
import { formaterDuree, Modale } from "./Modales";
import { CaseDispo, LogoPlateforme } from "./Plateformes";

interface Props {
  entrees: EntreeCarnet[];
  genres: Genre[];
  mes: Plateforme[];
  cache: Map<number, Disponibilite> | undefined;
  onOuvrir: (f: FilmResume) => void;
  onChoisirPlateformes: () => void;
  onFermer: () => void;
}

/** V5 : tirage au sort d'un film « Ça me tente », avec filtres de durée, de genre et de plateformes. */
export function ModaleTirage({ entrees, genres, mes, cache, onOuvrir, onChoisirPlateformes, onFermer }: Props) {
  const [filtres, setFiltres] = useState<FiltresTirage>(FILTRES_TIRAGE_PAR_DEFAUT);
  const [tireId, setTireId] = useState<number | undefined>();

  const envies = useMemo(() => entrees.filter((e) => e.statut === "envie"), [entrees]);
  const idsEnvie = useMemo(() => envies.map((e) => e.filmId), [envies]);
  // Durées et offres complétées en arrière-plan tant que la fenêtre est ouverte.
  const verif = useVerificationDisponibilites(true, idsEnvie, cache);

  const mesIds = useMemo(() => new Set(mes.map((m) => m.id)), [mes]);
  const effectifs: FiltresTirage = { ...filtres, dispo: filtres.dispo && mes.length > 0 };
  const candidats = candidatsTirage(envies, effectifs, cache ?? new Map(), mesIds);
  const genresEnvie = useMemo(() => {
    const ids = new Set(envies.flatMap((e) => e.film.genreIds));
    return genres.filter((g) => ids.has(g.id));
  }, [envies, genres]);

  const tire = envies.find((e) => e.filmId === tireId);
  const dispo = tire ? cache?.get(tire.filmId) : undefined;
  const duree = dispo?.dureeMin;

  const maj = (p: Partial<FiltresTirage>) => {
    setFiltres((f) => ({ ...f, ...p }));
    setTireId(undefined);
  };
  const lancer = () => setTireId(tirer(candidats, tireId)?.filmId);

  return (
    <Modale titre="Tirer au sort" onFermer={onFermer}>
      <h2>🎲 Tirer au sort</h2>
      <p className="note-discrete">Un film au hasard parmi tes « Ça me tente ».</p>
      <div className="barre-filtres">
        <label className="champ">
          <span>Durée</span>
          <select
            value={filtres.dureeMax ?? ""}
            onChange={(e) => maj({ dureeMax: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Toutes</option>
            {DUREES_TIRAGE.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Genre</span>
          <select
            value={filtres.genreId ?? ""}
            onChange={(e) => maj({ genreId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Tous les genres</option>
            {genresEnvie.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nom}
              </option>
            ))}
          </select>
        </label>
        <CaseDispo mes={mes} coche={filtres.dispo} onChange={(v) => maj({ dispo: v })} onChoisir={onChoisirPlateformes} />
      </div>
      <p className="note-discrete" role="status">
        {candidats.length} film{candidats.length > 1 ? "s" : ""} candidat{candidats.length > 1 ? "s" : ""}
        {verif.restants > 0 && ` · vérification des durées et plateformes… encore ${verif.restants}`}
      </p>

      {candidats.length === 0 ? (
        <p className="vide">Aucun film « Ça me tente » ne correspond à ces filtres.</p>
      ) : !tire ? (
        <p className="suite">
          <button type="button" className="bouton-principal" onClick={lancer}>
            Tirer un film
          </button>
        </p>
      ) : (
        <div className="resultat-tirage" aria-live="polite">
          <Affiche film={tire.film} taille="w185" />
          <div>
            <h3>{tire.film.titre}</h3>
            <p className="fiche-meta">
              {[tire.film.annee ?? "Année inconnue", duree ? formaterDuree(duree) : null].filter(Boolean).join(" · ")}
            </p>
            {dispo && dispo.abonnement.length > 0 ? (
              <ul className="liste-offres">
                {dispo.abonnement.map((p) => (
                  <li key={p.id} className={mesIds.has(p.id) ? "chez-moi" : undefined}>
                    <LogoPlateforme p={p} />
                    <span>{p.nom}</span>
                    {mesIds.has(p.id) && <span className="badge-chez-moi">✓ chez toi</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="note-discrete">{dispo ? "Pas d'abonnement connu en France." : "Plateformes pas encore vérifiées."}</p>
            )}
            <div className="actions-tirage">
              <button type="button" className="bouton-secondaire" onClick={lancer} disabled={candidats.length < 2}>
                Un autre
              </button>
              <button type="button" className="bouton-principal" onClick={() => onOuvrir(tire.film)}>
                Voir la fiche
              </button>
            </div>
          </div>
        </div>
      )}
    </Modale>
  );
}
