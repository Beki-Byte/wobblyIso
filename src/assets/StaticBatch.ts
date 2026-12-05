import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Fasst viele unbewegliche Modelle (Häuser, Bäume, Felsen …) zu wenigen Meshes zusammen:
 * ein Mesh pro Material. Spart auf dem Handy hunderte Zeichenaufrufe.
 * Ergebnis liegt im Koordinatensystem von `root`.
 * `cell` teilt große Flächen zusätzlich in Abschnitte (Meter), damit nicht sichtbare Teile
 * (und Schatten außerhalb der Schattenkamera) weggelassen werden können.
 */
export function mergeStatic(root: THREE.Object3D, cell = Infinity): THREE.Group {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const m4 = new THREE.Matrix4();
  const center = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !isVisible(mesh, root)) return;
    const src = mesh.geometry;
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv'] as const) {
      const a = src.getAttribute(name);
      if (a) g.setAttribute(name, a.clone());
    }
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.applyMatrix4(m4.multiplyMatrices(inv, mesh.matrixWorld));
    g.computeBoundingSphere();
    center.copy(g.boundingSphere!.center);
    const ck = Number.isFinite(cell) ? `${Math.floor(center.x / cell)},${Math.floor(center.z / cell)}` : '';
    const k = `${mesh.material.uuid}|${ck}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = { mat: mesh.material, geos: [] }));
    b.geos.push(g);
  });
  const out = new THREE.Group();
  out.name = 'static-batch';
  for (const { mat, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

function isVisible(o: THREE.Object3D, stop: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== stop; p = p.parent) if (!p.visible) return false;
  return true;
}
