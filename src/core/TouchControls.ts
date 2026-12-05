import type { Action, Input } from './Input';

/**
 * Mobile Steuerung:
 *  - linke Bildschirmhälfte: dynamischer Joystick (erscheint dort, wo der Daumen aufsetzt)
 *  - rechte Bildschirmhälfte: Kamera drehen durch Wischen
 *  - Aktionsbuttons rechts unten
 * Funktioniert mit mehreren Fingern gleichzeitig (Pointer Events).
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private readonly radius = 56;
  private readonly buttons = new Map<Action, HTMLButtonElement>();

  constructor(
    private readonly input: Input,
    parent: HTMLElement,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.innerHTML = `
      <div class="touch__zone touch__zone--left"></div>
      <div class="touch__zone touch__zone--right"></div>
      <div class="joy"><div class="joy__knob"></div></div>
      <div class="touch__actions">
        <button class="tbtn tbtn--interact" data-action="interact" aria-label="Interagieren">E</button>
        <button class="tbtn tbtn--sprint" data-action="sprint" aria-label="Rennen">»</button>
        <button class="tbtn tbtn--jump" data-action="jump" aria-label="Springen">⤒</button>
      </div>`;
    parent.appendChild(this.root);
    this.base = this.root.querySelector('.joy')!;
    this.knob = this.root.querySelector('.joy__knob')!;

    const left = this.root.querySelector<HTMLDivElement>('.touch__zone--left')!;
    const right = this.root.querySelector<HTMLDivElement>('.touch__zone--right')!;
    left.addEventListener('pointerdown', this.onJoyDown);
    right.addEventListener('pointerdown', this.onLookDown);
    addEventListener('pointermove', this.onMove, { passive: false });
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);

    this.root.querySelectorAll<HTMLButtonElement>('.tbtn').forEach((btn) => {
      const action = btn.dataset.action as Action;
      this.buttons.set(action, btn);
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('is-down');
        input.press(action);
      });
      const up = () => {
        btn.classList.remove('is-down');
        input.release(action);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
    });

    // Touch-Steuerung nur anzeigen, wenn wirklich getippt wird
    const show = (e: PointerEvent) => {
      if (e.pointerType === 'touch') document.body.classList.add('is-touch');
    };
    addEventListener('pointerdown', show, { capture: true });
  }

  /** Beschriftung / Sichtbarkeit eines Buttons kontextabhängig anpassen */
  setButton(action: Action, label: string | null): void {
    const btn = this.buttons.get(action);
    if (!btn) return;
    btn.hidden = label === null;
    if (label !== null) btn.textContent = label;
  }

  private onJoyDown = (e: PointerEvent) => {
    if (this.joyId !== null) return;
    e.preventDefault();
    this.joyId = e.pointerId;
    this.joyOrigin = { x: e.clientX, y: e.clientY };
    this.base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    this.base.classList.add('is-active');
    this.setKnob(0, 0);
    this.input.touchMove = { x: 0, y: 0 };
  };

  private onLookDown = (e: PointerEvent) => {
    if (this.lookId !== null) return;
    e.preventDefault();
    this.lookId = e.pointerId;
    this.lookLast = { x: e.clientX, y: e.clientY };
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerId === this.joyId) {
      e.preventDefault();
      let dx = e.clientX - this.joyOrigin.x;
      let dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > this.radius) {
        dx = (dx / len) * this.radius;
        dy = (dy / len) * this.radius;
      }
      this.setKnob(dx, dy);
      // kleine Totzone, danach weich ansteigend
      const n = Math.min(1, len / this.radius);
      const strength = n < 0.12 ? 0 : (n - 0.12) / 0.88;
      const ang = Math.atan2(dy, dx);
      this.input.touchMove = { x: Math.cos(ang) * strength, y: -Math.sin(ang) * strength };
    } else if (e.pointerId === this.lookId) {
      e.preventDefault();
      this.input.addLook((e.clientX - this.lookLast.x) * 1.4, (e.clientY - this.lookLast.y) * 1.4);
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.base.classList.remove('is-active');
      this.input.touchMove = null;
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  };

  private setKnob(x: number, y: number): void {
    this.knob.style.transform = `translate(${x}px, ${y}px)`;
  }
}
