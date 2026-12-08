// Test des Moduls Müll mit einem winzigen Ersatz-DOM (kein Browser nötig):
// Tippen, Speichern, Reset, Cache-Fallback und Stand-Zeile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import muell from '../modules/muell/module.js';
import { erzeugeStore } from '../app/store.js';

// ical.js wird in der App als window.ICAL geladen
globalThis.window = { ICAL: createRequire(import.meta.url)('../vendor/ical-1.5.0.min.js') };
var ICS = readFileSync(new URL('./fixtures/muell.ics', import.meta.url), 'utf8');

function fakeSpeicher() {
  var d = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
    setItem: function (k, v) { d[k] = String(v); },
    removeItem: function (k) { delete d[k]; },
  };
}

// Mini-DOM: nur, was module.js benutzt
var zeiger = { geplant: [] }; // Zeitgeber der Maus: lässt sich von Hand auslösen
var fenster = {
  setTimeout: function (fn) { var t = { fn: fn, tot: false }; zeiger.geplant.push(t); return t; },
  clearTimeout: function (t) { t.tot = true; },
};
function laufeAb() {
  var f = zeiger.geplant.filter(function (t) { return !t.tot; });
  zeiger.geplant = [];
  f.forEach(function (t) { t.fn(); });
}
var doc = { defaultView: fenster, createElement: function () { return knoten(); } };
function knoten() {
  var e = {
    className: '', textContent: '', alt: '', children: [], attrs: {}, handlers: {}, parentNode: null,
    ownerDocument: doc,
    appendChild: function (c) { c.parentNode = e; e.children.push(c); return c; },
    setAttribute: function (k, v) { e.attrs[k] = String(v); },
    removeAttribute: function (k) { delete e.attrs[k]; },
    addEventListener: function (t, f) { e.handlers[t] = f; },
  };
  return e;
}
function teile(el) {
  var wurzel = el.children[el.children.length - 1];
  var kacheln = wurzel.children[0].children.map(function (k) {
    return { klasse: function () { return k.className; }, status: k.children[2].textContent,
      hinweis: k.children[3].textContent, tippe: function () { k.handlers.click(); } };
  });
  return { kacheln: kacheln, stand: wurzel.children[1] };
}

// Berlin im Dezember = UTC+1
function berlin(datum, stunde, minute) {
  var t = datum.split('-');
  return new Date(Date.UTC(+t[0], +t[1] - 1, +t[2], stunde - 1, minute || 0));
}
function ctx(store, zeit, config) {
  return { store: store, now: function () { return zeit; }, config: config || {} };
}
var TERMINE = {
  gelb: ['2026-12-04', '2026-12-18'], rest: ['2026-12-05'], bio: ['2026-12-10'], papier: ['2026-12-15'],
};
function daten(geladenAm) { return { termine: TERMINE, geladenAm: geladenAm || '2026-12-03T10:02:00.000Z' }; }

test('config.spalten = 2 setzt die Klasse muell-2x2, sonst bleibt es bei "muell"', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var zeit = berlin('2026-12-03', 18);
  var voll = knoten();
  muell.render(voll, daten(), ctx(store, zeit));
  assert.equal(voll.children[0].className, 'muell');
  var halb = knoten();
  muell.render(halb, daten(), ctx(store, zeit, { spalten: 2 }));
  assert.equal(halb.children[0].className, 'muell muell-2x2');
  assert.equal(halb.children[0].children[0].children.length, 4); // weiter vier Kacheln
});

test('Tippen schaltet gelb von tomorrow auf done und zurück, gespeichert mit ausdrücklichem done', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  var c = ctx(store, berlin('2026-12-03', 18));
  muell.render(el, daten(), c);
  var t = teile(el);
  assert.match(t.kacheln[0].klasse(), /s-tomorrow/);
  assert.match(t.kacheln[0].klasse(), /antippbar/);
  t.kacheln[0].tippe();
  t = teile(el);
  assert.match(t.kacheln[0].klasse(), /s-done/);
  assert.equal(t.kacheln[0].hinweis, 'Draußen');
  var e = store.read('done/gelb');
  assert.equal(e.pickup, '2026-12-04');
  assert.equal(e.done, true);
  assert.ok(e.updatedAt);
  t.kacheln[0].tippe();
  assert.match(teile(el).kacheln[0].klasse(), /s-tomorrow/);
  assert.equal(store.read('done/gelb').done, false);
});

