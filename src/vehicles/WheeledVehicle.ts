import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Graybox } from '../assets/AssetManager';
import type { Input } from '../core/Input';
import { Groups, groups, RAPIER } from '../core/Physics';
import { Vehicle, type ControlButton, type VehicleContext } from './Vehicle';
import type { WheeledVehicleDef } from './VehicleDefinition';

/**
 * Auto/LKW mit Rapier-Raycast-Fahrwerk:
 * echte Federung, Gewichtsverlagerung und weiches Wippen der Karosserie.
 * Vorwärts ist +Z (Modelle schauen nach +Z, siehe docs/ASSETS.md).
 */
export class WheeledVehicle extends Vehicle {
  declare readonly def: WheeledVehicleDef;
  private controller!: RAPIER.DynamicRayCastVehicleController;
  private readonly wheelNodes: (THREE.Object3D | null)[] = [];
  private readonly wheelBase: THREE.Quaternion[] = [];
  private steer = 0;
  private readonly spin: number[] = [];
  private readonly wq = new THREE.Quaternion();
  private readonly axisX = new THREE.Vector3(1, 0, 0);
  private readonly axisY = new THREE.Vector3(0, 1, 0);

  constructor(def: WheeledVehicleDef, ctx: VehicleContext) {
    super(def, ctx);
  }

  controls(): ControlButton[] {
    return [
      { action: 'jump', label: 'Bremse', primary: true },
      { action: 'interact', label: 'Aus' },
    ];
  }

  async load(scene: THREE.Scene, assets: AssetManager, pos: THREE.Vector3, q: THREE.Quaternion): Promise<void> {
    const model = await assets.get(this.def.asset, () => this.placeholder());
    this.root.add(model.scene);
    scene.add(this.root);

    for (const w of this.def.wheels) {
      const node = w.node ? model.scene.getObjectByName(w.node) ?? null : model.scene.getObjectByName(`__wheel_${this.def.wheels.indexOf(w)}`) ?? null;
      this.wheelNodes.push(node);
      this.wheelBase.push(node ? node.quaternion.clone() : new THREE.Quaternion());
      this.spin.push(0);
    }

    const w = this.ctx.physics.world;
    const [hx, hy, hz] = this.def.halfExtents;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y + hy + 0.6, pos.z)
        .setRotation(q)
        .setLinearDamping(0.1)
        .setAngularDamping(0.6)
        .setCanSleep(true),
    );
    // Schwerpunkt tief legen → kippt nicht so leicht, wackelt aber sichtbar
    w.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setMassProperties(this.def.mass, { x: 0, y: -hy * 0.9, z: 0 }, { x: this.def.mass * 0.6, y: this.def.mass * 0.8, z: this.def.mass * 0.4 }, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(0.4)
        .setCollisionGroups(groups(Groups.VEHICLE, 0xffff & ~Groups.SENSOR)),
      this.body,
    );

    this.controller = w.createVehicleController(this.body);
    this.controller.setIndexForwardAxis = 2;
    const s = this.def.suspension;
    this.def.wheels.forEach((wd, i) => {
      this.controller.addWheel(
        { x: wd.position[0], y: wd.position[1], z: wd.position[2] },
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        s.restLength,
        wd.radius,
      );
      this.controller.setWheelSuspensionStiffness(i, s.stiffness);
      this.controller.setWheelSuspensionCompression(i, s.damping);
      this.controller.setWheelSuspensionRelaxation(i, s.damping * 1.2);
      this.controller.setWheelMaxSuspensionTravel(i, s.travel);
      this.controller.setWheelFrictionSlip(i, this.def.friction);
      this.controller.setWheelSideFrictionStiffness(i, 1);
    });
  }

  fixedUpdate(dt: number, input: Input | null): void {
    const speed = this.controller.currentVehicleSpeed();
    let throttle = 0;
    let steerIn = 0;
    let handbrake = false;
    if (input) {
      throttle = input.move.y;
      steerIn = -input.move.x;
      handbrake = input.isHeld('jump');
    }
    // Lenkung weich und bei hoher Geschwindigkeit weniger stark
    const steerLimit = this.def.maxSteer * THREE.MathUtils.lerp(1, 0.4, Math.min(1, Math.abs(speed) / this.def.maxSpeed));
    this.steer += (steerIn * steerLimit - this.steer) * Math.min(1, dt * 7);

    // Gas: Bremsen, wenn gegen die Fahrtrichtung gedrückt wird
    let engine = 0;
    let brake = 0;
    if (throttle !== 0 && Math.sign(throttle) !== Math.sign(speed) && Math.abs(speed) > 1) brake = this.def.brakeForce * Math.abs(throttle);
    else if (Math.abs(speed) < this.def.maxSpeed || Math.sign(throttle) !== Math.sign(speed))
      engine = throttle * this.def.engineForce * (throttle < 0 ? 0.6 : 1);
    if (!input || throttle === 0) brake = Math.max(brake, this.def.brakeForce * 0.08); // rollt langsam aus
    if (handbrake) brake = this.def.brakeForce;

    this.def.wheels.forEach((wd, i) => {
      this.controller.setWheelSteering(i, wd.steer ? this.steer : 0);
      this.controller.setWheelEngineForce(i, wd.drive ? engine : 0);
      this.controller.setWheelBrake(i, brake);
    });
    if (input || Math.abs(speed) > 0.05) this.body.wakeUp();
    this.controller.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(Groups.VEHICLE, Groups.WORLD | Groups.PROP));
  }

  update(dt: number): void {
    super.update(dt);
    // Räder: Federweg + Drehung + Lenkeinschlag
    this.def.wheels.forEach((wd, i) => {
      const node = this.wheelNodes[i];
      if (!node) return;
      const len = this.controller.wheelSuspensionLength(i) ?? this.def.suspension.restLength;
      node.position.set(wd.position[0], wd.position[1] - len, wd.position[2]);
      this.spin[i] = this.controller.wheelRotation(i) ?? this.spin[i];
      node.quaternion
        .copy(this.wheelBase[i])
        .premultiply(this.wq.setFromAxisAngle(this.axisX, this.spin[i]))
        .premultiply(this.wq.setFromAxisAngle(this.axisY, wd.steer ? this.steer : 0));
    });
    void dt;
  }

  get forwardSpeed(): number {
    return this.controller.currentVehicleSpeed();
  }

  /** Graubox in Größe der Kollisionsbox + Räder; das echte Modell kommt als GLB. */
  private placeholder(): THREE.Object3D {
    const g = new THREE.Group();
    const [hx, hy, hz] = this.def.halfExtents;
    const body = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), Graybox.material('#d6d9de'));
    body.castShadow = body.receiveShadow = true;
    const front = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.6, 0.1, 0.1), Graybox.material('#7d838c'));
    front.position.set(0, hy * 0.6, hz);
    g.add(body, front);
    this.def.wheels.forEach((wd, i) => {
      const wheel = new THREE.Group();
      wheel.name = `__wheel_${i}`;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wd.radius, wd.radius, 0.3, 20), Graybox.material('#5c6168'));
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheel.add(tire);
      wheel.position.set(...wd.position);
      g.add(wheel);
    });
    return g;
  }
}
