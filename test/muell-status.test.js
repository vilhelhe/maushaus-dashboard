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

test('neuerEintrag: done immer ausdrücklich true/false, updatedAt als ISO', function () {
  var jetzt = new Date(Date.UTC(2026, 11, 3, 19, 0));
  assert.deepEqual(neuerEintrag('2026-12-04', true, jetzt),
    { pickup: '2026-12-04', done: true, updatedAt: '2026-12-03T19:00:00.000Z' });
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
  assert.deepEqual(c, roh);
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
