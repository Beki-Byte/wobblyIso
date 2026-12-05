import type * as THREE from 'three';

/** Alles, womit die Figur per "Interagieren" etwas tun kann (Fahrzeug, Job-Tafel, Laden …). */
export interface Interactable {
  /** Anzeige im HUD, z. B. "Einsteigen" */
  label: string;
  position: THREE.Vector3;
  radius: number;
  /** Kann gerade nicht benutzt werden (z. B. fehlender Führerschein) → Hinweistext */
  blockedReason?: () => string | null;
  enabled?: () => boolean;
  onInteract: () => void;
}

/** Findet das nächstgelegene Interaktionsziel für die Figur. */
export class InteractionSystem {
  private readonly items = new Set<Interactable>();

  add(i: Interactable): () => void {
    this.items.add(i);
    return () => this.items.delete(i);
  }

  nearest(from: THREE.Vector3): Interactable | null {
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const i of this.items) {
      if (i.enabled && !i.enabled()) continue;
      const d = i.position.distanceTo(from);
      if (d < i.radius && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }
}
