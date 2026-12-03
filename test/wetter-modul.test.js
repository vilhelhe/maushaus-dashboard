// Test des Wetter-Platzhalters: Modul-Vertrag, Rendern, Grafik und Ausblenden auf dem Handy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import wetter from '../modules/wetter/module.js';

var doc = { createElement: function () { return knoten(); } };
function knoten() {
  var e = {
    className: '', textContent: '', alt: '', children: [], attrs: {}, parentNode: null, ownerDocument: doc,
    appendChild: function (c) { c.parentNode = e; e.children.push(c); return c; },
    setAttribute: function (k, v) { e.attrs[k] = String(v); },
  };
  return e;
}

test('Wetter erfüllt den Modul-Vertrag', function () {
  assert.equal(wetter.id, 'wetter');
  assert.equal(typeof wetter.name, 'string');
  assert.equal(typeof wetter.refreshMinutes, 'number');
  assert.ok(wetter.minSize.w > 0 && wetter.minSize.h > 0);
  assert.equal(typeof wetter.load, 'function');
  assert.equal(typeof wetter.render, 'function');
  return wetter.load({}).then(function (d) { assert.equal(d, null); });
});

test('Wetter zeichnet Name, lokales Bild und Hinweis, und nur einmal', function () {
  var el = knoten();
  wetter.render(el, null, { config: {} });
  var w = el.children[0];
  assert.equal(w.className, 'wetter');
  assert.equal(w.children[0].textContent, 'Wetter');
  assert.equal(w.children[1].attrs.src, 'modules/wetter/platzhalter.svg');
  assert.ok(!/^[a-z]+:\/\//.test(w.children[1].attrs.src), 'kein externer Abruf');
  assert.ok(existsSync(new URL('../modules/wetter/platzhalter.svg', import.meta.url)));
  wetter.render(el, null, { config: {} });
  assert.equal(el.children.length, 1);
  assert.strictEqual(el.children[0], w);
});

test('wetter.css: nur calc(var(--u) * N) außerhalb des Handy-Blocks, Handy blendet aus', function () {
  var css = readFileSync(new URL('../modules/wetter/wetter.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  var i = css.indexOf('@media (max-width: 799px)');
  assert.ok(i > 0);
  assert.ok(!/\d\s*(px|vw|vh)\b/.test(css.slice(0, i)));
  assert.match(css.slice(i), /display:\s*none/);
});
