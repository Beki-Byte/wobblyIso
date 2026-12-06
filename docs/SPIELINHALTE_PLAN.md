# WobblyIso – Spielinhalte: Bestandsaufnahme und Entwicklungsplan

Arbeitsbranch: `ccr-49b17df9-hlw9e7`. `main` bleibt unverändert, bis du etwas freigibst.

## 1. Bestandsaufnahme (was schon da ist)

| Bereich | Stand | Datei |
|---|---|---|
| Interaktion | Taste E / Touch-Knopf beim nächsten Ziel im Umkreis, mit Sperrgrund (z. B. Führerschein) | `gameplay/Interaction.ts` |
| Jobs | Einfacher Ablauf: Tafel an einem Ort → Schritte `goto` / `wait` → Münzen. 2 Beispieljobs | `gameplay/jobs/*` |
| Spielstand | Münzen, Führerscheine, erledigte Jobs, Merker; im Browser gespeichert | `gameplay/Progress.ts` |
| HUD | Münzen, Hinweis, Job-Panel mit Zeit, Meldungen, Zielpfeil am Bildschirmrand | `ui/Hud.ts` |
| Minikarte | Fahrzeuge, Ziel-Markierung | `ui/Minimap.ts` |
| Fahrzeuge | Stadtauto, Liefer-LKW, Motorboot, Hubschrauber, Flugzeugträger | `vehicles/*` |
| Welt | Stadt (Straßennetz, ~44 Geschäfte, Wohnhäuser auf Grundstücken, Paketlager), Hafen, Strandinsel, Brücke, Träger mit Landeplätzen | `world/*` |
| Orte (POIs) | Paketlager, Marktplatz, Brückenkopf, Aussichtshügel (Stadt); Yachthafen, Lagerhalle, Heli-Platz, Fähranleger, Containerterminal, Fischereihafen (Hafen); Strandsteg, Aussichtshügel, Promenade, Palmenbucht, Zeltplatz (Strand) | `world/islands/*` |
| Landungen | Saubere Heli-Landung auf Landeplätzen gibt einmalig Münzen | `core/Game.ts` |

Wichtig für die Inhalte: Die Stadt kennt jedes **Grundstück** (Haus/Geschäft mit Lage und Blickrichtung zur Straße).
Damit haben Lieferungen, Taxifahrten und Einsätze echte Adressen, ohne die Welt umzubauen.

## 2. Leitlinien
- **Nur die bestehende Welt**: Ziele sind vorhandene Häuser, Geschäfte, Müllcontainer, Plätze, Stege und Landeplätze.
- **Unabhängig von der Spielfigur**: Alles läuft über Position, Fahrzeug und „Interagieren“ (Tippen oder Halten).
  Jede Interaktion meldet einen **Aktionsnamen** (`carry`, `repair`, `extinguish`, `collect` …). Später kann die
  rigged Figur dazu eine passende Animation abspielen, ohne dass sich an den Missionen etwas ändert.
- **Handy zuerst**: keine neuen großen Modelle; Ziele und Effekte sind wenige, kleine Objekte, nur aktiv in der Nähe.
  Keine Prüfung pro Bild über alle Grundstücke (nur das aktuelle Ziel).
- **Bestehendes bleibt**: alte Spielstände werden übernommen (Münzen, Führerscheine, Merker).
- **Keine NPC-Figuren**: Fahrgäste, Kunden usw. werden als Abholpunkt mit Symbol dargestellt.

## 3. Plan in Abschnitten (jeder einzeln spielbar und getestet)

### A. Grundsystem (Aufgaben-Engine, Belohnungen, Missionsbuch)
- Gemeinsame **Aufgaben-Engine** für Missionen, Jobs und Herausforderungen. Schrittarten:
  `goto` (Ziel erreichen, optional im Fahrzeug), `wait`, `hold` (Interagieren halten, z. B. reparieren/löschen),
  `pickup`/`deliver` (Ladung sichtbar über Figur/Fahrzeug), `collect` (mehrere Ziele in beliebiger Reihenfolge),
  `checkpoints` (Ringe der Reihe nach), `land` (Heli-Landung auf bestimmtem Platz).
