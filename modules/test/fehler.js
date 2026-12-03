// Testmodul: wirft absichtlich einen Fehler, um die Fehlerisolation zu prüfen.
// Über config.wo lässt sich wählen, wo er auftritt: 'render' (Standard), 'load' oder 'onTick'.
// Nur zum Testen in app/config.js einschalten, nicht im Dauerbetrieb.

export default {
  id: 'testfehler',
  name: 'Fehlermodul',
  refreshMinutes: 60,
  minSize: { w: 300, h: 100 },

  load: function (ctx) {
    if (ctx.config.wo === 'load') throw new Error('Absichtlicher Fehler in load');
    return Promise.resolve(null);
  },

  render: function (el, daten, ctx) {
    var wo = ctx.config.wo || 'render';
    if (wo === 'render') throw new Error('Absichtlicher Fehler in render');
    el.textContent = 'Fehlermodul (Fehler kommt im nächsten Minutentakt aus onTick)';
  },

  onTick: function (now, ctx) {
    if (ctx.config.wo === 'onTick') throw new Error('Absichtlicher Fehler in onTick');
    return false;
  },
};
