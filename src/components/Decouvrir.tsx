import { useEffect, useState } from "react";
import type { EntreeCarnet, FilmResume } from "../types";
import { filmsPopulaires, MODE_DEMO, rechercherFilms } from "../api/tmdb";
import { FicheFilm } from "./FicheFilm";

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
}

export function Decouvrir({ parId, genres, onOuvrir }: Props) {
  const [saisie, setSaisie] = useState("");
  const requete = useDebounce(saisie, 300);
  const [films, setFilms] = useState<FilmResume[]>([]);
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    setEtat("chargement");
    (requete.trim() ? rechercherFilms(requete, ctrl.signal) : filmsPopulaires(ctrl.signal))
      .then((r) => {
        setFilms(r);
        setEtat("ok");
      })
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setErreur((e as Error).message);
        setEtat("erreur");
      });
    return () => ctrl.abort();
  }, [requete]);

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
      <p className="sous-titre">
        {requete.trim() ? `Résultats pour « ${requete.trim()} »` : MODE_DEMO ? "Films de démo" : "Populaires en ce moment"}
      </p>
      {etat === "erreur" && <p className="alerte">{erreur || "La recherche a échoué."}</p>}
      {etat === "ok" && films.length === 0 && <p className="vide">Aucun film trouvé.</p>}
      <div className={`grille${etat === "chargement" ? " charge" : ""}`} aria-busy={etat === "chargement"}>
        {films.map((f) => (
          <FicheFilm key={f.id} film={f} entree={parId.get(f.id)} genres={genres} onOuvrir={onOuvrir} />
        ))}
      </div>
    </section>
  );
}
