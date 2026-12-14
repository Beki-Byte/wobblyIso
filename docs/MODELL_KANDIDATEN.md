# Geprüfte kostenlose Modell-Kandidaten (nichts eingebaut)

Stand: Recherche für Leuchtturm, Kräne, Hubschrauber, Flugzeugträger, Poller. Viewer-Bilder:
`screenshots-phase1/kandidaten_1.png`, `kandidaten_2.png`, `kandidaten_traeger_nah.png`.
Alle Dateien liegen nur im Arbeitsordner der Sitzung, **nicht** im Spiel.

| Bedarf | Kandidat | Quelle | Lizenz | Format | Dreiecke | Bewertung |
|---|---|---|---|---|---|---|
| Flugzeugträger | „early French aircraft carrier Béarn“ (Captain_Ahab_62) | [OpenGameArt](https://opengameart.org/content/early-french-aircraft-carrier-bearn) | **CC0** | .blend (→ GLB umgewandelt) | 5 021 | **Empfohlen.** Echter Träger mit großem durchgehendem Flugdeck, Brückeninsel, flache Farben ohne Texturen. 183 × 33 m – passt fast genau zum Spielträger (176 × 40 m). Holzgelbes Deck (Original 1927); Deckfarbe ließe sich auf Grau anpassen. Bauplan-Ebenen und Hilfswürfel der Datei werden nicht übernommen. |
| Leuchtturm | „Lighthouse Model“ (hansolo) | [OpenGameArt](https://opengameart.org/content/lighthouse-model) | CC-BY 3.0 (**Namensnennung nötig**) | .blend + PNG-Textur (1024 px) | 232 | **Bedingt.** Rot-weiß mit Laterne, Galerie, Türanbau, sehr leicht. Textur körnig gemalt – unruhiger als die glatten Kenney-Flächen. 10 m hoch, müsste ~2× skaliert werden. |
| Leuchtturm | „Low-Poly Lighthouse Scene“ (ultr4vis1tor) | [OpenGameArt](https://opengameart.org/content/low-poly-lighthouse-scene) | CC0 | .blend | 670 | **Abgelehnt.** Retro-PSX-Ziegelturm ohne Laterne; Texturen fehlen im Download (fremdes Texturpaket). |
| Hubschrauber | „Rescue Helicopter (low poly)“ | [OpenGameArt](https://opengameart.org/content/rescue-helicopter-low-poly) | CC-BY 4.0 | glTF | 8 661 | **Abgelehnt.** Grau, eher realistisch, schwer; Autor laut Datei „blueskinrulez“ (Sketchfab), Uploader ein anderer → Lizenzkette unklar. |
| Hubschrauber | „Cartoon Helicopter“ (z11z11) | [OpenGameArt](https://opengameart.org/content/cartoon-helicopter-0) | CC0 | .blend | 376 | **Abgelehnt.** Grobe kantige Form, kein Cartoon-Charakter. |
| Hubschrauber | „Helicopter“ (Savino) | [OpenGameArt](https://opengameart.org/content/helicopter-0) | CC0 | .obj | 2 112 | **Abgelehnt.** Graue glatte Form, Rotor als Scheibe. |
| Hubschrauber | aus „32 Low Poly Models“ (Drummyfish) | [OpenGameArt](https://opengameart.org/content/32-low-poly-models) | CC0 | .obj | 194 | **Abgelehnt.** Sehr einfach, ohne Farben. |
| Hubschrauber | „Cartoon Helicopter“ (Gobusto) | [OpenGameArt](https://opengameart.org/content/cartoon-helicopter) | CC-BY-SA 3.0 | Quake-Formate | – | **Abgelehnt.** Sehr grob, Share-Alike-Pflicht. |
| Containerkran | – | OpenGameArt, Websuche | – | – | – | **Nichts gefunden.** Kostenlose Krane mit klarer Lizenz gibt es dort nicht; hochwertige nur kostenpflichtig (CGTrader/TurboSquid). |
| Poller, Hafendetails | „3TD Harbour Pack“ | [OpenGameArt](https://opengameart.org/content/3td-harbour-pack) | CC0 | .dae | – | **Abgelehnt.** Fotorealistisch verwittertes Holz, keine Poller. |
| Poller, Hafendetails | „Modular Wooden Docks“ | [OpenGameArt](https://opengameart.org/content/modular-wooden-docks) | CC0 | .blend/glTF | – | **Abgelehnt.** Mittelalterliche Holzstege, keine Poller. |
| (Träger-Ersatz) | Quaternius „Ships Pack“ | [quaternius.com](https://quaternius.com/packs/ships.html) | CC0 | FBX/OBJ/Blend | – | Kein Flugzeugträger enthalten (Kreuzfahrtschiff, Segelschiffe, Boote). |

## Nicht erreichbar
- **Poly Pizza** und **kenney.nl** blocken automatische Abrufe. Modelle von dort müssten selbst heruntergeladen und hochgeladen werden.
- **Sketchfab** (viele CC0/CC-BY-Modelle) braucht ein Konto zum Herunterladen.

## Viewer 14.12.2026 – Iso mit Skelett, Car-Kit-Fahrzeuge, Jet (nicht eingebaut)

Bilder: `screenshots-phase1/iso_rig_bewegungen_viewer.png`, `viewer_taxi_muell_feuerwehr.png`, `viewer_jet_kandidaten.png`

**Iso (eigenes Modell, `tools/blender/iso_draft.py` + `iso_rig.py`, Ergebnis `tools/blender/iso_rig.glb`)**
- Form = Entwurf v3; Arme etwas weiter vom Körper, damit sie sich beim Heben sauber vom Rumpf lösen.
- 4 299 Dreiecke, 196 KB GLB, 15 Knochen, 1,53 m hoch.
- Animationen: Idle 2 s, Walk 1 s, Run 0,6 s, Jump 0,5 s (einmalig), Fall 0,5 s, Sit 2 s.
- Zeilen im Bild: Stehen, Gehen, Laufen, Springen, Fallen, Sitzen (je 4 Zeitpunkte, vorn/seitlich).

| Fahrzeug | Datei | Quelle | Lizenz | Dreiecke | Größe (Datei) |
|---|---|---|---|---|---|
| Taxi | `taxi.glb` | Kenney Car Kit (dein Upload) | CC0 | 2 072 | 1,5 × 1,5 × 2,75 |
| Müllwagen | `garbage-truck.glb` | Kenney Car Kit | CC0 | 3 124 | 1,6 × 1,6 × 3,45 |
| Feuerwehr | `firetruck.glb` | Kenney Car Kit | CC0 | 2 767 | 1,5 × 1,7 × 3,4 |

Im Bild mit Maßstab 2,1 (Stadtauto im Spiel: 1,57). Rechts zum Vergleich das vorhandene Stadtauto.

| Jet-Kandidat | Quelle | Lizenz | Format | Dreiecke | Einschätzung |
|---|---|---|---|---|---|
| Private Jet (weirdybeardyman) | [OpenGameArt](https://opengameart.org/content/private-jet) | CC0 | .blend + PNG → GLB | 1 944 | sauber, Textur „plain“ |
| Jet airplane / Passagierjet (weirdybeardyman) | [OpenGameArt](https://opengameart.org/content/jet-airplane) | CC0 | .blend + PNG → GLB | 2 264 | sauber, sehr groß |
| Mig (Sketlux) | [OpenGameArt](https://opengameart.org/content/mig) | CC0 | .blend → GLB | 5 972 | Textur fehlt in der Datei, Form unsauber |
| Funky aircraft (Savino) | [OpenGameArt](https://opengameart.org/content/funky-aircraft) | CC0 | .obj → GLB | 696 | ohne Farben, grob |
