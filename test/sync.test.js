import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeStore } from '../app/store.js';
import { erzeugeSync } from '../app/sync.js';

function fakeSpeicher() {
  var d = {};
  return {
    daten: d,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem: function (k, v) { d[k] = String(v); },
    removeItem: function (k) { delete d[k]; },
  };
}

function fehler(status) {
  var e = new Error('x');
  e.name = 'ApiFehler';
  e.status = status;
  return e;
}

var PFADE = ['done/gelb', 'done/rest', 'done/bio', 'done/papier'];

// Fake-Worker: speichert PUTs im Arbeitsspeicher, zählt Anfragen, lässt sich ausfallen.
function fakeWorker() {
  var w = {
    kv: {},
    uhr: 1000,
    anfragen: [],
    modus: 'ok', // 'ok' | 'netz' | 401 | 500 | 400
    gesperrt: null, // Promise, das PUTs aufhält
    api: function (pfad, o) {
      w.anfragen.push({ pfad: pfad, methode: (o && o.method) || 'GET', body: o && o.body ? JSON.parse(o.body) : null });
      if (w.modus === 'netz') return Promise.reject(new TypeError('Netzfehler'));
      if (typeof w.modus === 'number') return Promise.reject(fehler(w.modus));
      var antwort;
      if (o && o.method === 'PUT') {
        var body = JSON.parse(o.body);
        var key = pfad.replace('/api/', '').replace('muell/', 'muell:');
        w.uhr += 1000;
        var eintrag = { pickup: body.pickup, done: body.done, updatedAt: w.uhr };
        w.kv[key] = eintrag;
        antwort = eintrag;
        var weiter = function () { return { json: function () { return Promise.resolve(antwort); } }; };
        return w.gesperrt ? w.gesperrt.then(weiter) : Promise.resolve(weiter());
      }
      var state = { muell: {} };
      PFADE.forEach(function (p) { state.muell[p] = w.kv['muell:' + p] || null; });
      return Promise.resolve({ json: function () { return Promise.resolve(state); } });
    },
    puts: function () { return w.anfragen.filter(function (a) { return a.methode === 'PUT'; }); },
  };
  return w;
}

function aufbau(optionen) {
  var o = optionen || {};
  var speicher = o.speicher || fakeSpeicher();
  var worker = o.worker || fakeWorker();
  var token = o.token === undefined ? true : o.token;
  var geaendert = [];
  var sync = erzeugeSync({
    api: worker.api,
    hatToken: function () { return token; },
    speicher: speicher,
    now: function () { return new Date('2026-12-03T10:00:00Z'); },
    beiAenderung: function (id) { geaendert.push(id); },
  });
  var store = erzeugeStore('muell', speicher, sync.hook('muell', PFADE));
  sync.registriere('muell', store, PFADE);
  return { sync: sync, store: store, worker: worker, speicher: speicher, geaendert: geaendert };
}

function lokalerEintrag(done, t) {
  return { pickup: '2026-12-04', done: done, updatedAt: t || 50 };
}

test('Tippen: sofort lokal, danach PUT mit pickup und done (ohne updatedAt)', async function () {
  var a = aufbau();
  a.store.write('done/gelb', lokalerEintrag(true));
  assert.equal(a.store.read('done/gelb').done, true); // sofort sichtbar
  await a.sync.senden();
  assert.deepEqual(a.worker.puts(), [
    { pfad: '/api/muell/done/gelb', methode: 'PUT', body: { pickup: '2026-12-04', done: true } },
  ]);
  // Antwort des Workers ersetzt den lokalen Eintrag (Worker-Zeit), nichts mehr ausstehend
  assert.equal(a.store.read('done/gelb').updatedAt, 2000);
  assert.equal(a.sync.status().ausstehend, 0);
});

test('Pfade ohne Synchronisierung (kalender) lösen keinen Worker-Aufruf aus', async function () {
  var a = aufbau();
  a.store.write('kalender', { termine: {}, geladenAm: 'x' });
  await a.sync.senden();
  assert.equal(a.worker.anfragen.length, 0);
});

