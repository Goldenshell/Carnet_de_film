import { useMemo } from "react";
import { STATUTS, type Caracteristiques, type EntreeCarnet } from "../types";
import { statistiques } from "../logic/stats";
import { jourLocal, journal } from "../logic/journal";
import { LIBELLES } from "./FicheFilm";

interface Props {
  entrees: EntreeCarnet[];
  nomsGenres: Map<number, string>;
  caracs: Caracteristiques[];
}

interface Ligne {
  cle: string | number;
  libelle: string;
  valeur: number;
  /** Texte affiché à droite de la barre (par défaut, la valeur) */
  detail?: string;
}

const fr1 = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Barres horizontales en CSS : la valeur est toujours écrite en texte, la barre n'est qu'un repère visuel. */
function Barres({ lignes, titre }: { lignes: Ligne[]; titre: string }) {
  const max = Math.max(1, ...lignes.map((l) => l.valeur));
  return (
    <ul className="barres" aria-label={titre}>
      {lignes.map((l) => (
        <li key={l.cle} className="barre-ligne">
          <span className="barre-libelle">{l.libelle}</span>
          <span className="barre-piste" aria-hidden="true">
            {l.valeur > 0 && <span className="barre" style={{ width: `${(l.valeur / max) * 100}%` }} />}
          </span>
          <span className="barre-valeur">{l.detail ?? l.valeur}</span>
        </li>
      ))}
    </ul>
  );
}

export function Statistiques({ entrees, nomsGenres, caracs }: Props) {
  const s = useMemo(() => statistiques(entrees, nomsGenres, caracs), [entrees, nomsGenres, caracs]);
  const j = useMemo(() => journal(entrees, jourLocal(Date.now())), [entrees]);
  const pl = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  if (s.total === 0) {
    return (
      <section aria-labelledby="titre-stats">
        <h2 id="titre-stats" className="sr-only">
          Statistiques
        </h2>
        <p className="vide">Marque des films pour voir tes statistiques.</p>
      </section>
    );
  }

  const tuiles = [
    { cle: "total", texte: "Films au total", valeur: s.total },
    ...STATUTS.map((st) => ({
      cle: st,
      texte: `${LIBELLES[st].icone} ${LIBELLES[st].texte}`,
      valeur: s.parStatut[st],
    })),
  ];

  return (
    <section aria-labelledby="titre-stats" className="stats">
      <h2 id="titre-stats" className="sr-only">
        Statistiques
      </h2>

      <div className="tuiles">
        {tuiles.map((t) => (
          <div key={t.cle} className={`tuile tuile-${t.cle}`}>
            <span className="tuile-valeur">{t.valeur}</span>
            <span className="tuile-texte">{t.texte}</span>
          </div>
        ))}
      </div>

      <div className="stats-grille">
        <article className="stat-bloc">
          <h3>Notes</h3>
          {s.notes.nb === 0 ? (
            <p className="stat-vide">Aucun film noté pour l'instant.</p>
          ) : (
            <>
              <p className="stat-resume">
                Moyenne <strong>{fr1(s.notes.moyenne ?? 0)} / 5</strong> sur {s.notes.nb} film{s.notes.nb > 1 ? "s" : ""} noté
                {s.notes.nb > 1 ? "s" : ""}
              </p>
              <Barres
                titre="Répartition des notes"
                lignes={s.notes.repartition
                  .map((nb, i) => ({ cle: i + 1, libelle: `${i + 1} ★`, valeur: nb }))
                  .reverse()}
              />
            </>
          )}
        </article>

        <article className="stat-bloc">
          <h3>Genres les plus vus</h3>
          {s.genres.length === 0 ? (
            <p className="stat-vide">Marque des films « Déjà vu » pour voir tes genres.</p>
          ) : (
            <Barres
              titre="Genres les plus vus"
              lignes={s.genres.map((g) => ({
                cle: g.id,
                libelle: g.nom,
                valeur: g.nb,
                detail: g.moyenne === null ? `${g.nb}` : `${g.nb} · ${fr1(g.moyenne)} ★`,
              }))}
            />
          )}
        </article>

        <article className="stat-bloc">
          <h3>Films vus par décennie</h3>
          {s.decennies.length === 0 ? (
            <p className="stat-vide">Aucun film vu avec une année de sortie.</p>
          ) : (
            <Barres
              titre="Films vus par décennie"
              lignes={s.decennies.map((d) => ({ cle: d.decennie, libelle: `Années ${d.decennie}`, valeur: d.nb }))}
            />
          )}
        </article>

        <article className="stat-bloc stat-journal">
          <h3>Journal</h3>
          {j.visionnages === 0 ? (
            <p className="stat-vide">Ajoute des dates de visionnage depuis la fiche d'un film vu.</p>
          ) : (
            <>
              <p className="stat-resume">
                {pl(j.visionnages, "visionnage")} daté{j.visionnages > 1 ? "s" : ""}, dont {pl(j.revisionnages, "revisionnage")}.
              </p>
              <h4>12 derniers mois</h4>
              <Barres
                titre="Visionnages des 12 derniers mois"
                lignes={j.parMois.map((m) => ({ cle: m.mois, libelle: m.libelle, valeur: m.n }))}
              />
              {j.parAnnee.length > 1 && (
                <>
                  <h4>Par année</h4>
                  <Barres
                    titre="Visionnages par année"
                    lignes={j.parAnnee.map((a) => ({ cle: a.annee, libelle: String(a.annee), valeur: a.n })).reverse()}
                  />
                </>
              )}
            </>
          )}
          {j.sansDate > 0 && <p className="stat-resume">{pl(j.sansDate, "film")} vu{j.sansDate > 1 ? "s" : ""} sans date.</p>}
        </article>

        <article className="stat-bloc">
          <h3>Réalisateurs les plus vus</h3>
          <p className="stat-resume">
            D'après {s.realisateurs.analyses} film{s.realisateurs.analyses > 1 ? "s" : ""} analysé
            {s.realisateurs.analyses > 1 ? "s" : ""} sur {s.realisateurs.vus}.
          </p>
          {s.realisateurs.liste.length === 0 ? (
            <p className="stat-vide">Aucun réalisateur ne revient encore dans au moins 2 films vus.</p>
          ) : (
            <Barres
              titre="Réalisateurs les plus vus"
              lignes={s.realisateurs.liste.map((r) => ({ cle: r.id, libelle: r.nom, valeur: r.nb }))}
            />
          )}
        </article>
      </div>
    </section>
  );
}
