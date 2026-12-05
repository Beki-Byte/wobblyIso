import type * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { BoatVehicle } from './BoatVehicle';
import { HelicopterVehicle } from './HelicopterVehicle';
import { ShipVehicle } from './ShipVehicle';
import type { Vehicle, VehicleContext } from './Vehicle';
import type { VehicleDef, WheeledVehicleDef } from './VehicleDefinition';
import { WheeledVehicle } from './WheeledVehicle';

const wheels = (x: number, y: number, zf: number, zr: number, r: number): WheeledVehicleDef['wheels'] => [
  { position: [-x, y, zf], radius: r, steer: true, drive: false, node: 'Wheel_FL' },
  { position: [x, y, zf], radius: r, steer: true, drive: false, node: 'Wheel_FR' },
  { position: [-x, y, zr], radius: r, steer: false, drive: true, node: 'Wheel_RL' },
  { position: [x, y, zr], radius: r, steer: false, drive: true, node: 'Wheel_RR' },
];

/**
 * Alle Fahrzeuge des Spiels als Daten.
 * Neues Fahrzeug: Eintrag hinzufügen (+ GLB im Manifest). Neue Fahrzeug-ARTEN bekommen
 * zusätzlich eine Klasse in createVehicle().
 */
export const VEHICLES: Record<string, VehicleDef> = {
  'car.starter': {
    id: 'car.starter',
    name: 'Stadtauto',
    kind: 'wheeled',
    asset: 'vehicle.car.starter',
    license: null,
    mass: 900,
    halfExtents: [0.95, 0.45, 2.0],
    exitOffset: [-2.2, 0, 0],
    cameraDistance: 9,
    wheels: wheels(1.0, -0.15, 1.3, -1.3, 0.42),
    engineForce: 3200,
    brakeForce: 60,
    maxSteer: 0.55,
    maxSpeed: 22,
    suspension: { restLength: 0.35, stiffness: 28, damping: 2.6, travel: 0.3 },
    friction: 2.2,
  },
  'truck.delivery': {
    id: 'truck.delivery',
    name: 'Liefer-LKW',
    kind: 'wheeled',
    asset: 'vehicle.truck.delivery',
    // Führerschein-Prüfungen folgen; bis dahin frei fahrbar, damit nichts gesperrt ist, was man nicht freischalten kann
    license: null,
    mass: 2600,
    halfExtents: [1.15, 0.8, 3.2],
    exitOffset: [-2.6, 0, 0.8],
    cameraDistance: 12,
    wheels: wheels(1.25, -0.45, 2.2, -2.1, 0.55),
    engineForce: 8000,
    brakeForce: 140,
    maxSteer: 0.45,
    maxSpeed: 17,
    suspension: { restLength: 0.45, stiffness: 30, damping: 3, travel: 0.35 },
    boxInertia: true,
    friction: 2.0,
  },
  'boat.small': {
    id: 'boat.small',
    name: 'Motorboot',
    kind: 'boat',
    asset: 'vehicle.boat.small',
    license: null,
    mass: 700,
    halfExtents: [1.1, 0.45, 2.6],
    exitOffset: [-2.4, 0.6, 0],
    cameraDistance: 10,
    thrust: 9000,
    turnRate: 1.6,
    buoyancy: 1.7,
    maxSpeed: 18,
  },
  'ship.carrier': {
    id: 'ship.carrier',
    name: 'Flugzeugträger',
    kind: 'ship',
    asset: 'vehicle.ship.carrier',
    license: null,
    mass: 1e7,
    halfExtents: [20, 10, 88],
    exitOffset: [13, 12.2, 14],
    cameraDistance: 95,
    maxSpeed: 11,
    accel: 0.6,
    turnRate: 0.09,
    deckHeight: 12,
    helm: [14.2, 12, 14],
    boarding: { lower: [0, 1.5, -90.5], upper: [0, 12.2, -84] },
    landingZones: [
      { id: 'pad1', name: 'Träger Landepunkt 1', position: [-8, 12, -50], halfSize: [8, 8], accepts: ['helicopter'] },
      { id: 'pad2', name: 'Träger Landepunkt 2', position: [-8, 12, -20], halfSize: [8, 8], accepts: ['helicopter'] },
      { id: 'pad3', name: 'Träger Landepunkt 3', position: [-8, 12, 10], halfSize: [8, 8], accepts: ['helicopter'] },
      { id: 'runway', name: 'Träger Landebahn', position: [3, 12, 0], halfSize: [8, 86], accepts: ['plane'] },
    ],
  },
  'heli.light': {
    id: 'heli.light',
    name: 'Hubschrauber',
    kind: 'helicopter',
    asset: 'vehicle.heli.light',
    license: null,
    mass: 1100,
    halfExtents: [0.9, 0.85, 2.0],
    exitOffset: [-2.4, 0, 0.5],
    cameraDistance: 13,
    maxSpeed: 32,
    climbRate: 7,
    yawRate: 1.4,
    groundClearance: 0.55,
  },
};

export async function createVehicle(
  id: string,
  ctx: VehicleContext,
  scene: THREE.Scene,
  assets: AssetManager,
  position: THREE.Vector3,
  quaternion: THREE.Quaternion,
): Promise<Vehicle> {
  const def = VEHICLES[id];
  if (!def) throw new Error(`Unbekanntes Fahrzeug: ${id}`);
  let v: Vehicle;
  switch (def.kind) {
    case 'wheeled':
      v = new WheeledVehicle(def, ctx);
      break;
    case 'boat':
      v = new BoatVehicle(def, ctx);
      break;
    case 'ship':
      v = new ShipVehicle(def, ctx);
      break;
    case 'helicopter':
      v = new HelicopterVehicle(def, ctx);
      break;
    default:
      throw new Error(`Fahrzeugart "${def.kind}" ist noch nicht implementiert`);
  }
  await v.load(scene, assets, position, quaternion);
  return v;
}
