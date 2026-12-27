# Maushaus Dashboard: Architekturentscheidungen

Basisdokument für die Umsetzung mit Claude Code. Stand: 3. Dezember 2026.

## Plattform und Module (Maushaus Dashboard)

Das Dashboard besteht aus einem schlanken Kern und Modulen, die jeweils eine Anzeige kapseln. Die Müllanzeige ist das erste Modul, das Wetter das zweite, Fotos (vorerst deaktiviert) das dritte. Weitere Module sind absehbar, aber noch nicht gebaut: Smart Home und Sensorwerte oder eine Uhr.

### Entscheidungen

| Thema | Entscheidung |
| --- | --- |
| Name | Maushaus Dashboard, Repository `maushaus-dashboard` |
| Aufbau | Schlanker Kern plus Module in festen Ordnern. Kein Plugin-System, kein dynamisches Nachladen. |
| Bildschirm | Raster: mehrere Module sind gleichzeitig sichtbar |
| Auslieferung | Zuerst ohne Build: ES-Module direkt von GitHub Pages. Der Gerätetest aus Abschnitt 13 hat in Fully Kiosk 1.59.2 bestanden, vorerst ist kein Build nötig. Zeigt sich später ein Problem auf dem Gerät, kommt ein Build dazu (esbuild, Ziel ES2017). |
| Backend | Ein gemeinsamer Cloudflare Worker für alle Module (Abschnitt 14) |
| Absehbare Module | Müll (erstes), Wetter, Fotos, Smart Home und Sensorwerte, Uhr |

### Repository

```text
maushaus-dashboard/
  index.html
  app/                    Kern
    main.js               Start, Raster, Zeitgeber
    layout.js             Raster und Kopfzeile
    store.js              StatusStore: lokaler Speicher, optionaler Sync-Hook
    overlay.js            Overlay: Antippen und Pause
    sync.js               Verbindung zum Worker: ausstehende Änderungen, Abruf
    abgleich.js           Konfliktregel und Zusammenführen (reine Funktionen)
    token.js              Token pro Gerät aus dem Link übernehmen
    api.js                Aufrufe an den Worker mit Token
    config.js             Modulliste, Raster, Worker-Adresse (der Token liegt im localStorage)
  modules/
    muell/                Modul Müll
      module.js           Modul-Vertrag
      config.js           Müllarten, Terminnamen, Schwellen 12 und 20 Uhr
      state.js            Zustandslogik (reine Funktion)
      calendar.js         Abruf, Parsen, Cache
      ui.js               Rendern
      icons/              24 SVG-Icons
    wetter/               Modul Wetter
      module.js           Modul-Vertrag, Laden, Cache, Zeichnen
      config.js           Abschnittszeiten, 20-Uhr-Wechsel, Symbole
      prognose.js         Tagesabschnitte, Glätte, Cache-Prüfung, Stand-Zeile (reine Funktionen)
      wetter.css          Stil, blendet sich auf dem Handy aus
      icons/              12 SVG-Icons
    fotos/                Modul Fotos (vorerst deaktiviert)
      module.js           Modul-Vertrag, zeigt ein Bild
      fotos.css           Stil (nicht in index.html eingebunden)
  worker/
    wrangler.toml
    src/index.js          Routen, Token, CORS
    src/modules/muell.js  Prüfregeln für die Müll-Einträge
  docs/                   dieses Dokument
```

### Kern

- **Seitengerüst:** Kopfzeile mit Wochentag, Datum und Uhrzeit (Abschnitt 10), darunter das Raster der Module. Die Kopfzeile bleibt in Version 1 im Kern. Ein späteres Uhr-Modul könnte sie ersetzen oder ergänzen.
- **Zeitgeber:** Ein Takt pro Minute ruft bei jedem Modul `onTick(now)` auf, dazu kommt ein Signal beim Tageswechsel. Module starten keine eigenen Dauer-Timer für Anzeigezeiten.
- **Daten:** Der Kern ruft `load()` jedes Moduls in dessen Takt auf und reicht das Ergebnis an `render()` weiter.
- **Speicher:** Das `StatusStore`-Objekt ist allgemein: `read()`, `write(pfad, wert)` und `onChange(callback)`, jeweils auf den Namensraum des Moduls beschränkt. Lokal liegt es im `localStorage` unter `maushaus:<modul>`, die Synchronisierung läuft über den Worker (Abschnitt 14).
- **Fehlerisolation:** Jeder Aufruf eines Moduls läuft in `try/catch`. Wirft ein Modul einen Fehler, zeigt nur seine Fläche eine ruhige Fehlermeldung mit dem letzten Stand. Alle anderen Module laufen weiter.
- **Stand und Fehler:** Die Stand-Zeile aus Abschnitt 13 zeigt der Kern je Modul am unteren Rand von dessen Fläche.

### Modul-Vertrag

Jedes Modul exportiert ein Objekt in `modules/<modul>/module.js`:

```js
export default {
  id: 'muell',
  name: 'Müll',
  refreshMinutes: 60,               // Takt für load()
  minSize: { w: 1200, h: 480 },     // kleinste sinnvolle Fläche in Pixeln
  async load(ctx) {},               // Daten holen, bei Fehler aus dem Cache
  render(el, data, ctx) {},         // in das Element el zeichnen
  onTick(now, ctx) {},              // optional: Zeitabhängiges neu bewerten
  syncPfade: ['done/gelb'],         // optional: Pfade im StatusStore, die der Kern mit dem Worker abgleicht
  istRuhig(data, ctx) {},           // optional: true = nichts zu melden, ein Overlay darf die Fläche decken
};
```

- `ctx.store` ist der `StatusStore` des Moduls, `ctx.api(pfad, optionen)` ruft den Worker mit Token auf, `ctx.now()` liefert die Zeit in Europe/Berlin (damit Tests die Zeit setzen können) und `ctx.config` die Modulkonfiguration. `ctx.sync()` ist eine reine Leseauskunft für die Stand-Zeile (`{ aktiv, letzteAm, gestartetAm, ausstehend }`). Erweiterung aus Schritt 8, freigegeben am 3. Dezember 2026: `syncPfade` am Modul und `ctx.sync()`. Nur Pfade aus `syncPfade` gehen zum Worker, alles andere (z. B. der Kalender-Cache) bleibt lokal. Eine Kalenderquelle nennt das Modul über `ctx.config.icsQuelle` (z. B. `muell-ics`) und lädt sie mit `ctx.api('/api/proxy/<quelle>')`.
- Erweiterung für das Fotomodul, freigegeben am 4. Dezember 2026 (das Fotomodul ist seit dem 8. Dezember 2026 deaktiviert, der Mechanismus bleibt im Kern): `istRuhig` am Modul und `ueber: '<modulId>'` statt `position` im Konfigurationseintrag (Abschnitt „Modul Fotos“).
- Ein Modul kennt weder andere Module noch das Raster. Es bekommt ein Element und zeichnet hinein.
- Der Vertrag wird am Müll-Modul geschnitten und erst erweitert, wenn ein zweites Modul etwas braucht. Es gibt keine Module auf Vorrat.
- `minSize` und die Zahlen im Beispiel sind ein Vorschlag, der am Prototyp zu prüfen ist.

### Raster

