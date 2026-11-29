import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Caracteristiques, EntreeCarnet, FilmResume } from "../types";
import { caracteristiquesFilm, chargerLotPourToi, chargerPage, MODE_DEMO, type PageFilms } from "../api/tmdb";
import { assezDeGouts, construireProfil, filmsAAnalyser, planPourToi, prochainLot } from "../logic/gouts";
import { cleSource, decoderChoix, fusionnerSansDoublons, LISTES } from "../logic/decouverte";
import {
  ACTIONS_TRI,
  annulationValide,
  doitRecharger,
  fileSuggestions,
  TOUCHES,
  toucheVersAction,
  type ActionTri,
  type DernierTri,
} from "../logic/tri";
import { db, enregistrerCaracteristiques, poserStatut, restaurerEntree } from "../db";
import { Affiche, Etoiles, LIBELLES } from "./FicheFilm";

const LIBELLE_ACTION: Record<ActionTri, { icone: string; texte: string }> = {
  ...LIBELLES,
  passer: { icone: "⏭", texte: "Passer" },
};

interface Props {
  parId: Map<number, EntreeCarnet>;
  genres: Map<number, string>;
  onOuvrir: (f: FilmResume) => void;
  onRefaireDemarrage: () => void;
  /** Gardé par App : le bouton Annuler survit à un changement d'onglet. */
  dernier: DernierTri | null;
  setDernier: (d: DernierTri | null) => void;
}

/** V3 : suggestions tirées du profil de goûts. Gérée ici, pas dans les sources partagées avec Découvrir. */
const POUR_TOI = "pour_toi";
/** Films du carnet analysés au plus (mots-clés, réalisateurs) par visite de l'onglet, et en parallèle. */
const ANALYSE_MAX = 60;
const ANALYSE_PARALLELE = 3;

const estUnChamp = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName));

