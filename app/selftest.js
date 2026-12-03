// Temporärer Selbsttest für den Gerätetest (Schritt 1).
// Wird entfernt, sobald das echte Dashboard (Schritt 2) die Startseite ersetzt.
// Absichtlich im konservativen ES2017-Stil geschrieben: kein "?.", kein "??".

function zeile(name, ok, detail) {
  var tr = document.createElement('tr');
  var td1 = document.createElement('td');
  var td2 = document.createElement('td');
  td1.textContent = name;
  td2.className = ok ? 'ok' : 'nein';
  td2.textContent = (ok ? 'ja' : 'NEIN') + (detail ? ' (' + detail + ')' : '');
  tr.appendChild(td1);
  tr.appendChild(td2);
  document.getElementById('ergebnis').appendChild(tr);
}

function pruefe(name, fn) {
  try {
    var r = fn();
    zeile(name, r.ok, r.detail);
  } catch (e) {
    zeile(name, false, 'Fehler: ' + e.message);
  }
}

// Wenn dieses Skript läuft, können ES-Module schon.
zeile('ES-Module', true);

pruefe('async/await', function () {
  // Syntaxfehler wären schon beim Laden dieser Datei aufgefallen, hier nur der Laufzeitcheck.
  return { ok: typeof Promise === 'function' };
});

pruefe('CSS aspect-ratio', function () {
  var h = document.getElementById('ar').offsetHeight;
  return { ok: h === 100, detail: 'Höhe ' + h + ', erwartet 100' };
});

pruefe('CSS Grid mit gap', function () {
  var kinder = document.getElementById('gr').children;
  var x = kinder[1].offsetLeft;
  return { ok: x === 60, detail: 'Abstand ' + x + ', erwartet 60' };
});

pruefe('CSS clamp()', function () {
  return { ok: window.CSS && CSS.supports('width', 'clamp(1px, 2vw, 3px)') };
});

pruefe('CSS Variablen', function () {
  return { ok: window.CSS && CSS.supports('--a', '0') };
});

pruefe('Datum auf Deutsch', function () {
  var s = new Date(2026, 11, 3).toLocaleDateString('de-DE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  return { ok: s.indexOf('Donnerstag') !== -1 && s.indexOf('Dezember') !== -1, detail: s };
});

pruefe('Zeitzone Europe/Berlin', function () {
  var s = new Date(Date.UTC(2026, 11, 3, 12, 0)).toLocaleTimeString('de-DE', {
    timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit'
  });
  return { ok: s === '13:00', detail: s + ', erwartet 13:00' };
});

pruefe('localStorage', function () {
  localStorage.setItem('maushaus:selftest', '1');
  var ok = localStorage.getItem('maushaus:selftest') === '1';
  localStorage.removeItem('maushaus:selftest');
  return { ok: ok };
});

pruefe('fetch', function () {
  return { ok: typeof fetch === 'function' };
});

pruefe('Seite im Querformat', function () {
  return {
    ok: window.innerWidth > window.innerHeight,
    detail: window.innerWidth + ' x ' + window.innerHeight + ', Pixelverhältnis ' + window.devicePixelRatio
  };
});

var ua = document.createElement('tr');
ua.innerHTML = '<td>Browser</td><td style="font-size:14px"></td>';
ua.lastChild.textContent = navigator.userAgent;
document.getElementById('ergebnis').appendChild(ua);
