import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeLaufzeit, tagesschluessel } from '../app/runtime.js';

// Fake-Umgebung ohne DOM
function umgebung(startzeit) {
  var jetzt = startzeit;
  var fehlerListe = [];
  return {
    setzeZeit: function (d) { jetzt = d; },
    fehlerListe: fehlerListe,
    dep: {
      flaeche: function (e) { return { id: e.modul.id, text: '' }; },
      erzeugeStore: function () { return {}; },
      api: function () {},
      now: function () { return jetzt; },
      zeigeFehler: function (el, modul, stand) {
        el.text = 'FEHLER';
        fehlerListe.push([modul.id, stand]);
      },
    },
  };
}

function gutesModul(id) {
  var m = {
    id: id, name: id, refreshMinutes: 60, minSize: { w: 1, h: 1 },
    ladeAufrufe: 0, tickAufrufe: 0,
    load: function () { m.ladeAufrufe++; return Promise.resolve('daten-' + id); },
    render: function (el, daten) { el.text = daten; },
    onTick: function () { m.tickAufrufe++; },
  };
  return m;
}

// Ohne Aufräumen: console.error wird in den Tests mit absichtlichen Fehlern stumm geschaltet.
function stumm(fn) {
  var alt = console.error;
  console.error = function () {};
  return Promise.resolve(fn()).then(
    function (r) { console.error = alt; return r; },
    function (e) { console.error = alt; throw e; }
  );
}

test('Module werden geladen und gezeichnet', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var a = gutesModul('a');
  var l = erzeugeLaufzeit([{ modul: a, config: {} }], u.dep);
  await l.start();
  assert.equal(a.ladeAufrufe, 1);
});

test('werfendes render: nur diese Fläche fällt aus', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var gut = gutesModul('gut');
  var kaputt = gutesModul('kaputt');
  kaputt.render = function () { throw new Error('absichtlich'); };
  var flaechen = {};
  var altFlaeche = u.dep.flaeche;
  u.dep.flaeche = function (e) { var f = altFlaeche(e); flaechen[f.id] = f; return f; };
  var l = erzeugeLaufzeit([{ modul: kaputt }, { modul: gut }], u.dep);
  await stumm(function () { return l.start(); });
  assert.equal(flaechen.kaputt.text, 'FEHLER');
  assert.equal(flaechen.gut.text, 'daten-gut');
});

test('werfendes load (async und synchron) isoliert ebenfalls', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var asyncKaputt = gutesModul('x');
  asyncKaputt.load = function () { return Promise.reject(new Error('netz')); };
  var syncKaputt = gutesModul('y');
  syncKaputt.load = function () { throw new Error('sofort'); };
  var gut = gutesModul('gut');
  var l = erzeugeLaufzeit([{ modul: asyncKaputt }, { modul: syncKaputt }, { modul: gut }], u.dep);
  await stumm(function () { return l.start(); });
  assert.equal(u.fehlerListe.length, 2);
  assert.equal(gut.ladeAufrufe, 1);
});

test('werfendes onTick isoliert, andere Module bekommen ihren Tick', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var kaputt = gutesModul('kaputt');
  kaputt.onTick = function () { throw new Error('tick'); };
  var gut = gutesModul('gut');
  var l = erzeugeLaufzeit([{ modul: kaputt }, { modul: gut }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 3, 10, 1));
  await stumm(function () { return l.tick(); });
  assert.equal(gut.tickAufrufe, 1);
  assert.equal(u.fehlerListe[0][0], 'kaputt');
});

test('fehlgeschlagenes load wird im nächsten Takt erneut versucht', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var m = gutesModul('m');
  var versuche = 0;
  m.load = function () {
    versuche++;
    return versuche === 1 ? Promise.reject(new Error('netz')) : Promise.resolve('ok');
  };
  var l = erzeugeLaufzeit([{ modul: m }], u.dep);
  await stumm(function () { return l.start(); });
  u.setzeZeit(new Date(2026, 11, 3, 10, 1));
  await l.tick();
  assert.equal(versuche, 2);
});

