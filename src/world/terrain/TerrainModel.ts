import { fbm, lerp, makeNoise, smoothstep } from './noise';
import type { AreaDef, RoadDef, RoadKind, TerrainDef, V2 } from './TerrainDef';

/** Maße der Straßenarten (Meter). */
export const ROAD_SPEC: Record<RoadKind, { width: number; sidewalk: number; marking: boolean }> = {
  avenue: { width: 10, sidewalk: 3, marking: true },
  street: { width: 7.5, sidewalk: 2.2, marking: true },
  promenade: { width: 6, sidewalk: 0, marking: false },
  path: { width: 3, sidewalk: 0, marking: false },
};

const PRIORITY: Record<RoadKind, number> = { avenue: 0, street: 1, promenade: 2, path: 3 };
const SEABED = -14;

export interface RoadPoint {
  x: number;
  z: number;
  h: number;
}

export interface Road {
  def: RoadDef;
  width: number;
  sidewalk: number;
  /** halbe Gesamtbreite inkl. Gehweg */
  half: number;
  pts: RoadPoint[];
  /** Länge der Mittellinie */
  length: number;
}

export interface Plot {
  x: number;
  z: number;
  /** Blickrichtung (Grad, 0 = +Z) – Vorderseite zur Straße */
  heading: number;
  w: number;
  d: number;
  h: number;
  kind: 'houses' | 'shops';
  /** Drehung als sin/cos für schnelle Abfragen */
  s: number;
  c: number;
}

export interface Area {
  def: AreaDef;
  h: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoadHit {
  road: Road;
  dist: number;
  h: number;
  /** Richtung der Straße am nächsten Punkt */
  dx: number;
  dz: number;
}

/** Ergebnis einer Geländeabfrage */
export interface TerrainSample {
  h: number;
  /** Abstand zur Küste (positiv = an Land) */
  coast: number;
  /** 0..1 Anteile für die Einfärbung */
  sand: number;
  road: number;
  dirt: number;
  surface: AreaDef['surface'] | null;
}

/**
 * Analytisches Inselgelände: jede Höhe/Oberfläche kann an jedem Punkt abgefragt werden.
 * Daraus entstehen Mesh, Höhenfeld-Kollision, Fernmodell, Minikarte und Prop-Platzierung –
 * alles stimmt daher exakt überein.
 */
export class TerrainModel {
  readonly coast: V2[];
  readonly roads: Road[] = [];
  readonly plots: Plot[] = [];
  readonly areas: Area[] = [];
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  private readonly n1: (x: number, z: number) => number;
  private readonly n2: (x: number, z: number) => number;
  // Küstenabstand als Raster (schnell, bilinear interpoliert)
  private readonly sdfCell = 4;
  private readonly sdf: Float32Array;
  private readonly sdfW: number;
  private readonly sdfH: number;
  /** Kaimauern: Segmente mit Normale zur Landseite; Raster mit vorzeichenbehaftetem Abstand und Segment-Index */
  readonly quaySegs: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; top: number; depth: number; quay: number }[] = [];
  private readonly qd: Float32Array;
  private readonly qi: Int16Array;
  // Raumraster für Straßenabschnitte und Grundstücke
  private readonly bucket = 24;
  private readonly roadHash = new Map<number, { road: Road; i: number }[]>();
  private readonly plotHash = new Map<number, Plot[]>();

