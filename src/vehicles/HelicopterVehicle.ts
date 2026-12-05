import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Graybox } from '../assets/AssetManager';
import type { Input } from '../core/Input';
import { Groups, groups, RAPIER } from '../core/Physics';
import { Vehicle, type ControlButton, type VehicleContext } from './Vehicle';
import type { HelicopterVehicleDef } from './VehicleDefinition';

/**
 * Hubschrauber mit kindgerechter, aber echter Physik (dynamischer Körper):
 *  - Joystick vor/zurück = fliegen, links/rechts = drehen
 *  - Knopf ▲ = steigen, ▼ = sinken, nichts gedrückt = Höhe halten
 *  - Rotor muss erst hochdrehen; ohne Fahrer dreht er aus und der Heli bleibt stehen
 *  - neigt sich sichtbar in Flugrichtung, richtet sich selbst auf (Federn auf Lage)
 * Modell-Nodes "Rotor_Main" und "Rotor_Tail" drehen sich mit (falls vorhanden).
 */
export class HelicopterVehicle extends Vehicle {
  declare readonly def: HelicopterVehicleDef;
  private rotor = 0; // 0..1 Drehzahl
  private rotorAngle = 0;
  private mainRotor: THREE.Object3D | null = null;
  private tailRotor: THREE.Object3D | null = null;
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly e = new THREE.Euler();
  grounded = false;
  groundBody: RAPIER.RigidBody | null = null;

  constructor(def: HelicopterVehicleDef, ctx: VehicleContext) {
    super(def, ctx);
  }

  controls(): ControlButton[] {
    return [
      { action: 'jump', label: '▲', primary: true },
      { action: 'down', label: '▼' },
      { action: 'interact', label: 'Aus' },
    ];
  }

