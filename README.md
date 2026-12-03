# Maushaus Dashboard

Dashboard für ein altes Fire HD 10 (7. Generation, 2017), das dauerhaft Informationen anzeigt.
Das erste Modul zeigt, welcher Müll morgen rausgebracht werden muss.

- Architektur und Entscheidungen: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)
- Arbeitsregeln für Claude Code: [CLAUDE.md](CLAUDE.md)
- Layout-Prototyp und Icon-Quelle: [docs/referenz/](docs/referenz/)

Reine Web-App (HTML, CSS, JavaScript) ohne Build-Schritt, ausgeliefert über GitHub Pages.

**Status:** Im Aufbau (Schritte 1 bis 3 abgeschlossen, weiter mit Schritt 4: Kalender abrufen und parsen).

Tests: `npm test` (nutzt `node --test`, braucht Node 18 oder neuer).
