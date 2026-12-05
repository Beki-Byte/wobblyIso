import type { TerrainDef, V2 } from '../terrain/TerrainDef';
import type { TerrainModel } from '../terrain/TerrainModel';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { cityDetails } from './cityDetails';
import { FOREST_FLOOR, realPlants } from './plants';
import { rng, scatterTerrain } from './scatter';

/*
 * Stadtinsel (Startinsel), ca. 560 × 440 m.
 *
 *              Nordküste (Steilküste im Westen)
 *     Aussichtshügel ▲      Wohngebiet Nord      Wohngebiet Nordost
 *       mit Wald           ┌──── Ring ────┐            │
 *   Wohngebiet West ───────┤  Marktplatz  ├──── Kreisverkehr ── Hauptstraße ══ Brücke → Hafen
 *                          └──────────────┘    Paketlager   Stadtpark
 *        Badebucht (Strand) ~~~ Promenade ~~~ Südstrand
 *
 * Koordinaten lokal: x = Osten, z = Süden (−z = Norden). Höhen in den Daten = über dem Boden.
 */

/** Kreis als Straßenpunkte (Kreisverkehr) */
function circle(cx: number, cz: number, r: number, n = 28): [number, number][] {
  return Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]);
}

const PLAZA: V2[] = [
  [-28, -52],
  [28, -52],
  [30, -2],
  [-30, -2],
];
const PARK: V2[] = [
  [168, 28],
  [236, 32],
  [234, 84],
  [204, 124],
  [168, 132],
];
const DEPOT: V2[] = [
  [174, -54],
  [232, -54],
  [232, -14],
  [174, -14],
];
const FOREST: V2[] = [
  [-266, -80],
  [-196, -74],
  [-140, -84],
  [-118, -120],
  [-140, -172],
  [-190, -196],
  [-240, -170],
  [-270, -120],
];
const SUMMIT: V2[] = [
  [-196, -158],
  [-176, -158],
  [-176, -138],
  [-196, -138],
];

