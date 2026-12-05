import type { IslandDefinition } from './IslandDefinition';
import { starterIsland } from './starterIsland';

/** Alle Inseln des Spiels. Neue Insel: Datei anlegen und hier eintragen. */
export const ISLANDS: Record<string, IslandDefinition> = {
  [starterIsland.id]: starterIsland,
};
