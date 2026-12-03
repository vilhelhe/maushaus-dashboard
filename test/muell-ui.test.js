import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ARTEN, STATES, ICON_ORDNER } from '../modules/muell/config.js';
import { ARTEN as KALENDER_ARTEN } from '../modules/muell/calendar.js';

test('Kachel-Reihenfolge entspricht den Müllarten des Kalenders', function () {
  assert.deepEqual(ARTEN.map(function (a) { return a.key; }), KALENDER_ARTEN);
});

test('zu jeder Müllart und jedem State gibt es eine Icon-Datei (24 Stück)', function () {
  var fehlend = [];
  ARTEN.forEach(function (a) {
    STATES.forEach(function (s) {
      var pfad = new URL('../' + ICON_ORDNER + a.praefix + '-' + s + '.svg', import.meta.url);
      if (!existsSync(pfad)) fehlend.push(a.praefix + '-' + s);
    });
  });
  assert.deepEqual(fehlend, []);
  assert.equal(ARTEN.length * STATES.length, 24);
});

test('muell.css: Größen nur als calc(var(--u) * N), keine festen px/vw', function () {
  var css = readFileSync(new URL('../modules/muell/muell.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\d\s*(px|vw|vh)\b/.test(css), 'feste Einheit gefunden');
});
