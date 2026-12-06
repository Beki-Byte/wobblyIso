import type { Progress } from './Progress';
import type { TaskDef } from './tasks/types';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  /** Münzen als Belohnung */
  coins: number;
  /** Fortschritt [aktuell, Ziel] */
  progress(p: Progress, tasks: TaskDef[]): [number, number];
}

const doneCount = (p: Progress, tasks: TaskDef[], kind: TaskDef['kind']) => tasks.filter((t) => t.kind === kind && p.timesCompleted(t.id) > 0).length;
const totalOf = (tasks: TaskDef[], kind: TaskDef['kind']) => tasks.filter((t) => t.kind === kind).length;
const orders = (p: Progress, job: string) => p.orders(job);

/** Alle Erfolge. Werden nach jeder Änderung am Spielstand geprüft. */
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-job', name: 'Erster Arbeitstag', description: 'Schließe eine Job-Schicht ab.', coins: 20, progress: (p, t) => [Math.min(1, t.filter((x) => x.kind === 'job').reduce((s, x) => s + p.timesCompleted(x.id), 0)), 1] },
  { id: 'parcel-25', name: 'Paketprofi', description: 'Liefere 25 Pakete aus.', coins: 60, progress: (p) => [Math.min(25, orders(p, 'parcel')), 25] },
  { id: 'taxi-15', name: 'Taxi-Legende', description: 'Fahre 15 Fahrgäste ans Ziel.', coins: 60, progress: (p) => [Math.min(15, orders(p, 'taxi')), 15] },
  { id: 'trash-40', name: 'Saubere Stadt', description: 'Leere 40 Müllcontainer.', coins: 60, progress: (p) => [Math.min(40, orders(p, 'trash')), 40] },
  { id: 'mechanic-12', name: 'Schrauberkönig', description: 'Repariere 12 Autos.', coins: 60, progress: (p) => [Math.min(12, orders(p, 'mechanic')), 12] },
  { id: 'fire-10', name: 'Feuerwehr-Profi', description: 'Lösche 10 Brände.', coins: 80, progress: (p) => [Math.min(10, orders(p, 'fire')), 10] },
  { id: 'build-8', name: 'Baustellen-Profi', description: 'Richte 8 Baustellen ein.', coins: 60, progress: (p) => [Math.min(8, orders(p, 'build')), 8] },
  {
    id: 'all-jobs',
    name: 'Allround-Talent',
    description: 'Arbeite in jedem Job mindestens einmal.',
    coins: 100,
    progress: (p) => {
      const jobs = ['parcel', 'taxi', 'trash', 'mechanic', 'fire', 'build'];
      return [jobs.filter((j) => orders(p, j) > 0).length, jobs.length];
    },
  },
  { id: 'story', name: 'Isos großer Tag', description: 'Schließe alle Hauptmissionen ab.', coins: 150, progress: (p, t) => [doneCount(p, t, 'main'), Math.max(1, totalOf(t, 'main'))] },
  { id: 'side-5', name: 'Hilfsbereit', description: 'Erledige 5 Nebenmissionen.', coins: 60, progress: (p, t) => [Math.min(5, doneCount(p, t, 'side')), 5] },
  { id: 'challenges', name: 'Rekordjagd', description: 'Schaffe jede Herausforderung einmal.', coins: 120, progress: (p, t) => [doneCount(p, t, 'challenge'), Math.max(1, totalOf(t, 'challenge'))] },
  { id: 'stars-10', name: 'Sternenglanz', description: 'Finde 10 Goldsterne.', coins: 50, progress: (p) => [Math.min(10, p.starCount), 10] },
  { id: 'stars-all', name: 'Alle Sterne!', description: 'Finde alle 30 Goldsterne.', coins: 200, progress: (p) => [Math.min(30, p.starCount), 30] },
  { id: 'explorer', name: 'Entdeckungsreise', description: 'Entdecke 8 geheime Orte.', coins: 80, progress: (p) => [Math.min(8, p.discoveryCount), 8] },
  { id: 'rich', name: 'Sparschwein', description: 'Habe 1000 Münzen auf einmal.', coins: 0, progress: (p) => [Math.min(1000, p.coins), 1000] },
];

/** Prüft alle Erfolge und vergibt neue. Gibt die neu erreichten zurück. */
export function checkAchievements(p: Progress, tasks: TaskDef[]): AchievementDef[] {
  const fresh: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.hasAchievement(a.id)) continue;
    const [cur, goal] = a.progress(p, tasks);
    if (cur >= goal) fresh.push(a);
  }
  for (const a of fresh) {
    p.addAchievement(a.id);
    if (a.coins) p.addCoins(a.coins);
  }
  return fresh;
}