test('Die Markierung übersteht ein Neuladen (neues Fenster, gleicher Speicher)', function () {
  var sp = fakeSpeicher();
  var el = knoten();
  muell.render(el, daten(), ctx(erzeugeStore('muell', sp), berlin('2026-12-03', 18)));
  teile(el).kacheln[0].tippe();
  var el2 = knoten();
  muell.render(el2, daten(), ctx(erzeugeStore('muell', sp), berlin('2026-12-03', 18)));
  assert.match(teile(el2).kacheln[0].klasse(), /s-done/);
});

test('inactive reagiert nicht aufs Tippen', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  // 5.12. 13 Uhr: bio ist inactive
  muell.render(el, daten(), ctx(store, berlin('2026-12-05', 13)));
  var t = teile(el);
  assert.match(t.kacheln[2].klasse(), /s-inactive/);
  assert.doesNotMatch(t.kacheln[2].klasse(), /antippbar/);
  t.kacheln[2].tippe();
  assert.equal(store.read('done/bio'), undefined);
});

test('missed lässt sich noch abhaken (vergessen) und wieder zurücknehmen', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  // 5.12. 13 Uhr: rest ist heute und verpasst
  muell.render(el, daten(), ctx(store, berlin('2026-12-05', 13)));
  var t = teile(el);
  assert.match(t.kacheln[1].klasse(), /s-missed/);
  assert.match(t.kacheln[1].klasse(), /antippbar/);
  t.kacheln[1].tippe();
  assert.deepEqual([store.read('done/rest').pickup, store.read('done/rest').done], ['2026-12-05', true]);
  t = teile(el);
  assert.match(t.kacheln[1].klasse(), /s-done/);
  assert.equal(t.kacheln[1].status, 'Heute');
  assert.equal(t.kacheln[1].hinweis, 'Draußen');
  t.kacheln[1].tippe();
  assert.equal(store.read('done/rest').done, false);
  assert.match(teile(el).kacheln[1].klasse(), /s-missed/);
});

test('Reset: Markierung vom Abholtag wird am Folgetag ignoriert und gelöscht', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  muell.render(el, daten(), ctx(store, berlin('2026-12-04', 8)));
  teile(el).kacheln[0].tippe();
  assert.equal(store.read('done/gelb').done, true);
  // gleicher Tag, 23:59: noch gültig
  muell.render(el, daten(), ctx(store, berlin('2026-12-04', 23, 59)));
  assert.match(teile(el).kacheln[0].klasse(), /s-done/);
  // 00:00 am 5.12.: weg, nächste gelbe Abholung am 18.12.
  muell.render(el, daten(), ctx(store, berlin('2026-12-05', 0, 0)));
  assert.match(teile(el).kacheln[0].klasse(), /s-inactive/);
  assert.equal(teile(el).kacheln[0].status, 'in 13 Tagen');
  assert.equal(store.read('done/gelb'), undefined);
});

test('Verschobener Termin: alte Markierung zählt nicht für das neue Datum', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  store.write('done/gelb', { pickup: '2026-12-04', done: true, updatedAt: 'x' });
  var el = knoten();
  var verschoben = { termine: { gelb: ['2026-12-05'], rest: [], bio: [], papier: [] }, geladenAm: '2026-12-03T10:00:00.000Z' };
  muell.render(el, verschoben, ctx(store, berlin('2026-12-04', 10)));
  assert.match(teile(el).kacheln[0].klasse(), /s-tomorrow/); // nicht done
});

test('Ohne Daten: alle Kacheln "Keine Daten", Stand-Zeile als Fehler', function () {
  var el = knoten();
  muell.render(el, { termine: null, geladenAm: null }, ctx(erzeugeStore('muell', fakeSpeicher()), berlin('2026-12-03', 10)));
  var t = teile(el);
  t.kacheln.forEach(function (k) { assert.equal(k.status, 'Keine Daten'); });
  assert.match(t.stand.className, /stand-fehler/);
  assert.equal(t.stand.textContent, 'Keine Daten: Kalender nicht geladen');
});

