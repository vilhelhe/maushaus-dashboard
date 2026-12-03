// Synchronisierung der Modul-Stores mit dem Worker (Abschnitt 14 des Architekturdokuments).
//
// Ablauf:
//  - Tippen: Der Store ändert sofort lokal und meldet das über den Hook. Der Pfad gilt als
//    "ausstehend" (gespeichert im localStorage, übersteht ein Neuladen) und wird per
//    PUT /api/<modul>/<pfad> gesendet. Klappt das nicht, bleibt er ausstehend und wird beim
//    nächsten Abruf, bei "online" oder beim Zurückkehren in den Vordergrund wiederholt.
//  - Abruf: GET /api/state, dann Zusammenführen nach den Regeln aus abgleich.js.
//  - Es läuft nie mehr als ein PUT gleichzeitig, und gesendet wird nur, was wirklich
//    ausstehend ist (das Gratis-Limit sind 1.000 KV-Schreibzugriffe pro Tag).
//  - Bei 401 oder ohne Token läuft die App rein lokal weiter ("Synchronisierung aus").
//
// Alles Äußere kommt von außen (api, Speicher, Uhr), damit sich der Ablauf mit Node testen lässt.

import { fuehreZusammen, nachErfolg, istGueltig } from './abgleich.js';

var SCHLUESSEL = 'maushaus-sync';

// Bei diesen Antworten ist ein Wiederholen sinnlos (der Worker lehnt den Eintrag selbst ab).
var ENDGUELTIG = { 400: 1, 404: 1, 405: 1, 413: 1 };

function zerlege(key) {
  var i = key.indexOf('/');
  return { modul: key.slice(0, i), pfad: key.slice(i + 1) };
}

