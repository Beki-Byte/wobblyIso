import type { TaskDef } from './types';

/**
 * Die beiden bisherigen Jobs, unverändert übernommen (gleiche IDs → alte Spielstände zählen weiter).
 */
export const LEGACY_TASKS: TaskDef[] = [
  {
    id: 'delivery.harbor',
    kind: 'side',
    name: 'Paketlieferung',
    description: 'Bring ein Paket vom Paketlager über die Brücke zur Lagerhalle im Hafen.',
    start: 'city.depot',
    repeatable: true,
    build: ({ world }) => ({
      steps: [
        { type: 'wait', text: 'Paket wird eingeladen …', seconds: 1.2, action: 'load', carry: 'Paket' },
        { type: 'goto', at: world.poiPosition('harbor.warehouse'), text: 'Bring das Paket zur Lagerhalle im Hafen', radius: 14, carry: 'Paket' },
      ],
      timeLimit: 150,
      reward: { coins: 30 },
    }),
  },
  {
    id: 'boat.beach',
    kind: 'side',
    name: 'Bootstour',
    description: 'Fahr mit dem Motorboot vom Hafen zum Strandsteg.',
    start: 'harbor.dock',
    repeatable: true,
    build: ({ world }) => ({
      steps: [{ type: 'goto', at: world.poiPosition('beach.pier'), text: 'Fahr mit dem Boot zum Strandsteg', mover: 'boat.small', radius: 14 }],
      timeLimit: 180,
      reward: { coins: 40 },
    }),
  },
];
