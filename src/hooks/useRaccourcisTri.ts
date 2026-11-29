import { useEffect, useRef } from "react";
import { toucheVersAction, type ActionTri } from "../logic/tri";

const estUnChamp = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName));

/**
 * Raccourcis 1, 2, 3 et 0 de l'onglet Trier. Sans effet dans un champ de saisie ou quand une fenêtre est ouverte.
 * `filmAffiche` est le film à l'écran au moment de la touche : l'action ne vise jamais un film pas encore vu.
 */
export function useRaccourcisTri(
  agir: (action: ActionTri, filmId: number | undefined) => unknown,
  filmAffiche: number | undefined,
) {
  // Mis à jour après le rendu : la touche vise le film réellement affiché.
  const afficheRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    afficheRef.current = filmAffiche;
  });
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
}
