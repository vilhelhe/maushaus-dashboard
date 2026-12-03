# Dauertest auf dem Fire HD 10

Der Test läuft über mehrere Tage bis Wochen auf dem Tablet, mit der Einrichtung aus `docs/fully-kiosk-einrichtung.md`. Alles beobachtest und meldest du selbst; kein Punkt gilt als bestanden, bevor du ihn bestätigt hast. Trag unten Datum und Ergebnis ein.

## Abnahmekriterium (CLAUDE.md)

Auf dem Fire HD 10 läuft die Seite flüssig im Viewport 1280 × 800 ohne Scrollen.

- [ ] Die ganze Seite (Kopfzeile, vier Kacheln, Stand-Zeile) ist auf einen Blick sichtbar, nichts ist abgeschnitten.
- [ ] Wischen nach oben oder unten bewegt nichts (kein Scrollen möglich).
- [ ] Tippen auf eine Kachel reagiert ohne spürbare Verzögerung (unter etwa einer halben Sekunde).
- [ ] Die Uhrzeit springt pünktlich jede Minute, ohne Ruckeln.

Meldung: „bestanden“ oder was abgeschnitten ist bzw. ruckelt (mit Foto, wenn möglich).

## 1. Speicher und Flüssigkeit (täglich kurz)

Die Seite läuft monatelang, deshalb zählt vor allem: wird sie mit der Zeit langsamer?

- [ ] Nach 1, 3, 7 Tagen: Tippen reagiert noch genauso schnell wie am ersten Tag.
- [ ] Die Seite ist nicht abgestürzt und hat sich nicht von selbst auf eine weiße Seite zurückgesetzt.
- [ ] Fully zeigt nach Auto-Reload (alle 6 bis 12 Stunden) wieder das Dashboard.

Meldung: Tag, an dem etwas langsamer wurde oder abstürzte, und was zuletzt passiert war.

## 2. Schwelle 12 Uhr (nur tippen auf Müllabholtage)

An einem Tag, an dem etwas abgeholt wird und nicht rausgestellt ist:

- [ ] 11:59 Uhr: Kachel zeigt „warning-morning“ (Warnung heute).
- [ ] 12:00 Uhr: Kachel wird grau (`missed`) und zeigt die nächste Abholung.
- [ ] Antippen bei `missed` hakt weiterhin ab.

## 3. Schwelle 20 Uhr (am Vortag einer Abholung)

- [ ] Vor 20:00 Uhr: Kachel zeigt „morgen“ (`tomorrow`).
- [ ] Ab 20:00 Uhr: Kachel wechselt auf Warnung (`warning-evening`) ohne Neuladen.
- [ ] Display ist zu der Zeit an (Zeitplan bis 22 Uhr).

## 4. Mitternacht und Tageswechsel

- [ ] Nach 00:00 Uhr: Datum in der Kopfzeile zeigt den neuen Tag und den richtigen Wochentag.
- [ ] Eine Markierung „rausgestellt“ vom Abholtag ist am nächsten Tag zurückgesetzt (die Kachel zeigt wieder `inactive` mit „in N Tagen“).
- [ ] Bei verschobenen Terminen bleibt die Markierung nur beim passenden Datum.

## 5. Netzausfall

- [ ] WLAN am Router ausschalten, 10 Minuten warten: Kacheln bleiben sichtbar (aus dem Cache), Stand-Zeile zeigt weiter die letzte Ladezeit.
- [ ] Nach über 24 Stunden ohne Netz wird die Stand-Zeile auffällig.
- [ ] Antippen im Offline-Zustand ändert die Kachel sofort; die Zeile sagt „Änderung noch nicht gesendet“.
- [ ] WLAN wieder an: Innerhalb von ein bis zwei Minuten verschwindet der Hinweis, „Sync: HH:MM“ zeigt die neue Zeit.

## 6. Neustart des Tablets

- [ ] Tablet neu starten (Power → Neu starten): Fully startet von selbst und zeigt das Dashboard.
- [ ] Synchronisierung ist weiter aktiv (der Token ist erhalten).
- [ ] Neustart **ohne** WLAN: Zeigt die Seite den Inhalt, und fehlen die Icons? Offene Entscheidung zum Service Worker (siehe unten).

## 7. Stand-Zeile

- [ ] „Stand: heute HH:MM“ ist nach dem Laden aktuell.
- [ ] Bei Netzausfall über 24 Stunden wird sie farblich auffällig.
- [ ] „Sync: HH:MM“ ist höchstens etwa zwei Minuten alt, wenn Netz da ist.

## 8. Sync mit dem Handy

- [ ] Handy: Kachel abhaken → Tablet zeigt es spätestens nach zwei Minuten.
- [ ] Tablet: Kachel abhaken → Handy zeigt es nach dem Öffnen oder Zurückwechseln in den Vordergrund.
- [ ] Auch nach mehreren Tagen funktioniert das noch (Token gilt, Worker erreichbar).

## 9. Energiesparen

- [ ] Display geht zu den Zeitplan-Zeiten an und aus (nur mit Plus).
- [ ] Akku wird nicht leer; Akku-Anzeige beim Aufstehen und Abends notieren.
- [ ] Bewegungserkennung (falls an): weckt zuverlässig, keine ständigen Fehlauslöser.

## Offen aus Schritt 7: Offline-Icons per Service Worker

Entschieden am 3. Dezember 2026: nicht bauen, erst den Dauertest abwarten. Punkt 6 oben liefert die Antwort. Fehlen die Icons nach einem Neustart ohne WLAN, entscheiden wir neu.

## Was du zurückmelden sollst

Nach einer Woche und danach bei Auffälligkeiten:

1. Welche Punkte oben bestanden sind und welche nicht (mit Tag und Uhrzeit).
2. Abstürze, Ruckeln oder weiße Seiten.
3. Ob die Plus-Lizenz auf dem Gerät aktiv war (siehe Anleitung, Abschnitt 0).
4. Akku-Verlauf.
5. Fehlen Icons nach Neustart ohne Netz?

## Protokoll

| Datum | Punkt | Ergebnis |
| --- | --- | --- |
|  |  |  |
