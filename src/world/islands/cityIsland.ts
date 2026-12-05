import * as THREE from 'three';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';
import { scatter } from './scatter';

const TOP = 1.5;
const HOUSES = 'abcdefghijklmnopqrstu'.split('').map((c) => `prop.city.house-${c}`);

/** Häuserblöcke im Straßenraster (28 m), Platz in der Mitte und Zufahrt zur Brücke bleiben frei. */
function cityBlocks(): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let gx = -2; gx <= 2; gx++)
    for (let gz = -2; gz <= 2; gz++) {
      if (gx === 0 && gz === 0) continue;
      if (gx === 2 && gz === 0) continue;
      const x = gx * 28;
      const z = gz * 28;
      if (Math.hypot(x, z) > 78) continue;
      out.push({ x, z });
    }
  return out;
}

/** Je Block ein Haus mit der Vorderseite zum Marktplatz, dazu zwei Bäume an den Ecken. */
function cityProps(): PropPlacement[] {
  const props: PropPlacement[] = [];
  let i = 0;
  for (const b of cityBlocks()) {
    const heading = Math.abs(b.z) >= Math.abs(b.x) ? (b.z > 0 ? 180 : 0) : b.x > 0 ? 270 : 90;
    props.push({ asset: HOUSES[i++ % HOUSES.length], position: [b.x, TOP, b.z], heading, collider: 'mesh' });
    props.push({ asset: 'prop.city.tree-large', position: [b.x - 8, TOP, b.z + 8], heading: i * 37, collider: 'trunk' });
    props.push({ asset: 'prop.city.tree-small', position: [b.x + 8, TOP, b.z - 8], heading: i * 53, collider: 'trunk' });
  }
  // Marktplatz: Pflanzkübel im Kreis
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    props.push({ asset: 'prop.city.planter', position: [Math.cos(a) * 9, TOP, Math.sin(a) * 9], heading: (-a * 180) / Math.PI, collider: 'box' });
  }
  // Grünstreifen am Inselrand
  props.push(
    ...scatter({
      seed: 11,
      count: 40,
      assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.tree-fat', 'prop.nature.bush-detailed'],
      rMin: 80,
      rMax: 92,
      height: () => TOP,
      collider: 'trunk',
      avoid: [{ x: 90, z: 20, r: 14 }],
    }),
  );
  return props;
}

/** Stadtinsel – Startinsel. Graubox: Straßenraster mit Häuserblöcken, Platz, Rampen. */
export const cityIsland: IslandDefinition = {
  id: 'city',
  name: 'Stadtinsel',
  radius: 95,
  mapColor: '#c9b9a0',
  terrainAsset: 'island.city',
  proxyAsset: 'island.city.proxy',
  props: cityProps(),
  playerSpawn: { position: [0, 1.6, 12], heading: 180 },
  vehicles: [
    { vehicle: 'car.starter', position: [10, 1.6, 4], heading: 90 },
    { vehicle: 'truck.delivery', position: [-30, 1.6, 14], heading: 90 },
  ],
  pois: [
    { id: 'depot', name: 'Paketlager', position: [-34, 1.5, -10] },
    { id: 'plaza', name: 'Marktplatz', position: [0, 1.5, 0] },
    { id: 'bridgehead', name: 'Brückenkopf', position: [80, 1.5, 20] },
  ],
  buildGraybox(root) {
    islandBase(root, 95, 1.5, 22);
    // Häuser kommen als Props (Kenney City Kit); hier nur die Grundstücke (Rasen) der Blöcke
    for (const b of cityBlocks()) gbMesh(root, new THREE.BoxGeometry(18, 0.1, 18), [b.x, TOP + 0.02, b.z], GB.ground, 4);
    // Rampe und Stufen zum Testen
    gbMesh(root, new THREE.BoxGeometry(6, 0.5, 14), [-14, 2.7, 40], GB.dark, 2, [-0.18, 0, 0]);
    for (let s = 0; s < 6; s++) gbMesh(root, new THREE.BoxGeometry(4, 0.3 * (s + 1), 1.2), [14, 1.5 + 0.15 * (s + 1), -40 - s * 1.2]);
    // Markierungsflächen der POIs
    gbMesh(root, new THREE.CylinderGeometry(3, 3, 0.08, 32), [-34, 1.54, -10], GB.dark);
  },
};