  async load(scene: THREE.Scene, assets: AssetManager, pos: THREE.Vector3, quat: THREE.Quaternion): Promise<void> {
    const model = await assets.get(this.def.asset, () => this.placeholder());
    this.root.add(model.scene);
    this.mainRotor = model.scene.getObjectByName('Rotor_Main') ?? null;
    this.tailRotor = model.scene.getObjectByName('Rotor_Tail') ?? null;
    scene.add(this.root);
    const [hx, hy, hz] = this.def.halfExtents;
    const w = this.ctx.physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y + 0.05, pos.z)
        .setRotation(quat)
        .setLinearDamping(0.3)
        .setAngularDamping(2.5),
    );
    const grp = groups(Groups.VEHICLE, 0xffff & ~Groups.SENSOR);
    // Rumpf + Kufen (breite Auflage → steht stabil, auch auf dem fahrenden Schiff)
    w.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(0, this.def.groundClearance + hy, 0)
        .setMassProperties(this.def.mass, { x: 0, y: this.def.groundClearance + hy * 0.6, z: 0 }, { x: this.def.mass * 2, y: this.def.mass * 2.5, z: this.def.mass * 1.2 }, { x: 0, y: 0, z: 0, w: 1 })
        .setCollisionGroups(grp),
      this.body,
    );
    w.createCollider(RAPIER.ColliderDesc.cuboid(hx + 0.3, 0.08, hz * 0.8).setTranslation(0, 0.08, 0).setDensity(0).setFriction(1.5).setCollisionGroups(grp), this.body);
  }

  fixedUpdate(dt: number, input: Input | null): void {
    const d = this.def;
    const m = this.body.mass();
    const g = 24;
    this.rotor = THREE.MathUtils.clamp(this.rotor + (input ? dt / 2.2 : -dt / 4), 0, 1);

    const r = this.body.rotation();
    this.q.set(r.x, r.y, r.z, r.w);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    this.e.setFromQuaternion(this.q, 'YXZ');
    this.fwd.set(Math.sin(this.e.y), 0, Math.cos(this.e.y));

    this.updateGround();
    if (this.rotor < 0.05) return;

    const v = this.body.linvel();
    const fwdIn = input ? input.move.y : 0;
    const yawIn = input ? -input.move.x : 0;
    const upIn = input ? (input.isHeld('jump') ? 1 : 0) - (input.isHeld('down') || input.isHeld('sprint') ? 1 : 0) : -1;

    // Auftrieb: hält Höhe, steigt/sinkt auf Knopfdruck (erst mit Rotordrehzahl)
    const spool = THREE.MathUtils.smoothstep(this.rotor, 0.55, 1);
    const targetVy = upIn * d.climbRate;
    const lift = m * (g + THREE.MathUtils.clamp((targetVy - v.y) * 3, -g * 0.8, g * 1.2)) * spool;
    const liftDir = this.up.y > 0.2 ? this.up : new THREE.Vector3(0, 1, 0);
    this.body.applyImpulse({ x: liftDir.x * lift * dt * 0.15, y: lift * dt, z: liftDir.z * lift * dt * 0.15 }, true);

    // Horizontal: Zielgeschwindigkeit in Blickrichtung (arcade, gut kontrollierbar)
    const airborne = !this.grounded || upIn > 0;
    if (airborne && spool > 0.5) {
      const tvx = this.fwd.x * fwdIn * d.maxSpeed * (fwdIn < 0 ? 0.4 : 1);
      const tvz = this.fwd.z * fwdIn * d.maxSpeed * (fwdIn < 0 ? 0.4 : 1);
      const k = m * 1.6;
      this.body.applyImpulse({ x: (tvx - v.x) * k * dt, y: 0, z: (tvz - v.z) * k * dt }, true);
    }

    // Lage: Ziel-Neigung (Nase runter beim Vorwärtsfliegen, Rollen in Kurven), Feder-Dämpfer
    const w = this.body.angvel();
    const targetPitch = airborne ? fwdIn * 0.22 : 0;
    const targetRoll = airborne ? -yawIn * 0.12 * Math.min(1, Math.hypot(v.x, v.z) / 8) : 0;
    const pitchErr = targetPitch - this.e.x;
    const rollErr = targetRoll - this.e.z;
    const kp = m * 14;
    const kd = m * 4;
    // Achsen in Weltkoordinaten (Pitch um lokale X, Roll um lokale Z)
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q);
    const az = new THREE.Vector3(0, 0, 1).applyQuaternion(this.q);
    const wx = w.x * ax.x + w.y * ax.y + w.z * ax.z;
    const wz = w.x * az.x + w.y * az.y + w.z * az.z;
    const tp = (pitchErr * kp - wx * kd) * dt;
    const tr = (rollErr * kp - wz * kd) * dt;
    const yawT = airborne ? (yawIn * d.yawRate - w.y) * m * 3 * dt : 0;
    this.body.applyTorqueImpulse({ x: ax.x * tp + az.x * tr, y: ax.y * tp + az.y * tr + yawT, z: ax.z * tp + az.z * tr }, true);
    if (input) this.body.wakeUp();
  }

  /** Bodenkontakt unter den Kufen prüfen (für Landung und Aussteigen) */
  private updateGround(): void {
    const t = this.body.translation();
    const ray = new RAPIER.Ray({ x: t.x, y: t.y + 0.5, z: t.z }, { x: 0, y: -1, z: 0 });
    const hit = this.ctx.physics.world.castRay(ray, 1.3, true, undefined, groups(Groups.VEHICLE, Groups.WORLD | Groups.PROP), undefined, this.body);
    this.grounded = hit !== null;
    this.groundBody = hit ? hit.collider.parent() : null;
  }

  /** Geschwindigkeit relativ zum Untergrund (wichtig auf dem fahrenden Schiff) */
  relativeSpeed(): number {
    const v = this.body.linvel();
    if (this.groundBody && !this.groundBody.isFixed()) {
      const gv = this.groundBody.velocityAtPoint(this.body.translation());
      return Math.hypot(v.x - gv.x, v.y - gv.y, v.z - gv.z);
    }
    return Math.hypot(v.x, v.y, v.z);
  }

  canExit(): string | null {
    return this.grounded && this.relativeSpeed() < 2 ? null : 'Erst landen!';
  }

  get rotorSpeed(): number {
    return this.rotor;
  }

  update(dt: number): void {
    super.update(dt);
    this.rotorAngle += this.rotor * dt * 28;
    if (this.mainRotor) this.mainRotor.rotation.y = this.rotorAngle;
    if (this.tailRotor) this.tailRotor.rotation.x = this.rotorAngle * 1.6;
  }

  private placeholder(): THREE.Object3D {
    const [hx, hy, hz] = this.def.halfExtents;
    const c = this.def.groundClearance;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), Graybox.material('#d6d9de'));
    body.position.y = c + hy;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, hz * 1.6), Graybox.material('#b8bec6'));
    tail.position.set(0, c + hy * 1.2, -hz * 1.6);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5), Graybox.material('#7d838c'));
    mast.position.y = c + hy * 2 + 0.25;
    const rotor = new THREE.Group();
    rotor.name = 'Rotor_Main';
    rotor.position.y = c + hy * 2 + 0.5;
    for (const a of [0, Math.PI / 2]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(9, 0.06, 0.35), Graybox.material('#5c6168'));
      blade.rotation.y = a;
      rotor.add(blade);
    }
    const tailRotor = new THREE.Group();
    tailRotor.name = 'Rotor_Tail';
    tailRotor.position.set(0.3, c + hy * 1.2, -hz * 2.4);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.2), Graybox.material('#5c6168'));
    tailRotor.add(tb);
    for (const x of [-hx - 0.2, hx + 0.2]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, hz * 1.6), Graybox.material('#5c6168'));
      skid.position.set(x, 0.06, 0);
      g.add(skid);
    }
    g.add(body, tail, mast, rotor, tailRotor);
    g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
    return g;
  }
}
