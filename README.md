# WobblyIso

Ein verspieltes 3D-Physik-Abenteuer im Browser: laufen, fahren, Jobs erledigen,
Inseln erkunden. Läuft auf PC, Android und iPhone ohne Installation.

**Ziel:** Birthday Edition zum 13.12.2026.

## Starten

```bash
npm install
npm run dev      # Entwicklungsserver, auch im WLAN per Handy erreichbar
npm run build    # Produktions-Build nach dist/
```

## Steuerung

| | PC | Handy |
|---|---|---|
| Laufen / Fahren | WASD oder Pfeiltasten | Joystick (linke Bildschirmhälfte) |
| Kamera | Maus ziehen, Mausrad = Zoom | rechte Bildschirmhälfte wischen |
| Springen / Handbremse | Leertaste | gelber Knopf |
| Rennen | Shift | » |
| Einsteigen, Job annehmen | E | E |

## Aufbau

```
src/
  core/       Spielschleife, Physik (Rapier), Eingabe, Touch-Steuerung, Kamera
  assets/     GLB-Laden über public/assets/manifest.json
  world/      Himmel/Licht, Insel-Lader, islands/ (eine Datei pro Insel)
  player/     Spielfigur, Gesichtsausdrücke
  vehicles/   Fahrzeug-Basis, Radfahrzeuge, registry.ts (alle Fahrzeuge als Daten)
  gameplay/   Interaktionen, Spielstand, jobs/ (alle Jobs als Daten)
  ui/         HUD und Styles
```

Erweitern:
- **Neue Insel:** Datei in `src/world/islands/` + Eintrag in `registry.ts`
- **Neues Fahrzeug:** Eintrag in `src/vehicles/registry.ts` + GLB im Manifest
- **Neuer Job:** Eintrag in `src/gameplay/jobs/registry.ts`
- **Modelle:** siehe [docs/ASSETS.md](docs/ASSETS.md)

Solange Modelle fehlen, zeigt das Spiel graue Platzhalter (Graubox). Das ist keine finale Grafik.

## Veröffentlichung (GitHub Pages)

Der Workflow `.github/workflows/deploy.yml` baut und veröffentlicht bei jedem Push auf `main`.
Einmalig in GitHub: *Settings → Pages → Source: GitHub Actions*.
