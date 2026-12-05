import * as THREE from 'three';
import type { IslandDefinition } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';

/** Hafeninsel – per Brücke mit der Stadtinsel verbunden. Graubox: Kaimauer, Stege ins Wasser, Heli-Landeplatz. */
export const harborIsland: IslandDefinition = {
  id: 'harbor',
  name: 'Hafeninsel',
  radius: 75,
  mapColor: '#b8b3a8',
  terrainAsset: 'island.harbor',
  proxyAsset: 'island.harbor.proxy',
  vehicles: [
    { vehicle: 'boat.small', position: [-10, 0, -98], heading: 180 },
    { vehicle: 'boat.small', position: [10, 0, -98], heading: 180 },
    { vehicle: 'heli.light', position: [30, 1.7, 30], heading: 270 },
  ],
  pois: [
    { id: 'dock', name: 'Bootssteg', position: [0, 1.5, -70] },
    { id: 'warehouse', name: 'Lagerhalle', position: [-30, 1.5, 10] },
    { id: 'helipad', name: 'Heli-Landeplatz', position: [30, 1.5, 30] },
  ],
  landingZones: [{ id: 'helipad', name: 'Heli-Landeplatz Hafen', position: [30, 1.5, 30], halfSize: [8, 8], accepts: ['helicopter'] }],
  buildGraybox(root) {
    islandBase(root, 75, 1.5, 8, GB.ground, GB.dark);
    // Lagerhallen und Container-Stapel
    gbMesh(root, new THREE.BoxGeometry(24, 10, 14), [-30, 6.5, 10], GB.block, 3);
    for (let i = 0; i < 4; i++) gbMesh(root, new THREE.BoxGeometry(6, 2.6, 2.4), [10 + (i % 2) * 7, 2.8 + Math.floor(i / 2) * 2.6, -20], GB.dark);
    // Heli-Plattform (leicht erhöht)
    gbMesh(root, new THREE.BoxGeometry(16, 0.2, 16), [30, 1.6, 30], GB.block, 2);
    // Stege ins Meer (auf Pfählen), Oberkante 1.5 m
    for (const x of [-18, 0, 18]) {
      gbMesh(root, new THREE.BoxGeometry(5, 0.5, 36), [x, 1.25, -88], GB.block, 3);
      for (let z = -100; z <= -76; z += 8) gbMesh(root, new THREE.CylinderGeometry(0.4, 0.4, 16, 8), [x + 2.2, -6.5, z], GB.dark, 1);
    }
  },
};
