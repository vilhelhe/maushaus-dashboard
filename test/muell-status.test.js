import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istRausgestellt, neuerEintrag, istVeraltet, pruefeCache, standZeile } from '../modules/muell/status.js';

// Berlin im Dezember = UTC+1, im Sommer UTC+2
var gut = { gelb: ['2026-12-04'], rest: [], bio: ['2026-12-10'], papier: [] };

test('Markierung zählt nur bei done: true und genau passendem Abholdatum', function () {
  assert.equal(istRausgestellt({ pickup: '2026-12-04', done: true }, '2026-12-04'), true);
  assert.equal(istRausgestellt({ pickup: '2026-12-04', done: false }, '2026-12-04'), false);
  assert.equal(istRausgestellt({ pickup: '2026-12-04', done: true }, '2026-12-11'), false); // verschoben/neuer Termin
  assert.equal(istRausgestellt({ pickup: '2026-12-04', done: 'ja' }, '2026-12-04'), false);
  assert.equal(istRausgestellt(undefined, '2026-12-04'), false);
  assert.equal(istRausgestellt({ pickup: '2026-12-04', done: true }, null), false);
});

test('neuerEintrag: done immer ausdrücklich true/false, updatedAt in Millisekunden', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 19, 0));
  assert.deepEqual(neuerEintrag('2026-12-04', true, jetzt),
    { pickup: '2026-12-04', done: true, updatedAt: jetzt.getTime() });
  assert.equal(neuerEintrag('2026-12-04', false, jetzt).done, false);
  assert.equal(neuerEintrag('2026-12-04', undefined, jetzt).done, false);
});

test('Umschalten zweimal: an, dann aus, immer ausdrücklich', function () {
  var jetzt = new Date();
  var e = neuerEintrag('2026-12-04', !istRausgestellt(undefined, '2026-12-04'), jetzt);
  assert.equal(istRausgestellt(e, '2026-12-04'), true);
  e = neuerEintrag('2026-12-04', !istRausgestellt(e, '2026-12-04'), jetzt);
  assert.equal(e.done, false);
  assert.equal(istRausgestellt(e, '2026-12-04'), false);
});

test('Reset: am Abholtag gilt die Markierung, ab Mitternacht danach ist sie veraltet', function () {
  var e = { pickup: '2026-12-04', done: true };
  assert.equal(istVeraltet(e, '2026-12-03'), false);
  assert.equal(istVeraltet(e, '2026-12-04'), false); // Abholtag selbst
  assert.equal(istVeraltet(e, '2026-12-05'), true);  // 00:00 am Folgetag
  assert.equal(istVeraltet({ pickup: '2026-12-31', done: true }, '2027-01-01'), true); // Jahreswechsel
});

test('unbrauchbare Einträge gelten als veraltet (werden aufgeräumt)', function () {
  assert.equal(istVeraltet(null, '2026-12-03'), true);
  assert.equal(istVeraltet('kaputt', '2026-12-03'), true);
  assert.equal(istVeraltet({ done: true }, '2026-12-03'), true);
  assert.equal(istVeraltet({ pickup: 'morgen', done: true }, '2026-12-03'), true);
});

test('Cache: gültige Form wird übernommen, Kopie statt Verweis', function () {
  var roh = { termine: gut, geladenAm: '2026-12-03T10:02:00.000Z' };
  var c = pruefeCache(roh);
  assert.deepEqual(c, { termine: gut, geladenAm: roh.geladenAm, bis: null });
  c.termine.gelb.push('x');
  assert.deepEqual(roh.termine.gelb, ['2026-12-04']);
});

test('Cache: beschädigte Formen ergeben null', function () {
  var ok = '2026-12-03T10:02:00.000Z';
  [null, undefined, 'x', 5, {}, { termine: gut }, { termine: gut, geladenAm: 'gestern' },
    { termine: null, geladenAm: ok }, { termine: { gelb: [] }, geladenAm: ok },
    { termine: { gelb: ['2026-12-04'], rest: 'x', bio: [], papier: [] }, geladenAm: ok },
    { termine: { gelb: ['4.12.2026'], rest: [], bio: [], papier: [] }, geladenAm: ok },
  ].forEach(function (roh) { assert.equal(pruefeCache(roh), null, JSON.stringify(roh)); });
});

test('Stand-Zeile: heute, gestern, älteres Datum (Berlin-Zeit)', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 15, 0)); // 16:00 Berlin
  var s = standZeile('2026-12-03T10:02:00.000Z', jetzt);
  assert.deepEqual(s, { text: 'Stand: heute 11:02', art: 'frisch' });
  assert.equal(standZeile('2026-12-02T19:00:00.000Z', jetzt).text, 'Stand: gestern 20:00');
  assert.equal(standZeile('2026-11-28T09:05:00.000Z', jetzt).text, 'Stand: 28.11. 10:05');
});

test('Stand-Zeile: Tag zählt in Berlin, nicht in UTC (23:30 UTC ist schon der nächste Tag)', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 10, 0)); // 11:00 Berlin
  var s = standZeile('2026-12-02T23:30:00.000Z', jetzt); // 00:30 am 3.12. in Berlin
  assert.equal(s.text, 'Stand: heute 00:30');
});

