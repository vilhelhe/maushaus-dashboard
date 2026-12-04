import { erzeugeOverlay } from './overlay.js';

// Seitengerüst: Kopfzeile (Wochentag, Datum, Uhrzeit) und Raster der Modulflächen.
// Der Kern setzt an jede Modulfläche die CSS-Variable --u (1 % der Flächenbreite).
// Module geben Größen als calc(var(--u) * N) an und wissen nichts vom Raster.

var WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August',
  'September', 'Oktober', 'November', 'Dezember'];

function zweistellig(n) {
  return n < 10 ? '0' + n : String(n);
}

// Wochentag, Datum und Uhrzeit auf Deutsch, bewusst ohne Intl (läuft auch auf alten WebViews).
export function formatiere(jetzt) {
  return {
    wochentag: WOCHENTAGE[jetzt.getDay()],
    datum: jetzt.getDate() + '. ' + MONATE[jetzt.getMonth()] + ' ' + jetzt.getFullYear(),
    uhrzeit: zweistellig(jetzt.getHours()) + ':' + zweistellig(jetzt.getMinutes()),
  };
}

// Ruhige Fehlermeldung in der Fläche eines Moduls. Technische Details stehen nur in der Konsole.
export function zeigeFehler(el, modul, letzterStand) {
  var doc = el.ownerDocument;
  el.textContent = '';
  var box = baue(doc, 'div', 'fehlerflaeche');
  var titel = baue(doc, 'div', 'fehler-titel');
  titel.textContent = modul.name + ' ist gerade nicht verfügbar';
  var stand = baue(doc, 'div', 'fehler-stand');
  if (letzterStand) {
    var t = formatiere(letzterStand);
    stand.textContent = 'Letzter Stand: ' + t.uhrzeit + ' Uhr';
  } else {
    stand.textContent = 'Noch keine Daten';
  }
  box.appendChild(titel);
  box.appendChild(stand);
  el.appendChild(box);
}

function baue(doc, tag, klasse) {
  var e = doc.createElement(tag);
  if (klasse) e.className = klasse;
  return e;
}

// wurzel: Element, in das das Dashboard gebaut wird. eintraege/raster: aus config.js.
export function baueLayout(wurzel, eintraege, raster) {
  var doc = wurzel.ownerDocument;
  wurzel.textContent = '';

  var kopf = baue(doc, 'header', 'kopf');
  var links = baue(doc, 'div', 'kopf-datum');
  var wochentagEl = baue(doc, 'div', 'kopf-wochentag');
  var datumEl = baue(doc, 'div', 'kopf-tag');
  var zeitEl = baue(doc, 'div', 'kopf-zeit');
  links.appendChild(wochentagEl);
  links.appendChild(datumEl);
  kopf.appendChild(links);
  kopf.appendChild(zeitEl);

  var rasterEl = baue(doc, 'div', 'raster');
  rasterEl.style.gridTemplateColumns = 'repeat(' + raster.spalten + ', minmax(0, 1fr))';
  rasterEl.style.gridTemplateRows = 'repeat(' + raster.zeilen + ', minmax(0, 1fr))';

  wurzel.appendChild(kopf);
  wurzel.appendChild(rasterEl);

  var flaechen = [];

  var overlays = [];
  var win = doc.defaultView;

  // Pro Eintrag: äußere Fläche (Position im Raster, --u) und das Element, das das Modul bekommt.
  // Einträge mit "ueber" bekommen keine eigene Fläche, sie folgen weiter unten.
  eintraege.filter(function (e) { return !e.ueber; }).forEach(function (eintrag) {
    var p = eintrag.position;
    var flaeche = baue(doc, 'div', 'flaeche');
    flaeche.style.gridColumn = p.spalte + ' / span ' + p.breite;
    flaeche.style.gridRow = p.zeile + ' / span ' + p.hoehe;
    flaeche.setAttribute('data-modul', eintrag.modul.id);
    var inhalt = baue(doc, 'div', 'modul');
    flaeche.appendChild(inhalt);
    rasterEl.appendChild(flaeche);
    flaechen.push({ eintrag: eintrag, flaeche: flaeche, inhalt: inhalt });
  });

  // Overlays liegen in der Fläche ihres Zielmoduls (erben dessen --u) und starten ausgeblendet.
  // Gibt es das Ziel nicht, wird das Element nie eingehängt und bleibt damit unsichtbar.
  eintraege.filter(function (e) { return !!e.ueber; }).forEach(function (eintrag) {
    var huelle = baue(doc, 'div', 'overlay');
    huelle.setAttribute('data-modul', eintrag.modul.id);
    huelle.setAttribute('role', 'button');
    var inhalt = baue(doc, 'div', 'modul');
    huelle.appendChild(inhalt);
    flaechen.forEach(function (f) {
      if (f.eintrag.modul.id === eintrag.ueber) f.flaeche.appendChild(huelle);
    });
    var steuerung = erzeugeOverlay(
      function (sichtbar) { huelle.className = sichtbar ? 'overlay sichtbar' : 'overlay'; },
      {
        setTimeout: function (fn, ms) { return win.setTimeout(fn, ms); },
        clearTimeout: function (id) { win.clearTimeout(id); },
      },
      eintrag.config && eintrag.config.pauseSekunden
    );
    huelle.addEventListener('click', function () { steuerung.tippe(); });
    overlays.push({ eintrag: eintrag, inhalt: inhalt, steuerung: steuerung });
  });

  // --u = 1 % der Flächenbreite in Pixeln. Neu berechnen, wenn sich die Größe ändert.
  function messe() {
    flaechen.forEach(function (f) {
      var breite = f.flaeche.offsetWidth;
      if (breite > 0) f.flaeche.style.setProperty('--u', breite / 100 + 'px');
    });
  }
  doc.defaultView.addEventListener('resize', messe);
  doc.defaultView.addEventListener('orientationchange', messe);
  messe();

  var letzt = { wochentag: null, datum: null, uhrzeit: null };

  return {
    // Das Element, in das das Modul zu diesem Eintrag zeichnet.
    flaeche: function (eintrag) {
      var alle = flaechen.concat(overlays);
      for (var i = 0; i < alle.length; i++) {
        if (alle[i].eintrag === eintrag) return alle[i].inhalt;
      }
      throw new Error('Keine Fläche für Modul ' + eintrag.modul.id);
    },
    // Vom Kern: darf das Overlay zu diesem Eintrag gerade sichtbar sein?
    zeigeOverlay: function (eintrag, ruhig) {
      overlays.forEach(function (o) {
        if (o.eintrag === eintrag) o.steuerung.setzeRuhig(ruhig);
      });
    },
    // Kopfzeile aktualisieren (nur Teile, die sich geändert haben).
    aktualisiereKopf: function (jetzt) {
      var t = formatiere(jetzt);
      if (t.wochentag !== letzt.wochentag) wochentagEl.textContent = letzt.wochentag = t.wochentag;
      if (t.datum !== letzt.datum) datumEl.textContent = letzt.datum = t.datum;
      if (t.uhrzeit !== letzt.uhrzeit) zeitEl.textContent = letzt.uhrzeit = t.uhrzeit;
    },
    messe: messe,
  };
}
