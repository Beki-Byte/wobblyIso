# 3D-Modelle einbinden (GLB)

Alle Modelle liegen unter `public/assets/models/` und werden in
`public/assets/manifest.json` mit einem festen **Schlüssel** eingetragen.
Der Code kennt nur die Schlüssel. Fehlt ein Modell, startet das Spiel mit einem
grauen Platzhalter (unten links steht dann „Entwicklungsmodus“).

## Manifest-Eintrag

```json
{
  "assets": {
    "vehicle.car.starter": {
      "file": "models/vehicles/car_starter.glb",
      "scale": 1,
      "rotateY": 0,
      "license": "CC0 1.0",
      "author": "Name",
      "source": "https://…"
    }
  }
}
```

Optionale Felder:

| Feld | Wirkung |
|---|---|
| `scale`, `rotateY` | Skalierung auf Meter, Drehung nach +Z |
| `offset` | Verschiebung in Metern nach dem Skalieren (z. B. Rumpf passend zur Physik-Box) |
| `metalness`, `roughness` | Material an den Spielstil angleichen (Kenney: 0 / 0.6) |
| `srgbColors` | Farbwerte der Datei sind sRGB statt linear (Kenney Nature Kit) |

Gleiche Materialien verschiedener Dateien werden beim Laden zusammengelegt; Insel-Props
(`props` in der Insel-Definition) werden pro Material zu einem Mesh zusammengefasst
(wenige Zeichenaufrufe auf dem Handy). Kollision je Prop: `mesh`, `box`, `trunk` oder `none`.

`license`, `author` und `source` sind Pflicht. Es dürfen nur Modelle verwendet
werden, deren Lizenz die Nutzung erlaubt (z. B. CC0, CC-BY mit Namensnennung,
eigene Modelle oder gekaufte Modelle mit passender Lizenz). Keine Dateien aus
anderen Spielen.

## Benötigte Schlüssel (Stand jetzt)

Fehlt noch (Spiel nutzt Platzhalter, Hinweis „Entwicklungsmodus“):

| Schlüssel | Was | Hinweise |
|---|---|---|
| `character.iso` | Spielfigur | siehe „Figur“; Gestaltung wird separat abgestimmt |
| `island.city`, `island.harbor`, `island.beach` | Gelände der drei Inseln (Boden, Straßen, Kai, Strand, Hügel) | siehe „Inseln“ |
| `island.city.proxy`, `island.harbor.proxy`, `island.beach.proxy` | vereinfachte Fernmodelle (optional) | wenige hundert Dreiecke |
| `vehicle.car.starter` | Stadtauto | siehe „Fahrzeuge“ |
| `vehicle.truck.delivery` | Liefer-LKW | siehe „Fahrzeuge“ |
| `vehicle.heli.light` | Hubschrauber | Nodes `Rotor_Main`, `Rotor_Tail` |
| `vehicle.ship.carrier` | Flugzeugträger (ca. 40 × 176 m, Deck auf 12 m) | Maße passend zur Physik in `ShipVehicle.ts` |

Vorhanden (Kenney, CC0): `vehicle.boat.small` und alle `prop.*`-Schlüssel – Liste und Eignung in
[ASSET_LIBRARY.md](ASSET_LIBRARY.md).

## Allgemeine Regeln

- Einheit **Meter**, **Y nach oben**, Modelle schauen nach **+Z** (sonst `rotateY` setzen).
- Ursprung (Pivot) am **Boden** des Objekts.
- Format **.glb**; Texturen eingebettet. Komprimierung mit Meshopt ist möglich
  (`gltfpack -cc`), der Decoder ist eingebaut.
- Für Handys: Figur bis ca. 15k Dreiecke, Fahrzeuge bis ca. 20k, Texturen max. 2048 px.

## Figur (`character.iso`)

- Höhe ca. **1,55 m** (passt zur Kollisionskapsel).
- Animationen im selben GLB, Namen enthalten: `idle`, `walk`, `run`, `jump`, `fall`,
  optional `land`, `sit`. Fehlende Clips werden übersprungen.
- Gesichtsausdrücke, eine der beiden Varianten:
  1. Morph Targets `face_neutral`, `face_happy`, `face_surprised`, `face_scared`, `face_dizzy`, `face_cheer`
  2. je ein Mesh `Face_neutral`, `Face_happy`, … (nur das aktive wird angezeigt)

## Fahrzeuge (`vehicle.*`)

- Karosserie zentriert auf die Kollisionsbox (siehe `src/vehicles/registry.ts`, `halfExtents`).
- Räder als eigene Nodes, direkt unter der Modellwurzel, Ursprung in der Radnabe:
  `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`.
  Ihre Position wird vom Fahrwerk gesteuert.

## Inseln (`island.*`)

- Ein GLB pro Insel (Gelände, Straßen, feste Gebäude).
- Kollision: Meshes mit Namen `COL_…` werden unsichtbar und als Kollision genutzt.
  Gibt es keine, wird die sichtbare Geometrie genutzt (bei großen Inseln langsamer).
- Zusätzliche Objekte (Riesenrad, Leuchtturm …) als eigene GLBs über `props`
  in der Insel-Definition platzieren.
