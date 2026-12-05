import * as THREE from 'three';
import type { Action, Input } from '../core/Input';
import { RAPIER, toThree, toThreeQuat, type Physics } from '../core/Physics';
import type { CameraTarget } from '../core/ThirdPersonCamera';
import type { World } from '../world/World';
import type { VehicleDef } from './VehicleDefinition';

/** Was Fahrzeuge von der Welt brauchen (Physik, Wellen, Hindernisse). */
export interface VehicleContext {
  physics: Physics;
  world: World;
}

/** Ein Touch-Knopf eines Fahrzeugs. */
export interface ControlButton {
  action: Action;
  label: string;
  /** Hauptknopf wird größer dargestellt */
  primary?: boolean;
}

/**
 * Gemeinsame Basis aller Fahrzeuge: Physik-Körper, Darstellung, Ein-/Aussteigen, Steuerschema.
 * Konkrete Fahrphysik steckt in Unterklassen (Rad, Boot, Schiff, Hubschrauber …).
 */
export abstract class Vehicle implements CameraTarget {
  readonly root = new THREE.Group();
  body!: RAPIER.RigidBody;
  occupied = false;
  cameraDistance: number;
  /** Punkt, an dem man einsteigt (bei Schiffen der Ruderstand) */
  readonly interactPoint = new THREE.Vector3();
  interactRadius: number;
  /** Wo das Fahrzeug nach einem Unfall wieder erscheint */
  respawn: (() => { position: THREE.Vector3; quaternion: THREE.Quaternion }) | null = null;
  /** Fahrzeuge an Land werden eingefroren, solange die Insel darunter nicht geladen ist */
  readonly needsGround: boolean = true;
  /** Ab wie tief unter Wasser das Fahrzeug als "versunken" gilt (null = kann nicht versinken) */
  readonly sinkDepth: number | null = 1.0;

  protected readonly tmpQ = new THREE.Quaternion();
  protected readonly tmpV = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor(
    readonly def: VehicleDef,
    protected readonly ctx: VehicleContext,
  ) {
    this.cameraDistance = def.cameraDistance;
    this.root.name = `vehicle:${def.id}`;
    this.interactRadius = Math.max(def.halfExtents[0], def.halfExtents[2]) + 1.6;
  }

  abstract load(scene: THREE.Scene, assets: import('../assets/AssetManager').AssetManager, pos: THREE.Vector3, quat: THREE.Quaternion): Promise<void>;
  abstract fixedUpdate(dt: number, input: Input | null): void;
  /** Touch-Knöpfe beim Fahren */
  abstract controls(): ControlButton[];

  /** Darstellung an Physik angleichen; Unterklassen ergänzen Räder, Propeller usw. */
  update(_dt: number): void {
    toThree(this.body.translation(), this.root.position);
    toThreeQuat(this.body.rotation(), this.root.quaternion);
    this.interactPoint.copy(this.root.position);
  }

  get position(): THREE.Vector3 {
    return this.root.position;
  }

  /** Fahrtrichtung (Gierwinkel) */
  get yaw(): number {
    toThreeQuat(this.body.rotation(), this.tmpQ);
    this.euler.setFromQuaternion(this.tmpQ, 'YXZ');
    return this.euler.y;
  }

  get speed(): number {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z);
  }

  getCameraFocus(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.root.position).add(this.tmpV.set(0, this.def.halfExtents[1] + 1.1, 0));
  }

  getAutoYaw(): number | null {
    return this.speed > 2 ? this.yaw : null;
  }

  /** Aussteigepunkt in Weltkoordinaten */
  exitPoint(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(...this.def.exitOffset).applyQuaternion(this.root.quaternion).add(this.root.position);
  }

  /** Darf man jetzt aussteigen? (z. B. nicht bei voller Fahrt oder in der Luft) */
  canExit(): string | null {
    return this.speed > 4 ? 'Erst langsamer fahren!' : null;
  }

  /** Umgekipptes Fahrzeug wieder aufrichten */
  flipUpright(): void {
    const t = this.body.translation();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0));
    this.body.setTranslation({ x: t.x, y: t.y + 1.5, z: t.z }, true);
    this.body.setRotation(q, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** An den Spawnpunkt zurücksetzen */
  resetToSpawn(): void {
    if (!this.respawn) return;
    const { position, quaternion } = this.respawn();
    this.body.setTranslation(position, true);
    this.body.setRotation(quaternion, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  get isUpsideDown(): boolean {
    toThreeQuat(this.body.rotation(), this.tmpQ);
    return this.tmpV.set(0, 1, 0).applyQuaternion(this.tmpQ).y < 0.3;
  }

  /** Lokalen Punkt in Weltkoordinaten umrechnen (nach update) */
  localToWorld(local: [number, number, number], out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(...local).applyQuaternion(this.root.quaternion).add(this.root.position);
  }
}
