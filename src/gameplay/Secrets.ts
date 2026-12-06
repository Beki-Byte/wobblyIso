import * as THREE from 'three';
import type { World } from '../world/World';
import type { Progress } from './Progress';

/** Ort eines Geheimnisses: Inselkoordinate (y = Höhe über Boden/Wasser), Flugzeugträger-Deck oder feste Weltposition */
type Spot = { island: string; x: number; z: number; y?: number } | { ship: [number, number, number] } | { world: [number, number, number] };

export interface StarDef {
  id: string;
  spot: Spot;
  /** Hinweis im Aufgabenbuch (für Schatzkarten / Suche) */
  hint: string;
}

export interface DiscoveryDef {
  id: string;
  name: string;
  spot: Spot;
  radius: number;
}

/** 30 Goldsterne an Stellen der bestehenden Welt (Wege-Enden, Stege, Gipfel, Brücke, Träger …) */
export const STARS: StarDef[] = [
  // Stadt
  { id: 's.city.summit', spot: { island: 'city', x: -182, z: -144 }, hint: 'Ganz oben auf dem Aussichtshügel der Stadt' },
  { id: 's.city.forest', spot: { island: 'city', x: -200, z: -120 }, hint: 'Mitten im Stadtwald' },
  { id: 's.city.forest-w', spot: { island: 'city', x: -250, z: -88 }, hint: 'Am Westrand des Stadtwalds' },
  { id: 's.city.park', spot: { island: 'city', x: 200, z: 80 }, hint: 'Im Stadtpark im Osten' },
  { id: 's.city.roundabout', spot: { island: 'city', x: 150, z: 8 }, hint: 'In der Mitte des Kreisverkehrs' },
  { id: 's.city.prom-w', spot: { island: 'city', x: -128, z: 124 }, hint: 'Am westlichen Ende der Uferpromenade' },
  { id: 's.city.prom', spot: { island: 'city', x: 60, z: 190 }, hint: 'An der Uferpromenade im Süden' },
  { id: 's.city.north', spot: { island: 'city', x: -10, z: -192 }, hint: 'Am Ende der Nordstraße' },
  { id: 's.city.west', spot: { island: 'city', x: -256, z: 8 }, hint: 'Am westlichen Ende der Hauptstraße' },
  { id: 's.city.ne', spot: { island: 'city', x: 236, z: -96 }, hint: 'Am Ende der Straße im Nordosten' },
  { id: 's.city.underbridge', spot: { world: [292, 1.2, 14] }, hint: 'Unten am Wasser, unter der Brücke' },
  // Brücke
  { id: 's.bridge', spot: { world: [337, 11, 8] }, hint: 'Ganz oben auf dem Brückenbogen' },
  // Strand
  { id: 's.beach.summit', spot: { island: 'beach', x: -12, z: -108 }, hint: 'Auf dem Gipfel der Strandinsel' },
  { id: 's.beach.ridge', spot: { island: 'beach', x: 200, z: -60 }, hint: 'Am Ende des Kammwegs' },
  { id: 's.beach.cove-pier', spot: { island: 'beach', x: 212, z: 38, y: 2.6 }, hint: 'Am Ende des Stegs in der Palmenbucht' },
  { id: 's.beach.camp', spot: { island: 'beach', x: -206, z: -48 }, hint: 'In einer Ecke des Zeltplatzes' },
  { id: 's.beach.forest-path', spot: { island: 'beach', x: -140, z: -60 }, hint: 'Am Waldweg zum Gipfel' },
  { id: 's.beach.pier', spot: { island: 'beach', x: 20, z: 170, y: 2.7 }, hint: 'Ganz vorne am Strandsteg' },
  { id: 's.beach.village', spot: { island: 'beach', x: -175, z: 92 }, hint: 'Am Ende der Dorfstraße' },
  { id: 's.beach.road-e', spot: { island: 'beach', x: 172, z: 36 }, hint: 'Am Ende der Inselstraße' },
  { id: 's.beach.forest', spot: { island: 'beach', x: 40, z: -120 }, hint: 'Tief im Wald der Strandinsel' },
  // Hafen
  { id: 's.harbor.jetty-w', spot: { island: 'harbor', x: -140, z: -147, y: 3.05 }, hint: 'Am Ende des ersten Bootsstegs' },
  { id: 's.harbor.jetty-e', spot: { island: 'harbor', x: -50, z: -147, y: 3.05 }, hint: 'Am Ende des letzten Bootsstegs' },
  { id: 's.harbor.fish-pier', spot: { island: 'harbor', x: -40, z: 94, y: 3.05 }, hint: 'Auf dem Steg im Fischereihafen' },
  { id: 's.harbor.helipad', spot: { island: 'harbor', x: -110, z: -62 }, hint: 'In einer Ecke des Heli-Landeplatzes' },
  { id: 's.harbor.quay', spot: { island: 'harbor', x: -30, z: 46 }, hint: 'Auf dem Kai am Fischereihafen' },
  { id: 's.harbor.ferry', spot: { island: 'harbor', x: 144, z: 110 }, hint: 'Ganz außen am Fähranleger' },
  { id: 's.harbor.beach-pier', spot: { island: 'harbor', x: -150, z: 134, y: 2.6 }, hint: 'Am Ende des kleinen Stegs im Süden des Hafens' },
  // Flugzeugträger (bewegt sich mit)
  { id: 's.carrier.bow', spot: { ship: [0, 13, 70] }, hint: 'Vorne auf dem Flugzeugträger' },
  { id: 's.carrier.stern', spot: { ship: [10, 13, -78] }, hint: 'Hinten auf dem Flugzeugträger' },
];

