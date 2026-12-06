import type { Progress } from './Progress';

export interface UnlockDef {
  id: string;
  name: string;
  description: string;
  /** Wie man es bekommt (Anzeige im Aufgabenbuch, solange gesperrt) */
  how: string;
  /** Titel lassen sich im Aufgabenbuch auswählen */
  slot?: 'title';
}

/** Freischaltbare Dinge. Fahrzeuge bleiben wie bisher alle frei nutzbar. */
export const UNLOCKS: UnlockDef[] = [
  {
    id: 'map.stars',
    name: 'Schatzkarte',
    description: 'Zeigt auf der Minikarte, wo noch Goldsterne versteckt sind, und verrät im Aufgabenbuch die Hinweise.',
    how: 'Finde 10 Goldsterne.',
  },
  { id: 'title.birthday', name: 'Titel „Geburtstagskind“', description: 'Erscheint im Aufgabenbuch.', how: 'Schließe die Hauptmission „Die Feier“ ab.', slot: 'title' },
  { id: 'title.worker', name: 'Titel „Allround-Talent“', description: 'Erscheint im Aufgabenbuch.', how: 'Arbeite in jedem der sechs Jobs.', slot: 'title' },
  { id: 'title.explorer', name: 'Titel „Entdeckungsprofi“', description: 'Erscheint im Aufgabenbuch.', how: 'Entdecke alle geheimen Orte.', slot: 'title' },
  { id: 'title.stars', name: 'Titel „Sternenprofi“', description: 'Erscheint im Aufgabenbuch.', how: 'Finde alle 30 Goldsterne.', slot: 'title' },
];

/** Regeln für automatische Freischaltungen (zusätzlich zu Belohnungen aus Missionen) */
export function checkUnlocks(p: Progress, discoveriesTotal: number): UnlockDef[] {
  const rules: [string, boolean][] = [
    ['map.stars', p.starCount >= 10],
    ['title.worker', p.hasAchievement('all-jobs')],
    ['title.explorer', p.discoveryCount >= discoveriesTotal],
    ['title.stars', p.starCount >= 30],
  ];
  const fresh: UnlockDef[] = [];
  for (const [id, ok] of rules) if (ok && p.addUnlock(id)) fresh.push(UNLOCKS.find((u) => u.id === id)!);
  return fresh;
}
