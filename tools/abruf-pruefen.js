// Prüfskript (Schritt 4): holt den echten Kalender über den Worker und parst ihn.
// Läuft in Node (18+), nicht in der App. Gibt nur Zahlen und Daten aus, nie den Rohtext
// und nie das Token.
//
// Aufruf im Terminal (das Token wird nicht angezeigt und landet nicht in der History):
//   read -rs SYNC_TOKEN; export SYNC_TOKEN
//   node tools/abruf-pruefen.js
// Optional: WORKER_URL=https://... node tools/abruf-pruefen.js

import { createRequire } from 'node:module';
import { parseKalender, ARTEN } from '../modules/muell/calendar.js';

var ICAL = createRequire(import.meta.url)('../vendor/ical-1.5.0.min.js');
var WORKER_URL = process.env.WORKER_URL || 'https://maushaus-worker.maushaus.workers.dev';
var TOKEN = process.env.SYNC_TOKEN;

if (!TOKEN) {
  console.error('SYNC_TOKEN fehlt. Zuerst: read -rs SYNC_TOKEN; export SYNC_TOKEN');
  process.exit(1);
}

var NAMEN = { gelb: 'Gelber Sack', rest: 'Hausmüll', bio: 'Bioabfall', papier: 'Papiermüll' };

try {
  var res = await fetch(WORKER_URL + '/api/proxy/muell-ics', {
    headers: { Authorization: 'Bearer ' + TOKEN },
  });
  console.log('Antwort des Workers: HTTP ' + res.status);
  if (!res.ok) process.exit(2);
  var text = await res.text();
  console.log('Größe: ' + text.length + ' Zeichen');
  var k = parseKalender(text, null, ICAL);
  ARTEN.forEach(function (a) {
    var l = k.termine[a];
    console.log(NAMEN[a] + ': ' + l.length + ' Termine, erster ' + l[0] + ', letzter ' + l[l.length - 1]);
  });
} catch (e) {
  // Nur die Meldung, nie Header oder Adressen
  console.error('Fehler: ' + e.message);
  process.exit(3);
}
