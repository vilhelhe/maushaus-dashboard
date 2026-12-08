import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeMaus } from '../modules/muell/maus.js';
import { mausLage } from '../modules/muell/status.js';

// Zeitgeber mit Handsteuerung: vor(ms) lässt die Zeit verstreichen.
function aufbau(pause) {
  var jetzt = 0;
  var geplant = [];
  var u = { gezeigt: [], aktuell: null };
  var zeitgeber = {
    setTimeout: function (fn, ms) { var t = { fn: fn, um: jetzt + ms, tot: false }; geplant.push(t); return t; },
    clearTimeout: function (t) { t.tot = true; },
  };
  u.vor = function (ms) {
    jetzt += ms;
    geplant.filter(function (t) { return !t.tot && t.um <= jetzt; }).forEach(function (t) { t.tot = true; t.fn(); });
  };
  u.maus = erzeugeMaus(function (art) { u.aktuell = art; u.gezeigt.push(art); }, zeitgeber, pause);
  return u;
}

test('ruhig: Maus sofort, Antippen blendet 20 Sekunden aus', function () {
  var u = aufbau(20);
  u.maus.setzeLage('ruhig');
  assert.equal(u.aktuell, 'ruhig');
  u.maus.tippe();
  assert.equal(u.aktuell, null);
  u.vor(19999);
  assert.equal(u.aktuell, null);
  u.vor(1);
  assert.equal(u.aktuell, 'ruhig');
});

test('erledigt beim ersten Zeichnen (Neuladen): sofort', function () {
  var u = aufbau(20);
  u.maus.setzeLage('erledigt');
  assert.equal(u.aktuell, 'erledigt');
});

test('letzte offene Tonne erledigt: Maus erst nach 20 Sekunden', function () {
  var u = aufbau(20);
  u.maus.setzeLage('aktiv');
  u.maus.setzeLage('erledigt');
  assert.equal(u.aktuell, null);
  u.vor(10000);
  u.maus.setzeLage('erledigt'); // Minutentakt zeichnet neu: die Pause läuft weiter
  assert.equal(u.aktuell, null);
  u.vor(9999);
  assert.equal(u.aktuell, null);
  u.vor(1);
  assert.equal(u.aktuell, 'erledigt');
});

test('Tonne wieder zurückgesetzt: Maus weg, beim nächsten Erledigen wieder 20 Sekunden Wartezeit', function () {
  var u = aufbau(20);
  u.maus.setzeLage('aktiv');
  u.maus.setzeLage('erledigt');
  u.vor(20000);
  assert.equal(u.aktuell, 'erledigt');
  u.maus.setzeLage('aktiv');
  assert.equal(u.aktuell, null);
  u.maus.setzeLage('erledigt');
  assert.equal(u.aktuell, null);
  u.vor(20000);
  assert.equal(u.aktuell, 'erledigt');
});

test('Wechsel zu aktiv beendet eine laufende Pause, kein spätes Auftauchen', function () {
  var u = aufbau(20);
  u.maus.setzeLage('aktiv');
  u.maus.setzeLage('erledigt');
  u.maus.setzeLage('aktiv');
  u.vor(60000);
  assert.equal(u.aktuell, null);
});

test('Antippen der erledigt-Maus: 20 Sekunden aus, dann wieder da', function () {
  var u = aufbau(20);
  u.maus.setzeLage('aktiv');
  u.maus.setzeLage('erledigt');
  u.vor(20000);
  u.maus.tippe();
  assert.equal(u.aktuell, null);
  u.vor(20000);
  assert.equal(u.aktuell, 'erledigt');
});

test('Antippen ohne sichtbare Maus tut nichts', function () {
  var u = aufbau(20);
  u.maus.setzeLage('aktiv');
  u.maus.tippe();
  u.maus.setzeLage('ruhig');
  assert.equal(u.aktuell, 'ruhig');
});

test('Wechsel erledigt zu ruhig (Mitternacht nach der Abholung): sofort', function () {
  var u = aufbau(20);
  u.maus.setzeLage('erledigt');
  u.maus.setzeLage('ruhig');
  assert.equal(u.aktuell, 'ruhig');
});

// ---- mausLage ----
function berlin(tag, stunde, minute) {
  return new Date(Date.UTC(2026, 11, tag, stunde - 1, minute || 0));
}
var TERMINE = { gelb: ['2026-12-10'], rest: ['2026-12-11'], bio: ['2026-12-12'], papier: ['2026-12-20'] };
function daten(geladen) { return { termine: TERMINE, geladenAm: geladen.toISOString() }; }

test('mausLage: ruhig, wenn nichts ansteht', function () {
  assert.equal(mausLage(daten(berlin(4, 10)), berlin(4, 10), {}), 'ruhig');
});

test('mausLage: erledigt, wenn die einzige anstehende Tonne draußen ist', function () {
  // 9.12. 10 Uhr: nur Gelb ist "morgen"
  assert.equal(mausLage(daten(berlin(9, 9)), berlin(9, 10), {}), 'aktiv');
  assert.equal(mausLage(daten(berlin(9, 9)), berlin(9, 10), { gelb: '2026-12-10' }), 'erledigt');
});

test('mausLage: eine offene Tonne verhindert erledigt', function () {
  // 10.12. 10 Uhr: Gelb heute, Rest morgen
  var raus = { gelb: '2026-12-10' };
  assert.equal(mausLage(daten(berlin(10, 9)), berlin(10, 10), raus), 'aktiv');
  assert.equal(mausLage(daten(berlin(10, 9)), berlin(10, 10), { gelb: '2026-12-10', rest: '2026-12-11' }), 'erledigt');
});

test('mausLage: verpasste Tonne (ab 12 Uhr am Abholtag) ist nicht erledigt', function () {
  assert.equal(mausLage(daten(berlin(10, 9)), berlin(10, 12), { rest: '2026-12-11' }), 'aktiv');
  assert.equal(mausLage(daten(berlin(10, 9)), berlin(10, 12), { gelb: '2026-12-10', rest: '2026-12-11' }), 'erledigt');
});

test('mausLage: Markierung für ein anderes Datum zählt nicht', function () {
  assert.equal(mausLage(daten(berlin(9, 9)), berlin(9, 10), { gelb: '2026-12-03' }), 'aktiv');
});

test('mausLage: Mitternacht nach der Abholung wird wieder ruhig', function () {
  var termine = { gelb: ['2026-12-10', '2026-12-24'], rest: ['2026-12-22'], bio: ['2026-12-23'], papier: ['2026-12-28'] };
  var d = { termine: termine, geladenAm: berlin(10, 20).toISOString() };
  var raus = { gelb: '2026-12-10' };
  assert.equal(mausLage(d, berlin(10, 23, 59), raus), 'erledigt');
  assert.equal(mausLage(d, berlin(11, 0, 0), raus), 'ruhig'); // Markierung vom Vortag zählt nicht mehr
});

test('mausLage: Kalender zu alt, ohne Daten oder zu Ende: keine Maus', function () {
  assert.equal(mausLage(daten(berlin(3, 10)), berlin(4, 10, 1), {}), 'aktiv');
  assert.equal(mausLage(null, berlin(4, 10), {}), 'aktiv');
  var ende = Object.assign({}, TERMINE, { bio: ['2026-12-01'] });
  assert.equal(mausLage({ termine: ende, geladenAm: berlin(4, 10).toISOString() }, berlin(4, 10), {}), 'aktiv');
});

test('mausLage: ohne Markierungsliste wie ohne Markierungen', function () {
  assert.equal(mausLage(daten(berlin(4, 10)), berlin(4, 10)), 'ruhig');
});
