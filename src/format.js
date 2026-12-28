'use strict';

/** Formatierung und Rechnen mit Datum (JJJJ-MM-TT) und Geld (Cent als Ganzzahl). */

const EURO = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const EURO_GERUNDET = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const DEZIMAL = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ZEITPUNKT = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const LANGES_DATUM = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const MS_PRO_TAG = 24 * 60 * 60 * 1000;

// ── Geld ────────────────────────────────────────────────────────────────────

/** 1250000 → „12.500,00 €“ */
function euro(cent) {
  return EURO.format(cent / 100);
}

/** 1250000 → „12.500 €“ (für Kennzahlen und Summen) */
function euroGerundet(cent) {
  return EURO_GERUNDET.format(cent / 100);
}

/** 1250000 → „12.500,00“ (Vorbelegung von Eingabefeldern) */
function euroEingabe(cent) {
  return DEZIMAL.format(cent / 100);
}

/**
 * Liest einen Betrag in deutscher Schreibweise: Punkt als Tausendertrennzeichen,
 * Komma als Dezimaltrennzeichen. „12.500“ sind also zwölftausendfünfhundert.
 * Mehrdeutige Schreibweisen wie „12.5“ oder „12500.50“ werden abgelehnt statt
 * geraten – ein um den Faktor 1000 falscher Auftragswert wäre der teurere Fehler.
 *
 * @returns {{cent: number} | {fehler: string}}
 */
function parseEuro(eingabe) {
  // Das Euro-Zeichen darf davor oder dahinter stehen; Leerzeichen sonst nur zwischen Tausendergruppen.
  const text = String(eingabe ?? '')
    .trim()
    .replace(/^€\s*|\s*€$/g, '');
  if (text === '') return { cent: 0 };
  // Tausendergruppen mit Punkt oder mit Leerzeichen – vollständig und nicht gemischt. Eine Gruppe
  // beginnt nie mit 0: „0.500“ wäre sonst 500 Euro, gemeint sind damit eher 50 Cent.
  const treffer = /^([1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d{0,2}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text);
  if (!treffer) {
    return { fehler: 'Bitte einen Betrag wie 12.500,00 eingeben (Komma als Dezimaltrennzeichen).' };
  }
  const ganzeEuro = treffer[1].replace(/\D/g, '');
  if (ganzeEuro.length > 10) return { fehler: 'Der Betrag ist zu groß.' };
  const cent = Number(ganzeEuro) * 100 + Number((treffer[2] ?? '').padEnd(2, '0'));
  return { cent };
}

// ── Datum ───────────────────────────────────────────────────────────────────

function zweistellig(zahl) {
  return String(zahl).padStart(2, '0');
}

/** Heutiges Datum in der Zeitzone des Servers als JJJJ-MM-TT. */
function heuteLokal(jetzt = new Date()) {
  return `${jetzt.getFullYear()}-${zweistellig(jetzt.getMonth() + 1)}-${zweistellig(jetzt.getDate())}`;
}

function alsUtc(datum) {
  const [jahr, monat, tag] = datum.split('-').map(Number);
  return Date.UTC(jahr, monat - 1, tag);
}

function ausUtc(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${zweistellig(d.getUTCMonth() + 1)}-${zweistellig(d.getUTCDate())}`;
}

/** Prüft auf ein existierendes Kalenderdatum im Format JJJJ-MM-TT. */
function istDatum(text) {
  const treffer = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? ''));
  if (!treffer) return false;
  const jahr = Number(treffer[1]);
  if (jahr < 1900 || jahr > 2999) return false;
  return ausUtc(Date.UTC(jahr, Number(treffer[2]) - 1, Number(treffer[3]))) === text;
}

/**
 * Nimmt JJJJ-MM-TT (so senden es Datumsfelder im Browser) oder TT.MM.JJJJ
 * (so tippen es Menschen) und liefert JJJJ-MM-TT – oder null, wenn es kein Datum ist.
 */
function parseDatum(eingabe) {
  const text = String(eingabe ?? '').trim();
  const deutsch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  const iso = deutsch ? `${deutsch[3]}-${zweistellig(deutsch[2])}-${zweistellig(deutsch[1])}` : text;
  return istDatum(iso) ? iso : null;
}

function addiereTage(datum, tage) {
  return ausUtc(alsUtc(datum) + tage * MS_PRO_TAG);
}

/** Anzahl Tage von `von` bis `bis`; negativ, wenn `bis` früher liegt. */
function tageZwischen(von, bis) {
  return Math.round((alsUtc(bis) - alsUtc(von)) / MS_PRO_TAG);
}

/** 2026-12-28 → „28.12.2026“ */
function datum(isoDatum) {
  if (!isoDatum) return '';
  const [jahr, monat, tag] = isoDatum.split('-');
  return `${tag}.${monat}.${jahr}`;
}

/** 2026-12-28 → „Montag, 28. Dezember 2026“ */
function langesDatum(isoDatum) {
  return LANGES_DATUM.format(new Date(alsUtc(isoDatum)));
}

/** ISO-Zeitstempel → „28.12.2026, 14:05“ in der Zeitzone des Servers */
function zeitpunkt(isoZeitstempel) {
  if (!isoZeitstempel) return '';
  return ZEITPUNKT.format(new Date(isoZeitstempel));
}

/** Beschreibt eine Fälligkeit relativ zu heute, z. B. „überfällig seit 3 Tagen“. */
function faelligkeit(heute, faelligAm) {
  const tage = tageZwischen(heute, faelligAm);
  if (tage < -1) return { art: 'ueberfaellig', text: `überfällig seit ${-tage} Tagen` };
  if (tage === -1) return { art: 'ueberfaellig', text: 'überfällig seit gestern' };
  if (tage === 0) return { art: 'heute', text: 'heute fällig' };
  if (tage === 1) return { art: 'kommend', text: 'morgen fällig' };
  return { art: 'kommend', text: `in ${tage} Tagen fällig` };
}

module.exports = {
  euro,
  euroGerundet,
  euroEingabe,
  parseEuro,
  heuteLokal,
  istDatum,
  parseDatum,
  addiereTage,
  tageZwischen,
  datum,
  langesDatum,
  zeitpunkt,
  faelligkeit,
};
