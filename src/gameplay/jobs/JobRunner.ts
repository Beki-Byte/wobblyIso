import * as THREE from 'three';
import type { Island } from '../../world/Island';
import type { InteractionSystem } from '../Interaction';
import type { Progress } from '../Progress';
import type { JobDefinition } from './JobDefinition';

export interface JobContext {
  playerPosition(): THREE.Vector3;
  /** ID des Fahrzeugs, in dem die Figur sitzt, sonst null */
  currentVehicle(): string | null;
  hud: {
    showJob(title: string, text: string, timeLeft: number | null): void;
    hideJob(): void;
    toast(text: string): void;
    setWaypoint(pos: THREE.Vector3 | null): void;
  };
}

/**
 * Führt Jobs aus: Annehmen an einer Job-Tafel, Schritte nacheinander abarbeiten,
 * Zeitlimit, Belohnung. Zeigt am aktuellen Ziel eine Leuchtmarkierung.
 */
export class JobRunner {
  private active: JobDefinition | null = null;
  private stepIndex = 0;
  private stepTime = 0;
  private timeLeft = 0;
  private readonly marker: THREE.Group;
  private readonly markerMat: THREE.MeshBasicMaterial;

  constructor(
    scene: THREE.Scene,
    private readonly island: Island,
    jobs: JobDefinition[],
    private readonly progress: Progress,
    private readonly ctx: JobContext,
    interactions: InteractionSystem,
  ) {
    // Zielmarkierung: halbtransparente Lichtsäule (Gameplay-Hinweis, keine Weltgrafik)
    this.markerMat = new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    this.marker = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 14, 32, 1, true), this.markerMat);
    beam.position.y = 7;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.4, 48), this.markerMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    this.marker.add(beam, ring);
    this.marker.visible = false;
    scene.add(this.marker);

    // Job-Tafeln an den Start-POIs
    const byPoi = new Map<string, JobDefinition[]>();
    for (const j of jobs.filter((j) => j.island === island.def.id)) {
      byPoi.set(j.startPoi, [...(byPoi.get(j.startPoi) ?? []), j]);
    }
    for (const [poiId, list] of byPoi) {
      const poi = this.poiPos(poiId);
      let next = 0;
      interactions.add({
        label: 'Job annehmen',
        position: poi,
        radius: 3.2,
        enabled: () => this.active === null,
        blockedReason: () => {
          const j = list[next % list.length];
          return j.license && !progress.hasLicense(j.license) ? 'Dafür brauchst du erst den passenden Führerschein.' : null;
        },
        onInteract: () => {
          const j = list[next % list.length];
          next++;
          this.start(j);
        },
      });
    }
  }

  get isRunning(): boolean {
    return this.active !== null;
  }

  private poiPos(id: string): THREE.Vector3 {
    const p = this.island.def.pois.find((p) => p.id === id);
    if (!p) throw new Error(`POI "${id}" fehlt auf Insel ${this.island.def.id}`);
    return new THREE.Vector3(...p.position);
  }

  start(job: JobDefinition): void {
    this.active = job;
    this.stepIndex = 0;
    this.stepTime = 0;
    this.timeLeft = job.timeLimit ?? 0;
    this.ctx.hud.toast(`Job: ${job.name}`);
    this.enterStep();
  }

  cancel(reason: string): void {
    this.active = null;
    this.marker.visible = false;
    this.ctx.hud.hideJob();
    this.ctx.hud.setWaypoint(null);
    this.ctx.hud.toast(reason);
  }

  private enterStep(): void {
    const step = this.active!.steps[this.stepIndex];
    this.stepTime = 0;
    if (step.type === 'goto') {
      const pos = this.poiPos(step.poi);
      this.marker.position.copy(pos);
      this.marker.visible = true;
      this.ctx.hud.setWaypoint(pos);
    } else {
      this.marker.visible = false;
      this.ctx.hud.setWaypoint(null);
    }
  }

  update(dt: number, time: number): void {
    this.markerMat.opacity = 0.28 + Math.sin(time * 3) * 0.08;
    this.marker.rotation.y += dt * 0.6;
    const job = this.active;
    if (!job) return;
    const step = job.steps[this.stepIndex];
    this.stepTime += dt;
    if (job.timeLimit) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return this.cancel('Zeit abgelaufen – versuch es nochmal!');
    }

    let done = false;
    let text = step.text;
    if (step.type === 'wait') {
      done = this.stepTime >= step.seconds;
    } else {
      const target = this.poiPos(step.poi);
      const p = this.ctx.playerPosition();
      const dist = Math.hypot(p.x - target.x, p.z - target.z);
      const vehicleOk = !step.inVehicle || this.ctx.currentVehicle() === step.inVehicle;
      if (!vehicleOk) text += ' (mit dem Fahrzeug)';
      done = dist < (step.radius ?? 3) && vehicleOk;
    }
    this.ctx.hud.showJob(job.name, text, job.timeLimit ? Math.max(0, this.timeLeft) : null);

    if (done) {
      this.stepIndex++;
      if (this.stepIndex >= job.steps.length) {
        this.progress.addCoins(job.reward);
        this.progress.completeJob(job.id);
        this.active = null;
        this.marker.visible = false;
        this.ctx.hud.hideJob();
        this.ctx.hud.setWaypoint(null);
        this.ctx.hud.toast(`Geschafft! +${job.reward} Münzen`);
      } else this.enterStep();
    }
  }
}
