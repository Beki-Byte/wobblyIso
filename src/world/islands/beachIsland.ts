import * as THREE from 'three';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';
import { scatter } from './scatter';

const TOP = 1.0;
const HILL = { x: -15, z: -15, r: 22, y: -3, sy: 0.55 };

/** Bodenhöhe: Plateau oder Hügel, je nachdem was höher ist */
function ground(x: number, z: number): number {
  const d = Math.hypot(x - HILL.x, z - HILL.z);
  const hill = d < HILL.r ? HILL.y + HILL.sy * Math.sqrt(HILL.r ** 2 - d ** 2) : -99;
  return Math.max(TOP, hill);
}

function beachProps(): PropPlacement[] {
  const pier = { x: 0, z: 50, r: 9 };
  const camp = { x: 22, z: -24, r: 9 };
  const props: PropPlacement[] = [
    ...scatter({ seed: 3, count: 26, assets: ['prop.nature.palm-tall', 'prop.nature.palm-detailed', 'prop.nature.palm-bend', 'prop.nature.palm-short'], rMin: 24, rMax: 43, height: ground, collider: 'trunk', avoid: [pier, camp] }),
    ...scatter({ seed: 5, count: 10, assets: ['prop.nature.rock-a', 'prop.nature.rock-b', 'prop.nature.rock-d', 'prop.nature.rock-f'], rMin: 30, rMax: 44, height: ground, collider: 'mesh', avoid: [pier, camp] }),
    ...scatter({ seed: 7, count: 14, assets: ['prop.nature.bush-detailed', 'prop.nature.bush-large', 'prop.nature.grass'], rMin: 2, rMax: 22, height: ground, collider: 'none', avoid: [camp] }),
    ...scatter({ seed: 9, count: 18, assets: ['prop.nature.flower-red', 'prop.nature.flower-yellow', 'prop.nature.flower-purple', 'prop.nature.grass'], rMin: 4, rMax: 30, height: ground, collider: 'none', avoid: [pier, camp] }),
    // Lagerplatz
    { asset: 'prop.nature.tent', position: [camp.x, TOP, camp.z - 3], heading: 200, collider: 'box' },
    { asset: 'prop.nature.campfire', position: [camp.x - 1, TOP, camp.z + 3], collider: 'none' },
    { asset: 'prop.nature.log', position: [camp.x + 3, TOP, camp.z + 3.5], heading: 80, collider: 'box' },
    // Aussichtshügel
    { asset: 'prop.nature.rock-tall-a', position: [HILL.x + 6, ground(HILL.x + 6, HILL.z - 4) - 0.3, HILL.z - 4], heading: 30, collider: 'mesh' },
    { asset: 'prop.nature.sign', position: [HILL.x + 2, ground(HILL.x + 2, HILL.z + 2), HILL.z + 2], heading: 135, collider: 'box' },
    { asset: 'prop.nature.sign', position: [3, TOP, 43], heading: 0, collider: 'box' },
  ];
  return props;
}

/** Strandinsel – nur übers Wasser erreichbar. Graubox: flach abfallender Strand, Steg, Hügel. */
export const beachIsland: IslandDefinition = {
  id: 'beach',
  name: 'Strandinsel',
  radius: 70,
  mapColor: '#e8d9a6',
  terrainAsset: 'island.beach',
  proxyAsset: 'island.beach.proxy',
  props: beachProps(),
  vehicles: [{ vehicle: 'boat.small', position: [6, 0, 90], heading: 0 }],
  pois: [
    { id: 'pier', name: 'Strandsteg', position: [0, 1.0, 62] },
    { id: 'hill', name: 'Aussichtshügel', position: [-15, 9, -15] },
  ],
  buildGraybox(root) {
    // flacher Strand: breite Böschung, sodass man ins Wasser laufen kann
    islandBase(root, 45, 1.0, 50, GB.sand, GB.sand);
    const hill = gbMesh(root, new THREE.SphereGeometry(HILL.r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), [HILL.x, HILL.y, HILL.z], GB.ground, 6);
    hill.scale.y = HILL.sy;
    // Steg ins Wasser
    gbMesh(root, new THREE.BoxGeometry(4, 0.4, 40), [0, 0.9, 78], GB.block, 3);
    for (let z = 64; z <= 96; z += 8) gbMesh(root, new THREE.CylinderGeometry(0.35, 0.35, 14, 8), [1.8, -6, z], GB.dark, 1);
  },
};
