// Aus den Stundenwerten von Open-Meteo die drei Tagesabschnitte berechnen: reine Funktionen,
// kein DOM, kein Netz, keine Uhr. Datum und Stunde sind Gerätezeit (Europe/Berlin) und
// kommen als Text bzw. Zahl herein, es wird nie nach UTC umgerechnet.

import { MORGEN_AB, ABSCHNITTE, STAND_ALT_STUNDEN, ZEITZONE } from './config.js';

// Rangfolge für "auffälligstes Wetter": je weiter hinten, desto wichtiger.
var RANG = ['klar', 'wolkig', 'bedeckt', 'nebel', 'niesel', 'regen-leicht', 'regen', 'regen-stark',
  'schnee', 'gewitter'];

function zahl(v) {
  return typeof v === 'number' && isFinite(v) ? v : null;
}

// Antwort von Open-Meteo -> Liste { datum, stunde, temp, gefuehlt, regen, niederschlag, code, tag }.
// Nur diese Felder werden gespeichert, die Koordinaten der Antwort bleiben außen vor.
export function leseStunden(antwort) {
  var h = antwort && antwort.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error('Unerwartete Wetterantwort');
  function wert(name, i) {
    return h[name] ? zahl(h[name][i]) : null;
  }
  return h.time.map(function (zeit, i) {
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):/.exec(zeit);
    if (!m) throw new Error('Unerwartete Zeitangabe');
    return {
      datum: m[1],
      stunde: Number(m[2]),
      temp: wert('temperature_2m', i),
      gefuehlt: wert('apparent_temperature', i),
      regen: wert('precipitation_probability', i),
      niederschlag: wert('precipitation', i),
      code: wert('weather_code', i),
      tag: wert('is_day', i) !== 0,
    };
  });
}

// WMO-Wettercode -> Art aus RANG, oder null bei unbekanntem Code.
export function wetterArt(code) {
  if (code === 0 || code === 1) return 'klar';
  if (code === 2) return 'wolkig';
  if (code === 3) return 'bedeckt';
  if (code === 45 || code === 48) return 'nebel';
  // 56/57 und 66/67 sind gefrierender Niesel bzw. Regen, 80 bis 82 Schauer.
  if (code >= 51 && code <= 57) return 'niesel';
  if (code === 61 || code === 80) return 'regen-leicht';
  if (code === 63 || code === 66 || code === 81) return 'regen';
  if (code === 65 || code === 67 || code === 82) return 'regen-stark';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'schnee';
  if (code >= 95 && code <= 99) return 'gewitter';
  return null;
}

// Glätte-Hinweis für eine Stunde: 'blitzeis' (gefrierender Niesel oder Regen laut Vorhersage),
// 'glaette' (eigene Faustregel: Schnee, Reifnebel oder Niederschlag bei höchstens 0 °C) oder null.
// null heißt nicht, dass es sicher nicht glatt ist (z. B. überfrierende Nässe).
export function glaette(s) {
  var code = s.code;
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'blitzeis';
  if (wetterArt(code) === 'schnee' || code === 48) return 'glaette';
  if (s.niederschlag > 0 && s.temp !== null && s.temp <= 0) return 'glaette';
  return null;
}

// Art + Tag/Nacht -> Name der Icon-Datei.
function symbol(art, tag) {
  if (art === 'klar') return tag ? 'sonne' : 'mond';
  if (art === 'wolkig') return tag ? 'wolkig' : 'wolkig-nacht';
  return art;
}

// "JJJJ-MM-TT" + 1 Tag. Date.UTC kennt keine Sommerzeit.
export function folgetag(iso) {
  var t = iso.split('-');
  return new Date(Date.UTC(+t[0], +t[1] - 1, +t[2] + 1)).toISOString().slice(0, 10);
}

// Auf ganze Grad runden; "+ 0" macht aus -0 eine 0.
function grad(v) {
  return v === null ? null : Math.round(v) + 0;
}

