import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Graybox } from '../assets/AssetManager';
import type { Input } from '../core/Input';
import { Groups, groups, RAPIER } from '../core/Physics';
import { Vehicle, type ControlButton, type VehicleContext } from './Vehicle';
import type { ShipVehicleDef } from './VehicleDefinition';

/**
 * Großes Schiff (Flugzeugträger):
 *  - geschwindigkeits-gesteuerter kinematischer Körper → das Deck bleibt stabil,
 *    Figuren, Autos und Hubschrauber an Deck fahren durch Reibung bzw. Plattform-Mitnahme mit
 *  - träge Fahrphysik (Beschleunigung, Drehrate abhängig von Fahrt)
 *  - stoppt vor flachem Wasser (Inseln) und Brücken, damit es nirgends durchfährt
 *
 * Kollision besteht aus Boxen (Rumpf, Flugdeck, Brückenturm, Heckplattform).
 * Ein Modell kann eigene Boxen über COL_-Meshes nicht ersetzen – die Boxen
 * kommen aus den Abmessungen unten und müssen zum Modell passen.
 */
export class ShipVehicle extends Vehicle {
  declare readonly def: ShipVehicleDef;
  readonly needsGround = false;
  readonly sinkDepth = null;
  private speedNow = 0;
  private yawRate = 0;
  private readonly fwd = new THREE.Vector3();
  private readonly bow = new THREE.Vector3();
  /** Weltpositionen von Einstieg unten/oben (werden jedes Frame aktualisiert) */
  readonly boardLower = new THREE.Vector3();
  readonly boardUpper = new THREE.Vector3();
  blockedReason: string | null = null;

  /** Kollisionsboxen relativ zum Schiff: [halbe Größe], [Mitte] */
  static readonly BOXES: { half: [number, number, number]; center: [number, number, number] }[] = [
    { half: [13, 10, 82], center: [0, 2, 0] }, // Rumpf (Unterkante -8, Oberkante 12)
    { half: [20, 0.5, 88], center: [3, 11.5, 0] }, // Flugdeck (Oberkante 12)
    { half: [4, 9, 12], center: [19, 21, 14] }, // Brückenturm
    { half: [6, 0.4, 3], center: [0, 1.1, -91] }, // Heckplattform (Einstieg vom Wasser)
  ];

  constructor(def: ShipVehicleDef, ctx: VehicleContext) {
    super(def, ctx);
    this.interactRadius = 2.6;
  }

  controls(): ControlButton[] {
    return [{ action: 'interact', label: 'Aus' }];
  }

  async load(scene: THREE.Scene, assets: AssetManager, pos: THREE.Vector3, quat: THREE.Quaternion): Promise<void> {
    const model = await assets.get(this.def.asset, () => this.placeholder());
    this.root.add(model.scene);
    scene.add(this.root);
    const w = this.ctx.physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicVelocityBased().setTranslation(pos.x, this.ctx.world.waves.seaLevel, pos.z).setRotation(quat),
    );
    for (const b of ShipVehicle.BOXES) {
      w.createCollider(
        RAPIER.ColliderDesc.cuboid(...b.half)
          .setTranslation(...b.center)
          .setFriction(1.2)
          // gehört zur "Welt"-Gruppe: Kamera, Räder und Figur behandeln das Deck wie Boden
          .setCollisionGroups(groups(Groups.WORLD, 0xffff)),
        this.body,
      );
    }
    this.update(0);
  }

  fixedUpdate(dt: number, input: Input | null): void {
    const d = this.def;
    const throttle = input ? input.move.y : 0;
    const steer = input ? -input.move.x : 0;
    const target = throttle >= 0 ? throttle * d.maxSpeed : throttle * d.maxSpeed * 0.35;
    // Ohne Fahrer: langsam ausrollen
    const accel = input ? d.accel : d.accel * 0.5;
    this.speedNow += THREE.MathUtils.clamp(target - this.speedNow, -accel * dt, accel * dt);

    const r = this.body.rotation();
    this.fwd.set(0, 0, 1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).setY(0).normalize();

    // Hindernisse vor dem Bug/Heck: Inseln (flaches Wasser), Brücken, Weltgrenze
    this.blockedReason = null;
    const t = this.body.translation();
    const dir = Math.sign(this.speedNow) || 1;
    this.bow.set(t.x, 0, t.z).addScaledVector(this.fwd, dir * 95);
    const near = this.ctx.world.shipObstacleDistance(this.bow);
    if (near < 0 && this.speedNow * dir > 0) {
      this.speedNow *= Math.max(0, 1 - dt * 3);
      if (Math.abs(this.speedNow) < 0.3) this.speedNow = 0;
      this.blockedReason = 'Zu flach – hier kommt das Schiff nicht weiter.';
    }

    const turnFactor = THREE.MathUtils.clamp(Math.abs(this.speedNow) / (d.maxSpeed * 0.5), 0.15, 1);
    const targetYaw = steer * d.turnRate * turnFactor * Math.sign(this.speedNow || 1);
    this.yawRate += (targetYaw - this.yawRate) * Math.min(1, dt * 0.8);

    this.body.setLinvel({ x: this.fwd.x * this.speedNow, y: (this.ctx.world.waves.seaLevel - t.y) * 2, z: this.fwd.z * this.speedNow }, true);
    this.body.setAngvel({ x: 0, y: this.yawRate, z: 0 }, true);
  }

  update(dt: number): void {
    super.update(dt);
    this.localToWorld(this.def.helm, this.interactPoint);
    this.localToWorld(this.def.boarding.lower, this.boardLower);
    this.localToWorld(this.def.boarding.upper, this.boardUpper);
  }

  get speed(): number {
    return Math.abs(this.speedNow);
  }

  canExit(): string | null {
    return null; // Aussteigen = Ruderstand verlassen, das Schiff rollt aus
  }

  exitPoint(out = new THREE.Vector3()): THREE.Vector3 {
    return this.localToWorld(this.def.exitOffset, out);
  }

  getCameraFocus(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.root.position).add(this.tmpV.set(0, this.def.deckHeight + 6, 0));
  }

  get isUpsideDown(): boolean {
    return false;
  }

  /** Graubox in den Maßen der Kollisionsboxen + Deckmarkierungen der Landeplätze */
  private placeholder(): THREE.Object3D {
    const g = new THREE.Group();
    const colors = ['#9aa0a8', '#b8bec6', '#d6d9de', '#d6d9de'];
    ShipVehicle.BOXES.forEach((b, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.half[0] * 2, b.half[1] * 2, b.half[2] * 2), Graybox.material(colors[i], i === 1 ? 16 : 4));
      m.position.set(...b.center);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    });
    for (const lz of this.def.landingZones) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(Math.min(...lz.halfSize) * 0.6, Math.min(...lz.halfSize) * 0.75, 40), new THREE.MeshBasicMaterial({ color: '#f2f2f2' }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(lz.position[0], this.def.deckHeight + 0.03, lz.position[2]);
      g.add(ring);
    }
    // Leiter am Heck (Markierung)
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11, 0.3), Graybox.material('#7d838c'));
    ladder.position.set(0, 6.5, -88.3);
    g.add(ladder);
    return g;
  }
}
