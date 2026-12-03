import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kachelZustand, berlinJetzt, tageZwischen } from '../modules/muell/state.js';

// Gelbe Tonne am 05.05.2026 und 19.05.2026 (Abholung heute = 2026-05-05)
var T = {
  gelb: ['2026-05-05', '2026-05-19'],
  rest: ['2026-05-05', '2026-05-12'],
  bio: ['2026-05-07'],
  papier: ['2026-12-31'],
};

function zustand(art, datum, stunde, raus, termine) {
  return kachelZustand(termine || T, art, { datum: datum, stunde: stunde }, raus || null);
}

test('inactive: in N Tagen', function () {
  var z = zustand('bio', '2026-05-04', 10); // 3 Tage
  assert.equal(z.state, 'inactive');
  assert.equal(z.status, 'in 3 Tagen');
  assert.equal(z.tage, 3);
  assert.equal(zustand('gelb', '2026-05-05', 12, null, { gelb: ['2026-05-07'] }).status, 'in 2 Tagen');
});

test('Abholung morgen ist nie inactive, sondern tomorrow', function () {
  var z = zustand('gelb', '2026-05-04', 10);
  assert.equal(z.state, 'tomorrow');
  assert.equal(z.status, 'Morgen');
});

test('19:59 ist tomorrow, 20:00 ist warning-evening', function () {
  assert.equal(zustand('gelb', '2026-05-04', 19).state, 'tomorrow');
  var z = zustand('gelb', '2026-05-04', 20);
  assert.equal(z.state, 'warning-evening');
  assert.equal(z.hinweis, 'Noch nicht draußen');
  assert.equal(zustand('gelb', '2026-05-04', 23).state, 'warning-evening');
});

test('11:59 ist warning-morning, 12:00 ist missed', function () {
  var w = zustand('gelb', '2026-05-05', 11);
  assert.equal(w.state, 'warning-morning');
  assert.equal(w.status, 'Heute');
  assert.equal(w.hinweis, 'Jetzt rausstellen');
  assert.equal(zustand('gelb', '2026-05-05', 12).state, 'missed');
  assert.equal(zustand('gelb', '2026-05-05', 23).state, 'missed');
});

test('missed zeigt die nächste Abholung relativ', function () {
  var z = zustand('gelb', '2026-05-05', 14);
  assert.equal(z.status, 'Verpasst');
  assert.equal(z.hinweis, 'Nächste in 14 Tagen');
  assert.equal(zustand('rest', '2026-05-05', 14).hinweis, 'Nächste in 7 Tagen');
  // 1 Tag Abstand: Einzahl
  var eins = zustand('gelb', '2026-05-05', 14, null, { gelb: ['2026-05-05', '2026-05-06'] });
  assert.equal(eins.hinweis, 'Nächste in 1 Tag');
});

test('missed ohne weiteren Termin: Kalender endet', function () {
  var z = zustand('papier', '2026-12-31', 15);
  assert.equal(z.state, 'missed');
  assert.equal(z.hinweis, 'Kalender endet am 31.12.');
});

test('Mitternacht: um 23:59 warning-evening, um 00:00 des Abholtags warning-morning', function () {
  assert.equal(zustand('gelb', '2026-05-04', 23).state, 'warning-evening');
  assert.equal(zustand('gelb', '2026-05-05', 0).state, 'warning-morning');
});

test('Mitternacht nach dem Abholtag: Markierung verfällt, Kachel inaktiv', function () {
  var raus = '2026-05-05';
  assert.equal(zustand('gelb', '2026-05-05', 23, raus).state, 'done');
  var z = zustand('gelb', '2026-05-06', 0, raus);
  assert.equal(z.state, 'inactive');
  assert.equal(z.status, 'in 13 Tagen');
});

test('rausgestellt hat Vorrang vor jeder Uhrzeit', function () {
  [[ '2026-05-04', 8, 'Morgen' ], [ '2026-05-04', 21, 'Morgen' ],
   [ '2026-05-05', 8, 'Heute' ], [ '2026-05-05', 15, 'Heute' ]].forEach(function (f) {
    var z = zustand('gelb', f[0], f[1], '2026-05-05');
    assert.equal(z.state, 'done');
    assert.equal(z.status, f[2]);
    assert.equal(z.hinweis, 'Draußen');
  });
});

test('Markierung auf anderem Datum (verschobener Termin) wird ignoriert', function () {
  // Termin wurde vom 05.05. auf 06.05. verschoben, die alte Markierung gilt nicht mehr
  var verschoben = { gelb: ['2026-05-06'] };
  var z = zustand('gelb', '2026-05-05', 20, '2026-05-05', verschoben);
  assert.equal(z.state, 'warning-evening');
  assert.equal(zustand('gelb', '2026-05-05', 20, '2026-05-06', verschoben).state, 'done');
});

test('mehrere Müllarten am selben Tag sind unabhängig', function () {
  var raus = '2026-05-05'; // nur gelb ist draußen
  assert.equal(zustand('gelb', '2026-05-05', 9, raus).state, 'done');
  assert.equal(zustand('rest', '2026-05-05', 9, null).state, 'warning-morning');
  assert.equal(zustand('bio', '2026-05-05', 9, null).state, 'inactive');
});

test('Monatswechsel: Abholung am 01.05., heute der 30.04.', function () {
  var t = { gelb: ['2026-05-01'] };
  assert.equal(tageZwischen('2026-04-30', '2026-05-01'), 1);
  assert.equal(zustand('gelb', '2026-04-30', 10, null, t).state, 'tomorrow');
  assert.equal(zustand('gelb', '2026-04-29', 10, null, t).status, 'in 2 Tagen');
});

