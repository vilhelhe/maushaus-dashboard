// Modul Müll (Gerüst, Schritt 2): zeigt nur vier Platzhalter-Kacheln.
// Kalender, Zustandslogik und Icons kommen in den Schritten 4 bis 7.
// Das Modul spricht nur über den Modul-Vertrag mit dem Kern: kein localStorage,
// keine Worker-Adresse, kein Wissen über das Raster.

// Reihenfolge und Namen wie im Referenzprototyp (docs/referenz/dashboard-layout.html)
var ARTEN = [
  { key: 'gelb', name: 'Gelbe Tonne' },
  { key: 'rest', name: 'Restmüll' },
  { key: 'bio', name: 'Biomüll' },
  { key: 'papier', name: 'Papiermüll' },
];

// Größen immer als Vielfaches von --u (1 % der Flächenbreite), nie in vw oder Pixeln.
function u(n) {
  return 'calc(var(--u) * ' + n + ')';
}

function baue(doc, tag, stil, text) {
  var e = doc.createElement(tag);
  e.style.cssText = stil;
  if (text) e.textContent = text;
  return e;
}

export default {
  id: 'muell',
  name: 'Müll',
  refreshMinutes: 60,
  minSize: { w: 1200, h: 480 },

  // Noch keine Daten: Schritt 4 holt hier den Kalender.
  load: function (ctx) {
    return Promise.resolve(null);
  },

  render: function (el, daten, ctx) {
    var doc = el.ownerDocument;
    el.textContent = '';
    var reihe = baue(doc, 'div',
      'display:grid;grid-template-columns:repeat(4,1fr);height:100%;gap:' + u(1.6) + ';');

    ARTEN.forEach(function (art) {
      var kachel = baue(doc, 'div',
        'min-width:0;min-height:0;display:flex;flex-direction:column;align-items:center;' +
        'justify-content:space-between;box-sizing:border-box;' +
        'background:var(--card);border:' + u(0.5) + ' solid var(--line);border-radius:' + u(1.6) + ';' +
        'padding:' + u(1.4) + ' ' + u(1) + ';');
      kachel.setAttribute('data-art', art.key);
      kachel.appendChild(baue(doc, 'h2', 'margin:0;font-size:' + u(2.4) + ';', art.name));
      kachel.appendChild(baue(doc, 'div', 'flex:1;'));
      kachel.appendChild(baue(doc, 'div',
        'font-size:' + u(2.2) + ';font-weight:700;text-align:center;color:var(--mute);', 'Platzhalter'));
      kachel.appendChild(baue(doc, 'div',
        'font-size:' + u(1.6) + ';text-align:center;color:var(--mute);min-height:' + u(2.2) + ';',
        'Modul im Aufbau'));
      reihe.appendChild(kachel);
    });

    el.appendChild(reihe);
  },
};
