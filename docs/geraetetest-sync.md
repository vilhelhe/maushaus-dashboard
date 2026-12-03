# Gerätetest Schritt 8: Handy und Tablet

Anleitung für den Test der Synchronisierung. Alles hier erledigst du selbst. Den Token tippst du nur im Terminal oder in der Adresszeile deiner Geräte ein, er gehört nie in einen Chat, ein Commit oder eine Datei im Repository.

## 1. Vorbereitung

1. **Worker ist deployt und kennt den Token.** Im Terminal prüfen (den Token gibst du unsichtbar ein, er bleibt nicht im Verlauf):

   ```bash
   read -rs SYNC_TOKEN && export SYNC_TOKEN
   ```

   Danach, mit deiner Worker-Adresse statt `<worker>`:

   ```bash
   curl -s -o /dev/null -w "ohne Token: %{http_code}\n" https://<worker>/api/state
   curl -s -o /dev/null -w "mit Token:  %{http_code}\n" -H "Authorization: Bearer $SYNC_TOKEN" https://<worker>/api/state
   ```

   Erwartet: `401` ohne Token und `200` mit Token. Am Ende `unset SYNC_TOKEN`.

   Gibt es `401` auch mit Token, ist das Secret ein anderes: `wrangler secret put SYNC_TOKEN` im Ordner `worker/` neu setzen.

2. **Worker-Adresse in die App eintragen:** In `app/config.js` bei `workerUrl` die Adresse setzen (ohne Schrägstrich am Ende), committen und auf `main` pushen. Die Adresse ist kein Geheimnis.

3. **Warten, bis GitHub Pages die neue Version ausliefert** (meist ein bis zwei Minuten). Die Seite einmal im Handy-Browser öffnen: Ohne Token steht unten „Synchronisierung aus“.

## 2. Token auf den Geräten einrichten (einmal pro Gerät)

**Handy:** Im Browser diese Adresse öffnen (Token von Hand eintippen oder aus dem Passwortmanager einfügen):

```text
https://vilhelhe.github.io/maushaus-dashboard/#token=<DEIN_TOKEN>
```

Die App speichert den Token und entfernt `#token=…` aus der Adresszeile. Unten steht jetzt „Sync: HH:MM“ statt „Synchronisierung aus“.

**Tablet (Fully Kiosk):**

1. In den Fully-Einstellungen unter „Web Content Settings“ die Start-URL kurz auf die Adresse mit `#token=…` setzen und die Seite neu laden.
2. Prüfen, dass unten „Sync: HH:MM“ steht.
3. Die Start-URL danach wieder auf die Adresse **ohne** Token zurücksetzen, damit der Token nicht in den Einstellungen stehen bleibt.
4. Prüfen, dass Fully den Webspeicher beim Neuladen nicht löscht (der Token liegt im `localStorage`). Nach einem Neuladen muss „Sync: …“ weiter dastehen.

## 3. Test

Antippen geht nur bei Kacheln mit Abholung heute oder morgen. Teste an einem Tag, an dem das so ist (sonst sind alle grau).

Der Worker-Speicher (KV) ist verzögert konsistent. Zwischen den Geräten sind bis zu etwa zwei Minuten normal.

| Test | Ablauf | Erwartet |
| --- | --- | --- |
| Handy zu Tablet | Auf dem Handy eine Kachel antippen (grüner Haken). | Auf dem Tablet erscheint der Haken spätestens nach zwei Minuten. |
| Tablet zu Handy | Auf dem Tablet dieselbe Kachel wieder antippen. | Auf dem Handy erscheint die Änderung nach spätestens zwei Minuten, wenn die Seite sichtbar ist, oder sofort beim Zurückkehren in die App. |
| Handy ohne Netz | Flugmodus an, Kachel antippen. | Der Haken bleibt sichtbar. In der Stand-Zeile steht „Änderung noch nicht gesendet“. |
| Nachreichen | Flugmodus aus. | Nach kurzer Zeit (spätestens eine Minute, oder beim Ereignis `online`) ist die Änderung auf dem Tablet. |
| Falscher Token | Auf dem Handy die Seite mit `#token=falsch` öffnen. | Sofort „Synchronisierung aus“ nach dem ersten Abruf, der lokale Stand bleibt. Danach mit dem richtigen Link wieder einrichten. |

## 4. Was die Stand-Zeile sagt

- `Sync: 11:05`: letzte erfolgreiche Synchronisierung, alles in Ordnung.
- `Sync: läuft an`: gerade gestartet, noch kein Abruf fertig.
- Gelb mit `Sync: nicht erreichbar` oder `Sync: 10:40` (älter als 10 Minuten): Worker oder Netz sind weg. Die Anzeige läuft mit dem lokalen Stand weiter.
- `Synchronisierung aus`: kein Token, keine Worker-Adresse in `app/config.js` oder der Worker hat den Token abgelehnt (401).

## 5. Wenn etwas nicht klappt

- Die Browser-Konsole (am Handy per USB-Debugging) zeigt Fehler. Token und Adressen schreibt die App nie in Logs.
- CORS-Fehler in der Konsole: `ALLOWED_ORIGIN` in `worker/wrangler.toml` muss genau `https://vilhelhe.github.io` sein (ohne Pfad), danach `wrangler deploy`.
- Ergebnis bitte zurückmelden, besonders alles, was von der Tabelle abweicht.
