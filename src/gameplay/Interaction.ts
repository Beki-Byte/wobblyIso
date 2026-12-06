import type * as THREE from 'three';

/** Alles, womit die Figur per "Interagieren" etwas tun kann (Fahrzeug, Aufgaben-Tafel, Reparatur …). */
export interface Interactable {
  /** Anzeige im HUD, z. B. "Einsteigen" */
  label: string;
  position: THREE.Vector3;
  radius: number;
  /** Kann gerade nicht benutzt werden (z. B. fehlender Führerschein) → Hinweistext */
  blockedReason?: () => string | null;
  enabled?: () => boolean;
  /**
   * Halten statt Tippen: so viele Sekunden "Interagieren" gedrückt halten (z. B. Reparieren, Löschen).
   * onInteract wird erst nach Ablauf aufgerufen.
   */
  holdSeconds?: number;
  /** Name der Handlung (für spätere Animationen der Figur) */
  action?: string;
  /** Halten beginnt/endet */
  onHold?: (holding: boolean) => void;
  /** Fortschritt 0 … 1 während des Haltens */
  onHoldProgress?: (fraction: number) => void;
  onInteract: () => void;
}

/** Findet das nächstgelegene Interaktionsziel für die Figur. */
export class InteractionSystem {
  private readonly items = new Set<Interactable>();

  add(i: Interactable): () => void {
    this.items.add(i);
    return () => {
      this.items.delete(i);
    };
  }

  nearest(from: THREE.Vector3): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const i of this.items) {
      if (i.enabled && !i.enabled()) continue;
      const d = i.position.distanceTo(from);
      // Halte-Ziele haben Vorrang vor Tafeln/Fahrzeugen in derselben Reichweite
      const score = i.holdSeconds ? d - 1.5 : d;
      if (d < i.radius && score < bestD) {
        best = i;
        bestD = score;
      }
    }
    return best;
  }
}
