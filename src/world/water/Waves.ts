/**
 * Eine einzige Wellenfunktion für Grafik (GLSL) UND Physik (TypeScript).
 * So schwimmen Boote exakt auf den sichtbaren Wellen.
 *
 * Summe aus Sinuswellen mit Richtung, Wellenlänge, Höhe und Geschwindigkeit.
 * Nahe der Inseln werden die Wellen flacher (ruhiges Küstenwasser).
 */
export interface WaveComponent {
  dirX: number;
  dirZ: number;
  length: number; // Wellenlänge in Metern
  amp: number; // Amplitude in Metern
  speed: number; // Phasengeschwindigkeit in m/s
}

export const WAVES: WaveComponent[] = [
  { dirX: 0.8, dirZ: 0.6, length: 38, amp: 0.38, speed: 5.2 },
  { dirX: -0.3, dirZ: 0.95, length: 21, amp: 0.2, speed: 3.9 },
  { dirX: 0.95, dirZ: -0.31, length: 11, amp: 0.09, speed: 2.8 },
  { dirX: -0.7, dirZ: -0.7, length: 6.5, amp: 0.045, speed: 2.1 },
];

/** Kreisförmige Ruhezonen (Inseln) – dort werden Wellen gedämpft. */
export interface CalmZone {
  x: number;
  z: number;
  radius: number;
}

export const MAX_CALM_ZONES = 16;

export class WaveField {
  time = 0;
  seaLevel = 0;
  calmZones: CalmZone[] = [];

  update(dt: number): void {
    this.time += dt;
  }

  /** 0 = volle Wellen, 1 = ganz ruhig */
  calmness(x: number, z: number): number {
    let c = 0;
    for (const zone of this.calmZones) {
      const d = Math.hypot(x - zone.x, z - zone.z) - zone.radius;
      // innerhalb und bis 40 m vor der Küste ruhig, danach weicher Übergang bis 160 m
      const k = 1 - smoothstep(40, 160, d);
      if (k > c) c = k;
    }
    return c * 0.75;
  }

  heightAt(x: number, z: number): number {
    const scale = 1 - this.calmness(x, z);
    let h = 0;
    for (const w of WAVES) {
      const k = (Math.PI * 2) / w.length;
      h += w.amp * Math.sin((w.dirX * x + w.dirZ * z) * k + this.time * w.speed * k);
    }
    return this.seaLevel + h * scale;
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Erzeugt den GLSL-Code mit denselben Wellen wie heightAt(). */
export function wavesGLSL(): string {
  const terms = WAVES.map((w) => {
    const k = ((Math.PI * 2) / w.length).toFixed(6);
    const dx = w.dirX.toFixed(4);
    const dz = w.dirZ.toFixed(4);
    const amp = w.amp.toFixed(4);
    const sp = (w.speed * ((Math.PI * 2) / w.length)).toFixed(6);
    return `
      ph = dot(vec2(${dx}, ${dz}), p) * ${k} + uTime * ${sp};
      h += ${amp} * sin(ph);
      d += ${amp} * ${k} * cos(ph) * vec2(${dx}, ${dz});`;
  }).join('');
  return `
    uniform float uTime;
    uniform vec4 uCalm[${MAX_CALM_ZONES}];
    uniform int uCalmCount;
    float calmness(vec2 p) {
      float c = 0.0;
      for (int i = 0; i < ${MAX_CALM_ZONES}; i++) {
        if (i >= uCalmCount) break;
        float d = length(p - uCalm[i].xy) - uCalm[i].z;
        c = max(c, 1.0 - smoothstep(40.0, 160.0, d));
      }
      return c * 0.75;
    }
    // liefert Höhe (x) und Ableitungen dh/dx, dh/dz (yz)
    vec3 waves(vec2 p) {
      float h = 0.0; vec2 d = vec2(0.0); float ph;
      ${terms}
      float s = 1.0 - calmness(p);
      return vec3(h, d) * s;
    }`;
}
