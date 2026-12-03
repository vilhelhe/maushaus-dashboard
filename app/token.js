// Token pro Gerät: einmal über einen Link mit "#token=..." übergeben, im localStorage
// gespeichert und aus der Adresszeile entfernt. Das Fragment (alles nach "#") geht nie an
// einen Server. Der Token wird nie geloggt und nie in Fehlermeldungen geschrieben.
//
// Reine Funktionen mit übergebenen Abhängigkeiten, damit sie sich mit Node testen lassen.

var SCHLUESSEL = 'maushaus-token';

// Token aus dem Fragment lesen. Gibt { token, rest } zurück: token (Text oder null) und das
// Fragment ohne den Token-Teil (andere Parameter bleiben erhalten).
export function leseFragment(hash) {
  var roh = typeof hash === 'string' && hash.charAt(0) === '#' ? hash.slice(1) : '';
  var teile = roh === '' ? [] : roh.split('&');
  var token = null;
  var rest = [];
  teile.forEach(function (t) {
    if (t.indexOf('token=') === 0) {
      var wert = t.slice(6);
      try {
        wert = decodeURIComponent(wert);
      } catch (e) {
        // unlesbar kodiert: den Rohwert nehmen
      }
      if (wert !== '') token = wert;
    } else if (t !== '') {
      rest.push(t);
    }
  });
  return { token: token, rest: rest.join('&') };
}

// Gespeicherten Token holen (oder null). Der Zugriff auf den Speicher kann werfen.
export function holeToken(speicher) {
  if (!speicher) return null;
  try {
    var t = speicher.getItem(SCHLUESSEL);
    return typeof t === 'string' && t !== '' ? t : null;
  } catch (e) {
    return null;
  }
}

// Beim Start aufrufen. Steht ein Token im Fragment, wird er gespeichert und das Fragment aus
// der Adresszeile entfernt. Gibt true zurück, wenn ein neuer Token übernommen wurde.
//   ort:     { hash, pathname, search } (window.location)
//   speicher: localStorage oder null
//   verlauf: { replaceState } (window.history)
export function uebernimmToken(ort, speicher, verlauf) {
  var f = leseFragment(ort.hash);
  if (f.token === null) return false;
  // Ohne nutzbaren Speicher bleibt das Fragment stehen, sonst ginge der Token verloren.
  if (!speicher) return false;
  try {
    speicher.setItem(SCHLUESSEL, f.token);
  } catch (e) {
    return false;
  }
  var neu = ort.pathname + ort.search + (f.rest ? '#' + f.rest : '');
  try {
    verlauf.replaceState(null, '', neu);
  } catch (e) {
    // Adresszeile nicht änderbar: unkritisch, der Token ist gespeichert.
  }
  return true;
}
