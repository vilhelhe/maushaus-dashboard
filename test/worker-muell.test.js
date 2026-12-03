import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paths, validate, istIsoDatum } from '../worker/src/modules/muell.js';

test('die vier Müllarten sind die erlaubten Pfade', function () {
  assert.deepEqual(paths, ['done/gelb', 'done/rest', 'done/bio', 'done/papier']);
});

test('gültiger Eintrag wird akzeptiert', function () {
  assert.equal(validate('done/gelb', { pickup: '2026-12-04', done: true }), null);
  assert.equal(validate('done/papier', { pickup: '2028-02-29', done: false }), null);
});

test('unbekannter Pfad wird abgelehnt', function () {
  assert.ok(validate('done/glas', { pickup: '2026-12-04', done: true }));
  assert.ok(validate('foo', { pickup: '2026-12-04', done: true }));
});

test('done muss ein echter Boolean sein', function () {
  assert.ok(validate('done/gelb', { pickup: '2026-12-04', done: 'true' }));
  assert.ok(validate('done/gelb', { pickup: '2026-12-04', done: 1 }));
  assert.ok(validate('done/gelb', { pickup: '2026-12-04' }));
});

test('pickup muss ein existierendes ISO-Datum sein', function () {
  assert.ok(validate('done/gelb', { pickup: '2026-02-31', done: true }));
  assert.ok(validate('done/gelb', { pickup: '2027-02-29', done: true }));
  assert.ok(validate('done/gelb', { pickup: '04.12.2026', done: true }));
  assert.ok(validate('done/gelb', { pickup: 20261204, done: true }));
  assert.equal(istIsoDatum('2026-12-04'), true);
});

test('keine fremden Felder, auch kein updatedAt vom Client', function () {
  assert.ok(validate('done/gelb', { pickup: '2026-12-04', done: true, x: 1 }));
  assert.ok(validate('done/gelb', { pickup: '2026-12-04', done: true, updatedAt: 1 }));
});

test('kein Objekt: null, Array, Text', function () {
  assert.ok(validate('done/gelb', null));
  assert.ok(validate('done/gelb', []));
  assert.ok(validate('done/gelb', 'x'));
});
