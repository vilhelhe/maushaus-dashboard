# Maushaus Dashboard

Dashboard für ein altes Fire HD 10 (7. Generation, 2017), das dauerhaft Informationen anzeigt. Das erste Modul zeigt, welcher Müll morgen rausgebracht werden muss. Das Wetter von heute ist das zweite Modul, Fotos (vorerst deaktiviert) das dritte. Weitere Module (Smart Home und Sensorwerte, Uhr) sind absehbar, aber noch nicht gebaut.

Maßgeblich ist das Architekturdokument `docs/ARCHITEKTUR.md`. Bei einem Widerspruch zwischen dieser Datei und dem Dokument gilt das Dokument. Entscheidungen daraus werden nicht stillschweigend geändert: erst fragen, dann das Dokument mit anpassen.

## So arbeiten wir (Lernmodus)

Der Nutzer will beim Bauen etwas lernen und die Schritte verstehen.

- Vor jedem Arbeitsschritt kurz auf Deutsch erklären, was getan wird und warum. Bei Entscheidungen die Alternative nennen und sagen, warum diese Wahl besser passt. Fachbegriffe beim ersten Mal in einem Satz erklären (z. B. CORS, KV-Speicher, ES-Module).
- Erst planen, dann ändern: Den Plan vorlegen und auf Freigabe warten. Ein Schritt aus der Arbeitsreihenfolge (unten) pro Sitzung.
- Kleine Commits, einer pro sinnvollem Teilschritt, mit kurzer deutscher Message. Vor dem Abschluss eines Schritts die Tests ausführen und das Ergebnis nennen.
- Nach jedem Schritt in wenigen Sätzen sagen: Was ist fertig, was kommt als Nächstes, was muss der Nutzer selbst tun?
- Schritte, die nur der Nutzer erledigen kann (Cloudflare-Konto, `wrangler login`, Token und Secrets setzen, Fully Kiosk auf dem Tablet installieren, Test auf dem Gerät), Schritt für Schritt anleiten und nie so tun, als wären sie erledigt.
- Nicht raten: Bei unklaren Anforderungen oder Widersprüchen im Dokument nachfragen. Die offenen Punkte unten nicht selbst entscheiden.
- Secrets (`SYNC_TOKEN`, `SRC_MUELL_ICS`) kommen nie ins Repository, nie in Logs und nie in Beispielausgaben. Der Nutzer gibt sie nur im Terminal ein.

## Eckdaten

- **Zielgerät:** Fire HD 10 (7. Generation, 2017) mit Fire OS 5.7.1.0 (Android-5.1-Basis, keine Updates mehr), Display 1920 × 1200 Pixel (16:10) im Querformat, 2 GB RAM. Gemessen im Gerätetest (Fully Kiosk): Viewport 1280 × 800 CSS-Pixel. Layout und Größen sind relativ (`--u`), damit beide Werte passen. Ältere WebView. Auf dem Handy gibt es zusätzlich eine Hochformat-Ansicht (unter 800 Pixel Breite).
- **Technik:** Reine Web-App aus HTML, CSS und JavaScript, keine native App. Konservatives JavaScript im Stil von ES2017, keine experimentellen CSS- oder JS-Funktionen, keine großen Frameworks, wenige Abhängigkeiten. Die Seite läuft monatelang durch, also schlank bleiben.
- **Auslieferung:** Zunächst ohne Build-Schritt, ES-Module direkt von GitHub Pages. Der Gerätetest in Fully Kiosk 1.59.2 hat bestanden (ES-Module, `aspect-ratio`, Grid, `clamp()`, `localStorage`, `fetch`, Datum und Zeitzone), ein Build ist deshalb vorerst nicht nötig. Er kommt nur dazu, wenn später etwas auf dem Gerät nicht läuft (esbuild, Ziel ES2017, Ausgabe als eine Datei). `ical.js` mit fester Version lokal im Repository, nicht von einem CDN.
- **Hosting:** GitHub Pages (statisch, HTTPS). Angezeigt wird die Seite im Fully Kiosk Browser (Kiosk-Modus, Sideload). Auf Android 5 ist Version 1.59.2 die letzte passende, neuere lassen sich nicht installieren.
- **Backend:** Ein gemeinsamer Cloudflare Worker mit KV-Speicher (`MAUSHAUS_KV`). Sonst keine Datenbank, kein eigener Server, kein Benutzerkonto.
- **Energiesparen:** Display-Zeitplan und Bewegungserkennung konfiguriert der Nutzer in Fully Kiosk. Die Web-App steuert das Display nicht.
- **Farbschema:** Fest dunkel, unabhängig von der Systemeinstellung (entschieden am 3. Dezember 2026, Details in Abschnitt 10 des Dokuments).
- **Sprache:** Oberfläche, Kommentare und Commit-Messages auf Deutsch. Dateinamen und Bezeichner klein geschrieben und ohne Umlaute (z. B. `muell`, `gelb`).

