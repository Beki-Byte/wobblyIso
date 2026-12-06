import * as THREE from 'three';
import type { BuildContext, BuiltTask, Step, TaskDef, TempProp } from './types';

/**
 * Die sechs Jobs. Jede Schicht wählt echte Adressen, Straßenränder und Müllcontainer der bestehenden Stadt.
 * Höhere Job-Stufe = etwas mehr Aufträge pro Schicht und mehr Lohn.
 */

const lift = (v: THREE.Vector3, y: number) => v.clone().setY(v.y + y);
const clampN = (n: number, max: number) => Math.max(1, Math.min(max, n));

// ---------- Paketlieferant ----------
function parcel({ world, places, rand, level }: BuildContext): BuiltTask {
  const depot = world.poiPosition('city.depot');
  const n = clampN(2 + level, 6);
  const homes = places.pickAddresses(rand, n, { near: depot, maxDist: 330, minGap: 45 });
  return {
    steps: [
      { type: 'wait', text: 'Pakete werden eingeladen …', seconds: 1.5, action: 'load', carry: 'Pakete' },
      {
        type: 'collect',
        text: 'Liefere die Pakete an die Haustüren',
        targets: homes.map((a) => ({ at: a.door })),
        seconds: 0.8,
        action: 'deliver',
        label: 'Paket abgeben',
        mover: 'foot',
        radius: 2.6,
        carry: 'Pakete',
      },
      { type: 'goto', text: 'Fahr zurück zum Paketlager', at: depot, radius: 10, mover: 'vehicle' },
    ],
    timeLimit: 150 + homes.length * 50,
    reward: { coins: homes.length * (10 + level * 2), fast: { par: 60 + homes.length * 35, coins: 15 } },
    orders: homes.length,
  };
}

// ---------- Taxifahrer ----------
function taxi({ world, places, rand, level }: BuildContext): BuiltTask {
  const plaza = world.poiPosition('city.plaza');
  const fares = clampN(1 + level, 4);
  const steps: Step[] = [];
  let from = plaza;
  let dist = 0;
  for (let i = 0; i < fares; i++) {
    const [pick] = places.pickCurbs(rand, 1, 0, { near: from, minDist: 40, maxDist: 220 });
    const [drop] = pick ? places.pickCurbs(rand, 1, 0, { near: pick.at, minDist: 120, maxDist: 380 }) : [];
    if (!pick || !drop) break;
    const label = fares > 1 ? ` (${i + 1}/${fares})` : '';
    steps.push(
      { type: 'goto', text: `Hol den Fahrgast am Straßenrand ab${label}`, at: pick.at, radius: 5, stop: true, mover: 'vehicle' },
      { type: 'wait', text: 'Fahrgast steigt ein …', seconds: 1.5, mover: 'vehicle', at: pick.at },
      { type: 'goto', text: `Bring den Fahrgast ans Ziel${label}`, at: drop.at, radius: 5, stop: true, mover: 'vehicle' },
      { type: 'wait', text: 'Fahrgast steigt aus …', seconds: 1.2, mover: 'vehicle', at: drop.at },
    );
    dist += from.distanceTo(pick.at) + pick.at.distanceTo(drop.at);
    from = drop.at;
  }
  const done = steps.length / 4;
  return {
    steps,
    timeLimit: Math.round(60 + dist / 6),
    reward: { coins: done * (14 + level * 3), fast: { par: Math.round(20 + dist / 11), coins: 20 } },
    orders: done,
  };
}

// ---------- Müllabfuhr ----------
function trash({ world, places, rand, level }: BuildContext): BuiltTask {
  const depot = world.poiPosition('city.depot');
  const bins = places.binRoute(rand, clampN(3 + level, 8), depot);
  return {
    steps: [
      {
        type: 'collect',
        text: 'Leere die Müllcontainer',
        targets: bins.map((at) => ({ at })),
        seconds: 1.2,
        action: 'empty',
        label: 'Container leeren',
        mover: 'foot',
        radius: 3.2,
      },
      { type: 'goto', text: 'Bring den Müll zum Paketlager', at: depot, radius: 10, mover: 'vehicle' },
    ],
    timeLimit: 120 + bins.length * 45,
    reward: { coins: bins.length * (7 + level * 2), fast: { par: 40 + bins.length * 28, coins: 15 } },
    orders: bins.length,
  };
}

// ---------- Mechaniker ----------
function mechanic({ world, places, rand, level }: BuildContext): BuiltTask {
  const plaza = world.poiPosition('city.plaza');
  const spots = places.pickCurbs(rand, clampN(1 + Math.floor(level / 2), 3), 60, { near: plaza, minDist: 50, maxDist: 300 });
  const props: TempProp[] = spots.map((c) => ({ asset: 'prop.vehicle.sedan', at: c.at, heading: c.heading }));
  return {
    steps: [
      {
        type: 'collect',
        text: 'Repariere die liegengebliebenen Autos',
        // Arbeitsplatz neben der Motorhaube, Rauch über dem Auto
        targets: spots.map((c) => ({ at: c.at.clone().addScaledVector(c.out, 2.2), effect: 'smoke' as const, effectAt: lift(c.at, 1.2) })),
        seconds: 3.5,
        action: 'repair',
        label: 'Reparieren',
        mover: 'foot',
        radius: 2.8,
      },
    ],
    props,
    timeLimit: 120 + spots.length * 60,
    reward: { coins: spots.length * (18 + level * 3), fast: { par: 45 + spots.length * 40, coins: 15 } },
    orders: spots.length,
  };
}

