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

`license`, `author` und `source` sind Pflicht. Es dürfen nur Modelle verwendet
werden, deren Lizenz die Nutzung erlaubt (z. B. CC0, CC-BY mit Namensnennung,
eigene Modelle oder gekaufte Modelle mit passender Lizenz). Keine Dateien aus
anderen Spielen.

## Benötigte Schlüssel (Stand jetzt)

| Schlüssel | Was | Hinweise |
|---|---|---|
| `character.iso` | Spielfigur | siehe „Figur“ |
| `island.starter` | Gelände der Startinsel | siehe „Inseln“ |
| `vehicle.car.starter` | Stadtauto | siehe „Fahrzeuge“ |
| `vehicle.truck.delivery` | Liefer-LKW | siehe „Fahrzeuge“ |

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
