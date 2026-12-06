import * as THREE from 'three';
import type { Plot, Road } from '../../world/terrain/TerrainModel';
import type { World } from '../../world/World';

/** Adresse in der bestehenden Stadt: Grundstück mit Haustür-Punkt (Welt) und Blickrichtung zur Straße */
export interface Address {
  plot: Plot;
  /** Punkt vor dem Haus auf dem Grundstück (Welt) */
  door: THREE.Vector3;
  /** Punkt am Straßenrand vor dem Grundstück (Welt) */
  curb: THREE.Vector3;
  /** Gebäudemitte (Welt) */
  centre: THREE.Vector3;
  kind: 'houses' | 'shops';
}

/** Haltepunkt am Straßenrand (Welt) mit Fahrtrichtung in Grad */
export interface Curbside {
  at: THREE.Vector3;
  heading: number;
  /** Richtung von der Fahrbahn weg zum Gehweg (Welt, Länge 1) */
  out: THREE.Vector3;
}

/**
 * Liest Ziele aus der bestehenden Welt: Grundstücke (Häuser/Geschäfte), Straßenränder, Müllcontainer.
 * Alles wird einmal beim ersten Bedarf berechnet und zwischengespeichert – pro Bild wird nichts durchsucht.
 */
export class Places {
  private addresses: Address[] | null = null;
  private curbs: Curbside[] | null = null;
  private bins: THREE.Vector3[] | null = null;

  constructor(private readonly world: World, private readonly islandId = 'city') {}

  private get island() {
    return this.world.island(this.islandId);
  }

  private w(x: number, z: number, y = 0): THREE.Vector3 {
    return this.island.toWorld([x, y, z]);
  }

  allAddresses(): Address[] {
    if (this.addresses) return this.addresses;
    const t = this.island.terrain;
    this.addresses = (t?.plots ?? []).map((p) => {
      const [dx, dz] = t!.plotPoint(p, 0, p.d / 2 - 1.2);
      const [cx, cz] = t!.plotPoint(p, 0, p.d / 2 + 2.2);
      return { plot: p, door: this.w(dx, dz), curb: this.w(cx, cz), centre: this.w(p.x, p.z), kind: p.kind };
    });
    return this.addresses;
  }

  /** Zufällige Adressen, untereinander mindestens minGap Meter entfernt, optional nahe an einem Punkt */
  pickAddresses(rand: () => number, n: number, opts: { kind?: 'houses' | 'shops'; near?: THREE.Vector3; maxDist?: number; minGap?: number } = {}): Address[] {
    const pool = this.allAddresses().filter(
      (a) => (!opts.kind || a.kind === opts.kind) && (!opts.near || !opts.maxDist || a.door.distanceTo(opts.near) < opts.maxDist),
    );
    const out: Address[] = [];
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const a = pool[Math.floor(rand() * pool.length)];
      if (!a || out.includes(a)) continue;
      if (out.some((o) => o.door.distanceTo(a.door) < (opts.minGap ?? 40))) continue;
      out.push(a);
    }
    return out;
  }

  /** Haltepunkte am Straßenrand abseits von Kreuzungen */
  allCurbs(): Curbside[] {
    if (this.curbs) return this.curbs;
    const t = this.island.terrain;
    const roads: Road[] = (t?.roads ?? []).filter((r) => r.def.kind === 'street' || r.def.kind === 'avenue');
    const out: Curbside[] = [];
    for (const r of roads) {
      for (let i = 4; i < r.pts.length - 5; i += 6) {
        const p = r.pts[i];
        const q = r.pts[i + 1];
        // Kreuzungen meiden: kein Punkt einer anderen Straße in der Nähe
        const crowded = roads.some((o) => o !== r && o.pts.some((op) => Math.hypot(op.x - p.x, op.z - p.z) < o.half + r.half + 8));
        if (crowded) continue;
        const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const tx = (q.x - p.x) / len;
        const tz = (q.z - p.z) / len;
        const off = r.width / 2 - 1.4; // rechter Fahrbahnrand
        const x = p.x - tz * off;
        const z = p.z + tx * off;
        const at = this.w(x, z, 0.05);
        const side = this.w(x - tz, z + tx, 0.05).sub(at).setY(0).normalize();
        out.push({ at, heading: (Math.atan2(tx, tz) * 180) / Math.PI + THREE.MathUtils.radToDeg(this.island.headingRad), out: side });
      }
    }
    this.curbs = out;
    return out;
  }

  pickCurbs(rand: () => number, n: number, minGap = 50, opts: { near?: THREE.Vector3; maxDist?: number; minDist?: number } = {}): Curbside[] {
    const pool = this.allCurbs().filter((c) => {
      if (!opts.near) return true;
      const d = c.at.distanceTo(opts.near);
      return d < (opts.maxDist ?? Infinity) && d > (opts.minDist ?? 0);
    });
    const out: Curbside[] = [];
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const c = pool[Math.floor(rand() * pool.length)];
      if (!c || out.includes(c) || out.some((o) => o.at.distanceTo(c.at) < minGap)) continue;
      out.push(c);
    }
    return out;
  }

  /** Die echten Müllcontainer der Stadt (aus den Platzierungsdaten) */
  allBins(): THREE.Vector3[] {
    if (this.bins) return this.bins;
    this.bins = this.island
      .propList()
      .filter((p) => p.asset === 'prop.street.dumpster')
      .map((p) => this.w(p.position[0], p.position[2]));
    return this.bins;
  }

  /** Müllcontainer als Tour: Start beim nächstgelegenen, dann jeweils der nächste freie */
  binRoute(rand: () => number, n: number, from: THREE.Vector3): THREE.Vector3[] {
    const pool = [...this.allBins()];
    if (!pool.length) return [];
    // zufälliger Startbereich, damit jede Schicht anders aussieht
    let cur = pool[Math.floor(rand() * pool.length)];
    if (cur.distanceTo(from) > 260) cur = pool.reduce((a, b) => (a.distanceTo(from) < b.distanceTo(from) ? a : b));
    const out = [cur];
    pool.splice(pool.indexOf(cur), 1);
    while (out.length < n && pool.length) {
      const last = out[out.length - 1];
      const next = pool
        .filter((b) => b.distanceTo(last) > 12)
        .sort((a, b) => a.distanceTo(last) - b.distanceTo(last))[Math.floor(rand() * 2)];
      if (!next) break;
      out.push(next);
      pool.splice(pool.indexOf(next), 1);
    }
    return out;
  }
}
