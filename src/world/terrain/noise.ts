/** Kleine, schnelle 2D-Wertrauschfunktion (reproduzierbar über den Seed). */
export function makeNoise(seed: number): (x: number, z: number) => number {
  const perm = new Uint8Array(512);
  let s = seed >>> 0 || 1;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = (ix: number, iz: number) => perm[(perm[ix & 255] + iz) & 511] / 127.5 - 1;
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = fade(x - ix);
    const fz = fade(z - iz);
    const a = val(ix, iz);
    const b = val(ix + 1, iz);
    const c = val(ix, iz + 1);
    const d = val(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

/** Fraktales Rauschen (mehrere Oktaven), Ergebnis etwa −1 … 1 */
export function fbm(n: (x: number, z: number) => number, x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += n(x * f + o * 17.3, z * f - o * 9.1) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
