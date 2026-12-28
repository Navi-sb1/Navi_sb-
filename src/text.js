'use strict';

/**
 * Normalisierung für Suche und Sortierung.
 *
 * SQLite vergleicht mit LIKE nur ASCII-Buchstaben ohne Rücksicht auf Groß- und
 * Kleinschreibung – „österle“ fände „Österle“ nicht. Deshalb wird hier in
 * JavaScript normalisiert, und zwar in zwei Lesarten:
 *
 *   A: Umlaute wie der Grundbuchstabe (ü → u), damit „muller“ „Müller“ findet
 *   B: Umlaute ausgeschrieben (ü → ue), damit „mueller“ „Müller“ findet
 */

/**
 * Akzente (nach der Zerlegung eigene Zeichen) und unsichtbare Formatierungszeichen wie
 * weiche Trennstriche: Beides soll für Suche und Sortierung keine Rolle spielen.
 */
const KOMBINIERENDE_ZEICHEN = /[\p{M}\p{Cf}]+/gu;

/**
 * Unsichtbare Formatierungszeichen, wie sie beim Kopieren aus Webseiten, PDFs und
 * Textverarbeitungen mitkommen: weiche Trennstriche, Zeichen ohne Breite, Marken für die
 * Schreibrichtung. Die beiden Verbindungszeichen bleiben, weil manche Schriften sie brauchen.
 */
const UNSICHTBARE_ZEICHEN = /(?![\u200c\u200d])\p{Cf}/gu;
/** Zeichen, die wie ein Leerzeichen aussehen, aber als Buchstabe oder Symbol gelten. */
const LEER_AUSSEHENDE_ZEICHEN = /[\u115f\u1160\u2800\u3164\uffa0]/g;

/**
 * Entfernt unsichtbare Zeichen. Bleibt nichts Sichtbares übrig – nur Leerraum, Verbindungszeichen
 * oder Zusätze wie Akzente und Varianten-Wähler ohne einen Buchstaben, an dem sie hängen –, ist
 * das Ergebnis leer.
 */
function ohneUnsichtbares(text) {
  const bereinigt = String(text ?? '').replace(UNSICHTBARE_ZEICHEN, '').replace(LEER_AUSSEHENDE_ZEICHEN, ' ');
  return /[^\s\p{M}\p{Cf}]/u.test(bereinigt) ? bereinigt : '';
}

/**
 * Buchstaben, die Unicode nicht in „Grundbuchstabe + Zeichen“ zerlegt – ohne diese
 * Tabelle fände „malgorzata“ nicht „Małgorzata“ und „yildiz“ nicht „Yıldız“.
 * Je Buchstabe: [Lesart A, Lesart B].
 */
const SONDERBUCHSTABEN = {
  ß: ['ss', 'ss'],
  ł: ['l', 'l'],
  ø: ['o', 'oe'],
  đ: ['d', 'dj'],
  ð: ['d', 'd'],
  ı: ['i', 'i'],
  æ: ['ae', 'ae'],
  œ: ['oe', 'oe'],
  þ: ['th', 'th'],
};
const SONDERBUCHSTABE = new RegExp(`[${Object.keys(SONDERBUCHSTABEN).join('')}]`, 'g');

function ohneAkzente(text) {
  return text.normalize('NFKD').replace(KOMBINIERENDE_ZEICHEN, '');
}

/** Lesart A, auch Grundlage der Sortierung (DIN 5007-1: ä wie a). */
function normA(text) {
  return ohneAkzente(String(text ?? '').toLowerCase()).replace(SONDERBUCHSTABE, (zeichen) => SONDERBUCHSTABEN[zeichen][0]);
}

/** Lesart B (DIN 5007-2: ä wie ae). */
function normB(text) {
  const klein = String(text ?? '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(SONDERBUCHSTABE, (zeichen) => SONDERBUCHSTABEN[zeichen][1]);
  return ohneAkzente(klein);
}

const MAX_SUCHBEGRIFFE = 8;

/**
 * Zerlegt eine Sucheingabe in Begriffe; jeder Begriff muss später irgendwo vorkommen –
 * in Lesart A oder in Lesart B.
 */
function suchbegriffe(eingabe) {
  return ohneUnsichtbares(eingabe)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_SUCHBEGRIFFE)
    .map((begriff) => {
      const a = normA(begriff);
      // „K10007“ ohne Bindestrich findet auch die Kundennummer K-10007. Die Eingabe selbst
      // bleibt als Lesart A erhalten: Eine Firma kann ja „K12345 Logistik“ heißen.
      const kundennummer = /^k(\d{5,})$/.exec(a);
      return { a, b: kundennummer ? `k-${kundennummer[1]}` : normB(begriff) };
    });
}

/** Kommt der Suchbegriff (in einer der beiden Lesarten) im Text vor? */
function enthaelt(text, begriffA, begriffB) {
  return normA(text).includes(begriffA) || normB(text).includes(begriffB);
}

/**
 * Rufnummer als reine Ziffernfolge, damit „0221 4710-101“, „02214710101“ und
 * „+49 221 4710101“ dasselbe bedeuten. Die deutsche Ländervorwahl wird zur führenden 0.
 */
function rufnummer(text) {
  const roh = String(text ?? '').trim();
  const mitPlus = roh.startsWith('+');
  if (!mitPlus && !roh.replace(/\D/g, '').startsWith('00')) return roh.replace(/\D/g, '');
  // International geschrieben. In „+49 (0) 221 …“ wird die eingeklammerte 0 nur im Inland mitgewählt.
  const ziffern = roh.replace(/\(0\)/g, '').replace(/\D/g, '').slice(mitPlus ? 0 : 2);
  return ziffern.startsWith('49') ? `0${ziffern.slice(2)}` : ziffern;
}

const MIN_ZIFFERN_RUFNUMMER = 6;

/** Sieht die Sucheingabe wie eine Rufnummer aus? Dann ihre Ziffernfolge, sonst null. */
function rufnummerAusSuche(eingabe) {
  const text = String(eingabe ?? '').trim();
  if (!/^[\d\s+\-/().]+$/.test(text)) return null;
  const ziffern = rufnummer(text);
  return ziffern.length >= MIN_ZIFFERN_RUFNUMMER ? ziffern : null;
}

module.exports = { normA, normB, suchbegriffe, enthaelt, rufnummer, rufnummerAusSuche, ohneUnsichtbares };
