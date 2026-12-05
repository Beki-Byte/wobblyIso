import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * Himmel, Sonne, Umgebungslicht und Nebel.
 * Die Tageszeit (0..24) steuert Sonnenstand, Lichtfarbe und Himmel.
 * Eine Umgebungs-Map aus dem Himmel sorgt für weiche, leicht glänzende Oberflächen.
 */
export class Environment {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly sky: Sky;
  private readonly pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly envScene = new THREE.Scene();
  private readonly sunDir = new THREE.Vector3();
  private lastEnvHour = -99;

  /** Tageszeit in Stunden; 18.6 ≈ goldener Sonnenuntergang */
  hour = 17.2;
  /** Wie schnell die Zeit läuft (Spielstunden pro echter Sekunde); 0 = angehalten */
  timeScale = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer,
  ) {
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4;
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight('#cfe6ff', '#6b8f5a', 0.9);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048);
    s.bias = -0.0004;
    s.normalBias = 0.03;
    s.radius = 3;
    const c = s.camera;
    c.left = -40;
    c.right = 40;
    c.top = 40;
    c.bottom = -40;
    c.near = 1;
    c.far = 220;
    scene.add(this.sun, this.sun.target);

    scene.fog = new THREE.Fog('#bcd8f0', 320, 1500);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene.add(new Sky());
    this.apply();
  }

  /** Schattenkamera folgt dem Spieler, damit Schatten überall scharf bleiben. */
  follow(focus: THREE.Vector3): void {
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 100);
    this.sun.target.position.copy(focus);
  }

  update(dt: number): void {
    if (this.timeScale === 0) return;
    this.hour = (this.hour + dt * this.timeScale) % 24;
    this.apply();
  }

  private apply(): void {
    // Sonnenbahn: 6 Uhr Aufgang im Osten, 18.75 Uhr Untergang im Westen
    const t = (this.hour - 6) / 12.75; // 0..1 über den Tag
    const elevation = Math.sin(Math.PI * THREE.MathUtils.clamp(t, -0.15, 1.15)) * 62; // Grad
    const azimuth = 100 + t * 160; // Grad
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);

    // Farben: mittags neutral, abends golden-rosa, nachts bläulich
    const day = THREE.MathUtils.smoothstep(elevation, -4, 18);
    const golden = 1 - THREE.MathUtils.smoothstep(elevation, 2, 26);
    const sunColor = new THREE.Color('#fff4e0').lerp(new THREE.Color('#ffae6b'), golden);
    this.sun.color.copy(sunColor);
    this.sun.intensity = 0.15 + day * 2.55;
    this.hemi.intensity = 0.2 + day * 0.55;
    this.hemi.color.set('#cfe6ff').lerp(new THREE.Color('#ffd2b8'), golden * 0.6);
    this.renderer.toneMappingExposure = 0.35 + day * 0.37;
    (this.scene.fog as THREE.Fog).color.set('#bcd8f0').lerp(new THREE.Color('#f3b89a'), golden * 0.7).multiplyScalar(0.25 + day * 0.75);

    // Umgebungs-Map nur bei spürbarer Änderung neu berechnen (teuer)
    if (Math.abs(this.hour - this.lastEnvHour) > 0.25) {
      const envSky = this.envScene.children[0] as Sky;
      Object.assign(envSky.material.uniforms.turbidity, { value: 4 });
      envSky.material.uniforms.rayleigh.value = 1.6;
      envSky.material.uniforms.sunPosition.value.copy(this.sunDir);
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.25 + day * 0.15;
      this.lastEnvHour = this.hour;
    }
  }
}
