import type * as THREE from 'three';
import type { World } from '../../world/World';
import type { TaskDef } from './types';

const at = (world: World, island: string, x: number, z: number, y = 0): THREE.Vector3 => world.island(island).toWorld([x, y, z]);

/** Herausforderungen: wiederholbar, mit Bestzeit im Aufgabenbuch. Strecken folgen bestehenden Straßen, Wegen und Bojen. */
export const CHALLENGES: TaskDef[] = [
  {
    id: 'ch.ring',
    kind: 'challenge',
    name: 'Stadtring-Zeitfahrt',
    description: 'Einmal mit einem Fahrzeug um den Stadtring – durch alle Ringe, so schnell du kannst.',
    start: 'city.plaza',
    repeatable: true,
    timed: true,
    build: ({ world }) => ({
      steps: [
        {
          type: 'checkpoints',
          text: 'Fahr durch die Ringe',
          points: [
            [0, -110],
            [90, -110],
            [90, 0],
            [90, 100],
            [0, 100],
            [-90, 100],
            [-90, 0],
            [-90, -110],
            [-46, -110],
          ].map(([x, z]) => at(world, 'city', x, z)),
          mover: 'vehicle',
          radius: 7,
        },
      ],
      timeLimit: 240,
      reward: { coins: 40, fast: { par: 75, coins: 40 } },
    }),
  },
  {
    id: 'ch.promenade',
    kind: 'challenge',
    name: 'Promenadenlauf',
    description: 'Zu Fuß die ganze Strandpromenade entlang. Sprinten erlaubt!',
    start: 'beach.promenade',
    repeatable: true,
    timed: true,
    build: ({ world }) => ({
      steps: [
        {
          type: 'checkpoints',
          text: 'Lauf durch die Ringe',
          points: [
            [-55, 76],
            [-110, 86],
            [-150, 104],
            [-110, 86],
            [-55, 76],
            [0, 72],
            [60, 76],
            [120, 88],
            [160, 106],
          ].map(([x, z]) => at(world, 'beach', x, z)),
          mover: 'foot',
          radius: 5,
        },
      ],
      timeLimit: 180,
      reward: { coins: 30, fast: { par: 70, coins: 30 } },
    }),
  },
  {
    id: 'ch.boat',
    kind: 'challenge',
    name: 'Bojenrennen',
    description: 'Mit dem Motorboot durch die Fahrrinne am Yachthafen, über das Meer und durch die Bojen vor dem Strand.',
    start: 'harbor.dock',
    repeatable: true,
    timed: true,
    build: ({ world }) => ({
      steps: [
        {
          type: 'checkpoints',
          text: 'Fahr durch die Bojentore',
          points: [at(world, 'harbor', -100, -160), at(world, 'harbor', -100, -200), at(world, 'harbor', -100, -260), at(world, 'beach', 20, 300), at(world, 'beach', 20, 205)],
          mover: 'boat.small',
          radius: 12,
        },
      ],
      timeLimit: 300,
      reward: { coins: 50, fast: { par: 110, coins: 40 } },
    }),
  },
  {
    id: 'ch.heli',
    kind: 'challenge',
    name: 'Präzisionslandungen',
    description: 'Lande nacheinander auf dem Flugzeugträger und wieder im Hafen – sauber und schnell.',
    start: 'harbor.helipad',
    repeatable: true,
    timed: true,
    build: () => ({
      steps: [
        { type: 'land', text: 'Lande auf Träger-Landepunkt 2', zone: 'Flugzeugträger:pad2', mover: 'heli.light' },
        { type: 'land', text: 'Lande auf Träger-Landepunkt 3', zone: 'Flugzeugträger:pad3', mover: 'heli.light' },
        { type: 'land', text: 'Zurück zum Heli-Landeplatz im Hafen', zone: 'Hafeninsel:helipad', mover: 'heli.light' },
      ],
      timeLimit: 420,
      reward: { coins: 60, fast: { par: 200, coins: 50 } },
    }),
  },
  {
    id: 'ch.summit-city',
    kind: 'challenge',
    name: 'Gipfelsturm Stadt',
    description: 'Vom Marktplatz zu Fuß auf den Aussichtshügel.',
    start: 'city.plaza',
    repeatable: true,
    timed: true,
    build: ({ world }) => ({
      steps: [{ type: 'goto', text: 'Lauf auf den Aussichtshügel', at: world.poiPosition('city.summit'), radius: 6, mover: 'foot' }],
      timeLimit: 150,
      reward: { coins: 25, fast: { par: 55, coins: 25 } },
    }),
  },
  {
    id: 'ch.summit-beach',
    kind: 'challenge',
    name: 'Gipfelsturm Strand',
    description: 'Von der Strandpromenade zu Fuß auf den Aussichtshügel der Strandinsel.',
    start: 'beach.promenade',
    repeatable: true,
    timed: true,
    build: ({ world }) => ({
      steps: [{ type: 'goto', text: 'Lauf auf den Aussichtshügel', at: world.poiPosition('beach.hill'), radius: 6, mover: 'foot' }],
      timeLimit: 150,
      reward: { coins: 25, fast: { par: 60, coins: 25 } },
    }),
  },
];
