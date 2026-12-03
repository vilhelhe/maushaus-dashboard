import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leseFragment, holeToken, uebernimmToken } from '../app/token.js';
import { erzeugeApi } from '../app/api.js';

function fakeSpeicher() {
  var d = {};
  return {
    daten: d,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem: function (k, v) { d[k] = String(v); },
    removeItem: function (k) { delete d[k]; },
  };
}

test('leseFragment: Token und übrige Parameter getrennt', function () {
  assert.deepEqual(leseFragment('#token=abc'), { token: 'abc', rest: '' });
  assert.deepEqual(leseFragment('#a=1&token=x%2By&b=2'), { token: 'x+y', rest: 'a=1&b=2' });
  assert.deepEqual(leseFragment(''), { token: null, rest: '' });
  assert.deepEqual(leseFragment('#token='), { token: null, rest: '' });
  assert.deepEqual(leseFragment('#abschnitt'), { token: null, rest: 'abschnitt' });
});

test('uebernimmToken: speichert und entfernt das Fragment', function () {
  var sp = fakeSpeicher();
  var neueAdresse = null;
  var ok = uebernimmToken(
    { hash: '#token=geheim123', pathname: '/maushaus-dashboard/', search: '?x=1' },
    sp,
    { replaceState: function (s, t, url) { neueAdresse = url; } }
  );
  assert.equal(ok, true);
  assert.equal(holeToken(sp), 'geheim123');
  assert.equal(neueAdresse, '/maushaus-dashboard/?x=1');
});

test('uebernimmToken: ohne Token im Link ändert sich nichts', function () {
  var sp = fakeSpeicher();
  var aufgerufen = false;
  var ok = uebernimmToken({ hash: '', pathname: '/', search: '' }, sp, { replaceState: function () { aufgerufen = true; } });
  assert.equal(ok, false);
  assert.equal(aufgerufen, false);
  assert.equal(holeToken(sp), null);
});

test('uebernimmToken: Speicher gesperrt, Fragment bleibt stehen', function () {
  var kaputt = { setItem: function () { throw new Error('voll'); } };
  var aufgerufen = false;
  var ok = uebernimmToken({ hash: '#token=x', pathname: '/', search: '' }, kaputt, { replaceState: function () { aufgerufen = true; } });
  assert.equal(ok, false);
  assert.equal(aufgerufen, false);
  assert.equal(uebernimmToken({ hash: '#token=x', pathname: '/', search: '' }, null, {}), false);
});

test('holeToken: kaputter Speicher ergibt null statt Fehler', function () {
  assert.equal(holeToken({ getItem: function () { throw new Error('x'); } }), null);
  assert.equal(holeToken(null), null);
});

test('api: Basisadresse, Bearer-Token, no-store', async function () {
  var gesehen;
  var api = erzeugeApi({
    basisUrl: 'https://w.example/',
    token: function () { return 'T0K'; },
    fetch: function (url, o) { gesehen = { url: url, o: o }; return Promise.resolve({ ok: true, status: 200 }); },
  });
  await api('/api/state', { method: 'GET' });
  assert.equal(gesehen.url, 'https://w.example/api/state');
  assert.equal(gesehen.o.headers.Authorization, 'Bearer T0K');
  assert.equal(gesehen.o.cache, 'no-store');
  assert.equal(gesehen.o.method, 'GET');
});

test('api: ohne Token kein Netzaufruf, Fehler ohne Status', async function () {
  var gerufen = false;
  var api = erzeugeApi({
    basisUrl: 'https://w.example',
    token: function () { return null; },
    fetch: function () { gerufen = true; return Promise.resolve({ ok: true }); },
  });
  await assert.rejects(api('/api/state'), function (e) {
    return e.name === 'ApiFehler' && e.status === 0 && e.keinToken === true;
  });
  assert.equal(gerufen, false);
});

test('api: Fehlerstatus wird abgelehnt, Text ohne Adresse und Token', async function () {
  var api = erzeugeApi({
    basisUrl: 'https://w.example',
    token: function () { return 'T0K'; },
    fetch: function () { return Promise.resolve({ ok: false, status: 401 }); },
  });
  await assert.rejects(api('/api/state'), function (e) {
    return e.status === 401 && e.message.indexOf('w.example') === -1 && e.message.indexOf('T0K') === -1;
  });
});
