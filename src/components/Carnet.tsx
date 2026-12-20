import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Disponibilite, EntreeCarnet, FilmResume, Genre, Plateforme } from "../types";
import { compterParStatut, filtrer, FILTRES_PAR_DEFAUT, trier, type FiltreStatut, type Filtres, type Tri } from "../logic/carnet";
import { compterRetraits, exporterJson, importerJson } from "../db";
import { Affiche, FicheFilm, LIBELLES } from "./FicheFilm";
import { dispoChezToi, filtrerDispo, plateformesChezMoi } from "../logic/plateformes";
import { useCacheDisponibilites, useVerificationDisponibilites } from "../hooks/useOffres";
import { CaseDispo, LogoPlateforme, MentionJustWatch } from "./Plateformes";
import { ModaleTirage } from "./Tirage";

interface Props {
  entrees: EntreeCarnet[];
  genres: Genre[];
  nomsGenres: Map<number, string>;
  onOuvrir: (f: FilmResume) => void;
  mes: Plateforme[];
  onChoisirPlateformes: () => void;
}

const ONGLETS: { valeur: FiltreStatut; texte: string }[] = [
  { valeur: "tous", texte: "Tous" },
  { valeur: "vu", texte: `${LIBELLES.vu.icone} ${LIBELLES.vu.texte}` },
  { valeur: "envie", texte: `${LIBELLES.envie.icone} ${LIBELLES.envie.texte}` },
  { valeur: "pas_pour_moi", texte: `${LIBELLES.pas_pour_moi.icone} ${LIBELLES.pas_pour_moi.texte}` },
];

/** Nombre de films montrés dans l'encart « Dispo chez toi ». */
const ENCART_MAX = 6;

