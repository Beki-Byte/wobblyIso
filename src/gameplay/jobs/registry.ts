import type { JobDefinition } from './JobDefinition';

/**
 * Alle Jobs. Beispiel-Jobs zum Testen des Systems über mehrere Inseln;
 * die endgültigen Jobs (Texte, Orte, Belohnungen) werden gemeinsam festgelegt.
 * POI-IDs: "<insel>.<poi>" (siehe world/islands/*.ts).
 */
export const JOBS: JobDefinition[] = [
  {
    id: 'delivery.harbor',
    name: 'Paketlieferung',
    description: 'Bring ein Paket vom Paketlager über die Brücke zur Lagerhalle im Hafen.',
    startPoi: 'city.depot',
    steps: [
      { type: 'wait', text: 'Paket wird eingeladen …', seconds: 1.2 },
      { type: 'goto', poi: 'harbor.warehouse', text: 'Bring das Paket zur Lagerhalle im Hafen', radius: 8 },
    ],
    reward: 30,
    timeLimit: 150,
  },
  {
    id: 'boat.beach',
    name: 'Bootstour',
    description: 'Fahr mit dem Motorboot vom Hafen zum Strandsteg.',
    startPoi: 'harbor.dock',
    steps: [{ type: 'goto', poi: 'beach.pier', text: 'Fahr mit dem Boot zum Strandsteg', inVehicle: 'boat.small', radius: 14 }],
    reward: 40,
    timeLimit: 180,
  },
];