## Architektur

Ein schlanker Kern plus Module in festen Ordnern. Kein Plugin-System, kein dynamisches Nachladen, kein Einstellungsmenü.

```text
maushaus-dashboard/
  index.html
  app/                    Kern: main.js, layout.js, overlay.js, store.js, sync.js, config.js
  modules/
    muell/                Modul Müll: module.js, config.js, state.js, calendar.js, ui.js, icons/
    wetter/               Modul Wetter: module.js, config.js, prognose.js, wetter.css, icons/
    fotos/                Modul Fotos (vorerst deaktiviert): module.js, fotos.css
  worker/                 wrangler.toml, src/index.js, src/modules/muell.js
  docs/                   ARCHITEKTUR.md
```

- **Kern:** Seitengerüst mit Kopfzeile (Wochentag, Datum, Uhrzeit) und Raster, Zeitgeber (Minutentakt, Tageswechsel), allgemeiner `StatusStore` (lokal im `localStorage` unter `maushaus:<modul>`, Sync über den Worker) und Fehlerisolation. Wirft ein Modul einen Fehler, fällt nur seine Fläche aus.
- **Modul-Vertrag:** Jedes Modul exportiert `id`, `name`, `refreshMinutes`, `minSize`, `load(ctx)`, `render(el, data, ctx)` und optional `onTick(now, ctx)` und `istRuhig(data, ctx)`. Das `ctx` enthält `store`, `api`, `now()` und `config`. Ein Modul kennt weder andere Module noch das Raster und greift nicht direkt auf `localStorage` oder die Worker-Adresse zu.
- **Rahmen:** Ab 800 Pixel Breite rahmt der Kern jede Modulfläche. Überschriften sitzen auf der Rahmenlinie (`--rahmen-innen`), nicht in einer eigenen Zeile (Raster-Abschnitt im Dokument).
- **Größen:** Der Kern setzt an jede Modulfläche die CSS-Variable `--u` (1 % der Flächenbreite). Module geben Größen als `calc(var(--u) * N)` an, nicht in `vw` oder festen Pixeln.
- **Vertrag klein halten:** Er wird am Müll-Modul geschnitten und erst erweitert, wenn ein zweites Modul etwas braucht. Keine Module oder Abstraktionen auf Vorrat.

## Modul Müll

Müllarten (interne Schlüssel, Dateipräfix, Farbe): `gelb` (gelbe-tonne, Gelb), `rest` (restmuell-tonne, Schwarz), `bio` (biomuell-tonne, Braun), `papier` (papiermuell-tonne, Blau). Reihenfolge der Kacheln wie hier.

Jede Kachel hat genau einen von sechs Zuständen:

| State | Bedingung |
| --- | --- |
| `inactive` | keine Abholung heute oder morgen |
| `tomorrow` | Abholung morgen, vor 20:00 Uhr, nicht rausgestellt |
| `warning-evening` | Abholung morgen, ab 20:00 Uhr, nicht rausgestellt |
| `warning-morning` | Abholung heute, vor 12:00 Uhr, nicht rausgestellt |
| `done` | Abholung heute oder morgen, rausgestellt |
| `missed` | Abholung heute, ab 12:00 Uhr, nicht rausgestellt |

