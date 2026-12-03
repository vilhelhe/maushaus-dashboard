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

test('muell.css: Tablet-Größen nur als calc(var(--u) * N), Handy-Block nur mit clamp()', function () {
  var css = readFileSync(new URL('../modules/muell/muell.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  // Der Handy-Block (@media max-width: 799px, steht am Ende der Datei) darf px und vw in clamp() nutzen.
  var i = css.indexOf('@media (max-width: 799px)');
  assert.ok(i > 0, 'Handy-Block fehlt');
  // Die Bedingung "min-width: 800px" selbst ist eine Media-Query und keine Größe: nicht mitprüfen.
  var tablet = css.slice(0, i).replace('@media (min-width: 800px)', '');
  var handy = css.slice(i);
  assert.ok(!/\d\s*(px|vw|vh)\b/.test(tablet), 'feste Einheit im Tablet-Teil gefunden');
  // Im Handy-Block stehen Schriftgrößen immer als clamp(), nie als feste Zahl.
  var schriften = handy.match(/font-size:[^;]+;/g) || [];
  assert.ok(schriften.length > 0);
  schriften.forEach(function (z) { assert.match(z, /clamp\(/); });
});
