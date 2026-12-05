import type { TerrainDef, V2 } from '../terrain/TerrainDef';
import type { TerrainModel } from '../terrain/TerrainModel';
import { housesOnPlots, plantedPot, shopsOnPlots, streetFurniture, type Put } from './cityDetails';
import { flowerPatches } from './cityIsland';
import { FOREST_FLOOR, realPlants } from './plants';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { rng, scatterTerrain } from './scatter';

/*
 * Strandinsel, ca. 480 × 360 m, nördlich der Stadt – nur übers Wasser oder aus der Luft erreichbar.
 *
 *              Felsige Nordküste ── Kiefernwald ── Aussichtshügel (Gipfelplatz)
 *   Zeltplatz (W)          Waldwege                      Felsküste (NO)
 *   Strandsiedlung ── Inselstraße ──────────────────────── Palmenbucht mit Steg (O)
 *        Café-Zeile    Strandpromenade mit Kiosken, Bänken, Laternen
 *                      Badebucht (breiter Sandstrand) mit Strandsteg  ↓ Richtung Stadt
 *
 * Koordinaten lokal: x = Osten, z = Süden (−z = Norden).
 */

const LAND = 2.0;

const SUMMIT: V2[] = [[-30, -112], [-10, -112], [-10, -94], [-30, -94]];
const CAMP: V2[] = [[-214, -78], [-184, -84], [-176, -52], [-206, -44]];
const FOREST: V2[] = [[-150, -150], [-60, -168], [40, -160], [110, -140], [120, -90], [60, -50], [-20, -36], [-100, -48], [-160, -90]];
const COVE: V2[] = [[160, -10], [212, -14], [214, 90], [160, 84]];

const terrain: TerrainDef = {
  seed: 7781,
  cell: 2.5,
  margin: 70,
  land: LAND,
  beach: 8,
  coastNoise: 4,
  noise: { amp: 0.6, scale: 70 },
  coast: [
    // Nordküste (felsig)
    [-200, -150], [-150, -172], [-80, -180], [-10, -172], [60, -178], [130, -168], [190, -145],
    // Nordosten: Felsküste
    [226, -105], [240, -45], [236, -8],
    // Palmenbucht (nach Osten offen)
    [206, -2], [184, 20], [180, 50], [198, 72], [236, 82],
    // Südosten
    [230, 122], [195, 158], [150, 170],
    // Badebucht (nach Süden offen, zur Stadt hin)
    [110, 150], [70, 128], [20, 118], [-30, 120], [-75, 134], [-105, 152],
    // Südwesten und Westen
    [-140, 172], [-195, 160], [-232, 122], [-242, 60], [-228, 10], [-240, -40], [-236, -100],
  ],
  piers: [
    { id: 'beach-pier', points: [[20, 104], [20, 172]], width: 3, top: 1.7 },
    { id: 'cove-pier', points: [[184, 38], [214, 38]], width: 2.6, top: 1.6 },
  ],
  shore: [
    { x: 10, z: 140, r: 140, beach: 36 }, // Badebucht
    { x: 205, z: 40, r: 45, beach: 14 }, // Palmenbucht
    { x: -238, z: -60, r: 40, beach: 12 }, // Strand am Zeltplatz
    { x: 232, z: -80, r: 70, cliff: 0.9 }, // Felsküste Nordost
    { x: -40, z: -178, r: 120, cliff: 0.55 }, // felsige Nordküste
    { x: -230, z: 130, r: 45, cliff: 0.35 },
  ],
  hills: [
    { x: -20, z: -100, rx: 95, rz: 58, height: 22, rot: 8 }, // Aussichtshügel
    { x: 150, z: -70, rx: 50, rz: 38, height: 10 },
    { x: -175, z: -110, rx: 40, rz: 30, height: 6 },
  ],
  areas: [
    { id: 'summit', polygon: SUMMIT, surface: 'paving', flatten: true, blend: 8 },
    { id: 'camp', polygon: CAMP, surface: 'sand', flatten: true, blend: 8 },
    { id: 'forest', polygon: FOREST, surface: 'forest' },
  ],
  roads: [
    // Strandpromenade oberhalb der Badebucht
    { id: 'promenade', kind: 'promenade', points: [[-150, 104], [-110, 86], [-55, 76], [0, 72], [60, 76], [120, 88], [160, 106]] },
    // Strandsiedlung
    { id: 'village', kind: 'street', points: [[-175, 92], [-175, 14], [-70, 14]], plots: 'houses' },
    { id: 'village-b', kind: 'street', points: [[-120, 14], [-120, 92]], plots: 'houses' },
    // Café-Zeile zur Promenade
    { id: 'cafes', kind: 'street', points: [[-20, 14], [-20, 66]], plots: 'shops' },
    // Inselstraße bis zur Palmenbucht
    { id: 'island-road', kind: 'street', points: [[-70, 14], [-20, 14], [40, 24], [110, 22], [150, 30], [172, 36]] },
    // Wanderwege
    { id: 'summit-path', kind: 'path', points: [[40, 24], [20, -30], [0, -70], [-16, -88, 24.4]] },
    { id: 'ridge-path', kind: 'path', points: [[-24, -118, 24.4], [40, -135], [110, -122], [160, -92], [200, -60]] },
    { id: 'camp-path', kind: 'path', points: [[-175, 14], [-180, -20], [-192, -48]] },
    { id: 'forest-path', kind: 'path', points: [[-180, -20], [-140, -60], [-80, -80], [-36, -102, 24.4]] },
    { id: 'cove-path', kind: 'path', points: [[150, 30], [160, 0], [200, -40]] },
  ],
};

