import type * as THREE from 'three';
import type { World } from '../../world/World';
import type { Places } from './places';

/**
 * Name der Handlung, die die Figur bei einem Schritt ausführt. Wird beim Halten/Ausführen an die Figur gemeldet
 * (Player.action), damit die spätere rigged Figur dazu eine Animation abspielen kann. Für die Aufgaben selbst
 * ist der Name nur ein Text – es gibt keine Abhängigkeit von der Figur.
 */
export type ActionName = 'load' | 'deliver' | 'empty' | 'repair' | 'extinguish' | 'place' | 'pickup' | 'talk' | 'search';

/** Sichtbarer Effekt an einem Ziel (nur während der Aufgabe, nur kleine Partikel) */
export type EffectKind = 'fire' | 'smoke' | 'sparkle';

/** Wer das Ziel erreichen darf: zu Fuß, in irgendeinem Fahrzeug oder in einem bestimmten Fahrzeug (ID) */
export type Mover = 'foot' | 'vehicle' | string;

/** Temporäres Objekt aus der Asset-Bibliothek, das nur während der Aufgabe in der Welt steht (z. B. Pannenauto) */
export interface TempProp {
  asset: string;
  at: THREE.Vector3;
  heading?: number;
  scale?: number;
  /** erst ab diesem Schritt sichtbar (Standard: sofort) */
  fromStep?: number;
  /** verschwindet, sobald dieses Ziel (Index im collect-Schritt) erledigt ist – z. B. aufgehobene Kiste */
  untilCollected?: number;
}

interface StepBase {
  /** Anzeige im Aufgaben-Panel */
  text: string;
  radius?: number;
  mover?: Mover;
  /** Ladung, die während dieses Schritts sichtbar mitgeführt wird (z. B. "Paket") */
  carry?: string;
  effect?: EffectKind;
  /** Effekt an anderer Stelle als das Ziel zeigen (z. B. Flammen am Haus, Ziel davor) */
  effectAt?: THREE.Vector3;
}

/** Objekt, das beim Erledigen eines Ziels dauerhaft (bis Aufgabenende) erscheint, z. B. ein Pylon */
export interface Placed {
  asset: string;
  heading?: number;
  scale?: number;
  /** Abweichende Position (Standard: Ziel) */
  at?: THREE.Vector3;
}

export type Step =
  | (StepBase & { type: 'goto'; at: THREE.Vector3; /** Fahrzeug muss fast stehen */ stop?: boolean })
  | (StepBase & { type: 'hold'; at: THREE.Vector3; seconds: number; action: ActionName; label: string })
  | { type: 'wait'; text: string; seconds: number; action?: ActionName; carry?: string; mover?: Mover; at?: THREE.Vector3 }
  | (StepBase & {
      type: 'collect';
      targets: { at: THREE.Vector3; effect?: EffectKind; effectAt?: THREE.Vector3; place?: Placed[] }[];
      /** 0 = Erreichen genügt, sonst Halten (Sekunden) */
      seconds: number;
      action?: ActionName;
      label?: string;
    })
  | (StepBase & { type: 'checkpoints'; points: THREE.Vector3[] })
  | { type: 'land'; text: string; zone: string; mover?: Mover };

export type TaskKind = 'main' | 'side' | 'challenge' | 'job';

export interface Reward {
  coins: number;
  /** Bonus, wenn schneller als par Sekunden */
  fast?: { par: number; coins: number };
  /** Freischaltung (siehe unlocks.ts) */
  unlock?: string;
}

export interface BuildContext {
  world: World;
  places: Places;
  rand: () => number;
  /** Stufe des Spielers in diesem Job (1 …) */
  level: number;
}

export interface BuiltTask {
  steps: Step[];
  /** Zeitlimit in Sekunden (optional) */
  timeLimit?: number;
  props?: TempProp[];
  reward: Reward;
  /** Anzahl Einzelaufträge (für Job-Statistik und Erfahrung) */
  orders?: number;
}

/** Eine Aufgabe als Daten. Neue Aufgabe = Eintrag in missions.ts, jobs.ts oder challenges.ts. */
export interface TaskDef {
  id: string;
  kind: TaskKind;
  name: string;
  description: string;
  /** Startort: POI "<insel>.<poi>" */
  start: string;
  /** müssen vorher erledigt sein */
  requires?: string[];
  /** Missionen: einmalig; Jobs/Herausforderungen: wiederholbar */
  repeatable?: boolean;
  /** Job-Art für Erfahrung/Stufen (z. B. "parcel") */
  job?: string;
  /** Bestzeit speichern (Herausforderungen) */
  timed?: boolean;
  /** Text nach Abschluss */
  outro?: string;
  build(ctx: BuildContext): BuiltTask;
}