- Vorschlag: 12 Spalten × 6 Zeilen unter der Kopfzeile. Die Aufteilung steht in `app/config.js`, je Modul mit Spalte, Zeile, Breite und Höhe in Zellen.
- Aufteilung (Entscheidung vom 3. Dezember 2026, Layout-Experiment): Müll belegt die linke Hälfte (Spalten 1 bis 6, alle 6 Zeilen) mit 2 × 2 Kacheln, das Wetter-Modul die rechte Hälfte (Spalten 7 bis 12). Der Prototyp zeigte noch Müll über die ganze Fläche. Ändert sich die Aufteilung, ändert sich nur die Konfiguration. Das Modul erfährt sein Aussehen über `config.spalten: 2` (2 × 2 statt vier in einer Reihe) und weiß nichts vom Raster.
- `minSize` des Müll-Moduls (Beispiel 1200 × 480) gilt für die Reihe über die ganze Breite. Die halbe Breite (rund 600 × 590 Pixel) ist kleiner, dort steht das 2 × 2-Layout. Die Mindestgröße für 2 × 2 ist noch nicht festgelegt, siehe Abschnitt 15.
- Größen: Der Kern setzt an jede Modulfläche die CSS-Variable `--u` mit 1 % der Flächenbreite. Module geben Größen als `calc(var(--u) * N)` an statt in `vw`. Bei voller Breite ist `--u` gleich 1 vw, deshalb gelten die `vw`-Werte aus Abschnitt 10 und dem Prototyp unverändert als `--u`-Werte.
- Rahmen (Entscheidung vom 4. Dezember 2026): Ab 800 Pixel Breite zeichnet der Kern um jede Modulfläche einen Rahmen, innerhalb der Fläche, `overflow: hidden` bleibt. Ein Modul kann eine Überschrift mittig auf die obere Linie setzen (Mitte bei `-var(--rahmen-innen)` über dem Modulinhalt), sie braucht so keine eigene Zeile und die Kacheln aller Module beginnen auf gleicher Höhe. Das Wetter nutzt das („Wetter heute“ bzw. „Wetter morgen“), Müll hat keine Überschrift. Die Handy-Ansicht hat keinen Rahmen.
- Handy (unter 800 Pixel Breite): Der Kern stapelt die Flächen untereinander in der Reihenfolge der Konfiguration. Module lassen sich dort in der Konfiguration ausblenden. Die Darstellung des Müll-Moduls auf dem Handy steht in Abschnitt 14.

### Gemeinsamer Worker

- Ein Worker für alle Module. Routen, Token und CORS stehen in Abschnitt 14.
- Synchronisierte Werte liegen im KV-Speicher unter `<modul>:<pfad>`, zum Beispiel `muell:done/gelb`.
- Ein Modul mit synchronisierten Werten bringt seine Prüfregeln in `worker/src/modules/<modul>.js` mit (erlaubte Pfade, Form der Werte). Ein Modul ohne synchronisierte Daten braucht dort nichts.
- Externe Quellen sind im Worker unter Namen konfiguriert. Die App sendet nie eine URL.

### Absehbare Module

| Modul | Datenquelle | Was die Architektur dafür braucht |
| --- | --- | --- |
| Müll | Kalender als .ics-Datei | Benannte Quelle `muell-ics` (URL geheim, Abschnitt 5), Status im Worker (Abschnitt 14) |
| Wetter | Open-Meteo (Abschnitt „Modul Wetter“) | Benannte Quelle `wetter` im Worker (die Koordinaten sind privat) |
| Smart Home und Sensorwerte | Geräte im Heimnetz, noch offen | Ein Heimserver meldet die Werte per `PUT /api/<modul>/<pfad>` an den Worker, das Modul liest sie dort |
| Fotos (Abschnitt „Modul Fotos“) | Vorerst deaktiviert, private Fotos noch offen | Overlay über dem Müll, vom Kern gesteuert; private Fotos nie aus dem Repository |
| Uhr oder Ähnliches | Gerät selbst, noch offen | Reine Anzeige ohne Worker |

- Smart Home: Eine HTTPS-Seite darf keine unverschlüsselten Adressen im Heimnetz abrufen (Mixed Content). Deshalb gehen die Werte über den Worker.
- Der KV-Speicher erlaubt im Gratis-Tarif nur 1.000 Schreibzugriffe pro Tag. Ein Wert pro Minute wäre allein schon zu viel, Sensorwerte müssen also seltener oder gebündelt geschrieben werden.

## Modul Wetter

Entschieden am 4. Dezember 2026. Zweck: auf einen Blick wissen, wie man sich heute anziehen muss. Das Modul zeigt nur Werte, es gibt keine Kleidungsempfehlung.

