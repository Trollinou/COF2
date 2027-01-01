import { useSyncExternalStore } from "react";
import { getCompendiumVersion, subscribeCompendium } from "./data";

/**
 * Retourne un compteur monotone incrémenté à chaque chargement dynamique d'un pack de règles,
 * permettant aux `useMemo` consommateurs de se recalculer sans recharger l'application.
 */
export function useCompendiumVersion(): number {
  return useSyncExternalStore(
    subscribeCompendium,
    getCompendiumVersion,
    getCompendiumVersion,
  );
}
