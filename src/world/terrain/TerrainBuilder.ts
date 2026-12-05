import * as THREE from 'three';
import { Groups, groups, RAPIER } from '../../core/Physics';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, makeNoise, smoothstep } from './noise';
import { polySigned, type Road, type TerrainModel } from './TerrainModel';

/** Farbpalette der Landschaft (weiche Cartoon-Töne) */
const PAL = {
  grassA: new THREE.Color('#86bd5c'),
  grassB: new THREE.Color('#a5cb6a'),
  park: new THREE.Color('#92c460'),
  forest: new THREE.Color('#5f9a48'),
  sand: new THREE.Color('#f1dca4'),
  sandWet: new THREE.Color('#d8bf86'),
  seabed: new THREE.Color('#9fb79a'),
  rock: new THREE.Color('#b5a998'),
  rockDark: new THREE.Color('#968a7c'),
  dirt: new THREE.Color('#d5ae78'),
  road: new THREE.Color('#8c8f94'),
  plaza: new THREE.Color('#d9d0c2'),
  concrete: new THREE.Color('#c9c7c0'),
};

const CHUNK = 48;

export interface BuiltTerrain {
  /** Sichtbare Geländestücke (eigene Gruppe) */
  group: THREE.Group;
  /** Straßen, Gehwege, Plätze (bekommen Mesh-Kollision) */
  roads: THREE.Group;
  /** Höhenfeld-Kollision (in Insel-Koordinaten, Mitte des Rasters) */
  heightfield: { desc: RAPIER.ColliderDesc; center: THREE.Vector3 };
}

const nextFrame = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

/**
 * Erzeugt aus einem TerrainModel die Darstellung und Kollision.
 * Wird in Abschnitten über mehrere Frames berechnet, damit das Nachladen auf dem Handy nicht ruckelt.
 */
