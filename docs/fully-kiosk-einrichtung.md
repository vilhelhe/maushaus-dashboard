# Fully Kiosk einrichten (Schritt 9)

Anleitung für das Fire HD 10 mit Fully Kiosk 1.59.2. Alles hier machst du selbst am Tablet, nichts davon ist durch den Code erledigt. Den Token tippst du nie in einen Chat, ein Commit oder eine Datei im Repository.

Hinweis: Die Menünamen in Fully (Englisch oder Deutsch) können leicht anders heißen als hier. Such im Zweifel über die Suchfunktion der Einstellungen (Lupe). Die Einstellungen öffnest du mit einer Wischgeste vom linken Rand oder über das Menü der App; beim ersten Mal ist kein Passwort gesetzt.

## 0. Vorab: Gilt die Plus-Lizenz auf diesem Gerät?

Offener Punkt aus `docs/ARCHITEKTUR.md` (Abschnitte 4 und 15). Der Hersteller schreibt, dass sich die Plus-Lizenz auf Android 5 nicht mehr neu aktivieren lässt. Ob das bei dir so ist, siehst du nur am Gerät:

1. Fully öffnen, Einstellungen, ganz unten bzw. oben **Über / About**: Steht dort „Plus-Lizenz aktiv“ (oder eine Lizenznummer)?
2. Such in den Einstellungen nach **Screen Off Timer**, **Motion Detection** und **Schedule**. Lassen sich die Schalter umlegen, oder erscheint „Plus-Funktion, Lizenz nötig“?

Ergebnis:

- **Plus aktiv:** Alle Abschnitte unten sind möglich.
- **Plus nicht aktiv:** Abschnitte 1 bis 6 funktionieren trotzdem (Kiosk, Autostart, Neuladen, Webspeicher). Für den Display-Zeitplan siehe Abschnitt 8 (Ersatz ohne Plus).

Gib mir das Ergebnis zurück, dann tragen wir es im Dokument bei „Fully-Kiosk-Lizenz“ ein. Das entscheide ich nicht selbst.

## 1. Start-URL

**Einstellungen → Web Content Settings → Start URL:**

```text
https://vilhelhe.github.io/maushaus-dashboard/
```

Ohne `#token=…`. Der Token wird einmal über einen Link übergeben (Abschnitt 2) und liegt danach im Webspeicher des Browsers.

## 2. Token einmalig übergeben

Der Token liegt im `localStorage` (Webspeicher der Seite). Die App entfernt ihn nach dem Speichern aus der Adresszeile. Einmal einrichten genügt, solange der Webspeicher nicht gelöscht wird (Abschnitt 5).

1. Im Fully-Menü die Adresse öffnen (Menü → **Load URL** o. Ä.) mit `https://vilhelhe.github.io/maushaus-dashboard/#token=<dein Token>`; den Token von Hand eintippen.
2. Prüfen: In der Stand-Zeile unten steht „Sync: …“ statt „Synchronisierung aus“.
3. Danach nie mehr eine Adresse mit dem Token als Start-URL eintragen.

Der Gerätetest in `docs/geraetetest-sync.md` beschreibt das ausführlicher.

## 3. Vollbild und Kiosk-Modus

Kiosk-Modus heißt: Die Android-Leisten und der Zugriff auf andere Apps sind gesperrt, damit nur das Dashboard sichtbar ist.

Lege zuerst eine Admin-PIN fest, sonst kommst du später nur mit Mühe wieder in die Einstellungen:

1. **Other Settings → Remote Admin / Kiosk PIN** (Name je nach Version): eine PIN festlegen und **aufschreiben**.
2. **Kiosk Mode → Enable Kiosk Mode** einschalten.
3. **Web Content Settings → Fullscreen / Hide Status Bar / Hide Navigation Bar** aktivieren.
4. **Kiosk Mode → Disable Status Bar / Lock Safe Mode** einschalten, soweit angeboten.
5. Zurückkommen in die Einstellungen: Mit der Admin-PIN (im Kiosk-Modus meist per Fingergeste, z. B. fünf Tipper oben links oder Wischgeste vom Rand).

## 4. Autostart nach Neustart

1. **Device Management → Start on Boot** einschalten.
2. Test: Tablet neu starten, Fully muss ohne dein Zutun starten und das Dashboard zeigen.

## 5. Webspeicher darf beim Neuladen nicht gelöscht werden (wichtig)

Dort liegen der Token und die lokale Markierung. Wird er gelöscht, ist die Synchronisierung nach dem nächsten Neuladen aus.

1. **Web Content Settings:** Prüfe, dass **Clear Cache / Clear Cookies / Clear Web Storage / Delete Local Storage** auf **Aus** stehen.
2. **Web Auto Reload** (Abschnitt 6) lädt nur neu, löscht nichts. Wenn dort eine Option zum Löschen angeboten wird, **Aus**.
3. Test: Nach Abschnitt 2 die Seite per Neuladen aktualisieren (Fully-Menü → **Reload**). Die Stand-Zeile zeigt weiter „Sync: …“.

## 6. Bildschirm an und regelmäßiges Neuladen

