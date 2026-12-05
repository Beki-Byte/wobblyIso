/**
 * Spielstand: Münzen, Führerscheine, erledigte Jobs/Quests.
 * Wird im Browser gespeichert (localStorage) – bleibt auch nach dem Schließen erhalten.
 */
export interface SaveData {
  version: 1;
  coins: number;
  licenses: string[];
  jobsCompleted: Record<string, number>;
  flags: Record<string, boolean>;
}

const KEY = 'wobblyiso.save.v1';

type Listener = (p: Progress) => void;

export class Progress {
  private data: SaveData;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = Progress.read() ?? { version: 1, coins: 0, licenses: [], jobsCompleted: {}, flags: {} };
  }

  private static read(): SaveData | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      return d.version === 1 ? d : null;
    } catch {
      return null;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* privater Modus o. Ä. – Spiel läuft trotzdem */
    }
    this.listeners.forEach((l) => l(this));
  }

  onChange(l: Listener): void {
    this.listeners.add(l);
    l(this);
  }

  get coins(): number {
    return this.data.coins;
  }

  addCoins(n: number): void {
    this.data.coins = Math.max(0, this.data.coins + n);
    this.save();
  }

  hasLicense(id: string | null): boolean {
    return id === null || this.data.licenses.includes(id);
  }

  grantLicense(id: string): void {
    if (!this.data.licenses.includes(id)) this.data.licenses.push(id);
    this.save();
  }

  completeJob(id: string): void {
    this.data.jobsCompleted[id] = (this.data.jobsCompleted[id] ?? 0) + 1;
    this.save();
  }

  timesCompleted(id: string): number {
    return this.data.jobsCompleted[id] ?? 0;
  }

  flag(name: string): boolean {
    return !!this.data.flags[name];
  }

  setFlag(name: string, v = true): void {
    this.data.flags[name] = v;
    this.save();
  }
}
