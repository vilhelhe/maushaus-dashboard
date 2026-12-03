import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zeit, istGueltig, fuehreZusammen, nachErfolg } from '../app/abgleich.js';

function e(pickup, done, updatedAt) { return { pickup: pickup, done: done, updatedAt: updatedAt }; }

test('zeit: Zahl, ISO-Text und Unbrauchbares', function () {
  assert.equal(zeit(e('2026-12-04', true, 1000)), 1000);
  assert.equal(zeit(e('2026-12-04', true, '2026-12-03T10:00:00.000Z')), Date.UTC(2026, 11, 3, 10));
  assert.equal(zeit(e('2026-12-04', true, 'quatsch')), 0);
  assert.equal(zeit(null), 0);
  assert.equal(zeit(undefined), 0);
});

test('istGueltig prüft die Form', function () {
  assert.equal(istGueltig(e('2026-12-04', false, 1)), true);
  assert.equal(istGueltig({ pickup: 1, done: true }), false);
  assert.equal(istGueltig({ pickup: 'x', done: 'ja' }), false);
  assert.equal(istGueltig(null), false);
});

test('Server neuer: wird übernommen', function () {
  var r = fuehreZusammen(
    { 'done/gelb': e('2026-12-04', false, 100) },
    { 'done/gelb': e('2026-12-04', true, 200) },
    {}
  );
  assert.deepEqual(r.uebernehmen, { 'done/gelb': e('2026-12-04', true, 200) });
  assert.deepEqual(r.senden, []);
});

test('veraltete Serverantwort überschreibt den neueren lokalen Stand nicht', function () {
  var r = fuehreZusammen(
    { 'done/gelb': e('2026-12-04', true, 300) },
    { 'done/gelb': e('2026-12-04', false, 200) },
    {}
  );
  assert.deepEqual(r.uebernehmen, {});
});

test('gleicher Stand: keine Änderung', function () {
  var x = e('2026-12-04', true, 200);
  var r = fuehreZusammen({ 'done/gelb': x }, { 'done/gelb': x }, {});
  assert.deepEqual(r.uebernehmen, {});
});

test('ausstehender lokaler Eintrag gewinnt auch gegen einen neueren Server', function () {
  var r = fuehreZusammen(
    { 'done/gelb': e('2026-12-04', true, 100) },
    { 'done/gelb': e('2026-12-04', false, 999) },
    { 'done/gelb': true }
  );
  assert.deepEqual(r.uebernehmen, {});
  assert.deepEqual(r.senden, ['done/gelb']);
});

test('Server null: lokaler Stand bleibt', function () {
  var r = fuehreZusammen({ 'done/gelb': e('2026-12-04', true, 100) }, { 'done/gelb': null }, {});
  assert.deepEqual(r.uebernehmen, {});
  assert.deepEqual(r.senden, []);
});

test('lokal nichts, Server hat etwas: wird übernommen', function () {
  var r = fuehreZusammen({}, { 'done/rest': e('2026-12-05', true, 5), 'done/bio': null }, {});
  assert.deepEqual(r.uebernehmen, { 'done/rest': e('2026-12-05', true, 5) });
});

test('ausstehend ohne lokalen Eintrag (z. B. gelöscht): nichts senden', function () {
  var r = fuehreZusammen({}, { 'done/gelb': e('2026-12-04', true, 5) }, { 'done/gelb': true });
  assert.deepEqual(r.senden, []);
  assert.deepEqual(r.uebernehmen, { 'done/gelb': e('2026-12-04', true, 5) });
});

test('alter lokaler ISO-Eintrag wird mit Serverzeit verglichen', function () {
  var alt = e('2026-12-04', true, '2026-12-03T10:00:00.000Z');
  var neuerServer = e('2026-12-04', false, Date.UTC(2026, 11, 3, 11));
  var r = fuehreZusammen({ 'done/gelb': alt }, { 'done/gelb': neuerServer }, {});
  assert.deepEqual(r.uebernehmen, { 'done/gelb': neuerServer });
});

test('unbrauchbare Serverwerte werden ignoriert', function () {
  var r = fuehreZusammen({ 'done/gelb': e('2026-12-04', true, 1) }, { 'done/gelb': { done: 'ja' } }, {});
  assert.deepEqual(r.uebernehmen, {});
});

test('mehrere Pfade werden unabhängig entschieden', function () {
  var r = fuehreZusammen(
    { 'done/gelb': e('2026-12-04', true, 100), 'done/rest': e('2026-12-04', true, 100) },
    { 'done/gelb': e('2026-12-04', false, 200), 'done/rest': e('2026-12-04', false, 200) },
    { 'done/rest': true }
  );
  assert.deepEqual(Object.keys(r.uebernehmen), ['done/gelb']);
  assert.deepEqual(r.senden, ['done/rest']);
});

test('nachErfolg: unverändert, Antwort ersetzt den lokalen Eintrag, nicht mehr ausstehend', function () {
  var gesendet = e('2026-12-04', true, 100);
  var antwort = e('2026-12-04', true, 5000);
  var r = nachErfolg(gesendet, e('2026-12-04', true, 100), antwort);
  assert.deepEqual(r, { ersetze: antwort, ausstehendBleibt: false });
});

test('nachErfolg: währenddessen erneut getippt, neuere Änderung bleibt ausstehend', function () {
  var gesendet = e('2026-12-04', true, 100);
  var r = nachErfolg(gesendet, e('2026-12-04', false, 150), e('2026-12-04', true, 5000));
  assert.deepEqual(r, { ersetze: null, ausstehendBleibt: true });
});

test('nachErfolg: lokaler Eintrag inzwischen weg, bleibt ausstehend, wird nicht ersetzt', function () {
  var r = nachErfolg(e('2026-12-04', true, 100), undefined, e('2026-12-04', true, 5000));
  assert.equal(r.ersetze, null);
});

test('nachErfolg: unbrauchbare Antwort ersetzt nichts, löscht aber das Ausstehend', function () {
  var g = e('2026-12-04', true, 100);
  assert.deepEqual(nachErfolg(g, g, null), { ersetze: null, ausstehendBleibt: false });
});
