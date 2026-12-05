import * as THREE from 'three';
import type { IslandDefinition } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';

/** Strandinsel – nur übers Wasser erreichbar. Graubox: flach abfallender Strand, Steg, Hügel. */
export const beachIsland: IslandDefinition = {
  id: 'beach',
  name: 'Strandinsel',
  radius: 70,
  mapColor: '#e8d9a6',
  terrainAsset: 'island.beach',
  proxyAsset: 'island.beach.proxy',
  vehicles: [{ vehicle: 'boat.small', position: [0, 0, 92], heading: 0 }],
  pois: [
    { id: 'pier', name: 'Strandsteg', position: [0, 1.0, 62] },
    { id: 'hill', name: 'Aussichtshügel', position: [-15, 9, -15] },
  ],
  buildGraybox(root) {
    // flacher Strand: breite Böschung, sodass man ins Wasser laufen kann
    islandBase(root, 45, 1.0, 50, GB.sand, GB.sand);
    const hill = gbMesh(root, new THREE.SphereGeometry(22, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), [-15, -3, -15], GB.ground, 6);
    hill.scale.y = 0.55;
    // Steg ins Wasser
    gbMesh(root, new THREE.BoxGeometry(4, 0.4, 40), [0, 0.9, 78], GB.block, 3);
    for (let z = 64; z <= 96; z += 8) gbMesh(root, new THREE.CylinderGeometry(0.35, 0.35, 14, 8), [1.8, -6, z], GB.dark, 1);
    // Palmen-Platzhalter (Stamm)
    for (const [x, z] of [[20, 10], [28, -6], [12, 28], [-30, 20]] as const)
      gbMesh(root, new THREE.CylinderGeometry(0.3, 0.45, 6, 8), [x, 4, z], GB.dark, 1);
  },
};
