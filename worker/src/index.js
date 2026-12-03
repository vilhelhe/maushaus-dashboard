// Gemeinsamer Cloudflare Worker des Maushaus Dashboards (Abschnitt 14).
// Routen: OPTIONS, GET /api/state, PUT /api/<modul>/<pfad>, GET /api/proxy/<quelle>.

import * as muell from './modules/muell.js';

// Registrierte Module. Ein neues Modul kommt hier hinzu und bringt seine Prüfregeln mit.
var MODULE = [muell];

var SIEBEN_TAGE = 7 * 24 * 60 * 60;
var PROXY_CACHE_SEKUNDEN = 15 * 60;
var MAX_BODY = 1024;

// ---------- Hilfsfunktionen ----------

export function corsHeader(request, env) {
  var origin = request.headers.get('Origin');
  // Nur die eine erlaubte Origin, nie "*".
  if (!origin || !env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function antwort(status, body, extra, contentType) {
  var h = Object.assign({ 'Cache-Control': 'no-store' }, extra || {});
  if (typeof body !== 'string' && body !== null) {
    body = JSON.stringify(body);
    h['Content-Type'] = 'application/json; charset=utf-8';
  } else if (contentType) {
    h['Content-Type'] = contentType;
  }
  return new Response(body, { status: status, headers: h });
}

// SHA-256 beider Werte, dann Byte für Byte vergleichen ohne vorzeitigen Abbruch:
// Die Dauer verrät so nichts über die Anzahl richtiger Zeichen (konstante Zeit).
async function sha256(text) {
  var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

export async function tokenStimmt(request, env) {
  var secret = env.SYNC_TOKEN;
  if (typeof secret !== 'string' || secret === '') return false; // ohne Secret nie durchlassen
  var kopf = request.headers.get('Authorization') || '';
  var m = /^Bearer (.+)$/.exec(kopf);
  if (!m) return false;
  var a = await sha256(m[1]);
  var b = await sha256(secret);
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function findeModul(id) {
  for (var i = 0; i < MODULE.length; i++) if (MODULE[i].id === id) return MODULE[i];
  return null;
}

// ---------- Routen ----------

async function leseState(env) {
  var ergebnis = {};
  for (var i = 0; i < MODULE.length; i++) {
    var mod = MODULE[i];
    var werte = await Promise.all(
      mod.paths.map(function (p) {
        return env.MAUSHAUS_KV.get(mod.id + ':' + p, { type: 'json' });
      })
    );
    ergebnis[mod.id] = {};
    mod.paths.forEach(function (p, j) {
      ergebnis[mod.id][p] = werte[j] === undefined ? null : werte[j];
    });
  }
  return ergebnis;
}

async function schreibeEintrag(request, env, mod, pfad, cors) {
  var text = await request.text();
  if (text.length > MAX_BODY) return antwort(413, { error: 'Wert zu groß' }, cors);
  var wert;
  try {
    wert = JSON.parse(text);
  } catch (e) {
    return antwort(400, { error: 'kein gültiges JSON' }, cors);
  }
  var fehler = mod.validate(pfad, wert);
  if (fehler) return antwort(400, { error: fehler }, cors);
  var eintrag = { pickup: wert.pickup, done: wert.done, updatedAt: Date.now() };
  await env.MAUSHAUS_KV.put(mod.id + ':' + pfad, JSON.stringify(eintrag), {
    expirationTtl: SIEBEN_TAGE,
  });
  return antwort(200, eintrag, cors);
}

async function proxy(name, env, cors) {
  // Nur benannte Quellen: muell-ics -> Secret SRC_MUELL_ICS. Die App sendet nie eine URL.
  if (!/^[a-z0-9-]+$/.test(name)) return antwort(404, { error: 'unbekannte Quelle' }, cors);
  var url = env['SRC_' + name.toUpperCase().replace(/-/g, '_')];
  if (typeof url !== 'string' || url === '') {
    return antwort(404, { error: 'unbekannte Quelle' }, cors);
  }
  var quelle;
  try {
    quelle = await fetch(url, {
      cf: { cacheTtl: PROXY_CACHE_SEKUNDEN, cacheEverything: true },
    });
  } catch (e) {
    return antwort(502, { error: 'Quelle nicht erreichbar' }, cors); // URL nie ausgeben
  }
  if (!quelle.ok) return antwort(502, { error: 'Quelle antwortet mit Fehler' }, cors);
  var inhalt = await quelle.text();
  return antwort(200, inhalt, cors, quelle.headers.get('Content-Type') || 'text/plain; charset=utf-8');
}

export async function behandle(request, env) {
  var cors = corsHeader(request, env);

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  if (!(await tokenStimmt(request, env))) {
    return antwort(401, { error: 'nicht autorisiert' }, cors);
  }

  var teile = new URL(request.url).pathname.split('/').filter(Boolean);
  if (teile[0] !== 'api' || teile.length < 2) return antwort(404, { error: 'nicht gefunden' }, cors);

  if (teile[1] === 'state' && teile.length === 2) {
    if (request.method !== 'GET') return antwort(405, { error: 'Methode nicht erlaubt' }, cors);
    return antwort(200, await leseState(env), cors);
  }

  if (teile[1] === 'proxy' && teile.length === 3) {
    if (request.method !== 'GET') return antwort(405, { error: 'Methode nicht erlaubt' }, cors);
    return proxy(teile[2], env, cors);
  }

  var mod = findeModul(teile[1]);
  var pfad = teile.slice(2).join('/');
  if (!mod || mod.paths.indexOf(pfad) === -1) return antwort(404, { error: 'nicht gefunden' }, cors);
  if (request.method !== 'PUT') return antwort(405, { error: 'Methode nicht erlaubt' }, cors);
  return schreibeEintrag(request, env, mod, pfad, cors);
}

export default {
  fetch: function (request, env) {
    return behandle(request, env).catch(function () {
      // Keine Details nach außen (könnten Secrets enthalten).
      return antwort(500, { error: 'interner Fehler' }, corsHeader(request, env));
    });
  },
};
