import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Graybox } from '../assets/AssetManager';
import type { Input } from '../core/Input';
import { Groups, groups, RAPIER, type Physics } from '../core/Physics';
import type { CameraTarget, ThirdPersonCamera } from '../core/ThirdPersonCamera';
import { ExpressionController } from './Expressions';

/** Animations-Clips werden über diese Namen im GLB gefunden (Groß-/Kleinschreibung egal). */
const CLIPS = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'sit'] as const;
type ClipName = (typeof CLIPS)[number];

const RADIUS = 0.36;
const HALF_HEIGHT = 0.42; // Kapsel gesamt: 2*(0.42+0.36) = 1.56 m

/**
 * Spielfigur Iso:
 *  - Kinematischer Character Controller (Rapier): Laufen, Rennen, Springen, Hänge, Stufen
 *  - schiebt lose Objekte (Kisten) physikalisch an
 *  - Bewegung relativ zur Kamera
 *  - prozedurales Wackeln (Neigung + Stauchen) über Federn, zusätzlich zu den Modell-Animationen
 *  - Gesichtsausdrücke über ExpressionController
 */
export class Player implements CameraTarget {
  readonly root = new THREE.Group(); // Position im Raum
  private readonly wobble = new THREE.Group(); // Neigung/Stauchung
  private readonly facing = new THREE.Group(); // Drehung in Laufrichtung
  private model!: THREE.Object3D;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  private activeClip: ClipName | null = null;
  expressions!: ExpressionController;

  body!: RAPIER.RigidBody;
  collider!: RAPIER.Collider;
  private controller!: RAPIER.KinematicCharacterController;

  readonly velocity = new THREE.Vector3();
  private grounded = false;
  private airTime = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  heading = 0;
  cameraDistance = 6.5;
  /** Wenn false (z. B. im Fahrzeug), wird die Figur nicht gesteuert */
  active = true;

  // Wackel-Federn
  private lean = new THREE.Vector2();
  private leanVel = new THREE.Vector2();
  private squash = 0;
  private squashVel = 0;
  private readonly prevVel = new THREE.Vector3();

  private readonly tmp = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  constructor(
    private readonly physics: Physics,
    private readonly input: Input,
    private readonly cam: ThirdPersonCamera,
  ) {
    this.root.add(this.wobble);
    this.wobble.add(this.facing);
  }

