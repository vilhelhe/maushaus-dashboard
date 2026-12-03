// Testmodul: zeigt nur einen festen Text. Beweist, dass sich ein Modul allein über
// app/config.js einbinden lässt und im Raster erscheint (Abnahmekriterium Kern).

export default {
  id: 'testfest',
  name: 'Testmodul',
  refreshMinutes: 60,
  minSize: { w: 300, h: 100 },

  load: function (ctx) {
    return Promise.resolve(null);
  },

  render: function (el, daten, ctx) {
    var text = ctx.config.text || 'Testmodul: fester Text';
    el.textContent = '';
    var box = el.ownerDocument.createElement('div');
    box.style.cssText =
      'height:100%;display:flex;align-items:center;justify-content:center;box-sizing:border-box;' +
      'background:var(--card);border:calc(var(--u) * 0.5) solid var(--line);' +
      'border-radius:calc(var(--u) * 1.6);font-size:calc(var(--u) * 2.4);';
    box.textContent = text;
    el.appendChild(box);
  },
};
