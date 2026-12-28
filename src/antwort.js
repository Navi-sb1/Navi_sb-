'use strict';

/** Bausteine für die Antworten der Routen. */

const BASIS = 'http://lokal.invalid';

/** HTML-Seite. */
function seite(inhalt, status = 200) {
  return { status, koerper: String(inhalt) };
}

/** Umleitung nach einer Aktion (POST → GET), damit „Neu laden“ nichts doppelt ausführt. */
function umleitung(ziel) {
  return { status: 303, ziel };
}

/**
 * Lässt als Rücksprungziel nur Adressen innerhalb der Anwendung zu. Alles andere
 * (fremde Adressen, „//host“, Rückstriche, Steuerzeichen) wird durch `ersatz` ersetzt.
 */
function lokalesZiel(wert, ersatz = '') {
  const text = String(wert ?? '');
  if (text === '' || text.length > 500 || !text.startsWith('/')) return ersatz;
  if (/[\\\u0000-\u0020\u007f]/.test(text)) return ersatz;
  let url;
  try {
    url = new URL(text, BASIS);
  } catch {
    return ersatz;
  }
  // Auch nach dem Auflösen von „/./“ und „/../“ darf nichts wie „//host“ übrig bleiben.
  if (url.origin !== BASIS || url.pathname.startsWith('//')) return ersatz;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Hängt den Schlüssel einer Rückmeldung an ein lokales Ziel an: /kunden/5#x → /kunden/5?ok=…#x */
function mitMeldung(ziel, schluessel) {
  const url = new URL(ziel, BASIS);
  url.searchParams.set('ok', schluessel);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Seitenzahl aus ?seite=…; alles Ungültige ergibt Seite 1. */
function seitenzahl(query) {
  const roh = query.get('seite') ?? '';
  return /^\d{1,6}$/.test(roh) ? Math.max(1, Number(roh)) : 1;
}

/** Sucheingabe aus ?q=…, bereinigt und begrenzt. */
function suchtext(query) {
  return String(query.get('q') ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/** Verweis auf einen Datensatz aus einem Abfrageparameter; null, wenn keiner angegeben ist. */
function kennung(wert) {
  const roh = String(wert ?? '').trim();
  return /^\d{1,15}$/.test(roh) ? Number(roh) : null;
}

module.exports = { seite, umleitung, lokalesZiel, mitMeldung, seitenzahl, suchtext, kennung };
