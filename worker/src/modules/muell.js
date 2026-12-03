// Prüfregeln des Moduls Müll (Abschnitt 14 des Architekturdokuments).
// Der Worker-Kern kennt nur dieses Format: id, paths, validate(path, value).

export var id = 'muell';

export var paths = ['done/gelb', 'done/rest', 'done/bio', 'done/papier'];

var MAX_BYTES = 1024;

// Prüft ein ISO-Datum JJJJ-MM-TT, auch ob es den Tag wirklich gibt (kein 31.02.).
export function istIsoDatum(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Liefert null, wenn der Wert gültig ist, sonst einen Fehlertext.
// Erlaubt ist genau { pickup, done }; updatedAt setzt der Worker selbst.
export function validate(path, value) {
  if (paths.indexOf(path) === -1) return 'unbekannter Pfad';
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return 'Wert muss ein Objekt sein';
  }
  if (JSON.stringify(value).length > MAX_BYTES) return 'Wert zu groß';
  var keys = Object.keys(value).sort().join(',');
  if (keys !== 'done,pickup') return 'erlaubt sind nur pickup und done';
  if (!istIsoDatum(value.pickup)) return 'pickup ist kein gültiges Datum';
  if (typeof value.done !== 'boolean') return 'done muss true oder false sein';
  return null;
}
