import * as THREE from 'three';
import { AssetManager, type LoadedModel } from '../assets/AssetManager';
import { instanceStatic, mergeStatic } from '../assets/StaticBatch';
import { Groups, groups, RAPIER, type Physics } from '../core/Physics';
import type { IslandDefinition, PropCollider, PropPlacement } from './islands/IslandDefinition';
import { buildTerrain, buildTerrainProxy } from './terrain/TerrainBuilder';
import { TerrainModel } from './terrain/TerrainModel';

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
  /** Datengetriebene Landschaft (falls die Insel eine hat) */
  readonly terrain: TerrainModel | null;
  private heightfield: { desc: RAPIER.ColliderDesc; center: THREE.Vector3 } | null = null;
  private readonly inv = new THREE.Matrix4();
  private readonly tmpL = new THREE.Vector3();

  constructor(
    readonly def: IslandDefinition,
    readonly center: THREE.Vector3,
    headingDeg = 0,
  ) {
    this.root.name = `island:${def.id}`;
    this.root.position.copy(center);
    this.root.rotation.y = THREE.MathUtils.degToRad(headingDeg);
    this.root.add(this.full, this.proxy);
    this.root.updateMatrixWorld();
    this.inv.copy(this.root.matrixWorld).invert();
    this.terrain = def.terrain ? new TerrainModel(def.terrain) : null;
  }

  /**
   * Lokale Insel-Koordinate → Welt. Bei Inseln mit Landschaft ist y die Höhe über dem Boden,
   * auf dem Wasser die Höhe über dem Meeresspiegel (Boote, Anleger).
   */
  toWorld(local: [number, number, number], out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld();
    const y = this.terrain ? Math.max(0, this.terrain.height(local[0], local[2])) + local[1] : local[1];
    return out.set(local[0], y, local[2]).applyMatrix4(this.root.matrixWorld);
  }

  /** Welt → lokale Insel-Koordinate */
  toLocal(p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(p).applyMatrix4(this.inv);
  }

  /** Größe für Karte und Wellenberuhigung */
  get extent(): number {
    return this.terrain ? this.terrain.extent : this.def.radius;
  }

  /** Küstenlinie in Weltkoordinaten (für die Minikarte) */
  outlineWorld(step = 3): [number, number][] {
    if (!this.terrain) return [];
    const v = new THREE.Vector3();
    const out: [number, number][] = [];
    for (let i = 0; i < this.terrain.coast.length; i += step) {
      const [x, z] = this.terrain.coast[i];
      v.set(x, 0, z).applyMatrix4(this.root.matrixWorld);
      out.push([v.x, v.z]);
    }
    return out;
  }

  /** Straßen in Weltkoordinaten (für die Minikarte) */
  roadsWorld(): { width: number; pts: [number, number][]; loop: boolean; path: boolean }[] {
    if (!this.terrain) return [];
    const v = new THREE.Vector3();
    return this.terrain.roads.map((r) => ({
      width: r.width + r.sidewalk * 2,
      loop: r.def.loop ?? false,
      path: r.def.kind === 'path',
      pts: r.pts.filter((_, i) => i % 3 === 0 || i === r.pts.length - 1).map((p) => {
        v.set(p.x, 0, p.z).applyMatrix4(this.root.matrixWorld);
        return [v.x, v.z] as [number, number];
      }),
    }));
  }

  get headingRad(): number {
    return this.root.rotation.y;
  }

  /** Entfernung eines Punktes zum Inselrand (negativ = auf der Insel) */
  edgeDistance(p: THREE.Vector3): number {
    if (this.terrain) {
      const l = this.toLocal(p, this.tmpL);
      // weit draußen genügt eine grobe Schätzung (spart Rechenzeit)
      const far = Math.hypot(l.x - (this.terrain.minX + this.terrain.maxX) / 2, l.z - (this.terrain.minZ + this.terrain.maxZ) / 2) - this.terrain.extent - this.terrain.def.margin;
      if (far > 150) return far;
      return -this.terrain.coastDistance(l.x, l.z);
    }
    return Math.hypot(p.x - this.center.x, p.z - this.center.z) - this.def.radius;
  }

  async ensureProxy(assets: AssetManager): Promise<void> {
    if (this.proxyLoaded) return;
    this.proxyLoaded = true;
    if (this.def.proxyAsset && assets.has(this.def.proxyAsset)) {
      const m = await assets.get(this.def.proxyAsset);
      this.proxy.add(m.scene);
    } else if (this.terrain) {
      this.proxy.add(buildTerrainProxy(this.terrain));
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
      if (this.terrain && !assets.has(this.def.terrainAsset)) {
        // Landschaft aus den Inseldaten erzeugen
        const built = await buildTerrain(this.terrain);
        this.full.add(built.group, built.roads);
        this.heightfield = built.heightfield;
        await this.buildProps(assets);
      } else {
        await this.buildClassic(assets);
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
        if (o.userData.collider) return false; // Props haben eigene Kollision
        o = o.parent;
      }
      return hasCol ? AssetManager.isColliderNode(m) : true;
    });
    for (const desc of this.propColliders) physics.world.createCollider(desc, this.body);
    if (this.heightfield) {
      const c = this.heightfield.center.clone().applyMatrix4(this.root.matrixWorld);
      physics.world.createCollider(this.heightfield.desc.setTranslation(c.x, c.y, c.z).setRotation(this.root.quaternion), this.body);
    }
    this.full.visible = true;
    this.proxy.visible = false;
    this.state = 'loaded';
  }

  /**
   * Props laden, Kollisionsformen ableiten, dann alles zu wenigen Meshes zusammenfassen.
   * Die Kollision wird VOR dem Zusammenfassen aus den Einzelmodellen berechnet.
   */
  /** Bisheriger Weg: GLB-Gelände oder Graubox-Testgelände */
  private async buildClassic(assets: AssetManager): Promise<void> {
    const terrain = await assets.get(this.def.terrainAsset);
    if (terrain.isPlaceholder && this.def.buildGraybox) {
      this.def.buildGraybox(this.full);
      this.isPlaceholder = true;
    } else {
      this.full.add(terrain.scene);
    }
    await this.buildProps(assets);
  }

  /** Props der Insel (bei Landschaft aus Daten erzeugt, y = Höhe über dem Boden) */
  propList(): PropPlacement[] {
    const p = this.def.props;
    if (!p) return [];
    if (typeof p === 'function') return this.terrain ? p(this.terrain) : [];
    return p;
  }

  private async buildProps(assets: AssetManager): Promise<void> {
    const props = this.propList();
    if (!props.length) return;
    const group = new THREE.Group();
    group.name = 'props';
    this.full.add(group);
    const models = await Promise.all(props.map((p) => assets.get(p.asset)));
    props.forEach((p, i) => {
      const s = models[i].scene;
      s.position.set(...p.position);
      if (this.terrain) s.position.y += this.terrain.height(p.position[0], p.position[2]);
      s.rotation.y = THREE.MathUtils.degToRad(p.heading ?? 0);
      if (p.scale) s.scale.setScalar(p.scale);
      group.add(s);
    });
    this.root.updateWorldMatrix(true, true);
    props.forEach((p, i) => this.propColliders.push(...colliderFor(models[i].scene, p.collider ?? 'mesh')));
    // Nach Größe gestaffelt zusammenfassen: Kleinkram (Blumen, Gras) nur in der Nähe,
    // Straßenmöbel (Laternen, Schilder, Tische, Zäune) auf mittlere Distanz ohne Schatten,
    // Gebäude und Bäume weit sichtbar
    const tiers: { test: RegExp; cell: number; draw: number; shadow: boolean; group: THREE.Group; instanced?: boolean }[] = [
      // echte Blumen und Pilze sind fein modelliert → als Instanzen (wenig Speicher), nur in der Nähe zeichnen
      { test: PLANT, cell: 60, draw: 70, shadow: false, group: new THREE.Group(), instanced: true },
      { test: SMALL, cell: 60, draw: 120, shadow: false, group: new THREE.Group() },
      { test: MID, cell: 80, draw: 220, shadow: false, group: new THREE.Group() },
    ];
    props.forEach((p, i) => tiers.find((t) => t.test.test(p.asset))?.group.add(models[i].scene));
    this.full.remove(group);
    const big = mergeStatic(group, this.terrain ? 80 : Infinity);
    big.userData.collider = 'none';
    big.children.forEach((m) => (m.userData.drawDistance = 430));
    this.full.add(big);
    for (const tier of tiers) {
      if (!tier.group.children.length) continue;
      this.full.add(tier.group);
      const merged = tier.instanced ? instanceStatic(tier.group, tier.cell) : mergeStatic(tier.group, this.terrain ? tier.cell : Infinity);
      this.full.remove(tier.group);
      merged.userData.collider = 'none';
      merged.children.forEach((m) => {
        m.userData.drawDistance = tier.draw;
        (m as THREE.Mesh).castShadow = tier.shadow;
      });
      this.full.add(merged);
    }
    this.cullables = [];
    this.full.traverse((o) => {
      if (o.userData.drawDistance && (o as THREE.Mesh).isMesh) this.cullables.push(o as THREE.Mesh);
    });
  }

  private cullables: THREE.Mesh[] = [];
  private readonly cullTmp = new THREE.Vector3();

  /** Weit entfernte Teile ausblenden (Nebel verdeckt sie ohnehin) – spart auf dem Handy viel */
  updateVisibility(camera: THREE.Vector3): void {
    if (this.state !== 'loaded') return;
    for (const m of this.cullables) {
      const bs = m instanceof THREE.InstancedMesh ? m.boundingSphere! : m.geometry.boundingSphere!;
      this.cullTmp.copy(bs.center).applyMatrix4(this.root.matrixWorld);
      m.visible = this.cullTmp.distanceTo(camera) - bs.radius < m.userData.drawDistance;
    }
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
/** Kleine Deko ohne Kollision, die nur in der Nähe gezeichnet wird */
const PLANT = /plant\.(flower|mushroom)/;
const SMALL = /flower|fern|grass|bush|campfire|mushroom|stump|rock-small|pot-|plant-tall/;
const MID = /prop\.street\.|parasol|awning|fence|statue/;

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
