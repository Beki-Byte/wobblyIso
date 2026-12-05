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
  /** Verschiebung in Metern nach dem Skalieren (z. B. damit der Rumpf zur Physik-Box passt) */
  offset?: [number, number, number];
  /** Material-Angleichung an den Spielstil (überschreibt die Werte aus der Datei) */
  metalness?: number;
  roughness?: number;
  /** Farbwerte in der Datei sind sRGB statt linear (manche Exporter) → beim Laden umrechnen */
  srgbColors?: boolean;
  /** Farben einzelner Materialien (Name → sRGB-Hex) an die Landschaft angleichen */
  colors?: Record<string, string>;
  /**
   * Nur die Knoten der obersten Ebene mit diesem Namenspräfix übernehmen (Pakete, die mehrere
   * Pflanzen nebeneinander in einer Datei liefern). Die Auswahl wird waagrecht zentriert.
   * Solche Einträge mit derselben Datei teilen sich Ladevorgang und Materialeinstellungen.
   */
  node?: string;
  /** Andere Farbtextur statt der aus der Datei (z. B. offizielle Farbvarianten eines Pakets), Pfad relativ zu public/assets/ */
  texture?: string;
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
  /** Laufende/fertige Ladevorgänge je Datei – ein Paket mit vielen Einträgen wird nur einmal geladen */
  private readonly files = new Map<string, Promise<GLTF | null>>();
  /** Gemeinsame Materialien über Dateien hinweg → weniger Zeichenaufrufe nach dem Zusammenfassen */
  private readonly materials = new Map<string, THREE.Material>();
  private readonly loader = new GLTFLoader();
  private readonly textures = new Map<string, THREE.Texture>();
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
    const scene = entry?.node ? AssetManager.pick(gltf.scene, entry.node) : (cloneSkinned(gltf.scene) as THREE.Group);
    if (entry?.scale) scene.scale.setScalar(entry.scale);
    if (entry?.rotateY) scene.rotation.y = THREE.MathUtils.degToRad(entry.rotateY);
    if (entry?.offset) scene.position.set(...entry.offset);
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
      // Paket-Einträge (node) teilen sich die Datei, alle anderen bekommen eine eigene Kopie,
      // weil sie Materialien unterschiedlich einfärben dürfen (z. B. Farbvarianten der Häuser)
      const fileKey = entry.node ? entry.file : `${key}|${entry.file}`;
      let file = this.files.get(fileKey);
      if (!file) {
        file = this.loader.loadAsync(`${this.base}${entry.file}`).then(
          (g) => {
            this.shareMaterials(g.scene, entry);
            return g;
          },
          (err) => {
            console.warn(`[Assets] ${key} (${entry.file}) konnte nicht geladen werden`, err);
            return null;
          },
        );
        this.files.set(fileKey, file);
      }
      gltf = await file;
    }
    if (gltf && entry?.node && !gltf.scene.children.some((c) => c.name.startsWith(entry.node!))) {
      console.warn(`[Assets] ${key}: kein Knoten "${entry.node}…" in ${entry.file}`);
      gltf = null;
    }
    if (!gltf) this.missing.push(key);
    this.cache.set(key, gltf);
    return gltf;
  }

  /**
   * Gleiche Materialien (gleicher Ordner, Name, Farbe) werden zu EINEM Material zusammengelegt
   * und an den Spielstil angepasst. Einige Pakete exportieren metallicFactor 1 → ohne Korrektur
   * wirken sie dunkel und speckig.
   */
  private shareMaterials(root: THREE.Object3D, entry: AssetEntry): void {
    const dir = entry.file.slice(0, entry.file.lastIndexOf('/') + 1);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const key = `${dir}|${mat.name}|${mat.color?.getHexString()}|${mat.map ? 'tex' : ''}|${entry.metalness ?? ''}|${entry.roughness ?? ''}|${entry.srgbColors ? 's' : ''}|${entry.colors?.[mat.name] ?? ''}|${mat.map ? (entry.texture ?? '') : ''}`;
      let shared = this.materials.get(key) as THREE.MeshStandardMaterial | undefined;
      if (!shared) {
        shared = mat;
        if (entry.metalness !== undefined) shared.metalness = entry.metalness;
        if (entry.roughness !== undefined) shared.roughness = entry.roughness;
        if (entry.srgbColors && shared.color) shared.color.convertSRGBToLinear();
        const override = entry.colors?.[shared.name];
        if (override && shared.color) shared.color.set(override);
        if (entry.texture && shared.map) shared.map = this.variantTexture(entry.texture, shared.map);
        this.materials.set(key, shared);
      } else if (shared !== mat) {
        mat.map?.dispose();
        mat.dispose();
      }
      m.material = shared;
    });
  }

  /** Farbvariante laden; übernimmt Abtastung und Ausrichtung der Originaltextur */
  private variantTexture(path: string, original: THREE.Texture): THREE.Texture {
    let tex = this.textures.get(path);
    if (!tex) {
      tex = new THREE.TextureLoader().load(`${this.base}${path}`);
      tex.flipY = original.flipY;
      tex.colorSpace = original.colorSpace;
      tex.wrapS = original.wrapS;
      tex.wrapT = original.wrapT;
      tex.magFilter = original.magFilter;
      tex.minFilter = original.minFilter;
      tex.channel = original.channel;
      this.textures.set(path, tex);
    }
    return tex;
  }

  /** Knoten mit Präfix kopieren und waagrecht um ihre gemeinsame Mitte zentrieren */
  private static pick(root: THREE.Object3D, prefix: string): THREE.Group {
    const g = new THREE.Group();
    for (const c of root.children) if (c.name.startsWith(prefix)) g.add(c.clone());
    const box = new THREE.Box3().setFromObject(g);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    for (const c of g.children) c.position.set(c.position.x - cx, c.position.y, c.position.z - cz);
    return g;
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
