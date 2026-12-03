// Abgleich zwischen lokalem Stand und Worker: reine Funktionen ohne Netz, Speicher und DOM.
//
// Regeln (Abschnitt 14 des Architekturdokuments):
//  1. Ein ausstehender lokaler Eintrag gewinnt immer und wird (erneut) gesendet.
//  2. Sonst entscheidet updatedAt: Der Server gewinnt nur, wenn sein Eintrag neuer ist.
//     Eine ältere Serverantwort (KV ist verzögert konsistent) ändert nichts.
//  3. Meldet der Server für einen Pfad nichts (null), bleibt der lokale Stand.
//
// Ein Eintrag hat die Form { pickup, done, updatedAt }. updatedAt ist eine Zahl
// (Millisekunden, so schreibt der Worker); ältere lokale Einträge tragen einen ISO-Text.

// Zeit eines Eintrags in Millisekunden, 0 wenn nicht lesbar.
export function zeit(eintrag) {
  if (!eintrag || typeof eintrag !== 'object') return 0;
  var u = eintrag.updatedAt;
  if (typeof u === 'number' && isFinite(u)) return u;
  if (typeof u === 'string') {
    var t = new Date(u).getTime();
    if (!isNaN(t)) return t;
  }
  return 0;
}

// Sieht der Eintrag brauchbar aus? Schützt vor einer unerwarteten Serverantwort.
export function istGueltig(eintrag) {
  return !!eintrag && typeof eintrag === 'object' &&
    typeof eintrag.pickup === 'string' && typeof eintrag.done === 'boolean';
}

function gleich(a, b) {
  return a.pickup === b.pickup && a.done === b.done && zeit(a) === zeit(b);
}

// lokal:      { pfad: Eintrag } (nur synchronisierte Pfade, fehlende Pfade weglassen)
// server:     { pfad: Eintrag oder null } aus GET /api/state
// ausstehend: { pfad: true }
// Ergebnis:   { uebernehmen: { pfad: Eintrag }, senden: [pfad, ...] }
//   uebernehmen: Einträge vom Server, die lokal gespeichert werden sollen
//   senden:      Pfade mit ausstehender Änderung, die gesendet werden sollen
export function fuehreZusammen(lokal, server, ausstehend) {
  var ergebnis = { uebernehmen: {}, senden: [] };
  var pfade = {};
  Object.keys(lokal || {}).forEach(function (p) { pfade[p] = true; });
  Object.keys(server || {}).forEach(function (p) { pfade[p] = true; });
  Object.keys(ausstehend || {}).forEach(function (p) { if (ausstehend[p]) pfade[p] = true; });

  Object.keys(pfade).sort().forEach(function (pfad) {
    var l = lokal ? lokal[pfad] : undefined;
    var s = server ? server[pfad] : undefined;
    if (ausstehend && ausstehend[pfad] && istGueltig(l)) {
      ergebnis.senden.push(pfad);
      return;
    }
    if (!istGueltig(s)) return;
    if (!istGueltig(l)) {
      ergebnis.uebernehmen[pfad] = s;
      return;
    }
    if (zeit(s) > zeit(l) && !gleich(s, l)) ergebnis.uebernehmen[pfad] = s;
  });
  return ergebnis;
}

// Ein PUT war erfolgreich. gesendet: der Eintrag, den wir geschickt haben. aktuell: der lokale
// Eintrag jetzt. antwort: der vom Worker gespeicherte Eintrag.
// Hat sich lokal inzwischen etwas geändert (erneutes Tippen während der Anfrage), bleibt die
// neuere Änderung ausstehend und wird nicht überschrieben.
// Ergebnis: { ersetze: Eintrag oder null, ausstehendBleibt: boolean }
export function nachErfolg(gesendet, aktuell, antwort) {
  var unveraendert = istGueltig(aktuell) && gleich(aktuell, gesendet);
  if (!unveraendert) return { ersetze: null, ausstehendBleibt: true };
  return { ersetze: istGueltig(antwort) ? antwort : null, ausstehendBleibt: false };
}
