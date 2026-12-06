import * as THREE from 'three';
import { AssetManager } from '../assets/AssetManager';
import { checkAchievements } from '../gameplay/achievements';
import { checkUnlocks } from '../gameplay/unlocks';
import { InteractionSystem, type Interactable } from '../gameplay/Interaction';
import { Progress } from '../gameplay/Progress';
import { DISCOVERIES, Secrets } from '../gameplay/Secrets';
import { ALL_TASKS } from '../gameplay/tasks/registry';
import { TaskRunner } from '../gameplay/tasks/TaskRunner';
import { Player } from '../player/Player';
import { Hud } from '../ui/Hud';
import { Journal } from '../ui/Journal';
import { Minimap, type MapMarker } from '../ui/Minimap';
import { HelicopterVehicle } from '../vehicles/HelicopterVehicle';
import { VEHICLES, createVehicle } from '../vehicles/registry';
import { ShipVehicle } from '../vehicles/ShipVehicle';
import type { Vehicle, VehicleContext } from '../vehicles/Vehicle';
import type { Vec3 } from '../world/islands/IslandDefinition';
import { Environment } from '../world/Environment';
import { World } from '../world/World';
import { mainWorld } from '../world/worlds/mainWorld';
import type { WorldDefinition } from '../world/WorldDefinition';
import { Input } from './Input';
import { Physics } from './Physics';
import { ThirdPersonCamera } from './ThirdPersonCamera';
import { TouchControls, type TouchButton } from './TouchControls';

type LoadProgress = (fraction: number, text: string) => void;

const yawQuat = (deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));

/**
 * Hauptklasse: verbindet Renderer, Physik, Welt, Figur, Fahrzeuge, Jobs und UI.
 * Physik läuft mit fester Schrittweite (60 Hz), Darstellung mit Bildschirmrate.
 */
