import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeStore } from '../app/store.js';

// Einfacher Ersatz für localStorage
function fakeSpeicher() {
  var d = {};
  return {
    daten: d,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem: function (k, v) { d[k] = String(v); },
    removeItem: function (k) { delete d[k]; },
  };
}

test('schreiben und lesen, Ablage unter maushaus:<modul>', function () {
  var sp = fakeSpeicher();
  var store = erzeugeStore('muell', sp);
  store.write('done/gelb', { pickup: '2026-12-04', done: true });
  assert.deepEqual(store.read('done/gelb'), { pickup: '2026-12-04', done: true });
  assert.deepEqual(Object.keys(sp.daten), ['maushaus:muell']);
});

test('read() ohne Pfad liefert eine Kopie, kein Verändern von außen', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  store.write('a', { n: 1 });
  var kopie = store.read();
  kopie.a.n = 99;
  assert.equal(store.read('a').n, 1);
});

test('unbekannter Pfad ergibt undefined', function () {
  assert.equal(erzeugeStore('muell', fakeSpeicher()).read('x'), undefined);
});

test('Namensräume der Module sind getrennt', function () {
  var sp = fakeSpeicher();
  erzeugeStore('muell', sp).write('k', 1);
  assert.equal(erzeugeStore('wetter', sp).read('k'), undefined);
});

test('Daten bleiben über neue Store-Objekte erhalten', function () {
  var sp = fakeSpeicher();
  erzeugeStore('muell', sp).write('k', 'v');
  assert.equal(erzeugeStore('muell', sp).read('k'), 'v');
});

test('onChange meldet Änderungen, Abmelden funktioniert', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var gesehen = [];
  var ab = store.onChange(function (p, w) { gesehen.push([p, w]); });
  store.write('a', 1);
  ab();
  store.write('a', 2);
  assert.deepEqual(gesehen, [['a', 1]]);
});

test('ein werfender Beobachter stört die anderen nicht', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var ok = false;
  var log = console.error;
  console.error = function () {};
  store.onChange(function () { throw new Error('kaputt'); });
  store.onChange(function () { ok = true; });
  store.write('a', 1);
  console.error = log;
  assert.equal(ok, true);
});

test('kaputtes JSON im Speicher wird verworfen', function () {
  var sp = fakeSpeicher();
  sp.setItem('maushaus:muell', '{nicht gültig');
  var store = erzeugeStore('muell', sp);
  assert.deepEqual(store.read(), {});
  store.write('a', 1);
  assert.equal(store.read('a'), 1);
});

test('voller Speicher: Store arbeitet im Arbeitsspeicher weiter', function () {
  var sp = fakeSpeicher();
  sp.setItem = function () { throw new Error('QuotaExceeded'); };
  var store = erzeugeStore('muell', sp);
  store.write('a', 1);
  assert.equal(store.read('a'), 1);
});

test('ganz ohne Speicher (null) funktioniert der Store im RAM', function () {
  var store = erzeugeStore('muell', null);
  store.write('a', 1);
  assert.equal(store.read('a'), 1);
});

test('remove löscht einen Eintrag dauerhaft und meldet es', function () {
  var sp = fakeSpeicher();
  var store = erzeugeStore('muell', sp);
  store.write('a', 1);
  store.write('b', 2);
  var gesehen = [];
  store.onChange(function (pfad, wert) { gesehen.push([pfad, wert]); });
  store.remove('a');
  store.remove('gibtsnicht'); // keine Meldung, kein Fehler
  assert.equal(store.read('a'), undefined);
  assert.equal(erzeugeStore('muell', sp).read('a'), undefined);
  assert.equal(erzeugeStore('muell', sp).read('b'), 2);
  assert.deepEqual(gesehen, [['a', undefined]]);
});
