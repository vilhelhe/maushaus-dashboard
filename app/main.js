// Start des Dashboards: Layout bauen, Module starten, Minutentakt laufen lassen.
// Konservativer Stil (ES2017, kein "?.", kein "??"), damit es auf dem Fire HD 10 ohne Build läuft.

import { eintraege, raster, workerUrl } from './config.js';
import { baueLayout, zeigeFehler } from './layout.js';
import { erzeugeLaufzeit } from './runtime.js';
import { erzeugeStore, browserSpeicher } from './store.js';
import { uebernimmToken, holeToken } from './token.js';
import { erzeugeApi } from './api.js';
import { erzeugeSync } from './sync.js';

// Zeitquelle für alle Module. Maßgeblich ist die Gerätezeit (Europe/Berlin auf dem Tablet).
// Nur hier ersetzbar, damit Tests die Zeit setzen können.
function now() {
  return new Date();
}

function starte() {
  var wurzel = document.getElementById('app');
  var layout = baueLayout(wurzel, eintraege, raster);
  var speicher = browserSpeicher();

  // Token pro Gerät: steht "#token=..." in der Adresse, speichern und aus der Adresszeile entfernen.
  uebernimmToken(window.location, speicher, window.history);
  // Ohne Worker-Adresse oder Token gibt es keine Anbindung, die App läuft rein lokal.
  function token() {
    return workerUrl ? holeToken(speicher) : null;
  }

  var api = erzeugeApi({
    basisUrl: workerUrl,
    token: token,
    fetch: function (url, optionen) { return window.fetch(url, optionen); },
  });

  var laufzeit; // wird unten gesetzt, der Sync braucht es erst beim Neuzeichnen
  var sync = erzeugeSync({
    api: api,
    hatToken: function () { return token() !== null; },
    speicher: speicher,
    now: now,
    beiAenderung: function (modulId) { laufzeit.zeichneNeu(modulId); },
  });

  laufzeit = erzeugeLaufzeit(eintraege, {
    flaeche: layout.flaeche,
    erzeugeStore: function (modulId, modul) {
      // Nur Module mit syncPfade werden mit dem Worker abgeglichen, der Rest bleibt lokal.
      var pfade = modul && modul.syncPfade ? modul.syncPfade : [];
      var store = erzeugeStore(modulId, speicher, pfade.length ? sync.hook(modulId, pfade) : null);
      if (pfade.length) sync.registriere(modulId, store, pfade);
      return store;
    },
    api: api,
    syncStatus: sync.status,
    now: now,
    zeigeFehler: zeigeFehler,
    zeigeOverlay: layout.zeigeOverlay,
  });

  layout.aktualisiereKopf(now());
  laufzeit.start();
  sync.abrufen(); // beim Öffnen sofort den Stand vom Worker holen

  // Minutentakt: immer bis zur nächsten vollen Minute warten statt setInterval,
  // damit nichts über Wochen driftet und nach dem Display-Schlaf sofort neu gerechnet wird.
  function planeTakt() {
    var jetzt = now();
    var warte = 60000 - (jetzt.getSeconds() * 1000 + jetzt.getMilliseconds()) + 50;
    setTimeout(function () {
      layout.aktualisiereKopf(now());
      laufzeit.tick();
      // Jede Minute abrufen, solange die Seite sichtbar ist (gilt für Tablet und Handy gleich).
      if (!document.hidden) sync.abrufen();
      planeTakt();
    }, warte);
  }
  planeTakt();

  // Nach dem Aufwachen oder beim Zurückkehren in den Vordergrund sofort aktualisieren.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      layout.aktualisiereKopf(now());
      layout.messe();
      laufzeit.tick();
      sync.abrufen();
    }
  });

  // Wieder Netz: ausstehende Änderungen nachreichen und den Stand holen.
  window.addEventListener('online', function () {
    sync.abrufen();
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
