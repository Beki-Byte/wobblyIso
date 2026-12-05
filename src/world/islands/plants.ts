import type { PropPlacement } from './IslandDefinition';
import { rng } from './scatter';

/**
 * Echte Pflanzen aus den bereitgestellten Nature-Kits (Blumen mit Blütenblättern, Farne, Pilze).
 * Die Inseln platzieren weiterhin ihre bewährten Kenney-Schlüssel; `realPlants` ersetzt sie am Ende
 * durch die echten Arten. Ein eigener Zufallsgenerator je Position hält das Ergebnis stabil,
 * ohne die übrige Platzierung der Inseln zu verändern.
 */
export const FLOWER_SPECIES = {
  poppy: 'prop.plant.flower-poppy',
  tulip: 'prop.plant.flower-tulip',
  daisy: 'prop.plant.flower-daisy',
  sunflower: 'prop.plant.flower-sunflower',
  coneflower: 'prop.plant.flower-coneflower',
  lavender: 'prop.plant.flower-lavender',
} as const;

const F = FLOWER_SPECIES;

/** Kenney-Blume → Art mit passender Farbe (rot, gelb/weiß, lila) */
const FLOWER_MAP: Record<string, string> = {
  'prop.nature.flower-red': F.poppy,
  'prop.nature.flower-red-b': F.tulip,
  'prop.nature.flower-red-c': F.poppy,
  'prop.nature.flower-yellow': F.daisy,
  'prop.nature.flower-yellow-b': F.daisy,
  'prop.nature.flower-yellow-c': F.sunflower,
  'prop.nature.flower-purple': F.coneflower,
  'prop.nature.flower-purple-b': F.lavender,
  'prop.nature.flower-purple-c': F.lavender,
};

/** Stiele je Horst: Lavendel und Sonnenblumen sind schon für sich groß */
const CLUMP: Record<string, [number, number]> = {
  [F.poppy]: [4, 6],
  [F.tulip]: [4, 6],
  [F.daisy]: [5, 7],
  [F.coneflower]: [3, 5],
  [F.lavender]: [2, 3],
  [F.sunflower]: [1, 2],
};

/** Kenney-Pilze → echte Pilzgruppen */
const MUSHROOM_MAP: Record<string, string[]> = {
  'prop.nature.mushrooms-red': ['prop.plant.mushroom-fly-agaric', 'prop.plant.mushroom-fly-agaric', 'prop.plant.mushroom-white-agaric'],
  'prop.nature.mushrooms-tan': ['prop.plant.mushroom-cluster'],
};

export function realPlants(props: PropPlacement[]): PropPlacement[] {
  const out: PropPlacement[] = [];
  for (const p of props) {
    const flower = FLOWER_MAP[p.asset];
    const mush = MUSHROOM_MAP[p.asset];
    if (!flower && !mush) {
      out.push(p);
      continue;
    }
    const [x, y, z] = p.position;
    const r = rng(Math.floor(x * 73.1) * 7919 + Math.floor(z * 37.7) * 104729 + 17);
    const base = p.scale ?? 1;
    if (mush) {
      // kleine Gruppe: ein großer Hut, ein, zwei kleinere daneben
      const n = mush.length === 1 ? 1 : 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const a = r() * Math.PI * 2;
        const d = k === 0 ? 0 : 0.25 + r() * 0.35;
        out.push({ asset: mush[k % mush.length], position: [x + Math.cos(a) * d, y, z + Math.sin(a) * d], heading: r() * 360, scale: k === 0 ? 1 : 0.6 + r() * 0.3, collider: 'none' });
      }
      continue;
    }
    if (y > 0.1) {
      // im Blumentopf: ein Stiel, keine Sonnenblume
      out.push({ ...p, asset: flower === F.sunflower ? F.daisy : flower, scale: 0.9 + r() * 0.2 });
      continue;
    }
    const [lo, hi] = CLUMP[flower];
    const n = lo + Math.floor(r() * (hi - lo + 1));
    const spread = flower === F.lavender || flower === F.sunflower ? 0.55 : 0.5;
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const d = k === 0 ? 0 : spread * Math.sqrt(0.2 + r() * 0.8);
      out.push({ asset: flower, position: [x + Math.cos(a) * d, y, z + Math.sin(a) * d], heading: r() * 360, scale: base * (0.85 + r() * 0.3), collider: 'none' });
    }
  }
  return out;
}

/** Waldboden-Pflanzen aus den Kits (für scatterTerrain) */
export const FOREST_FLOOR = ['prop.plant.fern-lady', 'prop.plant.fern-bracken', 'prop.plant.fern-lady', 'prop.plant.mushroom-bracket'];
