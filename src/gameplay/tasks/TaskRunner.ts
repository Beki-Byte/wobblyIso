import * as THREE from 'three';
import type { AssetManager } from '../../assets/AssetManager';
import type { World } from '../../world/World';
import type { Interactable, InteractionSystem } from '../Interaction';
import type { Progress } from '../Progress';
import { Effect, beam, checkpointRing } from './fx';
import { Places } from './places';
import type { ActionName, BuiltTask, Mover, Step, TaskDef, TempProp } from './types';

export interface TaskHud {
  showJob(title: string, text: string, timeLeft: number | null): void;
  hideJob(): void;
  toast(text: string): void;
  setWaypoint(pos: THREE.Vector3 | null): void;
}

export interface TaskContext {
  playerPosition(): THREE.Vector3;
  /** Position der Figur oder des Fahrzeugs, in dem sie sitzt */
  focusPosition(): THREE.Vector3;
  /** ID des Fahrzeugs, in dem die Figur sitzt, sonst null */
  currentVehicle(): string | null;
  vehicleSpeed(): number;
  /** Handlung der Figur melden (für spätere Animationen); null = keine */
  setAction(action: ActionName | null): void;
  hud: TaskHud;
  /** Auswahl an einer Aufgaben-Tafel anzeigen */
  openBoard(title: string, tasks: TaskDef[]): void;
}

export interface TaskResult {
  task: TaskDef;
  coins: number;
  seconds: number;
  newBest: boolean;
  levelUp: number | null;
}

/** Job-Stufe aus Erfahrung: 1, 2, 3 … (je Stufe etwas mehr Lohn) */
export const jobLevel = (xp: number): number => Math.floor(Math.sqrt(xp / 40)) + 1;

const COLORS: Record<string, string> = { main: '#ffb02e', side: '#7dd3fc', challenge: '#c084fc', job: '#ffd84a' };

/**
 * Führt Missionen, Jobs und Herausforderungen aus (gemeinsame Aufgaben-Engine).
 * Startpunkte sind Tafeln an POIs; Schritte siehe types.ts. Es läuft immer höchstens eine Aufgabe.
 */
export class TaskRunner {
  readonly places: Places;
  private active: { def: TaskDef; built: BuiltTask } | null = null;
  private stepIndex = 0;
  private stepTime = 0;
  private elapsed = 0;
  private timeLeft = 0;
  /** collect: noch offene Ziele (Indizes) */
  private remaining: number[] = [];
  private cpIndex = 0;