test('Jahreswechsel: Abholung am 01.01., heute der 31.12.', function () {
  var t = { gelb: ['2026-12-31', '2027-01-01'] };
  assert.equal(zustand('gelb', '2026-12-31', 20, '2026-12-31', t).state, 'done');
  var z = zustand('gelb', '2026-12-31', 13, null, t);
  assert.equal(z.state, 'missed');
  assert.equal(z.hinweis, 'Nächste in 1 Tag');
  assert.equal(tageZwischen('2026-12-31', '2027-01-01'), 1);
  assert.equal(zustand('gelb', '2027-01-01', 8, null, t).state, 'warning-morning');
});

test('Schaltjahr: 28.02. auf 29.02.2028', function () {
  assert.equal(tageZwischen('2028-02-28', '2028-03-01'), 2);
});

test('Zeitumstellung ändert nichts an den Tagesabständen', function () {
  assert.equal(tageZwischen('2026-03-28', '2026-03-29'), 1); // Beginn Sommerzeit (23-Stunden-Tag)
  assert.equal(tageZwischen('2026-03-29', '2026-03-30'), 1);
  assert.equal(tageZwischen('2026-10-24', '2026-10-25'), 1); // Ende Sommerzeit (25-Stunden-Tag)
  assert.equal(tageZwischen('2026-10-25', '2026-10-26'), 1);
  var t = { rest: ['2026-03-30'] };
  assert.equal(zustand('rest', '2026-03-29', 12, null, t).state, 'tomorrow');
  t = { rest: ['2026-10-26'] };
  assert.equal(zustand('rest', '2026-10-25', 12, null, t).state, 'tomorrow');
});

test('berlinJetzt: Winter- und Sommerzeit, Mitternacht, Tageswechsel', function () {
  // Winter (UTC+1)
  assert.deepEqual(berlinJetzt(new Date('2026-12-03T19:59:00Z')), { datum: '2026-12-03', stunde: 20 });
  assert.deepEqual(berlinJetzt(new Date('2026-12-03T18:59:00Z')), { datum: '2026-12-03', stunde: 19 });
  // Sommer (UTC+2): 22:00 UTC ist schon Mitternacht des Folgetags
  assert.deepEqual(berlinJetzt(new Date('2026-05-04T22:00:00Z')), { datum: '2026-05-05', stunde: 0 });
  assert.deepEqual(berlinJetzt(new Date('2026-05-04T21:59:00Z')), { datum: '2026-05-04', stunde: 23 });
  // Jahreswechsel: 23:30 UTC am 31.12. ist 00:30 am 01.01. in Berlin
  assert.deepEqual(berlinJetzt(new Date('2026-12-31T23:30:00Z')), { datum: '2027-01-01', stunde: 0 });
});

test('berlinJetzt an den Umstellungstagen', function () {
  // 29.03.2026: um 01:00 UTC springt 02:00 auf 03:00
  assert.deepEqual(berlinJetzt(new Date('2026-03-29T00:59:00Z')), { datum: '2026-03-29', stunde: 1 });
  assert.deepEqual(berlinJetzt(new Date('2026-03-29T01:00:00Z')), { datum: '2026-03-29', stunde: 3 });
  // 25.10.2026: um 01:00 UTC springt 03:00 auf 02:00 zurück (02 Uhr kommt zweimal vor)
  assert.deepEqual(berlinJetzt(new Date('2026-10-25T00:30:00Z')), { datum: '2026-10-25', stunde: 2 });
  assert.deepEqual(berlinJetzt(new Date('2026-10-25T01:30:00Z')), { datum: '2026-10-25', stunde: 2 });
  assert.deepEqual(berlinJetzt(new Date('2026-10-25T02:00:00Z')), { datum: '2026-10-25', stunde: 3 });
});

test('Zusammenspiel: Gerätezeit 19:59 und 20:00 Berlin (Winter und Sommer)', function () {
  var t = { rest: ['2026-12-04'] };
  assert.equal(kachelZustand(t, 'rest', berlinJetzt(new Date('2026-12-03T18:59:00Z')), null).state, 'tomorrow');
  assert.equal(kachelZustand(t, 'rest', berlinJetzt(new Date('2026-12-03T19:00:00Z')), null).state, 'warning-evening');
  t = { rest: ['2026-07-02'] };
  assert.equal(kachelZustand(t, 'rest', berlinJetzt(new Date('2026-07-01T17:59:00Z')), null).state, 'tomorrow');
  assert.equal(kachelZustand(t, 'rest', berlinJetzt(new Date('2026-07-01T18:00:00Z')), null).state, 'warning-evening');
});

test('Kalender endet: kein künftiger Termin mehr', function () {
  var z = zustand('papier', '2027-01-02', 10);
  assert.equal(z.state, 'inactive');
  assert.equal(z.status, 'Kalender endet am 31.12.');
  assert.equal(z.besonderheit, 'kalenderende');
  assert.equal(z.termin, null);
  assert.equal(z.tage, null);
});

test('Keine Daten: ohne Kalender oder ohne Termine der Art', function () {
  [null, undefined, {}, { gelb: [] }].forEach(function (t) {
    var z = kachelZustand(t, 'gelb', { datum: '2026-05-05', stunde: 9 }, null);
    assert.equal(z.state, 'inactive');
    assert.equal(z.status, 'Keine Daten');
    assert.equal(z.besonderheit, 'keine-daten');
  });
  // Eine Markierung ohne Daten darf nie "done" ergeben
  assert.equal(kachelZustand(null, 'gelb', { datum: '2026-05-05', stunde: 9 }, '2026-05-05').state, 'inactive');
});

test('Normale Kacheln haben keine Besonderheit', function () {
  assert.equal(zustand('gelb', '2026-05-04', 10).besonderheit, null);
});