// opt: {
//   api(pfad, optionen) -> Promise<Response>   (aus api.js)
//   hatToken()          -> boolean
//   speicher            localStorage oder null
//   now()               -> Date
//   beiAenderung(modulId)   optional: der Abruf hat lokale Einträge verändert (neu zeichnen)
// }
export function erzeugeSync(opt) {
  var module = {}; // modulId -> { store, pfade }
  var ausstehend = ladeAusstehend();
  var innen = false; // true, solange der Sync selbst in einen Store schreibt (kein Tippen)
  var aus = false; // nach 401: bis zum Neuladen keine Anfragen mehr
  var gestartetAm = opt.now();
  var letzteAm = null;
  var sendeLauf = null;
  var nochmal = false;
  var abrufLauf = null;

  function ladeAusstehend() {
    if (!opt.speicher) return {};
    try {
      var roh = opt.speicher.getItem(SCHLUESSEL);
      var w = roh ? JSON.parse(roh) : {};
      var sauber = {};
      if (w && typeof w === 'object' && !Array.isArray(w)) {
        Object.keys(w).forEach(function (k) { if (w[k] === true && k.indexOf('/') > 0) sauber[k] = true; });
      }
      return sauber;
    } catch (e) {
      return {};
    }
  }

  function sichere() {
    if (!opt.speicher) return;
    try {
      opt.speicher.setItem(SCHLUESSEL, JSON.stringify(ausstehend));
    } catch (e) {
      // Speicher voll oder gesperrt: ausstehend gilt dann nur im Arbeitsspeicher.
    }
  }

  function markiere(key) {
    if (ausstehend[key]) return;
    ausstehend[key] = true;
    sichere();
  }

  function loesche(key) {
    if (!ausstehend[key]) return;
    delete ausstehend[key];
    sichere();
  }

  function aktiv() {
    return !aus && opt.hatToken();
  }

  function schreibeInnen(store, pfad, wert) {
    innen = true;
    try {
      store.write(pfad, wert);
    } finally {
      innen = false;
    }
  }

  // ---------- Senden ----------

  function sendeEinen(key) {
    var t = zerlege(key);
    var m = module[t.modul];
    if (!m) {
      loesche(key);
      return Promise.resolve(true);
    }
    var eintrag = m.store.read(t.pfad);
    if (!istGueltig(eintrag)) {
      loesche(key); // lokal inzwischen gelöscht (z. B. abgelaufen): nichts zu senden
      return Promise.resolve(true);
    }
    return opt
      .api('/api/' + key, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickup: eintrag.pickup, done: eintrag.done }),
      })
      .then(function (antwort) { return antwort.json(); })
      .then(function (antwort) {
        var r = nachErfolg(eintrag, m.store.read(t.pfad), antwort);
        if (r.ersetze) schreibeInnen(m.store, t.pfad, r.ersetze);
        if (r.ausstehendBleibt) nochmal = true;
        else loesche(key);
        letzteAm = opt.now();
        return true;
      })
      .catch(function (e) {
        var status = e && e.status;
        if (status === 401) aus = true;
        else if (ENDGUELTIG[status]) loesche(key);
        return false;
      });
  }

  function durchlaufe() {
    var keys = Object.keys(ausstehend);
    var i = 0;
    function naechster() {
      if (i >= keys.length) return Promise.resolve(true);
      return sendeEinen(keys[i++]).then(function (ok) { return ok ? naechster() : false; });
    }
    return naechster();
  }

  // Alle ausstehenden Pfade nacheinander senden. Ein laufender Durchlauf wird nicht doppelt
  // gestartet; kommt währenddessen etwas dazu, folgt direkt danach ein weiterer Durchlauf.
  function senden() {
    if (sendeLauf) {
      nochmal = true;
      return sendeLauf;
    }
    if (!aktiv()) return Promise.resolve();
    nochmal = false;
    sendeLauf = durchlaufe().then(function (ok) {
      sendeLauf = null;
      if (ok && nochmal && aktiv()) return senden();
    });
    return sendeLauf;
  }

  // ---------- Abrufen ----------

  function uebernehmeState(state) {
    Object.keys(module).forEach(function (id) {
      var m = module[id];
      var lokal = {};
      var server = {};
      var pend = {};
      var serverModul = state && state[id] && typeof state[id] === 'object' ? state[id] : {};
      m.pfade.forEach(function (p) {
        var e = m.store.read(p);
        if (e !== undefined) lokal[p] = e;
        if (Object.prototype.hasOwnProperty.call(serverModul, p)) server[p] = serverModul[p];
        if (ausstehend[id + '/' + p]) pend[p] = true;
      });
      var r = fuehreZusammen(lokal, server, pend);
      var pfade = Object.keys(r.uebernehmen);
      pfade.forEach(function (p) { schreibeInnen(m.store, p, r.uebernehmen[p]); });
      if (pfade.length > 0 && typeof opt.beiAenderung === 'function') {
        try {
          opt.beiAenderung(id);
        } catch (e) {
          console.error('Sync: Neuzeichnen fehlgeschlagen:', e);
        }
      }
    });
  }

  // Zuerst ausstehende Änderungen senden, dann den Stand holen und zusammenführen.
  // Liefert true bei Erfolg. Fehler werden nicht geworfen (die App läuft lokal weiter).
  function abrufen() {
    if (abrufLauf) return abrufLauf;
    if (!aktiv()) return Promise.resolve(false);
    abrufLauf = senden()
      .then(function () {
        if (!aktiv()) return false;
        return opt
          .api('/api/state')
          .then(function (antwort) { return antwort.json(); })
          .then(function (state) {
            uebernehmeState(state);
            letzteAm = opt.now();
            return true;
          });
      })
      .catch(function (e) {
        if (e && e.status === 401) aus = true;
        return false;
      })
      .then(function (ok) {
        abrufLauf = null;
        return ok;
      });
    return abrufLauf;
  }

  return {
    // Hook für erzeugeStore(modulId, speicher, hook): der Store meldet Schreiben und Löschen.
    hook: function (modulId, pfade) {
      function gehoert(p) { return pfade.indexOf(p) >= 0; }
      return {
        geschrieben: function (pfad) {
          if (innen || !gehoert(pfad)) return;
          markiere(modulId + '/' + pfad);
          senden();
        },
        entfernt: function (pfad) {
          if (innen || !gehoert(pfad)) return;
          loesche(modulId + '/' + pfad);
        },
      };
    },

    // Den fertigen Store des Moduls anmelden (der Sync liest und schreibt dort).
    registriere: function (modulId, store, pfade) {
      module[modulId] = { store: store, pfade: pfade.slice() };
    },

    senden: senden,
    abrufen: abrufen,

    // Für die Stand-Zeile: aktiv (false = "Synchronisierung aus"), letzteAm (Date oder null),
    // gestartetAm (Date, Bezugspunkt, solange noch nichts geklappt hat), ausstehend (Anzahl
    // nicht gesendeter Änderungen).
    status: function () {
      return { aktiv: aktiv(), letzteAm: letzteAm, gestartetAm: gestartetAm, ausstehend: Object.keys(ausstehend).length };
    },
  };
}
