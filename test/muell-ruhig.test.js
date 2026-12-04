import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istRuhig } from '../modules/muell/status.js';

// Berlin im Dezember = UTC+1
function berlin(tag, stunde, minute) {
  return new Date(Date.UTC(2026, 11, tag, stunde - 1, minute || 0));
}
var TERMINE = { gelb: ['2026-12-10'], rest: ['2026-12-11'], bio: ['2026-12-12'], papier: ['2026-12-13'] };
function daten(geladen, termine) {
  return { termine: termine || TERMINE, geladenAm: geladen.toISOString() };
}

test('ruhig, wenn alle Abholungen mindestens zwei Tage entfernt sind', function () {
  assert.equal(istRuhig(daten(berlin(4, 10)), berlin(4, 10)), true);
});

test('ab Mitternacht vor dem Vortag nicht mehr ruhig', function () {
  assert.equal(istRuhig(daten(berlin(8, 23)), berlin(8, 23, 59)), true);
  assert.equal(istRuhig(daten(berlin(8, 23)), berlin(9, 0)), false); // Gelb ist jetzt "morgen"
});

test('am Abholtag nicht ruhig, auch nach 12 Uhr (verpasst oder draußen)', function () {
  assert.equal(istRuhig(daten(berlin(10, 8)), berlin(10, 13)), false);
});

test('Kalenderstand: genau 24 Stunden gilt noch, danach nicht', function () {
  assert.equal(istRuhig(daten(berlin(3, 10)), berlin(4, 10)), true);
  assert.equal(istRuhig(daten(berlin(3, 10)), berlin(4, 10, 1)), false);
});

test('ohne Daten oder Stand nie ruhig', function () {
  assert.equal(istRuhig(null, berlin(4, 10)), false);
  assert.equal(istRuhig({ termine: null, geladenAm: null }, berlin(4, 10)), false);
  assert.equal(istRuhig({ termine: TERMINE, geladenAm: null }, berlin(4, 10)), false);
  assert.equal(istRuhig({ termine: TERMINE, geladenAm: 'kaputt' }, berlin(4, 10)), false);
});

test('eine Müllart ohne Termine oder mit Kalenderende: nicht ruhig', function () {
  var leer = Object.assign({}, TERMINE, { bio: [] });
  var ende = Object.assign({}, TERMINE, { bio: ['2026-12-01'] });
  assert.equal(istRuhig(daten(berlin(4, 10), leer), berlin(4, 10)), false);
  assert.equal(istRuhig(daten(berlin(4, 10), ende), berlin(4, 10)), false);
});
