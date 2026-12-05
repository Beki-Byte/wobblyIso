import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export { RAPIER };

/** Kollisionsgruppen (16 Bit Mitgliedschaft << 16 | 16 Bit Filter). */
export const Groups = {
  WORLD: 0x0001,
  PLAYER: 0x0002,
  VEHICLE: 0x0004,
  PROP: 0x0008,
  SENSOR: 0x0010,
} as const;

export function groups(membership: number, filter: number): number {
  return (membership << 16) | filter;
}

/**
 * Dünne Hülle um die Rapier-Welt: feste Schrittweite, Hilfsfunktionen
 * für Trimesh-Kollider aus Three.js-Meshes und Raycasts.
 */
export class Physics {
  readonly world: RAPIER.World;
  static readonly STEP = 1 / 60;

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -24, z: 0 });
    this.world.timestep = Physics.STEP;
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  step(): void {
    this.world.step();
  }

  /** Erzeugt statische Trimesh-Kollider aus allen Meshes eines Objekts (Weltkoordinaten). */
  addStaticTrimesh(root: THREE.Object3D, filter?: (m: THREE.Mesh) => boolean): RAPIER.RigidBody {
    root.updateWorldMatrix(true, true);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const v = new THREE.Vector3();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (filter && !filter(mesh))) return;
      const geo = mesh.geometry;
      const pos = geo.getAttribute('position');
      if (!pos) return;
      const vertices = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        vertices.set([v.x, v.y, v.z], i * 3);
      }
      let indices: Uint32Array;
      if (geo.index) indices = new Uint32Array(geo.index.array);
      else indices = Uint32Array.from({ length: pos.count }, (_, i) => i);
      const desc = RAPIER.ColliderDesc.trimesh(vertices, indices)
        .setCollisionGroups(groups(Groups.WORLD, 0xffff))
        .setFriction(0.9);
      this.world.createCollider(desc, body);
    });
    return body;
  }

  /**
   * Glatte, zusammenhängende Fahrfläche (z. B. Brückenfahrbahn). Mit FIX_INTERNAL_EDGES bleiben
   * Fahrzeuge nicht an den Kanten zwischen Dreiecken hängen.
   */
  addStaticSurface(vertices: Float32Array, indices: Uint32Array): RAPIER.RigidBody {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const desc = RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setCollisionGroups(groups(Groups.WORLD, 0xffff))
      .setFriction(0.9);
    this.world.createCollider(desc, body);
    return body;
  }

  /** Raycast gegen die Welt; liefert Distanz oder null. */
  raycast(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    filterGroups?: number,
    exclude?: RAPIER.RigidBody,
  ): number | null {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRay(ray, maxDist, true, undefined, filterGroups, undefined, exclude);
    return hit ? hit.timeOfImpact : null;
  }
}

export const toThree = (v: { x: number; y: number; z: number }, out = new THREE.Vector3()) =>
  out.set(v.x, v.y, v.z);
export const toThreeQuat = (q: { x: number; y: number; z: number; w: number }, out = new THREE.Quaternion()) =>
  out.set(q.x, q.y, q.z, q.w);