- **Display → Keep Screen On** einschalten. Das Display bleibt an, solange Fully läuft; die Aus-Zeiten steuert der Zeitplan (Abschnitt 7).
- **Display → Screen Brightness:** niedrig bis mittel einstellen (schont Display und Akku). Nachts nicht nötig, siehe Zeitplan.
- **Web Auto Reload → Reload on Idle** o. Ä.: Alle 6 bis 12 Stunden neu laden (z. B. 21600 Sekunden). Das ist die Rückfallebene, falls die Seite hängen bleibt, und holt neue Versionen von GitHub Pages. Vermeide ein Neuladen alle paar Minuten, die App aktualisiert sich selbst.
- **Reload on Network Reconnect** (falls vorhanden) einschalten.

## 7. Display-Zeitplan (benötigt Plus)

Vorschlag aus Abschnitt 6 der Architektur: abends etwa 17:00 bis 22:00 Uhr (Abend-Warnung ab 20:00 Uhr), morgens etwa 5:30 bis 10:30 Uhr (Warnung bis 12:00 Uhr, Leerung meist vormittags).

1. **Device Management → Screen Off Timer / Schedule** (Plus). Zwei Zeitfenster anlegen: Display **an** 05:30 bis 10:30 und 17:00 bis 22:00, sonst **aus**.
2. Die Zeiten sind Vorschläge, passe sie an deinen Tagesablauf an.
3. Test: Mindestens einen Tag beobachten, ob das Display zu den Zeiten an- und ausgeht.

## 8. Ohne Plus: Ersatz

Ohne Plus gibt es keinen Zeitplan in Fully. Möglichkeiten (du entscheidest, die App steuert das Display nicht):

- **Steckdose mit Zeitschaltuhr** für das Ladegerät in Kombination mit einem niedrigen Display-Timeout im Fire-OS-Menü. Das Dashboard ist dann nur sichtbar, wenn das Tablet Strom und eingeschaltetes Display hat.
- **Display dauerhaft an** mit niedriger Helligkeit. Einfach, aber der höchste Stromverbrauch und mehr Verschleiß.

## 9. Bewegungserkennung (optional, benötigt Plus)

Die Frontkamera weckt das Display bei Bewegung. Die Kamera läuft dafür dauerhaft und die Zuverlässigkeit auf dem alten Gerät ist offen. Der Zeitplan bleibt die Basis.

1. **Motion Detection (Plus) → Enable Visual Motion Detection** einschalten (Kamerazugriff erlauben).
2. Statt des **Screen Off Timers** den **Screensaver** nutzen (Abschnitt 9a), damit das Display nach der Bewegung wieder dunkel wird.
3. Empfindlichkeit mit **Motion Sensitivity** so einstellen, dass es bei normaler Bewegung im Raum reagiert, aber nicht dauernd.
4. Beobachte im Dauertest, ob es Fehlauslöser gibt oder das Display verpasst wird. Stören die Ergebnisse, schaltest du es wieder aus.

## 9a. Dunkler Screensaver statt „Display aus“ (getestet, funktioniert)

Schaltet Fully das Display mit dem **Screen Off Timer** wirklich aus, landest du beim Aufwecken auf dem Sperrbildschirm von Fire OS, und Fully kann ihn nicht überspringen. Besser ist der Screensaver: Für Android bleibt der Bildschirm „an“, es gibt also keine Sperre, und die Bewegungserkennung blendet den Screensaver einfach aus.

1. **Screensaver** in den Fully-Einstellungen suchen: Timer auf die gewünschte Zeit, **Helligkeit 0** und ein schwarzer Hintergrund (Wallpaper-URL leer oder schwarz).
2. **Screen Off Timer** ausgeschaltet lassen.
3. Bewegungserkennung wie in Abschnitt 9 aktivieren.

Bestätigt am 3. Dezember 2026 auf dem Fire HD 10: Der dunkle Screensaver funktioniert, die Bewegung weckt ohne Sperrbildschirm. Nachteil: Das Panel verbraucht etwas mehr Strom als bei echtem Display-Aus. Beobachte im Dauertest den Akku (`docs/dauertest.md`, Punkt 9).

## 10. Akku schonen

Ein dauerhaft geladenes Tablet belastet den Akku. Eine schaltbare Steckdose mit Zeitplan (z. B. täglich nur einige Stunden Ladung) mildert das. Das Gerät muss trotzdem genug Strom haben, um die Anzeigezeiten zu überstehen. Teste ein bis zwei Tage, dass der Akku nicht leer läuft.

## 11. Prüfen

- [ ] Start-URL ohne Token gesetzt
- [ ] Token einmal übergeben, Stand-Zeile zeigt „Sync: …“
- [ ] Kiosk-Modus und Vollbild an, Admin-PIN notiert
- [ ] Autostart: Neustart bringt das Dashboard von selbst
- [ ] Webspeicher wird nicht gelöscht (Neuladen behält den Sync)
- [ ] Auto-Reload alle 6 bis 12 Stunden
- [ ] Zeitplan (nur mit Plus) oder Ersatz eingerichtet
- [ ] Bewegungserkennung entschieden (an oder aus)
- [ ] Steckdose / Akku entschieden

Weiter mit `docs/dauertest.md`.
