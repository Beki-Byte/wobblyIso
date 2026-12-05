import * as THREE from 'three';
import { Graybox } from '../../assets/AssetManager';
import type { IslandDefinition } from './IslandDefinition';

/**
 * Startinsel der Birthday Edition.
 * Solange "island.starter" im Manifest fehlt, wird ein Graubox-Testgelände gebaut:
 * flacher Boden, Rampen, Stufen und ein Hügel – zum Testen von Steuerung,
 * Kamera und Fahrzeugphysik. Das ist KEINE finale Grafik.
 */
export const starterIsland: IslandDefinition = {
  id: 'starter',
  name: 'Iso Island',
  terrainAsset: 'island.starter',
  waterLevel: -0.6,
  playerSpawn: { position: [0, 1, 6], heading: 180 },
  vehicles: [{ vehicle: 'car.starter', position: [6, 1, 0], heading: 180 }],
  pois: [
    { id: 'depot', name: 'Paketlager', position: [-14, 0, -6] },
    { id: 'lighthouse', name: 'Leuchtturm', position: [34, 0, -30] },
    { id: 'ferris', name: 'Riesenrad', position: [-30, 0, 28] },
    { id: 'beach', name: 'Strand', position: [40, 0, 26] },
  ],
  buildGraybox(scene) {
    const root = new THREE.Group();
    root.name = 'GRAYBOX_starter';

    const ground = new THREE.Mesh(new THREE.CylinderGeometry(70, 74, 2, 64), Graybox.material('#a9b8a4', 28));
    ground.position.y = -1;
    ground.receiveShadow = true;
    root.add(ground);

    const add = (geo: THREE.BufferGeometry, pos: [number, number, number], rotX = 0, rotY = 0, color = '#d6d9de') => {
      const m = new THREE.Mesh(geo, Graybox.material(color, 2));
      m.position.set(...pos);
      m.rotation.set(rotX, rotY, 0);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      return m;
    };
    // Rampen in verschiedenen Steigungen
    add(new THREE.BoxGeometry(6, 0.5, 12), [-12, 1.2, 14], -0.2);
    add(new THREE.BoxGeometry(6, 0.5, 14), [20, 2.2, 10], -0.32, 0.6);
    // Stufen
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(4, 0.3 * (i + 1), 1.2), [-24, 0.15 * (i + 1), -4 - i * 1.2]);
    // Hügel
    const hill = add(new THREE.SphereGeometry(14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), [-6, -6, -36], 0, 0, '#c4ceba');
    hill.scale.y = 0.75;
    // Säulen als Kamera-Kollisionstest
    for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.8, 0.8, 5, 16), [26 + i * 4, 2.5, -10]);
    // POI-Markierungsflächen
    for (const [x, z] of [[-14, -6], [34, -30], [-30, 28], [40, 26]] as const)
      add(new THREE.CylinderGeometry(3, 3, 0.1, 32), [x, 0.05, z], 0, 0, '#b8c2cc');

    scene.add(root);
    return root;
  },
};
