/** Ein Schritt innerhalb eines Jobs. Neue Schritt-Arten werden im JobRunner ergänzt. */
export type JobStep =
  | {
      type: 'goto';
      /** Ziel: ID eines Point of Interest der aktuellen Insel */
      poi: string;
      /** Anzeige im HUD, z. B. "Bring das Paket zum Leuchtturm" */
      text: string;
      /** Ziel muss in einem Fahrzeug erreicht werden (Fahrzeug-ID) – optional */
      inVehicle?: string;
      radius?: number;
    }
  | {
      type: 'wait';
      text: string;
      seconds: number;
    };

/**
 * Ein Job als reine Daten. Neuer Job = Eintrag in jobs/registry.ts.
 * Startpunkt ist ein POI; dort erscheint eine Job-Tafel zum Annehmen.
 */
export interface JobDefinition {
  id: string;
  name: string;
  description: string;
  /** Insel, auf der der Job angeboten wird */
  island: string;
  /** POI, an dem der Job angenommen wird */
  startPoi: string;
  steps: JobStep[];
  reward: number;
  /** Zeitlimit in Sekunden (optional) */
  timeLimit?: number;
  /** Benötigte Lizenz (z. B. "truck") – optional */
  license?: string;
}
