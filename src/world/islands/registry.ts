import { beachIsland } from './beachIsland';
import { cityIsland } from './cityIsland';
import { harborIsland } from './harborIsland';
import type { IslandDefinition } from './IslandDefinition';

/**
 * Alle Inseln des Spiels. Neue Insel: Datei anlegen, hier eintragen
 * und in der Welt-Definition (world/worlds/) platzieren.
 * Geplant: Natur-, Freizeit-, Schnee- und Geheimnisinsel.
 */
export const ISLANDS: Record<string, IslandDefinition> = {
  [cityIsland.id]: cityIsland,
  [harborIsland.id]: harborIsland,
  [beachIsland.id]: beachIsland,
};
