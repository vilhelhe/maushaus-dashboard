// Aufrufe an den Worker. Die Adresse und der Token leben nur hier im Kern; Module bekommen
// nur die fertige Funktion als ctx.api(pfad, optionen).
//
// api(pfad, optionen) liefert ein Promise auf die Antwort (Response) bei Status 2xx.
// Sonst wird mit einem Fehler abgelehnt:
//   e.name === 'ApiFehler', e.status (HTTP-Status, 0 ohne Token), e.keinToken (true ohne Token)
// Ein Netzfehler kommt unverändert von fetch (TypeError, ohne e.status).
// In Fehlertexten steht weder die Adresse noch der Token.

function apiFehler(text, status, keinToken) {
  var e = new Error(text);
  e.name = 'ApiFehler';
  e.status = status;
  if (keinToken) e.keinToken = true;
  return e;
}

// opt: { basisUrl, token: function () -> Text oder null, fetch: Funktion (Standard: window.fetch) }
export function erzeugeApi(opt) {
  var basis = String(opt.basisUrl || '').replace(/\/+$/, '');
  return function api(pfad, optionen) {
    var token = opt.token();
    if (!token) return Promise.reject(apiFehler('Kein Token', 0, true));
    var o = optionen || {};
    var kopf = Object.assign({}, o.headers || {}, { Authorization: 'Bearer ' + token });
    var anfrage = Object.assign({}, o, { headers: kopf, cache: 'no-store' });
    return opt.fetch(basis + pfad, anfrage).then(function (antwort) {
      if (!antwort.ok) throw apiFehler('Worker antwortet mit ' + antwort.status, antwort.status, false);
      return antwort;
    });
  };
}