test('PUT schlägt fehl: bleibt ausstehend (auch nach Neustart), wird später wiederholt', async function () {
  var a = aufbau();
  a.worker.modus = 'netz';
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.sync.status().ausstehend, 1);
  assert.equal(a.store.read('done/gelb').done, true); // bleibt sichtbar

  // Neustart der Seite: neuer Sync mit demselben Speicher kennt die ausstehende Änderung
  var b = aufbau({ speicher: a.speicher, worker: a.worker });
  assert.equal(b.sync.status().ausstehend, 1);
  a.worker.modus = 'ok';
  await b.sync.abrufen();
  assert.equal(b.sync.status().ausstehend, 0);
  assert.equal(a.worker.kv['muell:done/gelb'].done, true);
});

test('ausstehende Änderung gewinnt gegen einen neueren Server-Eintrag, Abruf sendet sie', async function () {
  var a = aufbau();
  a.worker.modus = 'netz';
  a.store.write('done/gelb', lokalerEintrag(true, 100));
  await a.sync.senden();
  a.worker.modus = 'ok';
  a.worker.kv['muell:done/gelb'] = { pickup: '2026-12-04', done: false, updatedAt: 999999 };
  await a.sync.abrufen();
  assert.equal(a.worker.kv['muell:done/gelb'].done, true); // lokale Änderung ging raus
  assert.equal(a.store.read('done/gelb').done, true);
});

test('Abruf übernimmt neueren Server-Stand und meldet die Änderung, ohne zurückzuschreiben', async function () {
  var a = aufbau();
  a.worker.kv['muell:done/rest'] = { pickup: '2026-12-04', done: true, updatedAt: 5000 };
  var ok = await a.sync.abrufen();
  assert.equal(ok, true);
  assert.equal(a.store.read('done/rest').done, true);
  assert.deepEqual(a.geaendert, ['muell']);
  assert.equal(a.worker.puts().length, 0); // übernommene Einträge werden nicht erneut geschrieben
  assert.equal(a.sync.status().ausstehend, 0);
  assert.ok(a.sync.status().letzteAm instanceof Date);
});

test('veraltete Serverantwort überschreibt neueren lokalen Stand nicht', async function () {
  var a = aufbau();
  a.store.write('done/gelb', lokalerEintrag(true, 9000));
  await a.sync.senden(); // lokal jetzt mit Worker-Zeit 2000
  a.worker.kv['muell:done/gelb'] = { pickup: '2026-12-04', done: false, updatedAt: 1500 };
  await a.sync.abrufen();
  assert.equal(a.store.read('done/gelb').done, true);
  assert.deepEqual(a.geaendert, []);
});

test('erneutes Tippen während des PUT: neuere Änderung geht danach raus und bleibt', async function () {
  var a = aufbau();
  var freigabe;
  a.worker.gesperrt = new Promise(function (r) { freigabe = r; });
  a.store.write('done/gelb', lokalerEintrag(true, 100));
  var lauf = a.sync.senden();
  a.store.write('done/gelb', lokalerEintrag(false, 200)); // zweites Tippen, erster PUT ist unterwegs
  a.worker.gesperrt = null;
  freigabe();
  await lauf;
  await a.sync.senden();
  var puts = a.worker.puts();
  assert.deepEqual(puts.map(function (p) { return p.body.done; }), [true, false]);
  assert.equal(a.store.read('done/gelb').done, false);
  assert.equal(a.sync.status().ausstehend, 0);
});

test('es läuft nie mehr als ein PUT gleichzeitig', async function () {
  var a = aufbau();
  var gleichzeitig = 0, maximal = 0;
  var orig = a.worker.api;
  var langsam = erzeugeSync({
    api: function (p, o) {
      gleichzeitig++; maximal = Math.max(maximal, gleichzeitig);
      return orig(p, o).then(function (r) { gleichzeitig--; return r; });
    },
    hatToken: function () { return true; },
    speicher: fakeSpeicher(),
    now: function () { return new Date(); },
  });
  var store = erzeugeStore('muell', fakeSpeicher(), langsam.hook('muell', PFADE));
  langsam.registriere('muell', store, PFADE);
  store.write('done/gelb', lokalerEintrag(true));
  store.write('done/rest', lokalerEintrag(true));
  store.write('done/bio', lokalerEintrag(true));
  await langsam.senden();
  assert.equal(maximal, 1);
  assert.equal(a.worker.puts().length, 3);
});

