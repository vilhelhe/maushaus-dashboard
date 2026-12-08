// Modul Fotos: zeigt ein Bild. Vorerst nur die Maus (liegt jetzt im Müllmodul), eine Quelle für
// private Fotos kommt später (private Fotos gehören nicht ins Repository).
//
// Das Modul weiß nicht, dass es über einem anderen liegt: Wann es sichtbar ist und was beim
// Antippen passiert, entscheidet der Kern.

var PLATZHALTER = { src: 'modules/muell/icons/maus-ruhig.svg', alt: 'Heute kein Müll' };

export default {
  id: 'fotos',
  name: 'Fotos',
  refreshMinutes: 1440,
  minSize: { w: 400, h: 440 },

  load: function () {
    return Promise.resolve(PLATZHALTER);
  },

  // Das Bild nur einmal anlegen: Es lädt auch ausgeblendet schon vorab.
  render: function (el, bild) {
    var img = el.firstChild;
    if (!img || img.className !== 'fotos-bild') {
      el.textContent = '';
      img = el.ownerDocument.createElement('img');
      img.className = 'fotos-bild';
      el.appendChild(img);
    }
    if (img.getAttribute('src') !== bild.src) {
      img.setAttribute('src', bild.src);
      img.alt = bild.alt;
    }
  },
};
