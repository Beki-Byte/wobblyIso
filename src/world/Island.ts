import * as THREE from 'three';
import { AssetManager, type LoadedModel } from '../assets/AssetManager';
import type { Physics } from '../core/Physics';
import type { IslandDefinition } from './islands/IslandDefinition';

/**
 * Lädt eine Insel aus ihrer Definition:
 *  - Gelände-Modell (oder Graubox-Testgelände, solange es fehlt)
 *  - statische Kollision aus den Meshes ("COL_"-Meshes bevorzugt, sonst Sichtgeometrie)
 *  - Props (Gebäude, Riesenrad …) und Wasserfläche
 */
export class Island {
  readonly root = new THREE.Group();
  isPlaceholder = false;

  constructor(readonly def: IslandDefinition) {
    this.root.name = `island:${def.id}`;
  }

  async load(scene: THREE.Scene, assets: AssetManager, physics: Physics): Promise<void> {
    scene.add(this.root);
    const terrain = await assets.get(this.def.terrainAsset);
    if (terrain.isPlaceholder && this.def.buildGraybox) {
      const gray = this.def.buildGraybox(scene);
      scene.remove(gray);
      this.root.add(gray);
      physics.addStaticTrimesh(gray);
      this.isPlaceholder = true;
    } else {
      this.root.add(terrain.scene);
      Island.addColliders(terrain, physics);
    }

    for (const p of this.def.props ?? []) {
      const model = await assets.get(p.asset);
      model.scene.position.set(...p.position);
      model.scene.rotation.y = THREE.MathUtils.degToRad(p.heading ?? 0);
      if (p.scale) model.scene.scale.setScalar(p.scale);
      this.root.add(model.scene);
      if (p.collider !== 'none') Island.addColliders(model, physics);
    }

    if (this.def.waterLevel !== null) this.root.add(Island.createWater(this.def.waterLevel));
  }

  /** Bevorzugt eigene Kollisionsmeshes (COL_*), sonst die sichtbare Geometrie. */
  private static addColliders(model: LoadedModel, physics: Physics): void {
    let hasCol = false;
    model.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && AssetManager.isColliderNode(o)) hasCol = true;
    });
    physics.addStaticTrimesh(model.scene, (m) => (hasCol ? AssetManager.isColliderNode(m) : true));
  }

  private static createWater(level: number): THREE.Mesh {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#2bb3c8',
      roughness: 0.15,
      metalness: 0,
      transmission: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.2,
      transparent: true,
      opacity: 0.88,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(900, 64), mat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = level;
    water.receiveShadow = true;
    water.name = 'water';
    return water;
  }
}
