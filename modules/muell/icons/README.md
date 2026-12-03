# Tonnen-Icons

Dateiname: `<muellart>-tonne-<state>.svg`, Müllarten: `gelbe`, `restmuell`, `biomuell`, `papiermuell`. ViewBox 200 x 240.

| State | Bedingung |
|---|---|
| inactive | keine Abholung heute oder morgen |
| tomorrow | Abholung morgen |
| warning-evening | Abholung morgen, es ist nach 20 Uhr, noch nicht rausgestellt |
| warning-morning | Abholung heute, es ist vor 12 Uhr, noch nicht rausgestellt |
| done | rausgestellt (per Klick markiert) |
| missed | Abholung heute, nach 12 Uhr, nicht rausgestellt |

Farben: CSS-Variablen `--bin`, `--bin-dark`, `--bag` (Standardwerte pro Datei fest eingetragen). Bei Inline-Einbindung überschreibbar, per `<img>` nicht.
`_alternative-3d/` enthält die verworfene 3D-Variante (nur gelb).
