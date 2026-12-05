import type { WorldDefinition } from '../WorldDefinition';

/**
 * Hauptwelt der Birthday Edition: drei Inseln mitten in einer großen offenen See.
 *
 *            Strandinsel (nur per Boot)
 *                  ↑ ~120 m Wasser
 *            Stadtinsel ══Brücke══ Hafeninsel
 *                                         ↘ offene See → Flugzeugträger
 */
export const mainWorld: WorldDefinition = {
  id: 'main',
  name: 'Iso-Inseln',
  size: 3000,
  seaLevel: 0,
  seabed: -14,
  startIsland: 'city',
  islands: [
    { island: 'city', position: [0, 0, 0] },
    { island: 'harbor', position: [255, 0, 30] },
    { island: 'beach', position: [-80, 0, -330] },
  ],
  bridges: [{ id: 'city-harbor', from: [86, 1.5, 20], to: [184, 1.5, 20], width: 10, archHeight: 7.5 }],
  ships: [
    {
      vehicle: 'ship.carrier',
      position: [560, 0, -380],
      heading: 200,
      deckVehicles: [{ vehicle: 'heli.light', position: [-6, 0, -30], heading: 180 }],
    },
  ],
  vehicles: [],
  landingZones: [],
  streaming: { loadDistance: 260, unloadDistance: 360 },
};