function abschnitt(def, stunden, vergangen) {
  var extrem = null; // Stunde mit der maßgeblichen gefühlten Temperatur
  var regen = null;
  var auffaellig = null; // { rang, art, tag }
  var hinweis = null; // 'blitzeis' geht vor 'glaette'
  stunden.forEach(function (s) {
    if (s.gefuehlt !== null && (extrem === null ||
        (def.extrem === 'min' ? s.gefuehlt < extrem.gefuehlt : s.gefuehlt > extrem.gefuehlt))) {
      extrem = s;
    }
    if (s.regen !== null && (regen === null || s.regen > regen)) regen = s.regen;
    var glatt = glaette(s);
    if (glatt === 'blitzeis' || (glatt && !hinweis)) hinweis = glatt;
    var art = wetterArt(s.code);
    var rang = RANG.indexOf(art);
    if (art !== null && (auffaellig === null || rang > auffaellig.rang)) {
      auffaellig = { rang: rang, art: art, tag: s.tag };
    }
  });
  return {
    key: def.key,
    name: def.name,
    vergangen: vergangen,
    gefuehlt: extrem ? grad(extrem.gefuehlt) : null,
    temp: extrem ? grad(extrem.temp) : null,
    regen: regen,
    symbol: auffaellig ? symbol(auffaellig.art, auffaellig.tag) : null,
    hinweis: hinweis,
  };
}

// Prognose für die Anzeige.
//   stunden: Liste aus leseStunden (auch aus dem Cache), oder null
//   jetzt:   { datum: "JJJJ-MM-TT", stunde: 0..23 }
// Ergebnis: { datum, istMorgen, abschnitte } oder null, wenn der angezeigte Tag fehlt ("Keine Daten").
export function prognose(stunden, jetzt) {
  var istMorgen = jetzt.stunde >= MORGEN_AB;
  var datum = istMorgen ? folgetag(jetzt.datum) : jetzt.datum;
  var tag = (stunden || []).filter(function (s) { return s.datum === datum; });
  if (!tag.length) return null;
  return {
    datum: datum,
    istMorgen: istMorgen,
    abschnitte: ABSCHNITTE.map(function (def) {
      var teil = tag.filter(function (s) { return s.stunde >= def.von && s.stunde <= def.bis; });
      return abschnitt(def, teil, !istMorgen && jetzt.stunde > def.bis);
    }),
  };
}

// Date -> { datum: "JJJJ-MM-TT", stunde, minute } in Europe/Berlin, unabhängig von der
// Zeitzone des Geräts. Bewusst eine eigene Funktion: Module kennen einander nicht.
export function berlinZeit(date) {
  var text = new Intl.DateTimeFormat('en-US', {
    timeZone: ZEITZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
  var m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+)/.exec(text);
  if (!m) throw new Error('Unerwartetes Datumsformat: ' + text);
  function zwei(n) { return n < 10 ? '0' + n : String(n); }
  // Manche Engines schreiben Mitternacht als 24.
  return { datum: m[3] + '-' + zwei(+m[1]) + '-' + zwei(+m[2]), stunde: (+m[4]) % 24, minute: m[5] };
}

// Cache aus dem Store prüfen: { stunden, geladenAm } oder null. Lieber "Keine Daten"
// als eine Anzeige aus kaputten Daten.
export function pruefeCache(roh) {
  if (!roh || typeof roh.geladenAm !== 'string' || isNaN(new Date(roh.geladenAm).getTime())) return null;
  if (!Array.isArray(roh.stunden) || !roh.stunden.length) return null;
  var gut = roh.stunden.every(function (s) {
    return !!s && typeof s.datum === 'string' && typeof s.stunde === 'number' && typeof s.tag === 'boolean' &&
      ['temp', 'gefuehlt', 'regen', 'niederschlag', 'code'].every(function (f) {
        return s[f] === null || typeof s[f] === 'number';
      });
  });
  return gut ? { stunden: roh.stunden, geladenAm: roh.geladenAm } : null;
}

// Stand-Zeile mit der vorgeschriebenen Quellenangabe (CC BY 4.0).
// art: 'frisch', 'alt' (über STAND_ALT_STUNDEN) oder 'fehler' (nichts anzuzeigen).
export function standZeile(geladenAm, jetzt, hatPrognose) {
  var quelle = ' · Open-Meteo.com';
  if (!geladenAm || !hatPrognose) return { text: 'Keine Wetterdaten' + quelle, art: 'fehler' };
  var d = new Date(geladenAm);
  var z = berlinZeit(d);
  var wann = z.datum === berlinZeit(jetzt).datum ? 'heute' : z.datum.slice(8) + '.' + z.datum.slice(5, 7) + '.';
  var uhr = (z.stunde < 10 ? '0' : '') + z.stunde + ':' + z.minute;
  var alt = jetzt.getTime() - d.getTime() > STAND_ALT_STUNDEN * 3600000;
  return { text: 'Stand: ' + wann + ' ' + uhr + quelle, art: alt ? 'alt' : 'frisch' };
}
