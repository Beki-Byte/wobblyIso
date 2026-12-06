import * as THREE from 'three';
import type { EffectKind } from './types';

/**
 * Kleine Partikel-Effekte für Aufgaben (Feuer, Rauch, Funkeln, Wasserstrahl).
 * Je Effekt ein einziges THREE.Points mit wenigen Partikeln → 1 Zeichenaufruf, handytauglich.
 * Gameplay-Hinweise, keine Weltgrafik: verschwinden, sobald die Aufgabe vorbei ist.
 */
let dotTexture: THREE.Texture | null = null;
function dot(): THREE.Texture {
  if (dotTexture) return dotTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  dotTexture = new THREE.CanvasTexture(c);
  dotTexture.colorSpace = THREE.SRGBColorSpace;
  return dotTexture;
}

interface Spec {
  count: number;
  size: number;
  life: number;
  rise: number;
  spread: number;
  colors: [string, string];
  blending: THREE.Blending;
  opacity: number;
}

const SPECS: Record<EffectKind | 'water', Spec> = {
  fire: { count: 46, size: 2.2, life: 1.1, rise: 3.2, spread: 2.2, colors: ['#ffd23a', '#ff4d1a'], blending: THREE.AdditiveBlending, opacity: 0.9 },
  smoke: { count: 26, size: 3.2, life: 2.6, rise: 2.4, spread: 1.2, colors: ['#9a9aa0', '#55565c'], blending: THREE.NormalBlending, opacity: 0.55 },
  sparkle: { count: 18, size: 0.7, life: 1.4, rise: 1.6, spread: 0.9, colors: ['#fff6b0', '#ffd84a'], blending: THREE.AdditiveBlending, opacity: 1 },
  water: { count: 40, size: 0.9, life: 0.7, rise: 0, spread: 0.5, colors: ['#e8f6ff', '#5fb4ff'], blending: THREE.NormalBlending, opacity: 0.85 },
};

export class Effect {
  readonly points: THREE.Points;
  private readonly spec: Spec;
  private readonly age: Float32Array;
  private readonly seed: Float32Array;
  private readonly pos: Float32Array;
  /** 0 … 1 – z. B. Feuer wird beim Löschen kleiner */
  strength = 1;
  /** nur Wasser: Zielpunkt des Strahls relativ zum Ursprung */
  readonly aim = new THREE.Vector3();

  constructor(readonly kind: EffectKind | 'water') {
    this.spec = SPECS[kind];
    const n = this.spec.count;
    this.age = new Float32Array(n);
    this.seed = new Float32Array(n * 3);
    this.pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const a = new THREE.Color(this.spec.colors[0]);
    const b = new THREE.Color(this.spec.colors[1]);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.age[i] = Math.random() * this.spec.life;
      this.seed[i * 3] = Math.random() * 2 - 1;
      this.seed[i * 3 + 1] = Math.random();
      this.seed[i * 3 + 2] = Math.random() * 2 - 1;
      c.copy(a).lerp(b, Math.random());
      col.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: this.spec.size,
      map: dot(),
      vertexColors: true,
      transparent: true,
      opacity: this.spec.opacity,
      depthWrite: false,
      blending: this.spec.blending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.update(0);
  }

  update(dt: number): void {
    const s = this.spec;
    const n = s.count;
    const live = Math.ceil(n * Math.max(0, Math.min(1, this.strength)));
    for (let i = 0; i < n; i++) {
      this.age[i] += dt;
      if (this.age[i] > s.life) this.age[i] -= s.life;
      const t = this.age[i] / s.life;
      const k = i * 3;
      if (i >= live) {
        this.pos[k + 1] = -9999;
        continue;
      }
      if (this.kind === 'water') {
        // Bogen vom Ursprung zum Ziel
        this.pos[k] = this.aim.x * t + this.seed[k] * s.spread * t;
        this.pos[k + 1] = this.aim.y * t + Math.sin(t * Math.PI) * 1.6;
        this.pos[k + 2] = this.aim.z * t + this.seed[k + 2] * s.spread * t;
      } else {
        const widen = this.kind === 'fire' ? 1 - t * 0.7 : 0.4 + t;
        this.pos[k] = this.seed[k] * s.spread * widen * this.strength;
        this.pos[k + 1] = t * s.rise * (0.6 + this.seed[k + 1] * 0.6) * (0.5 + this.strength * 0.5);
        this.pos[k + 2] = this.seed[k + 2] * s.spread * widen * this.strength;
      }
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

/** Leuchtsäule als Zielmarkierung (wie bisher bei den Jobs), in Gelb oder einer anderen Farbe */
export function beam(color: string, radius = 2.2, height = 14): { group: THREE.Group; material: THREE.MeshBasicMaterial } {
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const group = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 24, 1, true), material);
  b.position.y = height / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.9, radius * 1.1, 40), material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(b, ring);
  return { group, material };
}

/** Durchfahr-Ring für Zeitfahrten (senkrecht stehend) */
export function checkpointRing(color: string, radius = 4): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.35, 8, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  return m;
}