const terrain: TerrainDef = {
  seed: 1312,
  cell: 2.5,
  margin: 80,
  land: 3,
  beach: 9,
  coastNoise: 5,
  noise: { amp: 1.4, scale: 95 },
  coast: [
    [284, 16],
    [272, 56],
    [242, 96],
    [210, 142],
    [160, 176],
    [110, 200],
    [60, 213],
    [10, 206],
    [-28, 188],
    [-56, 156],
    [-98, 140],
    [-140, 154],
    [-172, 186],
    [-216, 176],
    [-256, 140],
    [-279, 90],
    [-272, 40],
    [-282, -10],
    [-272, -62],
    [-246, -112],
    [-216, -162],
    [-170, -198],
    [-120, -216],
    [-60, -222],
    [0, -213],
    [50, -219],
    [106, -206],
    [152, -182],
    [196, -150],
    [232, -110],
    [256, -70],
    [270, -34],
    [284, -12],
  ],
  shore: [
    { x: -100, z: 168, r: 95, beach: 34 }, // Badebucht
    { x: 60, z: 214, r: 85, beach: 22 }, // Südstrand
    { x: -225, z: -165, r: 90, cliff: 0.9 }, // Steilküste am Hügel
    { x: -70, z: -222, r: 60, cliff: 0.55 },
    { x: 270, z: 2, r: 40, beach: 5 }, // Brückenkopf
  ],
  hills: [
    { x: -188, z: -148, rx: 82, rz: 66, height: 24, rot: 25 }, // Aussichtshügel
    { x: 70, z: -160, rx: 75, rz: 50, height: 7 }, // sanfter Nordhang
    { x: 205, z: 80, rx: 40, rz: 35, height: 3.5 }, // Parkhügel
    { x: -235, z: 80, rx: 45, rz: 60, height: 5 },
  ],
  areas: [
    { id: 'plaza', polygon: PLAZA, surface: 'plaza', flatten: true, blend: 8 },
    { id: 'park', polygon: PARK, surface: 'park' },
    { id: 'depot', polygon: DEPOT, surface: 'paving', flatten: true, blend: 8 },
    { id: 'forest', polygon: FOREST, surface: 'forest' },
    { id: 'summit', polygon: SUMMIT, surface: 'paving', flatten: true, blend: 6 },
  ],
  roads: [
    // Hauptstraße West → Zentrum → Kreisverkehr → Brücke
    { id: 'main-w', kind: 'avenue', points: [[-256, 8], [-170, 8], [-90, 8]], plots: 'houses', trees: true },
    { id: 'main-c', kind: 'avenue', points: [[-90, 8], [0, 8], [90, 8]], plots: 'shops', trees: true },
    { id: 'main-e1', kind: 'avenue', points: [[90, 8], [134, 8]], trees: true },
    { id: 'main-e2', kind: 'avenue', points: [[166, 8], [220, 8], [270, 8, 2.8]], trees: true },
    // Marktstraße Süd (Geschäfte) bis zur Promenade, Nord ab dem Marktplatz
    { id: 'south', kind: 'street', points: [[0, 8], [0, 60], [4, 110], [10, 176]], plots: 'shops', trees: true },
    { id: 'north', kind: 'street', points: [[0, -52], [0, -110], [-6, -160], [-10, -192]], plots: 'houses' },
    // Ring um das Zentrum
    { id: 'ring', kind: 'street', loop: true, points: [[-90, -110], [90, -110], [90, 100], [-90, 100]], plots: 'houses' },
    { id: 'roundabout', kind: 'street', loop: true, points: circle(150, 8, 16) },
    // Zentrum: Querstraßen mit Geschäften (kleinere Blöcke rund um den Marktplatz)
    { id: 'c-n', kind: 'street', points: [[-90, -78], [0, -78], [90, -78]], plots: 'shops', trees: true },
    { id: 'c-s', kind: 'street', points: [[-90, 55], [0, 55], [90, 55]], plots: 'shops', trees: true },
    { id: 'c-w', kind: 'street', points: [[-46, -110], [-46, -78], [-46, 8], [-46, 55], [-46, 100]], plots: 'shops' },
    { id: 'c-e', kind: 'street', points: [[46, -110], [46, -78], [46, 8], [46, 55], [46, 100]], plots: 'shops' },
    // Wohngebiet West
    { id: 'west-d', kind: 'street', points: [[-130, -55], [-130, 8], [-130, 70], [-130, 118]], plots: 'houses' },
    { id: 'west-e', kind: 'street', points: [[-212, -55], [-212, 8], [-212, 70], [-212, 118]], plots: 'houses' },
    { id: 'west-a', kind: 'street', points: [[-170, -58], [-170, 8], [-170, 122]], plots: 'houses' },
    { id: 'west-b', kind: 'street', points: [[-90, -55], [-170, -58], [-246, -55]], plots: 'houses' },
    { id: 'west-c', kind: 'street', points: [[-90, 70], [-170, 70], [-244, 70]], plots: 'houses' },
    // Wohngebiet Nord / Nordost
    { id: 'n-b', kind: 'street', points: [[-6, -160], [60, -160], [118, -150], [150, -150]], plots: 'houses' },
    { id: 'n-c', kind: 'street', points: [[-90, -110], [-90, -150], [-6, -160]], plots: 'houses' },
    { id: 'n-d', kind: 'street', points: [[90, -110], [96, -153]], plots: 'houses' },
    { id: 'ne-c', kind: 'street', points: [[150, -110], [210, -110], [236, -96]], plots: 'houses' },
    { id: 'ne-a', kind: 'street', points: [[150, -8], [150, -70], [150, -150]], plots: 'houses' },
    { id: 'ne-b', kind: 'street', points: [[90, -70], [150, -70], [238, -70]], plots: 'houses' },
    // Südost bis zum Park
    { id: 'se-a', kind: 'street', points: [[150, 24], [150, 90], [140, 150]], plots: 'houses' },
    // Uferpromenade an Badebucht und Südstrand
    { id: 'promenade', kind: 'promenade', points: [[140, 160], [100, 180], [60, 190], [10, 178], [-30, 160], [-70, 132], [-110, 122], [-128, 124]] },
    // Wanderweg auf den Aussichtshügel
    { id: 'hill-trail', kind: 'path', points: [[-170, -58], [-152, -82], [-146, -112], [-166, -130], [-198, -124], [-210, -140], [-190, -150]] },
    // Parkwege
    { id: 'park-loop', kind: 'path', loop: true, points: [[178, 44], [222, 46], [222, 84], [198, 112], [176, 104]] },
    { id: 'park-in', kind: 'path', points: [[150, 60], [178, 64]] },
    { id: 'beach-path', kind: 'path', points: [[-110, 122], [-120, 150], [-110, 172]] },
  ],
};

