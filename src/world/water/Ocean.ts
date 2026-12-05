import * as THREE from 'three';
import { MAX_CALM_ZONES, wavesGLSL, type WaveField } from './Waves';

/**
 * Offenes Meer:
 *  - Gitter, das mit der Kamera mitwandert (auf Rasterschritte eingerastet → kein Flimmern)
 *  - Wellen im Vertex-Shader aus derselben Funktion wie die Physik
 *  - Farbe: türkis im flachen Küstenwasser, tiefblau auf hoher See, helle Wellenkämme
 */
export class Ocean {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: { [k: string]: THREE.IUniform };
  private readonly cell: number;

  constructor(
    private readonly waves: WaveField,
    opts: { size?: number; segments?: number } = {},
  ) {
    const size = opts.size ?? 1600;
    const segments = opts.segments ?? 160;
    this.cell = size / segments;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      uTime: { value: 0 },
      uCalm: { value: Array.from({ length: MAX_CALM_ZONES }, () => new THREE.Vector4()) },
      uCalmCount: { value: 0 },
      uShallow: { value: new THREE.Color('#12a3b8') },
      uDeep: { value: new THREE.Color('#08467f') },
    };

    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.32, metalness: 0.0, envMapIntensity: 0.45, transparent: true, opacity: 0.96 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${wavesGLSL()}\nvarying float vCalm;\nvarying float vCrest;`)
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 wpXZ = (modelMatrix * vec4(position, 1.0)).xz;
           vec3 wv = waves(wpXZ);
           vec3 objectNormal = normalize(vec3(-wv.y, 1.0, -wv.z));
           vCalm = calmness(wpXZ);
           vCrest = wv.x;`,
        )
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, position.y + wv.x, position.z);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nvarying float vCalm;\nvarying float vCrest;`)
        .replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          `vec3 waterCol = mix(uDeep, uShallow, smoothstep(0.05, 0.7, vCalm));
           waterCol += vec3(0.10, 0.12, 0.12) * smoothstep(0.25, 0.55, vCrest);
           vec4 diffuseColor = vec4( waterCol, opacity );`,
        );
    };

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'ocean';
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Ruhezonen (Inseln) an den Shader übergeben. */
  syncCalmZones(): void {
    const zones = this.waves.calmZones.slice(0, MAX_CALM_ZONES);
    const arr = this.uniforms.uCalm.value as THREE.Vector4[];
    zones.forEach((z, i) => arr[i].set(z.x, z.z, z.radius, 0));
    this.uniforms.uCalmCount.value = zones.length;
  }

  update(focus: THREE.Vector3): void {
    this.uniforms.uTime.value = this.waves.time;
    // Gitter auf Rasterschritte einrasten, damit Wellen nicht "rutschen"
    this.mesh.position.set(Math.round(focus.x / this.cell) * this.cell, this.waves.seaLevel, Math.round(focus.z / this.cell) * this.cell);
  }
}