  async load(scene: THREE.Scene, assets: AssetManager, spawn: THREE.Vector3, heading: number): Promise<void> {
    const loaded = await assets.get('character.iso', () => Player.placeholder());
    this.model = loaded.scene;
    this.facing.add(this.model);
    scene.add(this.root);
    this.expressions = new ExpressionController(this.model);

    if (loaded.animations.length) {
      this.mixer = new THREE.AnimationMixer(this.model);
      for (const clip of loaded.animations) {
        const name = CLIPS.find((c) => clip.name.toLowerCase().includes(c));
        if (name && !this.actions.has(name)) this.actions.set(name, this.mixer.clipAction(clip));
      }
      this.play('idle');
    }

    const w = this.physics.world;
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + HALF_HEIGHT + RADIUS, spawn.z),
    );
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS).setCollisionGroups(groups(Groups.PLAYER, 0xffff & ~Groups.SENSOR)),
      this.body,
    );
    this.controller = w.createCharacterController(0.02);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(50));
    this.controller.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(35));
    this.controller.enableAutostep(0.38, 0.2, false);
    this.controller.enableSnapToGround(0.35);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(55);
    this.heading = THREE.MathUtils.degToRad(heading);
    this.syncVisual();
  }

  /** Neutraler Graubox-Platzhalter in Größe der Kapsel – das echte Iso-Modell kommt als GLB. */
  static placeholder(): THREE.Object3D {
    const g = new THREE.Group();
    const mat = Graybox.material('#e4e6ea');
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(RADIUS, HALF_HEIGHT * 2, 8, 16), mat);
    body.position.y = HALF_HEIGHT + RADIUS;
    body.castShadow = true;
    // Richtungsmarker vorne (nur zur Orientierung beim Testen)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), Graybox.material('#7d838c'));
    nose.position.set(0, 1.2, RADIUS);
    g.add(body, nose);
    return g;
  }

  getCameraFocus(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.root.position).add(this.tmp.set(0, 1.35, 0));
  }

  get position(): THREE.Vector3 {
    return this.root.position;
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  /** Figur ein-/ausblenden und Kollision deaktivieren (Fahrzeug-Modus). */
  setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    this.collider.setEnabled(active);
  }

  teleport(pos: THREE.Vector3, heading?: number): void {
    this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + HALF_HEIGHT + RADIUS, z: pos.z });
    this.body.setTranslation({ x: pos.x, y: pos.y + HALF_HEIGHT + RADIUS, z: pos.z }, true);
    this.velocity.set(0, 0, 0);
    if (heading !== undefined) this.heading = heading;
    this.syncVisual();
  }

  /** Physik-Schritt mit fester Schrittweite. */
  fixedUpdate(dt: number): void {
    if (!this.active) return;
    const { move } = this.input;
    this.cam.groundForward(this.fwd);
    this.right.set(-this.fwd.z, 0, this.fwd.x);
    const wish = this.tmp.set(0, 0, 0).addScaledVector(this.fwd, move.y).addScaledVector(this.right, move.x);
    const amount = Math.min(1, wish.length());
    if (amount > 0) wish.normalize();

    const speed = this.input.isHeld('sprint') ? 8.5 : 5.2;
    const accel = this.grounded ? 40 : 12;
    const targetX = wish.x * speed * amount;
    const targetZ = wish.z * speed * amount;
    this.velocity.x += THREE.MathUtils.clamp(targetX - this.velocity.x, -accel * dt, accel * dt);
    this.velocity.z += THREE.MathUtils.clamp(targetZ - this.velocity.z, -accel * dt, accel * dt);

    // Springen mit Coyote-Time und Eingabepuffer – fühlt sich fair an, auch für Kinderhände
    if (this.input.wasPressed('jump')) this.jumpBuffer = 0.15;
    this.jumpBuffer -= dt;
    this.coyote = this.grounded ? 0.12 : this.coyote - dt;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.velocity.y = 9;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.squashVel -= 4;
      this.play('jump');
    }
    this.velocity.y = this.grounded && this.velocity.y < 0 ? -1 : this.velocity.y - 24 * dt;
    this.velocity.y = Math.max(this.velocity.y, -40);

    const desired = { x: this.velocity.x * dt, y: this.velocity.y * dt, z: this.velocity.z * dt };
    this.controller.computeColliderMovement(this.collider, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
    const mv = this.controller.computedMovement();
    const wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.velocity.y > 0 && mv.y < desired.y * 0.5) this.velocity.y = 0; // Kopf gestoßen
    if (!this.grounded && mv.y < desired.y * 0.5 && this.velocity.y > 0) this.velocity.y = 0;

    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });

    if (!wasGrounded && this.grounded) this.onLand();
    this.airTime = this.grounded ? 0 : this.airTime + dt;

    // Aus dem Wasser/vom Rand gefallen → zurück zum Startpunkt
    if (t.y < -15) this.respawnRequested = true;
  }

  respawnRequested = false;

  private onLand(): void {
    const impact = -this.prevVel.y;
    if (impact > 6) {
      this.squashVel += Math.min(10, impact * 0.6);
      this.play('land');
      if (impact > 16) this.expressions.set('dizzy', 1.2);
    }
  }

  /** Darstellung (läuft jedes Frame, nach der Physik). */
  update(dt: number): void {
    this.syncVisual();
    if (!this.active) return;

    const horiz = Math.hypot(this.velocity.x, this.velocity.z);
    if (horiz > 0.3) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 12);
    }
    this.facing.rotation.y = this.heading;

    // Wackeln: Neigung folgt der Beschleunigung (Feder-Dämpfer)
    const ax = (this.velocity.x - this.prevVel.x) / Math.max(dt, 1e-3);
    const az = (this.velocity.z - this.prevVel.z) / Math.max(dt, 1e-3);
    const targetLeanX = THREE.MathUtils.clamp(az * 0.012 + this.velocity.z * 0.025, -0.35, 0.35);
    const targetLeanZ = THREE.MathUtils.clamp(-(ax * 0.012 + this.velocity.x * 0.025), -0.35, 0.35);
    this.leanVel.x += ((targetLeanX - this.lean.x) * 120 - this.leanVel.x * 9) * dt;
    this.leanVel.y += ((targetLeanZ - this.lean.y) * 120 - this.leanVel.y * 9) * dt;
    this.lean.addScaledVector(this.leanVel, dt);
    this.wobble.rotation.set(this.lean.x, 0, this.lean.y);
    // Stauchen/Strecken beim Springen und Landen
    this.squashVel += (-this.squash * 220 - this.squashVel * 12) * dt;
    this.squash += this.squashVel * dt;
    const s = THREE.MathUtils.clamp(this.squash * 0.06, -0.25, 0.25);
    this.wobble.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
    this.prevVel.copy(this.velocity);

    // Animationen nach Zustand
    if (!this.grounded && this.airTime > 0.25) this.play('fall');
    else if (this.grounded) this.play(horiz > 6.5 ? 'run' : horiz > 0.4 ? 'walk' : 'idle');
    if (this.activeClip === 'walk' || this.activeClip === 'run') {
      const a = this.actions.get(this.activeClip);
      if (a) a.timeScale = THREE.MathUtils.clamp(horiz / (this.activeClip === 'run' ? 8.5 : 5.2), 0.6, 1.4);
    }
    this.mixer?.update(dt);
    if (this.expressions.expression !== 'dizzy') this.expressions.set(horiz > 7.5 ? 'happy' : 'neutral');
    this.expressions.update(dt);
  }

  private syncVisual(): void {
    const t = this.body.translation();
    this.root.position.set(t.x, t.y - HALF_HEIGHT - RADIUS, t.z);
  }

  private play(name: ClipName): void {
    if (this.activeClip === name) return;
    const next = this.actions.get(name) ?? (name === 'land' || name === 'fall' ? this.actions.get('jump') : undefined);
    if (!next) return;
    const prev = this.activeClip ? this.actions.get(this.activeClip) : undefined;
    next.reset().play();
    if (name === 'jump' || name === 'land') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    if (prev && prev !== next) prev.crossFadeTo(next, 0.18, false);
    this.activeClip = name;
  }
}

