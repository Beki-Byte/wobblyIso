/**
 * Datenbeschreibung einer Insel-Landschaft. Daraus erzeugt TerrainModel Höhen, Oberflächen,
 * Straßen und Grundstücke. Alle Koordinaten lokal zur Insel, x = Osten, z = Süden (−z = Norden).
 *
 * Später kann ein modelliertes Gelände (GLB unter `terrainAsset`) das erzeugte Gelände ersetzen;
 * die Daten hier bleiben dann für Straßen-/Höhenabfragen (Spawns, Minikarte) erhalten.
 */
export type V2 = [number, number];

export type RoadKind = 'avenue' | 'street' | 'promenade' | 'path';

export interface RoadDef {
  id: string;
  /** Mittellinie. Optionale dritte Zahl = feste Höhe an diesem Punkt (z. B. Brückenkopf). */
  points: ([number, number] | [number, number, number])[];
  kind: RoadKind;
  /** Geschlossene Schleife (Ring, Kreisverkehr) */
  loop?: boolean;
  /** Grundstücke beidseitig erzeugen */
  plots?: 'houses' | 'shops';
  /** Bäume am Gehweg */
  trees?: boolean;
}

export interface HillDef {
  x: number;
  z: number;
  /** Radien der Ellipse */
  rx: number;
  rz: number;
  height: number;
  /** Drehung der Ellipse in Grad */
  rot?: number;
}

/** Fläche mit eigener Oberfläche (Platz, Park, Wald, Strand) – optional eingeebnet. */
export interface AreaDef {
  id: string;
  polygon: V2[];
  surface: 'plaza' | 'paving' | 'park' | 'forest' | 'sand' | 'concrete';
  /** Einebnen auf die Geländehöhe am Mittelpunkt (+ offset) */
  flatten?: boolean;
  /** Breite des weichen Übergangs in Metern */
  blend?: number;
}

/** Abschnitt der Küste mit anderem Charakter (breiter Strand oder Steilküste). */
export interface ShoreZone {
  x: number;
  z: number;
  r: number;
  /** Strandbreite in Metern */
  beach?: number;
  /** 0..1: Steilküste */
  cliff?: number;
}

/**
 * Kaimauer: gerade Uferkante aus Beton. Land dahinter liegt auf `top`, davor ist das Wasser sofort tief.
 * Die Linie sollte auf der Küstenlinie liegen; welche Seite Land ist, wird aus der Küste bestimmt.
 */
export interface QuayDef {
  id: string;
  points: V2[];
  /** Höhe der Kaikante über dem Meer (m) */
  top: number;
  /** Wassertiefe vor der Mauer (m, negativ) */
  depth?: number;
}

/** Holzsteg auf Pfählen (über Wasser) */
export interface PierDef {
  id: string;
  points: V2[];
  width: number;
  /** Höhe der Stegoberfläche (m) */
  top: number;
}

export interface TerrainDef {
  seed: number;
  /** Kontrollpunkte der Küstenlinie (geschlossen, wird weich gerundet) */
  coast: V2[];
  /** Zusätzliche natürliche Unregelmäßigkeit der Küste (m) */
  coastNoise: number;
  /** Grundhöhe des Landes über dem Meer (m) */
  land: number;
  /** Standard-Strandbreite (m) */
  beach: number;
  shore: ShoreZone[];
  hills: HillDef[];
  /** Sanfte Bodenwellen */
  noise: { amp: number; scale: number };
  roads: RoadDef[];
  areas: AreaDef[];
  /** Kaimauern (Hafen) */
  quays?: QuayDef[];
  /** Holzstege */
  piers?: PierDef[];
  /** Bodenmarkierungen (z. B. Hubschrauber-Landeplatz) */
  markings?: { kind: 'helipad'; x: number; z: number; size: number }[];
  /** Rasterweite des Geländes (m) – 2.5 ist ein guter Kompromiss für Handys */
  cell: number;
  /** Wie weit das Gelände unter Wasser über die Küste hinausreicht (m) */
  margin: number;
}