- **Belohnungen**: Münzen, Erfahrung pro Job (Job-Stufen), freischaltbare Gegenstände, Erfolge.
- **Missionsbuch** (Knopf oben, auch auf dem Handy): offene Missionen, Jobs, Herausforderungen, Erfolge, Fundstücke.
  Missionen können dort direkt als Ziel gesetzt werden (Zielpfeil + Minikarte).

### B. Jobs (wiederholbar, zufällige echte Adressen, Schichten mit mehreren Aufträgen)
| Job | Ablauf | Fahrzeug | Startort |
|---|---|---|---|
| Paketlieferant | Pakete im Lager laden, an Haustüren abgeben | Liefer-LKW | Paketlager |
| Taxifahrer | Fahrgast-Abholpunkt an einem Grundstück → Zieladresse, Bonus für Tempo | Stadtauto | Marktplatz |
| Müllabfuhr | Die echten Müllcontainer hinter den Geschäften der Reihe nach leeren | LKW | Paketlager |
| Mechaniker | Liegengebliebene Autos (Rauchwolke) anfahren, Reparieren halten | Stadtauto | Marktplatz |
| Feuerwehr | Brand an einem Haus (Rauch/Flammen-Effekt) – hinfahren, Löschen halten, schneller = mehr | Fahrzeug nach Wahl | Brückenkopf |
| Bauarbeiter | Baumaterial im Containerterminal laden, zur Baustelle in der Stadt fahren, abladen | Liefer-LKW | Containerterminal |

Passende Fahrzeuge aus dem bereits genutzten Kenney Car Kit (Taxi, Müllwagen, Feuerwehr) zeige ich **vorher im Viewer**;
bis zur Freigabe laufen die Jobs mit den vorhandenen Fahrzeugen.

### C. Missionen
- **Hauptmissionen** „Isos großer Geburtstag“: eine Kette über alle drei Inseln (Einladungen verteilen, Kuchen vom Strand holen,
  Deko vom Hafen, Heli-Rundflug, Feier am Marktplatz). Jede schaltet die nächste frei.
- **Nebenmissionen**: kleine Aufträge an bekannten Orten (Fischereihafen, Zeltplatz, Palmenbucht, Containerterminal …).
- **Herausforderungen**: Zeitfahrten durch Ringe (Stadt, Strand), Bootsrennen um Bojen, Heli-Präzisionslandungen
  (Hafen, Träger), Gipfelstürme zu Fuß.

### D. Geheimnisse
- 30 versteckte **Goldsterne** an kniffligen Stellen der bestehenden Welt (Aussichtshügel, unter der Brücke, auf dem Träger,
  hinter Lagerhallen, am Ende von Stegen, auf Dächern erreichbarer Gebäude …), zählen im Missionsbuch.
- **Geheime Orte**: Entdeckungen (Gipfel, Bucht, Träger-Brücke …) geben beim ersten Besuch Belohnung und Erfolg.

### E. Freischaltungen
- Alle Fahrzeuge bleiben wie bisher frei nutzbar (nichts wird nachträglich gesperrt).
- Schatzkarten: zeigen nach Erfolgen die ungefähre Lage noch nicht gefundener Goldsterne auf der Minikarte.
- Lackierungen für das Stadtauto (Farbvarianten), Hupen-Töne, Titel im Missionsbuch.
- Kosmetik für Iso folgt erst nach dem Rigging.

## 4. Test pro Abschnitt
Automatisch im Browser (Playwright): Aufgabe starten, Ziele per Teleport/Fahrt erreichen, Belohnung und Spielstand prüfen,
bestehende Tests (Fahrzeuge, Brücke, Träger) laufen weiter. Zu jedem Abschnitt eine kurze Anleitung „So testest du es im Spiel“.
