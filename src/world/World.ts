import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { Groups, groups, RAPIER, type Physics } from '../core/Physics';
import { Bridge } from './Bridge';
import { Island } from './Island';
import type { LandingZoneDef } from './islands/IslandDefinition';
import { ISLANDS } from './islands/registry';
import { Ocean } from './water/Ocean';
import { WaveField } from './water/Waves';
import type { WorldDefinition } from './WorldDefinition';

/** Ein Landeplatz in der Welt. Bei Schiffen bewegt er sich mit (owner liefert die Transformation). */
export interface LandingZone {
  def: LandingZoneDef;
  ownerName: string;
  /** Aktuelle Weltmatrix des Eigentümers (Insel oder Schiff) */
  ownerMatrix: () => THREE.Matrix4;
}

/**
 * Die Spielwelt: Inseln (mit Nachladen), Brücken, Meer, Meeresboden, Weltgrenze, Landeplätze.
 * Fahrzeuge und Schiffe verwaltet das Spiel, sie werden aber über die Welt platziert.
 */
export class World {
  readonly islands: Island[] = [];
  readonly bridges: Bridge[] = [];
  readonly waves = new WaveField();
  readonly ocean: Ocean;
  readonly landingZones: LandingZone[] = [];
  private streamTimer = 0;

  constructor(
    readonly def: WorldDefinition,
    private readonly scene: THREE.Scene,
    private readonly assets: AssetManager,
    private readonly physics: Physics,
  ) {
    this.waves.seaLevel = def.seaLevel;
    for (const p of def.islands) {
      const idef = ISLANDS[p.island];
      if (!idef) throw new Error(`Insel "${p.island}" ist nicht registriert`);
      const island = new Island(idef, new THREE.Vector3(...p.position), p.heading ?? 0);
      this.islands.push(island);
      scene.add(island.root);
      if (island.terrain) {
        // mehrere Kreise entlang der echten Landfläche (größte zuerst)
        for (const c of island.terrain.calmCircles(5)) {
          const w = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(island.root.matrixWorld);
          this.waves.calmZones.push({ x: w.x, z: w.z, radius: c.r });
        }
      } else {
        this.waves.calmZones.push({ x: p.position[0], z: p.position[2], radius: idef.radius });
      }
      for (const lz of idef.landingZones ?? []) {
        island.root.updateMatrixWorld();
        this.landingZones.push({ def: lz, ownerName: idef.name, ownerMatrix: () => island.root.matrixWorld });
      }
    }
    const identity = new THREE.Matrix4();
    for (const lz of def.landingZones) this.landingZones.push({ def: lz, ownerName: def.name, ownerMatrix: () => identity });
    this.ocean = new Ocean(this.waves);
    this.ocean.syncCalmZones();
    scene.add(this.ocean.mesh);
  }

  get half(): number {
    return this.def.size / 2;
  }

  island(id: string): Island {
    const i = this.islands.find((i) => i.def.id === id);
    if (!i) throw new Error(`Insel "${id}" nicht in Welt "${this.def.id}"`);
    return i;
  }

