import type { TerrainDef, V2 } from '../terrain/TerrainDef';
import type { TerrainModel } from '../terrain/TerrainModel';
import { housesOnPlots, plantedPot, shopsOnPlots, streetFurniture, type Put } from './cityDetails';
import { flowerPatches } from './cityIsland';
import { realPlants } from './plants';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { rng, scatterTerrain } from './scatter';

/*
 * Hafeninsel, ca. 380 × 240 m, östlich der Stadt (Brücke ~130 m).
 *
 *        Nordküste: Yachthafen mit 4 Holzstegen ─ Promenade ─ Fischerdorf (Häuser)
 *   Brücke ══ Hafenstraße (Läden, Hafenbüros) ══════════════ Lagerzone │ Containerterminal ║ Kaimauer Ost
 *        Stadtpark mit Strand (SW)   Fischereihafen (Becken mit Kaimauern)   Fähranleger (Kai Süd)  ║ 2 Frachter
 *
 * Koordinaten lokal: x = Osten, z = Süden (−z = Norden). Brückenkopf bei (−185, −10) = Welt (405, 8).
 */

const TOP = 2.2; // Kaihöhe

const YARD: V2[] = [[126, -100], [184, -100], [184, 92], [126, 92]];
const LOGISTICS_N: V2[] = [[64, -92], [112, -92], [112, -20], [64, -20]];
const LOGISTICS_S: V2[] = [[64, 2], [112, 2], [112, 70], [64, 70]];
const FERRY: V2[] = [[26, 90], [148, 90], [148, 113], [26, 113]];
const FISHING: V2[] = [[-88, 36], [8, 36], [8, 113], [-7, 113], [-7, 57], [-73, 57], [-73, 113], [-88, 113]];
const HELIPAD: V2[] = [[-112, -64], [-84, -64], [-84, -36], [-112, -36]];
const PARK: V2[] = [[-184, 16], [-96, 16], [-92, 108], [-150, 112], [-188, 70]];

const JETTIES = [-145, -115, -85, -55];