test('401: Synchronisierung aus, keine weiteren Anfragen, lokaler Stand bleibt', async function () {
  var a = aufbau();
  a.worker.modus = 401;
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.sync.status().aktiv, false);
  var n = a.worker.anfragen.length;
  await a.sync.abrufen();
  a.store.write('done/rest', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.worker.anfragen.length, n);
  assert.equal(a.store.read('done/gelb').done, true);
});

test('ohne Token: keine Anfragen, Änderung bleibt ausstehend', async function () {
  var a = aufbau({ token: false });
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(await a.sync.abrufen(), false);
  assert.equal(a.worker.anfragen.length, 0);
  assert.equal(a.sync.status().aktiv, false);
  assert.equal(a.sync.status().ausstehend, 1);
});

test('400 vom Worker: Eintrag wird nicht endlos wiederholt', async function () {
  var a = aufbau();
  a.worker.modus = 400;
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.sync.status().ausstehend, 0);
  assert.equal(a.sync.status().aktiv, true);
});

test('500 vom Worker: bleibt ausstehend und wird wiederholt', async function () {
  var a = aufbau();
  a.worker.modus = 500;
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.sync.status().ausstehend, 1);
  a.worker.modus = 'ok';
  await a.sync.senden();
  assert.equal(a.sync.status().ausstehend, 0);
});

test('remove() eines Eintrags (Mitternachts-Reset) nimmt ihn aus den ausstehenden', async function () {
  var a = aufbau();
  a.worker.modus = 'netz';
  a.store.write('done/gelb', lokalerEintrag(true));
  await a.sync.senden();
  assert.equal(a.sync.status().ausstehend, 1);
  a.store.remove('done/gelb');
  assert.equal(a.sync.status().ausstehend, 0);
});

test('Abruf ohne Netz: false, kein Fehler, letzteAm bleibt leer', async function () {
  var a = aufbau();
  a.worker.modus = 'netz';
  assert.equal(await a.sync.abrufen(), false);
  assert.equal(a.sync.status().letzteAm, null);
});

test('zwei gleichzeitige Abrufe teilen sich eine Anfrage', async function () {
  var a = aufbau();
  await Promise.all([a.sync.abrufen(), a.sync.abrufen()]);
  assert.equal(a.worker.anfragen.filter(function (x) { return x.pfad === '/api/state'; }).length, 1);
});

test('Server liefert unbekannte Pfade: werden nicht in den Store geschrieben', async function () {
  var a = aufbau();
  var orig = a.worker.api;
  a.worker.api = null;
  var sync = erzeugeSync({
    api: function () {
      return Promise.resolve({ json: function () { return Promise.resolve({ muell: { 'fremd/x': { pickup: '2026-12-04', done: true, updatedAt: 1 } } }); } });
    },
    hatToken: function () { return true; },
    speicher: fakeSpeicher(),
    now: function () { return new Date(); },
  });
  var store = erzeugeStore('muell', fakeSpeicher(), sync.hook('muell', PFADE));
  sync.registriere('muell', store, PFADE);
  await sync.abrufen();
  assert.equal(store.read('fremd/x'), undefined);
  a.worker.api = orig;
});

test('Store ohne Hook verhält sich wie vorher; werfender Hook stört das Schreiben nicht', function () {
  var s = erzeugeStore('muell', fakeSpeicher());
  s.write('a', 1);
  assert.equal(s.read('a'), 1);
  var s2 = erzeugeStore('muell', fakeSpeicher(), { geschrieben: function () { throw new Error('x'); }, entfernt: function () {} });
  s2.write('a', 2);
  assert.equal(s2.read('a'), 2);
});