- „Rausgestellt“ hat Vorrang vor allen Uhrzeit-Zuständen. Tippen auf `tomorrow`, `warning-evening`, `warning-morning`, `missed` oder `done` schaltet um, nur `inactive` reagiert nicht (bei `missed` kann man noch abhaken, falls es nur vergessen wurde; Entscheidung vom 3. Dezember 2026).
- Die Schwellen 12 und 20 Uhr stehen als Konstanten in `modules/muell/config.js`. Maßgeblich ist die Gerätezeit in Europe/Berlin.
- Die Markierung hängt am Abholdatum und gilt nur, solange es dem aktuellen nächsten Termin entspricht. Das setzt den Reset um Mitternacht nach dem Abholtermin um, auch bei verschobenen Terminen.
- `inactive` zeigt „in N Tagen“, `missed` zeigt die nächste Abholung relativ.
- Icons liegen unter `modules/muell/icons/<präfix>-<state>.svg` (24 Dateien, ViewBox 200 × 240; dazu die beiden Mäuse `maus-ruhig.svg` und `maus-erledigt.svg`, ViewBox 400 × 440). Farben über die CSS-Variablen `--bin`, `--bin-dark`, `--bag` mit festen Standardwerten. Grau sind `inactive` und `missed` immer.
- Das Layout aus `dashboard-layout.html` und `muelltonnen-icons.zip` ist die verbindliche visuelle Referenz, Beschriftungen stehen in Abschnitt 10 des Dokuments.
- **Kalender:** Die .ics-URL wird live abgerufen und mit `ical.js` geparst. Termine sind meist ganztägig (`DTSTART;VALUE=DATE`) und werden als reines Datum behandelt, nie nach UTC umgerechnet. Wiederholungsregeln, `EXDATE`, `RECURRENCE-ID` und verschobene Termine werden berücksichtigt. Die URL ist geheim, die App lädt immer über `GET /api/proxy/muell-ics` (Entscheidung am 3. Dezember 2026, Abschnitt 5).
- **Zuordnung (SUMMARY, ohne Leerzeichen am Rand):** `Gelber Sack` → `gelb`, `Hausmüll` → `rest`, `Bioabfall` → `bio`, `Papiermüll` → `papier`. Alle anderen Termine werden ignoriert. Der Anbieter liefert höchstens 64 KiB und kappt die Datei mitten im Termin (kein `END:VCALENDAR`, Stand 27. Dezember 2026: 28.12.2026 bis etwa 23.06.2027); `parseKalender` schneidet dann hinter dem letzten vollständigen Termin ab und meldet `unvollstaendig` und `bis`. Reicht der Kalender weniger als 30 Tage in die Zukunft, wird die Stand-Zeile auffällig und nennt das Datum. Der Anbieter entfernt vergangene Termine, das Fenster wandert also mit.
- **Fehlerfälle:** Letzte erfolgreiche Daten im `localStorage` zwischenspeichern. Eine Stand-Zeile zeigt, wann zuletzt geladen wurde, und wird nach über 24 Stunden auffällig. Endet der Kalender, zeigt die Kachel „Kalender endet am TT.MM.“. Ohne Netz und ohne Cache zeigt sie „Keine Daten“. Es darf nie eine falsche Auskunft erscheinen.

## Modul Wetter

Maßgeblich ist der Abschnitt „Modul Wetter“ im Architekturdokument: Open-Meteo über `GET /api/proxy/wetter` (Secret `SRC_WETTER`, Koordinaten nie ins Repository), drei Tagesabschnitte, nur Werte ohne Kleidungstipp, ab 20 Uhr der Folgetag, eigene Icons, Hinweise „Blitzeis“ und „Glätte möglich“.

## Modul Fotos (vorerst deaktiviert)

Seit dem 8. Dezember 2026 aus (Eintrag in `app/config.js` auskommentiert, `fotos.css` nicht eingebunden). Der Ordner und der Overlay-Mechanismus im Kern (`ueber: 'muell'`) bleiben für später. Private Fotos nie ins Repository.

## Mäuse im Müllmodul

Maßgeblich ist der Abschnitt „Mäuse im Müllmodul“ im Architekturdokument: `maus-ruhig.svg` bei lauter inaktiven Tonnen, `maus-erledigt.svg` (Warnweste, Daumen hoch), wenn mindestens eine Tonne erledigt und keine offen oder verpasst ist (nach einem Wechsel erst nach 20 Sekunden Wartezeit). Antippen blendet sie 20 Sekunden aus, nicht auf dem Handy. Logik in `modules/muell/maus.js` und `mausLage()` in `status.js`.

## Worker und Synchronisierung

Das Abhaken von unterwegs (Handy) ist eine Muss-Anforderung.

