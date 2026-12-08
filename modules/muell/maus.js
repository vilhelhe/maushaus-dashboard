// Verhalten der Maus im Müllmodul: Sie überdeckt die Kacheln, wenn nichts zu tun ist ('ruhig')
// oder alles erledigt ist ('erledigt'). Antippen blendet sie für eine Pause aus.
// Kein DOM hier: Anzeigen und Zeitgeber kommen von außen, damit sich alles mit Node testen lässt.
//
// Regeln:
//  - 'ruhig': die Maus erscheint sofort.
//  - 'erledigt': erscheint erst nach der Pause, wenn die Lage sich im laufenden Betrieb ändert
//    (letzte offene Tonne erledigt). War schon beim ersten Zeichnen alles erledigt (Neuladen),
//    erscheint sie sofort.
//  - 'aktiv' (etwas ist offen oder unklar): keine Maus, eine laufende Pause endet.
//  - Dieselbe Lage nochmal zu melden ändert nichts (die Pause läuft weiter).

export var PAUSE_STANDARD_SEKUNDEN = 20;

// zeige(art): art ist 'ruhig', 'erledigt' oder null (keine Maus).
// zeitgeber: { setTimeout, clearTimeout }.
export function erzeugeMaus(zeige, zeitgeber, pauseSekunden) {
  var pauseMs = (pauseSekunden > 0 ? pauseSekunden : PAUSE_STANDARD_SEKUNDEN) * 1000;
  var lage = 'aktiv';
  var erstesMal = true;
  var timer = null;
  var gezeigt;

  function aktualisiere() {
    var art = lage !== 'aktiv' && timer === null ? lage : null;
    if (art !== gezeigt) zeige(gezeigt = art);
  }

  function startePause() {
    if (timer !== null) zeitgeber.clearTimeout(timer);
    timer = zeitgeber.setTimeout(function () {
      timer = null;
      aktualisiere();
    }, pauseMs);
  }

  return {
    setzeLage: function (neu) {
      var wechsel = neu !== lage;
      lage = neu;
      if (wechsel) {
        if (timer !== null) {
          zeitgeber.clearTimeout(timer);
          timer = null;
        }
        if (lage === 'erledigt' && !erstesMal) startePause();
      }
      erstesMal = false;
      aktualisiere();
    },
    tippe: function () {
      if (gezeigt == null) return;
      startePause();
      aktualisiere();
    },
  };
}
