// Modul Müll: vier Kacheln (Name, Icon, Status, Hinweis) aus Kalender und Zustandslogik.
// Das Modul spricht nur über den Modul-Vertrag mit dem Kern: kein localStorage,
// keine Worker-Adresse, kein Wissen über das Raster.
//
// Der Kern ruft render() beim Laden und danach jede Minute auf (onTick ist nicht nötig).
// Gebaut werden die Kacheln nur einmal, danach ändert render() nur, was sich geändert hat.
// Tippen, Speichern und Stand-Zeile folgen in Schritt 7, Sync in Schritt 8.

import { ladeKalender } from './calendar.js';
import { kachelZustand, berlinJetzt } from './state.js';
import { ARTEN, STATES, ICON_ORDNER } from './config.js';

function baue(doc, tag, klasse) {
  var e = doc.createElement(tag);
  e.className = klasse;
  return e;
}

// Alle Icons einmal vorladen (24 Dateien, zusammen etwa 30 KB). Sonst lädt der Browser ein
// Icon erst beim ersten Zustandswechsel, und bei kurzem Netzausfall um 12 oder 20 Uhr
// bliebe die Kachel ohne Bild. Die Image-Objekte werden nur zum Laden angelegt.
function ladeIconsVor(doc) {
  var win = doc.defaultView;
  if (!win || !win.Image) return;
  ARTEN.forEach(function (art) {
    STATES.forEach(function (state) {
      new win.Image().src = ICON_ORDNER + art.praefix + '-' + state + '.svg';
    });
  });
}

// Gerüst einmal bauen: pro Müllart eine Kachel mit Verweisen auf ihre Teile.
function baueGeruest(el) {
  var doc = el.ownerDocument;
  ladeIconsVor(doc);
  var reihe = baue(doc, 'div', 'muell-reihe');
  var kacheln = ARTEN.map(function (art) {
    var wurzel = baue(doc, 'div', 'muell-kachel');
    wurzel.setAttribute('data-art', art.key);
    var name = baue(doc, 'h2', 'muell-name');
    name.textContent = art.name;
    var icon = baue(doc, 'img', 'muell-icon');
    icon.alt = ''; // der Status darunter sagt dasselbe, das Bild ist nur Schmuck
    var status = baue(doc, 'div', 'muell-status');
    var hinweis = baue(doc, 'div', 'muell-hinweis');
    wurzel.appendChild(name);
    wurzel.appendChild(icon);
    wurzel.appendChild(status);
    wurzel.appendChild(hinweis);
    reihe.appendChild(wurzel);
    return { art: art, wurzel: wurzel, icon: icon, status: status, hinweis: hinweis, stand: {} };
  });
  el.textContent = '';
  el.appendChild(reihe);
  return { reihe: reihe, kacheln: kacheln };
}

// Eine Kachel auf den berechneten Zustand bringen (nur Änderungen schreiben).
function zeigeZustand(k, z) {
  var s = k.stand;
  if (s.state !== z.state) {
    k.wurzel.className = 'muell-kachel s-' + z.state;
    var icon = ICON_ORDNER + k.art.praefix + '-' + z.state + '.svg';
    k.icon.setAttribute('src', icon);
    s.state = z.state;
  }
  if (s.status !== z.status) k.status.textContent = s.status = z.status;
  if (s.hinweis !== z.hinweis) k.hinweis.textContent = s.hinweis = z.hinweis;
}

export default {
  id: 'muell',
  name: 'Müll',
  refreshMinutes: 60,
  minSize: { w: 1200, h: 480 },

  // Kalender laden. Die Abruf-Funktion kommt von außen (ctx.config.holeIcs, liefert ein
  // Promise auf den .ics-Text); die Anbindung an den Worker folgt in Schritt 8.
  load: function (ctx) {
    var hole = ctx.config && ctx.config.holeIcs;
    if (typeof hole !== 'function') {
      return Promise.reject(new Error('Keine Kalenderquelle konfiguriert'));
    }
    return ladeKalender(hole).then(function (kalender) {
      return kalender.termine;
    });
  },

  // daten: { gelb: [...], ... } oder null (ergibt "Keine Daten").
  render: function (el, daten, ctx) {
    var g = el.__muell;
    // Neu bauen, wenn noch nichts da ist oder der Kern die Fläche geleert hat (Fehleranzeige).
    if (!g || g.reihe.parentNode !== el) g = el.__muell = baueGeruest(el);

    var jetzt = berlinJetzt(ctx.now());
    // Vorläufig: Markierungen kommen nur von außen (Vorschauseite, Tests), als
    // { gelb: '2026-12-04', ... }. Schritt 7 liest sie stattdessen aus ctx.store.
    var raus = (ctx.config && ctx.config.rausgestellt) || {};
    g.kacheln.forEach(function (k) {
      zeigeZustand(k, kachelZustand(daten, k.art.key, jetzt, raus[k.art.key] || null));
    });
  },
};
