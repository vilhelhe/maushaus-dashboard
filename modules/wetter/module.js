// Modul Wetter (Platzhalter): zeigt nur eine feste Grafik, noch keine echten Wetterdaten.
// Es ist das zweite Modul nach Müll und prüft damit den Modul-Vertrag. Es braucht weder
// Worker noch Store; später ersetzt man nur load() und render() durch echtes Wetter.

export default {
  id: 'wetter',
  name: 'Wetter',
  refreshMinutes: 60,
  minSize: { w: 500, h: 400 },

  load: function (ctx) {
    return Promise.resolve(null);
  },

  render: function (el, daten, ctx) {
    var doc = el.ownerDocument;
    // Nur einmal bauen: nichts zu aktualisieren, solange es keine Daten gibt.
    if (el.__wetter && el.__wetter.parentNode === el) return;
    var wurzel = doc.createElement('div');
    wurzel.className = 'wetter';
    var name = doc.createElement('h2');
    name.className = 'wetter-name';
    name.textContent = 'Wetter';
    var bild = doc.createElement('img');
    bild.className = 'wetter-bild';
    bild.alt = '';
    bild.setAttribute('src', 'modules/wetter/platzhalter.svg');
    var hinweis = doc.createElement('div');
    hinweis.className = 'wetter-hinweis';
    hinweis.textContent = 'Kommt später';
    wurzel.appendChild(name);
    wurzel.appendChild(bild);
    wurzel.appendChild(hinweis);
    el.textContent = '';
    el.appendChild(wurzel);
    el.__wetter = wurzel;
  },
};
