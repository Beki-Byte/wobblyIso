import type { JobDefinition } from './JobDefinition';

/**
 * Alle Jobs. Beispiel-Job zum Testen des Systems; die endgültigen Jobs
 * (Texte, Orte, Belohnungen) werden gemeinsam festgelegt.
 */
export const JOBS: JobDefinition[] = [
  {
    id: 'delivery.lighthouse',
    name: 'Paketlieferung',
    description: 'Bring ein Paket vom Paketlager zum Leuchtturm.',
    island: 'starter',
    startPoi: 'depot',
    steps: [
      { type: 'wait', text: 'Paket wird eingeladen …', seconds: 1.2 },
      { type: 'goto', poi: 'lighthouse', text: 'Bring das Paket zum Leuchtturm' },
    ],
    reward: 25,
    timeLimit: 90,
  },
  {
    id: 'delivery.ferris',
    name: 'Eilige Lieferung',
    description: 'Fahr mit dem Auto zum Riesenrad und dann zum Strand.',
    island: 'starter',
    startPoi: 'depot',
    steps: [
      { type: 'goto', poi: 'ferris', text: 'Fahr zum Riesenrad', inVehicle: 'car.starter' },
      { type: 'goto', poi: 'beach', text: 'Weiter zum Strand', inVehicle: 'car.starter' },
    ],
    reward: 40,
    timeLimit: 75,
  },
];
