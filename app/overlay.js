// Verhalten eines Overlays: sichtbar, solange das Ziel ruhig ist. Antippen blendet es für eine
// Pause aus, danach kommt es wieder (falls das Ziel dann noch ruhig ist).
// Kein DOM hier: Anzeigen und Zeitgeber kommen von außen, damit sich alles mit Node testen lässt.

export var PAUSE_STANDARD_SEKUNDEN = 20;

// zeige(sichtbar): Overlay ein- oder ausblenden. zeitgeber: { setTimeout, clearTimeout }.
export function erzeugeOverlay(zeige, zeitgeber, pauseSekunden) {
  var pauseMs = (pauseSekunden > 0 ? pauseSekunden : PAUSE_STANDARD_SEKUNDEN) * 1000;
  var ruhig = false;
  var timer = null; // läuft während der Pause
  var sichtbar = false;

  function aktualisiere() {
    sichtbar = ruhig && timer === null;
    zeige(sichtbar);
  }

  return {
    setzeRuhig: function (wert) {
      ruhig = wert === true;
      // Gibt es etwas zu sehen, ist die Pause erledigt.
      if (!ruhig && timer !== null) {
        zeitgeber.clearTimeout(timer);
        timer = null;
      }
      aktualisiere();
    },
    tippe: function () {
      if (!sichtbar) return;
      timer = zeitgeber.setTimeout(function () {
        timer = null;
        aktualisiere();
      }, pauseMs);
      aktualisiere();
    },
  };
}