/** Geheime Orte: beim ersten Besuch Entdeckung + Münzen */
export const DISCOVERIES: DiscoveryDef[] = [
  { id: 'd.city.summit', name: 'Gipfel der Stadt', spot: { island: 'city', x: -186, z: -148 }, radius: 10 },
  { id: 'd.city.forest', name: 'Waldlichtung', spot: { island: 'city', x: -200, z: -120 }, radius: 14 },
  { id: 'd.bridge', name: 'Brückenbogen', spot: { world: [337, 10, 8] }, radius: 9 },
  { id: 'd.beach.summit', name: 'Gipfel der Strandinsel', spot: { island: 'beach', x: -20, z: -103 }, radius: 10 },
  { id: 'd.beach.cove', name: 'Palmenbucht', spot: { island: 'beach', x: 190, z: 40 }, radius: 18 },
  { id: 'd.beach.camp', name: 'Zeltplatz', spot: { island: 'beach', x: -195, z: -62 }, radius: 12 },
  { id: 'd.beach.pier', name: 'Ende des Strandstegs', spot: { island: 'beach', x: 20, z: 170, y: 1.7 }, radius: 6 },
  { id: 'd.carrier', name: 'Deck des Flugzeugträgers', spot: { ship: [0, 12, 0] }, radius: 70 },
];

const STAR_COINS = 10;
const DISCOVERY_COINS = 25;

function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.28 : 0.62;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
  g.center();
  return g;
}

/**
 * Goldsterne und geheime Orte. Sterne sind Spiel-Hinweise (kleines leuchtendes Symbol), keine Weltgrafik.
 * Pro Bild nur ein Abstandsvergleich je Stern; Sterne außerhalb von 140 m sind ausgeblendet.
 */
export class Secrets {
  private readonly stars: { def: StarDef; mesh: THREE.Mesh }[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly cache = new Map<Spot, THREE.Vector3>();
  private time = 0;
  /** Gefundener Stern / entdeckter Ort (für Meldungen im Spiel) */
  onStar: (found: number, total: number) => void = () => {};
  onDiscovery: (d: DiscoveryDef) => void = () => {};

  constructor(
    scene: THREE.Scene,
    private readonly world: World,
    private readonly progress: Progress,
    private readonly shipLocalToWorld: (local: [number, number, number], out: THREE.Vector3) => THREE.Vector3 | null,
  ) {
    const geo = starGeometry();
    const mat = new THREE.MeshStandardMaterial({ color: '#ffc83a', emissive: '#b87800', emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.35 });
    for (const def of STARS) {
      if (progress.hasStar(def.id)) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(1.3);
      mesh.castShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      this.stars.push({ def, mesh });
    }
  }

  get total(): number {
    return STARS.length;
  }

  /** Weltposition eines Ortes (null, wenn der Träger fehlt) */
  position(spot: Spot, out = new THREE.Vector3()): THREE.Vector3 | null {
    if ('ship' in spot) return this.shipLocalToWorld(spot.ship, out);
    // Inseln bewegen sich nicht: einmal berechnen, dann aus dem Zwischenspeicher
    let p = this.cache.get(spot);
    if (!p) {
      p = 'world' in spot ? new THREE.Vector3(...spot.world) : this.world.island(spot.island).toWorld([spot.x, spot.y ?? 1, spot.z]);
      this.cache.set(spot, p);
    }
    return out.copy(p);
  }

  /** Noch nicht gefundene Sterne (für Schatzkarten) */
  missingStars(): StarDef[] {
    return STARS.filter((s) => !this.progress.hasStar(s.id));
  }

  /** reach: Abstand zum Einsammeln (zu Fuß kleiner, im Fahrzeug größer) */
  update(dt: number, focus: THREE.Vector3, reach = 2.4): void {
    this.time += dt;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      const p = this.position(s.def.spot, this.tmp);
      if (!p) continue;
      const d = p.distanceTo(focus);
      s.mesh.visible = d < 140;
      if (!s.mesh.visible) continue;
      s.mesh.position.copy(p).setY(p.y + Math.sin(this.time * 2 + i) * 0.15);
      s.mesh.rotation.y = this.time * 1.8 + i;
      if (d < reach) {
        s.mesh.removeFromParent();
        this.stars.splice(i, 1);
        if (this.progress.addStar(s.def.id)) {
          this.progress.addCoins(STAR_COINS);
          this.onStar(this.progress.starCount, STARS.length);
        }
      }
    }
    // Entdeckungen (wenige, günstig)
    for (const d of DISCOVERIES) {
      if (this.progress.hasDiscovery(d.id)) continue;
      const p = this.position(d.spot, this.tmp);
      if (!p) continue;
      const near = Math.hypot(p.x - focus.x, p.z - focus.z) < d.radius && Math.abs(p.y - focus.y) < Math.max(8, d.radius / 4);
      if (near && this.progress.addDiscovery(d.id)) {
        this.progress.addCoins(DISCOVERY_COINS);
        this.onDiscovery(d);
      }
    }
  }
}

export const STAR_REWARD = STAR_COINS;
export const DISCOVERY_REWARD = DISCOVERY_COINS;
