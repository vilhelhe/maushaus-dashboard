import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeLaufzeit } from '../app/runtime.js';

function aufbau(ziel, ueber) {
  var jetzt = new Date(2026, 11, 3, 10, 0);
  var u = { sichtbar: null, setzeZeit: function (d) { jetzt = d; } };
  ziel = Object.assign({
    id: 'muell', name: 'Müll', refreshMinutes: 60,
    load: function () { return Promise.resolve({ ruhig: true }); },
    render: function () {},
    istRuhig: function (daten) { return daten.ruhig; },
  }, ziel);
  ueber = Object.assign({
    id: 'fotos', name: 'Fotos', refreshMinutes: 1440,
    load: function () { return Promise.resolve({}); },
    render: function () {},
  }, ueber);
  u.laufzeit = erzeugeLaufzeit([{ modul: ziel }, { modul: ueber, ueber: 'muell' }], {
    flaeche: function () { return {}; },
    erzeugeStore: function () { return {}; },
    now: function () { return jetzt; },
    zeigeFehler: function () {},
    zeigeOverlay: function (eintrag, ruhig) { u.sichtbar = ruhig; },
  });
  return u;
}

async function stumm(fn) {
  var alt = console.error;
  console.error = function () {};
  try { return await fn(); } finally { console.error = alt; }
}

test('Overlay sichtbar, wenn das Ziel ruhig ist, sonst nicht', async function () {
  var a = aufbau();
  await a.laufzeit.start();
  assert.equal(a.sichtbar, true);
  var b = aufbau({ load: function () { return Promise.resolve({ ruhig: false }); } });
  await b.laufzeit.start();
  assert.equal(b.sichtbar, false);
});

test('Ziel ohne istRuhig wird nie überdeckt', async function () {
  var a = aufbau({ istRuhig: undefined });
  await a.laufzeit.start();
  assert.equal(a.sichtbar, false);
});

test('Fehler im Ziel (render oder istRuhig): kein Overlay', async function () {
  await stumm(async function () {
    var a = aufbau({ render: function () { throw new Error('absichtlich'); } });
    await a.laufzeit.start();
    assert.equal(a.sichtbar, false);
    var b = aufbau({ istRuhig: function () { throw new Error('absichtlich'); } });
    await b.laufzeit.start();
    assert.equal(b.sichtbar, false);
  });
});

test('Fehler im Overlay-Modul: bleibt ausgeblendet, damit der Müll sichtbar ist', async function () {
  await stumm(async function () {
    var a = aufbau(null, { render: function () { throw new Error('absichtlich'); } });
    await a.laufzeit.start();
    assert.equal(a.sichtbar, false);
  });
});

test('Takt: Overlay verschwindet sofort, auch wenn das Neuladen noch hängt', async function () {
  var ruhig = true;
  var laeufe = 0;
  var a = aufbau({
    load: function () { return laeufe++ === 0 ? Promise.resolve({}) : new Promise(function () {}); },
    istRuhig: function () { return ruhig; },
  });
  await a.laufzeit.start();
  assert.equal(a.sichtbar, true);
  ruhig = false;
  a.setzeZeit(new Date(2026, 11, 4, 0, 0));
  a.laufzeit.tick(); // das Versprechen wird nie erfüllt
  assert.equal(a.sichtbar, false);
});

test('Änderung durch den Sync (zeichneNeu) wird berücksichtigt', async function () {
  var ruhig = true;
  var a = aufbau({ istRuhig: function () { return ruhig; } });
  await a.laufzeit.start();
  ruhig = false;
  a.laufzeit.zeichneNeu('muell');
  assert.equal(a.sichtbar, false);
});
