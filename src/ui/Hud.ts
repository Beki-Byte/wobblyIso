import * as THREE from 'three';

/** Bildschirm-Anzeige: Münzen, Interaktions-Hinweis, Job-Panel, Meldungen, Zielpfeil. */
export class Hud {
  private readonly el: HTMLDivElement;
  private readonly coins: HTMLSpanElement;
  private readonly prompt: HTMLDivElement;
  private readonly job: HTMLDivElement;
  private readonly jobTitle: HTMLDivElement;
  private readonly jobText: HTMLDivElement;
  private readonly jobTime: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly arrow: HTMLDivElement;
  private readonly devBadge: HTMLDivElement;
  private toastTimer = 0;
  private waypoint: THREE.Vector3 | null = null;
  private readonly tmp = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud__top">
        <div class="chip"><span class="chip__coin" aria-hidden="true"></span><span class="hud__coins">0</span></div>
      </div>
      <div class="hud__job" hidden>
        <div class="hud__job-title"></div>
        <div class="hud__job-text"></div>
        <div class="hud__job-time"></div>
      </div>
      <div class="hud__arrow" hidden></div>
      <div class="hud__prompt" hidden></div>
      <div class="hud__toast"></div>
      <div class="hud__dev" hidden></div>`;
    parent.appendChild(this.el);
    const q = <T extends HTMLElement>(s: string) => this.el.querySelector(s) as T;
    this.coins = q('.hud__coins');
    this.prompt = q('.hud__prompt');
    this.job = q('.hud__job');
    this.jobTitle = q('.hud__job-title');
    this.jobText = q('.hud__job-text');
    this.jobTime = q('.hud__job-time');
    this.toastEl = q('.hud__toast');
    this.arrow = q('.hud__arrow');
    this.devBadge = q('.hud__dev');
  }

  setCoins(n: number): void {
    this.coins.textContent = String(n);
  }

  setPrompt(text: string | null, blocked = false): void {
    this.prompt.hidden = text === null;
    if (text !== null) {
      this.prompt.textContent = text;
      this.prompt.classList.toggle('is-blocked', blocked);
    }
  }

  showJob(title: string, text: string, timeLeft: number | null): void {
    this.job.hidden = false;
    this.jobTitle.textContent = title;
    this.jobText.textContent = text;
    this.jobTime.textContent = timeLeft === null ? '' : `${Math.ceil(timeLeft)} s`;
    this.jobTime.classList.toggle('is-low', timeLeft !== null && timeLeft < 15);
  }

  hideJob(): void {
    this.job.hidden = true;
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('is-on');
    this.toastTimer = 2.6;
  }

  get waypointPosition(): THREE.Vector3 | null {
    return this.waypoint;
  }

  setWaypoint(pos: THREE.Vector3 | null): void {
    this.waypoint = pos ? pos.clone() : null;
    this.arrow.hidden = !pos;
  }

  /** Hinweis, dass Platzhalter-Grafik aktiv ist (nur sichtbar, solange Modelle fehlen). */
  setDevNotice(missing: string[]): void {
    this.devBadge.hidden = missing.length === 0;
    this.devBadge.textContent = `Entwicklungsmodus · ${missing.length} Modell(e) fehlen noch`;
    this.devBadge.title = missing.join('\n');
  }

  update(dt: number, camera: THREE.Camera): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('is-on');
    }
    // Zielpfeil am Bildschirmrand, wenn das Ziel nicht sichtbar ist
    if (this.waypoint) {
      const p = this.tmp.copy(this.waypoint).setY(this.waypoint.y + 2).project(camera);
      const behind = p.z > 1;
      let x = behind ? -p.x : p.x;
      let y = behind ? -p.y : p.y;
      const onScreen = !behind && Math.abs(x) < 0.9 && Math.abs(y) < 0.85;
      if (!onScreen) {
        const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8);
        x /= m;
        y /= m;
      }
      const sx = (x * 0.5 + 0.5) * innerWidth;
      const sy = (-y * 0.5 + 0.5) * innerHeight;
      const ang = onScreen ? 90 : (Math.atan2(-y, x) * 180) / Math.PI;
      this.arrow.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) rotate(${ang}deg)`;
      this.arrow.classList.toggle('is-onscreen', onScreen);
    }
  }
}
