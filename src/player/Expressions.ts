import * as THREE from 'three';

/** Gesichtsausdrücke, die das Spiel auslösen kann. Das Aussehen kommt aus dem Charakter-Modell. */
export type Expression = 'neutral' | 'happy' | 'surprised' | 'scared' | 'dizzy' | 'cheer';

/**
 * Schaltet Gesichtsausdrücke am geladenen Charakter-Modell um.
 * Unterstützt zwei Varianten, je nachdem wie das Modell gebaut ist:
 *
 *  1. Morph Targets mit Namen "face_<ausdruck>" (z. B. face_happy) – werden weich überblendet.
 *  2. Ein Mesh pro Ausdruck mit Namen "Face_<ausdruck>" – nur der aktive ist sichtbar.
 *
 * Das konkrete Design der Gesichter wird separat abgestimmt; hier steckt nur die Technik.
 */
export class ExpressionController {
  private current: Expression = 'neutral';
  private holdTimer = 0;
  private readonly morphMeshes: THREE.Mesh[] = [];
  private readonly faceMeshes = new Map<string, THREE.Object3D>();
  private readonly weights = new Map<string, number>();

  constructor(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.morphTargetDictionary && Object.keys(m.morphTargetDictionary).some((k) => k.startsWith('face_')))
        this.morphMeshes.push(m);
      const match = /^Face_(\w+)$/i.exec(o.name);
      if (match) this.faceMeshes.set(match[1].toLowerCase(), o);
    });
    this.apply(1);
  }

  get expression(): Expression {
    return this.current;
  }

  /** Ausdruck setzen; mit hold > 0 wird er mindestens so lange gehalten. */
  set(e: Expression, hold = 0): void {
    if (this.holdTimer > 0 && hold <= 0) return;
    this.current = e;
    this.holdTimer = hold;
  }

  update(dt: number): void {
    if (this.holdTimer > 0) this.holdTimer -= dt;
    this.apply(Math.min(1, dt * 12));
  }

  private apply(blend: number): void {
    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary!;
      const infl = mesh.morphTargetInfluences!;
      for (const [name, idx] of Object.entries(dict)) {
        if (!name.startsWith('face_')) continue;
        const target = name === `face_${this.current}` ? 1 : 0;
        const w = THREE.MathUtils.lerp(this.weights.get(name) ?? infl[idx], target, blend);
        this.weights.set(name, w);
        infl[idx] = w;
      }
    }
    if (this.faceMeshes.size) {
      const active = this.faceMeshes.has(this.current) ? this.current : 'neutral';
      for (const [name, obj] of this.faceMeshes) obj.visible = name === active;
    }
  }
}