function cityProps(t: TerrainModel): PropPlacement[] {
  const rand = rng(77);
  const props: PropPlacement[] = [];
  // Häuser, Geschäfte, Vorgärten, Laternen, Ampeln, Schilder, Cafés
  props.push(...cityDetails(t, rand, { minX: -28, maxX: 28, minZ: -52, maxZ: -2 }));
  // Alleebäume am Gehwegrand
  for (const road of t.roads) {
    if (!road.def.trees) continue;
    for (let i = 4; i < road.pts.length - 2; i += 8) {
      const a = road.pts[i];
      const b = road.pts[i + 1];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (const side of [-1, 1]) {
        const x = a.x + (-(b.z - a.z) / l) * side * (road.half - 0.7);
        const z = a.z + ((b.x - a.x) / l) * side * (road.half - 0.7);
        if (t.roadHits(x, z, 10, road).some((h) => h.dist < h.road.half + 2)) continue;
        if (t.areaAt(x, z, 1)?.def.surface === 'plaza') continue;
        props.push({ asset: i % 16 === 4 ? 'prop.nature.tree-oak' : 'prop.nature.tree-round', position: [x, 0.1, z], heading: rand() * 360, scale: 0.8 + rand() * 0.2, collider: 'trunk' });
      }
    }
  }
  // Marktplatz: Baumreihen an den Seiten, Beete und Pflanzkübel in der Mitte
  for (const x of [-24, 24]) for (let z = -46; z <= -8; z += 9.5) props.push({ asset: 'prop.nature.tree-detailed', position: [x, 0.02, z], heading: rand() * 360, scale: 0.9, collider: 'trunk' });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    props.push({ asset: 'prop.city.planter', position: [Math.cos(a) * 9, 0.02, -28 + Math.sin(a) * 9], heading: 90 - (a * 180) / Math.PI, collider: 'box' });
  }
  for (const [x, z] of [[-12, -44], [12, -44], [-12, -12], [12, -12]] as const) {
    props.push({ asset: 'prop.nature.bush-detailed', position: [x, 0.02, z], heading: rand() * 360, scale: 1.2, collider: 'none' });
    for (let f = 0; f < 5; f++) props.push({ asset: ['prop.nature.flower-red', 'prop.nature.flower-yellow', 'prop.nature.flower-purple'][f % 3], position: [x + (rand() - 0.5) * 4, 0.02, z + (rand() - 0.5) * 3], heading: rand() * 360, collider: 'none' });
  }
  // Wald am Aussichtshügel
  props.push(...scatterTerrain(t, { seed: 5, count: 150, within: FOREST, assets: ['prop.nature.tree-oak', 'prop.nature.tree-detailed', 'prop.nature.tree-round', 'prop.nature.tree-fat', 'prop.nature.tree-pine', 'prop.nature.tree-cone', 'prop.nature.tree-detailed-dark', 'prop.nature.tree-oak-dark'], collider: 'trunk', scale: [0.9, 1.4], spacing: 7, maxSlope: 0.4 }));
  // Waldboden: Pilze, Baumstümpfe, kleine Steine, Farne
  props.push(...scatterTerrain(t, { seed: 7, count: 70, within: FOREST, assets: ['prop.nature.mushrooms-red', 'prop.nature.mushrooms-tan', 'prop.nature.stump-round', 'prop.nature.stump-old', 'prop.nature.rock-small-a', 'prop.nature.rock-small-c', 'prop.plant.fern-lady', 'prop.nature.grass-leafs'], collider: 'none', spacing: 3, maxSlope: 0.6 }));
  props.push(...scatterTerrain(t, { seed: 8, count: 90, within: FOREST, assets: FOREST_FLOOR, collider: 'none', spacing: 2.5, road: 1, maxSlope: 0.6 }));
  props.push(...scatterTerrain(t, { seed: 6, count: 40, within: FOREST, assets: ['prop.nature.bush-detailed', 'prop.nature.bush-large', 'prop.nature.rock-tall-a', 'prop.nature.rock-b'], collider: 'none', spacing: 5, maxSlope: 0.6 }));
  // Aussichtspunkt
  props.push({ asset: 'prop.nature.sign', position: [-180, 0, -142], heading: 135, collider: 'box' });
  props.push({ asset: 'prop.nature.log', position: [-190, 0, -145], heading: 20, collider: 'box' });
  props.push({ asset: 'prop.nature.sign', position: [-166, 0, -64], heading: 180, collider: 'box' });
  // Stadtpark
  props.push(...scatterTerrain(t, { seed: 9, count: 26, within: PARK, assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-fat'], collider: 'trunk', spacing: 9, road: 3 }));
  props.push(...scatterTerrain(t, { seed: 10, count: 40, within: PARK, assets: ['prop.nature.flower-red', 'prop.nature.flower-yellow', 'prop.nature.flower-purple', 'prop.nature.bush-detailed', 'prop.nature.grass', 'prop.nature.bush-small'], collider: 'none', spacing: 3, road: 1 }));
  // Blumenwiesen im Park: Gruppen gleicher Farbe statt Einzelblumen
  props.push(...flowerPatches(t, rand, PARK, 9));
  // Paketlager: zwei Containerreihen an der Ostseite, ordentlich gestapelte Kisten (wie im Hafen)
  for (const [x, z, level, kind] of [
    [214, -46, 0, 'a'], [217.6, -46, 0, 'b'], [221.2, -46, 0, 'c'],
    [214, -39.6, 0, 'c'], [217.6, -39.6, 0, 'a'],
    [217.6, -46, 1, 'b'],
  ] as const) props.push({ asset: `prop.harbor.container-${kind}`, position: [x, level * 2.42, z], heading: 0, collider: 'box' });
  const crates = (x: number, z: number, cols: number, rows: number, top: [number, number][]) => {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) props.push({ asset: 'prop.harbor.box', position: [x + c * 1.18, 0, z + r * 1.18], heading: 0, collider: 'box' });
    for (const [c, r] of top) props.push({ asset: 'prop.harbor.box', position: [x + c * 1.18, 1.13, z + r * 1.18], heading: 0, collider: 'box' });
  };
  crates(185, -45, 3, 2, [[0, 0], [1, 0], [0, 1]]);
  crates(189, -23, 3, 1, [[1, 0]]);
  // Grün in der ganzen Stadt (Gärten, Ränder, Küste) – meidet Straßen und Grundstücke
  props.push(...scatterTerrain(t, { seed: 21, count: 140, within: [-280, -220, 285, 215], assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-detailed', 'prop.nature.bush-large', 'prop.nature.tree-cone', 'prop.nature.tree-oak-dark'], collider: 'trunk', spacing: 10, road: 4, coast: 16 }));
  props.push(...scatterTerrain(t, { seed: 22, count: 220, within: [-280, -220, 285, 215], assets: ['prop.nature.grass', 'prop.nature.flower-yellow', 'prop.nature.flower-red', 'prop.nature.bush-detailed', 'prop.nature.flower-purple', 'prop.nature.grass-leafs', 'prop.nature.bush-small', 'prop.nature.flower-yellow-b', 'prop.nature.flower-red-c', 'prop.nature.rock-small-a'], collider: 'none', spacing: 3, road: 1.5, coast: 12 }));
  props.push(...flowerPatches(t, rand, [-280, -220, 285, 215], 14));
  // Strände: Palmen, Felsen
  props.push(...scatterTerrain(t, { seed: 31, count: 22, within: [-200, 110, 160, 215], assets: ['prop.nature.palm-tall', 'prop.nature.palm-bend', 'prop.nature.palm-detailed'], collider: 'trunk', spacing: 9, coast: 4, maxHeight: 3.6, road: 2 }));
  props.push(...scatterTerrain(t, { seed: 32, count: 30, within: [-285, -225, 285, 215], assets: ['prop.nature.rock-a', 'prop.nature.rock-d', 'prop.nature.rock-f', 'prop.nature.rock-tall-b'], collider: 'mesh', spacing: 10, coast: 1, maxSlope: 0.8, road: 4 }).filter((p) => t.coastDistance(p.position[0], p.position[2]) < 10));
  return realPlants(props);
}

/** Blumeninseln: kleine Gruppen einer Farbe auf freien Wiesen */
export function flowerPatches(t: TerrainModel, rand: () => number, within: V2[] | [number, number, number, number], count: number): PropPlacement[] {
  const colours = [
    ['prop.nature.flower-red', 'prop.nature.flower-red-b', 'prop.nature.flower-red-c'],
    ['prop.nature.flower-yellow', 'prop.nature.flower-yellow-b', 'prop.nature.flower-yellow-c'],
    ['prop.nature.flower-purple', 'prop.nature.flower-purple-b', 'prop.nature.flower-purple-c'],
  ];
  const centres = scatterTerrain(t, { seed: Math.floor(rand() * 1e6), count, within, assets: ['x'], spacing: 20, road: 4, coast: 14, maxSlope: 0.25 });
  const out: PropPlacement[] = [];
  for (const c of centres) {
    const set = colours[Math.floor(rand() * 3)];
    // eine Art je Wiese (realPlants macht daraus Horste echter Blumen), Zufallsfolge bleibt gleich
    const kind = set[Math.floor(rng(Math.floor(c.position[0] * 31 + c.position[2] * 17))() * 3)];
    for (let k = 0; k < 9; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 2.6;
      const x = c.position[0] + Math.cos(a) * r;
      const z = c.position[2] + Math.sin(a) * r;
      if (t.roadClearance(x, z) < 1 || t.plotAt(x, z)) continue;
      rand();
      out.push({ asset: kind, position: [x, 0.02, z], heading: rand() * 360, collider: 'none' });
    }
  }
  return out;
}

export const cityIsland: IslandDefinition = {
  id: 'city',
  name: 'Stadtinsel',
  radius: 250,
  mapColor: '#cfe3a8',
  terrainAsset: 'island.city',
  proxyAsset: 'island.city.proxy',
  terrain,
  props: cityProps,
  playerSpawn: { position: [0, 0.1, -14], heading: 180 },
  vehicles: [
    { vehicle: 'car.starter', position: [24, 0.1, 10.5], heading: 90 },
    { vehicle: 'truck.delivery', position: [204, 0.1, -32], heading: 270 },
  ],
  pois: [
    { id: 'depot', name: 'Paketlager', position: [200, 0, -32] },
    { id: 'plaza', name: 'Marktplatz', position: [0, 0, -28] },
    { id: 'bridgehead', name: 'Brückenkopf', position: [262, 0, 8] },
    { id: 'summit', name: 'Aussichtshügel', position: [-186, 0, -148] },
  ],
};