const terrain: TerrainDef = {
  seed: 2412,
  cell: 2.5,
  margin: 70,
  land: TOP,
  beach: 6,
  coastNoise: 3,
  noise: { amp: 0.35, scale: 80 },
  coast: [
    [-182, -100], [-170, -112], [-160, -112], [-95, -112], [-30, -112], [-10, -114], [40, -118], [100, -116], [150, -112], [176, -104],
    [186, -95], [186, -40], [186, 20], [186, 85], [178, 100], [160, 112], [150, 116], [90, 116], [20, 116], [5, 118],
    [-10, 118], [-10, 90], [-10, 60], [-40, 60], [-70, 60], [-70, 90], [-70, 118], [-90, 121], [-130, 120], [-165, 110],
    [-185, 88], [-192, 50], [-190, 10], [-186, -10], [-188, -40], [-187, -75],
  ],
  quays: [
    { id: 'marina', points: [[-160, -112], [-30, -112]], top: TOP, depth: -5 },
    { id: 'container', points: [[186, -95], [186, 85]], top: TOP, depth: -10 },
    { id: 'fishing', points: [[-10, 118], [-10, 60], [-70, 60], [-70, 118]], top: TOP, depth: -5 },
    { id: 'ferry', points: [[20, 116], [150, 116]], top: TOP, depth: -9 },
  ],
  piers: [
    ...JETTIES.map((x) => ({ id: `jetty${x}`, points: [[x, -111], [x, -147], [x + 10, -147]] as V2[], width: 3, top: 2.05 })),
    { id: 'fish-pier', points: [[-40, 61], [-40, 96]], width: 3, top: 2.05 },
    { id: 'beach-pier', points: [[-150, 108], [-150, 136]], width: 2.6, top: 1.6 },
  ],
  markings: [{ kind: 'helipad', x: -98, z: -50, size: 18 }],
  shore: [
    { x: -150, z: 112, r: 60, beach: 22 },
    { x: -190, z: 40, r: 50, beach: 12 },
    { x: -188, z: -10, r: 20, beach: 4 },
    { x: -185, z: -95, r: 40, cliff: 0.6 },
    { x: 110, z: -115, r: 45, beach: 10 },
  ],
  hills: [
    { x: -150, z: 60, rx: 34, rz: 28, height: 5 },
    { x: 30, z: -80, rx: 40, rz: 22, height: 2.5 },
  ],
  areas: [
    { id: 'yard', polygon: YARD, surface: 'concrete', flatten: true, blend: 6 },
    { id: 'logistics-n', polygon: LOGISTICS_N, surface: 'concrete', flatten: true, blend: 6 },
    { id: 'logistics-s', polygon: LOGISTICS_S, surface: 'concrete', flatten: true, blend: 6 },
    { id: 'ferry', polygon: FERRY, surface: 'concrete', flatten: true, blend: 6 },
    { id: 'fishing', polygon: FISHING, surface: 'concrete', flatten: true, blend: 6 },
    { id: 'helipad', polygon: HELIPAD, surface: 'concrete', flatten: true, blend: 5 },
    { id: 'park', polygon: PARK, surface: 'park' },
  ],
  roads: [
    // Hafenstraße von der Brücke bis zum Containerterminal
    { id: 'main', kind: 'avenue', points: [[-185, -10, 2.0], [-160, -10], [-60, -10], [40, -10], [118, -10]], plots: 'shops', trees: true },
    { id: 'quay-road', kind: 'street', points: [[118, -90], [118, -10], [118, 84]] },
    // Fischerdorf und Yachthafen
    { id: 'north', kind: 'street', points: [[-60, -10], [-60, -60], [-78, -95]], plots: 'houses' },
    { id: 'north-b', kind: 'street', points: [[-160, -10], [-150, -50], [-130, -94]], plots: 'houses' },
    { id: 'north-c', kind: 'street', points: [[-150, -50], [-60, -50]] },
    { id: 'promenade', kind: 'promenade', points: [[-168, -101], [-25, -101]] },
    // Süden: Fischereihafen und Fähranleger
    { id: 'south', kind: 'street', points: [[-40, -10], [-40, 46]], plots: 'shops' },
    { id: 'cross', kind: 'street', points: [[-40, 46], [40, 46]] },
    { id: 'ferry-road', kind: 'street', points: [[40, -10], [40, 46], [58, 76], [62, 92]] },
    // Parkweg mit Strand
    { id: 'park-path', kind: 'path', points: [[-170, 22], [-142, 36], [-122, 66], [-138, 96], [-150, 108]] },
  ],
};

/** Höhe über dem Wasser → Höhe über dem Boden (Props stehen auf dem Gelände) */
function onWater(t: TerrainModel, x: number, z: number, y: number): number {
  return y - t.height(x, z);
}