export async function buildTerrain(model: TerrainModel): Promise<BuiltTerrain> {
  const cell = model.def.cell;
  const nx = Math.round((model.maxX - model.minX) / cell);
  const nz = Math.round((model.maxZ - model.minZ) / cell);
  const W = nx + 1;
  const H = new Float32Array(W * (nz + 1));
  const info = new Float32Array(W * (nz + 1) * 4); // sand, road, dirt, surface-id
  const surfaceIds = { plaza: 1, paving: 2, park: 3, forest: 4, sand: 5, concrete: 6 } as const;
  let t0 = performance.now();
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const s = model.sample(model.minX + i * cell, model.minZ + j * cell);
      const k = j * W + i;
      H[k] = s.h;
      info[k * 4] = s.sand;
      info[k * 4 + 1] = s.road;
      info[k * 4 + 2] = s.dirt;
      info[k * 4 + 3] = s.surface ? surfaceIds[s.surface] : 0;
    }
    if (performance.now() - t0 > 12) {
      await nextFrame();
      t0 = performance.now();
    }
  }

  // Farben + Normalen
  const noise = makeNoise(model.def.seed + 11);
  const colors = new Float32Array(W * (nz + 1) * 3);
  const normals = new Float32Array(W * (nz + 1) * 3);
  const c = new THREE.Color();
  const tmp = new THREE.Color();
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * W + i;
      const hl = H[j * W + Math.max(0, i - 1)];
      const hr = H[j * W + Math.min(nx, i + 1)];
      const hd = H[Math.max(0, j - 1) * W + i];
      const hu = H[Math.min(nz, j + 1) * W + i];
      const n = new THREE.Vector3(hl - hr, 2 * cell, hd - hu).normalize();
      normals.set([n.x, n.y, n.z], k * 3);
      const x = model.minX + i * cell;
      const z = model.minZ + j * cell;
      const h = H[k];
      const v = fbm(noise, x / 18, z / 18, 3);
      const surf = info[k * 4 + 3];
      // Gras mit Farbvariation
      c.copy(PAL.grassA).lerp(PAL.grassB, 0.5 + 0.5 * v);
      if (surf === surfaceIds.park) c.lerp(PAL.park, 0.5);
      if (surf === surfaceIds.forest) c.lerp(PAL.forest, 0.75);
      // Sand (Strand + unter Wasser)
      let sand = Math.max(info[k * 4], surf === surfaceIds.sand ? 1 : 0);
      sand *= 1 - smoothstep(3.0, 4.2, h);
      tmp.copy(PAL.sand).lerp(PAL.sandWet, smoothstep(0.6, -0.2, h));
      if (h < -0.4) tmp.lerp(PAL.seabed, smoothstep(-0.4, -7, h));
      c.lerp(tmp, Math.min(1, sand));
      // Fels an steilen Hängen
      const rock = smoothstep(0.86, 0.72, n.y);
      if (rock > 0) c.lerp(tmp.copy(PAL.rock).lerp(PAL.rockDark, 0.5 + 0.5 * v), rock);
      // Wege, Straßenränder, Plätze
      c.lerp(PAL.dirt, info[k * 4 + 2] * 0.9);
      c.lerp(PAL.road, info[k * 4 + 1]);
      if (surf === surfaceIds.plaza || surf === surfaceIds.paving) c.lerp(PAL.plaza, 0.85);
      if (surf === surfaceIds.concrete) c.lerp(PAL.concrete, 0.9);
      c.multiplyScalar(1 + 0.05 * v);
      colors.set([c.r, c.g, c.b], k * 3);
    }

  // Meshes in Stücken (Frustum-Culling), tiefe Unterwasserstücke weglassen
  const group = new THREE.Group();
  group.name = 'terrain';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  for (let cj = 0; cj < nz; cj += CHUNK)
    for (let ci = 0; ci < nx; ci += CHUNK) {
      const cw = Math.min(CHUNK, nx - ci);
      const ch = Math.min(CHUNK, nz - cj);
      let maxH = -Infinity;
      for (let j = cj; j <= cj + ch; j++) for (let i = ci; i <= ci + cw; i++) maxH = Math.max(maxH, H[j * W + i]);
      if (maxH < -5) continue;
      const pos = new Float32Array((cw + 1) * (ch + 1) * 3);
      const nor = new Float32Array(pos.length);
      const col = new Float32Array(pos.length);
      let p = 0;
      for (let j = cj; j <= cj + ch; j++)
        for (let i = ci; i <= ci + cw; i++) {
          const k = j * W + i;
          pos.set([model.minX + i * cell, H[k], model.minZ + j * cell], p);
          nor.set(normals.subarray(k * 3, k * 3 + 3), p);
          col.set(colors.subarray(k * 3, k * 3 + 3), p);
          p += 3;
        }
      const idx: number[] = [];
      for (let j = 0; j < ch; j++)
        for (let i = 0; i < cw; i++) {
          const a = j * (cw + 1) + i;
          const b = a + 1;
          const d = a + cw + 1;
          const e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  group.userData.collider = 'terrain';

  // Höhenfeld: Rapier erwartet die Höhen spaltenweise (Zeilen = z, Spalten = x)
  const hf = new Float32Array((nz + 1) * (nx + 1));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) hf[i * (nz + 1) + j] = H[j * W + i];
  const desc = RAPIER.ColliderDesc.heightfield(nz, nx, hf, { x: nx * cell, y: 1, z: nz * cell })
    .setCollisionGroups(groups(Groups.WORLD, 0xffff))
    .setFriction(0.9);
  const center = new THREE.Vector3((model.minX + model.maxX) / 2, 0, (model.minZ + model.maxZ) / 2);

  await nextFrame();
  const roads = buildRoads(model);
  return { group, roads, heightfield: { desc, center } };
}

