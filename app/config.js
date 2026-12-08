// Konfiguration des Dashboards: Raster und Modulliste.
// Ein Modul einzubinden heißt: importieren und einen Eintrag in "eintraege" ergänzen.
// Am Kern (layout.js, runtime.js, main.js) ändert sich dafür nichts.
//
// Ein statischer Import ist kein Plugin-System und kein dynamisches Nachladen:
// Die Module stehen fest im Repository, die Liste hier legt nur fest, welche sichtbar sind.

import muell from '../modules/muell/module.js';
import wetter from '../modules/wetter/module.js';
// Fotomodul vorerst deaktiviert (die Maus gehört jetzt zum Müllmodul):
// import fotos from '../modules/fotos/module.js';
// Testmodule (nur zum Prüfen, siehe Kommentar unten):
// import testfest from '../modules/test/fest.js';
// import testfehler from '../modules/test/fehler.js';

// Adresse des Workers (kein Geheimnis, der Token ist es). Nur der Kern benutzt sie.
// Leer lassen = keine Anbindung: Die App läuft dann rein lokal ("Synchronisierung aus").
export var workerUrl = 'https://maushaus-worker.maushaus.workers.dev';

// Raster unter der Kopfzeile: 12 Spalten × 6 Zeilen (Vorschlag aus dem Architekturdokument).
export var raster = { spalten: 12, zeilen: 6 };

// Pro Modul: Position in Zellen (spalte und zeile zählen ab 1), eigene Modulkonfiguration.
// Statt "position" kann ein Eintrag ueber: '<modulId>' tragen: Er liegt dann über der Fläche
// dieses Moduls, sichtbar nur, solange es nichts zu melden hat (nur auf dem Tablet).
export var eintraege = [
  // Layout-Experiment: Müll links auf der halben Breite (2 × 2 Kacheln), Wetter rechts.
  { modul: muell, position: { spalte: 1, zeile: 1, breite: 6, hoehe: 6 }, config: { icsQuelle: 'muell-ics', spalten: 2, pauseSekunden: 20 } },
  { modul: wetter, position: { spalte: 7, zeile: 1, breite: 6, hoehe: 6 }, config: { quelle: 'wetter' } },
  // Fotos vorerst aus. Als Overlay über dem Müll wieder einschalten (und den Import oben):
  // { modul: fotos, ueber: 'muell', config: { pauseSekunden: 20 } },

  // Testmodule einschalten: Müll oben auf hoehe: 4 verkleinern, dann diese Zeilen aktivieren
  // (und die beiden Importe oben).
  // { modul: testfest, position: { spalte: 1, zeile: 5, breite: 6, hoehe: 2 }, config: {} },
  // { modul: testfehler, position: { spalte: 7, zeile: 5, breite: 6, hoehe: 2 }, config: { wo: 'render' } },
];
