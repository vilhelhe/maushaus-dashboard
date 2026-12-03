// Konfiguration des Moduls Müll: Schwellen als Konstanten, damit sie an einer Stelle stehen.

// Ab dieser Stunde (Gerätezeit, 0 bis 23) gilt am Abend vor der Abholung die Warnung.
export var ABEND_WARNUNG_AB = 20;

// Bis zu dieser Stunde gilt am Abholtag die Morgen-Warnung, danach "verpasst".
// Geleert wird oft erst zwischen 9 und 10 Uhr, daher erst um 12 Uhr.
export var MORGEN_WARNUNG_BIS = 12;

// Maßgebliche Zeitzone für "heute" und die Uhrzeit.
export var ZEITZONE = 'Europe/Berlin';
