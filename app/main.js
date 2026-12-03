// Start des Dashboards: Layout bauen, Module starten, Minutentakt laufen lassen.
// Konservativer Stil (ES2017, kein "?.", kein "??"), damit es auf dem Fire HD 10 ohne Build läuft.

import { eintraege, raster } from './config.js';
import { baueLayout, zeigeFehler } from './layout.js';
import { erzeugeLaufzeit } from './runtime.js';
import { erzeugeStore, browserSpeicher } from './store.js';

// Zeitquelle für alle Module. Maßgeblich ist die Gerätezeit (Europe/Berlin auf dem Tablet).
// Nur hier ersetzbar, damit Tests die Zeit setzen können.
function now() {
  return new Date();
}

// Platzhalter: Der Worker kommt in Schritt 3, die Adresse steht später nur hier im Kern.
function api(pfad, optionen) {
  return Promise.reject(new Error('Worker-Anbindung noch nicht eingerichtet'));
}

function starte() {
  var wurzel = document.getElementById('app');
  var layout = baueLayout(wurzel, eintraege, raster);
  var speicher = browserSpeicher();

  var laufzeit = erzeugeLaufzeit(eintraege, {
    flaeche: layout.flaeche,
    erzeugeStore: function (modulId) {
      return erzeugeStore(modulId, speicher);
    },
    api: api,
    now: now,
    zeigeFehler: zeigeFehler,
  });

  layout.aktualisiereKopf(now());
  laufzeit.start();

  // Minutentakt: immer bis zur nächsten vollen Minute warten statt setInterval,
  // damit nichts über Wochen driftet und nach dem Display-Schlaf sofort neu gerechnet wird.
  function planeTakt() {
    var jetzt = now();
    var warte = 60000 - (jetzt.getSeconds() * 1000 + jetzt.getMilliseconds()) + 50;
    setTimeout(function () {
      layout.aktualisiereKopf(now());
      laufzeit.tick();
      planeTakt();
    }, warte);
  }
  planeTakt();

  // Nach dem Aufwachen sofort aktualisieren, nicht erst bis zum nächsten Takt.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      layout.aktualisiereKopf(now());
      layout.messe();
      laufzeit.tick();
    }
  });
}

try {
  starte();
} catch (e) {
  // Fehler im Kern selbst: ruhige Meldung statt leerer Seite, Details in die Konsole.
  console.error('Start fehlgeschlagen:', e);
  var w = document.getElementById('app');
  if (w) w.textContent = 'Das Dashboard konnte nicht gestartet werden.';
}
