// Markierung "rausgestellt", Kalender-Cache und Stand-Zeile: reine Funktionen,
// kein DOM, kein localStorage (den Speicher reicht der Kern als ctx.store herein).
// Die Uhrzeit kommt immer von außen (jetzt als Date), damit sich alles mit Node testen lässt.
//
// Eintrag der Markierung (Abschnitt 14): { pickup: "JJJJ-MM-TT", done: true|false, updatedAt: Millisekunden }

import { tageZwischen, berlinJetzt, kachelZustand } from './state.js';
import { ARTEN } from './calendar.js';
import { STAND_ALT_STUNDEN, SYNC_ALT_MINUTEN, KALENDER_MIN_VORLAUF_TAGE, ZEITZONE } from './config.js';

var DATUM = /^\d{4}-\d{2}-\d{2}$/;

// Gilt die Markierung für diesen Abholtermin? Nur dann, wenn sie ausdrücklich done: true
// trägt und genau dieses Datum meint. Eine alte oder verschobene Markierung zählt nicht.
export function istRausgestellt(eintrag, termin) {
  return !!(eintrag && typeof eintrag === 'object' && termin &&
    eintrag.done === true && eintrag.pickup === termin);
}

// Neuer Eintrag. done ist immer ein ausdrücklicher Wert, nie "umschalten" (so verlangt es
// der Abgleich mit dem Worker: ein doppelt gesendetes Tippen ändert dann nichts).
// updatedAt in Millisekunden, wie der Worker es schreibt (ältere ISO-Texte versteht der Abgleich noch).
export function neuerEintrag(termin, done, jetzt) {
  return { pickup: termin, done: done === true, updatedAt: jetzt.getTime() };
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
  // bis (nur bei abgeschnittenem Kalender): fehlt oder ist unbrauchbar -> null
  var bis = typeof roh.bis === 'string' && DATUM.test(roh.bis) ? roh.bis : null;
  return { termine: termine, geladenAm: roh.geladenAm, bis: bis };
}

// Welche Maus darf die Fläche gerade überdecken? Reine Funktion, im Zweifel 'aktiv' (keine Maus).
//   daten:  { termine, geladenAm } oder null
//   jetzt:  Date
//   raus:   { gelb: "JJJJ-MM-TT" | null, ... } Abholdatum der Markierung je Müllart (optional)
// 'ruhig':    alle vier Kacheln inactive
// 'erledigt': mindestens eine Kachel done, alle übrigen inactive (kein offener, kein verpasster Termin)
// 'aktiv':    sonst, auch ohne Daten, bei Kalenderende oder wenn der Kalenderstand älter als
//             STAND_ALT_STUNDEN ist (dann weiß man nicht, ob die Anzeige stimmt).
export function mausLage(daten, jetzt, raus) {
  if (!daten || !daten.termine) return 'aktiv';
  var geladen = new Date(daten.geladenAm || NaN).getTime();
  if (isNaN(geladen) || jetzt.getTime() - geladen > STAND_ALT_STUNDEN * 3600000) return 'aktiv';
  var berlin = berlinJetzt(jetzt);
  var markiert = raus || {};
  var alleInaktiv = true;
  for (var i = 0; i < ARTEN.length; i++) {
    var z = kachelZustand(daten.termine, ARTEN[i], berlin, markiert[ARTEN[i]] || null);
    if (z.besonderheit !== null) return 'aktiv';
    if (z.state === 'done') alleInaktiv = false;
    else if (z.state !== 'inactive') return 'aktiv';
  }
  return alleInaktiv ? 'ruhig' : 'erledigt';
}

// Hat der Müll gerade nichts zu melden? Nur dann darf der Kern die Fläche überdecken (Overlay
// über dem Müll, siehe Abschnitt "Modul Fotos"). Ohne Markierungen gerechnet, siehe mausLage.
export function istRuhig(daten, jetzt) {
  return mausLage(daten, jetzt, null) === 'ruhig';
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
// bis (optional): Datum, bis zu dem ein abgeschnittener Kalender reicht. Unter
// KALENDER_MIN_VORLAUF_TAGE Vorlauf wird die Zeile auffällig und nennt das Datum.
export function standZeile(geladenAm, jetzt, bis) {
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
  var text = 'Stand: ' + wann + ' ' + uhrzeit(d);
  if (typeof bis === 'string' && DATUM.test(bis) && tageZwischen(berlinJetzt(jetzt).datum, bis) < KALENDER_MIN_VORLAUF_TAGE) {
    alt = true;
    text += ' · Kalender nur bis ' + bis.slice(8) + '.' + bis.slice(5, 7) + '.';
  }
  return { text: text, art: alt ? 'alt' : 'frisch' };
}

// Stand-Zeile um die Synchronisierung ergänzen (Abschnitt 14).
//   stand: Ergebnis von standZeile ({ text, art })
//   sync:  ctx.sync() = { aktiv, letzteAm, gestartetAm, ausstehend } oder null (Modul ohne Sync-Auskunft)
//   jetzt: Date
// Ohne Token oder nach 401 steht dort "Synchronisierung aus" (unaufdringlich, die App läuft lokal).
// Auffällig ("alt") wird die Zeile, wenn die letzte Synchronisierung über SYNC_ALT_MINUTEN
// zurückliegt (ohne bisherigen Erfolg zählt der Start) oder eine Änderung nicht gesendet ist.
// Eine schlechtere Art aus der Kalender-Zeile (fehler) bleibt erhalten.
export function standMitSync(stand, sync, jetzt) {
  if (!sync) return stand;
  if (!sync.aktiv) return { text: stand.text + ' · Synchronisierung aus', art: stand.art };
  var seit = sync.letzteAm || sync.gestartetAm || null;
  var alt = !!seit && jetzt.getTime() - seit.getTime() > SYNC_ALT_MINUTEN * 60000;
  var teil = sync.letzteAm ? 'Sync: ' + uhrzeit(sync.letzteAm) : alt ? 'Sync: nicht erreichbar' : 'Sync: läuft an';
  if (sync.ausstehend > 0) teil += ', Änderung noch nicht gesendet';
  var art = stand.art === 'fehler' ? 'fehler' : alt ? 'alt' : stand.art;
  return { text: stand.text + ' · ' + teil, art: art };
}
