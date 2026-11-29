import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Caracteristiques, EntreeCarnet, FilmResume, Genre } from "./types";
import { db } from "./db";
import { listeGenres, MODE_DEMO } from "./api/tmdb";
import { GENRES_PAR_DEFAUT } from "./api/genres";
import { afficherDemarrageAuto, REGLAGE_DEMARRAGE, type DernierTri } from "./logic/tri";
import { Decouvrir } from "./components/Decouvrir";
import { Trier } from "./components/Trier";
import { Carnet } from "./components/Carnet";
import { Statistiques } from "./components/Statistiques";
import { Demarrage } from "./components/Demarrage";
import { ModaleAPropos, ModaleDetails } from "./components/Modales";
import { ModalePlateformes } from "./components/Plateformes";
import { useMesPlateformes } from "./hooks/useOffres";
import { useEnLigne } from "./hooks/useEnLigne";

type Vue = "decouvrir" | "trier" | "carnet" | "stats";

export default function App() {
  const [vue, setVue] = useState<Vue>("decouvrir");
  const [genres, setGenres] = useState<Genre[]>(GENRES_PAR_DEFAUT);
  const [ouvert, setOuvert] = useState<FilmResume | null>(null);
  const [aPropos, setAPropos] = useState(false);
  const [plateformesOuvert, setPlateformesOuvert] = useState(false);
  const mes = useMesPlateformes();
  const enLigne = useEnLigne();
  const choisirPlateformes = () => setPlateformesOuvert(true);
  // Dernier tri annulable, gardé ici pour survivre au démontage de l'onglet Trier.
  const [dernierTri, setDernierTri] = useState<DernierTri | null>(null);

  const entrees = useLiveQuery(() => db.entrees.toArray(), [], [] as EntreeCarnet[]);
  const caracs = useLiveQuery(() => db.caracteristiques.toArray(), [], [] as Caracteristiques[]);
  const parId = useMemo(() => new Map(entrees.map((e) => [e.filmId, e])), [entrees]);
  const nomsGenres = useMemo(() => new Map(genres.map((g) => [g.id, g.nom])), [genres]);

  // `undefined` tant que la base n'a pas répondu : on n'affiche rien, pour éviter un flash de l'écran de démarrage.
  const etatDemarrage = useLiveQuery(
    async () => {
      try {
        return {
          fait: (await db.reglages.get(REGLAGE_DEMARRAGE))?.valeur === true,
          nbEntrees: await db.entrees.count(),
        };
      } catch {
        // Base illisible : on saute l'écran de démarrage pour garder l'appli utilisable.
        return { fait: true, nbEntrees: 0 };
      }
    },
    [],
  );
  const [demarrageForce, setDemarrageForce] = useState(false);
  // Une fois fermé, l'écran ne revient pas tout seul dans cette session, même avant que la base le reflète.
  const [demarrageFerme, setDemarrageFerme] = useState(false);
  // Décision prise à la première réponse de la base, puis figée : vider son carnet en cours de session
  // (carnet de la V1, sans réglage) ne doit pas faire surgir l'écran de démarrage.
  const autoFige = useRef<boolean | undefined>(undefined);
  if (autoFige.current === undefined) autoFige.current = afficherDemarrageAuto(etatDemarrage);
  const auto = autoFige.current;
  const enDemarrage = demarrageForce || (auto === true && !demarrageFerme);

  useEffect(() => {
    void listeGenres().then(setGenres);
  }, []);

  const finDemarrage = () => {
    setDemarrageForce(false);
    setDemarrageFerme(true);
    setVue("trier");
  };

  return (
    <div className="app">
      <header className="entete">
        <h1>
          <span aria-hidden="true">🎬</span> Carnet de films
        </h1>
        {!enDemarrage && auto !== undefined && (
          <nav className="navigation" aria-label="Sections">
            <button type="button" aria-current={vue === "decouvrir"} onClick={() => setVue("decouvrir")}>
              Découvrir
            </button>
            <button type="button" aria-current={vue === "trier"} onClick={() => setVue("trier")}>
              Trier
            </button>
            <button type="button" aria-current={vue === "carnet"} onClick={() => setVue("carnet")}>
              Mon carnet <span className="compteur">{entrees.length}</span>
            </button>
            <button type="button" aria-current={vue === "stats"} onClick={() => setVue("stats")}>
              Statistiques
            </button>
          </nav>
        )}
        <button type="button" className="lien" onClick={choisirPlateformes}>
          Mes plateformes{mes.length > 0 ? ` (${mes.length})` : ""}
        </button>
        {/* Aussi dans l'en-tête : avec le défilement infini, le pied de page devient difficile à atteindre. */}
        <button type="button" className="lien" onClick={() => setAPropos(true)}>
          À propos
        </button>
      </header>

      {!enLigne && (
        <p className="bandeau-hors-ligne" role="status">
          Hors connexion : ton carnet reste consultable
        </p>
      )}
      {MODE_DEMO && (
        <p className="bandeau-demo" role="note">
          Mode démo : 8 films d'exemple. Ajoute ton jeton TMDB dans <code>.env.local</code> pour accéder à tout le
          catalogue.
        </p>
      )}

      <main>
        {auto === undefined && !demarrageForce ? null : enDemarrage ? (
          <Demarrage onFini={finDemarrage} />
        ) : vue === "decouvrir" ? (
          <Decouvrir parId={parId} genres={nomsGenres} onOuvrir={setOuvert} mes={mes} onChoisirPlateformes={choisirPlateformes} />
        ) : vue === "trier" ? (
          <Trier
            parId={parId}
            genres={nomsGenres}
            onOuvrir={setOuvert}
            onRefaireDemarrage={() => setDemarrageForce(true)}
            dernier={dernierTri}
            setDernier={setDernierTri}
            mes={mes}
            onChoisirPlateformes={choisirPlateformes}
          />
        ) : vue === "carnet" ? (
          <Carnet
            entrees={entrees}
            genres={genres}
            nomsGenres={nomsGenres}
            onOuvrir={setOuvert}
            mes={mes}
            onChoisirPlateformes={choisirPlateformes}
          />
        ) : (
          <Statistiques entrees={entrees} nomsGenres={nomsGenres} caracs={caracs} />
        )}
      </main>

      <footer className="pied">
        <button type="button" className="lien" onClick={() => setAPropos(true)}>
          À propos et crédits
        </button>
        <span>Données de films : TMDB</span>
      </footer>

      {ouvert && (
        <ModaleDetails key={ouvert.id} film={ouvert} entree={parId.get(ouvert.id)} genres={nomsGenres} mes={mes} onFermer={() => setOuvert(null)} />
      )}
      {aPropos && <ModaleAPropos onFermer={() => setAPropos(false)} />}
      {plateformesOuvert && <ModalePlateformes mes={mes} onFermer={() => setPlateformesOuvert(false)} />}
    </div>
  );
}
