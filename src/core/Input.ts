/**
 * Einheitlicher Eingabezustand für Tastatur, Maus und Touch.
 * Spielsysteme lesen nur diesen Zustand, nie direkt DOM-Events.
 */
export type Action = 'jump' | 'interact' | 'sprint' | 'down';

export class Input {
  /** Bewegung: x = rechts, y = vorwärts, jeweils -1..1 */
  readonly move = { x: 0, y: 0 };
  /** Kamera-Delta seit dem letzten Frame (Pixel-ähnliche Einheiten) */
  readonly look = { x: 0, y: 0 };
  zoomDelta = 0;

  private held = new Set<Action>();
  private pressedThisFrame = new Set<Action>();
  private keys = new Set<string>();
  /** Von Touch-Joystick gesetzte Bewegung (überschreibt Tastatur, falls aktiv) */
  touchMove: { x: number; y: number } | null = null;

  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(surface: HTMLElement) {
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', () => {
      this.keys.clear();
      this.held.clear();
    });
    // Desktop-Kamera: Maus ziehen + Mausrad
    surface.addEventListener('mousedown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    addEventListener('mouseup', () => (this.dragging = false));
    addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      this.addLook(e.clientX - this.lastX, e.clientY - this.lastY);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    surface.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomDelta += Math.sign(e.deltaY);
      },
      { passive: false },
    );
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  addLook(dx: number, dy: number): void {
    this.look.x += dx;
    this.look.y += dy;
  }

  press(a: Action): void {
    if (!this.held.has(a)) this.pressedThisFrame.add(a);
    this.held.add(a);
  }

  release(a: Action): void {
    this.held.delete(a);
  }

  isHeld(a: Action): boolean {
    return this.held.has(a);
  }

  /** true genau in dem Frame, in dem die Aktion ausgelöst wurde */
  wasPressed(a: Action): boolean {
    return this.pressedThisFrame.has(a);
  }

  /** Am Anfang jedes Frames: Tastaturachsen berechnen */
  update(): void {
    if (this.touchMove) {
      this.move.x = this.touchMove.x;
      this.move.y = this.touchMove.y;
      return;
    }
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const len = Math.hypot(x, y) || 1;
    this.move.x = x / len;
    this.move.y = y / len;
  }

  /** Am Ende jedes Frames: Einmal-Ereignisse zurücksetzen */
  endFrame(): void {
    this.pressedThisFrame.clear();
    this.look.x = 0;
    this.look.y = 0;
    this.zoomDelta = 0;
  }

  private static readonly ACTION_KEYS: Record<string, Action> = {
    Space: 'jump',
    KeyE: 'interact',
    Enter: 'interact',
    ShiftLeft: 'sprint',
    ShiftRight: 'sprint',
    KeyC: 'down',
    ControlLeft: 'down',
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const action = Input.ACTION_KEYS[e.code];
    if (action || e.code.startsWith('Arrow')) e.preventDefault();
    this.keys.add(e.code);
    if (action && !e.repeat) this.press(action);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    const action = Input.ACTION_KEYS[e.code];
    if (action) this.release(action);
  };
}
