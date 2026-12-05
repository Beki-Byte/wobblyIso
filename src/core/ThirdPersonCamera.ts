import * as THREE from 'three';
import type { Input } from './Input';
import { Groups, type Physics } from './Physics';

export interface CameraTarget {
  /** Punkt, um den die Kamera kreist (Weltkoordinaten) */
  getCameraFocus(out: THREE.Vector3): THREE.Vector3;
  /** Gewünschter Abstand (Fahrzeuge brauchen mehr Abstand als die Figur) */
  cameraDistance: number;
  /** Optional: Blickrichtung, an der sich die Kamera automatisch ausrichtet (z. B. Fahrzeug-Heading) */
  getAutoYaw?(): number | null;
}

/**
 * Orbit-Kamera hinter dem Ziel:
 *  - Drehen per Maus/Touch, Zoom per Mausrad
 *  - weiches Nachziehen, kollidiert nicht durch Wände (Raycast gegen die Welt)
 *  - folgt bei Fahrzeugen automatisch der Fahrtrichtung, wenn nicht manuell gedreht wird
 */
export class ThirdPersonCamera {
  yaw = Math.PI;
  pitch = 0.32;
  private zoom = 1;
  private target: CameraTarget | null = null;
  private readonly focus = new THREE.Vector3();
  private readonly smoothFocus = new THREE.Vector3();
  private currentDist = 6;
  private idleLook = 0;
  private initialized = false;

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly input: Input,
    private readonly physics: Physics,
  ) {}

  setTarget(t: CameraTarget): void {
    this.target = t;
  }

  /** Vorwärtsrichtung der Kamera auf dem Boden (für Bewegung relativ zur Kamera) */
  groundForward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  update(dt: number): void {
    if (!this.target) return;
    const lookSpeed = 0.0045;
    const { look } = this.input;
    if (look.x !== 0 || look.y !== 0) this.idleLook = 0;
    else this.idleLook += dt;
    this.yaw -= look.x * lookSpeed;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * lookSpeed, -0.25, 1.2);
    this.zoom = THREE.MathUtils.clamp(this.zoom + this.input.zoomDelta * 0.12, 0.55, 1.8);

    // Automatisches Ausrichten (Fahrzeuge), wenn der Spieler die Kamera eine Weile nicht dreht
    const autoYaw = this.target.getAutoYaw?.();
    if (autoYaw != null && this.idleLook > 0.8) {
      const desired = autoYaw + Math.PI;
      let d = desired - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 2.2);
    }

    this.target.getCameraFocus(this.focus);
    if (!this.initialized) {
      this.smoothFocus.copy(this.focus);
      this.initialized = true;
    }
    this.smoothFocus.lerp(this.focus, 1 - Math.exp(-dt * 14));

    const desiredDist = this.target.cameraDistance * this.zoom;
    const dir = this.tmpDir.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );

    // Kamera-Kollision: nicht hinter Wände/Bäume schieben
    const hit = this.physics.raycast(this.smoothFocus, dir, desiredDist, (Groups.WORLD << 16) | Groups.WORLD);
    const allowed = hit !== null ? Math.max(0.8, hit - 0.3) : desiredDist;
    // schnell heranzoomen bei Hindernis, langsam wieder herauszoomen
    const k = allowed < this.currentDist ? 20 : 4;
    this.currentDist += (allowed - this.currentDist) * Math.min(1, dt * k);

    this.tmpPos.copy(this.smoothFocus).addScaledVector(dir, this.currentDist);
    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.smoothFocus);
  }
}
