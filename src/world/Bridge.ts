import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { Physics } from '../core/Physics';
import { GB, gbMesh } from './islands/graybox';
import type { BridgeDefinition } from './WorldDefinition';

/**
 * Befahrbare Brücke zwischen zwei Inseln.
 * Ohne Modell wird eine Graubox-Bogenbrücke aus Segmenten gebaut (mit Geländer und Pfeilern),
 * deren Bogen hoch genug ist, dass Boote darunter durchfahren können.
 * Brücken haben immer Kollision (sie sind klein) – sie werden nicht nachgeladen.
 */
export class Bridge {
  readonly root = new THREE.Group();

  constructor(readonly def: BridgeDefinition) {
    this.root.name = `bridge:${def.id}`;
  }

  async build(scene: THREE.Scene, assets: AssetManager, physics: Physics): Promise<void> {
    scene.add(this.root);
    const from = new THREE.Vector3(...this.def.from);
    const to = new THREE.Vector3(...this.def.to);
    if (this.def.asset && assets.has(this.def.asset)) {
      const m = await assets.get(this.def.asset);
      this.root.add(m.scene);
    } else {
      this.buildGraybox(from, to);
    }
    physics.addStaticTrimesh(this.root);
  }

  /**
   * Höhe der Fahrbahn bei t (0..1). Der Bogen beginnt und endet waagerecht (Kosinus-Profil),
   * sonst setzen tiefe Autos am Übergang mit der Front auf.
   */
  private heightAt(from: THREE.Vector3, to: THREE.Vector3, t: number): number {
    const flat = THREE.MathUtils.smoothstep(t, 0, 1);
    return THREE.MathUtils.lerp(from.y, to.y, flat) + ((1 - Math.cos(2 * Math.PI * t)) / 2) * this.def.archHeight;
  }

  private buildGraybox(from: THREE.Vector3, to: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(to, from).setY(0);
    const len = dir.length();
    dir.normalize();
    const yaw = Math.atan2(dir.x, dir.z);
    const segs = Math.max(8, Math.round(len / 4));
    const w = this.def.width;
    const g = new THREE.Group();
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const y0 = this.heightAt(from, to, t0);
      const y1 = this.heightAt(from, to, t1);
      const segLen = Math.hypot(len / segs, y1 - y0);
      const pitch = Math.atan2(y1 - y0, len / segs);
      const mid = from.clone().addScaledVector(dir, len * (t0 + t1) * 0.5);
      // leichte Überlappung, damit keine Stufen entstehen
      const deck = gbMesh(g, new THREE.BoxGeometry(w, 0.6, segLen + 0.25), [mid.x, (y0 + y1) / 2 - 0.3, mid.z], GB.block, 2);
      deck.rotation.set(-pitch, yaw, 0, 'YXZ');
      for (const side of [-1, 1]) {
        const rail = gbMesh(g, new THREE.BoxGeometry(0.3, 1.0, segLen + 0.25), [0, 0, 0], GB.dark, 1);
        const off = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(side * (w / 2 - 0.15));
        rail.position.set(mid.x + off.x, (y0 + y1) / 2 + 0.5, mid.z + off.z);
        rail.rotation.set(-pitch, yaw, 0, 'YXZ');
      }
    }
    // Pfeiler an den Vierteln (Mitte bleibt frei für Boote)
    for (const t of [0.18, 0.82]) {
      const p = from.clone().addScaledVector(dir, len * t);
      const h = this.heightAt(from, to, t) + 14;
      gbMesh(g, new THREE.BoxGeometry(w * 0.7, h, 2.5), [p.x, this.heightAt(from, to, t) - 0.6 - h / 2, p.z], GB.dark, 2).rotation.y = yaw;
    }
    this.root.add(g);
  }
}