- **Quelle:** [Open-Meteo](https://open-meteo.com/), kostenlos für nicht-kommerzielle Nutzung, ohne Schlüssel. Daten unter CC BY 4.0, die Stand-Zeile nennt „Open-Meteo.com“. Keine fertigen Widgets (fremdes Layout, fremdes Skript neben dem Sync-Token).
- **Abruf:** Immer über `GET /api/proxy/wetter`. Die komplette Abruf-Adresse mit den Koordinaten liegt als Worker-Secret `SRC_WETTER` und steht nie im Repository. Ohne Token gibt es kein Wetter. Form der Adresse: `https://api.open-meteo.com/v1/forecast?latitude=<Breite>&longitude=<Länge>&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,is_day&timezone=Europe%2FBerlin&forecast_days=2`
- **Tagesabschnitte:** Morgens (6 bis 10 Uhr), Mittags (11 bis 15 Uhr), Abends (17 bis 21 Uhr), jeweils die Stundenwerte einschließlich der genannten Stunden.

| Wert | Morgens und Abends | Mittags |
| --- | --- | --- |
| Gefühlte Temperatur (groß) | niedrigster Wert | höchster Wert |
| Gemessene Temperatur (klein) | Wert derselben Stunde | Wert derselben Stunde |
| Regenrisiko | höchster Wert | höchster Wert |
| Icon | auffälligstes Wetter im Abschnitt | ebenso |

- **Icons:** Zwölf eigene SVGs im Stil der Tonnen: `sonne`, `mond`, `wolkig`, `wolkig-nacht`, `bedeckt`, `nebel`, `niesel`, `regen-leicht`, `regen`, `regen-stark`, `schnee`, `gewitter`. Rangfolge für „auffälligstes Wetter“: Gewitter, Schnee, starker Regen, Regen, leichter Regen, Niesel, Nebel, bedeckt, wolkig, klar. Mond-Varianten gelten, wenn die Stunde in der Nacht liegt (`is_day`). Zuordnung der WMO-Codes: Niesel 51 bis 57, leichter Regen 61 und 80, Regen 63, 66 und 81, starker Regen 65, 67 und 82. Das Icon folgt immer dem Code, auch wenn das Regenrisiko 0 % beträgt (es bezieht sich auf mindestens 0,1 mm je Stunde).
- **Glätte-Hinweis:** Ein zusätzliches Element (Warndreieck mit Wort) unter dem betroffenen Tagesabschnitt, kein eigenes Icon. **„Blitzeis“** (rot, #DC2626) bei gefrierendem Niesel oder Regen (Codes 56, 57, 66, 67), direkt aus der Vorhersage. **„Glätte möglich“** (gelb, #F59E0B) nach eigener Faustregel: Schnee (71 bis 77, 85, 86), Reifnebel (48) oder Niederschlag bei höchstens 0 °C. Blitzeis geht vor. Grenzen: Überfrierende Nässe und Stunden außerhalb der Abschnitte werden nicht erkannt, kein Hinweis heißt also nicht, dass es nicht glatt ist. Amtliche DWD-Warnungen werden erst erwogen, wenn die Faustregel oft danebenliegt.
- **Zeitraum:** Bis 20 Uhr der heutige Tag, ab 20 Uhr der Folgetag, deutlich mit „Morgen“ beschriftet. Vergangene Abschnitte des heutigen Tages werden abgedunkelt.
- **Fehlerfälle:** Ohne Netz gilt der Cache, aber nur, wenn er den angezeigten Tag enthält, sonst „Keine Daten“. Fehlende Einzelwerte werden als Strich gezeigt, nie als 0.
- **Handy:** Das Modul bleibt dort ausgeblendet.
- **Umsetzung:** `modules/wetter/` mit `ctx.config.quelle: 'wetter'`, Cache im Store unter `prognose` (wird nicht synchronisiert). Das Modul lädt stündlich und zeichnet jede Minute neu. Die Stand-Zeile wird nach 3 Stunden ohne Laden auffällig. Vorschau mit erfundenen Daten: `tools/vorschau-wetter.html`. Auf dem Tablet mit echten Daten geprüft (Rückmeldung des Nutzers am 4. Dezember 2026), Glätte-Hinweise dort noch nicht beobachtet.
- **Einrichtung (selbst zu erledigen):** Im Ordner `worker/` `npx wrangler@3.114.17 secret put SRC_WETTER` ausführen (Wrangler ist nicht fest installiert) und die Abruf-Adresse mit den eigenen Koordinaten eingeben (nur im Terminal, nie in eine Datei im Repository).
- **Bekanntes Risiko (ungeprüft):** Open-Meteo begrenzt Abrufe pro IP-Adresse, Worker teilen sich ihre Adressen. Treten oft Ablehnungen auf, wird über Direktabruf oder Bright Sky neu entschieden.

## Modul Fotos (vorerst deaktiviert)

Entschieden und gebaut am 4. Dezember 2026, am 8. Dezember 2026 deaktiviert. Der Eintrag in `app/config.js` und die Einbindung von `fotos.css` in `index.html` sind auskommentiert bzw. entfernt, der Ordner `modules/fotos/` bleibt für später (private Fotos, Quelle noch offen; private Fotos gehören nie ins Repository).

- **Mechanismus im Kern bleibt:** `ueber: '<modulId>'` im Konfigurationseintrag legt ein Modul als Overlay (eine Fläche über einer anderen) über ein Zielmodul. Der Kern (`app/runtime.js`, `app/overlay.js`) zeigt es nur, wenn das Zielmodul `istRuhig(data, ctx)` meldet. Die Module kennen sich nicht, ein Nachrichtensystem zwischen Modulen gibt es nicht.
- **Maus-Bild:** Die Maus „Heute kein Müll“ war das erste Bild dieses Moduls. Sie gehört seit dem 8. Dezember 2026 fest zum Müllmodul (Abschnitt „Mäuse im Müllmodul“ unten).

## Mäuse im Müllmodul

Entschieden und gebaut am 8. Dezember 2026. Zwei Mäuse überdecken die Kacheln, wenn es nichts zu tun gibt. Sie sind Teil des Müllmoduls (`modules/muell/maus.js`, `muell.css`, Bilder unter `modules/muell/icons/`), nicht des Kerns.

| Lage | Bedingung | Bild |
| --- | --- | --- |
| `ruhig` | Alle vier Kacheln inactive | `maus-ruhig.svg`: lächelnde Maus, „Heute kein Müll“ |
| `erledigt` | Mindestens eine Kachel done, alle übrigen inactive | `maus-erledigt.svg`: Maus mit orangener Warnweste, Daumen hoch, „Müll erledigt“ |
| `aktiv` | alles andere | keine Maus, die Kacheln sind sichtbar |

- **Im Zweifel keine Maus:** Ohne Daten, bei „Kalender endet“ oder wenn der Kalenderstand älter als 24 Stunden ist, gilt `aktiv`. Auch eine verpasste Tonne (missed), eine offene Tonne (tomorrow, warning-evening, warning-morning) oder Kalenderlücken verhindern `erledigt`. Berechnet wird die Lage in `mausLage()` (`status.js`, reine Funktion).
- **Antippen** blendet die Maus für 20 Sekunden aus (`config.pauseSekunden`), danach kommt sie zurück, solange die Lage gleich bleibt. Der Tipp erreicht die Kachel darunter nicht.
- **Wartezeit bei `erledigt`:** Wechselt die Lage im laufenden Betrieb auf `erledigt` (letzte offene Tonne erledigt, auch durch einen Haken vom Handy), erscheint die Maus erst nach 20 Sekunden. Ist schon beim ersten Zeichnen alles erledigt (Neuladen der Seite), erscheint sie sofort. Wird eine Tonne wieder zurückgesetzt, verschwindet die Maus sofort, beim erneuten Erledigen läuft die Wartezeit von vorn. `ruhig` erscheint ohne Wartezeit.
- **Zurücksetzen:** Solange die Maus oben liegt, erreicht man die Tonnen erst nach einem Tipp.
- **Verdeckt** wird die Müllfläche samt Stand-Zeile, das Wetter bleibt sichtbar. Auf dem Handy (unter 800 Pixel Breite) gibt es keine Maus.
- **Umsetzung:** `maus.js` (Zustandsautomat ohne DOM, Zeitgeber von außen, mit Node getestet), `module.js` (Schicht über den Kacheln, Anzeige und `window.setTimeout`). Vorschau mit erfundenen Terminen: `tools/vorschau-maus.html`.
- **Gerätetest:** Das neue Bild „Müll erledigt“ und die Wartezeit sind auf dem Tablet noch nicht geprüft.

### Abnahmekriterien für den Kern

- Das Müll-Modul spricht nur über den Modul-Vertrag mit dem Rest. Direkte Zugriffe auf `localStorage`, die Worker-Adresse oder das Raster gibt es dort nicht.
- Ein Testmodul, das nur einen festen Text zeigt, lässt sich allein über die Konfiguration einbinden und erscheint im Raster.
- Wirft ein Modul einen Fehler, zeigt nur seine Fläche eine Fehlermeldung. Die anderen laufen weiter.
- Die App startet ohne Build auf dem Fire HD 10 (7. Generation). Der Selbsttest in Fully Kiosk 1.59.2 hat das am 3. Dezember 2026 bestätigt. Sollte sich später etwas ändern, wird die Entscheidung für den Build im Dokument festgehalten.

## 1. Ziel

Ein altes Fire-Tablet zeigt dauerhaft an, **welcher Müll morgen rausgebracht werden muss**. Die Anzeige soll auf einen Blick lesbar sein, ohne Bedienung auskommen und sich selbst aktuell halten. Funktionsumfang und Design werden in einem späteren Schritt festgelegt; dieses Dokument legt nur die Architektur fest.

Das Dashboard heißt **Maushaus Dashboard** und ist von Anfang an modular aufgebaut, damit später weitere Anzeigen dazukommen können. Die Müllanzeige ist das erste Modul. Der Abschnitt „Plattform und Module“ beschreibt den gemeinsamen Kern, die Abschnitte 5 und 8 bis 14 das Modul Müll.

## 2. Entscheidungen im Überblick

| Thema | Entscheidung |
| --- | --- |
| Zielgerät | Fire HD 10 (7. Generation, 2017), Fire OS 5.7.1.0 (Android 5.1) |
| Plattform | Reine Web-App (HTML, CSS, JavaScript), keine native App |
| Anzeige auf dem Tablet | Fully Kiosk Browser (Sideload) im Kiosk-Modus |
| Hosting | GitHub Pages (statisch, HTTPS) |
| Kalenderdaten | Option A: .ics-URL wird live im Browser abgerufen und geparst |
| Datenbank / Backend | Cloudflare Worker mit KV-Speicher für den Status „rausgestellt“ und optional den Kalender-Proxy (Abschnitt 14) |
| Energiesparen | Zeitplan und Bewegungserkennung über die Frontkamera, beides in Fully Kiosk |

## 3. Zielgerät und technische Leitplanken

Das Fire HD 10 der 7. Generation (2017) hat ein 10,1-Zoll-Display mit **1920 × 1200 Pixeln** (16:10, Querformat), 2 GB RAM und läuft mit Fire OS 5.7.1.0 (Android-5.1-Basis). Für dieses Gerät gibt es keine Updates mehr. Im Gerätetest meldete Fully Kiosk einen Viewport von **1280 × 800 CSS-Pixeln** (gleiches Seitenverhältnis, die Pixeldichte rechnet um). Maßgeblich für das Layout sind deshalb relative Einheiten und diese 16:10-Fläche, nicht feste Pixel. Daraus folgen diese Vorgaben:

- **Feste Zielfläche:** Layout für 16:10 im Querformat auslegen (Viewport 1280 × 800 CSS-Pixel auf dem Gerät, 1920 × 1200 physische Pixel), mit relativen Einheiten (`vw`, `vh`, `rem`), damit es auch bei abweichender Browser-Viewport-Größe sauber skaliert. Das Hochformat gibt es nur in der Handy-Ansicht (Abschnitt 14).
- **Konservatives JavaScript:** Die WebView des Geräts ist ein älteres Chromium. Deshalb ohne Build-Schritt arbeiten oder auf ein altes Ziel transpilieren (ES2017 reicht). Keine experimentellen CSS- oder JS-Features, keine Abhängigkeit von neuen APIs.
- **Schlank und leicht:** Wenige Abhängigkeiten, keine großen Frameworks, keine schweren Animationen. Das Gerät hat wenig Arbeitsspeicher und soll monatelang durchlaufen.
- **Lesbarkeit aus der Entfernung:** Sehr große Schrift, hoher Kontrast, klare Farben pro Müllart. Das Display ist ein LCD, Einbrennen ist kein Thema.
- **Kein Pflegeaufwand im Betrieb:** Die Seite lädt sich selbst neu und überlebt Netzwerkausfälle (siehe Abschnitt 5).

## 4. Auslieferung aufs Tablet

### Fully Kiosk Browser

- Installation per Sideloading ("Apps aus unbekannten Quellen" erlauben). Auf Fire OS 5 (Android 5.1) ist **Version 1.59.2** die letzte installierbare, neuere Versionen scheitern mit „Problem beim Parsen des Pakets“. Fully ist nicht im Amazon Appstore. Die Plus-Lizenz lässt sich auf Android 5 laut Hersteller nicht mehr neu aktivieren oder deaktivieren (vor Schritt 9 klären; Prüfschritt in `docs/fully-kiosk-einrichtung.md`, Ergebnis steht noch aus). Fully Kiosk ist der Quasi-Standard für diesen Zweck. Der Kiosk-Modus ist die Basis, einzelne Funktionen (Bewegungserkennung, Zeitpläne) erfordern die kostenpflichtige Plus-Lizenz.
- Start-URL ist die GitHub-Pages-Adresse der Web-App.
- Einzustellen: Vollbild, Autostart nach Neustart, Bildschirm dauerhaft an während der aktiven Zeiten, regelmäßiges Neuladen der Seite als Rückfallebene.

### Hosting über GitHub Pages

- Das Repository enthält nur statische Dateien. Jeder Push auf den Hauptbranch veröffentlicht die neue Version, das Tablet holt sie sich beim nächsten Neuladen.
- Die Seite wird über HTTPS ausgeliefert. Deshalb muss auch die .ics-URL per HTTPS erreichbar sein (sonst blockiert der Browser den Abruf als "Mixed Content").

## 5. Kalenderdaten (Option A: Live-Abruf)

Der Grund für Option A: Der Müllkalender ändert sich bei dir häufiger als einmal im Jahr, deshalb soll die App immer den aktuellen Stand der Quelle lesen und nichts manuell nachgepflegt werden.

### Ablauf

1. Die App ruft per `fetch` die .ics-URL des Müllkalenders ab.
2. Eine Bibliothek (z. B. `ical.js`, Version fest pinnen) parst die Termine.
3. Die App filtert die Termine für **morgen** und zeigt die zugehörigen Müllarten an.
4. Die Seite aktualisiert sich regelmäßig (Vorschlag: stündlich neu abrufen, zusätzlich um Mitternacht den Tageswechsel berücksichtigen).

### Bekanntes Risiko: CORS

Damit ein Browser eine fremde Datei abrufen darf, muss der Server das per CORS-Header erlauben. Viele Abfallbetriebe und auch die geheime iCal-Adresse eines Google-Kalenders tun das nicht. Das muss als Allererstes geprüft werden, weil es die Architektur beeinflusst.

- **Fall 1: Die Quelle erlaubt CORS.** Direkter Abruf aus der App, kein weiterer Baustein nötig.
- **Fall 2: Die Quelle erlaubt kein CORS.** Dann kommt ein kleiner Proxy dazu, z. B. eine Cloudflare-Worker-Funktion, die die .ics-Datei abruft und mit CORS-Header zurückgibt. Das ist ein paar Zeilen Code und im kostenlosen Kontingent machbar. Dieser Worker ist derselbe, der auch das Abhaken von unterwegs übernimmt (Abschnitt 14). Es entsteht also kein zusätzlicher Baustein.

**Ergebnis (3. Dezember 2026): Die App lädt den Kalender immer über `GET /api/proxy/muell-ics`.** Ausschlaggebend ist, dass die Kalender-URL einen persönlichen Schlüssel enthält und nicht im öffentlichen Code stehen darf (Abschnitt 14, Sicherheit). Der CORS-Test selbst blieb unvollständig: Der erste Test lief gegen eine Fehlerseite des Anbieters (ein Kalender mit dem einzigen Eintrag „Error - registration required“, weil die ursprüngliche Webcal-Adresse eine Registrierung verlangte). Mit der richtigen iCal-Download-Adresse lehnt der Server des Anbieters Anfragen von `curl` mit 400 ab, mit und ohne `Origin`-Header, während der Worker dieselbe Adresse abrufen kann. Ein sauberer Nachweis, ob die Quelle CORS erlaubt, ist daher nicht gelungen und nicht nötig. Am deployten Worker ist der Proxy mit dem echten Kalender geprüft: Er liefert die Termine (Bezeichnungen `Gelber Sack`, `Hausmüll`, `Bioabfall`, `Papiermüll` und drei weitere, die wir ignorieren), die Quell-URL liegt nur als Worker-Secret `SRC_MUELL_ICS` vor. Der Kalender enthält Ganztagstermine ohne Wiederholungsregeln. **Nachtrag (27. Dezember 2026): Abgeschnittene Datei.** Seit der Anbieter 2027 liefert, kappt er die Datei bei 65 535 Byte (64 KiB) mitten im letzten Termin. ical.js lehnte sie deshalb komplett ab ("component began but did not end"), die App zeigte nur den Cache, und die Stand-Zeile wurde nach 24 Stunden auffällig, was die Overlays verhinderte. Gefunden mit `tools/abruf-pruefen.js` (HTTP 200, 114 `BEGIN:VEVENT`, 113 `END:VEVENT`, kein `END:VCALENDAR`). Der Kürzungspunkt liegt beim Anbieter, nicht im Worker. Entscheidung: `parseKalender` toleriert die Datei (hinter dem letzten vollständigen Termin abschneiden, `END:VCALENDAR` anhängen, Ergebnis mit `unvollstaendig` und `bis`). Die Daten bis `bis` sind vollständig, danach ist nichts bekannt (die Kachel zeigt dann "Kalender endet am TT.MM.", nie eine falsche Auskunft). Unter 30 Tagen Vorlauf (`KALENDER_MIN_VORLAUF_TAGE`) wird die Stand-Zeile auffällig und nennt "Kalender nur bis TT.MM.". Weil der Anbieter vergangene Termine entfernt, wandert das Fenster mit. Kein Filter beim Anbieter, damit sich das Dashboard um weitere Abfallarten erweitern lässt.

### Ausfallsicherheit

- Die zuletzt erfolgreich geladene Kalenderdatei wird im `localStorage` zwischengespeichert. Fällt das Netz aus, zeigt die App weiter auf Basis des Caches an.
- Ist der Abruf fehlgeschlagen und der Cache zu alt, soll die App das sichtbar, aber unaufdringlich anzeigen (z. B. kleiner Hinweis "Stand: ..."), statt eine falsche Auskunft zu geben.
- Wiederkehrende Termine (RRULE) und Ausnahmen müssen vom Parser korrekt behandelt werden. Das ist ein Prüfpunkt für die Tests.

## 6. Energiesparen

Beides wird über Fully Kiosk konfiguriert, nicht in der Web-App selbst, weil eine Webseite das Display nicht ein- oder ausschalten kann.

- **Zeitplan:** Display nur in den relevanten Stunden an: abends für die Abend-Warnung um 20:00 Uhr (z. B. 17 bis 22 Uhr) und morgens bis nach der Leerung (z. B. 5:30 bis 10:30 Uhr). Sonst sind die Warnungen nicht zu sehen. Das spart den größten Teil des Stroms und braucht keine Kamera.
- **Bewegungserkennung:** Die Frontkamera weckt das Display bei Bewegung, ein Timeout schaltet es wieder aus. Die Kamera läuft dafür dauerhaft und verbraucht selbst etwas Strom, und die Zuverlässigkeit auf dem alten Gerät ist zu testen. Daher ist der Zeitplan die Basis und die Bewegungserkennung eine optionale Ergänzung.
- **Akku:** Ein dauerhaft geladenes Tablet belastet den Akku. Eine schaltbare Steckdose mit Zeitplan kann das abmildern.

## 7. Nicht-Ziele

- Keine native Android-App und kein APK-Build.
- Keine klassische Datenbank, kein eigener Server, kein Benutzerkonto. Einzige Backend-Komponente ist der Cloudflare Worker mit KV-Speicher (Abschnitt 14).
- Keine Anbindung an die Google Calendar API (OAuth-Aufwand ohne Mehrwert für diesen Zweck).
- Keine Unterstützung weiterer Geräte außer dem Handy zum Abhaken von unterwegs (Abschnitt 14).

* Kein Plugin-System: Module sind feste Ordner im Repository, ohne dynamisches Nachladen und ohne Einstellungsmenü.

## 8. Müllarten und Icons

Es gibt vier Müllarten mit je einer Kachel, von links nach rechts in dieser Reihenfolge.

| Müllart | Dateipräfix | Tonne (`--bin`) | Schatten (`--bin-dark`) | Sack (`--bag`) |
| --- | --- | --- | --- | --- |
| Gelbe Tonne | gelbe-tonne | #F5C400 | #C99700 | #FFEE9E |
| Restmüll | restmuell-tonne | #3A3F44 | #1B1E21 | #8A9097 |
| Biomüll | biomuell-tonne | #8A5A36 | #5E3B21 | #C9A27E |
| Papiermüll | papiermuell-tonne | #2A7DE1 | #175AB0 | #A9CCF6 |

- Pro Müllart gibt es sechs SVG-Icons nach dem Muster `icons/<Dateipräfix>-<state>.svg`, zusammen 24 Dateien mit ViewBox 200 × 240. Die States stehen in Abschnitt 9.
- Stil: flach mit Konturen. Eine 3D-Variante wurde geprüft und verworfen.
- Die Farben sind CSS-Variablen mit festen Standardwerten in jeder Datei. Bei Inline-Einbindung lassen sie sich überschreiben, bei `<img>` nicht. Inaktive und verpasste Tonnen sind immer grau.
- Beim Restmüll ist der Schein hinter der Tonne bewusst hell (#C5CCD3, Deckkraft 0,5 und 0,6) statt in der Tonnenfarbe, damit die dunkle Tonne heraussticht.
- Quelle der Icons: `muelltonnen-icons.zip` aus dem Projekt, mit README. Der Prototyp `dashboard-layout.html` erzeugt dieselben Icons per JavaScript aus einer Vorlage.

## 9. Zustände der Kacheln

Jede Kachel hat genau einen von sechs Zuständen. Er ergibt sich aus dem nächsten Abholtermin der Müllart, der Uhrzeit und der Markierung „rausgestellt“.

| State | Bedingung | Darstellung |
| --- | --- | --- |
| inactive | Keine Abholung heute oder morgen | Graue, geschlossene Tonne |
| tomorrow | Abholung morgen, vor 20:00 Uhr, nicht rausgestellt | Farbige Tonne, Deckel leicht offen, gefüllt, heller Schein |
| warning-evening | Abholung morgen, ab 20:00 Uhr, nicht rausgestellt | Wie tomorrow, dazu gelbes Warndreieck (#F59E0B) |
| warning-morning | Abholung heute, vor 12:00 Uhr, nicht rausgestellt | Wie tomorrow, dazu rotes Warndreieck (#DC2626) |
| done | Abholung heute oder morgen, rausgestellt | Farbige Tonne, offen und gefüllt, ohne Schein, grüner Haken |
| missed | Abholung heute, ab 12:00 Uhr, nicht rausgestellt | Graue, geschlossene Tonne mit grauem Uhr-Badge. Antippbar: wer es nur vergessen hat zu markieren, kann noch abhaken (dann done). |

- Pro Müllart zählt der nächste Termin ab heute. Liegt er heute oder morgen, gilt die Tabelle, sonst inactive mit „in N Tagen“ (N = Tage bis zum Termin).
- „Rausgestellt“ hat Vorrang: Ist die Tonne markiert, ist der State done, egal zu welcher Uhrzeit.
- Die Schwellen 20:00 Uhr (Abend-Warnung) und 12:00 Uhr (Morgen-Warnung) stehen als Konstanten in der Konfiguration. Maßgeblich ist die Gerätezeit in der Zeitzone Europe/Berlin. Geleert wird oft erst zwischen 9 und 10 Uhr, deshalb bleibt die Morgen-Warnung bis 12:00 Uhr: Rausstellen ist bis dahin häufig noch rechtzeitig.
- Rücksetzen: done gilt bis Mitternacht nach dem Abholtermin. Ab 00:00 Uhr des Folgetags wird die Markierung verworfen, die Kachel zeigt wieder inactive (oder tomorrow, wenn der nächste Termin morgen liegt).
- Mehrere Müllarten am selben Tag werden unabhängig voneinander dargestellt.
- Grenzfälle für Tests: 19:59 und 20:00 Uhr, 11:59 und 12:00 Uhr, Mitternacht, Monats- und Jahreswechsel, Zeitumstellung.

## 10. Layout und Beschriftungen

Zielgröße ist 16:10 im Querformat (auf dem Gerät 1280 × 800 CSS-Pixel, physisch 1920 × 1200). Das Müll-Modul belegt die linke Hälfte der Fläche unter der Kopfzeile (2 × 2 Kacheln), rechts steht das Wetter-Modul (Raster-Abschnitt). Alle Maße sind relativ zur Breite der Modulfläche angegeben, als `calc(var(--u) * N)` und nicht in festen Pixeln (siehe „Plattform und Module“). Die `vw`-Angaben in diesem Abschnitt und im Prototyp lesen sich als `--u`-Werte.

- **Kopfzeile:** Links der Wochentag groß und darunter das Datum ausgeschrieben, auf Deutsch (z. B. „Donnerstag“, „3. Dezember 2026“). Rechts die Uhrzeit als HH:MM, sehr groß, ohne Sekunden.
- **Kacheln:** Vier gleich große Kacheln im 2 × 2-Raster (mit `config.spalten: 2`; ohne die Option stehen sie wie im Prototyp in einer Reihe). Weil die Fläche nur die halbe Breite hat, ist `--u` halb so groß. Im 2 × 2-Layout gelten deshalb größere Faktoren: Name 4, Status 3,6, Hinweis 2,6, Stand-Zeile 2 (als `calc(var(--u) * N)`, nur ab 800 Pixel Breite). Auf dem Gerät mit 1280 × 800 sind das etwa 24, 21,5, 15,5 und 12 Pixel. Die Schriftgrößen in der nächsten Zeile gelten für die Reihe über die ganze Breite. Aufbau von oben nach unten: Name der Müllart, Icon (füllt den freien Platz), Status (fett), Hinweiszeile (klein).
- **Schriftgrößen:** Name 2,4 vw, Status 2,2 vw, Hinweis 1,6 vw, Datum 3 vw, Uhrzeit 7 vw. Systemschrift, keine Webfonts.
- **Farbschema:** Fest dunkel (Hintergrund #16191C, Kacheln #222629, Text #ECEEEF, gedämpfter Text #A3ABB2, Linien #343A40), unabhängig von der Systemeinstellung. Entschieden am 3. Dezember 2026. Der Prototyp zeigt zusätzlich ein helles Schema, das für die App entfällt.

| State | Status | Hinweis |
| --- | --- | --- |
| inactive | in 5 Tagen (bei einem Tag: in 1 Tag) | keiner |
| tomorrow | Morgen | keiner |
| warning-evening | Morgen | Noch nicht draußen |
| warning-morning | Heute | Jetzt rausstellen |
| done | Heute oder Morgen, je nach Termin | Draußen |
| missed | Verpasst | Nächste in N Tagen |

- Rahmen: Standard dezent grau. warning-evening gelb (#F59E0B), warning-morning rot (#DC2626), done grün (#2E9E4F). Die Hinweiszeile der Warnungen ist in derselben Farbe gesetzt.
- inactive und missed erscheinen mit Deckkraft 0,8 und grauem Status.
- Der Prototyp `dashboard-layout.html` ist die verbindliche visuelle Referenz.

## 11. Interaktion und Aktualisierung

- Tippen auf eine Kachel in den States tomorrow, warning-evening, warning-morning, missed oder done schaltet zwischen „rausgestellt“ und „nicht rausgestellt“ um. inactive reagiert nicht. Bei missed gilt das seit dem 3. Dezember 2026 (Entscheidung des Nutzers): Man hat vielleicht nur vergessen zu haken. „Rausgestellt“ hat Vorrang, die Kachel zeigt dann done („Heute“, „Draußen“), und ein weiteres Tippen macht daraus wieder missed.
- Die Markierung wird zentral im Worker gespeichert (Abschnitt 14). Lokal liegt sie als Zwischenspeicher im `StatusStore` des Moduls (`localStorage` unter `maushaus:muell`, Pfad `done/<art>`, Form `{ pickup, done, updatedAt }` wie in Abschnitt 14). Sie gilt nur, solange `pickup` dem aktuellen nächsten Termin entspricht. Das setzt den Reset um Mitternacht um; abgelaufene Einträge (Abholdatum vor heute) werden beim Zeichnen gelöscht. Tippen speichert `done` immer ausdrücklich als `true` oder `false`. Der Kalender-Cache liegt im selben Store unter `kalender` als `{ termine, geladenAm }`.
- Die Uhrzeit aktualisiert sich jede Minute, und bei jedem Minutenwechsel werden die Zustände neu berechnet, damit 12:00 und 20:00 Uhr greifen. Der Kalender wird stündlich neu geladen, um Mitternacht rendert die App neu.
- Die Web-App steuert das Display nicht. Ein- und Ausschalten übernimmt Fully Kiosk (Abschnitt 6).

## 12. Hinweise zur Umsetzung mit Claude Code

- **Struktur:** Der Repository-Baum steht in „Plattform und Module“. Das Müll-Modul liegt komplett in `modules/muell/`: `config.js` (Kalenderquelle, Zuordnung Müllart zu Terminname, Farben, Schwellen 12 und 20 Uhr), `calendar.js` (Abruf, Parsen, Cache), `state.js` (reine Funktion ohne DOM-Zugriff, z. B. `stateFor(nextPickup, now, doneDate)`), `ui.js` (Rendern, Klick) und `icons/`.
- **Technik:** Zunächst kein Build-Schritt, sondern ES-Module (`<script type="module">`) im Stil von ES2017. `ical.js` mit fester Version, lokal ins Repository gelegt und nicht von einem CDN geladen. Zeigt der Gerätetest (Abschnitt 13), dass die WebView ES-Module nicht kann, kommt ein Build dazu (esbuild, Ziel ES2017, Ausgabe als eine Datei).
- **Tests:** `state.js` mit einer Tabelle der Grenzfälle aus Abschnitt 9, ausführbar mit Node ohne Browser. Ebenso die Worker-Logik (Token, CORS, Prüfregeln).
- **Referenzdateien:** `dashboard-layout.html` (Layout-Prototyp mit der kompletten Zustandslogik und Beispieldaten) und `muelltonnen-icons.zip` ins Repository legen, die Icons nach `modules/muell/icons/`.
- **Schnittstelle zum Kern:** Das Müll-Modul spricht nur über den Modul-Vertrag mit dem Rest. `localStorage`, Worker und Raster sind für das Modul tabu. Der Kern und der Worker stehen in „Plattform und Module“ und in Abschnitt 14.

Abnahmekriterien:

- Alle sechs States erscheinen mit echten Kalenderdaten richtig, besonders an den Grenzen 19:59 und 20:00 Uhr sowie 11:59 und 12:00 Uhr.
- „Rausgestellt“ übersteht ein Neuladen und wird nach Mitternacht des Abholtags verworfen.
- Bei Netzausfall zeigt die App weiter den Stand aus dem Cache an.
- Auf dem Fire HD 10 im Fully Kiosk Browser läuft die Seite flüssig im Viewport 1280 × 800, ohne Scrollen.

## 13. Kompatibilität, Sonderfälle und Fehlerzustände

Der Prototyp nutzt moderne CSS-Funktionen wie `aspect-ratio`. Die WebView des Fire HD 10 (7. Generation, Android 5.1) kann dafür zu alt sein. Deshalb wird der Prototyp vor der Entwicklung auf dem Gerät geprüft, zuerst im Silk-Browser, dann in Fully Kiosk. Ergebnis am 3. Dezember 2026: Der Selbsttest läuft in Silk und in Fully Kiosk 1.59.2 ohne Fehler, der Prototyp sieht in Silk und in Fully Kiosk richtig aus (vier Kacheln, Icons sichtbar, nichts abgeschnitten, kein Scrollen). Silk hat eine eigene Engine, Fully nutzt die System-WebView, deshalb zählt für den Prototyp das Ergebnis in Fully. Zeigt er sich dort fehlerhaft, bekommt die App Rückfallwerte (z. B. eine feste Höhe statt `aspect-ratio`) und verzichtet auf neuere Funktionen. Maßstab ist das Gerät, nicht der Desktop-Browser.

- **Stand-Anzeige:** Eine kleine Zeile am unteren Rand zeigt, wann der Kalender zuletzt erfolgreich geladen wurde (z. B. „Stand: heute 11:02“). Ist der Stand älter als 24 Stunden (Konstante in der Konfiguration), wird die Zeile auffällig. Bei frischen Daten bleibt sie unaufdringlich.
- **Kalender zu Ende:** Gibt es für eine Müllart keinen künftigen Termin mehr (typisch zum Jahreswechsel), zeigt die Kachel grau „Kalender endet am TT.MM.“ mit dem Datum des letzten Termins. Kein Fehler und kein „NaN“.
- **Keine Daten:** Gibt es weder Netz noch Cache, zeigen alle Kacheln grau „Keine Daten“, dazu die Stand-Anzeige als Fehler. Die App zeigt nie eine falsche Auskunft.
- **Ganztägige Termine:** Müllkalender-Termine sind meist ganztägig (`DTSTART;VALUE=DATE`). Sie werden als reines Datum ohne Uhrzeit und Zeitzone behandelt und nicht nach UTC umgerechnet. Sonst rutscht ein Termin auf den Vor- oder Folgetag.
- **Verschiebungen und Ausnahmen:** Verschobene Termine (z. B. Feiertage) sowie Ausnahmen und geänderte Einzeltermine in Wiederholungsregeln (`EXDATE`, `RECURRENCE-ID`) werden berücksichtigt. Da der Haken „rausgestellt“ am Abholdatum hängt, verfällt er bei einer Verschiebung von selbst.

Zusätzliche Abnahmekriterien:

- Läuft der Kalender aus, zeigt die Kachel „Kalender endet am …“ statt eines Fehlers.
- Ohne Netz und ohne Cache erscheint „Keine Daten“ statt einer falschen Anzeige.
- Ein Termin am 5. eines Monats erscheint am 4. als „Morgen“ und am 5. als „Heute“, unabhängig von Zeitzone und Zeitumstellung.

## 14. Abhaken von unterwegs (Cloudflare Worker)

Das Abhaken von unterwegs ist eine Muss-Anforderung. Dafür speichert ein Cloudflare Worker mit KV-Speicher den Status „rausgestellt“ zentral. Tablet und Handy lesen und schreiben denselben Stand, der `localStorage` dient nur noch als Zwischenspeicher. Damit gilt „kein Backend“ nur noch eingeschränkt: Der Worker ist die einzige Backend-Komponente, und er ist auch der Ort für den optionalen Kalender-Proxy aus Abschnitt 5.

### Überblick

Tablet (Fully Kiosk) und Handy öffnen dieselbe Web-App von GitHub Pages und sprechen beide mit demselben Worker. Der Worker gehört zum ganzen Maushaus Dashboard: Er hält die synchronisierten Einträge aller Module (bisher nur Müll) und reicht benannte externe Quellen weiter, zum Beispiel den Müllkalender.

&#91;embedded content: Architektur · Tablet, Handy, Worker, KV-Speicher, Kalender\]

Gestrichelt ist der optionale Kalenderabruf über den Worker. Ohne ihn lädt die App die .ics-Datei direkt.

### Endpunkte

| Endpunkt | Zweck | Antwort |
| --- | --- | --- |
| `GET /api/state` | Alle synchronisierten Einträge lesen, nach Modul gruppiert | JSON, siehe Datenmodell |
| `PUT /api/<modul>/<pfad>` | Einen Eintrag eines Moduls setzen oder zurücknehmen, z. B. `PUT /api/muell/done/gelb` | Der gespeicherte Eintrag als JSON |
| `GET /api/proxy/<quelle>` | Benannte externe Quelle weiterreichen, 15 Minuten zwischengespeichert, z. B. `muell-ics` | Inhalt der Quelle, z. B. `text/calendar` |
| `OPTIONS *` | CORS-Preflight | 204 ohne Inhalt |

- `<modul>` und `<pfad>` müssen zu einer Prüfregel in `worker/src/modules/<modul>.js` passen. Für Müll ist das Modul `muell` und der Pfad `done/gelb`, `done/rest`, `done/bio` oder `done/papier`. Alles andere lehnt der Worker mit 404 ab.
- Alle Endpunkte außer dem Preflight verlangen den Header `Authorization: Bearer <Token>` und antworten sonst mit 401.
- Der Proxy kennt nur Quellen, die im Worker unter einem Namen konfiguriert sind (Secret `SRC_<NAME>`, z. B. `SRC_MUELL_ICS` für `muell-ics`). Die App sendet nie eine URL, so wird der Proxy nicht zum offenen Proxy. Er ist nur nötig, wenn die Kalenderquelle kein CORS erlaubt oder ihre URL geheim bleiben soll (siehe Sicherheit). Dann ersetzt er den Direktabruf aus Abschnitt 5.

### Datenmodell

- KV-Namespace `MAUSHAUS_KV`. Die Schlüssel haben die Form `<modul>:<pfad>`, für Müll `muell:done/gelb`, `muell:done/rest`, `muell:done/bio` und `muell:done/papier`.
- Der Wert ist JSON. `GET /api/state` liefert alle Einträge nach Modul gruppiert, hier für den Fall, dass nur die Gelbe Tonne markiert ist:

```json
{
  "muell": {
    "done/gelb":   { "pickup": "2026-12-04", "done": true, "updatedAt": 1796306400000 },
    "done/rest":   null,
    "done/bio":    null,
    "done/papier": null
  }
}
```

- **Form des Müll-Eintrags:** `pickup` ist das Abholdatum (ISO), an dem die Markierung hängt. `done` ist `true` oder `false`. `updatedAt` setzt der Worker beim Schreiben (Millisekunden). Andere Module legen die Form ihrer Werte in ihren Prüfregeln fest, jeder Wert höchstens 1 KB.
- Die Markierung gilt nur, wenn `pickup` dem aktuellen nächsten Termin der Müllart entspricht. Das setzt den Mitternachts-Reset aus Abschnitt 9 um, ohne dass der Worker etwas löschen muss. Verschiebt sich ein Termin, verfällt die Markierung von selbst.
- Zum Aufräumen werden Einträge mit `expirationTtl` von 7 Tagen geschrieben.
- Der Client schickt `done` immer explizit als `true` oder `false`, nie „umschalten“. So heben zwei Geräte, die fast gleichzeitig tippen, einander nicht versehentlich auf.

### Verhalten der App

- **Schnittstelle:** Die Module nutzen nur das `StatusStore`-Objekt des Kerns (siehe „Plattform und Module“) mit `read()`, `write(pfad, wert)` und `onChange(callback)`. Dahinter arbeiten der `localStorage` (Schlüssel `maushaus:<modul>`) und die Synchronisierung mit dem Worker.
- **Tippen:** Der Zustand ändert sich sofort lokal, danach folgt der `PUT`. Schlägt er fehl (Handy ohne Netz), bleibt die Änderung sichtbar und gilt als ausstehend. Die App wiederholt sie beim nächsten Abruf und beim Ereignis `online`.
- **Abruf:** Der Kern lädt `GET /api/state` für alle Module gemeinsam. Das Tablet tut das jede Minute (`cache: 'no-store'`). Das Handy lädt beim Öffnen, beim Zurückkehren in den Vordergrund (`visibilitychange`) und jede Minute, solange die Seite sichtbar ist.
- **Zusammenführen:** Ein ausstehender lokaler Eintrag gewinnt immer. Bestätigte Einträge werden pro Pfad nach `updatedAt` des Workers verglichen. Eine veraltete Serverantwort darf einen neueren Stand nicht überschreiben, weil KV verzögert konsistent ist.
- **Stand-Zeile:** Die Zeile aus Abschnitt 13 zeigt zusätzlich die letzte erfolgreiche Synchronisierung. Sie wird auffällig, wenn diese länger als 10 Minuten zurückliegt.
- **Ohne Token oder bei 401:** Die App läuft rein lokal weiter und zeigt in der Stand-Zeile „Synchronisierung aus“.

### Handy-Ansicht

- Dieselbe Web-App unter derselben Adresse. Maßgeblich ist die Breite, nicht die Gerätekennung: Unter 800 Pixel Breite (Hochformat) schaltet das Layout um.
- Auch das Tablet zeigt jetzt 2 × 2 Kacheln, nur auf der halben Breite. Auf dem Handy füllen die Kacheln die ganze Breite, das Wetter-Modul ist dort ausgeblendet. Die Kopfzeile wird kompakter, und die Schriftgrößen laufen über `clamp()` statt über `vw`, weil die `vw`-Werte aus Abschnitt 10 auf die Tablet-Breite zugeschnitten sind.
- Die Kacheln sind große Touch-Ziele (mindestens 44 Pixel). Tippen schaltet „rausgestellt“ wie auf dem Tablet. Zustände, Icons und Texte sind identisch.
- Die Handy-Regeln gelten nur unter 800 Pixel Breite. Die 2 × 2-Regeln für die halbe Tablet-Breite stehen in `@media (min-width: 800px)` und kommen sich nicht in die Quere.

### Sicherheit

- **Token:** Ein gemeinsamer, zufälliger Token (mindestens 32 Zeichen) schützt alle Endpunkte. Er liegt als Worker-Secret `SYNC_TOKEN` und nie im Repository. Der Vergleich im Worker erfolgt in konstanter Zeit.
- **Pro Gerät einmalig:** Die Web-App wird einmal mit einem Link der Form `…/#token=<Token>` geöffnet. Das Fragment wird nicht an den Server gesendet. Die App speichert den Token im `localStorage` und entfernt das Fragment aus der Adresszeile.
- **CORS:** `Access-Control-Allow-Origin` enthält nur die GitHub-Pages-Origin (Worker-Variable `ALLOWED_ORIGIN`, z. B. `https://<benutzer>.github.io`), nie `*`. Erlaubt sind die Methoden GET, PUT und OPTIONS sowie die Header `Authorization` und `Content-Type`.
- **Validierung:** Modul und Pfad nur aus den Prüfregeln der Module, Werte als JSON höchstens 1 KB, die Form je Modul geprüft (Müll: `pickup` als gültiges ISO-Datum, `done` als Boolean).
- **Risiko:** Mit einem gestohlenen Token könnte jemand Kacheln fälschlich abhaken. Im Speicher liegen keine personenbezogenen Daten. Gegenmaßnahme ist, das Secret zu ändern und den Token auf den Geräten neu einzutragen.
- **Kalender-URL:** Die geheime iCal-Adresse eines Google-Kalenders darf nicht in öffentlichem Code stehen. GitHub Pages aus privaten Repositories gibt es meines Wissens nur mit bezahlten Plänen. Ist die URL geheim, lädt die App den Kalender deshalb immer über `GET /api/proxy/muell-ics`, und die URL liegt als Worker-Secret `SRC_MUELL_ICS`.

### Konsistenz und Limits

- **Verzögerung:** Workers KV ist verzögert konsistent. Eine Änderung kann auf dem anderen Gerät mit etwa einer Minute Verzögerung ankommen, Cloudflare gibt als kleinsten `cacheTtl` 30 Sekunden an. Das schreibende Gerät sieht sie sofort. Für diesen Zweck genügt das. Sollte es stören, wären Durable Objects die Alternative mit sofortiger Konsistenz, mit mehr Aufwand.
- **Limits im Gratis-Tarif (Stand 3. Dezember 2026):** Der Worker erlaubt 100.000 Anfragen pro Tag, KV 100.000 Lesezugriffe und 1.000 Schreibzugriffe pro Tag.
- **Verbrauch:** Das Tablet fragt einmal pro Minute ab, das sind 1.440 Anfragen mit je vier gelesenen Schlüsseln, also 5.760 Lesezugriffe pro Tag. Geschrieben wird nur beim Abhaken. Dazu kommen etwa 24 Kalenderabrufe pro Tag. Das liegt weit unter den Grenzen.
- Wird ein Limit trotzdem überschritten, schlagen Anfragen fehl. Die App läuft dann mit dem lokalen Stand weiter.

### Einrichtung und Aufgabenteilung

- **Von dir selbst zu erledigen:** Kostenloses Cloudflare-Konto anlegen und im Terminal `wrangler login` ausführen. Token erzeugen (z. B. `openssl rand -hex 32`) und als Secret setzen (`wrangler secret put SYNC_TOKEN`), bei geheimer Kalender-URL ebenso `SRC_MUELL_ICS`.
- **Von Claude Code:** Ordner `worker/` im selben Repository mit `src/index.js`, `src/modules/muell.js` und `wrangler.toml` (KV-Binding `MAUSHAUS_KV`, Variable `ALLOWED_ORIGIN`), dazu die Worker-Logik, Tests und der Client-Code. Der KV-Namespace entsteht mit `wrangler kv namespace create MAUSHAUS_KV` (ältere Versionen: `kv:namespace`), die ID kommt in `wrangler.toml`. Veröffentlicht wird mit `wrangler deploy`.
- Im Repository stehen weder Token noch Kalender-URL.

### Abnahmekriterien

- Abhaken auf dem Handy erscheint spätestens nach zwei Minuten auf dem Tablet, und umgekehrt.
- Ohne oder mit falschem Token antworten alle Endpunkte außer dem Preflight mit 401. Fremde Origins erhalten keine CORS-Freigabe.
- Handy ohne Netz: Das Abhaken bleibt sichtbar und wird nachgereicht, sobald wieder Netz da ist.
- Eine veraltete Serverantwort überschreibt einen neueren lokalen Stand nicht.
- Mitternachts-Reset und Terminverschiebung funktionieren wie in Abschnitt 9, ohne dass der Worker etwas löscht.
- Fällt der Worker aus, zeigt das Tablet den lokalen Stand weiter an, und die Stand-Zeile wird auffällig.
- Weder Token noch Kalender-URL stehen im Repository.

Quellen (Stand 3. Dezember 2026): [Workers KV: Limits](https://developers.cloudflare.com/kv/platform/limits), [Workers: Limits](https://developers.cloudflare.com/workers/platform/limits), [Workers KV Free Tier](https://blog.cloudflare.com/workers-kv-free-tier/).

## 15. Offene Punkte vor dem Start

- [x] **.ics-URL des Müllkalenders:** Entschieden am 3. Dezember 2026: Die URL ist geheim (Worker-Secret `SRC_MUELL_ICS`), die App nutzt `GET /api/proxy/muell-ics` (Abschnitt 5).
- [x] **Zuordnung der Müllarten:** Entschieden am 3. Dezember 2026. Die Bezeichnung (Feld SUMMARY) wird vor dem Vergleich von Leerzeichen am Rand befreit. `Gelber Sack` → `gelb`, `Hausmüll` → `rest`, `Bioabfall` → `bio`, `Papiermüll` → `papier`. Alle anderen Termine (`Sonderabfall`, `Sperrmüll (auf Abruf)`, `Elektroschrott (auf Abruf)`) werden ignoriert.
- [ ] **Abhaken von unterwegs:** Die Umsetzung über den Cloudflare Worker (Abschnitt 14) ist beschlossen. Offen sind das Cloudflare-Konto samt Token, die GitHub-Pages-Adresse für `ALLOWED_ORIGIN` und ob eine Verzögerung von bis zu etwa einer Minute zwischen Handy und Tablet akzeptabel ist.
- [x] **Farbschema im Dauerbetrieb:** Entschieden: fest dunkel (Abschnitt 10).
- [ ] **Fully-Kiosk-Lizenz:** Plus-Lizenz für Zeitplan und Bewegungserkennung bestätigen.
- [ ] **Raster und Mindestgröße:** 12 × 6 Zellen und die Mindestgröße des Müll-Moduls (1200 × 480 Pixel) sind Vorschläge. Der Tablet-Viewport hat nur 1280 × 800 CSS-Pixel, die Mindestgröße ist also knapp. Teilweise beantwortet am 3. Dezember 2026: Mit dem Wetter-Modul (zweites Modul) belegt Müll nur die halbe Breite und wird 2 × 2 gezeichnet. Im Browser bei 1280 × 800 ist das gut lesbar, nichts läuft über, die Kacheln sind rund 291 × 281 Pixel groß. Noch offen: der Test auf dem Gerät (vor allem Hinweis- und Stand-Zeile mit etwa 15 und 12 Pixel), eine feste Mindestgröße für 2 × 2 und ob die Aufteilung 6 + 6 Spalten bleibt.
- [ ] **Kopfzeile:** Sie bleibt in Version 1 im Kern. Soll ein späteres Uhr-Modul sie ersetzen?
- [ ] **Smart-Home-Anbindung:** Welche Geräte, und wie gelangen die Werte zum Worker? Das Gratis-Limit von 1.000 Schreibzugriffen pro Tag begrenzt, wie oft Werte geschrieben werden dürfen.

## 16. Vorschlag für die Arbeitsreihenfolge mit Claude Code

- [x] Repository anlegen, GitHub Pages aktivieren, Icons und Referenzprototyp ablegen, leere Seite aufs Tablet bringen und den Prototyp `dashboard-layout.html` auf dem Gerät prüfen (Abschnitt 13).
- [x] Kern und Modul-Gerüst nach „Plattform und Module“ anlegen, das Müll-Modul als erstes Modul darin, dazu ein Testmodul für die Fehlerisolation.
- [x] Cloudflare Worker aufsetzen (Abschnitt 14) und CORS-Test der .ics-URL. Ergebnis: Die App lädt den Kalender über `GET /api/proxy/muell-ics`, weil die URL geheim ist (Abschnitt 5, CORS-Nachweis unvollständig und nicht nötig).
- [x] Kalender abrufen, parsen und die Termine den vier Müllarten zuordnen (inklusive Wiederholungsregeln). Umgesetzt in `modules/muell/calendar.js` mit `ical.js` 1.5.0 (ES5, lokal in `vendor/`; die aktuelle Version 2.x ist ein ES-Modul mit moderner Syntax und für die alte WebView riskant). Der Abruf wird als Funktion hereingereicht, die Anbindung an `GET /api/proxy/muell-ics` folgt in Schritt 8. Prüfung der echten Daten mit `tools/abruf-pruefen.js`.
- [x] Zustandslogik aus Abschnitt 9 als reine Funktion mit Tests für die Grenzfälle. Umgesetzt in `modules/muell/state.js` (`kachelZustand`, `berlinJetzt`) mit den Schwellen in `modules/muell/config.js`. „Kalender endet“ und „Keine Daten“ bleiben State `inactive` und tragen das Zusatzfeld `besonderheit`.
- [x] Oberfläche nach Abschnitt 10 und dem Referenzprototyp, mit echten Daten und den SVG-Icons. Umgesetzt in `modules/muell/module.js` und `muell.css`, Icons als `<img>` (die Farben stehen als Standardwerte in den Dateien). Die Kalenderquelle kam zunächst über `ctx.config.holeIcs` (seit Schritt 8 über `ctx.config.icsQuelle` und `ctx.api`, `holeIcs` bleibt für die Vorschau), die Markierung vorläufig über `ctx.config.rausgestellt` (Schritt 7 ersetzt das durch den `StatusStore`). Prüfseite mit gefälschter Uhr: `tools/vorschau.html`.
- [x] Interaktion, Speichern über das `StatusStore`-Objekt, Mitternachts-Reset, Caching und Fehlerzustände (Abschnitte 11 und 13). Umgesetzt in `modules/muell/module.js` und `status.js` (reine Funktionen). Schlägt das Laden fehl, zeigt das Modul den Cache, ohne Cache „Keine Daten“; das Ergebnis von `load` trägt dann `nochmalVersuchen: true`, und der Kern wiederholt es beim nächsten Minutentakt. Das Modul zeichnet über `onTick` jede Minute neu (Schwellen 12 und 20 Uhr). Icons offline beim Neustart (Service Worker) sind bewusst auf den Dauertest in Schritt 9 verschoben.
- [x] Synchronisierung mit dem Worker und Handy-Ansicht (Abschnitt 14), danach Test zwischen Handy und Tablet. Code, Tests und Handy-Ansicht sind umgesetzt: `app/token.js`, `api.js`, `abgleich.js` (Konfliktregel), `sync.js` (ausstehende Änderungen, Abruf jede Minute, bei Vordergrund und `online`), Hook im `StatusStore`, Kalender über `ctx.api` und `icsQuelle`, Sync-Teil in der Stand-Zeile, `@media (max-width: 799px)` in `app/style.css` und `modules/muell/muell.css`. `updatedAt` ist jetzt überall eine Zahl in Millisekunden. **Der Test zwischen Handy und Tablet mit dem echten Worker steht noch aus** (Anleitung: `docs/geraetetest-sync.md`).
- [x] Fully Kiosk konfigurieren (Kiosk-Modus, Zeitplan, Bewegungserkennung) und Dauertest auf dem Gerät. Anleitung und Checkliste sind geschrieben (`docs/fully-kiosk-einrichtung.md`, `docs/dauertest.md`). **Noch offen und nur auf dem Gerät möglich:** die Einrichtung am Tablet, die Prüfung der Plus-Lizenz (Abschnitt 15) und der Dauertest über Tage bis Wochen. Offline-Icons per Service Worker bleiben bewusst ungebaut (Entscheidung vom 3. Dezember 2026), bis der Dauertest zeigt, ob sie fehlen.
