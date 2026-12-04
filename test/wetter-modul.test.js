// Test des Wetter-Moduls: Laden, Cache, Zeichnen mit einem kleinen DOM-Ersatz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import wetter from '../modules/wetter/module.js';
import { SYMBOLE, SYMBOL_NAMEN } from '../modules/wetter/config.js';
import { berlinZeit, standZeile } from '../modules/wetter/prognose.js';
import { erzeugeStore } from '../app/store.js';

var doc = { createElement: function () { return knoten(); } };
function knoten() {
  var e = {
    className: '', textContent: '', alt: '', children: [], attrs: {}, parentNode: null, ownerDocument: doc,
    appendChild: function (c) { c.parentNode = e; e.children.push(c); return c; },
    setAttribute: function (k, v) { e.attrs[k] = String(v); },
  };
  return e;
}
function texte(e) {
  return [e.textContent].concat.apply([e.textContent], e.children.map(texte)).join('|');
}

function antwort(datum) {
  var h = { time: [], temperature_2m: [], apparent_temperature: [], precipitation_probability: [],
    precipitation: [], weather_code: [], is_day: [] };
  for (var s = 0; s < 24; s++) {
    h.time.push(datum + 'T' + (s < 10 ? '0' : '') + s + ':00');
    h.temperature_2m.push(1);
    h.apparent_temperature.push(-3);
    h.precipitation_probability.push(40);
    h.precipitation.push(0);
    h.weather_code.push(66);
    h.is_day.push(1);
  }
  return { hourly: h };
}

var ACHT_UHR = new Date('2026-12-04T07:00:00Z'); // 08:00 in Berlin

function ctx(hole, store, zeit) {
  return { store: store || erzeugeStore('wetter', null), now: function () { return zeit || ACHT_UHR; },
    config: { holeWetter: hole } };
}
var netzAus = function () { return Promise.reject(new TypeError('offline')); };

test('Modul-Vertrag und zu jedem Symbol eine Datei', function () {
  assert.equal(wetter.id, 'wetter');
  assert.equal(wetter.onTick(), true);
  assert.equal(wetter.syncPfade, undefined);
  SYMBOLE.forEach(function (s) {
    assert.ok(SYMBOL_NAMEN[s], s);
    assert.ok(existsSync(new URL('../modules/wetter/icons/' + s + '.svg', import.meta.url)), s);
  });
});

test('load über den Worker-Proxy, ohne Quelle ein Fehler', async function () {
  var pfade = [];
  var c = ctx(undefined);
  c.config = { quelle: 'wetter' };
  c.api = function (p) {
    pfade.push(p);
    return Promise.resolve({ json: function () { return Promise.resolve(antwort('2026-12-04')); } });
  };
  var d = await wetter.load(c);
  assert.deepEqual(pfade, ['/api/proxy/wetter']);
  assert.equal(d.stunden.length, 24);
  assert.equal(c.store.read('prognose').geladenAm, ACHT_UHR.toISOString());
  await assert.rejects(wetter.load({ config: {} }));
});

test('ohne Netz gilt der Cache; kaputter oder fehlender Cache ergibt keine Daten', async function () {
  var store = erzeugeStore('wetter', null);
  var leer = await wetter.load(ctx(netzAus, store));
  assert.deepEqual([leer.stunden, leer.nochmalVersuchen], [null, true]);
  await wetter.load(ctx(function () { return Promise.resolve(antwort('2026-12-04')); }, store));
  var cache = await wetter.load(ctx(netzAus, store));
  assert.equal(cache.stunden.length, 24);
  store.write('prognose', { stunden: [{ datum: 1 }], geladenAm: ACHT_UHR.toISOString() });
  assert.equal((await wetter.load(ctx(netzAus, store))).stunden, null);
});

test('render: Werte und Hinweis, Gerüst nur einmal', async function () {
  var c = ctx(function () { return Promise.resolve(antwort('2026-12-04')); });
  var d = await wetter.load(c);
  var el = knoten();
  wetter.render(el, d, c);
  var w = el.children[0];
  var t = texte(el);
  ['Wetter heute', 'Morgens', '-3°', 'gemessen 1°', 'Regen 40 %', '▲ Blitzeis', 'Open-Meteo.com'].forEach(function (s) {
    assert.ok(t.indexOf(s) >= 0, s);
  });
  wetter.render(el, d, c);
  assert.strictEqual(el.children[0], w);
  assert.equal(el.children.length, 1);
});

test('render: ab 20 Uhr ohne Folgetag und ohne Daten keine Werte', async function () {
  var c = ctx(function () { return Promise.resolve(antwort('2026-12-04')); });
  var d = await wetter.load(c);
  var el = knoten();
  wetter.render(el, d, c);
  wetter.render(el, d, ctx(null, null, new Date('2026-12-04T19:00:00Z')));
  var t = texte(el);
  assert.ok(t.indexOf('Keine Wetterdaten') >= 0);
  assert.ok(t.indexOf('-3°') < 0 && t.indexOf('Blitzeis') < 0);
  var el2 = knoten();
  wetter.render(el2, null, c);
  assert.ok(texte(el2).indexOf('Regen –') >= 0);
});

test('berlinZeit und Stand-Zeile: nach 3 Stunden auffällig', function () {
  assert.deepEqual(berlinZeit(new Date('2026-12-31T23:05:00Z')), { datum: '2027-01-01', stunde: 0, minute: '05' });
  var geladen = ACHT_UHR.toISOString();
  assert.deepEqual(standZeile(geladen, new Date('2026-12-04T10:00:00Z'), true),
    { text: 'Stand: heute 08:00 · Open-Meteo.com', art: 'frisch' });
  assert.equal(standZeile(geladen, new Date('2026-12-04T10:01:00Z'), true).art, 'alt');
  assert.equal(standZeile(geladen, ACHT_UHR, false).art, 'fehler');
});

test('wetter.css: nur calc(var(--u) * N) außerhalb des Handy-Blocks, Handy blendet aus', function () {
  var css = readFileSync(new URL('../modules/wetter/wetter.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  var i = css.indexOf('@media (max-width: 799px)');
  assert.ok(i > 0);
  assert.ok(!/\d\s*(px|vw|vh)\b/.test(css.slice(0, i)));
  assert.match(css.slice(i), /display:\s*none/);
});
