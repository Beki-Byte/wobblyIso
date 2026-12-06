import type * as THREE from 'three';
import type { Island } from '../world/Island';
import type { World } from '../world/World';

export interface MapMarker {
  x: number;
  z: number;
  kind: 'vehicle' | 'ship' | 'boat' | 'heli' | 'target' | 'star' | 'board';
}

/**
 * Minikarte (oben rechts) + Kompassband (oben Mitte).
 * Karte ist nach Norden ausgerichtet (−Z = Norden), der Spieler ist ein Pfeil in der Mitte.
 * Der Maßstab zoomt automatisch heraus, je schneller man unterwegs ist (Heli, Boot).
 */
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly compass: HTMLDivElement;
  private readonly strip: HTMLDivElement;
  private scale = 0.6; // Pixel pro Meter
  private readonly dpr = Math.min(devicePixelRatio, 2);
  private size = 150;

  constructor(
    parent: HTMLElement,
    private readonly world: World,
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'minimap';
    this.canvas = document.createElement('canvas');
    wrap.appendChild(this.canvas);
    parent.appendChild(wrap);
    this.ctx = this.canvas.getContext('2d')!;
    this.compass = document.createElement('div');
    this.compass.className = 'compass';
    this.strip = document.createElement('div');
    this.strip.className = 'compass__strip';
    // Himmelsrichtungen alle 45°, zweimal hintereinander für nahtloses Scrollen
    const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    for (let r = 0; r < 3; r++)
      for (const d of dirs) {
        const s = document.createElement('span');
        s.textContent = d;
        if (d === 'N') s.className = 'is-north';
        this.strip.appendChild(s);
      }
    this.compass.appendChild(this.strip);
    const needle = document.createElement('i');
    needle.className = 'compass__needle';
    this.compass.appendChild(needle);
    parent.appendChild(this.compass);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private readonly outlines = new Map<Island, [number, number][]>();
  private readonly roadCache = new Map<Island, ReturnType<Island['roadsWorld']>>();
  private outline(i: Island): [number, number][] {
    let o = this.outlines.get(i);
    if (!o) this.outlines.set(i, (o = i.outlineWorld()));
    return o;
  }
  private roads(i: Island): ReturnType<Island['roadsWorld']> {
    let r = this.roadCache.get(i);
    if (!r) this.roadCache.set(i, (r = i.roadsWorld()));
    return r;
  }

  private resize(): void {
    this.size = innerWidth < 700 ? 112 : 150;
    this.canvas.width = this.canvas.height = this.size * this.dpr;
    this.canvas.style.width = this.canvas.style.height = `${this.size}px`;
  }

  /**
   * @param pos Spielerposition
   * @param heading Blickrichtung der Kamera (rad, 0 = +Z)
   * @param speed aktuelle Geschwindigkeit (für Auto-Zoom)
   */
  update(dt: number, pos: THREE.Vector3, heading: number, speed: number, markers: MapMarker[]): void {
    const targetScale = speed > 25 ? 0.18 : speed > 10 ? 0.32 : 0.6;
    this.scale += (targetScale - this.scale) * Math.min(1, dt * 1.5);

    // Kompass: Norden = −Z. heading 0 schaut nach +Z (Süden)
    const deg = (((180 - (heading * 180) / Math.PI) % 360) + 360) % 360; // Kompasskurs: 0 = N, 90 = O
    const spanPx = 56; // Abstand zwischen zwei Einträgen (45°)
    const offset = (deg / 45) * spanPx + 8 * spanPx;
    this.strip.style.transform = `translateX(${-offset}px)`;

    const c = this.ctx;
    const s = this.size * this.dpr;
    const k = this.scale * this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, s, s);
    c.save();
    c.beginPath();
    c.arc(s / 2, s / 2, s / 2 - 2 * this.dpr, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#2a84b8';
    c.fillRect(0, 0, s, s);
    const toMap = (x: number, z: number): [number, number] => [s / 2 + (x - pos.x) * k, s / 2 + (z - pos.z) * k];

    // Inseln: echte Küstenlinie (falls vorhanden), sonst Kreis
    for (const island of this.world.islands) {
      const outline = this.outline(island);
      if (outline.length) {
        c.lineJoin = 'round';
        c.beginPath();
        outline.forEach(([x, z], i) => {
          const [mx, my] = toMap(x, z);
          if (i === 0) c.moveTo(mx, my);
          else c.lineTo(mx, my);
        });
        c.closePath();
        c.strokeStyle = 'rgba(255,255,255,0.22)';
        c.lineWidth = 22 * k;
        c.stroke();
        c.fillStyle = island.def.mapColor;
        c.fill();
        // Straßen und Wege
        c.lineCap = 'round';
        for (const r of this.roads(island)) {
          c.strokeStyle = r.path ? 'rgba(214,176,120,0.9)' : '#f4efe4';
          c.lineWidth = Math.max(r.path ? 1 : 1.5 * this.dpr, r.width * k * (r.path ? 0.6 : 0.8));
          c.beginPath();
          r.pts.forEach(([x, z], i) => {
            const [mx, my] = toMap(x, z);
            if (i === 0) c.moveTo(mx, my);
            else c.lineTo(mx, my);
          });
          if (r.loop) c.closePath();
          c.stroke();
        }
        continue;
      }
      const [x, y] = toMap(island.center.x, island.center.z);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.beginPath();
      c.arc(x, y, (island.def.radius + 25) * k, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = island.def.mapColor;
      c.beginPath();
      c.arc(x, y, island.def.radius * k, 0, Math.PI * 2);
      c.fill();
    }
    // Brücken
    c.strokeStyle = '#e9e4d8';
    c.lineCap = 'round';
    for (const b of this.world.def.bridges) {
      c.lineWidth = Math.max(2 * this.dpr, b.width * k);
      const [x1, y1] = toMap(b.from[0], b.from[2]);
      const [x2, y2] = toMap(b.to[0], b.to[2]);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
    // Marker
    for (const m of markers) {
      let [x, y] = toMap(m.x, m.z);
      const r = s / 2 - 8 * this.dpr;
      const dx = x - s / 2;
      const dy = y - s / 2;
      const len = Math.hypot(dx, dy);
      const clamped = len > r;
      if (clamped && m.kind !== 'target' && m.kind !== 'ship') continue;
      if (clamped) {
        x = s / 2 + (dx / len) * r;
        y = s / 2 + (dy / len) * r;
      }
      c.fillStyle = m.kind === 'target' ? '#ffd84a' : m.kind === 'star' ? '#ff9f1a' : m.kind === 'ship' ? '#3b4a5c' : '#ffffff';
      c.strokeStyle = '#1b2a4a';
      c.lineWidth = 1.5 * this.dpr;
      c.beginPath();
      const rad = (m.kind === 'ship' ? 5 : m.kind === 'target' ? 5 : 3.2) * this.dpr;
      if (m.kind === 'ship') c.rect(x - rad, y - rad * 1.6, rad * 2, rad * 3.2);
      else if (m.kind === 'board') c.rect(x - 3.5 * this.dpr, y - 3.5 * this.dpr, 7 * this.dpr, 7 * this.dpr);
      else if (m.kind === 'star') {
        // kleine Raute für Goldsterne (Schatzkarte)
        c.moveTo(x, y - 4.5 * this.dpr);
        c.lineTo(x + 3.5 * this.dpr, y);
        c.lineTo(x, y + 4.5 * this.dpr);
        c.lineTo(x - 3.5 * this.dpr, y);
        c.closePath();
      }
      else c.arc(x, y, rad, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    // Spieler-Pfeil (zeigt in Kamerarichtung)
    c.translate(s / 2, s / 2);
    c.rotate(-heading + Math.PI);
    c.fillStyle = '#ff6b4a';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2 * this.dpr;
    c.beginPath();
    c.moveTo(0, -9 * this.dpr);
    c.lineTo(6 * this.dpr, 7 * this.dpr);
    c.lineTo(0, 3 * this.dpr);
    c.lineTo(-6 * this.dpr, 7 * this.dpr);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    // Rand + N
    c.strokeStyle = '#fffaf0';
    c.lineWidth = 3 * this.dpr;
    c.beginPath();
    c.arc(s / 2, s / 2, s / 2 - 2 * this.dpr, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#fffaf0';
    c.font = `800 ${11 * this.dpr}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.fillText('N', s / 2, 14 * this.dpr);
  }
}
