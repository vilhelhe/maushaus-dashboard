// Kalender des Moduls Müll: .ics-Text holen, parsen, den vier Müllarten zuordnen.
//
// Der Abruf kommt als Funktion von außen herein (ladeKalender), damit dieses Modul
// weder Token noch Worker-Adresse kennt (die Anbindung folgt in Schritt 8).
// parseKalender ist eine reine Funktion: Text rein, Daten raus, kein DOM, kein Netz.
//
// Datumswerte sind immer reine Datumstexte "JJJJ-MM-TT" (auch als Vergleichsschlüssel,
// weil sich solche Texte richtig sortieren lassen). Es wird nie nach UTC umgerechnet.
// Ganztagstermine (DTSTART;VALUE=DATE) haben ohnehin keine Uhrzeit. Bei Terminen mit
// Uhrzeit zählt das Datum, wie es im Kalender steht (lokale Felder, keine Umrechnung).

// SUMMARY (ohne Leerzeichen am Rand) -> interner Schlüssel. Alles andere wird ignoriert.
export var ZUORDNUNG = {
  'Gelber Sack': 'gelb',
  'Hausmüll': 'rest',
  'Bioabfall': 'bio',
  'Papiermüll': 'papier',
};

export var ARTEN = ['gelb', 'rest', 'bio', 'papier'];

// Endlose Wiederholungsregeln werden nur bis zu diesem Datum aufgelöst (Standard: weit weg),
// zusätzlich hart begrenzt, damit eine kaputte Regel die Seite nie einfrieren kann.
var STANDARD_BIS = '2100-12-31';
var MAX_TERMINE_PRO_EREIGNIS = 3000;

function zweistellig(n) {
  return n < 10 ? '0' + n : String(n);
}

// ICAL.Time -> "JJJJ-MM-TT" (ohne Zeitzonen-Umrechnung)
function datumText(t) {
  return t.year + '-' + zweistellig(t.month) + '-' + zweistellig(t.day);
}

function holeICAL() {
  if (typeof window !== 'undefined' && window.ICAL) return window.ICAL;
  throw new Error('ical.js ist nicht geladen');
}

// Alle Termine der vier Müllarten aus dem .ics-Text.
// Rückgabe: { termine: { gelb: [...], rest: [...], bio: [...], papier: [...] } }
// mit je einer aufsteigend sortierten Liste ohne Doppelte. Wirft einen Fehler, wenn der
// Text kein Kalender ist oder keinen einzigen Müll-Termin enthält (z. B. eine Fehlerseite
// des Anbieters): dann soll der Aufrufer den Cache behalten statt "alles inaktiv" zu zeigen.
// ICAL: die ical.js-Bibliothek (Standard: window.ICAL, in Tests von außen übergeben).
export function parseKalender(icsText, optionen, ICAL) {
  var opt = optionen || {};
  var bis = opt.bis || STANDARD_BIS;
  var lib = ICAL || holeICAL();

  var wurzel = new lib.Component(lib.parse(icsText));
  var vevents = wurzel.getAllSubcomponents('vevent');

  // Pro UID: der Haupttermin (ggf. mit Wiederholungsregel) und seine Einzeländerungen
  // (RECURRENCE-ID). Eine Änderung ohne Haupttermin gilt als eigener Termin.
  var haupt = {};
  var aenderungen = [];
  var einzel = [];
  vevents.forEach(function (ve) {
    var ev = new lib.Event(ve);
    if (ev.isRecurrenceException()) {
      aenderungen.push(ev);
    } else {
      haupt[ev.uid || ('ohne-uid-' + einzel.length)] = ev;
      einzel.push(ev);
    }
  });
  aenderungen.forEach(function (ex) {
    var meister = haupt[ex.uid];
    if (meister) {
      meister.relateException(ex);
    } else {
      einzel.push(ex);
    }
  });

  var sammlung = {};
  ARTEN.forEach(function (a) { sammlung[a] = {}; });

  function nimm(summary, startDatum) {
    var art = ZUORDNUNG[(summary || '').trim()];
    if (art) sammlung[art][datumText(startDatum)] = true;
  }

  einzel.forEach(function (ev) {
    if (ev.isRecurrenceException()) {
      nimm(ev.summary, ev.startDate);
      return;
    }
    var it = ev.iterator();
    var t;
    var n = 0;
    // Der Iterator wendet RRULE, RDATE und EXDATE an. getOccurrenceDetails tauscht
    // einen Wiederholungstermin gegen seine Einzeländerung (verschoben, umbenannt) aus.
    while ((t = it.next()) && n < MAX_TERMINE_PRO_EREIGNIS) {
      n++;
      if (datumText(t) > bis) break;
      var d = ev.getOccurrenceDetails(t);
      nimm(d.item.summary, d.startDate);
    }
  });

  var termine = {};
  var gesamt = 0;
  ARTEN.forEach(function (a) {
    termine[a] = Object.keys(sammlung[a]).sort();
    gesamt += termine[a].length;
  });
  if (gesamt === 0) throw new Error('Der Kalender enthält keine Müll-Termine');

  return { termine: termine };
}

// Holt den Text über die hereingereichte Funktion (liefert ein Promise auf den .ics-Text)
// und parst ihn. Schlägt beides fehl, lehnt das Promise ab.
export function ladeKalender(holeText, optionen, ICAL) {
  return Promise.resolve().then(function () {
    return holeText();
  }).then(function (text) {
    return parseKalender(text, optionen, ICAL);
  });
}

// Nächster Termin der Müllart am oder nach heuteIso ("JJJJ-MM-TT"), sonst null.
export function naechsterTermin(termine, art, heuteIso) {
  var liste = termine[art] || [];
  for (var i = 0; i < liste.length; i++) {
    if (liste[i] >= heuteIso) return liste[i];
  }
  return null;
}

// Letzter bekannter Termin der Müllart, sonst null. Ist naechsterTermin null, aber
// letzterTermin nicht, ist der Kalender zu Ende ("Kalender endet am TT.MM.").
export function letzterTermin(termine, art) {
  var liste = termine[art] || [];
  return liste.length ? liste[liste.length - 1] : null;
}
