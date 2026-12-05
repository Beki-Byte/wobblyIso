import type { WorldDefinition } from '../WorldDefinition';

/**
 * Hauptwelt der Birthday Edition: drei Inseln mitten in einer großen offenen See (4 × 4 km).
 *
 *            Strandinsel (nur per Boot, ~350 m Wasser)
 *                  ↑
 *            Stadtinsel (560 × 440 m) ══Brücke ~130 m══ Hafeninsel
 *                                                         ↘ offene See → Flugzeugträger
 *
 * Positionen aus den Küstenumrissen berechnet: Ostküste der Stadt bei x ≈ 282,
 * Hafen (380 × 240 m) mit Mitte bei x = 590, Westküste bei x ≈ 404 → Brücke von x = 270 bis 405,
 * ca. 120 m offenes Wasser zwischen den Inseln. Strandinsel (480 × 360 m) mit Mitte (−200, −780),
 * Südküste bei z ≈ −605 → ca. 380 m Wasser bis zur Stadt.
 */
export const mainWorld: WorldDefinition = {
  id: 'main',
  name: 'Iso-Inseln',
  size: 4000,
  seaLevel: 0,
  seabed: -14,
  startIsland: 'city',
  islands: [
    { island: 'city', position: [0, 0, 0] },
    { island: 'harbor', position: [590, 0, 18] },
    { island: 'beach', position: [-200, 0, -780] },
  ],
  bridges: [{ id: 'city-harbor', from: [270, 2.8, 8], to: [405, 2.1, 8], width: 10, archHeight: 7.5 }],
  ships: [
    {
      vehicle: 'ship.carrier',
      position: [1250, 0, -850],
      heading: 200,
      deckVehicles: [{ vehicle: 'heli.light', position: [-6, 0, -30], heading: 180 }],
    },
  ],
  vehicles: [],
  landingZones: [],
  streaming: { loadDistance: 260, unloadDistance: 360 },
};
