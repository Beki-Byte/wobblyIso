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
  /**
   * Modelle mit eigenen Radknoten (z. B. Kenney Car Kit): Die sichtbaren Räder bleiben in ihren
   * Radkästen, nur Federweg, Drehung und Lenkung kommen aus der Physik. Je Rad: Umrechnung
   * Fahrzeug → Elternknoten, Radmitte (Fahrzeugraum), sichtbarer Radius, Mitte im Knotenraum.
   */
  private readonly modelWheels: ({ toParent: THREE.Matrix4; centre: THREE.Vector3; radius: number; offset: THREE.Vector3 } | null)[] = [];
  private readonly wheelTmp = new THREE.Vector3();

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

    this.root.updateMatrixWorld(true);
    const rootInv = this.root.matrixWorld.clone().invert();
    const used = new Set<THREE.Object3D>();
    for (const w of this.def.wheels) {
      let node: THREE.Object3D | null = w.node ? model.scene.getObjectByName(w.node) ?? null : model.scene.getObjectByName(`__wheel_${this.def.wheels.indexOf(w)}`) ?? null;
      let info: (typeof this.modelWheels)[number] = null;
      if (!node && !model.isPlaceholder) {
        // Radknoten des Modells im passenden Viertel (vorne/hinten, links/rechts) suchen
        let best = Infinity;
        model.scene.traverse((o) => {
          if (used.has(o) || !/wheel/i.test(o.name) || !o.parent || /wheel/i.test(o.parent.name)) return;
          const box = new THREE.Box3().setFromObject(o);
          if (box.isEmpty()) return;
          const c = box.getCenter(new THREE.Vector3()).applyMatrix4(rootInv);
          if (Math.sign(c.x) !== Math.sign(w.position[0]) || Math.sign(c.z) !== Math.sign(w.position[2])) return;
          const d = Math.hypot(c.x - w.position[0], c.z - w.position[2]);
          if (d < best) {
            best = d;
            node = o;
          }
        });
        const found = node as THREE.Object3D | null;
        if (found) {
          node = found;
          used.add(node);
          const box = new THREE.Box3().setFromObject(node);
          const centre = box.getCenter(new THREE.Vector3()).applyMatrix4(rootInv);
          const size = box.getSize(new THREE.Vector3());
          const toParent = rootInv.clone().multiply(node.parent!.matrixWorld).invert();
          // Radmitte im Knotenraum (Kenney-Räder haben den Ursprung an der Innenseite)
          const offset = box.getCenter(new THREE.Vector3()).applyMatrix4(node.matrixWorld.clone().invert());
          info = { toParent, centre, radius: size.y / 2, offset };
        }
      }
      this.modelWheels.push(info);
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
    const m = this.def.mass;
    const inertia = this.def.boxInertia
      ? { x: (m * (4 * hy * hy + 4 * hz * hz)) / 12, y: (m * (4 * hx * hx + 4 * hz * hz)) / 12, z: (m * (4 * hx * hx + 4 * hy * hy)) / 12 }
      : { x: m * 0.6, y: m * 0.8, z: m * 0.4 };
    w.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setMassProperties(m, { x: 0, y: -hy * 0.9, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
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
      // Rapier begrenzt die Federkraft je Rad auf 6000 N. Bei unserer Schwerkraft trägt das den LKW
      // (~15600 N Radlast) nicht: der Rumpf setzt auf und klebt am Boden. Nur Fahrzeuge, die mit dem
      // Standardwert nicht einmal stehen könnten, bekommen mehr Reserve – das Auto bleibt unverändert.
      const load = (this.def.mass * Math.abs(w.gravity.y)) / this.def.wheels.length;
      if (load > 6000) this.controller.setWheelMaxSuspensionForce(i, load * 2.5);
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
      const mw = this.modelWheels[i];
      if (mw) {
        // sichtbares Rad steht auf demselben Boden wie das Physikrad
        const y = wd.position[1] - len - wd.radius + mw.radius;
        this.wheelTmp.set(mw.centre.x, y, mw.centre.z).applyMatrix4(mw.toParent).sub(mw.offset);
        node.position.copy(this.wheelTmp);
      } else node.position.set(wd.position[0], wd.position[1] - len, wd.position[2]);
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
