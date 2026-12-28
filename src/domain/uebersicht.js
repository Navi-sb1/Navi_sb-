'use strict';

const wiedervorlagen = require('./wiedervorlagen');

/** Kennzahlen für die Startseite. */
function kennzahlen(db, heute) {
  const jahr = heute.slice(0, 4);
  const kunden = db
    .prepare(
      `SELECT COUNT(*) AS gesamt,
              COALESCE(SUM(status = 'aktiv'), 0) AS aktiv,
              COALESCE(SUM(status = 'interessent'), 0) AS interessenten
         FROM kunden`,
    )
    .get();
  const offen = db
    .prepare(
      `SELECT COUNT(*) AS anzahl, TOTAL(wert_cent) AS summe_cent
         FROM verkaufschancen WHERE status NOT IN ('gewonnen', 'verloren')`,
    )
    .get();
  // Zeitpunkte sind in UTC gespeichert, gemeint ist aber das Kalenderjahr in Ortszeit: Ein Auftrag
  // vom 1. Januar, 00:30 Uhr, trägt in UTC noch das Datum des Vorjahres. Deshalb wird mit den
  // Jahresgrenzen der Ortszeit verglichen und nicht mit den ersten vier Zeichen des Zeitstempels.
  const jahresbeginn = new Date(Number(jahr), 0, 1).toISOString();
  const jahresende = new Date(Number(jahr) + 1, 0, 1).toISOString();
  const gewonnen = db
    .prepare(
      `SELECT COUNT(*) AS anzahl, TOTAL(wert_cent) AS summe_cent
         FROM verkaufschancen
        WHERE status = 'gewonnen' AND abgeschlossen_am >= ? AND abgeschlossen_am < ?`,
    )
    .get(jahresbeginn, jahresende);
  return { jahr, kunden, offen, gewonnen, wiedervorlagen: wiedervorlagen.zaehler(db, heute) };
}

module.exports = { kennzahlen };
