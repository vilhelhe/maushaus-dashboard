// Konfiguration des Moduls Müll: Schwellen als Konstanten, damit sie an einer Stelle stehen.

// Ab dieser Stunde (Gerätezeit, 0 bis 23) gilt am Abend vor der Abholung die Warnung.
export var ABEND_WARNUNG_AB = 20;

// Bis zu dieser Stunde gilt am Abholtag die Morgen-Warnung, danach "verpasst".
// Geleert wird oft erst zwischen 9 und 10 Uhr, daher erst um 12 Uhr.
export var MORGEN_WARNUNG_BIS = 12;

// Maßgebliche Zeitzone für "heute" und die Uhrzeit.
export var ZEITZONE = 'Europe/Berlin';

// Nach so vielen Stunden ohne erfolgreiches Laden wird die Stand-Zeile auffällig.
export var STAND_ALT_STUNDEN = 24;

// Ein abgeschnittener Kalender (Anbieter kappt bei 64 KiB) soll mindestens so viele Tage
// in die Zukunft reichen. Darunter wird die Stand-Zeile auffällig.
export var KALENDER_MIN_VORLAUF_TAGE = 30;

// Nach so vielen Minuten ohne erfolgreiche Synchronisierung wird die Stand-Zeile auffällig.
export var SYNC_ALT_MINUTEN = 10;

// Ordner der Tonnen-Icons, relativ zur Seite (wie app/style.css in index.html).
export var ICON_ORDNER = 'modules/muell/icons/';

// Müllarten in der Reihenfolge der Kacheln: Schlüssel, Anzeigename, Dateipräfix der Icons.
// Icon-Datei: ICON_ORDNER + praefix + '-' + state + '.svg'
export var ARTEN = [
  { key: 'gelb', name: 'Gelbe Tonne', praefix: 'gelbe-tonne' },
  { key: 'rest', name: 'Restmüll', praefix: 'restmuell-tonne' },
  { key: 'bio', name: 'Biomüll', praefix: 'biomuell-tonne' },
  { key: 'papier', name: 'Papiermüll', praefix: 'papiermuell-tonne' },
];

// Die sechs States (Abschnitt 9), gebraucht für Icon-Namen und Tests.
export var STATES = ['inactive', 'tomorrow', 'warning-evening', 'warning-morning', 'done', 'missed'];

// Die Maus über den Kacheln (nur Tablet): je Lage ein Bild (siehe maus.js und status.js, mausLage).
export var MAUS_BILDER = {
  ruhig: { src: ICON_ORDNER + 'maus-ruhig.svg', alt: 'Heute kein Müll' },
  erledigt: { src: ICON_ORDNER + 'maus-erledigt.svg', alt: 'Müll erledigt' },
};