  /** Startinsel + Brücken + Meeresboden laden; andere Inseln zunächst nur als Fernmodell. */
  async init(onProgress?: (text: string) => void): Promise<void> {
    // Meeresboden als Sicherheitsnetz über die ganze Welt
    const floor = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, this.def.seabed - 0.5, 0));
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.half + 200, 0.5, this.half + 200).setCollisionGroups(groups(Groups.WORLD, 0xffff)),
      floor,
    );
    for (const island of this.islands) await island.ensureProxy(this.assets);
    onProgress?.(`${this.island(this.def.startIsland).def.name} wird aufgebaut …`);
    await this.island(this.def.startIsland).load(this.assets, this.physics);
    for (const b of this.def.bridges) {
      const bridge = new Bridge(b);
      await bridge.build(this.scene, this.assets, this.physics);
      this.bridges.push(bridge);
    }
  }

  /** Inseln anhand der Entfernung zu allen relevanten Punkten (Spieler, aktive Fahrzeuge) laden/entladen. */
  updateStreaming(dt: number, focusPoints: THREE.Vector3[]): void {
    this.streamTimer -= dt;
    if (this.streamTimer > 0) return;
    this.streamTimer = 0.4;
    const { loadDistance, unloadDistance } = this.def.streaming;
    for (const island of this.islands) {
      const d = Math.min(...focusPoints.map((p) => island.edgeDistance(p)));
      if (d < loadDistance && island.state === 'unloaded') void island.load(this.assets, this.physics);
      else if (d > unloadDistance && island.state === 'loaded') island.unload(this.physics);
    }
  }

  /** true, wenn unter diesem Punkt (falls Insel) die Kollision geladen ist – sonst Fahrzeuge einfrieren. */
  isGroundReady(p: THREE.Vector3): boolean {
    for (const island of this.islands) {
      if (island.edgeDistance(p) < 30 && island.state !== 'loaded') return false;
    }
    return true;
  }

  /** Welt-ID eines POI ("<insel>.<poi>") → Weltposition */
  poiPosition(id: string, out = new THREE.Vector3()): THREE.Vector3 {
    const [islandId, poiId] = id.split('.');
    const island = this.island(islandId);
    const poi = island.def.pois.find((p) => p.id === poiId);
    if (!poi) throw new Error(`POI "${id}" fehlt`);
    return island.toWorld(poi.position, out);
  }

  poiName(id: string): string {
    const [islandId, poiId] = id.split('.');
    return this.island(islandId).def.pois.find((p) => p.id === poiId)?.name ?? id;
  }

  /** Welche Insel ist an diesem Punkt (oder null = offene See)? */
  islandAt(p: THREE.Vector3): Island | null {
    return this.islands.find((i) => i.edgeDistance(p) < 0) ?? null;
  }

  registerLandingZone(def: LandingZoneDef, ownerName: string, ownerMatrix: () => THREE.Matrix4): void {
    this.landingZones.push({ def, ownerName, ownerMatrix });
  }

  /** Landeplatz an einer Weltposition finden */
  landingZoneAt(p: THREE.Vector3, kind: 'helicopter' | 'plane'): LandingZone | null {
    const inv = new THREE.Matrix4();
    const local = new THREE.Vector3();
    for (const lz of this.landingZones) {
      if (!lz.def.accepts.includes(kind)) continue;
      inv.copy(lz.ownerMatrix()).invert();
      local.copy(p).applyMatrix4(inv).sub(new THREE.Vector3(...lz.def.position));
      const h = THREE.MathUtils.degToRad(lz.def.heading ?? 0);
      const lx = local.x * Math.cos(h) - local.z * Math.sin(h);
      const lzz = local.x * Math.sin(h) + local.z * Math.cos(h);
      if (Math.abs(lx) <= lz.def.halfSize[0] && Math.abs(lzz) <= lz.def.halfSize[1] && Math.abs(local.y) < 4) return lz;
    }
    return null;
  }

  /**
   * Für große Schiffe: Abstand zum nächsten Hindernis (negativ = zu nah).
   * Inseln gelten mit 35 m Sicherheitsabstand (flaches Wasser), Brücken mit 30 m, dazu die Weltgrenze.
   */
  shipObstacleDistance(p: THREE.Vector3): number {
    let d = this.half - 60 - Math.max(Math.abs(p.x), Math.abs(p.z));
    for (const i of this.islands) d = Math.min(d, i.edgeDistance(p) - 35);
    for (const b of this.def.bridges) {
      const ax = b.from[0], az = b.from[2], bx = b.to[0], bz = b.to[2];
      const vx = bx - ax, vz = bz - az;
      const t = THREE.MathUtils.clamp(((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz), 0, 1);
      d = Math.min(d, Math.hypot(p.x - (ax + vx * t), p.z - (az + vz * t)) - 30);
    }
    return d;
  }

  /** Abstand zur Weltgrenze (positiv = außerhalb) und Richtung zurück */
  outside(p: THREE.Vector3, back: THREE.Vector3): number {
    const over = Math.max(Math.abs(p.x), Math.abs(p.z)) - this.half;
    back.set(-p.x, 0, -p.z).normalize();
    return over;
  }

  private cullTimer = 0;

  update(dt: number, focus: THREE.Vector3, camera?: THREE.Vector3): void {
    this.waves.update(dt);
    this.ocean.update(focus);
    this.cullTimer -= dt;
    if (camera && this.cullTimer <= 0) {
      this.cullTimer = 0.25;
      for (const i of this.islands) i.updateVisibility(camera);
    }
  }
}