  private readonly marker: { group: THREE.Group; material: THREE.MeshBasicMaterial };
  private readonly smallMarkers: { group: THREE.Group; material: THREE.MeshBasicMaterial }[] = [];
  private readonly ring: THREE.Mesh;
  private readonly effects: { fx: Effect; target: number | null }[] = [];
  private water: Effect | null = null;
  private readonly temp: THREE.Object3D[] = [];
  private tempProps: (THREE.Object3D | null)[] = [];
  private carryBox: THREE.Object3D | null = null;
  private carryLabel: string | null = null;
  private holdItem: (() => void) | null = null;
  private landed: string | null = null;
  private readonly listeners = new Set<(r: TaskResult) => void>();
  private readonly startListeners = new Set<(t: TaskDef) => void>();
  private time = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly world: World,
    private readonly assets: AssetManager,
    readonly tasks: TaskDef[],
    private readonly progress: Progress,
    private readonly ctx: TaskContext,
    private readonly interactions: InteractionSystem,
  ) {
    this.places = new Places(world);
    this.marker = beam('#ffd84a');
    this.marker.group.visible = false;
    scene.add(this.marker.group);
    this.ring = checkpointRing('#c084fc', 5);
    this.ring.visible = false;
    scene.add(this.ring);

    // Aufgaben-Tafeln an den Startorten (eine Tafel je Ort, Auswahl im Menü)
    const byStart = new Map<string, TaskDef[]>();
    for (const t of tasks) byStart.set(t.start, [...(byStart.get(t.start) ?? []), t]);
    for (const [poi, list] of byStart) {
      const pos = world.poiPosition(poi);
      const name = world.poiName(poi);
      const sign = beam('#ffffff', 1.1, 6);
      sign.material.opacity = 0.4;
      this.boards.push(pos);
      sign.group.position.copy(pos);
      scene.add(sign.group);
      interactions.add({
        label: `Aufgaben: ${name}`,
        position: pos,
        radius: 3.6,
        enabled: () => this.active === null,
        onInteract: () => this.ctx.openBoard(name, list.filter((t) => this.available(t) || this.locked(t))),
      });
    }
  }

  onComplete(l: (r: TaskResult) => void): void {
    this.listeners.add(l);
  }

  onStart(l: (t: TaskDef) => void): void {
    this.startListeners.add(l);
  }

  get current(): TaskDef | null {
    return this.active?.def ?? null;
  }

  get isRunning(): boolean {
    return this.active !== null;
  }

  // ---------- Verfügbarkeit ----------
  done(t: TaskDef): boolean {
    return this.progress.timesCompleted(t.id) > 0;
  }

  /** Voraussetzungen fehlen noch */
  locked(t: TaskDef): boolean {
    return !!t.requires?.some((r) => this.progress.timesCompleted(r) === 0);
  }

  available(t: TaskDef): boolean {
    return !this.locked(t) && (t.repeatable || !this.done(t));
  }

  startPosition(t: TaskDef): THREE.Vector3 {
    return this.world.poiPosition(t.start);
  }

  startName(t: TaskDef): string {
    return this.world.poiName(t.start);
  }

  // ---------- Ablauf ----------
  start(def: TaskDef): void {
    if (this.active) this.cleanup();
    const level = def.job ? jobLevel(this.progress.xp(def.job)) : 1;
    const built = def.build({ world: this.world, places: this.places, rand: Math.random, level });
    if (!built.steps.length) {
      this.ctx.hud.toast('Gerade gibt es hier nichts zu tun.');
      return;
    }
    this.active = { def, built };
    this.stepIndex = 0;
    this.elapsed = 0;
    this.timeLeft = built.timeLimit ?? 0;
    this.tempProps = [];
    (built.props ?? []).forEach((p, i) => void this.spawnProp(p, i));
    this.ctx.hud.toast(`${def.kind === 'job' ? 'Job' : def.kind === 'challenge' ? 'Herausforderung' : 'Mission'}: ${def.name}`);
    this.startListeners.forEach((l) => l(def));
    this.enterStep();
  }

  cancel(reason: string): void {
    if (!this.active) return;
    this.cleanup();
    this.ctx.hud.toast(reason);
  }

  private cleanup(): void {
    this.active = null;
    this.marker.group.visible = false;
    this.ring.visible = false;
    this.smallMarkers.forEach((m) => (m.group.visible = false));
    this.clearEffects();
    for (const o of this.temp) o.removeFromParent();
    this.temp.length = 0;
    this.tempProps = [];
    this.setCarry(null);
    this.setHold(null);
    this.ctx.setAction(null);
    this.ctx.hud.hideJob();
    this.ctx.hud.setWaypoint(null);
  }

  private async spawnProp(p: TempProp, index: number): Promise<void> {
    const m = await this.assets.get(p.asset);
    if (!this.active) return;
    const o = m.scene;
    o.position.copy(p.at);
    o.rotation.y = THREE.MathUtils.degToRad(p.heading ?? 0);
    if (p.scale) o.scale.setScalar(p.scale);
    o.visible = (p.fromStep ?? 0) <= this.stepIndex;
    o.userData.fromStep = p.fromStep ?? 0;
    this.scene.add(o);
    this.temp.push(o);
    this.tempProps[index] = o;
  }

  /** Objekt, das beim Erledigen eines Ziels erscheint (bleibt bis Aufgabenende) */
  private async placeObject(pl: { asset: string; heading?: number; scale?: number; at?: THREE.Vector3 }, at: THREE.Vector3): Promise<void> {
    const task = this.active;
    const m = await this.assets.get(pl.asset);
    if (this.active !== task || !task) return;
    m.scene.position.copy(pl.at ?? at);
    m.scene.rotation.y = THREE.MathUtils.degToRad(pl.heading ?? 0);
    if (pl.scale) m.scene.scale.setScalar(pl.scale);
    m.scene.userData.fromStep = 0;
    this.scene.add(m.scene);
    this.temp.push(m.scene);
  }

  private clearEffects(): void {
    for (const e of this.effects) e.fx.dispose();
    this.effects.length = 0;
    this.water?.dispose();
    this.water = null;
  }

  private get step(): Step {
    return this.active!.built.steps[this.stepIndex];
  }

  private enterStep(): void {
    const step = this.step;
    this.stepTime = 0;
    this.landed = null;
    this.clearEffects();
    this.marker.group.visible = false;
    this.ring.visible = false;
    this.smallMarkers.forEach((m) => (m.group.visible = false));
    this.setHold(null);
    this.ctx.setAction(null);
    for (const o of this.temp) o.visible = (o.userData.fromStep ?? 0) <= this.stepIndex;
    this.setCarry('carry' in step ? (step.carry ?? null) : null);
    const color = COLORS[this.active!.def.kind];
    this.marker.material.color.set(color);

    if (step.type === 'goto' || step.type === 'hold') {
      this.placeMarker(step.at, step.radius ?? (step.type === 'hold' ? 2.4 : 4));
      if (step.effect) this.addEffect(step.effect, step.effectAt ?? step.at, null);
      if (step.type === 'hold') this.setHold(step.at, step.radius ?? 2.4, step.label, step.seconds, step.action, () => this.advance(), null, step.effectAt);
      this.ctx.hud.setWaypoint(step.at);
    } else if (step.type === 'collect') {
      this.remaining = step.targets.map((_, i) => i);
      step.targets.forEach((t, i) => t.effect && this.addEffect(t.effect, t.effectAt ?? t.at, i));
      this.refreshCollect();
    } else if (step.type === 'checkpoints') {
      this.cpIndex = 0;
      this.placeRing();
    } else if (step.type === 'land') {
      const at = this.zoneCenter(step.zone);
      if (at) {
        this.placeMarker(at, 6);
        this.ctx.hud.setWaypoint(at);
      }
    } else {
      this.ctx.hud.setWaypoint(step.at ?? null);
      if (step.action) this.ctx.setAction(step.action);
    }
  }

  /** Mitte eines Landeplatzes (Welt); bewegt sich mit, z. B. auf dem Flugzeugträger */
  private zoneCenter(key: string): THREE.Vector3 | null {
    const z = this.world.landingZones.find((l) => `${l.ownerName}:${l.def.id}` === key);
    return z ? new THREE.Vector3(...z.def.position).applyMatrix4(z.ownerMatrix()) : null;
  }

  private placeMarker(at: THREE.Vector3, radius: number): void {
    this.marker.group.position.copy(at);
    this.marker.group.scale.setScalar(Math.max(0.6, radius / 3));
    this.marker.group.visible = true;
  }

  private placeRing(): void {
    const step = this.step as Extract<Step, { type: 'checkpoints' }>;
    const p = step.points[this.cpIndex];
    const next = step.points[this.cpIndex + 1] ?? step.points[this.cpIndex - 1] ?? p;
    this.ring.position.copy(p);
    this.ring.position.y += 3;
    this.ring.lookAt(next.x, this.ring.position.y, next.z);
    this.ring.visible = true;
    this.ctx.hud.setWaypoint(p);
  }

  private addEffect(kind: Effect['kind'], at: THREE.Vector3, target: number | null): void {
    const fx = new Effect(kind);
    fx.points.position.copy(at);
    if (kind === 'fire') fx.points.position.y += 3.5;
    this.scene.add(fx.points);
    this.effects.push({ fx, target });
  }

  /** collect: Markierungen an allen offenen Zielen, Wegpfeil zum nächsten */
  private refreshCollect(): void {
    const step = this.step as Extract<Step, { type: 'collect' }>;
    this.smallMarkers.forEach((m) => (m.group.visible = false));
    const color = COLORS[this.active!.def.kind];
    this.remaining.forEach((ti, k) => {
      let m = this.smallMarkers[k];
      if (!m) {
        m = beam(color, 1.6, 10);
        this.scene.add(m.group);
        this.smallMarkers.push(m);
      }
      m.material.color.set(color);
      m.group.position.copy(step.targets[ti].at);
      m.group.visible = true;
    });
    const p = this.ctx.focusPosition();
    const nearest = this.remaining.map((i) => step.targets[i].at).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0] ?? null;
    this.ctx.hud.setWaypoint(nearest);
    this.setHold(null);
  }

  /** Halten-Interaktion an einem Ziel anmelden (E halten / Touch-Knopf halten) */
  private setHold(
    at: THREE.Vector3 | null,
    radius = 2.4,
    label = '',
    seconds = 1,
    action: ActionName = 'search',
    done?: () => void,
    target: number | null = null,
    aimAt?: THREE.Vector3,
  ): void {
    this.holdItem?.();
    this.holdItem = null;
    if (!at || !done) return;
    const item: Interactable = {
      label,
      position: at,
      radius,
      holdSeconds: seconds,
      action,
      onHold: (on) => {
        this.ctx.setAction(on ? action : null);
        if (on && action === 'extinguish') this.sprayAt(aimAt ?? at);
        if (!on && this.water) this.water.points.visible = false;
      },
      onHoldProgress: (f) => {
        if (action === 'extinguish') for (const e of this.effects) if (e.fx.kind === 'fire' && e.target === target) e.fx.strength = 1 - f;
      },
      onInteract: () => {
        this.ctx.setAction(null);
        done();
      },
    };
    this.holdItem = this.interactions.add(item);
  }

  private sprayAt(at: THREE.Vector3): void {
    if (!this.water) {
      this.water = new Effect('water');
      this.scene.add(this.water.points);
    }
    const from = this.ctx.playerPosition();
    this.water.points.visible = true;
    this.water.points.position.copy(from).setY(from.y + 1.2);
    this.water.aim.copy(at).setY(at.y + 3).sub(this.water.points.position);
  }

  private moverOk(m: Mover | undefined): boolean {
    const v = this.ctx.currentVehicle();
    if (!m) return true;
    if (m === 'foot') return v === null;
    if (m === 'vehicle') return v !== null;
    return v === m;
  }

  private moverHint(m: Mover | undefined): string {
    if (!m || this.moverOk(m)) return '';
    if (m === 'foot') return ' (erst aussteigen)';
    if (m === 'vehicle') return ' (mit einem Fahrzeug)';
    return ' (mit dem passenden Fahrzeug)';
  }

  /** Heli-Landung melden (vom Spiel, wenn eine saubere Landung erkannt wurde) */
  notifyLanding(zoneKey: string): void {
    this.landed = zoneKey;
  }

  private advance(): void {
    this.stepIndex++;
    if (this.stepIndex >= this.active!.built.steps.length) this.finish();
    else this.enterStep();
  }

  private finish(): void {
    const { def, built } = this.active!;
    const seconds = this.elapsed;
    let coins = built.reward.coins;
    if (built.reward.fast && seconds <= built.reward.fast.par) coins += built.reward.fast.coins;
    let levelUp: number | null = null;
    if (def.job) {
      const before = jobLevel(this.progress.xp(def.job));
      this.progress.addXp(def.job, (built.orders ?? 1) * 10);
      this.progress.addOrders(def.job, built.orders ?? 1);
      const after = jobLevel(this.progress.xp(def.job));
      if (after > before) levelUp = after;
    }
    const newBest = def.timed ? this.progress.submitTime(def.id, Math.round(seconds * 10) / 10) : false;
    this.progress.addCoins(coins);
    this.progress.completeJob(def.id);
    if (built.reward.unlock) this.progress.addUnlock(built.reward.unlock);
    this.cleanup();
    const parts = [`Geschafft! +${coins} Münzen`];
    if (built.reward.fast && seconds <= built.reward.fast.par) parts.push('(Tempo-Bonus)');
    if (newBest) parts.push(`· Bestzeit ${seconds.toFixed(1)} s`);
    if (levelUp) parts.push(`· Job-Stufe ${levelUp}!`);
    this.ctx.hud.toast(def.outro ? `${def.outro} ${parts.join(' ')}` : parts.join(' '));
    const r: TaskResult = { task: def, coins, seconds, newBest, levelUp };
    this.listeners.forEach((l) => l(r));
  }

  private setCarry(label: string | null): void {
    if (label === this.carryLabel) return;
    this.carryLabel = label;
    if (!label) {
      if (this.carryBox) this.carryBox.visible = false;
      return;
    }
    if (!this.carryBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), new THREE.MeshStandardMaterial({ color: '#c8925a', roughness: 0.8 }));
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.2), new THREE.MeshStandardMaterial({ color: '#f2e2b8', roughness: 0.7 }));
      tape.position.y = 0.25;
      const g = new THREE.Group();
      g.add(box, tape);
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      this.carryBox = g;
      this.scene.add(g);
    }
    this.carryBox.visible = true;
  }

  /** Standorte der Aufgaben-Tafeln (für die Minikarte) */
  readonly boards: THREE.Vector3[] = [];

  /** Ziele für die Minikarte */
  mapTargets(): THREE.Vector3[] {
    if (!this.active) return [];
    const step = this.step;
    if (step.type === 'collect') return this.remaining.map((i) => step.targets[i].at);
    return [];
  }

  update(dt: number): void {
    this.time += dt;
    const pulse = 0.28 + Math.sin(this.time * 3) * 0.08;
    this.marker.material.opacity = pulse;
    this.marker.group.rotation.y += dt * 0.6;
    for (const m of this.smallMarkers) m.material.opacity = pulse;
    for (const e of this.effects) e.fx.update(dt);
    if (this.water?.points.visible) this.water.update(dt);
    if (this.carryBox?.visible) {
      const v = this.ctx.currentVehicle();
      const p = this.ctx.focusPosition();
      this.carryBox.position.set(p.x, p.y + (v ? 2.6 : 2.1) + Math.sin(this.time * 4) * 0.05, p.z);
      this.carryBox.rotation.y += dt * 0.8;
    }
    if (!this.active) return;
    const { def, built } = this.active;
    const step = this.step;
    this.stepTime += dt;
    this.elapsed += dt;
    if (built.timeLimit) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return this.cancel('Zeit abgelaufen – versuch es nochmal!');
    }
    const p = this.ctx.focusPosition();
    const near = (at: THREE.Vector3, r: number) => Math.hypot(p.x - at.x, p.z - at.z) < r && Math.abs(p.y - at.y) < Math.max(6, r);
    let text = step.text;
    let done = false;

    if (step.type === 'wait') {
      done = this.stepTime >= step.seconds && this.moverOk(step.mover);
      text += this.moverHint(step.mover);
    } else if (step.type === 'goto') {
      const ok = this.moverOk(step.mover);
      text += this.moverHint(step.mover);
      const slow = !step.stop || this.ctx.vehicleSpeed() < 2;
      if (ok && near(step.at, step.radius ?? 4) && !slow) text += ' – anhalten!';
      done = ok && slow && near(step.at, step.radius ?? 4);
    } else if (step.type === 'hold') {
      text += this.moverHint('foot');
    } else if (step.type === 'collect') {
      const ok = this.moverOk(step.mover);
      text += ` (${step.targets.length - this.remaining.length}/${step.targets.length})` + this.moverHint(step.mover);
      // Ziel in Reichweite?
      for (const ti of this.remaining) {
        const t = step.targets[ti];
        if (!near(t.at, step.radius ?? 3)) continue;
        if (step.seconds <= 0) {
          if (ok) this.collected(ti);
        } else if (!this.holdItem || this.holdTarget !== ti) {
          this.holdTarget = ti;
          this.setHold(t.at, step.radius ?? 3, step.label ?? 'Erledigen', step.seconds, step.action ?? 'search', () => this.collected(ti), ti, t.effectAt);
        }
        break;
      }
      done = this.remaining.length === 0;
    } else if (step.type === 'checkpoints') {
      text += ` (${this.cpIndex}/${step.points.length})` + this.moverHint(step.mover);
      const cp = step.points[this.cpIndex];
      if (this.moverOk(step.mover) && Math.hypot(p.x - cp.x, p.z - cp.z) < (step.radius ?? 6) && Math.abs(p.y - cp.y) < 9) {
        this.cpIndex++;
        if (this.cpIndex >= step.points.length) done = true;
        else this.placeRing();
      }
    } else if (step.type === 'land') {
      done = this.landed === step.zone;
      const at = this.zoneCenter(step.zone);
      if (at) {
        this.marker.group.position.copy(at);
        this.ctx.hud.setWaypoint(at);
      }
    }

    this.ctx.hud.showJob(def.name, text, built.timeLimit ? Math.max(0, this.timeLeft) : def.timed ? this.elapsed : null);
    if (done) this.advance();
  }

  private holdTarget = -1;

  private collected(ti: number): void {
    const step = this.step as Extract<Step, { type: 'collect' }>;
    for (const pl of step.targets[ti].place ?? []) void this.placeObject(pl, step.targets[ti].at);
    (this.active!.built.props ?? []).forEach((tp, i) => {
      if (tp.untilCollected === ti && this.tempProps[i]) this.tempProps[i]!.removeFromParent();
    });
    this.remaining = this.remaining.filter((i) => i !== ti);
    this.holdTarget = -1;
    // Effekt dieses Ziels entfernen
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (this.effects[i].target === ti) {
        this.effects[i].fx.dispose();
        this.effects.splice(i, 1);
      }
    }
    const left = this.remaining.length;
    if (left) this.ctx.hud.toast(`${step.targets.length - left} von ${step.targets.length} erledigt`);
    this.refreshCollect();
  }
}
