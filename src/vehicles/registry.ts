import type * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { Physics } from '../core/Physics';
import type { Vehicle } from './Vehicle';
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
 * Neues Fahrzeug: Eintrag hinzufügen (+ GLB im Manifest). Für neue Fahrzeug-ARTEN
 * (Boot, Heli, Flugzeug) wird zusätzlich eine Klasse in createVehicle() ergänzt.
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
    engineForce: 1900,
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
    license: 'truck',
    mass: 2600,
    halfExtents: [1.15, 0.8, 3.2],
    exitOffset: [-2.6, 0, 0.8],
    cameraDistance: 12,
    wheels: wheels(1.25, -0.45, 2.2, -2.1, 0.55),
    engineForce: 4600,
    brakeForce: 140,
    maxSteer: 0.45,
    maxSpeed: 17,
    suspension: { restLength: 0.45, stiffness: 30, damping: 3, travel: 0.35 },
    friction: 2.0,
  },
};

export async function createVehicle(
  id: string,
  scene: THREE.Scene,
  assets: AssetManager,
  physics: Physics,
  position: THREE.Vector3,
  heading: number,
): Promise<Vehicle> {
  const def = VEHICLES[id];
  if (!def) throw new Error(`Unbekanntes Fahrzeug: ${id}`);
  switch (def.kind) {
    case 'wheeled': {
      const v = new WheeledVehicle(def, physics);
      await v.load(scene, assets, position, heading);
      return v;
    }
    default:
      throw new Error(`Fahrzeugart "${def.kind}" ist noch nicht implementiert`);
  }
}
