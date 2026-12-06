import type * as THREE from 'three';
import type { World } from '../../world/World';
import type { TaskDef } from './types';

/** Punkt auf einer Insel (lokale Koordinaten, y = Höhe über Boden bzw. Wasser) */
const at = (world: World, island: string, x: number, z: number, y = 0): THREE.Vector3 => world.island(island).toWorld([x, y, z]);
const up = (v: THREE.Vector3, y: number) => v.clone().setY(v.y + y);

/**
 * Hauptmissionen „Isos großer Geburtstag“ (nacheinander freigeschaltet) und Nebenmissionen an bekannten Orten.
 * Alle Ziele liegen an bestehenden Orten der drei Inseln.
 */
export const MAIN_MISSIONS: TaskDef[] = [
  {
    id: 'main.invites',
    kind: 'main',
    name: '1 · Einladungen',
    description: 'Iso wird 10! Verteile die Einladungen an fünf Häuser in der Stadt.',
    start: 'city.plaza',
    outro: 'Alle Einladungen sind verteilt!',
    build: ({ world, places, rand }) => {
      const homes = places.pickAddresses(rand, 5, { kind: 'houses', near: world.poiPosition('city.plaza'), maxDist: 260, minGap: 50 });
      return {
        steps: [
          {
            type: 'collect',
            text: 'Wirf die Einladungen bei den Häusern ein',
            targets: homes.map((a) => ({ at: a.door })),
            seconds: 0.8,
            action: 'deliver',
            label: 'Einladung einwerfen',
            mover: 'foot',
            radius: 2.6,
            carry: 'Einladungen',
          },
        ],
        reward: { coins: 60 },
      };
    },
  },
  {
    id: 'main.cake',
    kind: 'main',
    name: '2 · Der Geburtstagskuchen',
    description: 'Der Kuchen wartet an der Strandpromenade. Nimm ein Boot und bring ihn zum Marktplatz.',
    start: 'city.plaza',
    requires: ['main.invites'],
    outro: 'Der Kuchen steht bereit!',
    build: ({ world }) => {
      const promenade = world.poiPosition('beach.promenade');
      const plaza = world.poiPosition('city.plaza');
      return {
        steps: [
          { type: 'goto', text: 'Fahr zur Strandpromenade (Boot am Yachthafen)', at: promenade, radius: 10 },
          { type: 'hold', text: 'Hol den Kuchen ab', at: promenade, seconds: 1.5, action: 'pickup', label: 'Kuchen abholen', radius: 3 },
          { type: 'goto', text: 'Bring den Kuchen vorsichtig zum Marktplatz', at: plaza, radius: 8, carry: 'Kuchen' },
          { type: 'hold', text: 'Stell den Kuchen auf den Marktplatz', at: plaza, seconds: 1.5, action: 'place', label: 'Kuchen abstellen', radius: 3, carry: 'Kuchen' },
        ],
        reward: { coins: 80 },
      };
    },
  },
  {
    id: 'main.deco',
    kind: 'main',
    name: '3 · Deko aus dem Hafen',
    description: 'Im Hafen liegt Deko bereit: an der Lagerhalle, am Fischereihafen und am Fähranleger.',
    start: 'harbor.ferry',
    requires: ['main.cake'],
    outro: 'Der Marktplatz ist geschmückt!',
    build: ({ world }) => ({
      steps: [
        {
          type: 'collect',
          text: 'Sammle die Deko im Hafen ein',
          // vor der Lagerhalle (der POI liegt im Gebäude), Fischereihafen, Fähranleger
          targets: [at(world, 'harbor', 118, -56), world.poiPosition('harbor.fishing'), world.poiPosition('harbor.ferry')].map((p) => ({ at: p, effect: 'sparkle' as const })),
          seconds: 1,
          action: 'pickup',
          label: 'Deko einpacken',
          mover: 'foot',
          radius: 3,
        },
        { type: 'goto', text: 'Bring die Deko zum Marktplatz', at: world.poiPosition('city.plaza'), radius: 8, carry: 'Deko' },
        { type: 'hold', text: 'Häng die Deko auf', at: world.poiPosition('city.plaza'), seconds: 3, action: 'place', label: 'Deko aufhängen', radius: 3, carry: 'Deko' },
      ],
      reward: { coins: 90 },
    }),
  },
  {
    id: 'main.flight',
    kind: 'main',
    name: '4 · Geburtstags-Rundflug',
    description: 'Flieg mit dem Hubschrauber über die Stadt und den Strand und lande wieder am Hafen.',
    start: 'harbor.helipad',
    requires: ['main.deco'],
    outro: 'Was für ein Ausblick!',
    build: ({ world }) => ({
      steps: [
        {
          type: 'checkpoints',
          text: 'Flieg durch die Ringe',
          points: [up(world.poiPosition('city.plaza'), 40), up(world.poiPosition('city.summit'), 30), up(world.poiPosition('beach.hill'), 30), up(world.poiPosition('beach.pier'), 30)],
          mover: 'heli.light',
          radius: 9,
        },
        { type: 'land', text: 'Lande auf dem Heli-Landeplatz im Hafen', zone: 'Hafeninsel:helipad', mover: 'heli.light' },
      ],
      reward: { coins: 120 },
    }),
  },
  {
    id: 'main.party',
    kind: 'main',
    name: '5 · Die Feier',
    description: 'Alles ist bereit. Zünde am Marktplatz die Kerzen an!',
    start: 'city.plaza',
    requires: ['main.flight'],
    outro: 'Alles Gute zum 10. Geburtstag, Iso!',
    build: ({ world }) => {
      const plaza = world.poiPosition('city.plaza');
      return {
        steps: [
          { type: 'hold', text: 'Zünde die Kerzen an', at: plaza, seconds: 3, action: 'place', label: 'Kerzen anzünden', radius: 3, effect: 'sparkle' },
          { type: 'wait', text: 'Alle singen für Iso!', seconds: 4, at: plaza },
        ],
        reward: { coins: 200, unlock: 'title.birthday' },
      };
    },
  },
];

