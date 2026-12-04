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

// Nach so vielen Stunden ohne erfolgreiches Laden wird die Stand-Zeile auffällig.
// Kürzer als beim Müll, weil Prognosen schneller veralten.
export var STAND_ALT_STUNDEN = 3;

export var ZEITZONE = 'Europe/Berlin';
export var ICON_ORDNER = 'modules/wetter/icons/';

// Alle Icons (Dateiname ohne .svg), zum Vorladen und für Tests.
export var SYMBOLE = ['sonne', 'mond', 'wolkig', 'wolkig-nacht', 'bedeckt', 'nebel', 'niesel',
  'regen-leicht', 'regen', 'regen-stark', 'schnee', 'gewitter'];

// Beschriftung je Icon (für den Alternativtext).
export var SYMBOL_NAMEN = {
  'sonne': 'Sonnig', 'mond': 'Klar', 'wolkig': 'Wolkig', 'wolkig-nacht': 'Wolkig', 'bedeckt': 'Bedeckt',
  'nebel': 'Nebel', 'niesel': 'Niesel', 'regen-leicht': 'Leichter Regen', 'regen': 'Regen',
  'regen-stark': 'Starker Regen', 'schnee': 'Schnee', 'gewitter': 'Gewitter',
};
