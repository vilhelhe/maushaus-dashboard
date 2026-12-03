import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker from '../worker/src/index.js';

// Im Worker gibt es crypto global, in Node 18 noch nicht
if (!globalThis.crypto) globalThis.crypto = webcrypto;

var ORIGIN = 'https://vilhelhe.github.io';
var TOKEN = 'test-token-nur-fuer-tests';
var KALENDER_URL = 'https://kalender.example.invalid/geheim.ics';

// Einfacher Ersatz für den KV-Speicher, merkt sich auch die Optionen beim Schreiben
function fakeKv() {
  var d = {};
  return {
    daten: d,
    optionen: {},
    get: async function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? JSON.parse(d[k]) : null; },
    put: async function (k, v, opt) { d[k] = v; this.optionen[k] = opt; },
  };
}

function umgebung(extra) {
  return Object.assign(
    { SYNC_TOKEN: TOKEN, ALLOWED_ORIGIN: ORIGIN, MAUSHAUS_KV: fakeKv(), SRC_MUELL_ICS: KALENDER_URL },
    extra || {}
  );
}

function anfrage(methode, pfad, opt) {
  opt = opt || {};
  var h = {};
  if (opt.token !== null) h.Authorization = 'Bearer ' + (opt.token || TOKEN);
  if (opt.origin) h.Origin = opt.origin;
  return new Request('https://worker.example.invalid' + pfad, {
    method: methode,
    headers: h,
    body: opt.body === undefined ? undefined : JSON.stringify(opt.body),
  });
}

