// Laufzeit des Kerns: ruft die Module auf und isoliert ihre Fehler.
// Kein DOM-Zugriff hier. Flächen, Stores und Fehleranzeige kommen von außen (main.js),
// dadurch lässt sich die Laufzeit ohne Browser testen.
//
// Regel: Jeder Aufruf eines Moduls (load, render, onTick) läuft in try/catch.
// Ein Fehler betrifft nur dieses Modul, alle anderen laufen weiter.

// Tagesschlüssel "JJJJ-MM-TT" aus der Gerätezeit, zum Erkennen des Tageswechsels.
export function tagesschluessel(datum) {
  return datum.getFullYear() + '-' + (datum.getMonth() + 1) + '-' + datum.getDate();
}

// eintraege: Liste aus config.js ({ modul, position, config })
// abhaengigkeiten:
//   flaeche(eintrag)        -> Element, in das das Modul zeichnet
//   erzeugeStore(modulId, modul) -> StatusStore des Moduls
//   api                     -> Funktion für Worker-Aufrufe (ctx.api)
//   syncStatus()            -> optional: { aktiv, letzteAm, ausstehend } (ctx.sync)
//   now()                   -> aktuelle Zeit
//   zeigeFehler(el, modul, letzterStand) -> ruhige Fehlermeldung in die Fläche
//   zeigeOverlay(eintrag, ruhig) -> optional: Overlay (Eintrag mit "ueber") ein- oder ausblenden
//
// Overlays: Ein Eintrag mit ueber: '<modulId>' liegt über der Fläche dieses Moduls. Er darf nur
// sichtbar sein, wenn das Zielmodul istRuhig(daten, ctx) mit true beantwortet und beide Module
// fehlerfrei sind. Die Module wissen nichts voneinander.
export function erzeugeLaufzeit(eintraege, abhaengigkeiten) {
  var dep = abhaengigkeiten;
  var letzterTag = null;

  var zustaende = eintraege.map(function (eintrag) {
    var modul = eintrag.modul;
    return {
      eintrag: eintrag,
      modul: modul,
      fehlerhaft: false,
      el: dep.flaeche(eintrag),
      ctx: {
        store: dep.erzeugeStore(modul.id, modul),
        api: dep.api,
        // Nur lesen, für die Stand-Zeile: { aktiv, letzteAm, ausstehend }. Ohne Sync "aus".
        sync: dep.syncStatus || function () { return { aktiv: false, letzteAm: null, ausstehend: 0 }; },
        now: dep.now,
        config: eintrag.config || {},
      },
      daten: null,
      hatDaten: false,
      letzteLadung: null, // Zeit der letzten erfolgreichen Ladung
      letzterStand: null, // Zeit des letzten erfolgreichen Zeichnens
      laedt: false,
    };
  });

  function fehler(z, wo, e) {
    // Details nur in die Konsole, auf der Fläche steht nur eine ruhige Meldung.
    console.error('Modul "' + z.modul.id + '" (' + wo + ') fehlgeschlagen:', e);
    z.fehlerhaft = true;
    try {
      dep.zeigeFehler(z.el, z.modul, z.letzterStand);
    } catch (e2) {
      console.error('Fehleranzeige für "' + z.modul.id + '" fehlgeschlagen:', e2);
    }
    pruefeOverlays();
  }

  // Meldet das Zielmodul eines Overlays gerade "nichts zu tun"? Im Zweifel nein.
  function istZielRuhig(id) {
    return zustaende.some(function (t) {
      if (t.modul.id !== id || !t.hatDaten || t.fehlerhaft) return false;
      if (typeof t.modul.istRuhig !== 'function') return false;
      try {
        return t.modul.istRuhig(t.daten, t.ctx) === true;
      } catch (e) {
        // Das Zielmodul bleibt sichtbar, nur das Overlay entfällt.
        console.error('Modul "' + id + '" (istRuhig) fehlgeschlagen:', e);
        return false;
      }
    });
  }

  function pruefeOverlays() {
    if (!dep.zeigeOverlay) return;
    zustaende.forEach(function (o) {
      var ziel = o.eintrag.ueber;
      if (!ziel) return;
      try {
        dep.zeigeOverlay(o.eintrag, o.hatDaten && !o.fehlerhaft && istZielRuhig(ziel));
      } catch (e) {
        console.error('Overlay "' + o.modul.id + '" fehlgeschlagen:', e);
      }
    });
  }

  function zeichne(z) {
    try {
      z.modul.render(z.el, z.daten, z.ctx);
      z.letzterStand = dep.now();
      z.fehlerhaft = false;
      pruefeOverlays();
    } catch (e) {
      fehler(z, 'render', e);
    }
  }

  function ladeUndZeichne(z) {
    if (z.laedt) return Promise.resolve();
    z.laedt = true;
    var jetzt = dep.now();
    var ergebnis;
    try {
      // Promise.resolve fängt auch den Fall ab, dass load() nicht async ist.
      ergebnis = Promise.resolve(z.modul.load(z.ctx));
    } catch (e) {
      ergebnis = Promise.reject(e);
    }
    return ergebnis.then(
      function (daten) {
        z.laedt = false;
        z.daten = daten;
        z.hatDaten = true;
        // Meldet das Modul "nochmalVersuchen" (z. B. Cache statt frischer Daten), gilt die
        // Ladung nicht als erledigt: der nächste Minutentakt versucht es erneut.
        z.letzteLadung = daten && daten.nochmalVersuchen === true ? null : jetzt;
        zeichne(z);
      },
      function (e) {
        z.laedt = false;
        // letzteLadung bleibt unverändert: der nächste Minutentakt versucht es erneut.
        fehler(z, 'load', e);
      }
    );
  }

  function faellig(z, jetzt) {
    if (z.letzteLadung === null) return true;
    var minuten = (jetzt.getTime() - z.letzteLadung.getTime()) / 60000;
    return minuten >= z.modul.refreshMinutes;
  }

  return {
    // Erster Start: alle Module laden und zeichnen.
    start: function () {
      letzterTag = tagesschluessel(dep.now());
      return Promise.all(zustaende.map(ladeUndZeichne));
    },

    // Ein Modul sofort mit den letzten Daten neu zeichnen (z. B. nach einer Änderung durch den Sync).
    zeichneNeu: function (modulId) {
      zustaende.forEach(function (z) {
        if (z.modul.id === modulId && z.hatDaten) zeichne(z);
      });
    },

    // Minutentakt: onTick, bei Bedarf load (Takt refreshMinutes, Tageswechsel, nach Fehler).
    tick: function () {
      var jetzt = dep.now();
      var tag = tagesschluessel(jetzt);
      var tageswechsel = tag !== letzterTag;
      letzterTag = tag;
      // Sofort prüfen, noch vor dem Laden: Nach Mitternacht oder dem Aufwachen darf das Overlay
      // nicht stehen bleiben, bis ein (vielleicht hängender) Abruf fertig ist.
      pruefeOverlays();
      return Promise.all(
        zustaende.map(function (z) {
          if (tageswechsel || faellig(z, jetzt)) return ladeUndZeichne(z);
          if (typeof z.modul.onTick !== 'function') return Promise.resolve();
          try {
            // Gibt onTick false zurück, bleibt die Anzeige unverändert.
            // Sonst zeichnet der Kern mit den letzten Daten neu.
            var neu = z.modul.onTick(jetzt, z.ctx);
            if (neu !== false && z.hatDaten) zeichne(z);
          } catch (e) {
            fehler(z, 'onTick', e);
          }
          return Promise.resolve();
        })
      );
    },
  };
}
