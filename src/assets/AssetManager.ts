import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Ein Eintrag in public/assets/manifest.json.
 * Jedes Modell bekommt einen stabilen Schlüssel (z. B. "vehicle.car.starter"),
 * Code verweist nur auf Schlüssel, nie auf Dateipfade.
 */
export interface AssetEntry {
  /** Pfad relativ zu public/assets/ (z. B. "models/vehicles/car.glb") */
  file: string;
  /** Einheitliche Skalierung beim Laden (Standard 1 = Modell ist in Metern) */
  scale?: number;
  /** Drehung um Y in Grad, falls das Modell nicht nach +Z schaut */
  rotateY?: number;
  /** Lizenzangaben – Pflicht, siehe docs/ASSETS.md */
  license: string;
  author: string;
  source: string;
}

export interface Manifest {
  assets: Record<string, AssetEntry>;
}

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  /** true, wenn das echte Modell fehlt und ein Graubox-Platzhalter verwendet wird */
  isPlaceholder: boolean;
}

type Progress = (loaded: number, total: number, label: string) => void;

/**
 * Lädt GLB-Modelle anhand des Manifests, cached sie und liefert Klone.
 * Fehlt eine Datei, wird ein klar erkennbarer Graubox-Platzhalter erzeugt,
 * damit das Spiel trotzdem startet (Entwicklungsmodus – keine finale Grafik).
 */
export class AssetManager {
  private manifest: Manifest = { assets: {} };
  private readonly cache = new Map<string, GLTF | null>();
  private readonly loader = new GLTFLoader();
  private readonly base = `${import.meta.env.BASE_URL}assets/`;
  readonly missing: string[] = [];

  constructor() {
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  async loadManifest(): Promise<void> {
    try {
      const res = await fetch(`${this.base}manifest.json`, { cache: 'no-cache' });
      if (res.ok) this.manifest = (await res.json()) as Manifest;
    } catch {
      console.warn('[Assets] manifest.json nicht gefunden – nur Platzhalter verfügbar.');
    }
  }

  has(key: string): boolean {
    return key in this.manifest.assets;
  }

  /** Mehrere Schlüssel vorab laden (für den Ladebildschirm). */
  async preload(keys: string[], onProgress?: Progress): Promise<void> {
    let done = 0;
    await Promise.all(
      keys.map(async (k) => {
        await this.loadRaw(k);
        done++;
        onProgress?.(done, keys.length, k);
      }),
    );
  }

  /**
   * Liefert eine eigenständige Kopie des Modells (mit Skeletten),
   * oder einen Platzhalter, falls das Modell (noch) nicht existiert.
   */
  async get(key: string, placeholder?: () => THREE.Object3D): Promise<LoadedModel> {
    const gltf = await this.loadRaw(key);
    if (!gltf) {
      const group = new THREE.Group();
      group.name = `PLACEHOLDER:${key}`;
      group.add(placeholder ? placeholder() : AssetManager.defaultPlaceholder());
      return { scene: group, animations: [], isPlaceholder: true };
    }
    const entry = this.manifest.assets[key];
    const scene = cloneSkinned(gltf.scene) as THREE.Group;
    if (entry?.scale) scene.scale.setScalar(entry.scale);
    if (entry?.rotateY) scene.rotation.y = THREE.MathUtils.degToRad(entry.rotateY);
    const wrapper = new THREE.Group();
    wrapper.name = key;
    wrapper.add(scene);
    AssetManager.prepare(wrapper);
    return { scene: wrapper, animations: gltf.animations, isPlaceholder: false };
  }

  private async loadRaw(key: string): Promise<GLTF | null> {
    if (this.cache.has(key)) return this.cache.get(key)!;
    const entry = this.manifest.assets[key];
    let gltf: GLTF | null = null;
    if (entry) {
      try {
        gltf = await this.loader.loadAsync(`${this.base}${entry.file}`);
      } catch (err) {
        console.warn(`[Assets] ${key} (${entry.file}) konnte nicht geladen werden`, err);
      }
    }
    if (!gltf) this.missing.push(key);
    this.cache.set(key, gltf);
    return gltf;
  }

  /** Schatten aktivieren, Kollisions-Hilfsmeshes ausblenden. */
  static prepare(root: THREE.Object3D): void {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (AssetManager.isColliderNode(m)) {
        m.visible = false;
        return;
      }
      m.castShadow = true;
      m.receiveShadow = true;
    });
  }

  /** Namenskonvention: Meshes mit Präfix "COL_" sind reine Kollisionsformen. */
  static isColliderNode(o: THREE.Object3D): boolean {
    return /^COL_/i.test(o.name) || /^COL_/i.test(o.parent?.name ?? '');
  }

  /** Neutraler Graubox-Block – bewusst schlicht, damit niemand ihn für Endgrafik hält. */
  static defaultPlaceholder(size = new THREE.Vector3(1, 1, 1)): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), Graybox.material());
    mesh.position.y = size.y / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** Gemeinsames Graubox-Material mit Raster, eindeutig als Entwicklungs-Platzhalter erkennbar. */
export const Graybox = {
  _tex: null as THREE.CanvasTexture | null,
  texture(): THREE.CanvasTexture {
    if (this._tex) return this._tex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#9aa0a8';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#7d838c';
    g.lineWidth = 2;
    g.strokeRect(1, 1, 126, 126);
    g.strokeStyle = '#8b9199';
    g.beginPath();
    g.moveTo(64, 0);
    g.lineTo(64, 128);
    g.moveTo(0, 64);
    g.lineTo(128, 64);
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this._tex = t;
    return t;
  },
  material(color = '#ffffff', repeat = 1): THREE.MeshStandardMaterial {
    const map = this.texture().clone();
    map.repeat.set(repeat, repeat);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color, map, roughness: 0.9 });
  },
};
