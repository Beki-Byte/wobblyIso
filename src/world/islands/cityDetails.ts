import type { Plot, Road, TerrainModel } from '../terrain/TerrainModel';
import type { PropPlacement } from './IslandDefinition';

/*
 * Ausstattung der Stadt mit Kenney-Modellen (CC0): Hausfarben, Vorgärten, Geschäftshäuser,
 * Straßenlaternen, Ampeln, Schilder, Cafés. Alles wird aus Straßen- und Grundstücksdaten
 * abgeleitet, damit die Objekte dort stehen, wo sie in einer echten Stadt stünden.
 *
 * Ausrichtung der Modelle (geprüft): Häuser, Geschäfte, Markisen → Front +Z;
 * Laternenarm → −Z; Ampel-Signal und Schildfläche → −X; Straßenname-Schild → Arme −X und +Z.
 * heading (Grad) dreht ein lokales +Z in die Weltrichtung (sin h, cos h).
 */

const DEG = 180 / Math.PI;

/** Winkel (Grad), in den eine Weltrichtung zeigt – gleiche Konvention wie heading */
const angleOf = (x: number, z: number): number => Math.atan2(x, z) * DEG;

/** Grundfläche der Vorstadthäuser (Modelleinheiten, Breite x × Tiefe z), Maßstab 8 */
const HOUSE_DIMS: Record<string, [number, number]> = {
  a: [1.3, 1.03], b: [1.83, 1.14], c: [1.29, 1.03], d: [1.76, 1.03], e: [1.3, 1.03], f: [1.43, 1.41], g: [1.45, 1.18],
  h: [1.3, 0.92], i: [1.29, 1.03], j: [1.37, 0.92], k: [0.92, 1.02], l: [1.03, 1.02], m: [1.43, 1.43], n: [1.78, 1.38],
  o: [1.27, 1.03], p: [1.24, 0.99], q: [1.24, 0.89], r: [1.03, 1.02], s: [1.41, 1.09], t: [1.31, 1.41], u: [1.43, 1.09],
};
const HOUSE_SCALE = 8;

/** Geschäftshäuser (Breite, Tiefe, Höhe in Modelleinheiten). Das Hochhaus "m" passt nicht in eine Kleinstadt. */
const SHOP_DIMS: Record<string, [number, number, number]> = {
  a: [0.88, 0.94, 1.29], b: [0.97, 0.94, 1.29], c: [0.88, 1.09, 0.89], d: [0.84, 0.9, 1.29], e: [1.64, 1.01, 0.89],
  f: [0.84, 1.03, 1.69], g: [0.97, 0.92, 1.69], h: [0.88, 1.01, 1.29], i: [1.24, 1.3, 1.68], j: [2.08, 1.34, 1.69],
  k: [2.08, 0.94, 1.47], l: [1.37, 1.4, 2.27], n: [2.32, 1.82, 2.48],
};
const SHOP_SCALE = 12;

/**
 * Wahrzeichen an der östlichen Stadteinfahrt (freigegebene Variante 3): ein einzelnes Hochhaus
 * (City Kit Commercial, Apricot) ersetzt das Geschäftshaus auf diesem Grundstück.
 * Grundfläche 1,28 × 1,39 Modelleinheiten, Höhe 5,47 → bei Maßstab 6 etwa 7,7 × 8,3 m, 33 m hoch.
 */
const LANDMARK = { x: 61, z: -7, asset: 'prop.shop.tower-d.a', w: 1.28, d: 1.39, scale: 6 };

const FLOWERS = [
  'prop.nature.flower-red', 'prop.nature.flower-red-b', 'prop.nature.flower-red-c',
  'prop.nature.flower-yellow', 'prop.nature.flower-yellow-b', 'prop.nature.flower-yellow-c',
  'prop.nature.flower-purple', 'prop.nature.flower-purple-b', 'prop.nature.flower-purple-c',
];

