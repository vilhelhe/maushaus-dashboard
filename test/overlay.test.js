import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeOverlay } from '../app/overlay.js';

function aufbau(pause) {
  var u = { sichtbar: false, timer: null, ms: null };
  u.overlay = erzeugeOverlay(function (s) { u.sichtbar = s; }, {
    setTimeout: function (fn, ms) { u.timer = fn; u.ms = ms; return 1; },
    clearTimeout: function () { u.timer = null; },
  }, pause);
  return u;
}

test('folgt dem Ruhig-Signal', function () {
  var u = aufbau();
  u.overlay.setzeRuhig(true);
  assert.equal(u.sichtbar, true);
  u.overlay.setzeRuhig(false);
  assert.equal(u.sichtbar, false);
});

test('Antippen blendet für die Pause aus, Minutentakt ändert daran nichts', function () {
  var u = aufbau(20);
  u.overlay.setzeRuhig(true);
  u.overlay.tippe();
  assert.equal(u.sichtbar, false);
  assert.equal(u.ms, 20000);
  u.overlay.setzeRuhig(true);
  assert.equal(u.sichtbar, false);
  u.timer();
  assert.equal(u.sichtbar, true);
});

test('wird das Ziel während der Pause unruhig, bleibt das Overlay weg', function () {
  var u = aufbau();
  u.overlay.setzeRuhig(true);
  u.overlay.tippe();
  u.overlay.setzeRuhig(false);
  assert.equal(u.timer, null);
  assert.equal(u.sichtbar, false);
  u.overlay.setzeRuhig(true);
  assert.equal(u.sichtbar, true);
});

test('Antippen ohne sichtbares Overlay startet keinen Timer, Standardpause 20 Sekunden', function () {
  var u = aufbau(undefined);
  u.overlay.tippe();
  assert.equal(u.timer, null);
  u.overlay.setzeRuhig(true);
  u.overlay.tippe();
  assert.equal(u.ms, 20000);
});