test('Stand-Zeile: frisch unaufdringlich, nach über 24 Stunden auffällig', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  muell.render(el, daten('2026-12-03T10:02:00.000Z'), ctx(store, berlin('2026-12-03', 12)));
  assert.equal(teile(el).stand.textContent, 'Stand: heute 11:02');
  assert.match(teile(el).stand.className, /stand-frisch/);
  muell.render(el, daten('2026-12-03T10:02:00.000Z'), ctx(store, berlin('2026-12-04', 12)));
  assert.equal(teile(el).stand.textContent, 'Stand: gestern 11:02');
  assert.match(teile(el).stand.className, /stand-alt/);
});

test('onTick liefert nicht false: der Kern zeichnet jede Minute neu', function () {
  assert.notEqual(muell.onTick(new Date(), {}), false);
});

function stumm(fn) {
  var alt = console.warn;
  console.warn = function () {};
  return Promise.resolve(fn()).then(function (r) { console.warn = alt; return r; },
    function (e) { console.warn = alt; throw e; });
}
function holeOk() { return Promise.resolve(ICS); }
function holeFehler() { return Promise.reject(new Error('Netz weg')); }

test('load: Erfolg legt die Termine mit Zeitstempel in den Store', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var jetzt = berlin('2026-12-03', 11, 2);
  var d = await muell.load(ctx(store, jetzt, { holeIcs: holeOk }));
  assert.equal(d.ausCache, false);
  assert.ok(d.termine.gelb.length > 0);
  var cache = store.read('kalender');
  assert.equal(cache.geladenAm, jetzt.toISOString());
  assert.deepEqual(cache.termine, d.termine);
});

test('load: Fehler mit Cache liefert die Cache-Daten und bittet um neuen Versuch', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  await muell.load(ctx(store, berlin('2026-12-03', 11, 2), { holeIcs: holeOk }));
  var d = await stumm(function () {
    return muell.load(ctx(store, berlin('2026-12-03', 15), { holeIcs: holeFehler }));
  });
  assert.equal(d.ausCache, true);
  assert.equal(d.nochmalVersuchen, true);
  assert.equal(d.geladenAm, berlin('2026-12-03', 11, 2).toISOString()); // alter Stand bleibt sichtbar
  assert.ok(d.termine.gelb.length > 0);
});

test('load: Fehler ohne Cache ergibt "Keine Daten" statt Fehlerfläche', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var d = await stumm(function () {
    return muell.load(ctx(store, berlin('2026-12-03', 15), { holeIcs: holeFehler }));
  });
  assert.equal(d.termine, null);
  assert.equal(d.nochmalVersuchen, true);
});

test('load: beschädigter Cache wird nicht angezeigt', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  store.write('kalender', { termine: { gelb: 'kaputt' }, geladenAm: 'irgendwann' });
  var d = await stumm(function () {
    return muell.load(ctx(store, berlin('2026-12-03', 15), { holeIcs: holeFehler }));
  });
  assert.equal(d.termine, null);
});

test('load: unbrauchbare Antwort (kein Müll-Kalender) behält den Cache', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  await muell.load(ctx(store, berlin('2026-12-03', 11), { holeIcs: holeOk }));
  var d = await stumm(function () {
    return muell.load(ctx(store, berlin('2026-12-03', 15),
      { holeIcs: function () { return Promise.resolve('<html>Fehlerseite</html>'); } }));
  });
  assert.equal(d.ausCache, true);
});

test('load: ohne konfigurierte Quelle bleibt es ein Fehler (Fehlerfläche des Kerns)', async function () {
  await assert.rejects(muell.load(ctx(erzeugeStore('muell', fakeSpeicher()), new Date(), {})));
});

test('syncPfade nennt genau die vier Markierungen, nicht den Kalender-Cache', function () {
  assert.deepEqual(muell.syncPfade, ['done/gelb', 'done/rest', 'done/bio', 'done/papier']);
});

