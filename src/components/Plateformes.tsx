import { useCallback, useEffect, useMemo, useState } from "react";
import type { Plateforme } from "../types";
import { listePlateformes, MODE_DEMO, urlLogo } from "../api/tmdb";
import { basculerMaPlateforme } from "../db";
import { estAnnulation } from "../logic/erreurs";
import { PLATEFORMES_VISIBLES, plateformesAffichees } from "../logic/plateformes";
import type { Source } from "../logic/decouverte";
import { Modale } from "./Modales";

export function LogoPlateforme({ p }: { p: Plateforme }) {
  const [casse, setCasse] = useState(false);
  const url = urlLogo(p.logo);
  if (url && !casse) {
    return <img className="logo-plateforme" src={url} alt="" width={28} height={28} loading="lazy" onError={() => setCasse(true)} />;
  }
  return (
    <span className="logo-plateforme logo-vide" aria-hidden="true">
      {p.nom.slice(0, 1)}
    </span>
  );
}

/** Pourquoi « Dispo chez moi » ne s'applique pas à cette source (undefined : il s'applique). */
export function raisonSansDispo(s: Source): string | undefined {
  if (s.type === "recherche") return "Sans effet sur une recherche";
  if (s.type === "a_l_affiche" || s.type === "prochainement") return "Films au cinéma : pas de filtre";
  return undefined;
}

export function MentionJustWatch() {
  return (
    <p className="note-discrete mention-justwatch">
      Données{" "}
      <a href="https://www.justwatch.com/fr" target="_blank" rel="noreferrer">
        JustWatch
      </a>
    </p>
  );
}

/** Case « Dispo chez moi » des filtres. Désactivée, avec la raison, tant qu'elle ne peut rien filtrer. */
export function CaseDispo({
  mes,
  coche,
  onChange,
  onChoisir,
  impossible,
}: {
  mes: Plateforme[];
  coche: boolean;
  onChange: (v: boolean) => void;
  onChoisir: () => void;
  /** Explication quand le filtre ne s'applique pas à la liste affichée */
  impossible?: string;
}) {
  const aucune = mes.length === 0;
  const desactivee = aucune || impossible !== undefined;
  return (
    <div className="case-dispo">
      <label className={desactivee ? "desactivee" : undefined}>
        <input type="checkbox" checked={coche && !desactivee} disabled={desactivee} onChange={(e) => onChange(e.target.checked)} />
        Dispo chez moi
      </label>
      {aucune ? (
        <button type="button" className="lien" onClick={onChoisir}>
          Choisis d'abord tes plateformes
        </button>
      ) : impossible ? (
        <span className="note-discrete">{impossible}</span>
      ) : (
        <button type="button" className="lien note-discrete" onClick={onChoisir} title="Modifier mes plateformes">
          {mes.length} plateforme{mes.length > 1 ? "s" : ""}
        </button>
      )}
    </div>
  );
}

/** V5 : choix de mes plateformes d'abonnement. Chaque case est enregistrée tout de suite. */
export function ModalePlateformes({ mes, onFermer }: { mes: Plateforme[]; onFermer: () => void }) {
  const [toutes, setToutes] = useState<Plateforme[]>([]);
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const [tout, setTout] = useState(false);
  const [erreurEcriture, setErreurEcriture] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setEtat("chargement");
    listePlateformes(ctrl.signal)
      .then((l) => {
        setToutes(l);
        setEtat("ok");
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted && !estAnnulation(e)) setEtat("erreur");
      });
    return () => ctrl.abort();
  }, [essai]);

  const reessayer = useCallback(() => setEssai((n) => n + 1), []);
  const ids = useMemo(() => new Set(mes.map((m) => m.id)), [mes]);
  const liste = plateformesAffichees(etat === "ok" ? toutes : [], mes, tout ? Infinity : PLATEFORMES_VISIBLES);
  const cachees = etat === "ok" && !tout && liste.length < plateformesAffichees(toutes, mes).length;

  const basculer = (p: Plateforme) => {
    setErreurEcriture(false);
    basculerMaPlateforme(p).catch(() => setErreurEcriture(true));
  };

  return (
    <Modale titre="Mes plateformes" onFermer={onFermer}>
      <h2>Mes plateformes</h2>
      <p className="note-discrete">
        Coche les services auxquels tu es abonné : leurs films sont mis en avant et le filtre « Dispo chez moi » les
        utilise. Ce choix reste sur cet appareil.
        {MODE_DEMO && " Mode démo : plateformes d'exemple."}
      </p>
      {etat === "erreur" && (
        <div className="alerte">
          <p>Liste des plateformes indisponible.</p>
          <button type="button" className="bouton-secondaire" onClick={reessayer}>
            Réessayer
          </button>
        </div>
      )}
      {etat === "chargement" && <p className="note-discrete">Chargement des plateformes…</p>}
      {liste.length > 0 && (
        <ul className="liste-plateformes" aria-label="Plateformes">
          {liste.map((p) => (
            <li key={p.id}>
              <label className={ids.has(p.id) ? "cochee" : undefined}>
                <input type="checkbox" checked={ids.has(p.id)} onChange={() => basculer(p)} />
                <LogoPlateforme p={p} />
                <span>{p.nom}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {cachees && (
        <p className="suite">
          <button type="button" className="bouton-secondaire" onClick={() => setTout(true)}>
            Afficher toutes les plateformes
          </button>
        </p>
      )}
      {erreurEcriture && (
        <p className="alerte" role="alert">
          Impossible d'enregistrer ce choix. Réessaie.
        </p>
      )}
      <MentionJustWatch />
    </Modale>
  );
}
