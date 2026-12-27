// Modul Müll: vier Kacheln (Name, Icon, Status, Hinweis) aus Kalender und Zustandslogik.
// Das Modul spricht nur über den Modul-Vertrag mit dem Kern: kein localStorage,
// keine Worker-Adresse, kein Wissen über das Raster.
//
// Der Kern zeichnet nur dann jede Minute neu, wenn das Modul onTick hat (siehe unten):
// nur so greifen die Schwellen 12 und 20 Uhr rechtzeitig.
// Gebaut werden die Kacheln nur einmal, danach ändert render() nur, was sich geändert hat.
// Tippen, Cache und Stand-Zeile liegen hier. Der Abgleich mit dem Worker läuft im Kern:
// das Modul nennt nur seine synchronisierten Pfade (syncPfade) und liest ctx.sync() für die Stand-Zeile.

import { ladeKalender } from './calendar.js';
import { kachelZustand, berlinJetzt } from './state.js';
import { ARTEN, STATES, ICON_ORDNER, MAUS_BILDER } from './config.js';
import { istRausgestellt, neuerEintrag, istVeraltet, pruefeCache, standZeile, standMitSync, istRuhig, mausLage } from './status.js';
import { erzeugeMaus } from './maus.js';

// In diesen States reagiert die Kachel aufs Tippen (nur inactive nicht). Auch bei missed lässt sich
// noch abhaken: vielleicht wurde nur vergessen, es zu markieren (done hat Vorrang, siehe state.js).
var ANTIPPBAR = { 'tomorrow': 1, 'warning-evening': 1, 'warning-morning': 1, 'done': 1, 'missed': 1 };

function eintragPfad(art) {
  return 'done/' + art.key;
}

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
  Object.keys(MAUS_BILDER).forEach(function (art) {
    new win.Image().src = MAUS_BILDER[art].src;
  });
}

// Gerüst einmal bauen: pro Müllart eine Kachel mit Verweisen auf ihre Teile, darunter die Stand-Zeile.
// ctx.config.spalten === 2: Kacheln im 2 × 2-Raster (schmale Fläche, z. B. halbe Breite),
// sonst vier in einer Reihe. Das Modul erfährt nur das gewünschte Aussehen, nichts vom Raster.
function baueGeruest(el, ctx) {
  var doc = el.ownerDocument;
  ladeIconsVor(doc);
  var zweiSpaltig = !!(ctx && ctx.config && ctx.config.spalten === 2);
  var wurzel = baue(doc, 'div', zweiSpaltig ? 'muell muell-2x2' : 'muell');
  var reihe = baue(doc, 'div', 'muell-reihe');
  var g = { wurzel: wurzel, kacheln: null, stand: null, maus: null, standStand: {}, daten: null, ctx: null };
  g.kacheln = ARTEN.map(function (art) {
    var kachel = baue(doc, 'div', 'muell-kachel');
    kachel.setAttribute('data-art', art.key);
    var name = baue(doc, 'h2', 'muell-name');
    name.textContent = art.name;
    var icon = baue(doc, 'img', 'muell-icon');
    icon.alt = ''; // der Status darunter sagt dasselbe, das Bild ist nur Schmuck
    var status = baue(doc, 'div', 'muell-status');
    var hinweis = baue(doc, 'div', 'muell-hinweis');
    kachel.appendChild(name);
    kachel.appendChild(icon);
    kachel.appendChild(status);
    kachel.appendChild(hinweis);
    reihe.appendChild(kachel);
    var k = { art: art, wurzel: kachel, icon: icon, status: status, hinweis: hinweis, stand: {}, zustand: null };
    kachel.addEventListener('click', function () { tippe(el, g, k); });
    return k;
  });
  g.stand = baue(doc, 'div', 'muell-stand');
  wurzel.appendChild(reihe);
  wurzel.appendChild(g.stand);

  // Die Maus liegt als Schicht über den Kacheln (auf dem Handy nie, siehe muell.css).
  // Wann sie sichtbar ist, entscheidet maus.js; hier steht nur das Anzeigen und der Zeitgeber.
  var mausEl = baue(doc, 'div', 'muell-maus');
  mausEl.setAttribute('role', 'button');
  var mausBild = baue(doc, 'img', 'muell-maus-bild');
  mausEl.appendChild(mausBild);
  wurzel.appendChild(mausEl);
  var win = doc.defaultView;
  g.maus = erzeugeMaus(
    function (art) {
      if (art) {
        mausBild.setAttribute('src', MAUS_BILDER[art].src);
        mausBild.alt = MAUS_BILDER[art].alt;
      }
      mausEl.className = art ? 'muell-maus sichtbar' : 'muell-maus';
    },
    {
      setTimeout: function (fn, ms) { return win.setTimeout(fn, ms); },
      clearTimeout: function (id) { win.clearTimeout(id); },
    },
    ctx && ctx.config && ctx.config.pauseSekunden
  );
  mausEl.addEventListener('click', function () { g.maus.tippe(); });
  el.textContent = '';
  el.appendChild(wurzel);
  return g;
}

