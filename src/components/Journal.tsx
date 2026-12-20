import { useEffect, useRef, useState } from "react";
import type { EntreeCarnet } from "../types";
import { ajouterVisionnage, changerVisionnage, commenter, retirerVisionnage, type ResultatVisionnage } from "../db";
import { COMMENTAIRE_MAX, estJourValide, formaterJour, jourLocal } from "../logic/journal";

const MESSAGES: Record<Exclude<ResultatVisionnage, "ok">, string> = {
  date_invalide: "Date invalide ou dans le futur.",
  doublon: "Cette date est déjà dans le journal.",
  pas_vu: "Ce film n'est plus « Déjà vu ».",
};
const MSG_ECHEC = "Enregistrement impossible, réessaie.";

/** Enregistre et renvoie le résultat ; une erreur de la base devient « echec » au lieu d'une promesse rejetée. */
async function tenter(action: () => Promise<ResultatVisionnage>): Promise<ResultatVisionnage | "echec"> {
  try {
    return await action();
  } catch {
    return "echec";
  }
}
const message = (r: Exclude<ResultatVisionnage, "ok"> | "echec") => (r === "echec" ? MSG_ECHEC : MESSAGES[r]);

/** Une date de visionnage : modifiable (enregistrée à la sortie du champ) et supprimable. */
function LigneVisionnage({ filmId, jour, premier, onErreur }: { filmId: number; jour: string; premier: boolean; onErreur: (m: string) => void }) {
  const [valeur, setValeur] = useState(jour);
  const enCours = useRef(false);
  const aujourdhui = jourLocal(Date.now());
  const libelle = premier ? "Vu le" : "Revu le";

  async function valider() {
    // Entrée puis sortie du champ : un seul enregistrement.
    if (valeur === jour || enCours.current) return;
    enCours.current = true;
    const r = estJourValide(valeur, aujourdhui) ? await tenter(() => changerVisionnage(filmId, jour, valeur)) : "date_invalide";
    enCours.current = false;
    if (r !== "ok") {
      onErreur(message(r));
      setValeur(jour);
    } else onErreur("");
  }

  return (
    <li className="visionnage">
      <label>
        <span>{libelle}</span>
        <input
          type="date"
          value={valeur}
          max={aujourdhui}
          onChange={(e) => setValeur(e.target.value)}
          onBlur={() => void valider()}
          onKeyDown={(e) => e.key === "Enter" && void valider()}
          aria-label={`${libelle} ${formaterJour(jour)}`}
        />
      </label>
      <button
        type="button"
        className="lien"
        onClick={async () => {
          const r = await tenter(() => retirerVisionnage(filmId, jour));
          onErreur(r === "ok" ? "" : message(r));
        }}
        aria-label={`Supprimer la date du ${formaterJour(jour)}`}
      >
        Supprimer
      </button>
    </li>
  );
}

/** V6 : dates de visionnage d'un film « vu », sur la fenêtre de détail. */
export function JournalVisionnages({ entree }: { entree: EntreeCarnet }) {
  const jours = entree.vuesLe ?? [];
  const aujourdhui = jourLocal(Date.now());
  const [ajout, setAjout] = useState(false);
  const [nouvelle, setNouvelle] = useState("");
  const [erreur, setErreur] = useState("");
  const dejaAujourdhui = jours.includes(aujourdhui);

  async function ajouter(jour: string) {
    setErreur("");
    const r = await tenter(() => ajouterVisionnage(entree.filmId, jour));
    if (r !== "ok") {
      setErreur(message(r));
      return;
    }
    setAjout(false);
    setNouvelle("");
  }

  return (
    <section className="journal" aria-labelledby="titre-journal">
      <h3 id="titre-journal">Journal</h3>
      {jours.length === 0 ? (
        <p className="note-discrete">Date de visionnage inconnue</p>
      ) : (
        <ul className="visionnages">
          {jours.map((j, i) => (
            // La clé suit la date : un changement réinitialise le champ sur la date enregistrée.
            <LigneVisionnage key={j} filmId={entree.filmId} jour={j} premier={i === 0} onErreur={setErreur} />
          ))}
        </ul>
      )}
      <div className="journal-actions">
        <button
          type="button"
          className="bouton-secondaire"
          onClick={() => void ajouter(aujourdhui)}
          disabled={dejaAujourdhui}
          title={dejaAujourdhui ? "Déjà noté aujourd'hui" : undefined}
        >
          {jours.length ? "Revu aujourd'hui" : "Vu aujourd'hui"}
        </button>
        {ajout ? (
          <form
            className="journal-ajout"
            onSubmit={(e) => {
              e.preventDefault();
              if (nouvelle) void ajouter(nouvelle);
            }}
          >
            <input
              type="date"
              value={nouvelle}
              max={aujourdhui}
              onChange={(e) => setNouvelle(e.target.value)}
              aria-label="Date de visionnage"
              required
            />
            <button type="submit" className="bouton-secondaire">
              Ajouter
            </button>
            <button type="button" className="lien" onClick={() => setAjout(false)}>
              Annuler
            </button>
          </form>
        ) : (
          <button type="button" className="lien" onClick={() => setAjout(true)}>
            Ajouter une date
          </button>
        )}
      </div>
      {erreur && (
        <p className="erreur-champ" role="alert">
          {erreur}
        </p>
      )}
    </section>
  );
}

/** V6 : note perso d'un film du carnet, enregistrée à la sortie du champ. */
export function NotePerso({ entree }: { entree: EntreeCarnet }) {
  const [texte, setTexte] = useState(entree.commentaire ?? "");
  // Échap ou fermeture de la fenêtre sans quitter le champ : on enregistre quand même.
  const dernier = useRef(texte);
  dernier.current = texte;
  const filmId = entree.filmId;
  const [erreur, setErreur] = useState("");
  // Au démontage, plus rien ne peut s'afficher : l'échec est seulement attrapé.
  useEffect(() => () => void commenter(filmId, dernier.current).catch(() => {}), [filmId]);

  async function enregistrer() {
    try {
      await commenter(filmId, texte);
      setErreur("");
    } catch {
      setErreur("Note non enregistrée, réessaie.");
    }
  }

  return (
    <section className="note-perso">
      <label>
        <h3>Ma note perso</h3>
        <textarea
          value={texte}
          maxLength={COMMENTAIRE_MAX}
          rows={3}
          placeholder="Avec qui, où, ce que tu en as pensé…"
          onChange={(e) => setTexte(e.target.value)}
          onBlur={() => void enregistrer()}
        />
      </label>
      <p className="note-discrete compteur-caracteres">
        {texte.length} / {COMMENTAIRE_MAX}
      </p>
      {erreur && (
        <p className="erreur-champ" role="alert">
          {erreur}
        </p>
      )}
    </section>
  );
}
