import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  parseKalender, ladeKalender, naechsterTermin, letzterTermin,
} from '../modules/muell/calendar.js';

// ical.js ist ein klassisches Skript; in Node laden wir es per require (vendor/package.json: commonjs)
var ICAL = createRequire(import.meta.url)('../vendor/ical-1.5.0.min.js');

function parse(text, optionen) {
  return parseKalender(text, optionen, ICAL);
}

// Baut einen kleinen Kalender aus VEVENT-Blöcken (Zeilen ohne BEGIN/END)
function kalender(/* ereignisse */) {
  var teile = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//DE'];
  Array.prototype.slice.call(arguments).forEach(function (zeilen) {
    teile.push('BEGIN:VEVENT', 'DTSTAMP:20260101T000000Z');
    zeilen.forEach(function (z) { teile.push(z); });
    teile.push('END:VEVENT');
  });
  teile.push('END:VCALENDAR', '');
  return teile.join('\r\n');
}

function tag(uid, datum, summary, extra) {
  var d = datum.replace(/-/g, '');
  return ['UID:' + uid, 'DTSTART;VALUE=DATE:' + d, 'SUMMARY:' + summary].concat(extra || []);
}

var FIXTURE = readFileSync(new URL('./fixtures/muell.ics', import.meta.url), 'utf8');

test('Fixture: Zuordnung der vier Müllarten, Sonderfälle werden ignoriert', function () {
  var t = parse(FIXTURE).termine;
  assert.deepEqual(t.gelb, ['2026-11-05', '2026-11-19', '2026-12-03', '2026-12-17', '2026-12-31']);
  assert.deepEqual(t.rest, ['2026-11-12', '2026-11-26', '2026-12-10', '2026-12-23']);
  assert.deepEqual(t.bio, ['2026-11-06', '2026-11-20', '2026-12-04', '2026-12-18']);
  assert.deepEqual(t.papier, ['2026-11-20', '2026-12-18', '2026-12-30']);
  // Sonderabfall, Sperrmüll und Elektroschrott tauchen nirgends auf
  var alle = [].concat(t.gelb, t.rest, t.bio, t.papier);
  assert.equal(alle.indexOf('2026-12-08'), -1);
  assert.equal(alle.indexOf('2026-11-14'), -1);
  assert.equal(alle.indexOf('2026-11-28'), -1);
});

test('mehrere Müllarten am selben Tag', function () {
  var t = parse(FIXTURE).termine;
  assert.ok(t.bio.indexOf('2026-11-20') >= 0 && t.papier.indexOf('2026-11-20') >= 0);
  assert.ok(t.bio.indexOf('2026-12-18') >= 0 && t.papier.indexOf('2026-12-18') >= 0);
});

test('Leerzeichen am Rand der Bezeichnung werden abgeschnitten, Groß-/Kleinschreibung zählt', function () {
  var t = parse(kalender(
    tag('a', '2026-12-03', 'Gelber Sack  '),
    tag('b', '2026-12-04', ' Bioabfall'),
    tag('c', '2026-12-05', 'gelber sack'),
    tag('d', '2026-12-06', 'Gelber Sack extra')
  )).termine;
  assert.deepEqual(t.gelb, ['2026-12-03']);
  assert.deepEqual(t.bio, ['2026-12-04']);
});

test('Ganztagstermin bleibt ein reines Datum (keine Verschiebung durch Zeitzonen)', function () {
  // 1. des Monats und 31.12.: hier würde eine UTC-Umrechnung zuerst auffallen
  var t = parse(kalender(
    tag('a', '2026-12-01', 'Hausmüll'),
    tag('b', '2026-12-31', 'Hausmüll'),
    tag('c', '2027-01-01', 'Hausmüll')
  )).termine;
  assert.deepEqual(t.rest, ['2026-12-01', '2026-12-31', '2027-01-01']);
});