export function cityDetails(t: TerrainModel, rand: () => number, plaza: { minX: number; maxX: number; minZ: number; maxZ: number }): PropPlacement[] {
  const props: PropPlacement[] = [];
  const planted = (x: number, z: number, scale = 1, collider: PropPlacement['collider'] = 'none') => plantedPot(put, rand, x, z, scale, collider);
  const put = (asset: string, x: number, z: number, heading: number, collider: PropPlacement['collider'], scale?: number, y = 0.02) =>
    props.push({ asset, position: [x, y, z], heading, collider, ...(scale ? { scale } : {}) });

  // ---------- Wohnhäuser: offizielle Farbvarianten + Vorgärten ----------
  housesOnPlots(t, rand, put);

  // ---------- Geschäftshäuser mit Markisen ----------
  shopsOnPlots(t, rand, put);

  // ---------- Straßenlaternen, Ampeln, Schilder ----------
  const inPlaza = (x: number, z: number, m = 0) => x > plaza.minX - m && x < plaza.maxX + m && z > plaza.minZ - m && z < plaza.maxZ + m;
  streetFurniture(t, rand, put, inPlaza, ['park-loop']);

  // ---------- Marktplatz: Cafés, Laternen, Denkmal, Blumentöpfe ----------
  const cx = (plaza.minX + plaza.maxX) / 2;
  for (const sx of [-1, 1]) {
    for (const z of [-46, -40.5, -15.5, -10]) {
      for (const x of [16, 20.5]) put(rand() < 0.5 ? 'prop.shop.parasol-a' : 'prop.shop.parasol-b', cx + sx * x, z, rand() * 90, 'trunk');
    }
    for (const z of [-49, -27, -5]) put('prop.street.light-curved', cx + sx * 27.5, z, sx > 0 ? 90 : -90, 'trunk');
    for (const z of [-36, -20]) planted(cx + sx * 18, z, 1.3, 'trunk');
  }
  // Straßencafé am Südrand des Platzes
  for (const x of [-12, -7, 7, 12]) put(rand() < 0.5 ? 'prop.shop.parasol-a' : 'prop.shop.parasol-b', cx + x, -5, rand() * 90, 'trunk');
  put('prop.street.light-square-double', cx, -38, 90, 'trunk');
  put('prop.nature.statue-column', cx, -28, 0, 'box', 0.8);

  return props;
}


/** Platziert ein Modell (Höhe y über dem Boden) */
export type Put = (asset: string, x: number, z: number, heading: number, collider: PropPlacement['collider'], scale?: number, y?: number) => void;

/** Blumentopf mit Bepflanzung (leere Töpfe wirken unfertig) */
export function plantedPot(put: Put, rand: () => number, x: number, z: number, scale = 1, collider: PropPlacement['collider'] = 'none'): void {
  put('prop.nature.pot-large', x, z, rand() * 360, collider, scale);
  put(rand() < 0.5 ? 'prop.nature.bush-small' : 'prop.nature.bush-detailed', x, z, rand() * 360, 'none', 0.8 * scale, 0.45 * scale);
  const f = FLOWERS[Math.floor(rand() * FLOWERS.length)];
  for (const a of [0, 2.1, 4.2]) put(f, x + Math.cos(a) * 0.6 * scale, z + Math.sin(a) * 0.6 * scale, rand() * 360, 'none', 0.8, 0.5 * scale);
}