/** V6 : films « Ça me tente » inclus dans mes abonnements, en haut du carnet. */
function EncartDispoChezToi({
  films,
  cache,
  mesIds,
  restants,
  onOuvrir,
  onToutVoir,
}: {
  films: EntreeCarnet[];
  cache: Map<number, Disponibilite>;
  mesIds: Set<number>;
  restants: number;
  onOuvrir: (f: FilmResume) => void;
  onToutVoir: () => void;
}) {
  if (films.length === 0 && restants === 0) return null;
  return (
    <section className="encart-dispo" aria-labelledby="titre-encart-dispo">
      <div className="encart-entete">
        <h3 id="titre-encart-dispo">💛 Dispo chez toi</h3>
        {films.length > 0 && (
          <button type="button" className="lien" onClick={onToutVoir}>
            Tout voir{films.length > ENCART_MAX ? ` (${films.length})` : ""}
          </button>
        )}
      </div>
      {restants > 0 && (
        <p className="note-discrete" role="status">
          Vérification des offres… ({restants} restant{restants > 1 ? "s" : ""})
        </p>
      )}
      {films.length > 0 && (
        <ul className="encart-films">
          {films.slice(0, ENCART_MAX).map((e) => (
            <li key={e.filmId}>
              <button type="button" className="encart-film" onClick={() => onOuvrir(e.film)}>
                <Affiche film={e.film} taille="w185" />
                <span className="encart-titre">{e.film.titre}</span>
                <span className="encart-logos">
                  {plateformesChezMoi(cache.get(e.filmId), mesIds).map((p) => (
                    <LogoPlateforme key={p.id} p={p} />
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <MentionJustWatch />
    </section>
  );
}

export function Carnet({ entrees, genres, nomsGenres, onOuvrir, mes, onChoisirPlateformes }: Props) {
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_PAR_DEFAUT);
  const [tri, setTri] = useState<Tri>("recent");
  const [message, setMessage] = useState("");
  const fichier = useRef<HTMLInputElement>(null);
  const nbRetraits = useLiveQuery(() => compterRetraits(), [], 0);

  const compteurs = useMemo(() => compterParStatut(entrees), [entrees]);
  const [dispo, setDispo] = useState(false);
  const [tirage, setTirage] = useState(false);
  const cache = useCacheDisponibilites();
  const dispoActif = dispo && mes.length > 0;
  const mesIds = useMemo(() => new Set(mes.map((m) => m.id)), [mes]);
  const filtrees = useMemo(() => trier(filtrer(entrees, filtres), tri), [entrees, filtres, tri]);
  // V5 : offres des films qui passent les autres filtres, récupérées en arrière-plan tant que la case est cochée.
  // V6 : et, dès que des plateformes sont choisies, celles des films « Ça me tente » (encart « Dispo chez toi »).
  // Une seule vérification pour les deux, pour ne jamais demander deux fois le même film.
  const avecPlateformes = mes.length > 0;
  const aVerifier = useMemo(() => {
    if (!avecPlateformes) return [];
    const ids = entrees.filter((e) => e.statut === "envie").map((e) => e.filmId);
    return dispoActif ? [...new Set([...ids, ...filtrees.map((e) => e.filmId)])] : ids;
  }, [avecPlateformes, entrees, dispoActif, filtrees]);
  const verif = useVerificationDisponibilites(avecPlateformes, aVerifier, cache);
  const encart = useMemo(
    () => (avecPlateformes && cache ? dispoChezToi(entrees, cache, mesIds) : []),
    [avecPlateformes, cache, entrees, mesIds],
  );
  const affichees = useMemo(
    () => (dispoActif ? filtrerDispo(filtrees, cache ?? new Map(), mesIds) : filtrees),
    [dispoActif, filtrees, cache, mesIds],
  );
  const nbEnvie = compteurs.envie;
  // Seulement les genres présents dans le carnet
  const genresPresents = useMemo(() => {
    const ids = new Set(entrees.flatMap((e) => e.film.genreIds));
    return genres.filter((g) => ids.has(g.id));
  }, [entrees, genres]);

  async function exporter() {
    const blob = new Blob([await exporterJson()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `carnet-de-films-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importer(f: File) {
    try {
      const r = await importerJson(await f.text());
      const parties = [
        `${r.ajoutes} ajouté(s)`,
        `${r.misAJour} mis à jour`,
        `${r.retires} retiré(s)`,
        `${r.inchanges} déjà à jour`,
        ...(r.ignorees ? [`${r.ignorees} ignoré(s) car invalides`] : []),
      ];
      setMessage(`Import terminé : ${parties.join(", ")}.`);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  const maj = (p: Partial<Filtres>) => setFiltres((f) => ({ ...f, ...p }));

  return (
    <section aria-labelledby="titre-carnet">
      <h2 id="titre-carnet" className="sr-only">
        Mon carnet
      </h2>
      {avecPlateformes && cache && !dispoActif && (
        <EncartDispoChezToi
          films={encart}
          cache={cache}
          mesIds={mesIds}
          restants={verif.restants}
          onOuvrir={onOuvrir}
          onToutVoir={() => {
            setFiltres({ ...FILTRES_PAR_DEFAUT, statut: "envie" });
            setDispo(true);
          }}
        />
      )}
      <div className="onglets-statut" role="group" aria-label="Filtrer par statut">
        {ONGLETS.map((o) => (
          <button
            key={o.valeur}
            type="button"
            aria-pressed={filtres.statut === o.valeur}
            className={`puce puce-${o.valeur}${filtres.statut === o.valeur ? " active" : ""}`}
            onClick={() => maj({ statut: o.valeur })}
          >
            {o.texte} <span className="compteur">{compteurs[o.valeur]}</span>
          </button>
        ))}
      </div>

      <div className="barre-filtres">
        <label className="champ champ-titre">
          <span>Titre</span>
          <input
            type="search"
            placeholder="Filtrer par titre…"
            value={filtres.texte}
            onChange={(e) => maj({ texte: e.target.value })}
          />
        </label>
        <label className="champ">
          <span>Genre</span>
          <select
            value={filtres.genreId ?? ""}
            onChange={(e) => maj({ genreId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Tous les genres</option>
            {genresPresents.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Trier par</span>
          <select value={tri} onChange={(e) => setTri(e.target.value as Tri)}>
            <option value="recent">Plus récents</option>
            <option value="titre">Titre (A → Z)</option>
            <option value="note">Meilleure note</option>
            <option value="annee">Année de sortie</option>
          </select>
        </label>
        <CaseDispo mes={mes} coche={dispo} onChange={setDispo} onChoisir={onChoisirPlateformes} />
        <button
          type="button"
          className="bouton-principal"
          onClick={() => setTirage(true)}
          disabled={nbEnvie === 0}
          title={nbEnvie === 0 ? "Ajoute d'abord des films « Ça me tente »" : undefined}
        >
          🎲 Tirer au sort
        </button>
        <div className="sauvegarde">
          <button type="button" className="bouton-secondaire" onClick={() => void exporter()} disabled={!entrees.length && !nbRetraits}>
            ⬇ Exporter
          </button>
          <button type="button" className="bouton-secondaire" onClick={() => fichier.current?.click()}>
            ⬆ Importer
          </button>
          <input
            ref={fichier}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importer(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <p className="aide-sauvegarde">
        Pour passer d'un appareil à l'autre, exporte ici et importe le fichier là-bas : l'import fusionne, et pour chaque
        film la version la plus récente l'emporte, retraits compris.
      </p>
      {message && (
        <p className="info" role="status">
          {message}
        </p>
      )}

      {dispoActif && verif.restants > 0 && (
        <p className="note-discrete" role="status">
          Vérification des plateformes… encore {verif.restants} film{verif.restants > 1 ? "s" : ""}
        </p>
      )}
      {dispoActif && verif.restants === 0 && verif.echecs > 0 && (
        <p className="note-discrete" role="status">
          {verif.echecs} film{verif.echecs > 1 ? "s" : ""} non vérifié{verif.echecs > 1 ? "s" : ""} (offres indisponibles).
        </p>
      )}
      {entrees.length === 0 ? (
        <p className="vide">Ton carnet est vide. Va dans « Découvrir » et clique sur un statut pour ajouter un film.</p>
      ) : affichees.length === 0 ? (
        <p className="vide">Aucun film ne correspond à ces filtres.</p>
      ) : (
        <div className="grille">
          {affichees.map((e) => (
            <FicheFilm key={e.filmId} film={e.film} entree={e} genres={nomsGenres} onOuvrir={onOuvrir} />
          ))}
        </div>
      )}
      {tirage && (
        <ModaleTirage
          entrees={entrees}
          genres={genres}
          mes={mes}
          cache={cache}
          onOuvrir={(f) => {
            setTirage(false);
            onOuvrir(f);
          }}
          onChoisirPlateformes={() => {
            setTirage(false);
            onChoisirPlateformes();
          }}
          onFermer={() => setTirage(false)}
        />
      )}
    </section>
  );
}
