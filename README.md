# Maushaus Dashboard

Dashboard für ein altes Fire HD 10 (7. Generation, 2017), das dauerhaft Informationen anzeigt.
Das erste Modul zeigt, welcher Müll morgen rausgebracht werden muss.

- Architektur und Entscheidungen: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)
- Arbeitsregeln für Claude Code: [CLAUDE.md](CLAUDE.md)
- Layout-Prototyp und Icon-Quelle: [docs/referenz/](docs/referenz/)

Reine Web-App (HTML, CSS, JavaScript) ohne Build-Schritt, ausgeliefert über GitHub Pages.

**Status:** Im Aufbau (Schritte 1 bis 8 umgesetzt und getestet, Schritt 9 vorbereitet: Anleitung [docs/fully-kiosk-einrichtung.md](docs/fully-kiosk-einrichtung.md) und Checkliste [docs/dauertest.md](docs/dauertest.md). Einrichtung am Tablet, Lizenzprüfung und Dauertest stehen noch aus).

Tests: `npm test` (nutzt `node --test`, braucht Node 18 oder neuer).

Oberfläche ansehen (ohne Secrets, mit Testkalender oder eigener .ics-Datei): im Projektordner `python3 -m http.server 8000` starten und `http://localhost:8000/tools/vorschau.html` öffnen.