  constructor(readonly def: TerrainDef) {
    this.n1 = makeNoise(def.seed);
    this.n2 = makeNoise(def.seed * 7 + 3);
    this.coast = smoothClosed(def.coast, 8);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of this.coast) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const m = def.margin;
    this.minX = Math.floor((minX - m) / def.cell) * def.cell;
    this.maxX = Math.ceil((maxX + m) / def.cell) * def.cell;
    this.minZ = Math.floor((minZ - m) / def.cell) * def.cell;
    this.maxZ = Math.ceil((maxZ + m) / def.cell) * def.cell;
    // Küstenabstands-Raster
    this.sdfW = Math.ceil((this.maxX - this.minX) / this.sdfCell) + 1;
    this.sdfH = Math.ceil((this.maxZ - this.minZ) / this.sdfCell) + 1;
    this.sdf = new Float32Array(this.sdfW * this.sdfH);
    this.qd = new Float32Array(this.sdfW * this.sdfH).fill(1e4);
    this.qi = new Int16Array(this.sdfW * this.sdfH).fill(-1);
    (def.quays ?? []).forEach((q, qn) => {
      for (let k = 0; k < q.points.length - 1; k++) {
        const [ax, az] = q.points[k];
        const [bx, bz] = q.points[k + 1];
        const l = Math.hypot(bx - ax, bz - az) || 1;
        let nx = -(bz - az) / l;
        let nz = (bx - ax) / l;
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        if (polySigned(this.coast, mx + nx * 6, mz + nz * 6) < polySigned(this.coast, mx - nx * 6, mz - nz * 6)) {
          nx = -nx;
          nz = -nz;
        }
        this.quaySegs.push({ ax, az, bx, bz, nx, nz, top: q.top, depth: q.depth ?? -7, quay: qn });
      }
    });
    for (let j = 0; j < this.sdfH; j++)
      for (let i = 0; i < this.sdfW; i++) {
        const x = this.minX + i * this.sdfCell;
        const z = this.minZ + j * this.sdfCell;
        let d = polySigned(this.coast, x, z);
        const q = this.quayNearest(x, z);
        if (q) {
          this.qd[j * this.sdfW + i] = q.signed;
          this.qi[j * this.sdfW + i] = q.seg;
          // an der Kaimauer ist die Küste eine gerade Linie
          d = lerp(d, q.signed, smoothstep(30, 12, q.dist));
        }
        this.sdf[j * this.sdfW + i] = d;
      }
    for (const a of def.areas) this.areas.push(this.makeArea(a));
    this.buildRoads();
    this.buildPlots();
  }

  /** Ausdehnung (für Minikarte und Nachladen): halbe Diagonale des Küsten-Rechtecks */
  get extent(): number {
    return Math.hypot(this.maxX - this.minX, this.maxZ - this.minZ) / 2 - this.def.margin;
  }

  // ---------------------------------------------------------------- Küste

  /** Abstand zur Küste, positiv an Land (inkl. natürlicher Unregelmäßigkeit; an Kaimauern gerade) */
  coastDistance(x: number, z: number): number {
    const q = this.quayAt(x, z);
    const calm = q ? smoothstep(30, 12, Math.abs(q.signed)) : 0;
    return this.rawCoast(x, z) + this.def.coastNoise * (1 - calm) * fbm(this.n2, x / 45, z / 45, 3);
  }

  /** Nächste Kaimauer (exakt) */
  private quayNearest(x: number, z: number): { seg: number; dist: number; signed: number } | null {
    let best: { seg: number; dist: number; signed: number } | null = null;
    this.quaySegs.forEach((s, k) => {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
      const px = s.ax + dx * t;
      const pz = s.az + dz * t;
      const dist = Math.hypot(x - px, z - pz);
      if (dist > 40 || (best && dist >= best.dist)) return;
      const side = (x - px) * s.nx + (z - pz) * s.nz;
      best = { seg: k, dist, signed: side >= 0 ? dist : -dist };
    });
    return best;
  }

  /** Kaimauer in der Nähe (aus dem Raster, schnell): vorzeichenbehafteter Abstand, positiv an Land */
  quayAt(x: number, z: number): { signed: number; top: number; depth: number } | null {
    if (!this.quaySegs.length) return null;
    const fx = (x - this.minX) / this.sdfCell;
    const fz = (z - this.minZ) / this.sdfCell;
    if (fx < 0 || fz < 0 || fx >= this.sdfW - 1 || fz >= this.sdfH - 1) return null;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const k = Math.round(fz) * this.sdfW + Math.round(fx);
    const seg = this.qi[k];
    if (seg < 0) return null;
    const w = this.sdfW;
    const tx = fx - i;
    const tz = fz - j;
    const v = (a: number) => (Math.abs(this.qd[a]) > 1e3 ? this.qd[k] : this.qd[a]);
    const signed = lerp(lerp(v(j * w + i), v(j * w + i + 1), tx), lerp(v((j + 1) * w + i), v((j + 1) * w + i + 1), tx), tz);
    const s = this.quaySegs[seg];
    return { signed, top: s.top, depth: s.depth };
  }

  private rawCoast(x: number, z: number): number {
    const fx = (x - this.minX) / this.sdfCell;
    const fz = (z - this.minZ) / this.sdfCell;
    if (fx < 0 || fz < 0 || fx >= this.sdfW - 1 || fz >= this.sdfH - 1) return polySigned(this.coast, x, z);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const w = this.sdfW;
    const a = this.sdf[j * w + i];
    const b = this.sdf[j * w + i + 1];
    const c = this.sdf[(j + 1) * w + i];
    const d = this.sdf[(j + 1) * w + i + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  // ---------------------------------------------------------------- Höhe

  /** Natürliche Höhe ohne Straßen/Plätze */
  baseHeight(x: number, z: number): number {
    return this.natural(x, z).h;
  }

  private natural(x: number, z: number): { h: number; coast: number; sand: number } {
    const d = this.coastDistance(x, z);
    let bw = this.def.beach;
    let cliff = 0;
    for (const s of this.def.shore) {
      const w = smoothstep(s.r, s.r * 0.45, Math.hypot(x - s.x, z - s.z));
      if (w <= 0) continue;
      if (s.beach !== undefined) bw = lerp(bw, s.beach, w);
      if (s.cliff !== undefined) cliff = Math.max(cliff, s.cliff * w);
    }
    bw *= 1 + 0.35 * this.n1(x / 70, z / 70);
    bw = Math.max(4, bw);

    let inland = this.def.land + this.def.noise.amp * fbm(this.n1, x / this.def.noise.scale, z / this.def.noise.scale, 4);
    for (const hl of this.def.hills) {
      const r = (hl.rot ?? 0) * (Math.PI / 180);
      const lx = (x - hl.x) * Math.cos(r) + (z - hl.z) * Math.sin(r);
      const lz = -(x - hl.x) * Math.sin(r) + (z - hl.z) * Math.cos(r);
      const q = Math.hypot(lx / hl.rx, lz / hl.rz);
      if (q < 1) inland += hl.height * (0.5 + 0.5 * Math.cos(Math.PI * q)) * (1 + 0.08 * this.n2(x / 25, z / 25));
    }

    let h: number;
    if (d < 0) {
      h = Math.max(SEABED, -0.6 + d * 0.1 - 0.0007 * d * d - cliff * smoothstep(0, -10, d) * 5);
    } else {
      const beachH = -0.6 + 1.9 * Math.min(1, d / bw) + Math.max(0, d - bw) * 0.02;
      const t = smoothstep(bw * 0.7, bw + 24, d);
      h = lerp(beachH, inland, t);
      if (cliff > 0) h = lerp(h, lerp(-0.6, inland, smoothstep(0, 7, d)), cliff);
    }
    let sand = d < 0 ? 1 : 1 - smoothstep(bw * 0.8, bw * 1.15, d) * 1;
    if (cliff > 0.5) sand *= 1 - cliff;
    // Kaimauer: Land bis zur Kante auf Kaihöhe, davor sofort tiefes Wasser.
    // Der Abfall liegt unter dem 3 m breiten Kai-Belag hinter der Mauer (siehe TerrainBuilder).
    const q = this.quayAt(x, z);
    if (q) {
      const w = 1 - smoothstep(6, 18, Math.abs(q.signed));
      if (w > 0) {
        const target = q.signed >= 0 ? lerp(q.depth, q.top, smoothstep(0.4, 3, q.signed)) : q.depth;
        h = lerp(h, target, w);
        sand *= 1 - w;
      }
    }
    return { h, coast: d, sand };
  }

  /** Endgültige Höhe mit eingeebneten Straßen, Plätzen und Grundstücken */
  height(x: number, z: number): number {
    return this.sample(x, z).h;
  }

  sample(x: number, z: number): TerrainSample {
    const nat = this.natural(x, z);
    let h = nat.h;
    let surface: AreaDef['surface'] | null = null;
    // Flächen
    for (const a of this.areas) {
      if (x < a.minX - 30 || x > a.maxX + 30 || z < a.minZ - 30 || z > a.maxZ + 30) continue;
      const pd = polySigned(a.def.polygon, x, z);
      if (pd > -0.5) surface = a.def.surface;
      if (a.def.flatten) h = lerp(h, a.h, smoothstep(-(a.def.blend ?? 10), 0, pd));
    }
    // Grundstücke
    for (const p of this.plotsNear(x, z)) {
      const pd = plotSigned(p, x, z);
      if (pd > -6) h = lerp(h, p.h, smoothstep(-6, 0, pd));
    }
    // Straßen (gewichtet, damit Kreuzungen weich ineinander übergehen)
    let road = 0;
    let dirt = 0;
    let wSum = 0;
    let hSum = 0;
    let mMax = 0;
    for (const hit of this.roadHits(x, z, 14)) {
      const r = hit.road;
      const isPath = r.def.kind === 'path';
      const inner = isPath ? r.half : r.half + 0.6;
      const m = isPath ? 0.75 * (1 - smoothstep(inner, inner + 4, hit.dist)) : 1 - smoothstep(inner, inner + 8, hit.dist);
      if (m <= 0) continue;
      wSum += m;
      hSum += m * (hit.h - (isPath ? 0 : 0.06));
      mMax = Math.max(mMax, m);
      if (isPath) dirt = Math.max(dirt, 1 - smoothstep(r.width / 2 - 0.4, r.width / 2 + 1.2, hit.dist));
      else road = Math.max(road, 1 - smoothstep(r.half, r.half + 1.5, hit.dist));
    }
    if (wSum > 0) h = lerp(h, hSum / wSum, mMax);
    return { h, coast: nat.coast, sand: nat.sand, road, dirt, surface };
  }

  // ---------------------------------------------------------------- Straßen

  /** Alle Straßen in der Nähe mit Abstand und Höhe am nächsten Punkt */
  roadHits(x: number, z: number, range: number, exclude?: Road): RoadHit[] {
    const out: RoadHit[] = [];
    const seen = new Map<Road, RoadHit>();
    const r = Math.ceil(range / this.bucket);
    const bx = Math.floor(x / this.bucket);
    const bz = Math.floor(z / this.bucket);
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        const list = this.roadHash.get(key(bx + i, bz + j));
        if (!list) continue;
        for (const { road, i: k } of list) {
          if (road === exclude) continue;
          const a = road.pts[k];
          const b = road.pts[(k + 1) % road.pts.length];
          const vx = b.x - a.x;
          const vz = b.z - a.z;
          const len2 = vx * vx + vz * vz || 1;
          const t = Math.min(1, Math.max(0, ((x - a.x) * vx + (z - a.z) * vz) / len2));
          const dist = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
          if (dist > range + road.half) continue;
          const prev = seen.get(road);
          if (prev && prev.dist <= dist) continue;
          const len = Math.sqrt(len2);
          const hit = { road, dist, h: lerp(a.h, b.h, t), dx: vx / len, dz: vz / len };
          seen.set(road, hit);
        }
      }
    for (const h of seen.values()) out.push(h);
    return out;
  }

  /** Abstand zur nächsten Straße (ohne Pfade), z. B. um Bäume nicht auf die Fahrbahn zu stellen */
  roadClearance(x: number, z: number, includePaths = true): number {
    let best = Infinity;
    for (const h of this.roadHits(x, z, 20)) {
      if (!includePaths && h.road.def.kind === 'path') continue;
      best = Math.min(best, h.dist - h.road.half);
    }
    return best;
  }

  private buildRoads(): void {
    const defs = [...this.def.roads].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
    for (const def of defs) {
      const spec = ROAD_SPEC[def.kind];
      const raw = def.kind === 'path' || def.kind === 'promenade' ? smoothOpen(def.points, def.loop ?? false, 6) : def.points.map((p) => [p[0], p[1]] as V2);
      const pinned = new Map<number, number>();
      // Feste Höhen den nächsten Stützpunkten zuordnen
      const pts = resample(raw, def.loop ?? false, 2);
      def.points.forEach((p) => {
        if (p.length < 3) return;
        let bi = 0;
        let bd = Infinity;
        pts.forEach((q, i) => {
          const d = Math.hypot(q.x - p[0], q.z - p[1]);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        });
        pinned.set(bi, p[2]!);
      });
      // Höhenprofil: natürliches Gelände, geglättet (Straßen sollen nicht jede Welle mitnehmen)
      const base = pts.map((p) => Math.max(this.def.land * 0.6, this.natural(p.x, p.z).h));
      const win = def.kind === 'path' ? 4 : 14;
      for (let i = 0; i < pts.length; i++) {
        let s = 0;
        let n = 0;
        for (let k = -win; k <= win; k++) {
          let j = i + k;
          if (def.loop) j = (j + pts.length) % pts.length;
          else if (j < 0 || j >= pts.length) continue;
          s += base[j];
          n++;
        }
        pts[i].h = s / n;
      }
      const road: Road = { def, width: spec.width, sidewalk: spec.sidewalk, half: spec.width / 2 + spec.sidewalk, pts, length: (pts.length - 1) * 2 };
      // Anschlüsse an bereits gebaute (wichtigere) Straßen und feste Höhen übernehmen
      const fixes: { i: number; dh: number }[] = [];
      for (const [i, h] of pinned) fixes.push({ i, dh: h - pts[i].h });
      const best = new Map<Road, { i: number; d: number; h: number }>();
      pts.forEach((p, i) => {
        for (const hit of this.roadHits(p.x, p.z, 8)) {
          if (hit.dist > hit.road.width / 2 + 0.5) continue;
          const b = best.get(hit.road);
          if (!b || hit.dist < b.d) best.set(hit.road, { i, d: hit.dist, h: hit.h });
        }
      });
      for (const b of best.values()) if (!pinned.has(b.i)) fixes.push({ i: b.i, dh: b.h - pts[b.i].h });
      const radius = def.kind === 'path' ? 8 : 20;
      const delta = new Float32Array(pts.length);
      const weight = new Float32Array(pts.length);
      for (const f of fixes)
        for (let i = 0; i < pts.length; i++) {
          let d = Math.abs(i - f.i);
          if (def.loop) d = Math.min(d, pts.length - d);
          const w = d === 0 ? 1e6 : Math.max(0, 1 - d / radius) / d;
          if (w <= 0) continue;
          delta[i] += f.dh * w;
          weight[i] += w;
        }
      for (let i = 0; i < pts.length; i++) {
        if (weight[i] > 0) {
          const near = Math.min(1, weight[i]);
          pts[i].h += (delta[i] / weight[i]) * near;
        }
      }
      this.roads.push(road);
      this.hashRoad(road);
    }
  }

  private hashRoad(road: Road): void {
    const n = road.def.loop ? road.pts.length : road.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = road.pts[i];
      const b = road.pts[(i + 1) % road.pts.length];
      const pad = road.half + 2;
      const x0 = Math.floor((Math.min(a.x, b.x) - pad) / this.bucket);
      const x1 = Math.floor((Math.max(a.x, b.x) + pad) / this.bucket);
      const z0 = Math.floor((Math.min(a.z, b.z) - pad) / this.bucket);
      const z1 = Math.floor((Math.max(a.z, b.z) + pad) / this.bucket);
      for (let bx = x0; bx <= x1; bx++)
        for (let bz = z0; bz <= z1; bz++) {
          const k = key(bx, bz);
          let list = this.roadHash.get(k);
          if (!list) this.roadHash.set(k, (list = []));
          list.push({ road, i });
        }
    }
  }

  // ---------------------------------------------------------------- Flächen und Grundstücke

  private makeArea(def: AreaDef): Area {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, cx = 0, cz = 0;
    for (const [x, z] of def.polygon) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      cx += x;
      cz += z;
    }
    cx /= def.polygon.length;
    cz /= def.polygon.length;
    return { def, h: this.natural(cx, cz).h, minX, maxX, minZ, maxZ };
  }

  areaAt(x: number, z: number, margin = 0): Area | null {
    for (const a of this.areas) {
      if (x < a.minX - margin || x > a.maxX + margin || z < a.minZ - margin || z > a.maxZ + margin) continue;
      if (polySigned(a.def.polygon, x, z) > -margin) return a;
    }
    return null;
  }

  private plotsNear(x: number, z: number): Plot[] {
    const out: Plot[] = [];
    const bx = Math.floor(x / this.bucket);
    const bz = Math.floor(z / this.bucket);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const l = this.plotHash.get(key(bx + i, bz + j));
        if (l) for (const p of l) if (!out.includes(p)) out.push(p);
      }
    return out;
  }

  /** Liegt der Punkt auf (oder nahe) einem Grundstück? */
  plotAt(x: number, z: number, margin = 0): Plot | null {
    for (const p of this.plotsNear(x, z)) if (plotSigned(p, x, z) > -margin) return p;
    return null;
  }

  private buildPlots(): void {
    for (const road of this.roads) {
      const kind = road.def.plots;
      if (!kind) continue;
      const w = kind === 'shops' ? 14 : 16;
      const d = kind === 'shops' ? 11.5 : 13;
      const gap = kind === 'shops' ? 1.5 : 4;
      // Kandidaten alle 2 m prüfen; nach einem Treffer auf derselben Seite eine Grundstücksbreite weiter
      const nextFree = { [-1]: 0, [1]: 0 } as Record<number, number>;
      for (let i = 3; i < road.pts.length - 3; i++) {
        const p = road.pts[i];
        const q = road.pts[i + 1];
        const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const tx = (q.x - p.x) / len;
        const tz = (q.z - p.z) / len;
        for (const side of [-1, 1]) {
          if (i < nextFree[side]) continue;
          const nx = -tz * side;
          const nz = tx * side;
          const off = road.half + 1 + d / 2;
          // Grundstücksmitte etwas versetzt (Mitte der Front liegt bei i + w/4 Punkten)
          const ahead = w / 2;
          const cx = p.x + tx * ahead + nx * off;
          const cz = p.z + tz * ahead + nz * off;
          const heading = (Math.atan2(-nx, -nz) * 180) / Math.PI;
          const k = Math.min(road.pts.length - 1, i + Math.round(ahead / 2));
          const plot: Plot = { x: cx, z: cz, heading, w, d, h: road.pts[k].h + 0.12, kind, s: Math.sin((heading * Math.PI) / 180), c: Math.cos((heading * Math.PI) / 180) };
          if (this.plotFits(plot)) {
            this.plots.push(plot);
            this.hashPlot(plot);
            nextFree[side] = i + Math.ceil((w + gap) / 2);
          }
        }
      }
    }
  }

  private plotFits(p: Plot): boolean {
    const probes: V2[] = [];
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) probes.push(this.plotPoint(p, u * p.w, v * p.d));
    let hMin = Infinity;
    let hMax = -Infinity;
    for (const [x, z] of probes) {
      if (this.coastDistance(x, z) < 12) return false;
      if (this.roadClearance(x, z) < 0.5) return false;
      if (this.areaAt(x, z, 3)) return false;
      const h = this.natural(x, z).h;
      hMin = Math.min(hMin, h);
      hMax = Math.max(hMax, h);
    }
    if (hMax - hMin > 4.5) return false;
    // Überlappung: Rand des neuen Grundstücks darf kein anderes berühren (und umgekehrt)
    for (const o of this.plotsNear(p.x, p.z)) {
      if (Math.hypot(o.x - p.x, o.z - p.z) > 30) continue;
      for (const [x, z] of probes) if (plotSigned(o, x, z) > -1.5) return false;
      for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
        const [x, z] = this.plotPoint(o, u * o.w, v * o.d);
        if (plotSigned(p, x, z) > -1.5) return false;
      }
    }
    return true;
  }

  /** Punkt im Grundstück: u entlang der Front, v in die Tiefe (lokal) */
  plotPoint(p: Plot, u: number, v: number): V2 {
    // lokale +Z (Front) zeigt zur Straße: (s, c)
    return [p.x + u * p.c + v * p.s, p.z - u * p.s + v * p.c];
  }

  private hashPlot(p: Plot): void {
    const r = Math.max(p.w, p.d);
    for (let bx = Math.floor((p.x - r) / this.bucket); bx <= Math.floor((p.x + r) / this.bucket); bx++)
      for (let bz = Math.floor((p.z - r) / this.bucket); bz <= Math.floor((p.z + r) / this.bucket); bz++) {
        const k = key(bx, bz);
        let l = this.plotHash.get(k);
        if (!l) this.plotHash.set(k, (l = []));
        l.push(p);
      }
  }

  /** Neigung (0 = flach, 1 = senkrecht) per Differenzen */
  slope(x: number, z: number): number {
    const e = 1.5;
    const dx = this.height(x + e, z) - this.height(x - e, z);
    const dz = this.height(x, z + e) - this.height(x, z - e);
    const ny = 1 / Math.hypot(dx / (2 * e), 1, dz / (2 * e));
    return 1 - ny;
  }

  /**
   * Größte Kreise, die ganz an Land liegen (für die Wellenberuhigung um die Insel).
   * Gierige Auswahl auf dem Küstenraster.
   */
  calmCircles(count: number): { x: number; z: number; r: number }[] {
    const out: { x: number; z: number; r: number }[] = [];
    for (let k = 0; k < count; k++) {
      let best = -Infinity;
      let bx = 0;
      let bz = 0;
      for (let j = 0; j < this.sdfH; j += 2)
        for (let i = 0; i < this.sdfW; i += 2) {
          const x = this.minX + i * this.sdfCell;
          const z = this.minZ + j * this.sdfCell;
          let d = this.sdf[j * this.sdfW + i];
          for (const c of out) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - c.r * 0.35);
          if (d > best) {
            best = d;
            bx = x;
            bz = z;
          }
        }
      if (best < 15) break;
      out.push({ x: bx, z: bz, r: this.sdf[Math.round((bz - this.minZ) / this.sdfCell) * this.sdfW + Math.round((bx - this.minX) / this.sdfCell)] });
    }
    return out;
  }
}