export function Trier({ parId, genres, onOuvrir, onRefaireDemarrage, dernier: dernierBrut, setDernier }: Props) {
  // « Pour toi » par défaut dès qu'il y a assez de goûts dans le carnet.
  const [choix, setChoixEtat] = useState(() => (assezDeGouts(parId.values()) ? POUR_TOI : "populaires"));
  const choixTouche = useRef(false);
  const setChoix = (c: string) => {
    choixTouche.current = true;
    setChoixEtat(c);
  };
  const pourToi = choix === POUR_TOI;
  const source = useMemo(() => decoderChoix(choix), [choix]);
  const cle = pourToi ? POUR_TOI : cleSource(source);

  const [candidats, setCandidats] = useState<FilmResume[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [pagesVides, setPagesVides] = useState(0);
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const [traites, setTraites] = useState<Set<number>>(new Set());
  const [enTete, setEnTeteEtat] = useState<FilmResume | undefined>();
  // Film modifié ou retiré ailleurs depuis : on ne propose plus d'annuler, pour ne pas écraser ce changement.
  const dernier = dernierBrut && annulationValide(dernierBrut, parId.get(dernierBrut.film.id)) ? dernierBrut : null;
  const [erreurAction, setErreurAction] = useState(false);
  // V3 : explication de chaque suggestion « Pour toi », gardée par film (survit à Annuler).
  const [explications, setExplications] = useState<Map<number, string>>(new Map());
  const [planVide, setPlanVide] = useState(false);

  // Refs lues par les promesses et le clavier, qui doivent voir l'état courant.
  // `traitesRef` est rempli tout de suite : un double clic ne peut pas trier deux fois le même film.
  const traitesRef = useRef(new Set<number>());
  const dansCarnetRef = useRef(new Set<number>());
  const candidatsRef = useRef<FilmResume[]>([]);
  const sourceRef = useRef(source);
  const pageRef = useRef(0);
  const ctrlRef = useRef<AbortController | null>(null);
  const enCours = useRef(false);
  const enTeteRef = useRef<FilmResume | undefined>(undefined);
  const pourToiRef = useRef(pourToi);
  const pistesFaitesRef = useRef(new Set<string>());
  const entreesRef = useRef<EntreeCarnet[]>([]);
  const genresRef = useRef(genres);
  genresRef.current = genres;
  const setEnTete = (f: FilmResume | undefined) => {
    enTeteRef.current = f;
    setEnTeteEtat(f);
  };

  const dansCarnet = useMemo(() => new Set(parId.keys()), [parId]);
  dansCarnetRef.current = dansCarnet;
  const entrees = useMemo(() => [...parId.values()], [parId]);
  entreesRef.current = entrees;

  // V3 : mots-clés et réalisateurs déjà en cache.
  const caracsListe = useLiveQuery(() => db.caracteristiques.toArray(), []);
  const caracs = useMemo(() => new Map((caracsListe ?? []).map((c) => [c.filmId, c])), [caracsListe]);
  const caracsRef = useRef<Map<number, Caracteristiques>>(caracs);
  caracsRef.current = caracs;
  candidatsRef.current = candidats;

  const file = fileSuggestions(candidats, dansCarnet, traites, enTete);
  const courant = file[0];

  const charger = useCallback((numero: number) => {
    const ctrl = ctrlRef.current;
    if (!ctrl || enCours.current) return;
    enCours.current = true;
    setEtat("chargement");
    const requete: Promise<PageFilms> = pourToiRef.current
      ? // Profil lu au moment du chargement : il évolue au fil du tri et de l'analyse.
        chargerLotPourToi(
          construireProfil(entreesRef.current, caracsRef.current),
          pistesFaitesRef.current,
          genresRef.current,
          ctrl.signal,
        ).then((r) => {
          if (ctrl.signal.aborted) return { films: [], page: numero, totalPages: numero };
          r.lot.forEach((c) => pistesFaitesRef.current.add(c));
          if (numero === 1 && r.lot.length === 0) setPlanVide(true);
          setExplications((avant) => {
            const m = new Map(avant);
            for (const sug of r.suggestions) if (!m.has(sug.film.id)) m.set(sug.film.id, sug.explication);
            return m;
          });
          return { films: r.suggestions.map((sug) => sug.film), page: numero, totalPages: r.reste ? numero + 1 : numero };
        })
      : chargerPage(sourceRef.current, numero, ctrl.signal);
    requete
      .then((r) => {
        if (ctrl.signal.aborted) return;
        const connus = new Set(candidatsRef.current.map((f) => f.id));
        const nouveaux = r.films.filter(
          (f) => !connus.has(f.id) && !dansCarnetRef.current.has(f.id) && !traitesRef.current.has(f.id),
        ).length;
        pageRef.current = r.page;
        setCandidats((avant) => fusionnerSansDoublons(avant, r.films));
        setPage(r.page);
        setTotalPages(r.films.length === 0 ? r.page : r.totalPages);
        setPagesVides((n) => (nouveaux === 0 ? n + 1 : 0));
        setEtat("ok");
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted || (e as Error).name === "AbortError") return;
        setEtat("erreur");
      })
      .finally(() => {
        if (ctrlRef.current === ctrl) enCours.current = false;
      });
  }, []);

  // Nouvelle source : on repart de la page 1. Les films déjà traités restent écartés.
  useEffect(() => {
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    sourceRef.current = source;
    pourToiRef.current = pourToi;
    pistesFaitesRef.current = new Set();
    setPlanVide(false);
    pageRef.current = 0;
    enCours.current = false;
    candidatsRef.current = [];
    setCandidats([]);
    setPage(0);
    setTotalPages(0);
    setPagesVides(0);
    setEnTete(undefined);
    charger(1);
    return () => ctrl.abort();
    // `source` est entièrement décrite par `cle`.
  }, [cle, charger]);

  // Le carnet arrive après le premier rendu (ou se remplit à l'écran de démarrage) : on passe une fois
  // sur « Pour toi » tant que l'utilisateur n'a ni choisi de liste ni trié de film.
  useEffect(() => {
    if (!choixTouche.current && !pourToi && traitesRef.current.size === 0 && assezDeGouts(entrees)) {
      choixTouche.current = true;
      setChoixEtat(POUR_TOI);
    }
  }, [entrees, pourToi]);

  // V3 : récupère en arrière-plan mots-clés et réalisateurs des films du carnet qui n'en ont pas encore.
  const analyseCtrlRef = useRef<AbortController | null>(null);
  const analyseEnCours = useRef(new Set<number>());
  const analyseEchecs = useRef(new Set<number>());
  // Films déjà enregistrés pendant cette visite (le cache lu par useLiveQuery peut avoir un temps de retard).
  const analyseFaits = useRef(new Set<number>());
  const nbAnalysesRef = useRef(0);
  // Les compteurs vivent dans des refs : on force juste un rendu quand l'un d'eux bouge.
  const [, rafraichirAnalyse] = useReducer((n: number) => n + 1, 0);
  const caracsChargees = caracsListe !== undefined;
  const aAnalyser = (max: number) =>
    filmsAAnalyser(
      entreesRef.current,
      new Set([...caracsRef.current.keys(), ...analyseFaits.current, ...analyseEchecs.current, ...analyseEnCours.current]),
      max,
    );

  useEffect(() => {
    if (!pourToi) return;
    const ctrl = new AbortController();
    analyseCtrlRef.current = ctrl;
    return () => {
      ctrl.abort();
      analyseCtrlRef.current = null;
      analyseEnCours.current.clear();
    };
  }, [pourToi]);

  useEffect(() => {
    const ctrl = analyseCtrlRef.current;
    if (!pourToi || !caracsChargees || !ctrl) return;
    const travailler = async () => {
      while (!ctrl.signal.aborted && nbAnalysesRef.current < ANALYSE_MAX) {
        const [film] = aAnalyser(1);
        if (!film) return;
        analyseEnCours.current.add(film.id);
        nbAnalysesRef.current += 1;
        try {
          const c = await caracteristiquesFilm(film.id, ctrl.signal);
          if (ctrl.signal.aborted) return;
          await enregistrerCaracteristiques(c);
          analyseFaits.current.add(c.filmId);
        } catch {
          if (!ctrl.signal.aborted) analyseEchecs.current.add(film.id);
        } finally {
          // Interrompu (changement de source, démontage) : l'essai ne compte pas, le film sera repris.
          if (ctrl.signal.aborted) nbAnalysesRef.current -= 1;
          else analyseEnCours.current.delete(film.id);
          rafraichirAnalyse();
        }
      }
    };
    // Relancé quand le carnet change ; les films déjà en cours ne sont pas repris.
    for (let i = analyseEnCours.current.size; i < ANALYSE_PARALLELE; i++) void travailler();
  }, [pourToi, caracsChargees, entrees]); // eslint-disable-line react-hooks/exhaustive-deps
  const restantsAnalyse =
    pourToi && caracsChargees ? aAnalyser(Math.max(0, ANALYSE_MAX - nbAnalysesRef.current)).length + analyseEnCours.current.size : 0;

  // Il reste peu de films : on charge la page suivante.
  const aRecharger = etat === "ok" && doitRecharger(file.length, page, totalPages, pagesVides);
  useEffect(() => {
    if (aRecharger) charger(pageRef.current + 1);
  }, [aRecharger, file.length, page, charger]);

  const marquerTraite = (id: number, oui: boolean) => {
    if (oui) traitesRef.current.add(id);
    else traitesRef.current.delete(id);
    setTraites(new Set(traitesRef.current));
  };

  // Film réellement affiché (mis à jour après le rendu) : une action ne vise que la carte que l'utilisateur voit.
  const afficheRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    afficheRef.current = courant?.id;
  });

  const agir = async (action: ActionTri, idVise: number | undefined) => {
    // Carte courante recalculée depuis les refs. Si elle a déjà changé (double clic, touches rapides),
    // l'action visait la carte précédente, déjà triée : on l'ignore plutôt que trier un film pas encore vu.
    const film = fileSuggestions(candidatsRef.current, dansCarnetRef.current, traitesRef.current, enTeteRef.current)[0];
    if (!film || film.id !== idVise) return;
    marquerTraite(film.id, true);
    setErreurAction(false);
    if (enTeteRef.current?.id === film.id) setEnTete(undefined);
    if (action === "passer") {
      setDernier({ film, action });
      return;
    }
    try {
      const avant = await poserStatut(film, action);
      setDernier({ film, action, avant });
    } catch {
      // Rien n'a été écrit : le film redevient la carte courante.
      marquerTraite(film.id, false);
      setEnTete(film);
      setErreurAction(true);
    }
  };

  const annuler = async () => {
    const d = dernier;
    if (!d) return;
    setDernier(null);
    if (d.action !== "passer") {
      try {
        await restaurerEntree(d.film.id, d.avant);
      } catch {
        setDernier(d);
        setErreurAction(true);
        return;
      }
    }
    marquerTraite(d.film.id, false);
    setEnTete(d.film);
  };

  // Raccourcis 1, 2, 3, 0. Une ref évite de réabonner l'écouteur à chaque rendu.
  const agirRef = useRef(agir);
  agirRef.current = agir;
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.repeat || document.querySelector("dialog[open]")) return;
      const action = toucheVersAction({
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        dansUnChamp: estUnChamp(e.target),
      });
      if (!action) return;
      e.preventDefault();
      void agirRef.current(action, afficheRef.current);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  const genresTries = useMemo(() => [...genres].sort((a, b) => a[1].localeCompare(b[1], "fr")), [genres]);
  const noms = courant ? courant.genreIds.map((id) => genres.get(id)).filter(Boolean) : [];
  const entreeDernier = dernier ? parId.get(dernier.film.id) : undefined;
  const fin = !courant && etat === "ok" && !aRecharger;

  // « Pour toi » à court de films (ou profil encore vide) : dès que le carnet ou l'analyse en arrière-plan
  // font apparaître des pistes pas encore interrogées, on reprend le chargement.
  useEffect(() => {
    if (!pourToi || !fin) return;
    const profil = construireProfil(entrees, caracs);
    if (prochainLot(planPourToi(profil), pistesFaitesRef.current, 1).length === 0) return;
    setPlanVide(false);
    charger(pageRef.current + 1);
  }, [pourToi, fin, entrees, caracs, charger]);

  return (
    <section className="trier" aria-labelledby="titre-trier">
      <div className="entete-liste">
        <div>
          <h2 id="titre-trier">
            Trier des suggestions
          </h2>
          <p className="sous-titre">
            {MODE_DEMO ? "Films de démo · " : ""}Un film à la fois. Raccourcis : 1, 2, 3, et 0 pour passer.
          </p>
        </div>
        <label className="champ">
          <span>Suggestions</span>
          <select value={choix} onChange={(e) => setChoix(e.target.value)}>
            <option value={POUR_TOI}>✨ Pour toi</option>
            <optgroup label="Sélections">
              {LISTES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.libelle}
                </option>
              ))}
            </optgroup>
            <optgroup label="Par genre">
              {genresTries.map(([id, nom]) => (
                <option key={id} value={`genre:${id}`}>
                  {nom}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>

      {restantsAnalyse > 0 && (
        <p className="note-discrete" role="status">
          Analyse de tes goûts… encore {restantsAnalyse} film{restantsAnalyse > 1 ? "s" : ""}
        </p>
      )}

      <p className="sr-only" aria-live="polite">
        {courant ? `Film à trier : ${courant.titre}${courant.annee ? `, ${courant.annee}` : ""}` : ""}
      </p>

      {courant ? (
        <article className="carte-tri">
          <button type="button" className="fiche-visuel" onClick={() => onOuvrir(courant)} aria-label={`Détails de ${courant.titre}`}>
            <Affiche film={courant} taille="w500" />
          </button>
          <div className="carte-tri-corps">
            <h3>{courant.titre}</h3>
            <p className="fiche-meta">
              {courant.annee ?? "Année inconnue"}
              {courant.titreOriginal && <span className="titre-original"> · {courant.titreOriginal}</span>}
            </p>
            {noms.length > 0 && (
              <ul className="genres">
                {noms.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            {pourToi && explications.has(courant.id) && <p className="explication">✨ {explications.get(courant.id)}</p>}
            <p className="carte-tri-resume">{courant.resume ?? "Pas de résumé disponible."}</p>
            <div className="actions-tri" role="group" aria-label={`Trier ${courant.titre}`}>
              {ACTIONS_TRI.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`statut statut-${a}`}
                  onClick={() => void agir(a, courant.id)}
                  aria-keyshortcuts={TOUCHES[a]}
                >
                  <span aria-hidden="true">{LIBELLE_ACTION[a].icone}</span> {LIBELLE_ACTION[a].texte}
                  <kbd aria-hidden="true">{TOUCHES[a]}</kbd>
                </button>
              ))}
            </div>
          </div>
        </article>
      ) : etat === "erreur" ? (
        <div className="alerte">
          <p>Le chargement des suggestions a échoué.</p>
          <button type="button" className="bouton-secondaire" onClick={() => charger(pageRef.current + 1)}>
            Réessayer
          </button>
        </div>
      ) : pourToi && planVide ? (
        <p className="vide">
          Pas encore assez de goûts : marque quelques films « Déjà vu » ou « Ça me tente », puis reviens ici.
        </p>
      ) : fin ? (
        <p className="vide">
          {pourToi
            ? "Plus de suggestions pour toi pour l'instant. Trie d'autres listes pour affiner tes goûts, puis reviens ici."
            : "Plus aucun film à trier dans cette liste. Choisis-en une autre ci-dessus."}
        </p>
      ) : (
        <p className="vide">Chargement des suggestions…</p>
      )}

      {erreurAction && (
        <p className="alerte" role="alert">
          Impossible d'enregistrer ce choix dans le carnet. Réessaie.
        </p>
      )}

      {dernier && (
        <div className="dernier-tri" role="status">
          <span>
            {LIBELLE_ACTION[dernier.action].icone} <strong>{dernier.film.titre}</strong> :{" "}
            {dernier.action === "passer" ? "passé" : LIBELLE_ACTION[dernier.action].texte.toLowerCase()}
          </span>
          {dernier.action === "vu" && entreeDernier?.statut === "vu" && <Etoiles entree={entreeDernier} />}
          <button type="button" className="bouton-secondaire" onClick={() => void annuler()}>
            Annuler
          </button>
        </div>
      )}

      <p className="note-discrete suite">
        <button type="button" className="lien" onClick={onRefaireDemarrage}>
          Refaire l'écran de démarrage
        </button>
      </p>
    </section>
  );
}
