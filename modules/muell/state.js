// Zustandslogik der Müll-Kacheln: reine Funktionen, kein DOM, kein localStorage, keine Uhr.
// Die Uhrzeit kommt von außen herein (jetzt), damit sich alles mit Node testen lässt.
//
// Datumswerte sind reine Datumstexte "JJJJ-MM-TT" (wie in calendar.js), nie UTC-Umrechnung.

import { naechsterTermin, letzterTermin } from './calendar.js';
import { ABEND_WARNUNG_AB, MORGEN_WARNUNG_BIS, ZEITZONE } from './config.js';

function zweistellig(n) {
  return n < 10 ? '0' + n : String(n);
}

// "JJJJ-MM-TT" -> Tageszahl (Tage seit 1970). Date.UTC kennt keine Sommerzeit, deshalb
// ist der Abstand zweier Datumstexte immer eine ganze Zahl von Tagen.
function tageszahl(iso) {
  var t = iso.split('-');
  return Math.round(Date.UTC(+t[0], +t[1] - 1, +t[2]) / 86400000);
}

// Anzahl Tage von a bis b (beides "JJJJ-MM-TT"); b nach a ergibt eine positive Zahl.
export function tageZwischen(a, b) {
  return tageszahl(b) - tageszahl(a);
}

// "2026-12-31" -> "31.12."
function kurzDatum(iso) {
  var t = iso.split('-');
  return t[2] + '.' + t[1] + '.';
}

function inTagen(n) {
  return n === 1 ? 'in 1 Tag' : 'in ' + n + ' Tagen';
}

// Date -> { datum: "JJJJ-MM-TT", stunde: 0..23 } in der Zeitzone Europe/Berlin,
// unabhängig von der Zeitzone des Geräts oder Rechners.
export function berlinJetzt(date) {
  var text = new Intl.DateTimeFormat('en-US', {
    timeZone: ZEITZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hour12: false,
  }).format(date);
  // z. B. "12/03/2026, 20" (manche Engines schreiben Mitternacht als 24)
  var m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+)/.exec(text);
  if (!m) throw new Error('Unerwartetes Datumsformat: ' + text);
  return { datum: m[3] + '-' + zweistellig(+m[1]) + '-' + zweistellig(+m[2]), stunde: (+m[4]) % 24 };
}

function ergebnis(state, termin, tage, status, hinweis, besonderheit) {
  return {
    state: state,          // einer der sechs States
    termin: termin,        // nächster Abholtag oder null
    tage: tage,            // Tage bis dahin oder null
    status: status,        // fetter Text der Kachel
    hinweis: hinweis,      // kleine Zeile ('' = keine)
    besonderheit: besonderheit || null, // null, 'kalenderende' oder 'keine-daten'
  };
}

// Zustand einer Kachel.
//   termine:      { gelb: [...], ... } aus parseKalender, oder null ohne Daten
//   art:          'gelb' | 'rest' | 'bio' | 'papier'
//   jetzt:        { datum: "JJJJ-MM-TT", stunde: 0..23 } (siehe berlinJetzt)
//   rausgestellt: gespeichertes Abholdatum der Markierung oder null
export function kachelZustand(termine, art, jetzt, rausgestellt) {
  var liste = termine && termine[art];
  if (!liste || !liste.length) {
    return ergebnis('inactive', null, null, 'Keine Daten', '', 'keine-daten');
  }

  var heute = jetzt.datum;
  var termin = naechsterTermin(termine, art, heute);
  if (termin === null) {
    return ergebnis('inactive', null, null,
      'Kalender endet am ' + kurzDatum(letzterTermin(termine, art)), '', 'kalenderende');
  }

  var tage = tageZwischen(heute, termin);
  if (tage > 1) return ergebnis('inactive', termin, tage, inTagen(tage), '');

  var wort = tage === 0 ? 'Heute' : 'Morgen';

  // Rausgestellt hat Vorrang vor allen Uhrzeiten. Die Markierung zählt nur für genau
  // dieses Abholdatum: eine alte oder verschobene Markierung wird so von selbst ignoriert.
  if (rausgestellt === termin) return ergebnis('done', termin, tage, wort, 'Draußen');

  if (tage === 1) {
    if (jetzt.stunde >= ABEND_WARNUNG_AB) {
      return ergebnis('warning-evening', termin, tage, 'Morgen', 'Noch nicht draußen');
    }
    return ergebnis('tomorrow', termin, tage, 'Morgen', '');
  }

  if (jetzt.stunde < MORGEN_WARNUNG_BIS) {
    return ergebnis('warning-morning', termin, tage, 'Heute', 'Jetzt rausstellen');
  }

  // Verpasst: Hinweis auf die Abholung danach
  var danach = naechsterTermin(termine, art, morgenVon(heute));
  var hinweis = danach === null
    ? 'Kalender endet am ' + kurzDatum(letzterTermin(termine, art))
    : 'Nächste ' + inTagen(tageZwischen(heute, danach));
  return ergebnis('missed', termin, tage, 'Verpasst', hinweis);
}

// Der Tag nach heute ("JJJJ-MM-TT"), ohne Sommerzeit-Fallen (siehe tageszahl)
function morgenVon(heute) {
  var d = new Date((tageszahl(heute) + 1) * 86400000);
  return d.getUTCFullYear() + '-' + zweistellig(d.getUTCMonth() + 1) + '-' + zweistellig(d.getUTCDate());
}
