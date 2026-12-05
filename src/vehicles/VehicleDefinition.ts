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
  /**
   * Trägheit wie ein voller Quader der Kollisionsbox statt der vereinfachten Standardwerte.
   * Lange, schwere Fahrzeuge brauchen das, sonst schaukelt sich die Seitenreibung auf und sie drehen sich im Stand.
   */
  boxInertia?: boolean;
  friction: number;
}

/** Kleine Boote: schwimmen per Auftrieb auf den Wellen. */
export interface BoatVehicleDef extends BaseDef {
  kind: 'boat';
  /** Vortriebskraft in Newton */
  thrust: number;
  /** Drehmoment-Faktor für das Ruder */
  turnRate: number;
  /** >1 = schwimmt höher; 1.6 ≈ ca. 60 % eingetaucht */
  buoyancy: number;
  maxSpeed: number;
}

/** Große Schiffe (Flugzeugträger): trägt Deck mit Figuren/Fahrzeugen, eigene träge Fahrphysik. */
export interface ShipVehicleDef extends BaseDef {
  kind: 'ship';
  maxSpeed: number; // m/s
  accel: number; // m/s²
  turnRate: number; // rad/s bei voller Fahrt
  /** Höhe der Deck-Oberkante über dem Wasser */
  deckHeight: number;
  /** Ruderstand (lokal): hier steuert man das Schiff */
  helm: Vec3;
  /** Einstiegs-Plattform am Heck und Ziel oben an Deck (lokal) */
  boarding: { lower: Vec3; upper: Vec3 };
  /** Landeplätze an Deck (lokal, Höhe = Deck) */
  landingZones: { id: string; name: string; position: Vec3; halfSize: [number, number]; accepts: ('helicopter' | 'plane')[] }[];
}

/** Hubschrauber: schwebt, steigt/sinkt per Knopf, Joystick = Richtung/Drehen. */
export interface HelicopterVehicleDef extends BaseDef {
  kind: 'helicopter';
  maxSpeed: number; // m/s vorwärts
  climbRate: number; // m/s
  yawRate: number; // rad/s
  /** Abstand Mitte → Unterkante Kufen (für Landeerkennung) */
  groundClearance: number;
}

/** Für den Jet reserviert – Fahrphysik folgt. */
export interface PlaneVehicleDef extends BaseDef {
  kind: 'plane';
  thrust: number;
  lift: number;
  turnRate: number;
}

export type VehicleDef = WheeledVehicleDef | BoatVehicleDef | ShipVehicleDef | HelicopterVehicleDef | PlaneVehicleDef;
export type VehicleKind = VehicleDef['kind'];
