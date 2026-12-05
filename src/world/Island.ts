import * as THREE from 'three';
import { AssetManager, type LoadedModel } from '../assets/AssetManager';
import type { Physics, RAPIER } from '../core/Physics';
import type { IslandDefinition } from './islands/IslandDefinition';

export type IslandState = 'unloaded' | 'loading' | 'loaded';

/**
 * Eine platzierte Insel mit Nachlade-Logik:
 *  - "loaded": volles Modell + Kollision
 *  - "unloaded": nur ein vereinfachtes Fernmodell (falls vorhanden), keine Physik
 * Graubox-Gelände wird verwendet, solange das echte Modell fehlt (nur Entwicklung).
 */
export class Island {
  readonly root = new THREE.Group();
  private readonly full = new THREE.Group();
  private readonly proxy = new THREE.Group();
  private body: RAPIER.RigidBody | null = null;
  state: IslandState = 'unloaded';
  isPlaceholder = false;
  private proxyLoaded = false;

  constructor(
    readonly def: IslandDefinition,
    readonly center: THREE.Vector3,
    headingDeg = 0,
  ) {
    this.root.name = `island:${def.id}`;
    this.root.position.copy(center);
    this.root.rotation.y = THREE.MathUtils.degToRad(headingDeg);
    this.root.add(this.full, this.proxy);
  }

  /** Lokale Insel-Koordinate → Welt */
  toWorld(local: [number, number, number], out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld();
    return out.set(...local).applyMatrix4(this.root.matrixWorld);
  }

  get headingRad(): number {
    return this.root.rotation.y;
  }

  /** Entfernung eines Punktes zum Inselrand (negativ = auf der Insel) */
  edgeDistance(p: THREE.Vector3): number {
    return Math.hypot(p.x - this.center.x, p.z - this.center.z) - this.def.radius;
  }

  async ensureProxy(assets: AssetManager): Promise<void> {
    if (this.proxyLoaded) return;
    this.proxyLoaded = true;
    if (this.def.proxyAsset && assets.has(this.def.proxyAsset)) {
      const m = await assets.get(this.def.proxyAsset);
      this.proxy.add(m.scene);
    } else {
      // Ohne Fernmodell: schlichte Silhouette, damit man die Insel am Horizont sieht
      const sil = new THREE.Mesh(
        new THREE.CylinderGeometry(this.def.radius, this.def.radius * 1.15, 16, 24),
        new THREE.MeshStandardMaterial({ color: this.def.mapColor, roughness: 1 }),
      );
      sil.position.y = -6.5;
      this.proxy.add(sil);
    }
    this.proxy.visible = this.state !== 'loaded';
  }

  async load(assets: AssetManager, physics: Physics): Promise<void> {
    if (this.state !== 'unloaded') return;
    this.state = 'loading';
    if (!this.full.children.length) {
      const terrain = await assets.get(this.def.terrainAsset);
      if (terrain.isPlaceholder && this.def.buildGraybox) {
        this.def.buildGraybox(this.full);
        this.isPlaceholder = true;
      } else {
        this.full.add(terrain.scene);
      }
      for (const p of this.def.props ?? []) {
        const model = await assets.get(p.asset);
        model.scene.position.set(...p.position);
        model.scene.rotation.y = THREE.MathUtils.degToRad(p.heading ?? 0);
        if (p.scale) model.scene.scale.setScalar(p.scale);
        model.scene.userData.collider = p.collider ?? 'mesh';
        this.full.add(model.scene);
      }
    }
    // Kollision: bevorzugt COL_-Meshes, sonst sichtbare Geometrie
    let hasCol = false;
    this.full.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && AssetManager.isColliderNode(o)) hasCol = true;
    });
    this.body = physics.addStaticTrimesh(this.full, (m) => {
      let o: THREE.Object3D | null = m;
      while (o && o !== this.full) {
        if (o.userData.collider === 'none') return false;
        o = o.parent;
      }
      return hasCol ? AssetManager.isColliderNode(m) : true;
    });
    this.full.visible = true;
    this.proxy.visible = false;
    this.state = 'loaded';
  }

  unload(physics: Physics): void {
    if (this.state !== 'loaded') return;
    if (this.body) physics.world.removeRigidBody(this.body);
    this.body = null;
    // Modell bleibt im Speicher (schnelles Wiederladen), wird aber nicht gezeichnet
    this.full.visible = false;
    this.proxy.visible = true;
    this.state = 'unloaded';
  }
}

export type { LoadedModel };