/** Vorstadthäuser (offizielle Farbvarianten) mit Vorgärten auf allen Wohngrundstücken */
export function housesOnPlots(t: TerrainModel, rand: () => number, put: Put): void {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const planted = (x: number, z: number, scale = 1) => plantedPot(put, rand, x, z, scale);
  for (const p of t.plots) {
    if (p.kind !== 'houses') continue;
    const type = pick(Object.keys(HOUSE_DIMS));
    const r = rand();
    const variant = r < 0.45 ? '' : r < 0.75 ? '.a' : '.b'; // Variante c (dunkelgrau) wirkt zu düster
    put(`prop.city.house-${type}${variant}`, p.x, p.z, p.heading, 'mesh', undefined, -0.05);
    frontGarden(p, HOUSE_DIMS[type]);
  }

  function frontGarden(p: Plot, [mw, md]: [number, number]) {
    const hw = (mw * HOUSE_SCALE) / 2;
    const front = (md * HOUSE_SCALE) / 2; // Fassade (v)
    const edge = p.d / 2 - 0.4; // Grundstücksgrenze zur Straße (v)
    const at = (u: number, v: number) => t.plotPoint(p, u, v);
    // Blumen direkt vor der Fassade, an beiden Hausecken (Tür liegt je nach Haus woanders → Mitte frei)
    const colour = Math.floor(rand() * 3) * 3;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const [x, z] = at(side * (hw - 0.6 - k * 0.9), front + 0.7);
        put(FLOWERS[colour + Math.floor(rand() * 3)], x, z, rand() * 360, 'none');
      }
    }
    const style = Math.floor(rand() * 4);
    if (style === 0) {
      // Hecke an den vorderen Grundstücksecken
      for (const side of [-1, 1]) for (let u = p.w / 2 - 0.8; u > p.w / 2 - 4.5; u -= 1.2) {
        const [x, z] = at(side * u, edge);
        put('prop.nature.bush-small', x, z, rand() * 360, 'none', 1.3);
      }
    } else if (style === 1) {
      // kleiner Baum im Vorgarten + Büsche
      const side = rand() < 0.5 ? -1 : 1;
      const [x, z] = at(side * (p.w / 2 - 2), edge - 1.2);
      put(pick(['prop.nature.tree-cone', 'prop.nature.tree-round', 'prop.nature.tree-oak-dark']), x, z, rand() * 360, 'trunk', 0.55 + rand() * 0.15);
      const [bx, bz] = at(-side * (p.w / 2 - 1.5), edge - 0.6);
      put('prop.nature.bush-detailed', bx, bz, rand() * 360, 'none');
    } else if (style === 2) {
      // Blumentöpfe am Hauseingang-Bereich und Beet an der Grundstücksgrenze
      for (const side of [-1, 1]) {
        const [x, z] = at(side * (hw + 1.0), front + 0.8);
        planted(x, z, 0.8);
      }
      for (let u = -p.w / 2 + 1; u < p.w / 2 - 1; u += 1.6) {
        if (Math.abs(u) < 2.2) continue;
        const [x, z] = at(u, edge);
        put(pick(FLOWERS), x, z, rand() * 360, 'none');
      }
    } else {
      // Rasen mit großem Busch und Gräsern
      const [x, z] = at((rand() - 0.5) * (p.w - 4), edge - 1);
      put('prop.nature.bush-large', x, z, rand() * 360, 'none', 0.8);
      for (let k = 0; k < 3; k++) {
        const [gx, gz] = at((rand() - 0.5) * (p.w - 2), edge - rand() * 1.5);
        put(pick(['prop.nature.grass-leafs', 'prop.nature.plant-tall', 'prop.nature.grass']), gx, gz, rand() * 360, 'none');
      }
    }
    // Garten hinter dem Haus: mal ein Baum, mal ein Zaun (wie bisher), mal Beete
    const back = rand();
    if (back < 0.45) {
      for (const u of [-4.2, 4.2]) {
        const [bx, bz] = at(u, -p.d / 2 - 0.3);
        put('prop.city.fence-4', bx, bz, p.heading, 'box', 0.55);
      }
    }
    if (back > 0.3) {
      const [bx, bz] = at((rand() - 0.5) * (p.w - 5), -p.d / 2 + 1.2);
      put(pick(['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-detailed-dark', 'prop.nature.tree-cone']), bx, bz, rand() * 360, 'trunk', 0.6 + rand() * 0.2);
    }
  }

}