- **Routen:** `GET /api/state` (alle Einträge nach Modul), `PUT /api/<modul>/<pfad>` (Eintrag setzen, z. B. `PUT /api/muell/done/gelb`), `GET /api/proxy/<quelle>` (benannte Quelle weiterreichen, 15 Minuten gecacht) und `OPTIONS` für CORS.
- **Schutz:** Alle Routen außer `OPTIONS` verlangen `Authorization: Bearer <Token>`, sonst 401. Der Token liegt als Worker-Secret `SYNC_TOKEN`. Pro Gerät wird er einmal über einen Link mit `#token=…` übergeben, den die App im `localStorage` speichert und aus der Adresszeile entfernt.
- **CORS:** Nur die GitHub-Pages-Origin (`ALLOWED_ORIGIN`), nie `*`.
- **Proxy:** Nur benannte Quellen (Secret `SRC_<NAME>`, z. B. `SRC_MUELL_ICS`). Die App sendet nie eine URL, damit der Proxy nicht offen ist.
- **Daten:** KV-Schlüssel `<modul>:<pfad>`, z. B. `muell:done/gelb`. Der Müll-Eintrag hat die Form `{ pickup, done, updatedAt }`. Der Client schickt `done` immer explizit als `true` oder `false`, nie „umschalten“. Einträge laufen nach 7 Tagen ab.
- **Abgleich:** Tippen ändert sofort lokal, danach folgt der `PUT`. Schlägt er fehl, gilt die Änderung als ausstehend und wird später wiederholt. Ein ausstehender lokaler Eintrag gewinnt immer, sonst entscheidet `updatedAt` des Workers. Das Tablet fragt `GET /api/state` jede Minute ab, das Handy beim Öffnen und beim Zurückkehren in den Vordergrund.
- **Limits im Gratis-Tarif:** 100.000 Worker-Anfragen pro Tag, 100.000 KV-Lesezugriffe und nur 1.000 KV-Schreibzugriffe pro Tag. Schreibzugriffe sparsam einsetzen.
- **Handy-Ansicht:** Unter 800 Pixel Breite 2 × 2 Kacheln, kompaktere Kopfzeile, Schriftgrößen über `clamp()`, Touch-Ziele von mindestens 44 Pixel. Das Wetter-Modul ist dort ausgeblendet. Tablet: Müll belegt die linke Hälfte als 2 × 2 (`config.spalten: 2`, Regeln in `@media (min-width: 800px)` mit größeren `--u`-Faktoren), rechts steht das Wetter (Entscheidung vom 3. Dezember 2026, Raster-Abschnitt und Abschnitt 10 im Dokument).

## Tests und Abnahme

- `state.js` ist eine reine Funktion ohne DOM-Zugriff und wird mit Node ohne Browser getestet. Grenzfälle: 19:59 und 20:00 Uhr, 11:59 und 12:00 Uhr, Mitternacht, Monats- und Jahreswechsel, Zeitumstellung.
- Auch die Worker-Logik (Token, CORS, Prüfregeln) bekommt Tests.
- Abnahme: Alle sechs States stimmen mit echten Kalenderdaten. Ein Haken vom Handy erscheint spätestens nach zwei Minuten auf dem Tablet und umgekehrt. Ohne Netz bleibt die Anzeige aus dem Cache. Ein Testmodul lässt sich allein über die Konfiguration einbinden, und ein Fehler darin lässt die anderen Module laufen. Weder Token noch Kalender-URL stehen im Repository. Auf dem Fire HD 10 läuft die Seite flüssig im Viewport 1280 × 800 ohne Scrollen.

## Arbeitsreihenfolge

Die maßgebliche Liste steht in Abschnitt 16 des Dokuments. Kurzfassung:

1. Repository anlegen, GitHub Pages aktivieren, Icons und Referenzprototyp ablegen, leere Seite aufs Tablet bringen und den Prototyp auf dem Gerät prüfen.
2. Kern und Modul-Gerüst anlegen, Müll als erstes Modul, dazu ein Testmodul für die Fehlerisolation.
3. Cloudflare Worker aufsetzen und den CORS-Test der .ics-URL machen.
4. Kalender abrufen, parsen und den vier Müllarten zuordnen.
5. Zustandslogik als reine Funktion mit Tests.
6. Oberfläche nach dem Referenzprototyp, mit echten Daten und den SVG-Icons.
7. Interaktion, Speichern über den `StatusStore`, Mitternachts-Reset, Caching und Fehlerzustände.
8. Synchronisierung mit dem Worker und Handy-Ansicht, danach Test zwischen Handy und Tablet.
9. Fully Kiosk konfigurieren (Kiosk-Modus, Zeitplan, Bewegungserkennung) und Dauertest auf dem Gerät.

## Offene Punkte (nicht selbst entscheiden)

- Raster (12 × 6 Zellen) und Mindestgröße des Müll-Moduls (1200 × 480 Pixel) sind Vorschläge. Der Tablet-Viewport hat nur 1280 × 800 CSS-Pixel, die Mindestgröße ist also knapp. Müll läuft jetzt auf der halben Breite als 2 × 2 und ist im Browser gut lesbar; offen sind der Gerätetest, eine feste Mindestgröße für 2 × 2 und die Aufteilung 6 + 6 Spalten.
- Bleibt die Kopfzeile im Kern, oder ersetzt sie später ein Uhr-Modul?
- Smart-Home-Anbindung: Welche Geräte, und wie kommen die Werte zum Worker?
- Fully-Kiosk-Plus-Lizenz für Zeitplan und Bewegungserkennung.