export const SIDE_MISSIONS: TaskDef[] = [
  {
    id: 'side.fish',
    kind: 'side',
    name: 'Frischer Fisch',
    description: 'Der Zeltplatz am Strand möchte grillen. Bring eine Fischkiste vom Fischereihafen hin.',
    start: 'harbor.fishing',
    build: ({ world }) => ({
      steps: [
        { type: 'hold', text: 'Nimm die Fischkiste', at: world.poiPosition('harbor.fishing'), seconds: 1.2, action: 'pickup', label: 'Kiste nehmen', radius: 3 },
        { type: 'goto', text: 'Bring die Kiste zum Zeltplatz am Strand', at: world.poiPosition('beach.camp'), radius: 8, carry: 'Fischkiste' },
        { type: 'hold', text: 'Gib die Kiste ab', at: world.poiPosition('beach.camp'), seconds: 1, action: 'deliver', label: 'Abgeben', radius: 3, carry: 'Fischkiste' },
      ],
      reward: { coins: 50 },
    }),
  },
  {
    id: 'side.crates',
    kind: 'side',
    name: 'Kistenchaos',
    description: 'Am Containerterminal sind Kisten heruntergefallen. Sammle sie ein und bring sie zur Lagerhalle.',
    start: 'harbor.containers',
    build: ({ world }) => {
      const spots = [
        [138, -22],
        [164, -2],
        [142, 8],
        [160, -26],
      ].map(([x, z]) => at(world, 'harbor', x, z));
      return {
        steps: [
          { type: 'collect', text: 'Heb die Kisten auf', targets: spots.map((p) => ({ at: p })), seconds: 0.8, action: 'pickup', label: 'Kiste aufheben', mover: 'foot', radius: 2.4 },
          { type: 'goto', text: 'Bring die Kisten zur Lagerhalle', at: world.poiPosition('harbor.warehouse'), radius: 14, carry: 'Kisten' },
        ],
        props: spots.map((p, i) => ({ asset: 'prop.harbor.box', at: p, heading: i * 37, untilCollected: i })),
        reward: { coins: 45 },
      };
    },
  },
  {
    id: 'side.camp',
    kind: 'side',
    name: 'Verloren im Wald',
    description: 'Beim Zeltplatz sind drei Sachen verloren gegangen. Such die funkelnden Stellen ab.',
    start: 'beach.camp',
    build: ({ world }) => ({
      steps: [
        {
          type: 'collect',
          text: 'Such die funkelnden Stellen ab',
          targets: [
            [-178, -78],
            [-208, -40],
            [-168, -48],
          ].map(([x, z]) => ({ at: at(world, 'beach', x, z), effect: 'sparkle' as const })),
          seconds: 1.5,
          action: 'search',
          label: 'Suchen',
          mover: 'foot',
          radius: 2.8,
        },
        { type: 'goto', text: 'Bring alles zurück zum Zeltplatz', at: world.poiPosition('beach.camp'), radius: 5 },
      ],
      reward: { coins: 40 },
    }),
  },
  {
    id: 'side.bottle',
    kind: 'side',
    name: 'Flaschenpost',
    description: 'In der Palmenbucht ist eine Flaschenpost angespült worden. Wohin führt sie?',
    start: 'beach.cove',
    outro: 'Die Flaschenpost hat dich zum besten Aussichtspunkt der Stadt geführt.',
    build: ({ world }) => ({
      steps: [
        { type: 'hold', text: 'Öffne die Flaschenpost', at: world.poiPosition('beach.cove'), seconds: 1.5, action: 'search', label: 'Öffnen', radius: 3, effect: 'sparkle' },
        { type: 'goto', text: '„Geh dort hinauf, wo man die ganze Stadt sieht …“', at: world.poiPosition('city.summit'), radius: 6, mover: 'foot', effect: 'sparkle' },
      ],
      reward: { coins: 70 },
    }),
  },
  {
    id: 'side.carrier',
    kind: 'side',
    name: 'Besuch auf dem Träger',
    description: 'Flieg mit dem Hubschrauber zum Flugzeugträger und lande auf Landepunkt 1.',
    start: 'harbor.helipad',
    build: () => ({
      steps: [{ type: 'land', text: 'Lande auf dem Flugzeugträger (Landepunkt 1)', zone: 'Flugzeugträger:pad1', mover: 'heli.light' }],
      reward: { coins: 60 },
    }),
  },
];
