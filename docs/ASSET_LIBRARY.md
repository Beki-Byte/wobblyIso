# Asset-Bibliothek: Kenney-Pakete (geprüft)

Fünf Pakete von Kenney (kenney.nl), alle **CC0 1.0** (frei nutzbar, keine Namensnennung nötig – wir nennen
Kenney trotzdem im Manifest). Lizenztexte liegen unter `public/assets/models/kenney/LICENSE-*.txt`.

| Paket | GLB-Modelle | Format / Material | Dreiecke je Modell | Einheit (gemessen) |
|---|---|---|---|---|
| City Kit Suburban | 40 | GLB + gemeinsame Textur `Textures/colormap.png` | 770–2 060 (Häuser) | 1 Einheit ≈ 8 m |
| Nature Kit | 329 | GLB, nur Materialfarben (in sRGB gespeichert) | 16–720, Ø 110 | 1 Einheit ≈ 4–6 m |
| Watercraft Pack | 46 | GLB + `Textures/colormap.png` | 40–2 800 | 1 Einheit ≈ 1,4–7 m (je Modell) |
| Space Kit | 153 | GLB, nur Materialfarben | bis 876, Ø 183 | 1 Einheit ≈ 4–6 m |
| Space Station Kit | 97 | GLB + `Textures/colormap.png` | bis 272, Ø 90 | 1 Einheit ≈ 3 m (Wandmodul) |

**Optik im Spiel geprüft** (Screenshots Stadt, Hafen, Strand): sauberer, weicher Low-Poly-Stil mit klaren,
frischen Farben; passt zur gewünschten bunten Cartoon-Welt. Korrekturen beim Laden:
- Nature/Space Kit exportieren `metallicFactor 1` → wirkten dunkel/speckig. Jetzt `metalness 0`, `roughness 0.6` (leicht glänzend).
- Nature Kit speichert Farben in sRGB → wirkten blass. Jetzt `srgbColors: true`.
- Sehr geringe Polygonzahl: alle Modelle zusammen sind fürs Handy unkritisch. Props werden pro Material zusammengefasst
  (Stadt + Hafen geladen: ca. 100 Zeichenaufrufe inkl. Schatten, ca. 125 000 Dreiecke).

## Eignung je Spielbereich

### Stadtinsel – City Kit Suburban ✅ eingebaut
- `building-type-a … u` (21 Häuser, Skalierung 8 → 7–15 m breit, Türhöhe passt zur Figur): **eingebaut**, ein Haus je Block, Vorderseite zum Marktplatz, exakte Kollision (man kann aufs Dach klettern).
- `tree-large`, `tree-small` (Skalierung 8): **eingebaut** an den Blockecken, Kollision nur am Stamm.
- `planter` (Skalierung 6): **eingebaut** rund um den Marktplatz.
- `fence-*`, `driveway-*`, `path-*`: im Manifest bzw. später für Vorgärten/Gehwege; Wege brauchen erst ein echtes Stadtgelände.
- Fehlt: Geschäfte, Hochhäuser, Straßen/Gehwege als Gelände, Straßenlaternen, Ampeln.

### Strandinsel – Nature Kit ✅ eingebaut
- Palmen `tree_palmTall/DetailedTall/Bend/Short` (Skalierung 6 → 6–9 m): **eingebaut**, 26 Stück.
- Felsen `rock_large*`, `rock_tallA` (Skalierung 5): **eingebaut** am Rand und auf dem Aussichtshügel.
- Büsche, Gras, Blumen (Skalierung 4): **eingebaut**, ohne Kollision.
- Lagerplatz: `tent_detailedOpen`, `campfire_stones`, `log_large`, Schilder `sign`: **eingebaut**.
- Fehlt: Sonnenschirme, Liegen, Strandbar, Rettungsturm.

### Hafeninsel – Watercraft Pack ✅ eingebaut
- `cargo-container-a/b/c` (Skalierung 2,2 → 3 × 2,4 × 6 m): **eingebaut** als Containerlager, teils gestapelt, Box-Kollision.
- `cargo-pile-a/b`: **eingebaut**.
- `ship-cargo-a` (Skalierung 7 → 27 × 74 m): **eingebaut** als vertäutes, begehbares Frachtschiff an der Ostkai.
- `buoy`, `buoy-flag`: **eingebaut** als Fahrrinne vor den Stegen.
- Fehlt: Lagerhalle, Kran, Kaimauer, Poller, Leuchtturm.

### Wasser / Fahrzeuge – Watercraft Pack
- `boat-speed-a` → **`vehicle.boat.small` eingebaut** (Skalierung 1,4, Rumpf auf die Physik-Box ausgerichtet).
- Weitere Kandidaten für spätere Boote: `boat-speed-b…j` (Varianten), `boat-fishing-small`, `boat-tug-a…c` (Schlepper), `boat-sail-a/b` (Segelboot), `boat-row-*` (Ruderboot), `boat-house-*` (Hausboot).
- Große Schiffe für die offene See: `ship-ocean-liner(-small)`, `ship-large` / `ship-small` (Segelschiffe), `ship-cargo-b/c`.
- `ramp`, `ramp-wide`, `gate`, `gate-finish`: gut für Boots-Parcours/Rennen.
- **Kein Flugzeugträger und keine Militärschiffe** im Paket – braucht ein separates Modell.

### Naturinsel (später) – Nature Kit
- Bäume (`tree_*` in drei Farbvarianten inkl. Herbst), Nadelbäume (`tree_pine*`), Klippen-Baukasten (`cliff_*`, Wasserfälle),
  Flussteile (`ground_river*`), Holz-/Steinbrücken, Zäune, Felder (`crops_*`), Pilze, Zelte, Statuen. Sehr gut geeignet.

### Weltraumwelt (später) – Space Kit + Space Station Kit
- Space Kit: Raketen-Baukasten (`rocket_*`), Raumgleiter (`craft_*`), Rover, Hangars, Satellitenschüsseln, Monorail,
  Krater/Meteoriten, Astronauten (nur als NPC-Deko, nicht als Iso).
- Space Station Kit: Wände, Böden, Türen, Treppen, Möbel, Computer für das Innere einer Raumstation.
- Für den Geburtstag nicht eingebaut (Weltraum kommt später).

## Was in der Bibliothek fehlt (separat beschaffen)
| Bedarf | Schlüssel | Priorität |
|---|---|---|
| Flugzeugträger | `vehicle.ship.carrier` | hoch (Geburtstag) |
| Hubschrauber | `vehicle.heli.light` | hoch (Geburtstag) |
| Auto, LKW | `vehicle.car.starter`, `vehicle.truck.delivery` | hoch |
| Inselgelände (Boden, Straßen, Kai, Strand) | `island.city/harbor/beach` | hoch – der graue Rasterboden ist noch Platzhalter |
| Spielfigur Iso | `character.iso` | wird separat abgestimmt |
| Jet | `vehicle.jet.*` | nur wenn Qualität stimmt |
| Lagerhalle, Kran, Leuchtturm, Riesenrad | `prop.*` | mittel |

## Eingebaute Schlüssel
Alle stehen in `public/assets/manifest.json` (Präfixe `prop.city.*`, `prop.nature.*`, `prop.harbor.*`, `vehicle.boat.small`).
Kopiert wurden nur die genutzten Modelle (≈ 3 MB, davon ≈ 2,4 MB Häuser); die übrigen bleiben im Original-Archiv
und können jederzeit nachgezogen werden.
