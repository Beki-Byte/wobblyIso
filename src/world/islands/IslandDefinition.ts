import type * as THREE from 'three';
import type { TerrainDef } from '../terrain/TerrainDef';
import type { TerrainModel } from '../terrain/TerrainModel';

export type Vec3 = [number, number, number];

/** Ein Ort auf der Insel, an dem etwas passiert (Job-Start, Laden, Lieferziel …). Koordinaten lokal zur Insel. */
export interface PointOfInterest {
  /** Lokale ID; weltweit eindeutig wird sie als "<inselId>.<id>" */
  id: string;
  name: string;
  position: Vec3;
}

export interface VehicleSpawn {
  /** Schlüssel aus der Fahrzeug-Registry */
  vehicle: string;
  /** Position relativ zum Eigentümer (Insel, Schiff oder Welt) */
  position: Vec3;
  /** Blickrichtung in Grad (0 = +Z) */
  heading: number;
}

/** Ein Landeplatz für Hubschrauber/Jets. */
export interface LandingZoneDef {
  id: string;
  name: string;
  position: Vec3;
  /** Halbe Größe der Landefläche (x, z) in Metern */
  halfSize: [number, number];
  heading?: number;
  /** Welche Luftfahrzeuge hier landen dürfen */
  accepts: ('helicopter' | 'plane')[];
}

/**
 * Kollision eines Props:
 *  - mesh:  exakte Form (Häuser, Schiffe – man kann darauf herumklettern)
 *  - box:   Quader um das Modell (Container, Kisten)
 *  - trunk: schmaler Zylinder unten (Bäume, Palmen – man läuft unter den Blättern durch)
 *  - none:  keine (Gras, Blumen)
 */
export type PropCollider = 'mesh' | 'box' | 'trunk' | 'none';

export interface PropPlacement {
  asset: string;
  position: Vec3;
  heading?: number;
  /** Zusätzlicher Faktor auf die Manifest-Skalierung */
  scale?: number;
  collider?: PropCollider;
}

/**
 * Beschreibt eine Insel vollständig über Daten. Alle Koordinaten sind LOKAL zur Insel;
 * wo die Insel im Meer liegt, steht in der Welt-Definition.
 * Neue Insel = neue Datei + Eintrag in islands/registry.ts + Platzierung in der Welt.
 */
export interface IslandDefinition {
  id: string;
  name: string;
  /** Ungefährer Radius (für Nachladen, Wellenberuhigung, Minikarte) */
  radius: number;
  /** Farbe auf der Minikarte */
  mapColor: string;
  /** Asset-Schlüssel des Insel-Modells (Gelände + feste Gebäude), siehe manifest.json */
  terrainAsset: string;
  /** Optionales vereinfachtes Modell für große Entfernung */
  proxyAsset?: string;
  /**
   * Landschaft aus Daten (Küste, Höhen, Straßen, Flächen). Ist sie gesetzt, sind ALLE y-Werte dieser
   * Insel (Spawns, POIs, Props, Landeplätze) Höhen ÜBER dem Boden an dieser Stelle.
   * Ein GLB unter `terrainAsset` ersetzt später die Darstellung; die Daten bleiben für Abfragen.
   */
  terrain?: TerrainDef;
  /** Zusätzliche Modelle (Gebäude, Bäume, Container …), werden beim Laden zusammengefasst */
  props?: PropPlacement[] | ((terrain: TerrainModel) => PropPlacement[]);
  /** Spawnpunkt, wenn das Spiel auf dieser Insel beginnt */
  playerSpawn?: { position: Vec3; heading: number };
  vehicles: VehicleSpawn[];
  pois: PointOfInterest[];
  landingZones?: LandingZoneDef[];
  /** Graubox-Testgelände, solange terrainAsset fehlt (nur Entwicklung). Baut in die übergebene Gruppe (lokal). */
  buildGraybox?: (root: THREE.Group) => void;
}