test('Wiederholungsregel über Monats- und Jahreswechsel', function () {
  var t = parse(kalender(
    tag('w', '2026-12-17', 'Gelber Sack', ['RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4'])
  )).termine;
  assert.deepEqual(t.gelb, ['2026-12-17', '2026-12-31', '2027-01-14', '2027-01-28']);
});

test('Wiederholungsregel: Monatsende und Schaltjahr', function () {
  var t = parse(kalender(
    tag('m', '2027-12-31', 'Hausmüll', ['RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=4'])
  )).termine;
  assert.deepEqual(t.rest, ['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31']);
});

test('EXDATE nimmt einen Termin aus der Wiederholung heraus', function () {
  var t = parse(kalender(
    tag('w', '2026-12-03', 'Bioabfall',
      ['RRULE:FREQ=WEEKLY;COUNT=4', 'EXDATE;VALUE=DATE:20261210'])
  )).termine;
  assert.deepEqual(t.bio, ['2026-12-03', '2026-12-17', '2026-12-24']);
});

test('RECURRENCE-ID: ein Termin der Wiederholung wird verschoben', function () {
  var t = parse(kalender(
    tag('w', '2026-12-03', 'Papiermüll', ['RRULE:FREQ=WEEKLY;COUNT=3']),
    // Der Termin vom 10.12. wird auf den 11.12. verschoben (Feiertag o. ä.)
    ['UID:w', 'RECURRENCE-ID;VALUE=DATE:20261210', 'DTSTART;VALUE=DATE:20261211', 'SUMMARY:Papiermüll']
  )).termine;
  assert.deepEqual(t.papier, ['2026-12-03', '2026-12-11', '2026-12-17']);
});

test('RECURRENCE-ID ohne Haupttermin gilt als eigener Termin', function () {
  var t = parse(kalender(
    tag('x', '2026-12-03', 'Hausmüll'),
    ['UID:verwaist', 'RECURRENCE-ID;VALUE=DATE:20261224', 'DTSTART;VALUE=DATE:20261223', 'SUMMARY:Hausmüll']
  )).termine;
  assert.deepEqual(t.rest, ['2026-12-03', '2026-12-23']);
});

test('verschobener Einzeltermin (neues Datum, gleiche UID) erscheint nur am neuen Tag', function () {
  var t = parse(kalender(
    tag('e', '2026-12-24', 'Gelber Sack'),
    ['UID:e', 'RECURRENCE-ID;VALUE=DATE:20261224', 'DTSTART;VALUE=DATE:20261223', 'SUMMARY:Gelber Sack']
  )).termine;
  assert.deepEqual(t.gelb, ['2026-12-23']);
});

test('endlose Regel wird bis zur Grenze "bis" aufgelöst und nicht darüber hinaus', function () {
  var t = parse(kalender(
    tag('w', '2026-12-01', 'Hausmüll', ['RRULE:FREQ=DAILY'])
  ), { bis: '2027-01-02' }).termine;
  assert.equal(t.rest.length, 33);
  assert.equal(t.rest[0], '2026-12-01');
  assert.equal(t.rest[32], '2027-01-02');
});

test('Kalenderende: naechsterTermin ist null, letzterTermin nennt das Ende', function () {
  var t = parse(FIXTURE).termine;
  assert.equal(naechsterTermin(t, 'gelb', '2026-12-31'), '2026-12-31'); // am Tag selbst noch da
  assert.equal(naechsterTermin(t, 'gelb', '2027-01-01'), null);
  assert.equal(letzterTermin(t, 'gelb'), '2026-12-31');
  // Papier endet früher als Gelb: jede Art hat ihr eigenes Ende
  assert.equal(naechsterTermin(t, 'papier', '2026-12-31'), null);
  assert.equal(letzterTermin(t, 'papier'), '2026-12-30');
});

