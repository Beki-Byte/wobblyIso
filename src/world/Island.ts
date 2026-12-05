import * as THREE from 'three';
import { AssetManager, type LoadedModel } from '../assets/AssetManager';
import { mergeStatic } from '../assets/StaticBatch';
import { Groups, groups, RAPIER, type Physics } from '../core/Physics';
import type { IslandDefinition, PropCollider } from './islands/IslandDefinition';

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
  /** Kollisionsformen der Props (einmal berechnet, bei jedem Laden wiederverwendet) */
  private propColliders: RAPIER.ColliderDesc[] = [];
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
      await this.buildProps(assets);
    }
    // Kollision: bevorzugt COL_-Meshes, sonst sichtbare Geometrie
    let hasCol = false;
    this.full.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && AssetManager.isColliderNode(o)) hasCol = true;
    });
    this.body = physics.addStaticTrimesh(this.full, (m) => {
      let o: THREE.Object3D | null = m;
      while (o && o !== this.full) {
        if (o.userData.collider) return false; // Props haben eigene Kollision
        o = o.parent;
      }
      return hasCol ? AssetManager.isColliderNode(m) : true;
    });
    for (const desc of this.propColliders) physics.world.createCollider(desc, this.body);
    this.full.visible = true;
    this.proxy.visible = false;
    this.state = 'loaded';
  }

  /**
   * Props laden, Kollisionsformen ableiten, dann alles zu wenigen Meshes zusammenfassen.
   * Die Kollision wird VOR dem Zusammenfassen aus den Einzelmodellen berechnet.
   */
  private async buildProps(assets: AssetManager): Promise<void> {
    const props = this.def.props ?? [];
    if (!props.length) return;
    const group = new THREE.Group();
    group.name = 'props';
    this.full.add(group);
    const models = await Promise.all(props.map((p) => assets.get(p.asset)));
    props.forEach((p, i) => {
      const s = models[i].scene;
      s.position.set(...p.position);
      s.rotation.y = THREE.MathUtils.degToRad(p.heading ?? 0);
      if (p.scale) s.scale.setScalar(p.scale);
      group.add(s);
    });
    this.root.updateWorldMatrix(true, true);
    props.forEach((p, i) => this.propColliders.push(...colliderFor(models[i].scene, p.collider ?? 'mesh')));
    const batch = mergeStatic(group);
    batch.userData.collider = 'none';
    this.full.remove(group);
    this.full.add(batch);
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

const WORLD_GROUPS = groups(Groups.WORLD, 0xffff);

/** Kollisionsformen eines platzierten Props in Weltkoordinaten (die Insel bewegt sich nie). */
function colliderFor(obj: THREE.Object3D, kind: PropCollider): RAPIER.ColliderDesc[] {
  if (kind === 'none') return [];
  const out: RAPIER.ColliderDesc[] = [];
  const v = new THREE.Vector3();
  if (kind === 'mesh') {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.getAttribute('position');
      const verts = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        verts.set([v.x, v.y, v.z], i * 3);
      }
      const idx = m.geometry.index ? new Uint32Array(m.geometry.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
      out.push(RAPIER.ColliderDesc.trimesh(verts, idx).setCollisionGroups(WORLD_GROUPS).setFriction(0.9));
    });
    return out;
  }
  // Begrenzungsquader im eigenen (gedrehten) Koordinatensystem des Props
  const inv = obj.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const m4 = new THREE.Matrix4();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!.clone().applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld)));
  });
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  obj.matrixWorld.decompose(pos, quat, scl);
  const size = box.getSize(new THREE.Vector3()).multiply(scl);
  const center = box.getCenter(new THREE.Vector3()).applyMatrix4(obj.matrixWorld);
  if (kind === 'box') {
    out.push(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(center.x, center.y, center.z).setRotation(quat).setCollisionGroups(WORLD_GROUPS).setFriction(0.9),
    );
  } else {
    // Stamm: dünner Zylinder am Pivot (Stammfuß) bis etwa 60 % der Höhe
    const r = Math.max(0.25, Math.min(size.x, size.z) * 0.07);
    const h = size.y * 0.6;
    out.push(RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(pos.x, pos.y + h / 2, pos.z).setCollisionGroups(WORLD_GROUPS).setFriction(0.9));
  }
  return out;
}

export type { LoadedModel };
