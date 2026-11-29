import { useEffect, useState } from "react";

/** V5 : vrai tant que le navigateur se dit connecté (événements online / offline). */
export function useEnLigne(): boolean {
  const [enLigne, setEnLigne] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const maj = () => setEnLigne(navigator.onLine !== false);
    const horsLigne = () => setEnLigne(false);
    const enLigneEvt = () => setEnLigne(true);
    window.addEventListener("offline", horsLigne);
    window.addEventListener("online", enLigneEvt);
    maj();
    return () => {
      window.removeEventListener("offline", horsLigne);
      window.removeEventListener("online", enLigneEvt);
    };
  }, []);
  return enLigne;
}