test('naechsterTermin: heute und Monatswechsel', function () {
  var t = parse(FIXTURE).termine;
  assert.equal(naechsterTermin(t, 'gelb', '2026-12-03'), '2026-12-03');
  assert.equal(naechsterTermin(t, 'gelb', '2026-12-04'), '2026-12-17');
  assert.equal(naechsterTermin(t, 'rest', '2026-11-27'), '2026-12-10');
  assert.equal(naechsterTermin({ gelb: [] }, 'gelb', '2026-12-03'), null);
  assert.equal(letzterTermin({ gelb: [] }, 'gelb'), null);
});

test('Kalender ohne Müll-Termine wirft einen Fehler (z. B. Fehlerseite des Anbieters)', function () {
  assert.throws(function () {
    parse(kalender(tag('f', '2026-12-03', 'Error - registration required')));
  }, /keine Müll-Termine/);
  assert.throws(function () {
    parse(kalender(tag('s', '2026-12-08', 'Sonderabfall')));
  }, /keine Müll-Termine/);
});

test('kein Kalender (Text ohne iCalendar) wirft einen Fehler', function () {
  assert.throws(function () { parse('<html>Fehler</html>'); });
  assert.throws(function () { parse(''); });
});

test('ladeKalender: Abruf kommt als Funktion herein, Fehler werden durchgereicht', function () {
  return ladeKalender(function () { return Promise.resolve(FIXTURE); }, null, ICAL)
    .then(function (k) {
      assert.equal(k.termine.bio.length, 4);
      return ladeKalender(function () { return Promise.reject(new Error('Netz weg')); }, null, ICAL)
        .then(function () { assert.fail('hätte ablehnen müssen'); }, function (e) {
          assert.equal(e.message, 'Netz weg');
        });
    });
});

test('ladeKalender: auch ein synchron werfender Abruf lehnt ab statt zu werfen', function () {
  return ladeKalender(function () { throw new Error('kaputt'); }, null, ICAL)
    .then(function () { assert.fail('hätte ablehnen müssen'); }, function (e) {
      assert.equal(e.message, 'kaputt');
    });
});

// Der Anbieter kappt die Datei bei 64 KiB, mitten im Termin: kein END:VCALENDAR mehr.
test('abgeschnittene Datei: Termine bis zum letzten vollständigen Termin, bis und Kennzeichen', function () {
  var voll = kalender(
    tag('a', '2026-12-28', 'Hausmüll'),
    tag('b', '2027-01-04', 'Sperrmüll (auf Abruf)'),
    tag('c', '2027-01-11', 'Bioabfall')
  );
  var halb = voll.slice(0, voll.lastIndexOf('SUMMARY:Bioabfall') + 8); // mitten im letzten Termin
  var k = parseKalender(halb, null, ICAL);
  assert.equal(k.unvollstaendig, true);
  assert.equal(k.bis, '2027-01-04'); // letzter vollständiger Termin, auch wenn er ignoriert wird
  assert.deepEqual(k.termine.rest, ['2026-12-28']);
  assert.deepEqual(k.termine.bio, []); // der angeschnittene Termin zählt nicht
});

test('abgeschnittene Datei: Schnitt genau hinter einem Termin', function () {
  var voll = kalender(tag('a', '2026-12-28', 'Hausmüll'), tag('b', '2027-01-04', 'Bioabfall'));
  var k = parseKalender(voll.replace('END:VCALENDAR\r\n', ''), null, ICAL);
  assert.equal(k.unvollstaendig, true);
  assert.deepEqual(k.termine.bio, ['2027-01-04']);
  assert.equal(k.bis, '2027-01-04');
});

test('vollständige Datei: nicht als unvollständig gekennzeichnet', function () {
  var k = parse(kalender(tag('a', '2026-12-28', 'Hausmüll')));
  assert.equal(k.unvollstaendig, false);
  assert.equal(k.bis, null);
});

test('abgeschnittene Datei ohne einen vollständigen Termin: weiter ein Fehler', function () {
  assert.throws(function () {
    parseKalender('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x\r\nSUMM', null, ICAL);
  });
});