// ---------- Feuerwehr ----------
function fire({ world, places, rand, level }: BuildContext): BuiltTask {
  const base = world.poiPosition('city.bridgehead');
  const houses = places.pickAddresses(rand, clampN(1 + Math.floor(level / 3), 2), { kind: 'houses', near: base, maxDist: 420, minGap: 80 });
  return {
    steps: [
      {
        type: 'collect',
        text: 'Ein Haus brennt! Fahr hin und lösche das Feuer',
        // Flammen an der Hausfront über der Tür (nicht in der Hausmitte, sonst verdecken die Wände sie)
        targets: houses.map((a) => ({ at: a.door, effect: 'fire' as const, effectAt: lift(a.door.clone().lerp(a.centre, 0.12), 1.5) })),
        seconds: 5 + level,
        action: 'extinguish',
        label: 'Löschen',
        mover: 'foot',
        radius: 4,
      },
    ],
    timeLimit: 150 + houses.length * 60,
    reward: { coins: houses.length * (30 + level * 4), fast: { par: 55 + houses.length * 45, coins: 25 } },
    orders: houses.length,
  };
}

// ---------- Bauarbeiter ----------
function build({ world, places, rand, level }: BuildContext): BuiltTask {
  const [site] = places.pickCurbs(rand, 1, 0, { near: world.poiPosition('city.plaza'), maxDist: 260 });
  if (!site) return { steps: [], reward: { coins: 0 } };
  // Pylonen im Abstand entlang der Fahrbahn, Material auf dem Gehweg
  const along = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(site.heading)), 0, Math.cos(THREE.MathUtils.degToRad(site.heading)));
  const cones = clampN(3 + level, 6);
  const spots = Array.from({ length: cones }, (_, i) => site.at.clone().addScaledVector(along, (i - (cones - 1) / 2) * 3.2));
  const pile = site.at.clone().addScaledVector(site.out, 3.4);
  const crates = [0, 1, 2].map((k) => ({
    asset: 'prop.harbor.box',
    at: pile.clone().addScaledVector(along, (k - 1) * 1.2),
    heading: site.heading,
  }));
  return {
    steps: [
      { type: 'wait', text: 'Baumaterial wird aufgeladen …', seconds: 2, action: 'load', carry: 'Baumaterial', mover: 'vehicle' },
      { type: 'goto', text: 'Fahr das Material zur Baustelle in der Stadt', at: site.at, radius: 8, stop: true, mover: 'vehicle', carry: 'Baumaterial' },
      {
        type: 'hold',
        text: 'Lade das Material ab',
        at: pile,
        seconds: 2,
        action: 'place',
        label: 'Abladen',
        radius: 3,
        carry: 'Baumaterial',
      },
      {
        type: 'collect',
        text: 'Stell die Pylonen auf',
        targets: spots.map((at) => ({ at, place: [{ asset: 'prop.street.cone', heading: site.heading }] })),
        seconds: 0.8,
        action: 'place',
        label: 'Pylon aufstellen',
        mover: 'foot',
        radius: 2.2,
      },
    ],
    props: crates.map((c) => ({ ...c, fromStep: 3 })),
    timeLimit: 300 + cones * 20,
    reward: { coins: 35 + cones * (5 + level), fast: { par: 150 + cones * 10, coins: 20 } },
    orders: 1,
  };
}

const job = (id: string, name: string, start: string, description: string, fn: (c: BuildContext) => BuiltTask): TaskDef => ({
  id: `job.${id}`,
  kind: 'job',
  job: id,
  name,
  start,
  description,
  repeatable: true,
  build: fn,
});

export const JOB_TASKS: TaskDef[] = [
  job('parcel', 'Paketdienst', 'city.depot', 'Pakete einladen und an echte Haustüren in der Stadt liefern. Am besten mit dem Liefer-LKW.', parcel),
  job('trash', 'Müllabfuhr', 'city.depot', 'Die Müllcontainer hinter den Geschäften leeren und den Müll zum Lager bringen.', trash),
  job('taxi', 'Taxi', 'city.plaza', 'Fahrgäste am Straßenrand abholen und zu ihrem Ziel fahren. Schnell sein lohnt sich!', taxi),
  job('mechanic', 'Pannenhilfe', 'city.plaza', 'Liegengebliebene Autos finden (Rauchwolke!) und reparieren.', mechanic),
  job('fire', 'Feuerwehr', 'city.bridgehead', 'Ein Haus brennt: hinfahren, aussteigen und löschen. Je schneller, desto mehr Lohn.', fire),
  job('build', 'Baustelle', 'harbor.containers', 'Baumaterial im Containerterminal aufladen, zur Baustelle in der Stadt fahren, abladen und absichern.', build),
];
