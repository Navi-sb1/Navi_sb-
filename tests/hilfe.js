'use strict';

/** Gemeinsame Helfer für die Tests. */

const { oeffneDatenbank } = require('../src/db');
const kunden = require('../src/domain/kunden');
const ansprechpartner = require('../src/domain/ansprechpartner');
const verkaufschancen = require('../src/domain/verkaufschancen');
const wiedervorlagen = require('../src/domain/wiedervorlagen');

/** Fester Zeitpunkt für alle Tests: Freitag, 15. Januar 2027, 10:00 Uhr (Ortszeit). */
const JETZT = new Date(2027, 0, 15, 10, 0, 0);
const HEUTE = '2027-01-15';

function neueDatenbank() {
  return oeffneDatenbank(':memory:');
}

function geprueft(pruefung) {
  if (!pruefung.ok) throw new Error(`Testdaten ungültig: ${JSON.stringify(pruefung.fehler)}`);
  return pruefung.werte;
}

function legeKundeAn(db, angaben = {}) {
  return kunden.anlegen(db, geprueft(kunden.pruefe({ firma: 'Testfirma GmbH', land: 'Deutschland', ...angaben })), JETZT);
}

function legeAnsprechpartnerAn(db, kundeId, angaben = {}) {
  return ansprechpartner.anlegen(db, kundeId, geprueft(ansprechpartner.pruefe({ nachname: 'Beispiel', ...angaben })), JETZT);
}

function legeChanceAn(db, kundeId, angaben = {}) {
  return verkaufschancen.anlegen(
    db,
    geprueft(verkaufschancen.pruefe(db, { kunde_id: kundeId, titel: 'Testchance', wert: '1.000,00', ...angaben })),
    JETZT,
  );
}

function legeWiedervorlageAn(db, kundeId, angaben = {}) {
  return wiedervorlagen.anlegen(
    db,
    geprueft(wiedervorlagen.pruefe(db, { kunde_id: kundeId, betreff: 'Anrufen', faellig_am: HEUTE, ...angaben })),
    JETZT,
  );
}

module.exports = { JETZT, HEUTE, neueDatenbank, legeKundeAn, legeAnsprechpartnerAn, legeChanceAn, legeWiedervorlageAn };
