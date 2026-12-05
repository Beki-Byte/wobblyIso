import type { Action, Input } from './Input';

export interface TouchButton {
  action: Action;
  label: string;
  primary?: boolean;
}

/**
 * Mobile Steuerung:
 *  - linke Bildschirmhälfte: dynamischer Joystick (erscheint dort, wo der Daumen aufsetzt)
 *  - rechte Bildschirmhälfte: Kamera drehen durch Wischen
 *  - Aktionsknöpfe rechts unten – je nach Situation (zu Fuß, Auto, Boot, Heli …) andere
 * Mehrere Finger gleichzeitig funktionieren (Pointer Events, je Finger eigene ID).
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly actionsEl: HTMLDivElement;
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private readonly radius = 56;
  private schemeKey = '';
  private readonly pressed = new Map<number, Action>();

  constructor(
    private readonly input: Input,
    parent: HTMLElement,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    const left = document.createElement('div');
    left.className = 'touch__zone touch__zone--left';
    const right = document.createElement('div');
    right.className = 'touch__zone touch__zone--right';
    this.base = document.createElement('div');
    this.base.className = 'joy';
    this.knob = document.createElement('div');
    this.knob.className = 'joy__knob';
    this.base.appendChild(this.knob);
    this.actionsEl = document.createElement('div');
    this.actionsEl.className = 'touch__actions';
    this.root.append(left, right, this.base, this.actionsEl);
    parent.appendChild(this.root);

    left.addEventListener('pointerdown', this.onJoyDown);
    right.addEventListener('pointerdown', this.onLookDown);
    addEventListener('pointermove', this.onMove, { passive: false });
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);

    // Touch-Steuerung nur anzeigen, wenn wirklich getippt wird
    addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (e.pointerType === 'touch') document.body.classList.add('is-touch');
      },
      { capture: true },
    );
  }

  /** Knöpfe für die aktuelle Situation setzen (wird nur bei Änderung neu aufgebaut). */
  setScheme(buttons: TouchButton[]): void {
    const key = buttons.map((b) => `${b.action}:${b.label}:${b.primary ? 1 : 0}`).join('|');
    if (key === this.schemeKey) return;
    this.schemeKey = key;
    // gedrückte Knöpfe sauber loslassen
    for (const a of this.pressed.values()) this.input.release(a);
    this.pressed.clear();
    this.actionsEl.replaceChildren();
    this.actionsEl.dataset.count = String(buttons.length);
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.className = `tbtn${b.primary ? ' tbtn--primary' : ''}`;
      btn.textContent = b.label;
      btn.setAttribute('aria-label', b.label);
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('is-down');
        this.pressed.set(e.pointerId, b.action);
        this.input.press(b.action);
      });
      const up = (e: PointerEvent) => {
        btn.classList.remove('is-down');
        this.pressed.delete(e.pointerId);
        this.input.release(b.action);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      this.actionsEl.appendChild(btn);
    }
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
