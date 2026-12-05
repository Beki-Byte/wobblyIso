import type { LandingZoneDef, Vec3, VehicleSpawn } from './islands/IslandDefinition';

export interface IslandPlacement {
  /** ID aus islands/registry.ts */
  island: string;
  /** Mittelpunkt der Insel in Weltkoordinaten */
  position: Vec3;
  /** Drehung der Insel in Grad */
  heading?: number;
}

/** Brücke zwischen zwei Punkten (Weltkoordinaten, jeweils Fahrbahnoberkante an den Enden). */
export interface BridgeDefinition {
  id: string;
  from: Vec3;
  to: Vec3;
  width: number;
  /** Zusätzliche Höhe in der Mitte (Bogen), damit Boote darunter durchpassen */
  archHeight: number;
  /** Optionales Modell; ohne Modell wird eine funktionsfähige Graubox-Brücke gebaut */
  asset?: string;
}

/** Ein großes Schiff (z. B. Flugzeugträger) mit Fahrzeugen an Deck. */
export interface ShipSpawn {
  vehicle: string;
  position: Vec3;
  heading: number;
  /** Fahrzeuge an Deck (Koordinaten relativ zum Schiff) */
  deckVehicles?: VehicleSpawn[];
}

/**
 * Die gesamte Spielwelt als Daten: Größe, Meer, Inseln, Brücken, Schiffe.
 * Weitere Welten (z. B. Weltraum) bekommen eine eigene Definition.
 */
export interface WorldDefinition {
  id: string;
  name: string;
  /** Kantenlänge der quadratischen Welt in Metern (frei konfigurierbar) */
  size: number;
  seaLevel: number;
  /** Tiefe des Meeresbodens (Sicherheitsboden unter Wasser) */
  seabed: number;
  startIsland: string;
  islands: IslandPlacement[];
  bridges: BridgeDefinition[];
  ships: ShipSpawn[];
  /** Fahrzeuge frei im Meer/in der Welt */
  vehicles: VehicleSpawn[];
  landingZones: LandingZoneDef[];
  streaming: {
    /** Ab dieser Entfernung (zum Inselrand) wird eine Insel voll geladen */
    loadDistance: number;
    /** Ab dieser Entfernung wird sie wieder entladen (größer als loadDistance) */
    unloadDistance: number;
  };
}
