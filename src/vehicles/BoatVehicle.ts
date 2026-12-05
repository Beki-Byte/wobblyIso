import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Graybox } from '../assets/AssetManager';
import type { Input } from '../core/Input';
import { Groups, groups, RAPIER } from '../core/Physics';
import { Vehicle, type ControlButton, type VehicleContext } from './Vehicle';
import type { BoatVehicleDef } from './VehicleDefinition';

/**
 * Kleines Boot mit echtem Auftrieb:
 * An mehreren Punkten des Rumpfs wird die Wellenhöhe abgefragt; eingetauchte Punkte
 * drücken das Boot nach oben. Dadurch schaukelt es auf den sichtbaren Wellen.
 * Vortrieb am Heck, Ruder dreht, seitlicher Wasserwiderstand verhindert Rutschen.
 */
export class BoatVehicle extends Vehicle {
  declare readonly def: BoatVehicleDef;
  readonly needsGround = false;
  readonly sinkDepth = null;
  private points: THREE.Vector3[] = [];
  private throttle = 0;
  private rudder = 0;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly fwd = new THREE.Vector3();
  private readonly side = new THREE.Vector3();

  constructor(def: BoatVehicleDef, ctx: VehicleContext) {
    super(def, ctx);
  }

  controls(): ControlButton[] {
    return [{ action: 'interact', label: 'Aus' }];
  }

  async load(scene: THREE.Scene, assets: AssetManager, pos: THREE.Vector3, quat: THREE.Quaternion): Promise<void> {
    const model = await assets.get(this.def.asset, () => this.placeholder());
    this.root.add(model.scene);
    scene.add(this.root);
    const [hx, hy, hz] = this.def.halfExtents;
    // Auftriebspunkte am Rumpfboden (Ecken + Mitte vorne/hinten)
    for (const x of [-hx * 0.8, hx * 0.8]) for (const z of [-hz * 0.85, 0, hz * 0.85]) this.points.push(new THREE.Vector3(x, -hy, z));

    const w = this.ctx.physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, this.ctx.world.waves.seaLevel + 0.3, pos.z).setRotation(quat).setAngularDamping(1.2).setLinearDamping(0.15),
    );
    w.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setMassProperties(this.def.mass, { x: 0, y: -hy * 0.6, z: 0 }, { x: this.def.mass * hz * hz * 0.3, y: this.def.mass * hz * hz * 0.35, z: this.def.mass * hx * hx * 0.5 }, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(0.5)
        .setCollisionGroups(groups(Groups.VEHICLE, 0xffff & ~Groups.SENSOR)),
      this.body,
    );
  }

  fixedUpdate(dt: number, input: Input | null): void {
    const waves = this.ctx.world.waves;
    const m = this.def.mass;
    const g = 24;
    const t = this.body.translation();
    const r = this.body.rotation();
    this.q.set(r.x, r.y, r.z, r.w);

    // Auftrieb + vertikale Dämpfung pro Punkt
    const perPoint = (m * g * this.def.buoyancy) / this.points.length;
    let submerged = 0;
    for (const lp of this.points) {
      this.p.copy(lp).applyQuaternion(this.q).add(t as THREE.Vector3Like);
      const depth = waves.heightAt(this.p.x, this.p.z) - this.p.y;
      if (depth <= 0) continue;
      submerged++;
      const k = Math.min(depth / (this.def.halfExtents[1] * 2), 1);
      const pv = this.body.velocityAtPoint(this.p);
      const fy = perPoint * k - pv.y * m * 0.6 / this.points.length;
      this.body.applyImpulseAtPoint({ x: 0, y: fy * dt, z: 0 }, this.p, true);
    }
    const inWater = submerged / this.points.length;

    // Steuerung
    const thr = input ? input.move.y : 0;
    const steer = input ? -input.move.x : 0;
    this.throttle += (thr - this.throttle) * Math.min(1, dt * 3);
    this.rudder += (steer - this.rudder) * Math.min(1, dt * 5);

    this.fwd.set(0, 0, 1).applyQuaternion(this.q).setY(0).normalize();
    this.side.set(1, 0, 0).applyQuaternion(this.q).setY(0).normalize();
    const v = this.body.linvel();
    const vf = v.x * this.fwd.x + v.z * this.fwd.z;
    const vs = v.x * this.side.x + v.z * this.side.z;

    if (inWater > 0.2) {
      // Vortrieb (rückwärts schwächer), begrenzt durch Höchstgeschwindigkeit
      let thrust = this.throttle * this.def.thrust * (this.throttle < 0 ? 0.5 : 1);
      if (vf > this.def.maxSpeed && thrust > 0) thrust = 0;
      this.body.applyImpulse({ x: this.fwd.x * thrust * dt, y: 0, z: this.fwd.z * thrust * dt }, true);
      // Wasserwiderstand: seitlich stark (Kiel), vorwärts schwach
      const latImp = -vs * m * 2.5 * dt * inWater;
      const fwdImp = -vf * m * 0.25 * dt * inWater;
      this.body.applyImpulse({ x: this.side.x * latImp + this.fwd.x * fwdImp, y: 0, z: this.side.z * latImp + this.fwd.z * fwdImp }, true);
      // Ruder: wirkt mit Fahrt stärker, auch im Stand etwas (Bugstrahlruder)
      const eff = THREE.MathUtils.clamp(vf / 4, -1, 1);
      const yaw = this.rudder * this.def.turnRate * m * (Math.abs(eff) * 1.0 + 0.25) * Math.sign(eff || 1);
      this.body.applyTorqueImpulse({ x: 0, y: yaw * dt, z: 0 }, true);
      // Krängen in der Kurve (sieht lebendig aus)
      const roll = -this.rudder * Math.min(1, Math.abs(vf) / 8) * m * 0.8;
      const rollAxis = this.fwd;
      this.body.applyTorqueImpulse({ x: rollAxis.x * roll * dt, y: 0, z: rollAxis.z * roll * dt }, true);
    }
    if (input) this.body.wakeUp();
  }

  canExit(): string | null {
    // Aussteigen geht immer – man landet im Wasser oder auf dem Steg
    return null;
  }

  private placeholder(): THREE.Object3D {
    const [hx, hy, hz] = this.def.halfExtents;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), Graybox.material('#d6d9de'));
    hull.castShadow = true;
    const bow = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.2, 0.1, 0.1), Graybox.material('#7d838c'));
    bow.position.set(0, hy, hz);
    g.add(hull, bow);
    return g;
  }
}