// Tippen: Markierung ausdrücklich auf das Gegenteil setzen (true oder false, nie "umschalten"),
// im Store speichern und sofort neu zeichnen. Der Zustand der Kachel stammt vom letzten Zeichnen.
function tippe(el, g, k) {
  var z = k.zustand;
  if (!z || !ANTIPPBAR[z.state] || !g.ctx) return;
  var pfad = eintragPfad(k.art);
  var jetztRaus = istRausgestellt(g.ctx.store.read(pfad), z.termin);
  g.ctx.store.write(pfad, neuerEintrag(z.termin, !jetztRaus, g.ctx.now()));
  zeichne(el, g.daten, g.ctx);
}

// Eine Kachel auf den berechneten Zustand bringen (nur Änderungen schreiben).
function zeigeZustand(k, z) {
  var s = k.stand;
  k.zustand = z;
  if (s.state !== z.state) {
    var antippbar = !!ANTIPPBAR[z.state];
    k.wurzel.className = 'muell-kachel s-' + z.state + (antippbar ? ' antippbar' : '');
    if (antippbar) {
      k.wurzel.setAttribute('role', 'button');
      k.wurzel.setAttribute('aria-pressed', z.state === 'done' ? 'true' : 'false');
    } else {
      k.wurzel.removeAttribute('role');
      k.wurzel.removeAttribute('aria-pressed');
    }
    var icon = ICON_ORDNER + k.art.praefix + '-' + z.state + '.svg';
    k.icon.setAttribute('src', icon);
    s.state = z.state;
  }
  if (s.status !== z.status) k.status.textContent = s.status = z.status;
  if (s.hinweis !== z.hinweis) k.hinweis.textContent = s.hinweis = z.hinweis;
}

// daten: { termine, geladenAm, ... } aus load(), oder null (ergibt "Keine Daten").
function zeichne(el, daten, ctx) {
  var g = el.__muell;
  // Neu bauen, wenn noch nichts da ist oder der Kern die Fläche geleert hat (Fehleranzeige).
  if (!g || g.wurzel.parentNode !== el) g = el.__muell = baueGeruest(el, ctx);
  g.daten = daten;
  g.ctx = ctx;

  var jetztZeit = ctx.now();
  var jetzt = berlinJetzt(jetztZeit);
  var termine = daten && daten.termine ? daten.termine : null;

  var raus = {};
  g.kacheln.forEach(function (k) {
    var pfad = eintragPfad(k.art);
    var eintrag = ctx.store.read(pfad);
    // Mitternachts-Reset beim Aufräumen: Markierungen mit Abholdatum vor heute löschen.
    if (eintrag !== undefined && istVeraltet(eintrag, jetzt.datum)) {
      ctx.store.remove(pfad);
      eintrag = undefined;
    }
    // kachelZustand zählt die Markierung nur, wenn sie dem nächsten Termin entspricht.
    var markiert = eintrag && eintrag.done === true ? eintrag.pickup : null;
    raus[k.art.key] = markiert;
    zeigeZustand(k, kachelZustand(termine, k.art.key, jetzt, markiert));
  });
  g.maus.setzeLage(mausLage(daten, jetztZeit, raus));

  var sync = typeof ctx.sync === 'function' ? ctx.sync() : null;
  var sz = standMitSync(standZeile(daten ? daten.geladenAm : null, jetztZeit, daten ? daten.bis : null), sync, jetztZeit);
  var ss = g.standStand;
  if (ss.text !== sz.text) g.stand.textContent = ss.text = sz.text;
  if (ss.art !== sz.art) g.stand.className = 'muell-stand stand-' + (ss.art = sz.art);
}

