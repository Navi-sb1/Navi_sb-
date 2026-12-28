'use strict';

// Diese Datei läuft bewusst in mitteleuropäischer Zeit – gleichgültig, wie der Rechner eingestellt ist.
// In der Stunde nach Mitternacht (im Sommer: zwei Stunden) liegt das UTC-Datum noch auf dem Vortag;
// genau dort verstecken sich Datumsfehler. Die Zeile muss vor der ersten Datumsberechnung stehen.
process.env.TZ = 'Europe/Berlin';

const test = require('node:test');
const assert = require('node:assert/strict');
const fmt = require('../../src/format');
const uebersicht = require('../../src/domain/uebersicht');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const wiedervorlagen = require('../../src/domain/wiedervorlagen');
const { neueDatenbank, legeKundeAn, legeChanceAn, legeWiedervorlageAn } = require('../hilfe');

/** Neujahr 2027, 00:30 Uhr in Berlin – in UTC ist es noch der 31.12.2026, 23:30 Uhr. */
const KURZ_NACH_MITTERNACHT = new Date(2027, 0, 1, 0, 30);

function gewinne(db, kundeId, wert, zeitpunkt) {
  const id = legeChanceAn(db, kundeId, { wert });
  verkaufschancen.statusAendern(db, id, { nach: 'qualifiziert' }, zeitpunkt);
  verkaufschancen.statusAendern(db, id, { nach: 'angebot' }, zeitpunkt);
  verkaufschancen.statusAendern(db, id, { nach: 'gewonnen' }, zeitpunkt);
  return id;
}

test('die Testdatei rechnet wirklich in Berliner Zeit', () => {
  assert.equal(KURZ_NACH_MITTERNACHT.toISOString(), '2026-12-31T23:30:00.000Z');
});

test('„heute“ ist das Datum der Ortszeit, nicht das UTC-Datum', () => {
  assert.equal(fmt.heuteLokal(KURZ_NACH_MITTERNACHT), '2027-01-01');
  // Sommerzeit: 1. Juli, 01:30 Uhr in Berlin ist in UTC noch der 30. Juni.
  assert.equal(fmt.heuteLokal(new Date(2027, 6, 1, 1, 30)), '2027-07-01');
  assert.equal(fmt.heuteLokal(new Date(2027, 5, 30, 23, 59)), '2027-06-30');
});

test('gespeicherte Zeitpunkte (UTC) werden in Ortszeit angezeigt', () => {
  assert.equal(fmt.zeitpunkt('2026-12-31T23:30:00.000Z'), '01.01.2027, 00:30');
  assert.equal(fmt.zeitpunkt('2027-06-30T22:15:00.000Z'), '01.07.2027, 00:15');
  assert.equal(fmt.datum(fmt.heuteLokal(new Date('2026-12-31T23:30:00.000Z'))), '01.01.2027');
});

test('Rechnen mit Tagen stimmt auch über die Zeitumstellung hinweg', () => {
  // Beginn der Sommerzeit: 28.03.2027 (der Tag hat 23 Stunden), Ende: 31.10.2027 (25 Stunden)
  assert.equal(fmt.addiereTage('2027-03-27', 1), '2027-03-28');
  assert.equal(fmt.addiereTage('2027-03-27', 2), '2027-03-29');
  assert.equal(fmt.tageZwischen('2027-03-27', '2027-03-29'), 2);
  assert.equal(fmt.addiereTage('2027-10-30', 2), '2027-11-01');
  assert.equal(fmt.tageZwischen('2027-10-30', '2027-11-01'), 2);
  assert.equal(fmt.addiereTage('2027-12-31', 1), '2028-01-01');
});

test('Kennzahl „Gewonnen im Jahr“: es zählt das Kalenderjahr in Ortszeit', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  gewinne(db, kunde, '10.000,00', KURZ_NACH_MITTERNACHT); // 01.01.2027, 00:30 Uhr → gehört zu 2027
  gewinne(db, kunde, '3.000,00', new Date(2026, 11, 31, 23, 30)); // Silvester, 23:30 Uhr → gehört zu 2026
  gewinne(db, kunde, '500,00', new Date(2027, 11, 31, 23, 59)); // letzter Tag 2027
  gewinne(db, kunde, '70,00', new Date(2028, 0, 1, 0, 0)); // erste Minute 2028

  const k2027 = uebersicht.kennzahlen(db, '2027-01-01');
  assert.deepEqual({ ...k2027.gewonnen }, { anzahl: 2, summe_cent: 1050000 });
  const k2026 = uebersicht.kennzahlen(db, '2026-12-31');
  assert.deepEqual({ ...k2026.gewonnen }, { anzahl: 1, summe_cent: 300000 });
  const k2028 = uebersicht.kennzahlen(db, '2028-01-01');
  assert.deepEqual({ ...k2028.gewonnen }, { anzahl: 1, summe_cent: 7000 });
});

test('Wiedervorlagen: kurz nach Mitternacht ist fällig, was das heutige Datum trägt', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  legeWiedervorlageAn(db, kunde, { betreff: 'Neujahr', faellig_am: '2027-01-01' });
  legeWiedervorlageAn(db, kunde, { betreff: 'Silvester', faellig_am: '2026-12-31' });
  legeWiedervorlageAn(db, kunde, { betreff: 'Zweiter Januar', faellig_am: '2027-01-02' });
  const heute = fmt.heuteLokal(KURZ_NACH_MITTERNACHT);
  const zahlen = wiedervorlagen.zaehler(db, heute);
  assert.equal(zahlen.heute, 1);
  assert.equal(zahlen.ueberfaellig, 1);
  assert.equal(zahlen.faellig, 2);
  assert.equal(fmt.faelligkeit(heute, '2026-12-31').text, 'überfällig seit gestern');
  assert.equal(fmt.faelligkeit(heute, '2027-01-02').text, 'morgen fällig');
});
