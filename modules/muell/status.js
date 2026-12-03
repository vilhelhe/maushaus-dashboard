// Markierung "rausgestellt", Kalender-Cache und Stand-Zeile: reine Funktionen,
// kein DOM, kein localStorage (den Speicher reicht der Kern als ctx.store herein).
// Die Uhrzeit kommt immer von außen (jetzt als Date), damit sich alles mit Node testen lässt.
//
// Eintrag der Markierung (Abschnitt 14): { pickup: "JJJJ-MM-TT", done: true|false, updatedAt: ISO-Text }

import { tageZwischen, berlinJetzt } from './state.js';
import { ARTEN } from './calendar.js';
import { STAND_ALT_STUNDEN, ZEITZONE } from './config.js';

var DATUM = /^\d{4}-\d{2}-\d{2}$/;

// Gilt die Markierung für diesen Abholtermin? Nur dann, wenn sie ausdrücklich done: true
// trägt und genau dieses Datum meint. Eine alte oder verschobene Markierung zählt nicht.
export function istRausgestellt(eintrag, termin) {
  return !!(eintrag && typeof eintrag === 'object' && termin &&
    eintrag.done === true && eintrag.pickup === termin);
}

// Neuer Eintrag. done ist immer ein ausdrücklicher Wert, nie "umschalten" (so verlangt es
// der Abgleich mit dem Worker später: ein doppelt gesendetes Tippen ändert dann nichts).
export function neuerEintrag(termin, done, jetzt) {
  return { pickup: termin, done: done === true, updatedAt: jetzt.toISOString() };
}

// Ist der Eintrag abgelaufen (Abholdatum vor heute) oder unbrauchbar? Dann wird er gelöscht.
// Das ist der Mitternachts-Reset beim Aufräumen; angezeigt wird er ohnehin nicht mehr.
export function istVeraltet(eintrag, heute) {
  if (!eintrag || typeof eintrag !== 'object') return true;
  if (typeof eintrag.pickup !== 'string' || !DATUM.test(eintrag.pickup)) return true;
  return eintrag.pickup < heute;
}

// Cache aus dem Store prüfen. Gibt { termine, geladenAm } zurück oder null, wenn die Form
// nicht stimmt (beschädigt, von einer älteren Version, von Hand verändert).
// Lieber "Keine Daten" als eine Anzeige aus kaputten Daten.
export function pruefeCache(roh) {
  if (!roh || typeof roh !== 'object') return null;
  if (typeof roh.geladenAm !== 'string' || isNaN(new Date(roh.geladenAm).getTime())) return null;
  if (!roh.termine || typeof roh.termine !== 'object') return null;
  var termine = {};
  for (var i = 0; i < ARTEN.length; i++) {
    var liste = roh.termine[ARTEN[i]];
    if (!Array.isArray(liste)) return null;
    for (var j = 0; j < liste.length; j++) {
      if (typeof liste[j] !== 'string' || !DATUM.test(liste[j])) return null;
    }
    termine[ARTEN[i]] = liste.slice();
  }
  return { termine: termine, geladenAm: roh.geladenAm };
}

// Uhrzeit "HH:MM" in Berlin (die Engine liefert um Mitternacht teils "24:05").
function uhrzeit(date) {
  var text = new Intl.DateTimeFormat('en-US', {
    timeZone: ZEITZONE, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
  var m = /(\d+):(\d+)/.exec(text);
  if (!m) throw new Error('Unerwartetes Zeitformat: ' + text);
  var h = (+m[1]) % 24;
  return (h < 10 ? '0' : '') + h + ':' + m[2];
}

// Text und Art der Stand-Zeile.
//   geladenAm: ISO-Text des letzten erfolgreichen Ladens oder null
//   jetzt:     Date
// art: 'frisch' (unaufdringlich), 'alt' (über STAND_ALT_STUNDEN, auffällig), 'fehler' (keine Daten)
export function standZeile(geladenAm, jetzt) {
  var d = geladenAm ? new Date(geladenAm) : null;
  if (!d || isNaN(d.getTime())) {
    return { text: 'Keine Daten: Kalender nicht geladen', art: 'fehler' };
  }
  var tag = berlinJetzt(d).datum;
  var tage = tageZwischen(tag, berlinJetzt(jetzt).datum);
  var wann;
  if (tage === 0) wann = 'heute';
  else if (tage === 1) wann = 'gestern';
  else wann = tag.slice(8) + '.' + tag.slice(5, 7) + '.';
  var alt = jetzt.getTime() - d.getTime() > STAND_ALT_STUNDEN * 3600000;
  return { text: 'Stand: ' + wann + ' ' + uhrzeit(d), art: alt ? 'alt' : 'frisch' };
}