export default {
  id: 'muell',
  name: 'Müll',
  refreshMinutes: 60,
  minSize: { w: 1200, h: 480 },

  // Pfade im StatusStore, die der Kern mit dem Worker abgleicht. Der Kalender-Cache gehört nicht dazu.
  syncPfade: ARTEN.map(function (art) { return eintragPfad(art); }),

  // Kalender laden. Die Quelle ist entweder ctx.config.holeIcs (eine Funktion, die ein Promise auf
  // den .ics-Text liefert, z. B. für die Vorschau) oder ctx.config.icsQuelle (Name einer Quelle im
  // Worker, z. B. 'muell-ics'): dann ruft das Modul ctx.api auf, Adresse und Token kennt nur der Kern.
  // Erfolg: Termine im Store zwischenspeichern. Fehler: gültiger Cache, sonst "Keine Daten".
  // Nur eine fehlende Konfiguration ist ein echter Fehler (der Kern zeigt dann die Fehlerfläche).
  load: function (ctx) {
    var hole = ctx.config && ctx.config.holeIcs;
    var quelle = ctx.config && ctx.config.icsQuelle;
    if (typeof hole !== 'function' && quelle && typeof ctx.api === 'function') {
      hole = function () {
        return ctx.api('/api/proxy/' + quelle).then(function (antwort) { return antwort.text(); });
      };
    }
    if (typeof hole !== 'function') {
      return Promise.reject(new Error('Keine Kalenderquelle konfiguriert'));
    }
    return ladeKalender(hole).then(
      function (kalender) {
        var geladenAm = ctx.now().toISOString();
        ctx.store.write('kalender', { termine: kalender.termine, geladenAm: geladenAm, bis: kalender.bis });
        return { termine: kalender.termine, geladenAm: geladenAm, bis: kalender.bis, ausCache: false };
      },
      function (e) {
        // Keine Details loggen (Fehlertexte könnten Adressen enthalten), nur die Art.
        console.warn('Müll: Kalender laden fehlgeschlagen' + (e && e.name ? ' (' + e.name + ')' : ''));
        var cache = pruefeCache(ctx.store.read('kalender'));
        // nochmalVersuchen: der Kern probiert es beim nächsten Minutentakt erneut.
        if (cache) return { termine: cache.termine, geladenAm: cache.geladenAm, bis: cache.bis, ausCache: true, nochmalVersuchen: true };
        return { termine: null, geladenAm: null, ausCache: false, nochmalVersuchen: true };
      }
    );
  },

  render: function (el, daten, ctx) {
    zeichne(el, daten, ctx);
  },

  // Auskunft für den Kern: nichts zu melden? (Dann darf ein Overlay die Fläche überdecken.)
  istRuhig: function (daten, ctx) {
    return istRuhig(daten, ctx.now());
  },

  // Jede Minute neu zeichnen (Rückgabe nicht false), damit 12 und 20 Uhr, der Tageswechsel
  // und die Stand-Zeile ohne neues Laden nachziehen.
  onTick: function () {
    return true;
  },
};
