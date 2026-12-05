import type * as THREE from 'three';

export type Vec3 = [number, number, number];

/** Ein Ort auf der Insel, an dem etwas passiert (Job-Start, Laden, Lieferziel …). */
export interface PointOfInterest {
  id: string;
  name: string;
  position: Vec3;
}

export interface VehicleSpawn {
  /** Schlüssel aus der Fahrzeug-Registry */
  vehicle: string;
  position: Vec3;
  /** Blickrichtung in Grad (0 = +Z) */
  heading: number;
}

/**
 * Beschreibt eine Insel vollständig über Daten.
 * Neue Insel = neue Datei mit einer IslandDefinition + Eintrag in registry.ts.
 */
export interface IslandDefinition {
  id: string;
  name: string;
  /** Asset-Schlüssel des Insel-Modells (Gelände + Gebäude), siehe manifest.json */
  terrainAsset: string;
  /** Zusätzliche Modelle (Gebäude, Riesenrad, Leuchtturm …), unabhängig platzierbar */
  props?: { asset: string; position: Vec3; heading?: number; scale?: number; collider?: 'mesh' | 'none' }[];
  /** Wasserspiegel in Metern; null = kein Meer */
  waterLevel: number | null;
  playerSpawn: { position: Vec3; heading: number };
  vehicles: VehicleSpawn[];
  pois: PointOfInterest[];
  /** Graubox-Testgelände, solange terrainAsset fehlt (nur Entwicklung) */
  buildGraybox?: (scene: THREE.Scene) => THREE.Object3D;
}
