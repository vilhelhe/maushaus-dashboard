// StatusStore: kleiner Speicher pro Modul.
// Lokal liegt alles als ein JSON-Objekt unter "maushaus:<modul>" im localStorage.
// Die Synchronisierung mit dem Worker hängt über den optionalen Hook an (app/sync.js), die Schnittstelle bleibt gleich.
//
// Der Speicher wird von außen übergeben (localStorage im Browser, ein Fake im Test).
// Nur der Kern erzeugt Stores, Module bekommen ihren Store über ctx.store.

var PRAEFIX = 'maushaus:';

// Liefert den Browser-Speicher oder null, falls er nicht nutzbar ist
// (z. B. gesperrt oder voll). Schon der Zugriff auf window.localStorage kann werfen.
export function browserSpeicher() {
  try {
    var s = window.localStorage;
    var testschluessel = PRAEFIX + '__test';
    s.setItem(testschluessel, '1');
    s.removeItem(testschluessel);
    return s;
  } catch (e) {
    return null;
  }
}

// hook (optional, vom Kern für die Synchronisierung): { geschrieben(pfad, wert), entfernt(pfad) }.
// Die Schnittstelle für Module (read, write, remove, onChange) ändert sich dadurch nicht.
export function erzeugeStore(modulId, speicher, hook) {
  var schluessel = PRAEFIX + modulId;
  var beobachter = [];

  function melde(art, pfad, wert) {
    if (!hook) return;
    try {
      hook[art](pfad, wert);
    } catch (e) {
      console.error('StatusStore-Sync-Hook fehlgeschlagen:', e);
    }
  }
  // Ersatz im Arbeitsspeicher, falls der Speicher ausfällt.
  var imRam = null;

  function lade() {
    if (imRam !== null) return imRam;
    if (!speicher) {
      imRam = {};
      return imRam;
    }
    try {
      var roh = speicher.getItem(schluessel);
      var wert = roh ? JSON.parse(roh) : {};
      // Beschädigte Daten (kein Objekt) werden verworfen statt weitergereicht.
      if (wert === null || typeof wert !== 'object' || Array.isArray(wert)) return {};
      return wert;
    } catch (e) {
      return {};
    }
  }

  function sichere(daten) {
    if (imRam !== null || !speicher) {
      imRam = daten;
      return;
    }
    try {
      speicher.setItem(schluessel, JSON.stringify(daten));
    } catch (e) {
      // Speicher voll oder gesperrt: ab jetzt nur noch im Arbeitsspeicher weiterarbeiten.
      imRam = daten;
    }
  }

  return {
    // read(): alle Einträge als Kopie. read(pfad): ein Eintrag oder undefined.
    read: function (pfad) {
      var daten = lade();
      if (pfad === undefined) return JSON.parse(JSON.stringify(daten));
      return Object.prototype.hasOwnProperty.call(daten, pfad)
        ? JSON.parse(JSON.stringify(daten[pfad]))
        : undefined;
    },

    // write(pfad, wert): setzt einen Eintrag (z. B. "done/gelb") und meldet es den Beobachtern.
    write: function (pfad, wert) {
      var daten = lade();
      daten[pfad] = wert;
      sichere(daten);
      melde('geschrieben', pfad, wert);
      beobachter.slice().forEach(function (cb) {
        // Ein fehlerhafter Beobachter darf das Schreiben und die anderen nicht stören.
        try {
          cb(pfad, wert);
        } catch (e) {
          console.error('StatusStore-Beobachter fehlgeschlagen:', e);
        }
      });
    },

    // remove(pfad): löscht einen Eintrag (z. B. eine abgelaufene Markierung). Meldet den
    // Beobachtern wert undefined. Ein nicht vorhandener Pfad ändert nichts.
    remove: function (pfad) {
      var daten = lade();
      if (!Object.prototype.hasOwnProperty.call(daten, pfad)) return;
      delete daten[pfad];
      sichere(daten);
      melde('entfernt', pfad);
      beobachter.slice().forEach(function (cb) {
        try {
          cb(pfad, undefined);
        } catch (e) {
          console.error('StatusStore-Beobachter fehlgeschlagen:', e);
        }
      });
    },

    // onChange(cb): cb(pfad, wert) bei jeder Änderung. Gibt eine Funktion zum Abmelden zurück.
    onChange: function (cb) {
      beobachter.push(cb);
      return function () {
        var i = beobachter.indexOf(cb);
        if (i >= 0) beobachter.splice(i, 1);
      };
    },
  };
}