test('load: mit icsQuelle ruft das Modul ctx.api auf (Adresse und Token kennt nur der Kern)', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var gerufen = [];
  var c = ctx(store, berlin('2026-12-03', 11, 2), { icsQuelle: 'muell-ics' });
  c.api = function (pfad) {
    gerufen.push(pfad);
    return Promise.resolve({ text: function () { return Promise.resolve(ICS); } });
  };
  var d = await muell.load(c);
  assert.deepEqual(gerufen, ['/api/proxy/muell-ics']);
  assert.equal(d.ausCache, false);
  assert.ok(d.termine.gelb.length > 0);
});

test('load: icsQuelle, aber der Worker ist nicht erreichbar: Cache, sonst Keine Daten', async function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var c = ctx(store, berlin('2026-12-03', 11, 2), { icsQuelle: 'muell-ics' });
  c.api = function () { return Promise.reject(new Error('Netz weg')); };
  var d = await stumm(function () { return muell.load(c); });
  assert.equal(d.termine, null);
  assert.equal(d.nochmalVersuchen, true);
});

test('Stand-Zeile zeigt die Sync-Auskunft aus ctx.sync()', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = knoten();
  var c = ctx(store, berlin('2026-12-03', 11, 10));
  c.sync = function () {
    return { aktiv: true, letzteAm: berlin('2026-12-03', 11, 9), gestartetAm: berlin('2026-12-03', 10), ausstehend: 0 };
  };
  muell.render(el, daten('2026-12-03T10:02:00.000Z'), c);
  assert.match(teile(el).stand.textContent, /Stand: heute 11:02 · Sync: 11:09/);
});

// ---- Maus über den Kacheln ----
function maus(el) {
  var m = el.children[el.children.length - 1].children[2];
  return { klasse: m.className, src: m.children[0].attrs.src, tippe: function () { m.handlers.click(); } };
}
function leereFlaeche() {
  var el = knoten();
  el.ownerDocument = doc;
  return el;
}
var FERN = { gelb: ['2026-12-20'], rest: ['2026-12-21'], bio: ['2026-12-22'], papier: ['2026-12-23'] };
function fernDaten() { return { termine: FERN, geladenAm: '2026-12-03T10:02:00.000Z' }; }

test('Maus: ruhig zeigt maus-ruhig sofort, Antippen blendet aus, nach der Pause wieder da', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = leereFlaeche();
  muell.render(el, fernDaten(), ctx(store, berlin('2026-12-03', 10), { pauseSekunden: 20 }));
  var m = maus(el);
  assert.equal(m.klasse, 'muell-maus sichtbar');
  assert.match(m.src, /maus-ruhig\.svg$/);
  m.tippe();
  assert.equal(maus(el).klasse, 'muell-maus');
  laufeAb();
  assert.equal(maus(el).klasse, 'muell-maus sichtbar');
});

test('Maus: letzte offene Tonne erledigt, erst nach der Pause erscheint maus-erledigt', function () {
  var store = erzeugeStore('muell', fakeSpeicher());
  var el = leereFlaeche();
  var termine = { gelb: ['2026-12-04'], rest: ['2026-12-21'], bio: ['2026-12-22'], papier: ['2026-12-23'] };
  var d = { termine: termine, geladenAm: '2026-12-03T10:02:00.000Z' };
  var c = ctx(store, berlin('2026-12-03', 10), { pauseSekunden: 20 });
  muell.render(el, d, c);
  assert.equal(maus(el).klasse, 'muell-maus'); // Gelb morgen und offen: keine Maus
  teile(el).kacheln[0].tippe(); // Gelb rausgestellt
  assert.equal(maus(el).klasse, 'muell-maus'); // Wartezeit läuft
  muell.render(el, d, c); // Minutentakt: die Wartezeit läuft weiter
  assert.equal(maus(el).klasse, 'muell-maus');
  laufeAb();
  assert.equal(maus(el).klasse, 'muell-maus sichtbar');
  assert.match(maus(el).src, /maus-erledigt\.svg$/);
  maus(el).tippe();
  assert.equal(maus(el).klasse, 'muell-maus');
  laufeAb();
  assert.equal(maus(el).klasse, 'muell-maus sichtbar');
});
