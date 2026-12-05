import type { PropCollider, PropPlacement, Vec3 } from './IslandDefinition';

/** Reproduzierbarer Zufall (gleiche Welt bei jedem Start). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Verteilt Props zufällig (aber reproduzierbar) in einem Ring um die Inselmitte.
 * `height(x,z)` liefert die Bodenhöhe; `avoid` sind Kreise, in denen nichts stehen darf (Wege, Plätze).
 */
export function scatter(opts: {
  seed: number;
  count: number;
  assets: string[];
  rMin: number;
  rMax: number;
  height: (x: number, z: number) => number;
  collider?: PropCollider;
  scale?: [number, number];
  avoid?: { x: number; z: number; r: number }[];
}): PropPlacement[] {
  const rand = rng(opts.seed);
  const out: PropPlacement[] = [];
  let tries = 0;
  while (out.length < opts.count && tries++ < opts.count * 20) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(opts.rMin ** 2 + rand() * (opts.rMax ** 2 - opts.rMin ** 2));
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (opts.avoid?.some((c) => Math.hypot(x - c.x, z - c.z) < c.r)) continue;
    const [s0, s1] = opts.scale ?? [0.85, 1.15];
    out.push({
      asset: opts.assets[Math.floor(rand() * opts.assets.length)],
      position: [x, opts.height(x, z), z] as Vec3,
      heading: rand() * 360,
      scale: s0 + rand() * (s1 - s0),
      collider: opts.collider,
    });
  }
  return out;
}
