import * as THREE from 'three';
import { AssetManager } from '../assets/AssetManager';
import { InteractionSystem } from '../gameplay/Interaction';
import { JOBS } from '../gameplay/jobs/registry';
import { JobRunner } from '../gameplay/jobs/JobRunner';
import { Progress } from '../gameplay/Progress';
import { Player } from '../player/Player';
import { Hud } from '../ui/Hud';
import { VEHICLES, createVehicle } from '../vehicles/registry';
import type { Vehicle } from '../vehicles/Vehicle';
import { Environment } from '../world/Environment';
import { Island } from '../world/Island';
import { ISLANDS } from '../world/islands/registry';
import { Input } from './Input';
import { Physics } from './Physics';
import { ThirdPersonCamera } from './ThirdPersonCamera';
import { TouchControls } from './TouchControls';

type LoadProgress = (fraction: number, text: string) => void;

/**
 * Hauptklasse: verbindet Renderer, Physik, Welt, Figur, Fahrzeuge, Jobs und UI.
 * Physik läuft mit fester Schrittweite (60 Hz), Darstellung mit Bildschirmrate.
 */
export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
  readonly assets = new AssetManager();
  readonly progress = new Progress();
  readonly interactions = new InteractionSystem();

  physics!: Physics;
  input!: Input;
  touch!: TouchControls;
  cam!: ThirdPersonCamera;
  env!: Environment;
  hud!: Hud;
  island!: Island;
  player!: Player;
  jobs!: JobRunner;
  readonly vehicles: Vehicle[] = [];
  private driving: Vehicle | null = null;

  private accumulator = 0;
  private lastTime = 0;
  private elapsed = 0;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  async init(onProgress: LoadProgress, islandId = 'starter'): Promise<void> {
    onProgress(0.05, 'Physik wird gestartet …');
    this.physics = await Physics.create();
    this.input = new Input(this.renderer.domElement);
    this.touch = new TouchControls(this.input, this.container);
    this.cam = new ThirdPersonCamera(this.camera, this.input, this.physics);
    this.env = new Environment(this.scene, this.renderer);
    this.hud = new Hud(this.container);
    this.progress.onChange((p) => this.hud.setCoins(p.coins));

    onProgress(0.15, 'Modelle werden geladen …');
    await this.assets.loadManifest();
    const def = ISLANDS[islandId];
    const keys = [
      'character.iso',
      def.terrainAsset,
      ...(def.props ?? []).map((p) => p.asset),
      ...def.vehicles.map((v) => VEHICLES[v.vehicle].asset),
    ];
    await this.assets.preload([...new Set(keys)], (done, total) => onProgress(0.15 + (done / total) * 0.7, `Modelle ${done}/${total}`));

    onProgress(0.88, `${def.name} wird aufgebaut …`);
    this.island = new Island(def);
    await this.island.load(this.scene, this.assets, this.physics);

    this.player = new Player(this.physics, this.input, this.cam);
    await this.player.load(this.scene, this.assets, new THREE.Vector3(...def.playerSpawn.position), def.playerSpawn.heading);
    this.cam.yaw = THREE.MathUtils.degToRad(def.playerSpawn.heading) + Math.PI;
    this.cam.setTarget(this.player);

    for (const spawn of def.vehicles) {
      const v = await createVehicle(spawn.vehicle, this.scene, this.assets, this.physics, new THREE.Vector3(...spawn.position), spawn.heading);
      this.vehicles.push(v);
      this.registerVehicle(v);
    }

    this.jobs = new JobRunner(this.scene, this.island, JOBS, this.progress, {
      playerPosition: () => (this.driving ? this.driving.position : this.player.position),
      currentVehicle: () => this.driving?.def.id ?? null,
      hud: this.hud,
    }, this.interactions);

    this.hud.setDevNotice(this.assets.missing);
    onProgress(1, 'Fertig!');
  }

  private registerVehicle(v: Vehicle): void {
    this.interactions.add({
      label: `Einsteigen: ${v.def.name}`,
      position: v.position,
      radius: Math.max(v.def.halfExtents[0], v.def.halfExtents[2]) + 1.6,
      enabled: () => !this.driving,
      blockedReason: () => (this.progress.hasLicense(v.def.license) ? null : 'Dafür brauchst du erst den Führerschein.'),
      onInteract: () => this.enterVehicle(v),
    });
  }

  private enterVehicle(v: Vehicle): void {
    if (v.isUpsideDown) v.flipUpright();
    this.driving = v;
    v.occupied = true;
    this.player.setActive(false);
    this.cam.setTarget(v);
    this.hud.toast(`${v.def.name} – los geht's!`);
  }

  private exitVehicle(): void {
    const v = this.driving;
    if (!v) return;
    const speed = v.body.linvel();
    if (Math.hypot(speed.x, speed.z) > 4) {
      this.hud.toast('Erst langsamer fahren!');
      return;
    }
    const out = v.exitPoint();
    out.y = v.position.y;
    this.player.teleport(out, v.yaw);
    this.player.setActive(true);
    v.occupied = false;
    this.driving = null;
    this.cam.setTarget(this.player);
  }

  start(): void {
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  private frame(now: number): void {
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    this.elapsed += dt;
    this.input.update();

    // Interaktion (Einsteigen, Job annehmen …)
    if (this.driving) {
      this.hud.setPrompt(this.driving.isUpsideDown ? 'Aufrichten / Aussteigen' : 'Aussteigen');
      this.touch.setButton('interact', '⇲');
      this.touch.setButton('jump', '■');
      if (this.input.wasPressed('interact')) {
        if (this.driving.isUpsideDown) this.driving.flipUpright();
        else this.exitVehicle();
      }
    } else {
      const near = this.interactions.nearest(this.player.position);
      const blocked = near?.blockedReason?.() ?? null;
      this.hud.setPrompt(near ? blocked ?? near.label : null, !!blocked);
      this.touch.setButton('interact', near ? 'E' : null);
      this.touch.setButton('jump', '⤒');
      if (near && !blocked && this.input.wasPressed('interact')) near.onInteract();
    }

    // Physik mit fester Schrittweite
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= Physics.STEP && steps < 5) {
      this.player.fixedUpdate(Physics.STEP);
      for (const v of this.vehicles) v.fixedUpdate(Physics.STEP, v === this.driving ? this.input : null);
      this.physics.step();
      this.accumulator -= Physics.STEP;
      steps++;
    }
    if (steps === 5) this.accumulator = 0;

    if (this.player.respawnRequested) {
      this.player.respawnRequested = false;
      const s = this.island.def.playerSpawn;
      this.player.teleport(new THREE.Vector3(...s.position));
      this.hud.toast('Platsch! Zurück an Land.');
    }
    for (const v of this.vehicles) {
      if (v.position.y < -12) {
        v.flipUpright();
        const sp = this.island.def.vehicles[this.vehicles.indexOf(v)];
        v.body.setTranslation({ x: sp.position[0], y: sp.position[1] + 1, z: sp.position[2] }, true);
      }
    }

    this.player.update(dt);
    for (const v of this.vehicles) v.update(dt);
    this.jobs.update(dt, this.elapsed);
    this.cam.update(dt);
    const focus = this.driving ? this.driving.position : this.player.position;
    this.env.follow(focus);
    this.env.update(dt);
    this.hud.update(dt, this.camera);

    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  private resize(): void {
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Hochformat (Handy): etwas weiteres Sichtfeld
    this.camera.fov = w < h ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }
}
