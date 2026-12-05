# Asset-Bibliothek: Kenney-Pakete (geprüft)

Sieben Pakete von Kenney (kenney.nl), alle **CC0 1.0** (frei nutzbar, keine Namensnennung nötig – wir nennen
Kenney trotzdem im Manifest). Lizenztexte liegen unter `public/assets/models/kenney/LICENSE-*.txt`.

| Paket | GLB-Modelle | Format / Material | Dreiecke je Modell | Einheit (gemessen) |
|---|---|---|---|---|
| City Kit Suburban | 40 | GLB + gemeinsame Textur `Textures/colormap.png` | 770–2 060 (Häuser) | 1 Einheit ≈ 8 m |
| Nature Kit | 329 | GLB, nur Materialfarben (in sRGB gespeichert) | 16–720, Ø 110 | 1 Einheit ≈ 4–6 m |
| Watercraft Pack | 46 | GLB + `Textures/colormap.png` | 40–2 800 | 1 Einheit ≈ 1,4–7 m (je Modell) |
| Space Kit | 153 | GLB, nur Materialfarben | bis 876, Ø 183 | 1 Einheit ≈ 4–6 m |
| City Kit Roads | 105 | GLB + `Textures/colormap.png` | klein | 1 Einheit ≈ 8 m (Laterne 5,4 m) |
| City Kit Commercial | 41 | GLB + `Textures/colormap.png` | ~1 000–3 000 | 1 Einheit ≈ 6–12 m (auf Grundstück eingepasst) |
| Space Station Kit | 97 | GLB + `Textures/colormap.png` | bis 272, Ø 90 | 1 Einheit ≈ 3 m (Wandmodul) |

**Optik im Spiel geprüft** (Screenshots Stadt, Hafen, Strand): sauberer, weicher Low-Poly-Stil mit klaren,
frischen Farben; passt zur gewünschten bunten Cartoon-Welt. Korrekturen beim Laden:
- Nature/Space Kit exportieren `metallicFactor 1` → wirkten dunkel/speckig. Jetzt `metalness 0`, `roughness 0.6` (leicht glänzend).
- Nature Kit speichert Farben in sRGB → wirkten blass. Jetzt `srgbColors: true`.
- Sehr geringe Polygonzahl: alle Modelle zusammen sind fürs Handy unkritisch. Props werden pro Material zusammengefasst
  (Stadt + Hafen geladen: ca. 100 Zeichenaufrufe inkl. Schatten, ca. 125 000 Dreiecke).

## Eignung je Spielbereich

### Stadtinsel – City Kit Suburban, Roads, Commercial, Nature ✅ eingebaut
Platzierung: `src/world/islands/cityDetails.ts` (aus Straßen- und Grundstücksdaten abgeleitet).
- **Häuser** `building-type-a … u` (Skalierung 8) auf allen Wohngrundstücken, in den offiziellen Farbvarianten des Pakets:
  Original (weiß/grün), `variation-a` (beige/blau), `variation-b` (Backstein/orange). `variation-c` (dunkelgrau) bewusst nicht verwendet.
  Umsetzung: Manifest-Option `texture` (Farbtextur tauschen), Schlüssel `prop.city.house-<x>.a/.b`.
- **Vorgärten** (4 Varianten): Blumen an der Fassade, Hecken an den Ecken, kleiner Baum, bepflanzte Töpfe, Gräser; hinten Zaun und/oder Baum.
  Wege zur Haustür gibt es nicht, weil die Tür je nach Haustyp an einer anderen Stelle sitzt.
- **Geschäftshäuser** `building-a … l, n` (Commercial) auf den Ladengrundstücken, passend skaliert; Markisen `detail-awning(-wide)` an 70 %,
  bepflanzte Töpfe am Eingang, Müllcontainer `dumpster` (Roads) hinter einigen Läden. Hochhäuser (`skyscraper`, `building-m`) nicht verwendet.
- **Straßenlaternen** `light-curved` (Hauptstraßen, Promenade, Park, Marktplatz) und `light-square` (Wohnstraßen) an der Bordsteinkante, alle 32 m.
- **Kreuzungen**: Ampeln `traffic-light` an Kreuzungen mit Hauptstraßen, Straßennamenschilder `road-sign-street` und
  Stoppschilder `road-sign-stop` an Wohnstraßen-Einmündungen.
- **Marktplatz**: Café-Tische mit Sonnenschirm `detail-parasol-a/b` (20), Laternen, Säule `statue_column` (Nature), bepflanzte Töpfe.
- **Natur** (Nature Kit): weitere Bäume (`tree_cone`, `tree_pineDefaultA`, dunkle Varianten), Blumen B/C, `plant_bushSmall`, `grass_leafs`,
  `plant_flatTall`; Waldboden mit Pilzen, Baumstümpfen, kleinen Steinen; Blumeninseln einer Farbe im Park und auf Wiesen.
