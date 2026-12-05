import * as THREE from 'three';
import type { Input } from '../core/Input';
import { RAPIER, toThree, toThreeQuat } from '../core/Physics';
import type { CameraTarget } from '../core/ThirdPersonCamera';
import type { VehicleDef } from './VehicleDefinition';

/**
 * Gemeinsame Basis aller Fahrzeuge: Physik-Körper, Darstellung, Ein-/Aussteigen.
 * Konkrete Fahrphysik steckt in Unterklassen (WheeledVehicle, später Boot, Heli …).
 */
export abstract class Vehicle implements CameraTarget {
  readonly root = new THREE.Group();
  body!: RAPIER.RigidBody;
  occupied = false;
  cameraDistance: number;

  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpV = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor(readonly def: VehicleDef) {
    this.cameraDistance = def.cameraDistance;
    this.root.name = `vehicle:${def.id}`;
  }

  abstract fixedUpdate(dt: number, input: Input | null): void;

  /** Darstellung an Physik angleichen; Unterklassen ergänzen Räder, Propeller usw. */
  update(_dt: number): void {
    toThree(this.body.translation(), this.root.position);
    toThreeQuat(this.body.rotation(), this.root.quaternion);
  }

  get position(): THREE.Vector3 {
    return this.root.position;
  }

  /** Fahrtrichtung (Gierwinkel) für die automatische Kamera */
  get yaw(): number {
    toThreeQuat(this.body.rotation(), this.tmpQ);
    this.euler.setFromQuaternion(this.tmpQ, 'YXZ');
    return this.euler.y;
  }

  getCameraFocus(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.root.position).add(this.tmpV.set(0, this.def.halfExtents[1] + 1.1, 0));
  }

  getAutoYaw(): number | null {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z) > 2 ? this.yaw : null;
  }

  /** Aussteigepunkt in Weltkoordinaten */
  exitPoint(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(...this.def.exitOffset).applyQuaternion(this.root.quaternion).add(this.root.position);
  }

  /** Umgekipptes Fahrzeug wieder aufrichten (Taste/Knopf "Interagieren" im Stand) */
  flipUpright(): void {
    const t = this.body.translation();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0));
    this.body.setTranslation({ x: t.x, y: t.y + 1.5, z: t.z }, true);
    this.body.setRotation(q, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  get isUpsideDown(): boolean {
    toThreeQuat(this.body.rotation(), this.tmpQ);
    return this.tmpV.set(0, 1, 0).applyQuaternion(this.tmpQ).y < 0.3;
  }
}
