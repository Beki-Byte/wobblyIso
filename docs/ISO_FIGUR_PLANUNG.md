# Iso – Planung der Hauptfigur (Entwurf zur Abstimmung)

Grundlage sind ausschließlich deine Konzeptbilder („Iso Island“, „WobblyIso“). Es kommen **keine** zusätzlichen
Merkmale dazu: keine Tierohren, keine Kopfhörer, kein Spielzeugschlüssel, keine Nase, keine Haare.
Kleidung aus den Konzeptbildern (roter Pulli, Rucksack, Kochmütze, Mütze) gehört zur späteren Charakter-Anpassung
und ist **nicht** Teil des Grundmodells.

## 1. Silhouette
- Ein weicher, runder Gesamtumriss: großer Kopf, kurzer runder Körper, kurze stämmige Arme und Beine.
- Kopf und Körper gehen fast ohne Hals ineinander über (wie im Konzept), der Kopf ist klar als eigene Kugel lesbar.
- Von hinten und von der Seite sofort erkennbar, auch klein auf dem Handy-Bildschirm.

## 2. Körperform und Proportionen
Gesamthöhe **1,56 m** – genau die bestehende Spielerkapsel (Radius 0,36 m), damit Physik und Kamera unverändert bleiben.

| Teil | Form | Maß (ca.) | Anteil |
|---|---|---|---|
| Kopf | leicht abgeflachte Kugel | Ø 0,66 m, Höhe 0,62 m | ≈ 40 % der Höhe |
| Körper | runde Bohnenform, unten breiter | 0,58 breit × 0,46 tief × 0,50 hoch | ≈ 32 % |
| Beine | kurze, dicke Zylinder mit runden Enden | 0,40 lang, Ø 0,17 | ≈ 26 % |
| Füße | rundliche Ovale, keine Zehen | 0,20 × 0,26 | |
| Arme | kurze runde Würste, reichen bis zur Hüfte | 0,42 lang, Ø 0,13 | |
| Hände | Fäustlinge ohne Finger (wie im Konzept) | Ø 0,15 | |

Breiteste Stelle ≤ 0,72 m (Kapselbreite), damit nichts durch Wände ragt.

## 3. Gesicht
- **Augen:** zwei senkrecht-ovale, glänzend schwarze Punkte, weit auseinander, etwas unter der Kopfmitte, je ein kleiner weißer Lichtpunkt.
- **Mund:** ein schlichtes, schmales Lächeln (dunkle Linie), mittig unter den Augen.
- Kein Nase, keine Augenbrauen, keine Ohren.
- Umsetzung als kleine Textur auf dem Kopf (keine extra Geometrie) → später austauschbare Gesichtsausdrücke ohne neues Modell.

## 4. Materialien
- **Haut:** sattes Sonnengelb (Vorschlag `#FFC21A`, im Spiel gegen das Licht abgestimmt), leicht glänzend
  (Rauheit ≈ 0,4, kein Metall) – passend zum „weich, leicht glänzend“-Stil der Welt.
- **Gesicht:** Augen tiefschwarz und glänzender (Rauheit ≈ 0,2), weißer Lichtpunkt.
- Insgesamt **1 Material + 1 kleine Gesichtstextur (256 px)** → 1–2 Zeichenaufrufe.

## 5. Technik (Handy-tauglich)
- Weiche Form mit Unterteilungsflächen, exportiert mit **ca. 3 000–5 000 Dreiecken**, GLB **< 300 KB**.
- Skelett mit ~15 Knochen: Becken, Wirbelsäule, Kopf, je Arm Ober-/Unterarm/Hand, je Bein Ober-/Unterschenkel/Fuß.
- Animationen (nur Optik): Stehen (leichtes Atmen), Gehen, Laufen, Springen, Fallen, Sitzen (im Fahrzeug).
- „Wackelig“: weiches Nachschwingen von Kopf und Armen über den Code beim Abspielen (kein neues Gameplay-System,
  nur Darstellung) – Physik und Touchsteuerung bleiben unverändert.
- Schlüssel im Manifest: `character.iso` (bereits als Platzhalter vorgesehen).

## 6. Herstellungsweg (Vorschlag)
**Empfehlung: Modell selbst in Blender bauen** (Blender ist in der Umgebung verfügbar).
Die Figur besteht aus wenigen, weichen Grundformen – genau dafür eignet sich ein sauber modelliertes,
eigenes Modell; Topologie, Größe und Dateigewicht bleiben voll kontrollierbar und es gibt keine Lizenzfragen.

Alternativen: 3D-Generator aus den Konzeptbildern (meist schwere, unsaubere Geometrie, die nachbearbeitet werden muss)
oder Auftrag an einen 3D-Künstler.

## 7. Ablauf mit Freigaben
1. **Silhouetten-Rohform** (graue Formen) von vorn, seitlich, hinten, ¾ neben der Spielwelt → deine Freigabe
2. Gesicht und Farbe → Freigabe
3. Skelett und Animationen → Freigabe (kurze Bilderfolgen)
4. Einbau statt der Kapsel, Screenshots aus Spieler- und Vogelperspektive

## Hinweis Stilabgrenzung
Weiche, runde Spielfiguren sind ein verbreitetes Genre. Wir halten uns an deine eigenen Konzeptbilder
und übernehmen keine Proportionen, Gesichter oder Details aus anderen Spielen.