function harborProps(t: TerrainModel): PropPlacement[] {
  const rand = rng(412);
  const props: PropPlacement[] = [];
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const put: Put = (asset, x, z, heading, collider, scale, y = 0.02) => props.push({ asset, position: [x, y, z], heading, collider, ...(scale ? { scale } : {}) });
  const float = (asset: string, x: number, z: number, heading: number, sink: number, collider: PropPlacement['collider'] = 'mesh') =>
    props.push({ asset, position: [x, onWater(t, x, z, sink), z], heading, collider });

  // ---------- Gebäude an den Straßen (gleiche Ausstattung wie in der Stadt) ----------
  housesOnPlots(t, rand, put);
  shopsOnPlots(t, rand, put);
  const inYard = (x: number, z: number, m = 0) => x > 122 - m || (x > 60 - m && x < 116 + m && (z < -16 + m || z > -2 - m));
  streetFurniture(t, rand, put, inYard, ['park-path']);
  // Alleebäume an der Hafenstraße
  for (const road of t.roads) {
    if (!road.def.trees) continue;
    for (let i = 4; i < road.pts.length - 2; i += 8) {
      const a = road.pts[i];
      const b = road.pts[i + 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (const side of [-1, 1]) {
        const x = a.x + (-(b.z - a.z) / l) * side * (road.half - 0.7);
        const z = a.z + ((b.x - a.x) / l) * side * (road.half - 0.7);
        if (t.roadHits(x, z, 10, road).some((h) => h.dist < h.road.half + 2) || t.areaAt(x, z, 1)) continue;
        put(i % 16 === 4 ? 'prop.nature.tree-oak' : 'prop.nature.tree-round', x, z, rand() * 360, 'trunk', 0.8 + rand() * 0.2, 0.1);
      }
    }
  }

  // ---------- Containerterminal: Blöcke mit Fahrgassen, 1–4 Lagen ----------
  const C_H = 2.42;
  const kinds = ['a', 'b', 'c'];
  for (const bx of [131, 152]) {
    for (const bz of [-94, -56, -18, 20, 58]) {
      for (let c = 0; c < 5; c++)
        for (let r = 0; r < 4; r++) {
          const x = bx + c * 3.2;
          const z = bz + r * 6.4;
          if (z > 86) continue;
          const levels = 1 + Math.floor(((c * 7 + r * 3 + bx + bz) % 11) / 3);
          for (let l = 0; l < levels; l++) put(`prop.harbor.container-${pick(kinds)}`, x, z, 0, 'box', undefined, l * C_H);
        }
    }
  }
  // Beleuchtung der Fahrgassen
  for (let z = -90; z <= 85; z += 34) for (const x of [127.5, 174]) put('prop.street.light-square-double', x, z, 0, 'trunk');
  // zwei Frachter an der Ostkai (begehbar)
  float('prop.harbor.ship-cargo', 201.5, -48, 0, -1.2);
  float('prop.harbor.ship-cargo-b', 201.5, 42, 180, -1.2);

  // ---------- Lagerzone: Lagerhallen (City Kit Industrial) mit Vorplätzen, Lieferwagen und Containern ----------
  // Tore zeigen nach Osten zur Kaistraße; dort Ladezone, im Westen Container und Tanks
  put('prop.harbor.warehouse-s', 84, -74, 270, 'box');
  put('prop.harbor.warehouse-h', 84, -36, 180, 'box');
  put('prop.harbor.warehouse-k', 84, 16, 180, 'box');
  put('prop.harbor.warehouse-j', 84, 50, 180, 'box');
  // Ladezone: Lieferwagen rückwärts an den Toren, Kisten, Pylonen
  for (const [z, asset] of [[-84, 'prop.vehicle.delivery-flat'], [-70, 'prop.vehicle.delivery'], [-40, 'prop.vehicle.truck-flat'], [12, 'prop.vehicle.delivery'], [22, 'prop.vehicle.van'], [46, 'prop.vehicle.delivery-flat']] as const)
    put(asset, 102, z, 270, 'box');
  for (const [x, z, h] of [[97, -62, 10], [98, -60.5, 40], [97.5, -28, 0], [97, 5, 25], [98.2, 6, 70], [97, 58, 15], [98, 32, 0], [99, 33.4, 30]] as const) {
    put('prop.harbor.box', x, z, h, 'box');
    if (rand() < 0.5) put('prop.harbor.box', x, z, h + 20, 'box', undefined, 1.13);
  }
  for (const [x, z] of [[106, -55], [106, -52], [106, 28], [106, 31]] as const) put('prop.street.cone', x, z, 0, 'none');
  // Westseite: Containerreihen und Tanks
  for (const [z0, z1] of [[-90, -22], [4, 66]] as const)
    for (let z = z0; z <= z1; z += 6.4) {
      if (rand() < 0.2) continue;
      const levels = 1 + Math.floor(rand() * 2.2);
      for (let l = 0; l < levels; l++) put(`prop.harbor.container-${pick(kinds)}`, 68.5, z, 0, 'box', undefined, l * C_H);
    }
  put('prop.harbor.tank', 86, -50, 0, 'mesh');
  put('prop.harbor.tank', 86, 33, 90, 'mesh');
  for (const [x, z] of [[108, -88], [66, -24], [108, 6], [66, 66]] as const) put('prop.street.dumpster', x, z, 90, 'box');
  for (const [x, z] of [[66, -90], [110, -40], [66, 30], [110, 66]] as const) put('prop.street.light-curved', x, z, x < 90 ? -90 : 90, 'trunk');

  // ---------- Fähranleger: kleines Kreuzfahrtschiff, Terminal, Café ----------
  float('prop.harbor.ship-liner', 80, 128, 90, -1.6);
  put('prop.shop.building-e', 100, 98, 180, 'mesh', 0.85, -0.05);
  for (const x of [56, 64, 72]) put(pick(['prop.shop.parasol-a', 'prop.shop.parasol-b']), x, 96, rand() * 90, 'trunk');
  for (const x of [30, 62, 94, 126, 146]) put('prop.street.light-curved', x, 110, 180, 'trunk');
  for (const x of [40, 80, 120, 140]) plantedPot(put, rand, x, 104, 1.2, 'trunk');
  // Grünstreifen hinter dem Terminal
  for (let x = 30; x <= 144; x += 9) if (Math.abs(x - 62) > 6) put(rand() < 0.5 ? 'prop.nature.tree-oak' : 'prop.nature.tree-round', x + rand() * 2, 82 + rand() * 3, rand() * 360, 'trunk', 0.85 + rand() * 0.2);

  // ---------- Fischereihafen: Schlepper, Fischerboote, Steg ----------
  float('prop.harbor.tug-a', -64.5, 74, 0, -0.8);
  float('prop.harbor.tug-b', -64.5, 92, 180, -0.8);
  float('prop.harbor.towboat', -64.8, 108, 0, -0.8);
  float('prop.harbor.fishing-boat', -15.4, 72, 180, -0.8);
  float('prop.harbor.fishing-boat', -15.4, 90, 0, -0.8);
  float('prop.harbor.tug-c', -15.6, 108, 180, -0.8);
  float('prop.harbor.fishing-boat', -34.2, 84, 180, -0.8);
  float('prop.harbor.rowboat-large', -46, 76, 90, -0.15);
  for (const [x, z, h] of [[-82, 50, 0], [-20, 48, 90]] as const) put(`prop.harbor.container-${pick(kinds)}`, x, z, h, 'box');
  for (const [x, z] of [[-78, 62], [-78, 84], [-78, 106], [-2, 64], [-2, 86], [-2, 108], [-56, 40], [-24, 40]] as const)
    put('prop.street.light-curved', x, z, x < -40 ? 90 : -90, 'trunk');
  put('prop.nature.log', -84, 76, 10, 'box');
  put('prop.street.dumpster', -84, 40, 0, 'box');

  // ---------- Yachthafen: Segel-, Haus-, Motor- und Ruderboote an den Stegen ----------
  const marinaBoats = ['prop.harbor.sailboat-a', 'prop.harbor.sailboat-b', 'prop.harbor.houseboat-a', 'prop.harbor.houseboat-b', 'prop.harbor.houseboat-c', 'prop.harbor.speedboat-b', 'prop.harbor.speedboat-e'];
  for (const jx of JETTIES) {
    for (const side of [-1, 1]) {
      for (const z of [-121, -135]) {
        if (rand() < 0.2) continue;
        const asset = pick(marinaBoats);
        const sink = asset.includes('speed') ? -0.3 : -0.5;
        float(asset, jx + side * 5, z + rand() * 2, rand() < 0.5 ? 0 : 180, sink);
      }
    }
    // Laternen am Stegende
    put('prop.street.light-square', jx + 1.2, -146, 90, 'trunk', undefined, onWater(t, jx + 1.2, -146, 2.05));
  }
  for (const x of [-150, -125, -100, -75, -50]) plantedPot(put, rand, x, -96.5, 1, 'trunk');
  // Fahrrinne mit Bojen
  for (const z of [-160, -180, -200]) {
    float('prop.harbor.buoy', -165, z, 0, 0, 'none');
    float('prop.harbor.buoy-flag', -35, z, 0, 0, 'none');
  }
  for (const z of [125, 140]) {
    float('prop.harbor.buoy', -66, z, 0, 0, 'none');
    float('prop.harbor.buoy-flag', -14, z, 0, 0, 'none');
  }

  // ---------- Hubschrauber-Landeplatz ----------
  for (const [x, z] of [[-111, -63], [-85, -63], [-111, -37], [-85, -37]] as const) put('prop.street.light-square', x, z, 45, 'trunk');

  // ---------- Stadtpark mit Strand und Badesteg ----------
  props.push(...scatterTerrain(t, { seed: 41, count: 34, within: PARK, assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-fat', 'prop.nature.tree-cone', 'prop.nature.tree-detailed-dark'], collider: 'trunk', spacing: 9, road: 3, coast: 14 }));
  props.push(...scatterTerrain(t, { seed: 42, count: 50, within: PARK, assets: ['prop.nature.bush-detailed', 'prop.nature.bush-small', 'prop.nature.grass', 'prop.nature.grass-leafs', 'prop.nature.plant-tall'], collider: 'none', spacing: 3, road: 1, coast: 10 }));
  props.push(...flowerPatches(t, rand, PARK, 7));
  props.push(...scatterTerrain(t, { seed: 43, count: 12, within: [-190, 80, -95, 125], assets: ['prop.nature.palm-tall', 'prop.nature.palm-bend', 'prop.nature.palm-detailed'], collider: 'trunk', spacing: 9, coast: 3, maxHeight: 2.4, road: 2 }));
  put('prop.nature.sign', -150, 104, 180, 'box');

  // ---------- Grün und Natur überall sonst ----------
  props.push(...scatterTerrain(t, { seed: 44, count: 70, within: [-190, -120, 190, 120], assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-cone', 'prop.nature.bush-large', 'prop.nature.tree-oak-dark'], collider: 'trunk', spacing: 10, road: 4, coast: 12 }));
  props.push(...scatterTerrain(t, { seed: 45, count: 160, within: [-190, -120, 190, 120], assets: ['prop.nature.grass', 'prop.nature.flower-yellow', 'prop.nature.flower-red', 'prop.nature.bush-detailed', 'prop.nature.flower-purple', 'prop.nature.grass-leafs', 'prop.nature.bush-small', 'prop.nature.flower-yellow-b', 'prop.nature.flower-red-c'], collider: 'none', spacing: 3, road: 1.5, coast: 8 }));
  props.push(...flowerPatches(t, rand, [-190, -120, 60, 120], 8));
  // Felsen an der natürlichen Küste
  props.push(...scatterTerrain(t, { seed: 46, count: 26, within: [-195, -125, 195, 125], assets: ['prop.nature.rock-a', 'prop.nature.rock-d', 'prop.nature.rock-f', 'prop.nature.rock-tall-b'], collider: 'mesh', spacing: 10, coast: 1, maxSlope: 0.8, road: 4 }).filter((p) => t.coastDistance(p.position[0], p.position[2]) < 10 && !t.quayAt(p.position[0], p.position[2])));
  return realPlants(props);
}

/** Hafeninsel – per Brücke mit der Stadtinsel verbunden. */
export const harborIsland: IslandDefinition = {
  id: 'harbor',
  name: 'Hafeninsel',
  radius: 200,
  mapColor: '#c9c7c0',
  terrainAsset: 'island.harbor',
  proxyAsset: 'island.harbor.proxy',
  terrain,
  props: harborProps,
  vehicles: [
    { vehicle: 'boat.small', position: [-100, 0, -128], heading: 180 },
    { vehicle: 'boat.small', position: [-70, 0, -128], heading: 180 },
    { vehicle: 'heli.light', position: [-98, 0.2, -50], heading: 270 },
  ],
  pois: [
    { id: 'dock', name: 'Yachthafen', position: [-85, 0, -104] },
    { id: 'warehouse', name: 'Lagerhalle', position: [88, 0, -56] },
    { id: 'helipad', name: 'Heli-Landeplatz', position: [-98, 0, -50] },
    { id: 'ferry', name: 'Fähranleger', position: [85, 0, 100] },
    { id: 'containers', name: 'Containerterminal', position: [150, 0, -10] },
    { id: 'fishing', name: 'Fischereihafen', position: [-40, 0, 50] },
  ],
  landingZones: [{ id: 'helipad', name: 'Heli-Landeplatz Hafen', position: [-98, TOP, -50], halfSize: [9, 9], accepts: ['helicopter'] }],
};
