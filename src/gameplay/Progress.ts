/**
 * Spielstand: Münzen, Führerscheine, erledigte Aufgaben, Job-Erfahrung, Fundstücke, Erfolge, Freischaltungen.
 * Wird im Browser gespeichert (localStorage) – bleibt auch nach dem Schließen erhalten.
 * Ältere Spielstände (nur Münzen/Führerscheine/Jobs/Merker) werden unverändert übernommen.
 */
export interface SaveData {
  version: 1;
  coins: number;
  licenses: string[];
  /** wie oft jede Aufgabe (Mission, Job-Schicht, Herausforderung) abgeschlossen wurde */
  jobsCompleted: Record<string, number>;
  flags: Record<string, boolean>;
  /** Erfahrung je Job-Art (Paket, Taxi …) */
  xp?: Record<string, number>;
  /** Bestzeiten (Sekunden) je Herausforderung */
  best?: Record<string, number>;
  /** gefundene Goldsterne */
  stars?: string[];
  /** entdeckte geheime Orte */
  discoveries?: string[];
  achievements?: string[];
  unlocks?: string[];
  /** gewählte Freischaltung je Kategorie, z. B. { paint: 'paint.mint' } */
  equipped?: Record<string, string>;
  /** Gesamtzahl erledigter Einzelaufträge je Job-Art */
  orders?: Record<string, number>;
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

  /** Bezahlen; false, wenn das Geld nicht reicht */
  spend(n: number): boolean {
    if (this.data.coins < n) return false;
    this.addCoins(-n);
    return true;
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

  // ---- Job-Erfahrung und Stufen ----
  xp(job: string): number {
    return this.data.xp?.[job] ?? 0;
  }

  addXp(job: string, n: number): void {
    (this.data.xp ??= {})[job] = this.xp(job) + n;
    this.save();
  }

  orders(job: string): number {
    return this.data.orders?.[job] ?? 0;
  }

  addOrders(job: string, n: number): void {
    (this.data.orders ??= {})[job] = this.orders(job) + n;
    this.save();
  }

  // ---- Bestzeiten ----
  best(id: string): number | null {
    return this.data.best?.[id] ?? null;
  }

  /** true, wenn es eine neue Bestzeit ist */
  submitTime(id: string, seconds: number): boolean {
    const old = this.best(id);
    if (old !== null && old <= seconds) return false;
    (this.data.best ??= {})[id] = seconds;
    this.save();
    return true;
  }

  // ---- Fundstücke, Entdeckungen, Erfolge, Freischaltungen ----
  private has(list: keyof SaveData, id: string): boolean {
    return ((this.data[list] as string[] | undefined) ?? []).includes(id);
  }

  private add(list: 'stars' | 'discoveries' | 'achievements' | 'unlocks', id: string): boolean {
    const arr = (this.data[list] ??= []);
    if (arr.includes(id)) return false;
    arr.push(id);
    this.save();
    return true;
  }

  hasStar(id: string): boolean {
    return this.has('stars', id);
  }
  addStar(id: string): boolean {
    return this.add('stars', id);
  }
  get starCount(): number {
    return this.data.stars?.length ?? 0;
  }

  hasDiscovery(id: string): boolean {
    return this.has('discoveries', id);
  }
  addDiscovery(id: string): boolean {
    return this.add('discoveries', id);
  }
  get discoveryCount(): number {
    return this.data.discoveries?.length ?? 0;
  }

  hasAchievement(id: string): boolean {
    return this.has('achievements', id);
  }
  addAchievement(id: string): boolean {
    return this.add('achievements', id);
  }

  hasUnlock(id: string): boolean {
    return this.has('unlocks', id);
  }
  addUnlock(id: string): boolean {
    return this.add('unlocks', id);
  }

  equipped(slot: string): string | null {
    return this.data.equipped?.[slot] ?? null;
  }
  equip(slot: string, id: string | null): void {
    const e = (this.data.equipped ??= {});
    if (id === null) delete e[slot];
    else e[slot] = id;
    this.save();
  }
}