- Farbangleichung Nature Kit über Manifest-Option `colors` (u. a. `leafsGreen`, `leafsDark`, `woodBark`, `woodBarkDark`).
- Leistung: einfarbige Materialien werden beim Zusammenfassen in Vertexfarben umgewandelt (`StaticBatch.ts`) → ein Aufruf je Zelle;
  Straßenmöbel ohne Schatten und nur bis 220 m sichtbar, Kleinkram bis 120 m.
- **Fehlt bei Kenney** (geprüft): Parkbänke, Picknicktische, Spielplatzgeräte, kleine Mülleimer, Briefkästen, Poller, Brunnen.
  Eine Park-Datei mit diesen Objekten (model.glb, „Riverside Park and Playground“) liegt vor, wird aber erst nach Klärung der Lizenz eingebaut.

### Strandinsel – Nature Kit ✅ eingebaut
- Palmen `tree_palmTall/DetailedTall/Bend/Short` (Skalierung 6 → 6–9 m): **eingebaut**, 26 Stück.
- Felsen `rock_large*`, `rock_tallA` (Skalierung 5): **eingebaut** am Rand und auf dem Aussichtshügel.
- Büsche, Gras, Blumen (Skalierung 4): **eingebaut**, ohne Kollision.
- Lagerplatz: `tent_detailedOpen`, `campfire_stones`, `log_large`, Schilder `sign`: **eingebaut**.
- Fehlt: Sonnenschirme, Liegen, Strandbar, Rettungsturm.

### Hafeninsel – Watercraft Pack + City Kits ✅ eingebaut
Die Hafeninsel (ca. 380 × 240 m, Mitte x = 590) nutzt dasselbe Gelände-System wie die Stadt.
- **Containerterminal (Ostkai):** `cargo-container-a/b/c` (Skalierung 2,2 → 3 × 2,4 × 6 m) in zwei Blockreihen mit
  Fahrgassen, 1–4 Lagen, Box-Kollision; dazu ein kleineres Containerdepot (1–2 Lagen) an der Hafenstraße.
- **Schiffe an den Kais:** `ship-cargo-a/b` (Skalierung 7, begehbar), `ship-ocean-liner-small` (Skalierung 4) am Fähranleger,
  `boat-tug-a/b/c`, `boat-tow-a`, `boat-fishing-small` (Skalierung 3,5–4) im Fischereihafen.
- **Yachthafen:** `boat-sail-a/b`, `boat-house-a/b/c` (Skalierung 2,6), `boat-speed-b/e` (1,4), `boat-row-large/small` (1,6)
  an vier L-Stegen; `buoy`, `buoy-flag` als Fahrrinne.
- **Wohn- und Geschäftsstraßen, Laternen, Ampeln, Schilder, Bäume, Blumen:** dieselben Kenney-Modelle wie in der Stadt.
- `cargo-pile-a/b`: **nicht mehr verwendet** – wirkten im Spiel wie Felsbrocken.
- **Kaimauern, Stege und Betonflächen** sind keine Modelle, sondern Teil des Geländes (wie Straßen): gerade Betonkais
  mit tiefem Wasser davor, Holzstege mit Pfählen, Betonplatten-Textur, Hubschrauber-Markierung.
- **Fehlt in allen vorhandenen Paketen:** Lagerhalle, Hafenkran (Container- oder Drehkran), Poller, Leuchtturm.
  Dafür bitte ein passendes CC0-Paket beschaffen (z. B. ein Industrie-/Hafen-Kit); bis dahin bleibt der
  Lagerhallen-Auftrag in der Lagerzone ohne Gebäude.

### Wasser / Fahrzeuge – Watercraft Pack
- `boat-speed-a` → **`vehicle.boat.small` eingebaut** (Skalierung 1,4, Rumpf auf die Physik-Box ausgerichtet).
- Weitere Kandidaten für spätere fahrbare Boote: `boat-speed-c…j` (Varianten). Schlepper, Segel-, Ruder- und Hausboote stehen als Deko im Hafen.
- Große Schiffe für die offene See: `ship-ocean-liner`, `ship-large` / `ship-small` (Segelschiffe), `ship-cargo-c`.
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
| Lagerhalle, Hafenkran, Poller, Leuchtturm, Riesenrad | `prop.*` | mittel – im Hafen sichtbar |

## Eingebaute Schlüssel
Alle stehen in `public/assets/manifest.json` (Präfixe `prop.city.*`, `prop.nature.*`, `prop.harbor.*`, `vehicle.boat.small`).
Kopiert wurden nur die genutzten Modelle (≈ 3 MB, davon ≈ 2,4 MB Häuser); die übrigen bleiben im Original-Archiv
und können jederzeit nachgezogen werden.
