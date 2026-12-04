import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leseStunden, wetterArt, glaette, folgetag, prognose } from '../modules/wetter/prognose.js';

// Ein Tag mit 24 Stunden: Temperatur = Stunde, gefühlt = Stunde - 2, Regen = Stunde.
function antwort(daten, aendern) {
  var h = { time: [], temperature_2m: [], apparent_temperature: [], precipitation_probability: [],
    precipitation: [], weather_code: [], is_day: [] };
  daten.forEach(function (datum) {
    for (var s = 0; s < 24; s++) {
      var w = { temp: s, gefuehlt: s - 2, regen: s, mm: 0, code: 0, tag: s >= 8 && s < 17 ? 1 : 0 };
      if (aendern) aendern(w, s, datum);
      h.time.push(datum + 'T' + (s < 10 ? '0' : '') + s + ':00');
      h.temperature_2m.push(w.temp);
      h.apparent_temperature.push(w.gefuehlt);
      h.precipitation_probability.push(w.regen);
      h.precipitation.push(w.mm);
      h.weather_code.push(w.code);
      h.is_day.push(w.tag);
    }
  });
  return { latitude: 1, longitude: 2, hourly: h };
}

var STUNDEN = leseStunden(antwort(['2026-12-31', '2027-01-01']));

function p(datum, stunde, stunden) {
  return prognose(stunden || STUNDEN, { datum: datum, stunde: stunde });
}

test('leseStunden: keine Koordinaten, unerwartete Antwort wirft', function () {
  assert.deepEqual(Object.keys(STUNDEN[0]).sort(),
    ['code', 'datum', 'gefuehlt', 'niederschlag', 'regen', 'stunde', 'tag', 'temp']);
  assert.throws(function () { leseStunden({ error: true }); });
});

test('Abschnitte: morgens/abends kälteste, mittags wärmste Stunde, höchstes Regenrisiko', function () {
  var a = p('2026-12-31', 5).abschnitte;
  assert.deepEqual(a.map(function (x) { return [x.gefuehlt, x.temp, x.regen]; }),
    [[4, 6, 10], [13, 15, 15], [15, 17, 21]]);
});

test('19 Uhr heute, 20 Uhr Folgetag, auch über den Jahreswechsel', function () {
  assert.equal(p('2026-12-31', 19).datum, '2026-12-31');
  assert.equal(p('2026-12-31', 19).istMorgen, false);
  assert.equal(p('2026-12-31', 20).datum, '2027-01-01');
  assert.equal(p('2026-12-31', 20).istMorgen, true);
  assert.equal(p('2027-01-01', 0).datum, '2027-01-01');
});

test('folgetag: Monatsende, Schaltjahr, Zeitumstellung', function () {
  assert.equal(folgetag('2026-02-28'), '2026-03-01');
  assert.equal(folgetag('2028-02-28'), '2028-02-29');
  assert.equal(folgetag('2027-03-27'), '2027-03-28');
  assert.equal(folgetag('2027-10-31'), '2027-11-01');
});

test('vergangene Abschnitte erst nach ihrer letzten Stunde, morgen nie', function () {
  function v(stunde) { return p('2026-12-31', stunde).abschnitte.map(function (x) { return x.vergangen; }); }
  assert.deepEqual(v(10), [false, false, false]);
  assert.deepEqual(v(11), [true, false, false]);
  assert.deepEqual(v(16), [true, true, false]);
  assert.deepEqual(v(20), [false, false, false]);
});

test('fehlender Tag oder keine Daten ergibt null', function () {
  assert.equal(p('2027-01-01', 20), null);
  assert.equal(p('2027-01-02', 8), null);
  assert.equal(prognose(null, { datum: '2026-12-31', stunde: 8 }), null);
});

test('fehlende Werte bleiben null, nie 0; -0 wird 0', function () {
  var leer = leseStunden(antwort(['2026-12-31'], function (w) {
    w.gefuehlt = null; w.regen = null; w.code = null;
  }));
  var a = p('2026-12-31', 5, leer).abschnitte[0];
  assert.deepEqual([a.gefuehlt, a.temp, a.regen, a.symbol], [null, null, null, null]);
  var kalt = leseStunden(antwort(['2026-12-31'], function (w) { w.gefuehlt = -0.2; w.temp = -0.4; }));
  assert.ok(Object.is(p('2026-12-31', 5, kalt).abschnitte[0].gefuehlt, 0));
});

test('Wettercodes: Niesel und drei Regenstufen', function () {
  var erwartet = { 3: 'bedeckt', 45: 'nebel', 51: 'niesel', 55: 'niesel', 57: 'niesel', 61: 'regen-leicht',
    63: 'regen', 65: 'regen-stark', 66: 'regen', 67: 'regen-stark', 80: 'regen-leicht', 81: 'regen',
    82: 'regen-stark', 85: 'schnee', 95: 'gewitter' };
  Object.keys(erwartet).forEach(function (code) {
    assert.equal(wetterArt(Number(code)), erwartet[code], 'Code ' + code);
  });
  assert.equal(wetterArt(1234), null);
});

test('auffälligstes Wetter gewinnt; nachts Mond', function () {
  var s = leseStunden(antwort(['2026-12-31'], function (w, stunde) {
    if (stunde === 8) w.code = 71;
    if (stunde === 9) w.code = 61;
    if (stunde === 18) w.code = 2;
  }));
  var a = p('2026-12-31', 5, s).abschnitte;
  assert.equal(a[0].symbol, 'schnee');
  assert.equal(a[1].symbol, 'sonne');
  assert.equal(a[2].symbol, 'wolkig-nacht');
  assert.equal(p('2026-12-31', 5).abschnitte[2].symbol, 'mond');
});

test('Glätte: Blitzeis nach Code, Faustregel bei Schnee, Reifnebel und Nässe bis 0 Grad', function () {
  function g(code, temp, mm) { return glaette({ code: code, temp: temp, niederschlag: mm }); }
  [56, 57, 66, 67].forEach(function (c) { assert.equal(g(c, 1, 0), 'blitzeis'); });
  [71, 77, 85, 86, 48].forEach(function (c) { assert.equal(g(c, 2, 0), 'glaette'); });
  assert.equal(g(61, 0, 0.2), 'glaette');
  assert.equal(g(61, 0.1, 0.2), null);
  assert.equal(g(3, -5, 0), null);
  assert.equal(g(61, null, 0.2), null);
  assert.equal(g(null, null, null), null);
});

test('Glätte-Hinweis je Abschnitt, Blitzeis geht vor', function () {
  var s = leseStunden(antwort(['2026-12-31'], function (w, stunde) {
    if (stunde === 7) w.code = 66;
    if (stunde === 8) w.code = 71;
    if (stunde === 18) w.code = 48;
    if (stunde === 16) w.code = 66; // zwischen den Abschnitten
  }));
  assert.deepEqual(p('2026-12-31', 5, s).abschnitte.map(function (x) { return x.hinweis; }),
    ['blitzeis', null, 'glaette']);
});
