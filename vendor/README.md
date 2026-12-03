# vendor

Fremdcode, fest gepinnt und nicht verändert.

- `ical-1.5.0.min.js`: ical.js 1.5.0 (ES5, Skript, setzt `window.ICAL`), Lizenz MPL-2.0 in `ICAL-LICENSE`.
  Quelle: npm-Paket `ical.js@1.5.0`, Datei `build/ical.min.js` (nur der Kopfkommentar und die Source-Map-Zeile wurden ersetzt bzw. entfernt).
- `package.json`: nur damit Node die Datei in Tests per `require` als CommonJS lädt.