export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
  readonly assets = new AssetManager();
  readonly progress = new Progress();
  readonly interactions = new InteractionSystem();

  physics!: Physics;
  input!: Input;
  touch!: TouchControls;
  cam!: ThirdPersonCamera;
  env!: Environment;
  hud!: Hud;
  minimap!: Minimap;
  world!: World;
  player!: Player;
  tasks!: TaskRunner;
  journal!: Journal;
  secrets!: Secrets;
  readonly vehicles: Vehicle[] = [];
  driving: Vehicle | null = null;

  private accumulator = 0;
  private lastTime = 0;
  private elapsed = 0;
  private readonly sunk = new Map<Vehicle, number>();
  private lastLanding: string | null = null;
  private airTimer = 0;
  private boundsToast = 0;
  private readonly tmp = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  /** laufende Halten-Interaktion (Reparieren, Löschen …) */
  private holding: Interactable | null = null;
  private holdTime = 0;
  private checkingAchievements = false;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Neutral erhält die kräftigen Cartoon-Farben besser als ACES (das helle Töne entsättigt)
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  async init(onProgress: LoadProgress, worldDef: WorldDefinition = mainWorld): Promise<void> {
    onProgress(0.05, 'Physik wird gestartet …');
    this.physics = await Physics.create();
    this.input = new Input(this.renderer.domElement);
    this.touch = new TouchControls(this.input, this.container);
    this.cam = new ThirdPersonCamera(this.camera, this.input, this.physics);
    this.env = new Environment(this.scene, this.renderer);
    this.hud = new Hud(this.container);
    this.progress.onChange((p) => this.hud.setCoins(p.coins));

    onProgress(0.12, 'Modelle werden geladen …');
    await this.assets.loadManifest();
    this.world = new World(worldDef, this.scene, this.assets, this.physics);
    const start = this.world.island(worldDef.startIsland);
    // Vorab laden: Figur, Startinsel, alle Fahrzeugtypen der Welt (klein im Vergleich zu Inseln)
    const vehicleIds = new Set<string>();
    for (const p of worldDef.islands) for (const v of this.world.island(p.island).def.vehicles) vehicleIds.add(v.vehicle);
    for (const s of worldDef.ships) {
      vehicleIds.add(s.vehicle);
      for (const d of s.deckVehicles ?? []) vehicleIds.add(d.vehicle);
    }
    const keys = ['character.iso', start.def.terrainAsset, ...[...vehicleIds].map((id) => VEHICLES[id].asset)];
    await this.assets.preload([...new Set(keys)], (done, total) => onProgress(0.12 + (done / total) * 0.6, `Modelle ${done}/${total}`));

    await this.world.init((t) => onProgress(0.78, t));
    this.minimap = new Minimap(this.container, this.world);

    onProgress(0.88, 'Fahrzeuge werden bereitgestellt …');
    const spawn = start.def.playerSpawn ?? { position: [0, 2, 0] as Vec3, heading: 0 };
    this.player = new Player(this.physics, this.input, this.cam);
    await this.player.load(this.scene, this.assets, start.toWorld(spawn.position), spawn.heading + THREE.MathUtils.radToDeg(start.headingRad));
    this.player.waterHeight = (x, z) => this.world.waves.heightAt(x, z);
    this.cam.yaw = THREE.MathUtils.degToRad(spawn.heading) + Math.PI;
    this.cam.setTarget(this.player);

    await this.spawnVehicles(worldDef);

    this.tasks = new TaskRunner(
      this.scene,
      this.world,
      this.assets,
      ALL_TASKS,
      this.progress,
      {
        playerPosition: () => this.player.position,
        focusPosition: () => (this.driving ? this.driving.position : this.player.position),
        currentVehicle: () => this.driving?.def.id ?? null,
        vehicleSpeed: () => Math.abs(this.driving?.speed ?? 0),
        setAction: (a) => (this.player.action = a),
        hud: this.hud,
        openBoard: (title, list) => this.journal.openBoard(title, list),
      },
      this.interactions,
    );
    this.secrets = new Secrets(this.scene, this.world, this.progress, (local, out) => {
      const ship = this.vehicles.find((v): v is ShipVehicle => v instanceof ShipVehicle);
      return ship ? ship.localToWorld(local, out) : null;
    });
    this.secrets.onStar = (n, total) => this.hud.toast(`Goldstern gefunden! ${n} / ${total}`);
    this.secrets.onDiscovery = (d) => this.hud.toast(`Geheimer Ort entdeckt: ${d.name}!`);
    this.journal = new Journal(this.container.querySelector('.hud') ?? this.container, this.tasks, this.progress);
    this.journal.onTarget = (t) => {
      if (!t) return this.hud.setWaypoint(null);
      this.hud.setWaypoint(this.tasks.startPosition(t));
      this.hud.toast(`Ziel gesetzt: ${this.tasks.startName(t)}`);
    };
    // Erfolge nach jeder Änderung am Spielstand prüfen
    this.progress.onChange(() => {
      if (this.checkingAchievements) return;
      this.checkingAchievements = true;
      try {
        for (const a of checkAchievements(this.progress, this.tasks.tasks)) this.hud.toast(`Erfolg: ${a.name}!${a.coins ? ` +${a.coins} Münzen` : ''}`);
        for (const u of checkUnlocks(this.progress, DISCOVERIES.length)) this.hud.toast(`Freigeschaltet: ${u.name}!`);
      } finally {
        this.checkingAchievements = false;
      }
    });
    this.hud.setCoins(this.progress.coins);

    this.hud.setDevNotice(this.assets.missing);
    onProgress(1, 'Fertig!');
  }

  private get ctx(): VehicleContext {
    return { physics: this.physics, world: this.world };
  }

  private async spawnVehicles(def: WorldDefinition): Promise<void> {
    // Fahrzeuge auf Inseln
    for (const p of def.islands) {
      const island = this.world.island(p.island);
      for (const s of island.def.vehicles) {
        const pos = island.toWorld(s.position);
        const quat = yawQuat(s.heading).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), island.headingRad));
        await this.addVehicle(s.vehicle, pos, quat, () => ({ position: pos.clone().setY(pos.y + 1), quaternion: quat.clone() }));
      }
    }
    // Große Schiffe + Fahrzeuge an Deck
    for (const s of def.ships) {
      const pos = new THREE.Vector3(...s.position);
      const ship = (await this.addVehicle(s.vehicle, pos, yawQuat(s.heading), null)) as ShipVehicle;
      ship.root.updateMatrixWorld();
      for (const lz of ship.def.landingZones) this.world.registerLandingZone(lz, ship.def.name, () => ship.root.matrixWorld);
      // Leiter am Heck: hoch und runter
      this.interactions.add({ label: 'Leiter hochklettern', position: ship.boardLower, radius: 3.2, enabled: () => !this.driving, onInteract: () => this.player.teleport(ship.boardUpper, ship.yaw + Math.PI) });
      this.interactions.add({ label: 'Leiter runterklettern', position: ship.boardUpper, radius: 2.6, enabled: () => !this.driving, onInteract: () => this.player.teleport(ship.boardLower, ship.yaw + Math.PI) });
      for (const d of s.deckVehicles ?? []) {
        const local: Vec3 = [d.position[0], ship.def.deckHeight + d.position[1], d.position[2]];
        const at = () => ({ position: ship.localToWorld(local).setY(ship.position.y + ship.def.deckHeight + 0.2), quaternion: yawQuat(d.heading).premultiply(ship.root.quaternion) });
        const first = at();
        await this.addVehicle(d.vehicle, first.position, first.quaternion, at);
      }
    }
    for (const s of def.vehicles) {
      const pos = new THREE.Vector3(...s.position);
      const quat = yawQuat(s.heading);
      await this.addVehicle(s.vehicle, pos, quat, () => ({ position: pos.clone(), quaternion: quat.clone() }));
    }
  }

  private async addVehicle(
    id: string,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    respawn: Vehicle['respawn'],
  ): Promise<Vehicle> {
    const v = await createVehicle(id, this.ctx, this.scene, this.assets, pos, quat);
    v.respawn = respawn;
    this.vehicles.push(v);
    this.interactions.add({
      label: v instanceof ShipVehicle ? `${v.def.name} steuern` : `Einsteigen: ${v.def.name}`,
      position: v.interactPoint,
      radius: v.interactRadius,
      enabled: () => !this.driving,
      blockedReason: () => (this.progress.hasLicense(v.def.license) ? null : 'Dafür brauchst du erst den Führerschein.'),
      onInteract: () => this.enterVehicle(v),
    });
    return v;
  }

  private enterVehicle(v: Vehicle): void {
    if (v.isUpsideDown) v.flipUpright();
    this.driving = v;
    v.occupied = true;
    v.body.setEnabled(true);
    this.player.setActive(false);
    this.cam.setTarget(v);
    this.hud.toast(v instanceof ShipVehicle ? 'Du steuerst den Flugzeugträger!' : `${v.def.name} – los geht's!`);
  }

  private exitVehicle(): void {
    const v = this.driving;
    if (!v) return;
    const reason = v.canExit();
    if (reason) {
      this.hud.toast(reason);
      return;
    }
    const out = v.exitPoint();
    if (!(v instanceof ShipVehicle)) out.y = Math.max(v.position.y, out.y);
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

    this.handleInteraction(dt);

    // Fahrzeuge an Land einfrieren, solange die Insel darunter nicht geladen ist
    for (const v of this.vehicles) {
      if (v === this.driving || !v.needsGround) continue;
      const ready = this.world.isGroundReady(v.position);
      if (v.body.isEnabled() !== ready) v.body.setEnabled(ready);
    }

    // Physik mit fester Schrittweite
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= Physics.STEP && steps < 5) {
      this.player.fixedUpdate(Physics.STEP);
      for (const v of this.vehicles) if (v.body.isEnabled()) v.fixedUpdate(Physics.STEP, v === this.driving ? this.input : null);
      this.physics.step();
      this.accumulator -= Physics.STEP;
      steps++;
    }
    if (steps === 5) this.accumulator = 0;

    this.player.update(dt);
    for (const v of this.vehicles) v.update(dt);
    this.checkVehicleSafety(dt);
    this.checkWorldBounds(dt);
    this.checkLanding(dt);

    if (this.player.respawnRequested) {
      this.player.respawnRequested = false;
      const start = this.world.island(this.world.def.startIsland);
      this.player.teleport(start.toWorld(start.def.playerSpawn?.position ?? [0, 2, 0]));
      this.hud.toast('Zurück an Land!');
    }

    const focus = this.driving ? this.driving.position : this.player.position;
    this.world.updateStreaming(dt, [focus]);
    this.world.update(dt, focus, this.camera.position);
    this.tasks.update(dt);
    this.secrets.update(dt, focus, this.driving ? 4 : 2.4);
    this.cam.update(dt);
    this.env.follow(focus);
    this.env.update(dt);
    this.hud.update(dt, this.camera);
    this.updateMap(dt, focus);

    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  private handleInteraction(dt: number): void {
    document.body.classList.toggle('is-driving', !!this.driving);
    if (this.driving || this.journal.isOpen) this.releaseHold();
    if (this.journal.isOpen) {
      this.hud.setPrompt(null);
      return;
    }
    if (this.driving) {
      const v = this.driving;
      const ship = v instanceof ShipVehicle ? v : null;
      this.hud.setPrompt(ship?.blockedReason ?? (v.isUpsideDown ? 'Aufrichten' : 'Aussteigen'), !!ship?.blockedReason);
      this.touch.setScheme(v.controls());
      if (this.input.wasPressed('interact')) {
        if (v.isUpsideDown) v.flipUpright();
        else this.exitVehicle();
      }
      return;
    }
    const near = this.interactions.nearest(this.player.position);
    const blocked = near?.blockedReason?.() ?? null;
    if (this.holding && this.holding !== near) this.releaseHold();
    let prompt = near ? (blocked ?? near.label) : null;
    if (near?.holdSeconds && !blocked) {
      // Halten-Interaktion: E / Touch-Knopf gedrückt halten
      if (this.input.isHeld('interact')) {
        if (!this.holding) {
          this.holding = near;
          this.holdTime = 0;
          near.onHold?.(true);
        }
        this.holdTime += dt;
        const f = Math.min(1, this.holdTime / near.holdSeconds);
        near.onHoldProgress?.(f);
        prompt = `${near.label} … ${Math.round(f * 100)} %`;
        if (f >= 1) {
          this.releaseHold();
          near.onInteract();
        }
      } else {
        this.releaseHold();
        prompt = `${near.label} (halten)`;
      }
    }
    this.hud.setPrompt(prompt, !!blocked);
    const scheme: TouchButton[] = [
      { action: 'jump', label: this.player.swimming ? 'Hoch' : '⤒', primary: true },
      { action: 'sprint', label: '»' },
    ];
    if (near) scheme.push({ action: 'interact', label: near.holdSeconds ? 'Halten' : 'E' });
    this.touch.setScheme(scheme);
    if (near && !near.holdSeconds && !blocked && this.input.wasPressed('interact')) near.onInteract();
  }

  private releaseHold(): void {
    if (!this.holding) return;
    this.holding.onHold?.(false);
    this.holding.onHoldProgress?.(0);
    this.holding = null;
    this.holdTime = 0;
  }

  /** Versunkene oder abgestürzte Fahrzeuge zurücksetzen */
  private checkVehicleSafety(dt: number): void {
    for (const v of this.vehicles) {
      if (v.sinkDepth === null || !v.body.isEnabled()) continue;
      const p = v.position;
      const under = this.world.waves.heightAt(p.x, p.z) - p.y > v.sinkDepth || p.y < this.world.def.seabed + 1;
      const t = under ? (this.sunk.get(v) ?? 0) + dt : 0;
      this.sunk.set(v, t);
      if (t > 1.8) {
        this.sunk.set(v, 0);
        v.resetToSpawn();
        if (v === this.driving) this.hud.toast(`Blubb! ${v.def.name} ist zurück am Startpunkt.`);
      }
    }
  }

  /** Weltgrenze: sanft zurückschieben */
  private checkWorldBounds(dt: number): void {
    this.boundsToast -= dt;
    const target = this.driving ?? null;
    const p = target ? target.position : this.player.position;
    const over = this.world.outside(p, this.back);
    if (over <= 0) return;
    if (this.boundsToast <= 0) {
      this.hud.toast('Hier ist das Ende der Welt – dreh um!');
      this.boundsToast = 4;
    }
    if (target && !(target instanceof ShipVehicle)) {
      const m = target.body.mass();
      target.body.applyImpulse({ x: this.back.x * m * 12 * dt, y: 0, z: this.back.z * m * 12 * dt }, true);
    } else if (!target) {
      this.player.teleport(this.tmp.copy(p).addScaledVector(this.back, 2));
    }
  }

  /** Erkennt saubere Landungen auf Landeplätzen (Heli) */
  private checkLanding(dt: number): void {
    const heli = this.driving instanceof HelicopterVehicle ? this.driving : null;
    if (!heli) return;
    if (!heli.grounded) {
      this.airTimer += dt;
      if (this.airTimer > 1) this.lastLanding = null;
      return;
    }
    this.airTimer = 0;
    if (heli.relativeSpeed() > 1.5 || heli.isUpsideDown) return;
    for (const v of this.vehicles) v.root.updateMatrixWorld();
    const zone = this.world.landingZoneAt(heli.position, 'helicopter');
    if (!zone) return;
    const key = `${zone.ownerName}:${zone.def.id}`;
    if (key === this.lastLanding) return;
    this.lastLanding = key;
    const flag = `landed.${key}`;
    this.tasks.notifyLanding(key);
    if (!this.progress.flag(flag)) {
      this.progress.setFlag(flag);
      this.progress.addCoins(15);
      this.hud.toast(`Saubere Landung: ${zone.def.name}! +15 Münzen`);
    } else this.hud.toast(`Gelandet: ${zone.def.name}`);
  }

  private updateMap(dt: number, focus: THREE.Vector3): void {
    const markers: MapMarker[] = [];
    for (const v of this.vehicles) {
      if (v === this.driving) continue;
      const kind = v instanceof ShipVehicle ? 'ship' : v.def.kind === 'boat' ? 'boat' : v.def.kind === 'helicopter' ? 'heli' : 'vehicle';
      markers.push({ x: v.position.x, z: v.position.z, kind });
    }
    if (!this.tasks.isRunning) for (const b of this.tasks.boards) markers.push({ x: b.x, z: b.z, kind: 'board' });
    for (const t of this.tasks.mapTargets()) markers.push({ x: t.x, z: t.z, kind: 'target' });
    // Schatzkarte: übrige Goldsterne (Positionen ändern sich nur auf dem Träger)
    if (this.progress.hasUnlock('map.stars')) {
      for (const s of this.secrets.missingStars()) {
        const p = this.secrets.position(s.spot, this.tmp);
        if (p) markers.push({ x: p.x, z: p.z, kind: 'star' });
      }
    }
    const wp = this.hud.waypointPosition;
    if (wp) markers.push({ x: wp.x, z: wp.z, kind: 'target' });
    const fwd = this.cam.groundForward(this.tmp);
    const heading = Math.atan2(fwd.x, fwd.z);
    this.minimap.update(dt, focus, heading, this.driving?.speed ?? 0, markers);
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
