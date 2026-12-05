import type { TerrainModel } from '../terrain/TerrainModel';
import { polySigned } from '../terrain/TerrainModel';
import type { V2 } from '../terrain/TerrainDef';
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

/**
 * Verteilt Props auf einer Landschaft (y = Höhe über dem Boden).
 * Meidet Straßen, Grundstücke, Plätze, zu steile Hänge und den Strand (je nach Option).
 */
export function scatterTerrain(
  t: TerrainModel,
  opts: {
    seed: number;
    count: number;
    assets: string[];
    /** Gebiet: Polygon oder Rechteck [minX, minZ, maxX, maxZ] */
    within: V2[] | [number, number, number, number];
    collider?: PropCollider;
    scale?: [number, number];
    /** Mindestabstand zur Küste (m) */
    coast?: number;
    /** maximale Neigung (0 flach … 1 senkrecht) */
    maxSlope?: number;
    /** Mindestabstand zu Straßen (m, ab Gehwegkante) */
    road?: number;
    /** Mindestabstand der Props untereinander */
    spacing?: number;
    /** Bodenhöhe-Bereich */
    minHeight?: number;
    maxHeight?: number;
    sink?: number;
  },
): PropPlacement[] {
  const rand = rng(opts.seed);
  const out: PropPlacement[] = [];
  const poly = Array.isArray(opts.within[0]) ? (opts.within as V2[]) : null;
  let minX: number, minZ: number, maxX: number, maxZ: number;
  if (poly) {
    minX = Math.min(...poly.map((p) => p[0]));
    maxX = Math.max(...poly.map((p) => p[0]));
    minZ = Math.min(...poly.map((p) => p[1]));
    maxZ = Math.max(...poly.map((p) => p[1]));
  } else [minX, minZ, maxX, maxZ] = opts.within as [number, number, number, number];
  const spacing = opts.spacing ?? 4;
  let tries = 0;
  while (out.length < opts.count && tries++ < opts.count * 25) {
    const x = minX + rand() * (maxX - minX);
    const z = minZ + rand() * (maxZ - minZ);
    if (poly && polySigned(poly, x, z) < 0) continue;
    if (t.coastDistance(x, z) < (opts.coast ?? 14)) continue;
    if (t.roadClearance(x, z) < (opts.road ?? 2.5)) continue;
    if (t.plotAt(x, z, 2)) continue;
    const area = t.areaAt(x, z, 7);
    if (area && (area.def.surface === 'plaza' || area.def.surface === 'paving' || area.def.surface === 'concrete')) continue;
    const h = t.height(x, z);
    if (opts.minHeight !== undefined && h < opts.minHeight) continue;
    if (opts.maxHeight !== undefined && h > opts.maxHeight) continue;
    if (t.slope(x, z) > (opts.maxSlope ?? 0.35)) continue;
    if (out.some((o) => Math.hypot(o.position[0] - x, o.position[2] - z) < spacing)) continue;
    const [s0, s1] = opts.scale ?? [0.85, 1.15];
    out.push({ asset: opts.assets[Math.floor(rand() * opts.assets.length)], position: [x, -(opts.sink ?? 0.05), z], heading: rand() * 360, scale: s0 + rand() * (s1 - s0), collider: opts.collider });
  }
  return out;
}