function beachProps(t: TerrainModel): PropPlacement[] {
  const rand = rng(781);
  const props: PropPlacement[] = [];
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const put: Put = (asset, x, z, heading, collider, scale, y = 0.02) => props.push({ asset, position: [x, y, z], heading, collider, ...(scale ? { scale } : {}) });
  /** Objekt auf dem Wasser: y = Höhe über dem Meer */
  const float = (asset: string, x: number, z: number, heading: number, y: number, collider: PropPlacement['collider'] = 'mesh') =>
    props.push({ asset, position: [x, y - Math.max(0, t.height(x, z)), z], heading, collider });
  const promenade = t.roads.find((r) => r.def.id === 'promenade')!;

  // ---------- Strandsiedlung und Café-Zeile (wie in der Stadt) ----------
  housesOnPlots(t, rand, put);
  shopsOnPlots(t, rand, put);
  streetFurniture(t, rand, put, () => false); // beleuchtet auch die Promenade (landseitig)

  // ---------- Strandpromenade: Bänke zum Meer, Kioske, Mülleimer, Palmen ----------
  const pts = promenade.pts;
  for (let i = 6; i < pts.length - 4; i += 3) {
    const a = pts[i];
    const b = pts[i + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const dx = (b.x - a.x) / l;
    const dz = (b.z - a.z) / l;
    // Normale zur Seeseite (Süden)
    let nx = -dz;
    let nz = dx;
    if (nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const sea = Math.atan2(nx, nz) * (180 / Math.PI);
    const off = promenade.half + 0.6;
    const k = (i - 6) / 3;
    if (k % 2 === 0) {
      put('prop.park.bench', a.x + nx * (off + 0.4), a.z + nz * (off + 0.4), sea + 180, 'box'); // Sitzfläche zeigt bei Heading 0 nach −z
      if (rand() < 0.5) put('prop.park.trash', a.x + nx * (off + 0.4) + dx * 1.8, a.z + nz * (off + 0.4) + dz * 1.8, sea, 'trunk');
    }
    // Landseite: Kioske und Palmen
    const lx = a.x - nx * (promenade.half + 3.2);
    const lz = a.z - nz * (promenade.half + 3.2);
    if (k % 6 === 3 && !t.plotAt(lx, lz, 3) && t.roadClearance(lx, lz) > 2) {
      put(pick(['prop.park.stall-drinks', 'prop.park.stall-food', 'prop.park.stall-food', 'prop.park.stall-drinks']), lx, lz, sea, 'box');
      put('prop.park.trash', lx + dx * 2.6, lz + dz * 2.6, sea, 'trunk');
    } else if (k % 3 === 1 && t.roadClearance(lx, lz) > 2 && !t.plotAt(lx, lz, 2)) {
      put(pick(['prop.nature.palm-tall', 'prop.nature.palm-detailed', 'prop.nature.palm-bend']), lx, lz, rand() * 360, 'trunk', 0.9 + rand() * 0.2);
    }
  }
  // Info-Kiosk und Toiletten am Steg
  put('prop.park.stall-information', 8, 64, 180, 'box');
  put('prop.park.stall-toilets', -36, 62, 180, 'box');
  for (const x of [-4, 34]) plantedPot(put, rand, x, 67, 1.2, 'trunk');

  // ---------- Badebucht: Sonnenschirme auf dem Sand ----------
  for (let n = 0, tries = 0; n < 34 && tries < 600; tries++) {
    const x = -100 + rand() * 230;
    const z = 80 + rand() * 50;
    const c = t.coastDistance(x, z);
    if (c < 5 || c > 26 || t.roadClearance(x, z) < 3 || Math.abs(x - 20) < 6) continue;
    if (props.some((p) => p.asset.startsWith('prop.shop.parasol') && Math.hypot(p.position[0] - x, p.position[2] - z) < 9)) continue;
    put(pick(['prop.shop.parasol-a', 'prop.shop.parasol-b']), x, z, rand() * 360, 'trunk');
    n++;
  }
  // Strandsteg: Laternen am Ende, Boot daneben
  put('prop.street.light-square', 21.9, 170, 270, 'trunk', undefined, 1.7 - Math.max(0, t.height(21.9, 170)));
  float('prop.harbor.rowboat-small', 14, 150, 10, -0.15, 'none');
  for (const z of [196, 214]) {
    float('prop.harbor.buoy', -40, z, 0, 0, 'none');
    float('prop.harbor.buoy', 80, z, 0, 0, 'none');
  }

  // ---------- Palmenbucht: Palmenhain, Kanus, Ruderboot ----------
  props.push(...scatterTerrain(t, { seed: 51, count: 22, within: COVE, assets: ['prop.nature.palm-tall', 'prop.nature.palm-bend', 'prop.nature.palm-detailed', 'prop.nature.palm-detailed-short', 'prop.nature.palm-short'], collider: 'trunk', spacing: 7, coast: 3, road: 2, maxSlope: 0.5 }));
  put('prop.nature.canoe', 180, 14, 160, 'box', undefined, 0.05);
  put('prop.nature.canoe', 184, 8, 150, 'box', undefined, 0.05);
  put('prop.nature.canoe-paddle', 178, 10, 70, 'none', undefined, 0.05);
  float('prop.harbor.rowboat-large', 206, 44, 90, -0.15, 'none');
  put('prop.street.light-square', 214, 39.3, 0, 'trunk', undefined, 1.6 - Math.max(0, t.height(214, 39.3)));
  put('prop.park.bench', 172, 54, 270, 'box');
  put('prop.nature.sign', 168, 30, 250, 'box');

  // ---------- Aussichtshügel: Gipfelplatz mit Bänken zum Meer ----------
  for (const x of [-26, -20, -14]) put('prop.park.bench', x, -95.5, 180, 'box');
  put('prop.park.trash', -11, -96, 180, 'trunk');
  put('prop.street.light-curved', -29, -110, 45, 'trunk');
  put('prop.nature.sign', -12, -110, 200, 'box');
  put('prop.nature.rock-tall-c', -36, -116, 20, 'mesh');

  // ---------- Zeltplatz am Weststrand ----------
  put('prop.nature.tent', -202, -70, 120, 'box');
  put('prop.nature.tent-small', -190, -76, 200, 'box');
  put('prop.nature.tent-small', -186, -60, 260, 'box');
  put('prop.nature.campfire', -195, -61, 0, 'none');
  put('prop.nature.log', -199, -57, 70, 'box');
  put('prop.nature.log', -191, -56, 110, 'box');
  put('prop.nature.log-stack', -208, -52, 30, 'box');
  put('prop.nature.canoe', -222, -62, 100, 'box');
  put('prop.nature.sign', -188, -44, 160, 'box');
  props.push(...scatterTerrain(t, { seed: 58, count: 18, within: [-238, -120, -150, -20], assets: ['prop.nature.pine-tall', 'prop.nature.pine-round', 'prop.nature.tree-pine', 'prop.nature.tree-oak'], collider: 'trunk', spacing: 8, road: 3, coast: 12 }).filter((p) => Math.hypot(p.position[0] + 195, p.position[2] + 62) > 22));

  // ---------- Kiefernwald auf dem Hügel ----------
  props.push(...scatterTerrain(t, { seed: 52, count: 150, within: FOREST, assets: ['prop.nature.pine-tall', 'prop.nature.pine-round', 'prop.nature.tree-pine', 'prop.nature.pine-small', 'prop.nature.tree-cone', 'prop.nature.tree-detailed-dark'], collider: 'trunk', spacing: 7, road: 3, coast: 10, maxSlope: 0.6 }));
  props.push(...scatterTerrain(t, { seed: 53, count: 90, within: FOREST, assets: ['prop.nature.bush-large', 'prop.plant.fern-bracken', 'prop.nature.mushrooms-red', 'prop.nature.mushrooms-tan', 'prop.nature.stump-old', 'prop.nature.grass-leafs', 'prop.nature.bush-detailed'], collider: 'none', spacing: 3, road: 1, coast: 8, maxSlope: 0.6 }));
  props.push(...scatterTerrain(t, { seed: 54, count: 110, within: FOREST, assets: FOREST_FLOOR, collider: 'none', spacing: 2.5, road: 1, coast: 8, maxSlope: 0.6 }));
  for (const [x, z, h] of [[-120, -70, 30], [70, -118, 100], [-60, -130, 160]] as const) put('prop.nature.log-stack', x, z, h, 'box');

  // ---------- Grün und Natur überall sonst ----------
  props.push(...scatterTerrain(t, { seed: 54, count: 170, within: [-240, -60, 240, 175], assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-fat', 'prop.nature.bush-large', 'prop.nature.tree-oak-dark', 'prop.nature.tree-detailed', 'prop.nature.tree-cone', 'prop.nature.palm-short'], collider: 'trunk', spacing: 8, road: 4, coast: 16 }));
  props.push(...scatterTerrain(t, { seed: 55, count: 380, within: [-240, -180, 240, 175], assets: ['prop.nature.grass', 'prop.nature.flower-yellow', 'prop.nature.flower-red', 'prop.nature.bush-detailed', 'prop.nature.flower-purple', 'prop.nature.grass-leafs', 'prop.nature.bush-small', 'prop.nature.flower-yellow-b', 'prop.nature.flower-red-c', 'prop.nature.rock-small-a'], collider: 'none', spacing: 3, road: 1.5, coast: 10 }));
  props.push(...flowerPatches(t, rand, [-240, -60, 240, 80], 26));
  // Palmen an allen Sandstränden
  props.push(...scatterTerrain(t, { seed: 56, count: 30, within: [-240, -100, 240, 175], assets: ['prop.nature.palm-tall', 'prop.nature.palm-bend', 'prop.nature.palm-detailed', 'prop.nature.palm-detailed-short'], collider: 'trunk', spacing: 10, coast: 6, maxHeight: 2.2, road: 3 }).filter((p) => !BAYS(p.position[0], p.position[2])));
  // Felsen an Steil- und Felsküsten
  props.push(...scatterTerrain(t, { seed: 57, count: 60, within: [-245, -185, 245, 180], assets: ['prop.nature.rock-a', 'prop.nature.rock-d', 'prop.nature.rock-f', 'prop.nature.rock-tall-b', 'prop.nature.rock-tall-c', 'prop.nature.rock-large-c', 'prop.nature.rock-large-e', 'prop.nature.rock-flat'], collider: 'mesh', spacing: 8, coast: 0, maxSlope: 0.9, road: 4 }).filter((p) => t.coastDistance(p.position[0], p.position[2]) < 8 && !BAYS(p.position[0], p.position[2])));
  return realPlants(props);
}

/** Badebucht und Palmenbucht bleiben frei von Felsen und Strandpalmen (dort ist der Sand) */
function BAYS(x: number, z: number): boolean {
  return (x > -110 && x < 140 && z > 82) || (x > 170 && z > -10 && z < 85);
}

/** Strandinsel – nur übers Wasser (oder per Hubschrauber) erreichbar. */
export const beachIsland: IslandDefinition = {
  id: 'beach',
  name: 'Strandinsel',
  radius: 240,
  mapColor: '#e8d9a6',
  terrainAsset: 'island.beach',
  proxyAsset: 'island.beach.proxy',
  terrain,
  props: beachProps,
  vehicles: [{ vehicle: 'boat.small', position: [27, 0, 160], heading: 0 }], // Bug zeigt aufs offene Meer (Richtung Stadt)
  pois: [
    { id: 'pier', name: 'Strandsteg', position: [20, 1.7, 165] },
    { id: 'hill', name: 'Aussichtshügel', position: [-20, 0, -103] },
    { id: 'promenade', name: 'Strandpromenade', position: [0, 0, 72] },
    { id: 'cove', name: 'Palmenbucht', position: [190, 0, 40] },
    { id: 'camp', name: 'Zeltplatz', position: [-195, 0, -62] },
  ],
};
