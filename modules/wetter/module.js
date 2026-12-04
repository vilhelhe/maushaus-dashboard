// Modul Wetter: drei Tagesabschnitte (morgens, mittags, abends) mit Icon, gefühlter und
// gemessener Temperatur, Regenrisiko und Glätte-Hinweis. Nur Werte, kein Kleidungstipp.
//
// Das Modul spricht nur über den Modul-Vertrag mit dem Kern. Die Wetterquelle ist
// ctx.config.holeWetter (Funktion mit Promise auf die JSON-Antwort, für Vorschau und Tests)
// oder ctx.config.quelle (Name einer Quelle im Worker): Adresse und Koordinaten kennt nur der Worker.
// Cache im Store unter "prognose" als { stunden, geladenAm }, er bleibt lokal.

import { leseStunden, prognose, berlinZeit, pruefeCache, standZeile } from './prognose.js';
import { ABSCHNITTE, ICON_ORDNER, SYMBOLE, SYMBOL_NAMEN } from './config.js';

var HINWEISE = { 'blitzeis': '▲ Blitzeis', 'glaette': '▲ Glätte möglich' };

function baue(doc, tag, klasse, eltern) {
  var e = doc.createElement(tag);
  e.className = klasse;
  if (eltern) eltern.appendChild(e);
  return e;
}

// Alle Icons einmal vorladen, damit ein Wechsel auch bei kurzem Netzausfall ein Bild hat.
function ladeIconsVor(doc) {
  var win = doc.defaultView;
  if (!win || !win.Image) return;
  SYMBOLE.forEach(function (name) { new win.Image().src = ICON_ORDNER + name + '.svg'; });
}

// Gerüst einmal bauen: Titel, drei Kacheln, Stand-Zeile.
function baueGeruest(el) {
  var doc = el.ownerDocument;
  ladeIconsVor(doc);
  var g = { wurzel: baue(doc, 'div', 'wetter'), titel: null, kacheln: null, stand: null };
  g.titel = baue(doc, 'h2', 'wetter-titel', g.wurzel);
  var reihe = baue(doc, 'div', 'wetter-reihe', g.wurzel);
  g.kacheln = ABSCHNITTE.map(function (def) {
    var k = { wurzel: baue(doc, 'div', 'wetter-kachel', reihe) };
    baue(doc, 'h3', 'wetter-name', k.wurzel).textContent = def.name;
    k.icon = baue(doc, 'img', 'wetter-icon', k.wurzel);
    k.gefuehlt = baue(doc, 'div', 'wetter-gefuehlt', k.wurzel);
    baue(doc, 'div', 'wetter-klein', k.wurzel).textContent = 'gefühlt';
    k.temp = baue(doc, 'div', 'wetter-temp', k.wurzel);
    k.regen = baue(doc, 'div', 'wetter-regen', k.wurzel);
    k.hinweis = baue(doc, 'div', 'wetter-hinweis', k.wurzel);
    return k;
  });
  g.stand = baue(doc, 'div', 'wetter-stand', g.wurzel);
  el.textContent = '';
  el.appendChild(g.wurzel);
  return g;
}

// Nur Änderungen ins DOM schreiben.
function setze(e, feld, wert) {
  if (e[feld] !== wert) e[feld] = wert;
}

function oderStrich(wert, einheit) {
  return wert === null ? '–' : wert + einheit;
}

// a: Abschnitt aus prognose() oder null (keine Daten: Striche, kein Icon).
function zeigeAbschnitt(k, a) {
  var hinweis = a && a.hinweis;
  setze(k.wurzel, 'className', 'wetter-kachel' + (a && a.vergangen ? ' vergangen' : '') +
    (hinweis ? ' w-' + hinweis : ''));
  var symbol = a && a.symbol;
  setze(k.icon, 'className', 'wetter-icon' + (symbol ? '' : ' leer'));
  if (symbol && k.symbol !== symbol) {
    k.icon.setAttribute('src', ICON_ORDNER + symbol + '.svg');
    k.symbol = symbol;
  }
  setze(k.icon, 'alt', symbol ? SYMBOL_NAMEN[symbol] : '');
  setze(k.gefuehlt, 'textContent', oderStrich(a ? a.gefuehlt : null, '°'));
  setze(k.temp, 'textContent', 'gemessen ' + oderStrich(a ? a.temp : null, '°'));
  setze(k.regen, 'textContent', 'Regen ' + oderStrich(a ? a.regen : null, ' %'));
  setze(k.hinweis, 'textContent', hinweis ? HINWEISE[hinweis] : '');
}

function zeichne(el, daten, ctx) {
  var g = el.__wetter;
  // Neu bauen, wenn noch nichts da ist oder der Kern die Fläche geleert hat (Fehleranzeige).
  if (!g || g.wurzel.parentNode !== el) g = el.__wetter = baueGeruest(el);

  var jetztZeit = ctx.now();
  var p = prognose(daten ? daten.stunden : null, berlinZeit(jetztZeit));
  var morgen = !!(p && p.istMorgen);
  setze(g.titel, 'textContent', !p ? 'Wetter' : morgen ? 'Wetter morgen' : 'Wetter heute');
  setze(g.titel, 'className', 'wetter-titel' + (morgen ? ' morgen' : ''));
  g.kacheln.forEach(function (k, i) { zeigeAbschnitt(k, p ? p.abschnitte[i] : null); });

  var stand = standZeile(daten ? daten.geladenAm : null, jetztZeit, !!p);
  setze(g.stand, 'textContent', stand.text);
  setze(g.stand, 'className', 'wetter-stand stand-' + stand.art);
}

export default {
  id: 'wetter',
  name: 'Wetter',
  refreshMinutes: 60,
  minSize: { w: 500, h: 400 },

  load: function (ctx) {
    var hole = ctx.config && ctx.config.holeWetter;
    var quelle = ctx.config && ctx.config.quelle;
    if (typeof hole !== 'function' && quelle && typeof ctx.api === 'function') {
      hole = function () {
        return ctx.api('/api/proxy/' + quelle).then(function (antwort) { return antwort.json(); });
      };
    }
    if (typeof hole !== 'function') return Promise.reject(new Error('Keine Wetterquelle konfiguriert'));
    return hole().then(leseStunden).then(
      function (stunden) {
        var daten = { stunden: stunden, geladenAm: ctx.now().toISOString() };
        ctx.store.write('prognose', daten);
        return daten;
      }
    ).catch(function (e) {
      // Keine Details loggen (Fehlertexte könnten Adressen enthalten), nur die Art.
      console.warn('Wetter: Laden fehlgeschlagen' + (e && e.name ? ' (' + e.name + ')' : ''));
      var cache = pruefeCache(ctx.store.read('prognose'));
      // nochmalVersuchen: der Kern probiert es beim nächsten Minutentakt erneut.
      return {
        stunden: cache ? cache.stunden : null,
        geladenAm: cache ? cache.geladenAm : null,
        nochmalVersuchen: true,
      };
    });
  },

  render: function (el, daten, ctx) {
    zeichne(el, daten, ctx);
  },

  // Jede Minute neu zeichnen: vergangene Abschnitte, 20-Uhr-Wechsel und Stand-Zeile.
  onTick: function () {
    return true;
  },
};