test('OPTIONS: 204 ohne Token, mit CORS für die erlaubte Origin', async function () {
  var r = await worker.fetch(anfrage('OPTIONS', '/api/state', { token: null, origin: ORIGIN }), umgebung());
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.match(r.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  assert.match(r.headers.get('Access-Control-Allow-Methods'), /PUT/);
});

test('CORS: fremde Origin bekommt keine Freigabe, nie "*"', async function () {
  var r = await worker.fetch(anfrage('OPTIONS', '/api/state', { token: null, origin: 'https://boese.example' }), umgebung());
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
  var r2 = await worker.fetch(anfrage('GET', '/api/state', { origin: 'https://boese.example' }), umgebung());
  assert.equal(r2.headers.get('Access-Control-Allow-Origin'), null);
  var r3 = await worker.fetch(anfrage('GET', '/api/state', { origin: ORIGIN }), umgebung());
  assert.equal(r3.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('ohne Token, mit falschem Token oder ohne Secret: 401 auf allen Routen', async function () {
  var routen = [['GET', '/api/state'], ['PUT', '/api/muell/done/gelb'], ['GET', '/api/proxy/muell-ics']];
  for (var i = 0; i < routen.length; i++) {
    var ohne = await worker.fetch(anfrage(routen[i][0], routen[i][1], { token: null }), umgebung());
    assert.equal(ohne.status, 401, routen[i].join(' ') + ' ohne Token');
    var falsch = await worker.fetch(anfrage(routen[i][0], routen[i][1], { token: 'falsch' }), umgebung());
    assert.equal(falsch.status, 401, routen[i].join(' ') + ' falscher Token');
  }
  var keinSecret = await worker.fetch(anfrage('GET', '/api/state'), umgebung({ SYNC_TOKEN: undefined }));
  assert.equal(keinSecret.status, 401);
  var leer = await worker.fetch(anfrage('GET', '/api/state', { token: ' ' }), umgebung({ SYNC_TOKEN: '' }));
  assert.equal(leer.status, 401);
});

test('401 trägt CORS-Header für die erlaubte Origin', async function () {
  var r = await worker.fetch(anfrage('GET', '/api/state', { token: null, origin: ORIGIN }), umgebung());
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('GET /api/state: leer liefert null je Müllart', async function () {
  var r = await worker.fetch(anfrage('GET', '/api/state'), umgebung());
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), {
    muell: { 'done/gelb': null, 'done/rest': null, 'done/bio': null, 'done/papier': null },
  });
});

test('PUT setzt Eintrag mit updatedAt, 7 Tage Ablauf, und state zeigt ihn', async function () {
  var env = umgebung();
  var vorher = Date.now();
  var r = await worker.fetch(anfrage('PUT', '/api/muell/done/gelb', { body: { pickup: '2026-12-04', done: true } }), env);
  assert.equal(r.status, 200);
  var e = await r.json();
  assert.equal(e.pickup, '2026-12-04');
  assert.equal(e.done, true);
  assert.ok(e.updatedAt >= vorher);
  assert.deepEqual(env.MAUSHAUS_KV.optionen['muell:done/gelb'], { expirationTtl: 604800 });
  var s = await (await worker.fetch(anfrage('GET', '/api/state'), env)).json();
  assert.deepEqual(s.muell['done/gelb'], e);
});

test('PUT: updatedAt vom Client wird abgelehnt, ungültige Form ergibt 400', async function () {
  var env = umgebung();
  var r = await worker.fetch(anfrage('PUT', '/api/muell/done/gelb', { body: { pickup: '2026-12-04', done: true, updatedAt: 1 } }), env);
  assert.equal(r.status, 400);
  var r2 = await worker.fetch(anfrage('PUT', '/api/muell/done/gelb', { body: { pickup: '2026-12-04', done: 'ja' } }), env);
  assert.equal(r2.status, 400);
  assert.deepEqual(env.MAUSHAUS_KV.daten, {});
});

test('PUT: kaputtes JSON 400, zu großer Wert 413', async function () {
  var env = umgebung();
  var kaputt = new Request('https://x.invalid/api/muell/done/gelb', {
    method: 'PUT', headers: { Authorization: 'Bearer ' + TOKEN }, body: '{nope',
  });
  assert.equal((await worker.fetch(kaputt, env)).status, 400);
  var gross = await worker.fetch(anfrage('PUT', '/api/muell/done/gelb', { body: { pickup: 'x'.repeat(2000), done: true } }), env);
  assert.equal(gross.status, 413);
});

test('unbekanntes Modul oder Pfad: 404; falsche Methode: 405', async function () {
  var env = umgebung();
  var body = { pickup: '2026-12-04', done: true };
  assert.equal((await worker.fetch(anfrage('PUT', '/api/wetter/done/gelb', { body: body }), env)).status, 404);
  assert.equal((await worker.fetch(anfrage('PUT', '/api/muell/done/glas', { body: body }), env)).status, 404);
  assert.equal((await worker.fetch(anfrage('PUT', '/api/muell/done', { body: body }), env)).status, 404);
  assert.equal((await worker.fetch(anfrage('GET', '/anders'), env)).status, 404);
  assert.equal((await worker.fetch(anfrage('GET', '/api/muell/done/gelb'), env)).status, 405);
  assert.equal((await worker.fetch(anfrage('PUT', '/api/state', { body: {} }), env)).status, 405);
});

test('Proxy: reicht die benannte Quelle durch, ohne URL zu verraten', async function () {
  var aufgerufen = [];
  var echtesFetch = globalThis.fetch;
  globalThis.fetch = async function (url, opt) {
    aufgerufen.push({ url: url, opt: opt });
    return new Response('BEGIN:VCALENDAR\nEND:VCALENDAR', { status: 200, headers: { 'Content-Type': 'text/calendar' } });
  };
  try {
    var r = await worker.fetch(anfrage('GET', '/api/proxy/muell-ics'), umgebung());
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Content-Type'), 'text/calendar');
    assert.match(await r.text(), /VCALENDAR/);
    assert.equal(aufgerufen[0].url, KALENDER_URL);
    assert.equal(aufgerufen[0].opt.cf.cacheTtl, 900);
  } finally {
    globalThis.fetch = echtesFetch;
  }
});

test('Proxy: unbekannte Quelle 404, Fehler der Quelle 502 ohne URL im Text', async function () {
  var r = await worker.fetch(anfrage('GET', '/api/proxy/irgendwas'), umgebung());
  assert.equal(r.status, 404);
  var r2 = await worker.fetch(anfrage('GET', '/api/proxy/https:%2F%2Fboese.example'), umgebung());
  assert.equal(r2.status, 404);
  var echtesFetch = globalThis.fetch;
  globalThis.fetch = async function () { throw new Error('Netz weg: ' + KALENDER_URL); };
  try {
    var r3 = await worker.fetch(anfrage('GET', '/api/proxy/muell-ics'), umgebung());
    assert.equal(r3.status, 502);
    assert.ok(!(await r3.text()).includes('example.invalid'));
  } finally {
    globalThis.fetch = echtesFetch;
  }
});