test('load läuft nach refreshMinutes erneut, vorher nicht', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var m = gutesModul('m');
  m.refreshMinutes = 60;
  var l = erzeugeLaufzeit([{ modul: m }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 3, 10, 59));
  await l.tick();
  assert.equal(m.ladeAufrufe, 1);
  u.setzeZeit(new Date(2026, 11, 3, 11, 0));
  await l.tick();
  assert.equal(m.ladeAufrufe, 2);
});

test('Tageswechsel lädt alle Module neu', async function () {
  var u = umgebung(new Date(2026, 11, 3, 23, 59));
  var m = gutesModul('m');
  var l = erzeugeLaufzeit([{ modul: m }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 4, 0, 0));
  await l.tick();
  assert.equal(m.ladeAufrufe, 2);
});

test('onTick liefert false: kein Neuzeichnen', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var m = gutesModul('m');
  var gezeichnet = 0;
  m.render = function () { gezeichnet++; };
  m.onTick = function () { return false; };
  var l = erzeugeLaufzeit([{ modul: m }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 3, 10, 1));
  await l.tick();
  assert.equal(gezeichnet, 1);
});

test('Tagesschlüssel: Monats- und Jahreswechsel', function () {
  assert.notEqual(tagesschluessel(new Date(2026, 11, 31, 23, 59)), tagesschluessel(new Date(2027, 0, 1, 0, 0)));
  assert.equal(tagesschluessel(new Date(2026, 11, 3, 0, 0)), tagesschluessel(new Date(2026, 11, 3, 23, 59)));
});

test('onTick ohne Rückgabewert false löst jede Minute ein Neuzeichnen aus', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var m = gutesModul('a');
  var gezeichnet = 0;
  m.render = function () { gezeichnet++; };
  var l = erzeugeLaufzeit([{ modul: m, config: {} }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 3, 10, 1));
  await l.tick();
  assert.equal(gezeichnet, 2); // Start + Tick (onTick gibt nicht false zurück)
});

test('nochmalVersuchen: true lädt beim nächsten Minutentakt erneut', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var m = gutesModul('a');
  var aufrufe = 0;
  m.load = function () { aufrufe++; return Promise.resolve({ nochmalVersuchen: aufrufe < 2 }); };
  var l = erzeugeLaufzeit([{ modul: m, config: {} }], u.dep);
  await l.start();
  u.setzeZeit(new Date(2026, 11, 3, 10, 1));
  await l.tick();
  assert.equal(aufrufe, 2);
  u.setzeZeit(new Date(2026, 11, 3, 10, 2));
  await l.tick();
  assert.equal(aufrufe, 2); // jetzt erfolgreich, wieder im Stundentakt
});

test('ctx.sync: Standard ist "aus", sonst die übergebene Statusfunktion', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var gesehen = [];
  var m = gutesModul('a');
  m.load = function (ctx) { gesehen.push(ctx.sync()); return Promise.resolve('x'); };
  await erzeugeLaufzeit([{ modul: m, config: {} }], u.dep).start();
  assert.deepEqual(gesehen[0], { aktiv: false, letzteAm: null, ausstehend: 0 });

  u.dep.syncStatus = function () { return { aktiv: true, letzteAm: null, ausstehend: 2 }; };
  await erzeugeLaufzeit([{ modul: m, config: {} }], u.dep).start();
  assert.equal(gesehen[1].ausstehend, 2);
});

test('erzeugeStore bekommt das Modul, zeichneNeu zeichnet nur das gemeinte Modul', async function () {
  var u = umgebung(new Date(2026, 11, 3, 10, 0));
  var uebergeben = [];
  u.dep.erzeugeStore = function (id, modul) { uebergeben.push([id, modul.id]); return {}; };
  var a = gutesModul('a');
  var b = gutesModul('b');
  var zeichnungen = { a: 0, b: 0 };
  a.render = function () { zeichnungen.a++; };
  b.render = function () { zeichnungen.b++; };
  var l = erzeugeLaufzeit([{ modul: a, config: {} }, { modul: b, config: {} }], u.dep);
  assert.deepEqual(uebergeben, [['a', 'a'], ['b', 'b']]);
  l.zeichneNeu('a'); // noch keine Daten geladen: nichts zu zeichnen
  assert.deepEqual(zeichnungen, { a: 0, b: 0 });
  await l.start();
  l.zeichneNeu('a');
  assert.deepEqual(zeichnungen, { a: 2, b: 1 });
});