// ------------------------------------------------------------------ Geometrie-Helfer

const key = (x: number, z: number) => (x + 4096) * 8192 + (z + 4096);

/** Vorzeichenbehafteter Abstand zu einem Polygon (positiv innen) */
export function polySigned(poly: V2[], x: number, z: number): number {
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j];
    const [bx, bz] = poly[i];
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside;
    const vx = bx - ax;
    const vz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + vx * t), z - (az + vz * t)));
  }
  return inside ? best : -best;
}

function plotSigned(p: Plot, x: number, z: number): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const u = dx * p.c - dz * p.s;
  const v = dx * p.s + dz * p.c;
  const ex = Math.abs(u) - p.w / 2;
  const ez = Math.abs(v) - p.d / 2;
  const outside = Math.hypot(Math.max(ex, 0), Math.max(ez, 0));
  return outside > 0 ? -outside : -Math.max(ex, ez);
}

/** Catmull-Rom-Glättung einer geschlossenen Linie */
export function smoothClosed(pts: V2[], sub: number): V2[] {
  const out: V2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < sub; s++) out.push(catmull(p0, p1, p2, p3, s / sub));
  }
  return out;
}

function smoothOpen(points: ([number, number] | [number, number, number])[], loop: boolean, sub: number): V2[] {
  const pts = points.map((p) => [p[0], p[1]] as V2);
  if (loop) return smoothClosed(pts, sub);
  const out: V2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) out.push(catmull(p0, pts[i], pts[i + 1], p3, s / sub));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function catmull(p0: V2, p1: V2, p2: V2, p3: V2, t: number): V2 {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

/** Linie in gleichmäßige Abstände zerlegen */
function resample(pts: V2[], loop: boolean, step: number): RoadPoint[] {
  const src = loop ? [...pts, pts[0]] : pts;
  const out: RoadPoint[] = [];
  let carry = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const [ax, az] = src[i];
    const [bx, bz] = src[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    let t = carry;
    while (t < len) {
      out.push({ x: ax + ((bx - ax) * t) / len, z: az + ((bz - az) * t) / len, h: 0 });
      t += step;
    }
    carry = t - len;
  }
  if (!loop) {
    const [lx, lz] = src[src.length - 1];
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - lx, last.z - lz) > 0.5) out.push({ x: lx, z: lz, h: 0 });
  }
  return out;
}
