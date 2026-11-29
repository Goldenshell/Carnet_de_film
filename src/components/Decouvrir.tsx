import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EntreeCarnet, EtatChargement, FilmResume, Plateforme } from "../types";
import { chargerPage, MODE_DEMO } from "../api/tmdb";
import {
  aUnePageSuivante,
  cleSource,
  decoderChoix,
  filtreDispoPossible,
  fusionnerSansDoublons,
  genresParNom,
  libelleSource,
  LISTES,
  type Source,
} from "../logic/decouverte";
import { estAnnulation } from "../logic/erreurs";
import { FicheFilm } from "./FicheFilm";
import { CaseDispo, raisonSansDispo } from "./Plateformes";

function useDebounce<T>(valeur: T, delai: number) {
  const [v, setV] = useState(valeur);
  useEffect(() => {
    const t = setTimeout(() => setV(valeur), delai);
    return () => clearTimeout(t);
  }, [valeur, delai]);
  return v;
}

interface Props {
  parId: Map<number, EntreeCarnet>;
  genres: Map<number, string>;
  onOuvrir: (f: FilmResume) => void;
  mes: Plateforme[];
  onChoisirPlateformes: () => void;
}

export function Decouvrir({ parId, genres, onOuvrir, mes, onChoisirPlateformes }: Props) {
  const [saisie, setSaisie] = useState("");
  const requete = useDebounce(saisie.trim(), 300);
  const [choix, setChoix] = useState("populaires");
  const source: Source = useMemo(
    () => (requete ? { type: "recherche", requete } : decoderChoix(choix)),
    [requete, choix],
  );
  // V5 : « Dispo chez moi » ; la clé change avec la case et les plateformes, ce qui recharge depuis la page 1.
  const [dispo, setDispo] = useState(false);
  const cleMes = mes.map((m) => m.id).join(",");
  const plateformes = useMemo(
    () => (dispo && cleMes && filtreDispoPossible(source) ? cleMes.split(",").map(Number) : undefined),
    [dispo, cleMes, source],
  );
  const cle = cleSource(source, plateformes);

  const [films, setFilms] = useState<FilmResume[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [etat, setEtat] = useState<EtatChargement>("chargement");
  const [erreur, setErreur] = useState("");
  const [numeroEnCours, setNumeroEnCours] = useState(1);

  // Refs : l'observateur et les promesses en vol doivent voir l'état courant, pas celui d'un ancien rendu.
  const sourceRef = useRef(source);
  const plateformesRef = useRef(plateformes);
  const pageRef = useRef(0);
  const ctrlRef = useRef<AbortController | null>(null);
  const enCours = useRef(false);
  const sentinelle = useRef<HTMLButtonElement>(null);

  const charger = useCallback((numero: number) => {
    const ctrl = ctrlRef.current;
    if (!ctrl || enCours.current) return;
    enCours.current = true;
    setNumeroEnCours(numero);
    setEtat("chargement");
    chargerPage(sourceRef.current, numero, ctrl.signal, plateformesRef.current)
      .then((r) => {
        if (ctrl.signal.aborted) return;
        pageRef.current = r.page;
        setFilms((avant) => fusionnerSansDoublons(numero === 1 ? [] : avant, r.films));
        setPage(r.page);
        // Une page vide en cours de route : on considère la liste terminée (évite d'enchaîner des pages vides).
        setTotalPages(r.films.length === 0 ? r.page : r.totalPages);
        setEtat("ok");
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted || estAnnulation(e)) return;
        if (numero === 1) setFilms([]);
        setErreur((e as Error).message);
        setEtat("erreur");
      })
      .finally(() => {
        if (ctrlRef.current === ctrl) enCours.current = false;
      });
  }, []);

  // Nouvelle source (liste, genre ou recherche) : on annule tout et on repart de la page 1.
  useEffect(() => {
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    sourceRef.current = source;
    plateformesRef.current = plateformes;
    pageRef.current = 0;
    enCours.current = false;
    setPage(0);
    setTotalPages(0);
    charger(1);
    return () => ctrl.abort();
    // `source` est entièrement décrite par `cle` : pas besoin de la mettre en dépendance.
  }, [cle, charger]);

  const encore = aUnePageSuivante(page, totalPages);

  // Défilement infini. On réobserve après chaque page : si la grille ne remplit pas l'écran,
  // la sentinelle reste visible et l'observateur ne se redéclencherait pas tout seul.
  useEffect(() => {
    const el = sentinelle.current;
    if (!el || !encore || etat !== "ok" || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) charger(pageRef.current + 1);
      },
      { rootMargin: "0px 0px 600px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [encore, etat, page, charger]);

  const genresTries = useMemo(() => genresParNom(genres), [genres]);

  return (
    <section aria-labelledby="titre-decouvrir">
      <h2 id="titre-decouvrir" className="sr-only">
        Découvrir
      </h2>
      <label className="recherche">
        <span aria-hidden="true">🔎</span>
        <input
          type="search"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder={MODE_DEMO ? "Chercher dans les films de démo…" : "Chercher un film…"}
          aria-label="Chercher un film"
          autoFocus
        />
      </label>
      <div className="entete-liste">
        <p className="sous-titre" aria-live="polite">
          {MODE_DEMO && source.type !== "recherche" ? "Films de démo · " : ""}
          {libelleSource(source, genres)}
        </p>
        {!requete && (
          <label className="champ">
            <span>Liste</span>
            <select value={choix} onChange={(e) => setChoix(e.target.value)}>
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
        )}
        <CaseDispo
          mes={mes}
          coche={dispo}
          onChange={setDispo}
          onChoisir={onChoisirPlateformes}
          impossible={raisonSansDispo(source)}
        />
      </div>
      {etat === "erreur" && <p className="alerte">{erreur || "Le chargement a échoué."}</p>}
      {etat === "ok" && films.length === 0 && <p className="vide">Aucun film trouvé.</p>}
      <div
        className={`grille${etat === "chargement" && numeroEnCours === 1 ? " charge" : ""}`}
        aria-busy={etat === "chargement"}
      >
        {films.map((f) => (
          <FicheFilm key={f.id} film={f} entree={parId.get(f.id)} genres={genres} onOuvrir={onOuvrir} />
        ))}
      </div>
      {(encore || etat === "erreur") && (
        <div className="suite">
          <button
            ref={sentinelle}
            type="button"
            className="bouton-secondaire"
            onClick={() => charger(pageRef.current + 1)}
            disabled={etat === "chargement"}
          >
            {etat === "chargement" ? "Chargement…" : etat === "erreur" ? "Réessayer" : "Afficher plus de films"}
          </button>
        </div>
      )}
      {!encore && etat === "ok" && films.length > 0 && page > 1 && <p className="note-discrete suite">Fin de la liste.</p>}
    </section>
  );
}
