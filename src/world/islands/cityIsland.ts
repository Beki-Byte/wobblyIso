import * as THREE from 'three';
import type { IslandDefinition } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';

/** Stadtinsel – Startinsel. Graubox: Straßenraster mit Häuserblöcken, Platz, Rampen. */
export const cityIsland: IslandDefinition = {
  id: 'city',
  name: 'Stadtinsel',
  radius: 95,
  mapColor: '#c9b9a0',
  terrainAsset: 'island.city',
  proxyAsset: 'island.city.proxy',
  playerSpawn: { position: [0, 1.6, 12], heading: 180 },
  vehicles: [
    { vehicle: 'car.starter', position: [10, 1.6, 4], heading: 90 },
    { vehicle: 'truck.delivery', position: [-30, 1.6, 22], heading: 90 },
  ],
  pois: [
    { id: 'depot', name: 'Paketlager', position: [-34, 1.5, -10] },
    { id: 'plaza', name: 'Marktplatz', position: [0, 1.5, 0] },
    { id: 'bridgehead', name: 'Brückenkopf', position: [80, 1.5, 20] },
  ],
  buildGraybox(root) {
    islandBase(root, 95, 1.5, 22);
    // Häuserblöcke im Raster (Straßen dazwischen frei)
    const heights = [8, 14, 6, 20, 10, 12, 7, 16];
    let i = 0;
    for (let gx = -2; gx <= 2; gx++)
      for (let gz = -2; gz <= 2; gz++) {
        if (Math.abs(gx) <= 0 && Math.abs(gz) <= 0) continue; // Platz in der Mitte
        if (gx === 2 && gz === 0) continue; // Zufahrt zur Brücke
        const x = gx * 28;
        const z = gz * 28;
        if (Math.hypot(x, z) > 78) continue;
        const h = heights[i++ % heights.length];
        gbMesh(root, new THREE.BoxGeometry(16, h, 16), [x, 1.5 + h / 2, z], GB.block, 3);
      }
    // Rampe und Stufen zum Testen
    gbMesh(root, new THREE.BoxGeometry(6, 0.5, 14), [-14, 2.7, 40], GB.dark, 2, [-0.18, 0, 0]);
    for (let s = 0; s < 6; s++) gbMesh(root, new THREE.BoxGeometry(4, 0.3 * (s + 1), 1.2), [14, 1.5 + 0.15 * (s + 1), -40 - s * 1.2]);
    // Markierungsflächen der POIs
    gbMesh(root, new THREE.CylinderGeometry(3, 3, 0.08, 32), [-34, 1.54, -10], GB.dark);
  },
};