/** Grobes Fernmodell aus denselben Daten (für Inseln, die gerade nicht geladen sind) */
export function buildTerrainProxy(model: TerrainModel, cell = 12): THREE.Mesh {
  const nx = Math.ceil((model.maxX - model.minX) / cell);
  const nz = Math.ceil((model.maxZ - model.minZ) / cell);
  const g = new THREE.PlaneGeometry(nx * cell, nz * cell, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((model.minX + model.maxX) / 2, 0, (model.minZ + model.maxZ) / 2);
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const s = model.sample(pos.getX(i), pos.getZ(i));
    pos.setY(i, s.h);
    c.copy(PAL.grassA).lerp(PAL.sand, Math.min(1, s.sand * (1 - smoothstep(3, 4.2, s.h)))).lerp(PAL.road, s.road);
    if (s.surface === 'forest') c.lerp(PAL.forest, 0.7);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  m.name = 'terrain-proxy';
  return m;
}

// ------------------------------------------------------------------ Straßen

const ROAD_MAT = () => ({
  asphalt: new THREE.MeshStandardMaterial({ color: '#5b6372', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  promenade: new THREE.MeshStandardMaterial({ color: '#e3d6c1', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  sidewalk: new THREE.MeshStandardMaterial({ color: '#d8d3ca', roughness: 0.7 }),
  curb: new THREE.MeshStandardMaterial({ color: '#b9b4ab', roughness: 0.7, side: THREE.DoubleSide }),
  marking: new THREE.MeshStandardMaterial({ color: '#fbf6e9', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  quayWall: new THREE.MeshStandardMaterial({ color: '#a8a49b', roughness: 0.85, side: THREE.DoubleSide }),
  quayEdge: new THREE.MeshStandardMaterial({ color: '#e6e1d6', roughness: 0.7, side: THREE.DoubleSide }),
  wood: new THREE.MeshStandardMaterial({ color: '#8a5f40', roughness: 0.8, side: THREE.DoubleSide }),
  post: new THREE.MeshStandardMaterial({ color: '#6b4a33', roughness: 0.85 }),
});

class GeoBuf {
  pos: number[] = [];
  idx: number[] = [];
  quad(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, d: THREE.Vector3Like): void {
    const o = this.pos.length / 3;
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    // a-b vorne, c-d hinten → zwei Dreiecke, Vorderseite nach oben/außen
    this.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  mesh(mat: THREE.Material, name: string): THREE.Mesh | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.receiveShadow = true;
    return m;
  }
}

function buildRoads(model: TerrainModel): THREE.Group {
  const mats = ROAD_MAT();
  const asphalt = new GeoBuf();
  const prom = new GeoBuf();
  const walk = new GeoBuf();
  const curb = new GeoBuf();
  const mark = new GeoBuf();
  const V = (x: number, y: number, z: number) => ({ x, y, z });
  const CURB = 0.14;

  const blockedBy = (road: Road, x: number, z: number, pad: number) =>
    model.roadHits(x, z, 12, road).some((h) => h.road.def.kind !== 'path' && h.dist < h.road.width / 2 + pad);

  for (const road of model.roads) {
    if (road.def.kind === 'path') continue; // Pfade sind Teil der Geländefarbe (weiche Ränder)
    const pts = road.pts;
    const n = pts.length;
    const loop = road.def.loop ?? false;
    const segs = loop ? n : n - 1;
    const normal = (i: number) => {
      const a = pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const b = pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
    };
    const hw = road.width / 2;
    const buf = road.def.kind === 'promenade' ? prom : asphalt;
    for (let s = 0; s < segs; s++) {
      const i = s;
      const j = (s + 1) % n;
      const a = pts[i];
      const b = pts[j];
      const na = normal(i);
      const nb = normal(j);
      buf.quad(V(a.x + na.x * hw, a.h, a.z + na.z * hw), V(a.x - na.x * hw, a.h, a.z - na.z * hw), V(b.x + nb.x * hw, b.h, b.z + nb.z * hw), V(b.x - nb.x * hw, b.h, b.z - nb.z * hw));
      // Gehwege mit Bordstein, Lücken an Kreuzungen
      if (road.sidewalk > 0) {
        for (const side of [1, -1]) {
          const ia = hw * side;
          const oa = (hw + road.sidewalk) * side;
          const midA = { x: a.x + na.x * (ia + oa) * 0.5, z: a.z + na.z * (ia + oa) * 0.5 };
          const midB = { x: b.x + nb.x * (ia + oa) * 0.5, z: b.z + nb.z * (ia + oa) * 0.5 };
          if (blockedBy(road, midA.x, midA.z, 0.5) || blockedBy(road, midB.x, midB.z, 0.5)) continue;
          const pIa = V(a.x + na.x * ia, a.h + CURB, a.z + na.z * ia);
          const pOa = V(a.x + na.x * oa, a.h + CURB, a.z + na.z * oa);
          const pIb = V(b.x + nb.x * ia, b.h + CURB, b.z + nb.z * ia);
          const pOb = V(b.x + nb.x * oa, b.h + CURB, b.z + nb.z * oa);
          if (side > 0) walk.quad(pOa, pIa, pOb, pIb);
          else walk.quad(pIa, pOa, pIb, pOb);
          // Bordsteinkante zur Fahrbahn und Außenkante zum Gelände
          const dIa = V(pIa.x, a.h, pIa.z);
          const dIb = V(pIb.x, b.h, pIb.z);
          const dOa = V(pOa.x, a.h - 0.4, pOa.z);
          const dOb = V(pOb.x, b.h - 0.4, pOb.z);
          if (side > 0) {
            curb.quad(pIa, pIb, dIa, dIb);
            curb.quad(pOb, pOa, dOb, dOa);
          } else {
            curb.quad(pIb, pIa, dIb, dIa);
            curb.quad(pOa, pOb, dOa, dOb);
          }
        }
      }
      // Mittellinie gestrichelt (3 m Strich, 3 m Lücke), nicht auf Kreuzungen
      if (road.def.kind === 'avenue' || road.def.kind === 'street') {
        if (s % 3 === 0 && !blockedBy(road, a.x, a.z, 3) && !blockedBy(road, b.x, b.z, 3)) {
          const w = 0.11;
          mark.quad(V(a.x + na.x * w, a.h + 0.015, a.z + na.z * w), V(a.x - na.x * w, a.h + 0.015, a.z - na.z * w), V(b.x + nb.x * w, b.h + 0.015, b.z + nb.z * w), V(b.x - nb.x * w, b.h + 0.015, b.z - nb.z * w));
        }
      }
    }
  }

  // Plätze und gepflasterte Flächen, Betonflächen (Hafen)
  const plaza = new GeoBuf();
  const concrete = new GeoBuf();
  for (const a of model.areas) {
    if (a.def.surface !== 'plaza' && a.def.surface !== 'paving' && a.def.surface !== 'concrete') continue;
    const target = a.def.surface === 'concrete' ? concrete : plaza;
    const step = 2;
    for (let x = a.minX; x < a.maxX; x += step)
      for (let z = a.minZ; z < a.maxZ; z += step) {
        const cx = x + step / 2;
        const cz = z + step / 2;
        if (polySigned(a.def.polygon, cx, cz) < 0.5) continue;
        const y = (px: number, pz: number) => model.height(px, pz) + 0.05;
        target.quad(V(x, y(x, z), z), V(x + step, y(x + step, z), z), V(x, y(x, z + step), z + step), V(x + step, y(x + step, z + step), z + step));
      }
  }

  // Kaimauern: senkrechte Betonwand zum Wasser + 3 m breiter Kai-Belag + helle Kante
  const wall = new GeoBuf();
  const edge = new GeoBuf();
  for (const q of model.quaySegs) {
    const dl = Math.hypot(q.bx - q.ax, q.bz - q.az) || 1;
    // Segmente leicht verlängern, damit Ecken geschlossen sind
    const ex = ((q.bx - q.ax) / dl) * 0.4;
    const ez = ((q.bz - q.az) / dl) * 0.4;
    const A = (off: number, y: number) => V(q.ax - ex + q.nx * off, y, q.az - ez + q.nz * off);
    const B = (off: number, y: number) => V(q.bx + ex + q.nx * off, y, q.bz + ez + q.nz * off);
    wall.quad(A(0, q.top + 0.12), B(0, q.top + 0.12), A(0, q.depth - 0.5), B(0, q.depth - 0.5));
    concrete.quad(A(3.4, q.top + 0.05), B(3.4, q.top + 0.05), A(0.5, q.top + 0.05), B(0.5, q.top + 0.05));
    edge.quad(A(0.5, q.top + 0.12), B(0.5, q.top + 0.12), A(0, q.top + 0.12), B(0, q.top + 0.12));
    edge.quad(A(0.5, q.top + 0.12), B(0.5, q.top + 0.12), A(0.5, q.top + 0.0), B(0.5, q.top + 0.0));
  }

  // Holzstege: Bohlenbelag, seitliche Balken, Pfähle bis zum Grund
  const deck = new GeoBuf();
  const beams = new GeoBuf();
  const posts: THREE.BufferGeometry[] = [];
  const deckUV: number[] = [];
  for (const p of model.def.piers ?? []) {
    let run = 0;
    for (let k = 0; k < p.points.length - 1; k++) {
      const [ax, az] = p.points[k];
      const [bx, bz] = p.points[k + 1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l;
      const nz = (bx - ax) / l;
      const hw = p.width / 2;
      const y = p.top;
      deck.quad(V(ax + nx * hw, y, az + nz * hw), V(ax - nx * hw, y, az - nz * hw), V(bx + nx * hw, y, bz + nz * hw), V(bx - nx * hw, y, bz - nz * hw));
      deckUV.push(0, run / 2, p.width / 2, run / 2, 0, (run + l) / 2, p.width / 2, (run + l) / 2);
      for (const side of [1, -1]) {
        const o = hw * side;
        const pa = V(ax + nx * o, y, az + nz * o);
        const pb = V(bx + nx * o, y, bz + nz * o);
        const qa = V(pa.x, y - 0.35, pa.z);
        const qb = V(pb.x, y - 0.35, pb.z);
        if (side > 0) beams.quad(pa, pb, qa, qb);
        else beams.quad(pb, pa, qb, qa);
        for (let t = k === 0 ? 0 : 4 - (run % 4); t <= l; t += 4) {
          const px = ax + ((bx - ax) / l) * t + nx * (o - 0.15 * side);
          const pz = az + ((bz - az) / l) * t + nz * (o - 0.15 * side);
          const ground = model.height(px, pz);
          const len = y - ground + 0.3;
          const c = new THREE.CylinderGeometry(0.17, 0.2, len, 7);
          c.translate(px, y + 0.3 - len / 2, pz);
          posts.push(c.toNonIndexed());
        }
      }
      run += l;
    }
  }

  const g = new THREE.Group();
  g.name = 'roads';
  const parts: [GeoBuf, THREE.Material, string][] = [
    [asphalt, mats.asphalt, 'asphalt'],
    [prom, mats.promenade, 'promenade'],
    [walk, mats.sidewalk, 'sidewalk'],
    [curb, mats.curb, 'curb'],
    [mark, mats.marking, 'marking'],
    [plaza, makePavingMaterial(), 'plaza'],
    [concrete, makeConcreteMaterial(), 'concrete'],
    [wall, mats.quayWall, 'quay-wall'],
    [edge, mats.quayEdge, 'quay-edge'],
    [deck, makePlankMaterial(), 'pier-deck'],
    [beams, mats.wood, 'pier-beams'],
  ];
  for (const [b, m, name] of parts) {
    const mesh = b.mesh(m, name);
    if (!mesh) continue;
    if (name === 'marking') mesh.userData.collider = 'none';
    if (name === 'pier-deck') mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(deckUV, 2));
    if (name === 'plaza' || name === 'concrete') {
      const scale = name === 'concrete' ? 8 : 4;
      // UVs aus Weltkoordinaten (Muster wiederholt sich alle 4 m)
      const pos = mesh.geometry.getAttribute('position');
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) uv.set([pos.getX(i) / scale, pos.getZ(i) / scale], i * 2);
      mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    g.add(mesh);
  }
  for (const mk of model.def.markings ?? []) {
    const geo = new THREE.PlaneGeometry(mk.size, mk.size);
    geo.rotateX(-Math.PI / 2);
    geo.translate(mk.x, model.height(mk.x, mk.z) + 0.08, mk.z);
    const m = new THREE.Mesh(geo, makeHelipadMaterial());
    m.name = 'marking-helipad';
    m.userData.collider = 'none';
    m.receiveShadow = true;
    g.add(m);
  }
  if (posts.length) {
    const merged = mergeGeometries(posts, false);
    posts.forEach((p) => p.dispose());
    const m = new THREE.Mesh(merged, mats.post);
    m.name = 'pier-posts';
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Betonplatten (Hafen): 8 × 8 m Kachel mit 2 × 2 Platten, Fugen und leichten Flecken */
function makeConcreteMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a9a69f';
  g.fillRect(0, 0, 512, 512);
  const tones = ['#cfccc5', '#c8c5bd', '#d4d1ca', '#c4c1b9'];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      g.fillStyle = tones[(i * 2 + j) % tones.length];
      g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
      for (let k = 0; k < 14; k++) {
        g.fillStyle = `rgba(150,145,135,${0.05 + rnd() * 0.06})`;
        g.beginPath();
        g.ellipse(i * 256 + 20 + rnd() * 216, j * 256 + 20 + rnd() * 216, 10 + rnd() * 40, 8 + rnd() * 26, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}

/** Hubschrauber-Landeplatz: gelber Kreis mit H (Bodenmarkierung) */
function makeHelipadMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 512);
  g.strokeStyle = '#f2c94c';
  g.lineWidth = 26;
  g.beginPath();
  g.arc(256, 256, 216, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fbf6e9';
  g.fillRect(166, 136, 46, 240);
  g.fillRect(300, 136, 46, 240);
  g.fillRect(166, 233, 180, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}

/** Holzbohlen für Stege (u quer, v entlang; 1 Kachel = 2 m Steglänge) */
function makePlankMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6e4b33';
  g.fillRect(0, 0, 256, 256);
  const tones = ['#b07a52', '#a8724b', '#b8835a', '#a06c47', '#ad7850'];
  for (let k = 0; k < 8; k++) {
    g.fillStyle = tones[k % tones.length];
    g.fillRect(0, k * 32 + 2, 256, 28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide });
}

/** Helles Pflaster mit leichten Farbunterschieden (prozedurale Textur) */
function makePavingMaterial(): THREE.MeshStandardMaterial {
  // 4 × 4 m Kachel mit Steinen im Verband (ca. 0,5 × 0,8 m), geringe Kontraste
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b8ab97';
  g.fillRect(0, 0, 512, 512);
  const tones = ['#d6c9b4', '#cfc1aa', '#dacdb9', '#c9baa2', '#d2c4ae'];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rowH = 64;
  const stoneW = 102;
  for (let row = 0; row < 512 / rowH; row++) {
    const off = row % 2 ? stoneW / 2 : 0;
    for (let x = -stoneW; x < 512 + stoneW; x += stoneW) {
      g.fillStyle = tones[Math.floor(rnd() * tones.length)];
      g.beginPath();
      g.roundRect(x + off + 2, row * rowH + 2, stoneW - 4, rowH - 4, 9);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}
