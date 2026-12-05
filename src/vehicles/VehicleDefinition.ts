export type Vec3 = [number, number, number];

export interface WheelDef {
  /** Befestigungspunkt relativ zur Fahrzeugmitte */
  position: Vec3;
  radius: number;
  steer: boolean;
  drive: boolean;
  /** Name des Rad-Nodes im GLB (z. B. "Wheel_FL"), wird mitgedreht */
  node?: string;
}

interface BaseDef {
  id: string;
  name: string;
  /** Asset-Schlüssel des Modells, siehe manifest.json */
  asset: string;
  /** Benötigter Führerschein (Lizenz-ID) – null = frei fahrbar */
  license: string | null;
  mass: number;
  /** Halbe Abmessungen der Karosserie-Kollisionsbox */
  halfExtents: Vec3;
  /** Wo die Figur beim Aussteigen landet (relativ, +X = rechts) */
  exitOffset: Vec3;
  cameraDistance: number;
  /** Sitzposition für die Figur (für Fahrzeuge mit sichtbarem Fahrer) */
  seat?: Vec3;
}

/** Bodenfahrzeuge mit Raycast-Rädern (Auto, LKW, Taxi …). */
export interface WheeledVehicleDef extends BaseDef {
  kind: 'wheeled';
  wheels: WheelDef[];
  engineForce: number;
  brakeForce: number;
  maxSteer: number; // Radiant
  maxSpeed: number; // m/s
  suspension: { restLength: number; stiffness: number; damping: number; travel: number };
  friction: number;
}

/**
 * Platzhalter-Typen für spätere Fahrzeugarten. Die Definitionen stehen bereits fest,
 * die Fahrphysik wird jeweils als eigene Klasse ergänzt (BoatVehicle, HeliVehicle …).
 */
export interface BoatVehicleDef extends BaseDef {
  kind: 'boat';
  thrust: number;
  turnRate: number;
  buoyancy: number;
}
export interface AircraftVehicleDef extends BaseDef {
  kind: 'helicopter' | 'plane';
  thrust: number;
  lift: number;
  turnRate: number;
}

export type VehicleDef = WheeledVehicleDef | BoatVehicleDef | AircraftVehicleDef;
