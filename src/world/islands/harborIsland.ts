import * as THREE from 'three';
import type { IslandDefinition, PropPlacement } from './IslandDefinition';
import { GB, gbMesh, islandBase } from './graybox';
import { scatter } from './scatter';

const TOP = 1.5;
const C_H = 2.42; // Containerhöhe bei Manifest-Skalierung 2.2

function harborProps(): PropPlacement[] {
  const props: PropPlacement[] = [];
  // Containerlager: Reihen, teils zweistöckig
  const kinds = ['a', 'b', 'c'];
  let k = 0;
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const levels = (row + col) % 3 === 0 ? 1 : 2;
      for (let l = 0; l < levels; l++)
        props.push({ asset: `prop.harbor.container-${kinds[k++ % 3]}`, position: [6 + col * 3.6, TOP + l * C_H, -12 - row * 7.5], heading: 0, collider: 'box' });
    }
  props.push({ asset: 'prop.harbor.cargo-pile-a', position: [-12, TOP, -8], heading: 90, collider: 'mesh' });
  props.push({ asset: 'prop.harbor.cargo-pile-b', position: [-14, TOP, 26], heading: 20, collider: 'mesh' });
  // Frachtschiff an der Ostkai (fest vertäut, begehbar)
  props.push({ asset: 'prop.harbor.ship-cargo', position: [92, -1.2, -10], heading: 0, collider: 'mesh' });
  // Fahrrinne vor den Stegen mit Bojen markiert
  for (const z of [-112, -128, -144]) {
    props.push({ asset: 'prop.harbor.buoy', position: [-30, 0, z], collider: 'none' });
    props.push({ asset: 'prop.harbor.buoy-flag', position: [30, 0, z], collider: 'none' });
  }
  // Etwas Grün am Rand
  props.push(
    ...scatter({
      seed: 23,
      count: 16,
      assets: ['prop.nature.tree-round', 'prop.nature.tree-oak', 'prop.nature.bush-large'],
      rMin: 62,
      rMax: 72,
      height: () => TOP,
      collider: 'trunk',
      avoid: [{ x: 0, z: -70, r: 30 }, { x: -70, z: -10, r: 18 }, { x: 70, z: -10, r: 20 }],
    }),
  );
  return props;
}

/** Hafeninsel – per Brücke mit der Stadtinsel verbunden. Graubox: Kaimauer, Stege ins Wasser, Heli-Landeplatz. */
export const harborIsland: IslandDefinition = {
  id: 'harbor',
  name: 'Hafeninsel',
  radius: 75,
  mapColor: '#b8b3a8',
  terrainAsset: 'island.harbor',
  proxyAsset: 'island.harbor.proxy',
  props: harborProps(),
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
    // Lagerhalle (noch kein passendes Modell in der Bibliothek)
    gbMesh(root, new THREE.BoxGeometry(24, 10, 14), [-30, 6.5, 10], GB.block, 3);
    // Heli-Plattform (leicht erhöht)
    gbMesh(root, new THREE.BoxGeometry(16, 0.2, 16), [30, 1.6, 30], GB.block, 2);
    // Stege ins Meer (auf Pfählen), Oberkante 1.5 m
    for (const x of [-18, 0, 18]) {
      gbMesh(root, new THREE.BoxGeometry(5, 0.5, 36), [x, 1.25, -88], GB.block, 3);
      for (let z = -100; z <= -76; z += 8) gbMesh(root, new THREE.CylinderGeometry(0.4, 0.4, 16, 8), [x + 2.2, -6.5, z], GB.dark, 1);
    }
  },
};