test('Stand-Zeile: Sommerzeit (UTC+2)', function () {
  var jetzt = new Date(Date.UTC(2026, 6, 1, 12, 0));
  assert.equal(standZeile('2026-07-01T09:02:00.000Z', jetzt).text, 'Stand: heute 11:02');
});

test('Stand-Zeile: genau 24 Stunden noch frisch, eine Minute mehr auffällig', function () {
  var geladen = '2026-12-02T10:00:00.000Z';
  assert.equal(standZeile(geladen, new Date('2026-12-03T10:00:00.000Z')).art, 'frisch');
  assert.equal(standZeile(geladen, new Date('2026-12-03T10:01:00.000Z')).art, 'alt');
});

test('Stand-Zeile: ohne oder mit unlesbarem Stand ein Fehler', function () {
  var jetzt = new Date();
  assert.equal(standZeile(null, jetzt).art, 'fehler');
  assert.equal(standZeile('quatsch', jetzt).art, 'fehler');
  assert.equal(standZeile(null, jetzt).text, 'Keine Daten: Kalender nicht geladen');
});

// ---------- standMitSync ----------
import { standMitSync } from '../modules/muell/status.js';

var STAND = { text: 'Stand: heute 11:02', art: 'frisch' };
var T = function (h, m) { return new Date(Date.UTC(2026, 11, 3, h - 1, m)); }; // Berlin im Dezember = UTC+1

test('standMitSync: ohne Auskunft bleibt die Zeile unverändert', function () {
  assert.deepEqual(standMitSync(STAND, null, T(12, 0)), STAND);
});

test('standMitSync: Synchronisierung aus, unaufdringlich', function () {
  var r = standMitSync(STAND, { aktiv: false, letzteAm: null, gestartetAm: T(11, 0), ausstehend: 0 }, T(12, 0));
  assert.deepEqual(r, { text: 'Stand: heute 11:02 · Synchronisierung aus', art: 'frisch' });
});

test('standMitSync: frische Synchronisierung bleibt unaufdringlich', function () {
  var r = standMitSync(STAND, { aktiv: true, letzteAm: T(11, 55), gestartetAm: T(8, 0), ausstehend: 0 }, T(12, 0));
  assert.deepEqual(r, { text: 'Stand: heute 11:02 · Sync: 11:55', art: 'frisch' });
});

test('standMitSync: genau 10 Minuten noch ruhig, danach auffällig', function () {
  var s = { aktiv: true, letzteAm: T(11, 50), gestartetAm: T(8, 0), ausstehend: 0 };
  assert.equal(standMitSync(STAND, s, T(12, 0)).art, 'frisch');
  assert.equal(standMitSync(STAND, s, T(12, 1)).art, 'alt');
});

test('standMitSync: noch nie synchronisiert, nach 10 Minuten seit Start auffällig', function () {
  var s = { aktiv: true, letzteAm: null, gestartetAm: T(11, 0), ausstehend: 0 };
  assert.deepEqual(standMitSync(STAND, s, T(11, 1)), { text: 'Stand: heute 11:02 · Sync: läuft an', art: 'frisch' });
  assert.deepEqual(standMitSync(STAND, s, T(11, 20)), { text: 'Stand: heute 11:02 · Sync: nicht erreichbar', art: 'alt' });
});

test('standMitSync: nicht gesendete Änderung wird genannt', function () {
  var r = standMitSync(STAND, { aktiv: true, letzteAm: T(11, 59), gestartetAm: T(8, 0), ausstehend: 1 }, T(12, 0));
  assert.match(r.text, /Änderung noch nicht gesendet/);
});

test('standMitSync: ein Fehler der Kalender-Zeile bleibt ein Fehler', function () {
  var r = standMitSync({ text: 'Keine Daten: Kalender nicht geladen', art: 'fehler' },
    { aktiv: true, letzteAm: T(11, 0), gestartetAm: T(8, 0), ausstehend: 0 }, T(12, 0));
  assert.equal(r.art, 'fehler');
});

test('Cache: bis wird übernommen, wenn es ein Datum ist, sonst null', function () {
  var ok = '2026-12-03T10:02:00.000Z';
  assert.equal(pruefeCache({ termine: gut, geladenAm: ok, bis: '2027-06-23' }).bis, '2027-06-23');
  assert.equal(pruefeCache({ termine: gut, geladenAm: ok, bis: 'bald' }).bis, null);
});

test('Stand-Zeile: abgeschnittener Kalender mit knappem Vorlauf ist auffällig und nennt das Datum', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 15, 0));
  var s = standZeile('2026-12-03T10:02:00.000Z', jetzt, '2026-12-31'); // 28 Tage Vorlauf
  assert.deepEqual(s, { text: 'Stand: heute 11:02 · Kalender nur bis 31.12.', art: 'alt' });
});

test('Stand-Zeile: genau 30 Tage Vorlauf und mehr bleiben unauffällig', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 15, 0));
  assert.equal(standZeile('2026-12-03T10:02:00.000Z', jetzt, '2027-01-02').art, 'frisch'); // 30 Tage
  assert.equal(standZeile('2026-12-03T10:02:00.000Z', jetzt, '2027-06-23').art, 'frisch');
  assert.equal(standZeile('2026-12-03T10:02:00.000Z', jetzt, null).art, 'frisch');
});