/**
 * Fassadenfarbe je Geschäftshaus (Kenney-Varianten, gleiche Geometrie): '' Weiß/Grau, '.a' Apricot, '.b' Backstein.
 * Nicht zufällig, sondern ruhig verteilt: etwa die Hälfte bleibt weiß, die farbigen Häuser stehen nie direkt
 * neben einem Haus derselben Farbe, und Apricot und Backstein wechseln sich ab. Ohne rand(), damit alle
 * übrigen Platzierungen der Stadt gleich bleiben.
 */
function shopFacades(plots: Plot[]): Map<Plot, string> {
  const out = new Map<Plot, string>();
  const share: Record<string, number> = { '': 0.5, '.a': 0.27, '.b': 0.23 };
  const count: Record<string, number> = { '': 0, '.a': 0, '.b': 0 };
  // von West nach Ost, damit Nachbarn nacheinander entschieden werden
  const order = [...plots].sort((p, q) => p.x - q.x || p.z - q.z);
  order.forEach((p, i) => {
    let best = '';
    let bestCost = Infinity;
    for (const c of ['', '.a', '.b']) {
      let cost = (count[c] + 1) / (i + 1) - share[c]; // Abweichung vom Zielanteil
      for (const [q, cq] of out) {
        const dist = Math.hypot(q.x - p.x, q.z - p.z);
        if (dist > 26) continue;
        if (cq === c) cost += c === '' ? 0.4 * (1 - dist / 26) : 3 * (1 - dist / 26);
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    out.set(p, best);
    count[best]++;
  });
  return out;
}

/** Geschäftshäuser (City Kit Commercial) auf allen Ladengrundstücken, mit Markisen, Töpfen, Müllcontainern */
export function shopsOnPlots(t: TerrainModel, rand: () => number, put: Put): void {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const planted = (x: number, z: number, scale = 1) => plantedPot(put, rand, x, z, scale);
  const facade = shopFacades(t.plots.filter((p) => p.kind === 'shops'));
  for (const p of t.plots) {
    if (p.kind !== 'shops') continue;
    const type = pick(Object.keys(SHOP_DIMS));
    const [w, d] = SHOP_DIMS[type];
    const s = Math.min(SHOP_SCALE, (p.w - 0.5) / w, (p.d - 0.5) / d);
    const landmark = Math.hypot(p.x - LANDMARK.x, p.z - LANDMARK.z) < 3;
    if (landmark) put(LANDMARK.asset, p.x, p.z, p.heading, 'mesh', LANDMARK.scale / SHOP_SCALE, -0.05);
    else put(`prop.shop.building-${type}${facade.get(p)}`, p.x, p.z, p.heading, 'mesh', s / SHOP_SCALE, -0.05);
    // Töpfe und Müllcontainer richten sich nach dem tatsächlich gebauten Haus
    const front = landmark ? (LANDMARK.d * LANDMARK.scale) / 2 : (d * s) / 2;
    const width = landmark ? LANDMARK.w * LANDMARK.scale : w * s;
    // rand() wird für jedes Grundstück gleich oft gezogen, damit der Rest der Stadt unverändert bleibt;
    // das Hochhaus hat einen eigenen Eingang und bekommt keine Markise
    if (rand() < 0.7 && !landmark) {
      // Markise liegt im Modell bei z = 0.1 … 0.25 vor ihrem Ursprung → Ursprung an die Fassade
      const wide = width > 11;
      const [x, z] = t.plotPoint(p, 0, front - 0.1 * s);
      put(wide ? 'prop.shop.awning-wide' : 'prop.shop.awning', x, z, p.heading, 'none', s / SHOP_SCALE);
    }
    if (rand() < 0.6) {
      for (const side of [-1, 1]) {
        const [x, z] = t.plotPoint(p, side * (width / 2 - 0.6), front + 0.7);
        planted(x, z, 0.7);
      }
    }
    if (rand() < 0.3) {
      const [x, z] = t.plotPoint(p, (rand() - 0.5) * (width - 4), -front - 1.6);
      put('prop.street.dumpster', x, z, p.heading + 90, 'box');
    }
  }

}

/**
 * Straßenlaternen an allen Straßen und der Promenade, Ampeln und Schilder an Kreuzungen.
 * `skip` schließt Bereiche aus (z. B. Plätze mit eigener Beleuchtung), `litPaths` sind beleuchtete Fußwege.
 */
export function streetFurniture(t: TerrainModel, rand: () => number, put: Put, skip: (x: number, z: number, margin?: number) => boolean, litPaths: string[] = []): void {
  // Laternen
  const nearJunction = (x: number, z: number, road: Road, extra: number) => t.roadHits(x, z, 14, road).some((h) => h.dist < h.road.half + extra);
  for (const road of t.roads) {
    const kind = road.def.kind;
    if (kind === 'avenue' || kind === 'street') {
      // zwischen den Alleebäumen (Bäume bei i = 4, 12, 20 …), abwechselnd links und rechts, alle 32 m
      for (let i = 12, n = 0; i < road.pts.length - 2; i += 16, n++) {
        const side = n % 2 === 0 ? 1 : -1;
        const { x, z, nx, nz } = edgePoint(road, i, side, road.width / 2 + 0.45); // an der Bordsteinkante
        if (nearJunction(x, z, road, 3) || skip(x, z, 2)) continue;
        put(kind === 'avenue' ? 'prop.street.light-curved' : 'prop.street.light-square', x, z, angleOf(nx * side, nz * side), 'trunk');
      }
    } else if (kind === 'promenade') {
      // landseitig, Arm über den Weg
      for (let i = 6; i < road.pts.length - 2; i += 11) {
        const a = edgePoint(road, i, 1, 0);
        const side = t.coastDistance(a.x + a.nx * 4, a.z + a.nz * 4) > t.coastDistance(a.x - a.nx * 4, a.z - a.nz * 4) ? 1 : -1;
        const { x, z, nx, nz } = edgePoint(road, i, side, road.half + 0.5);
        if (nearJunction(x, z, road, 1)) continue;
        put('prop.street.light-curved', x, z, angleOf(nx * side, nz * side), 'trunk');
      }
    } else if (litPaths.includes(road.def.id)) {
      for (let i = 5; i < road.pts.length - 2; i += 14) {
        const { x, z, nx, nz } = edgePoint(road, i, 1, road.half + 0.5);
        put('prop.street.light-curved', x, z, angleOf(nx, nz), 'trunk');
      }
    }
  }

  // ---------- Kreuzungen: Ampeln, Stopp- und Straßennamenschilder ----------
  for (const j of findJunctions(t)) {
    const major = j.roads.filter((r) => r.def.kind === 'avenue');
    const streets = j.roads.filter((r) => r.def.kind === 'street');
    if (major.length === 0 && streets.length < 2) continue;
    if (skip(j.x, j.z, 6)) continue;
    if (major.length > 0 && j.roads.length >= 2) {
      // Ampeln an zwei gegenüberliegenden Ecken
      const [a, b] = [j.roads[0], j.roads[1]];
      for (const s of [1, -1]) {
        const c = corner(j, a, b, s, s);
        if (c && !onCarriageway(t, c.x, c.z)) put('prop.street.traffic-light', c.x, c.z, angleOf(j.x - c.x, j.z - c.z) + 90, 'trunk');
      }
    } else {
      // Straßennamenschild an einer Ecke
      if (rand() < 0.6) {
        const c = corner(j, j.roads[0], j.roads[1], rand() < 0.5 ? 1 : -1, rand() < 0.5 ? 1 : -1);
        if (c && !onCarriageway(t, c.x, c.z)) put('prop.street.road-sign-street', c.x, c.z, angleOf(j.x - c.x, j.z - c.z) + 45, 'trunk');
      }
    }
    // Stoppschild, wo eine Nebenstraße auf eine Hauptstraße ohne Ampel trifft – hier: Straßenende an Straße
    for (const r of streets) {
      const end = r.def.loop ? null : endAt(r, j.x, j.z);
      if (!end || major.length > 0 || rand() < 0.4) continue;
      const other = j.roads.find((o) => o !== r)!;
      const { tx, tz } = end;
      const rx = -tz;
      const rz = tx;
      const x = j.x - tx * (other.half + 1.2) + rx * (r.width / 2 + r.sidewalk * 0.6);
      const z = j.z - tz * (other.half + 1.2) + rz * (r.width / 2 + r.sidewalk * 0.6);
      if (onCarriageway(t, x, z)) continue;
      put('prop.street.road-sign-stop', x, z, angleOf(-tx, -tz) + 90, 'trunk');
    }
  }

}

/** Punkt am Straßenrand: Index i, Seite (+1/−1), Abstand von der Mitte; liefert auch die Normale nach außen */
function edgePoint(road: Road, i: number, side: number, off: number) {
  const a = road.pts[i];
  const b = road.pts[Math.min(i + 1, road.pts.length - 1)];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const nx = -(b.z - a.z) / l;
  const nz = (b.x - a.x) / l;
  return { x: a.x + nx * side * off, z: a.z + nz * side * off, nx, nz };
}

interface Junction {
  x: number;
  z: number;
  roads: Road[];
}

/** Kreuzungen und Einmündungen: Stellen, an denen sich zwei Straßen-Mittellinien treffen */
function findJunctions(t: TerrainModel): Junction[] {
  const out: Junction[] = [];
  for (const road of t.roads) {
    if (road.def.kind === 'path' || road.def.kind === 'promenade') continue;
    for (const p of road.pts) {
      for (const h of t.roadHits(p.x, p.z, 2, road)) {
        if (h.dist > 1.2 || h.road.def.kind === 'path' || h.road.def.kind === 'promenade') continue;
        const near = out.find((j) => Math.hypot(j.x - p.x, j.z - p.z) < 10);
        if (near) {
          for (const r of [road, h.road]) if (!near.roads.includes(r)) near.roads.push(r);
        } else out.push({ x: p.x, z: p.z, roads: [road, h.road] });
      }
    }
  }
  return out;
}

/** Richtung einer Straße an der Kreuzung (Einheitsvektor) */
function dirAt(r: Road, x: number, z: number): { dx: number; dz: number } {
  let best = 0;
  let bd = Infinity;
  r.pts.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  const a = r.pts[Math.max(0, best - 2)];
  const b = r.pts[Math.min(r.pts.length - 1, best + 2)];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
}

/** Endet die Straße an dieser Kreuzung? Dann Fahrtrichtung zur Kreuzung hin */
function endAt(r: Road, x: number, z: number): { tx: number; tz: number } | null {
  const first = r.pts[0];
  const last = r.pts[r.pts.length - 1];
  const pick = Math.hypot(first.x - x, first.z - z) < 12 ? 0 : Math.hypot(last.x - x, last.z - z) < 12 ? r.pts.length - 1 : -1;
  if (pick < 0) return null;
  const a = r.pts[pick === 0 ? 4 : r.pts.length - 5];
  const b = r.pts[pick];
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { tx: (b.x - a.x) / l, tz: (b.z - a.z) / l };
}

/** Gehweg-Ecke einer Kreuzung (sa: Seite entlang a, sb: Seite quer zu a) */
function corner(j: Junction, a: Road, b: Road, sa: number, sb: number): { x: number; z: number } | null {
  const da = dirAt(a, j.x, j.z);
  const along = (b.width / 2 + b.half) / 2;
  const across = (a.width / 2 + a.half) / 2;
  const x = j.x + da.dx * sa * along + -da.dz * sb * across;
  const z = j.z + da.dz * sa * along + da.dx * sb * across;
  return { x, z };
}

function onCarriageway(t: TerrainModel, x: number, z: number): boolean {
  return t.roadHits(x, z, 12).some((h) => h.dist < h.road.width / 2 + 0.3);
}
