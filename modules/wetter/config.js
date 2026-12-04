// Konfiguration des Moduls Wetter: Abschnittszeiten und Schwellen an einer Stelle.

// Ab dieser Stunde (Gerätezeit) zeigt das Modul den Folgetag.
export var MORGEN_AB = 20;

// Tagesabschnitte: "von" und "bis" sind volle Stunden, beide zählen mit.
// "extrem" sagt, welche gefühlte Temperatur zählt: morgens und abends die kälteste, mittags die wärmste.
export var ABSCHNITTE = [
  { key: 'morgens', name: 'Morgens', von: 6, bis: 10, extrem: 'min' },
  { key: 'mittags', name: 'Mittags', von: 11, bis: 15, extrem: 'max' },
  { key: 'abends', name: 'Abends', von: 17, bis: 21, extrem: 'min' },
];

// Nieselregen unterhalb dieser Menge (mm je Stunde) zählt als bedeckt.
export var NIESEL_AB_MM = 0.1;
