import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Fasst viele unbewegliche Modelle (Häuser, Bäume, Felsen …) zu wenigen Meshes zusammen:
 * ein Mesh pro Material. Spart auf dem Handy hunderte Zeichenaufrufe.
 * Ergebnis liegt im Koordinatensystem von `root`.
 * `cell` teilt große Flächen zusätzlich in Abschnitte (Meter), damit nicht sichtbare Teile
 * (und Schatten außerhalb der Schattenkamera) weggelassen werden können.
 * Einfarbige Materialien ohne Textur (Blätter, Rinde, Blüten, Steine …) werden in Vertexfarben
 * umgewandelt und teilen sich ein Material – so wird ein Baum aus 3 Materialien zu einem Aufruf.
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
    const plain = plainColour(mesh.material);
    if (plain) {
      const n = g.getAttribute('position').count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([plain.color.r, plain.color.g, plain.color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    const k = `${plain ? plain.key : mesh.material.uuid}|${ck}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = { mat: plain ? plain.shared : mesh.material, geos: [] }));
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

const vertexColourMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Einfarbiges Standardmaterial → gemeinsames Vertexfarben-Material (sonst null) */
function plainColour(m: THREE.Material): { key: string; color: THREE.Color; shared: THREE.Material } | null {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.map || s.vertexColors || s.transparent || s.alphaTest > 0 || s.normalMap || s.emissiveMap) return null;
  if (s.emissive && (s.emissive.r > 0 || s.emissive.g > 0 || s.emissive.b > 0)) return null;
  const key = `vc|${s.roughness}|${s.metalness}|${s.side}|${s.flatShading}`;
  let shared = vertexColourMaterials.get(key);
  if (!shared) {
    shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s.roughness, metalness: s.metalness, side: s.side, flatShading: s.flatShading, envMapIntensity: s.envMapIntensity });
    shared.name = 'vertex-colours';
    vertexColourMaterials.set(key, shared);
  }
  return { key, color: s.color, shared };
}

function isVisible(o: THREE.Object3D, stop: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== stop; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * Viele gleiche, fein modellierte Kleinteile (echte Blumen, Pilze) als Instanzen zeichnen:
 * Jedes Modell liegt nur EINMAL im Speicher (seine Teile je Material zu einer Geometrie vereint),
 * jedes Vorkommen kostet nur eine Matrix. `root` enthält die platzierten Modelle als direkte
 * Kinder, deren Namen den Asset-Schlüssel tragen. Ergebnis im Koordinatensystem von `root`.
 */
export function instanceStatic(root: THREE.Object3D, cell: number): THREE.Group {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const protos = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material }[]>();
  const buckets = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4[] }>();
  const m4 = new THREE.Matrix4();
  for (const prop of root.children) {
    let parts = protos.get(prop.name);
    if (!parts) protos.set(prop.name, (parts = prototype(prop)));
    const rel = new THREE.Matrix4().multiplyMatrices(inv, prop.matrixWorld);
    const x = rel.elements[12];
    const z = rel.elements[14];
    const ck = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    parts.forEach((part, i) => {
      const k = `${prop.name}|${i}|${ck}`;
      let b = buckets.get(k);
      if (!b) buckets.set(k, (b = { ...part, at: [] }));
      b.at.push(rel);
    });
  }
  const out = new THREE.Group();
  out.name = 'static-instances';
  for (const { geo, mat, at } of buckets.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, at.length);
    at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;

  /** Teile eines Modells (im Modellraum) je Material zu einer Geometrie vereinen */
  function prototype(model: THREE.Object3D): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
    const back = model.matrixWorld.clone().invert();
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material) || !isVisible(mesh, model)) return;
      const src = mesh.geometry;
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv'] as const) {
        const a = src.getAttribute(name);
        if (a) g.setAttribute(name, a.clone());
      }
      if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      g.applyMatrix4(m4.multiplyMatrices(back, mesh.matrixWorld));
      const list = byMat.get(mesh.material) ?? [];
      list.push(g);
      byMat.set(mesh.material, list);
    });
    const parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
    for (const [mat, geos] of byMat) {
      const geo = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!geo) continue;
      geo.computeBoundingSphere();
      parts.push({ geo, mat });
    }
    return parts;
  }
}
