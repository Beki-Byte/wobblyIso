import * as THREE from 'three';
import { Graybox } from '../../assets/AssetManager';

/**
 * Bausteine für Graubox-Testgelände (nur Entwicklung, KEINE finale Grafik).
 * Alle Inseln haben einen Sockel bis unter den Meeresboden, damit nichts darunter durchfällt.
 */
export const GB = {
  ground: '#a9b8a4',
  sand: '#cfc6a8',
  block: '#d6d9de',
  dark: '#9aa0a8',
};

export function gbMesh(root: THREE.Group, geo: THREE.BufferGeometry, pos: [number, number, number], color = GB.block, repeat = 2, rot: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geo, Graybox.material(color, repeat));
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = m.receiveShadow = true;
  root.add(m);
  return m;
}

/** Inselsockel: flaches Plateau (Höhe top) mit Böschung bis zum Meeresboden. */
export function islandBase(root: THREE.Group, radius: number, top: number, shoreWidth: number, color = GB.ground, shoreColor = GB.sand): void {
  const floor = -14;
  gbMesh(root, new THREE.CylinderGeometry(radius, radius, 1, 72), [0, top - 0.5, 0], color, Math.round(radius / 2.5));
  gbMesh(root, new THREE.CylinderGeometry(radius, radius + shoreWidth, top - floor - 1, 72, 1, true), [0, (top - 1 + floor) / 2, 0], shoreColor, Math.round(radius / 3));
}
