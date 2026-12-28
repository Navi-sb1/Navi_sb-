'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const uebersicht = require('../../src/domain/uebersicht');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const { neueDatenbank, legeKundeAn, legeChanceAn, legeWiedervorlageAn, HEUTE } = require('../hilfe');

test('leere Datenbank: alle Kennzahlen sind 0', () => {
  const k = uebersicht.kennzahlen(neueDatenbank(), HEUTE);
  assert.equal(k.jahr, '2027');
  assert.deepEqual({ ...k.kunden }, { gesamt: 0, aktiv: 0, interessenten: 0 });
  assert.deepEqual({ ...k.offen }, { anzahl: 0, summe_cent: 0 });
  assert.deepEqual({ ...k.gewonnen }, { anzahl: 0, summe_cent: 0 });
  assert.equal(k.wiedervorlagen.faellig, 0);
});

test('Kennzahlen zählen Kunden, offene Verkaufschancen und Gewonnenes des laufenden Jahres', () => {
  const db = neueDatenbank();
  const a = legeKundeAn(db, { firma: 'A', status: 'aktiv' });
  legeKundeAn(db, { firma: 'B', status: 'interessent' });
  legeKundeAn(db, { firma: 'C', status: 'inaktiv' });
  legeChanceAn(db, a, { wert: '1.000,00' });
  const angebot = legeChanceAn(db, a, { wert: '2.000,00' });
  verkaufschancen.statusAendern(db, angebot, { nach: 'qualifiziert' });
  verkaufschancen.statusAendern(db, angebot, { nach: 'angebot' });

  const gewinne = (wert, zeitpunkt) => {
    const id = legeChanceAn(db, a, { wert });
    verkaufschancen.statusAendern(db, id, { nach: 'qualifiziert' }, zeitpunkt);
    verkaufschancen.statusAendern(db, id, { nach: 'angebot' }, zeitpunkt);
    verkaufschancen.statusAendern(db, id, { nach: 'gewonnen' }, zeitpunkt);
  };
  gewinne('10.000,00', new Date(2027, 0, 10, 12));
  gewinne('5.000,00', new Date(2027, 0, 12, 12));
  gewinne('99.000,00', new Date(2026, 10, 30, 12)); // Vorjahr zählt nicht mit
  const verloren = legeChanceAn(db, a, { wert: '7.000,00' });
  verkaufschancen.statusAendern(db, verloren, { nach: 'verloren', kommentar: 'Grund' });

  legeWiedervorlageAn(db, a, { faellig_am: '2027-01-10' });
  legeWiedervorlageAn(db, a, { faellig_am: HEUTE });
  legeWiedervorlageAn(db, a, { faellig_am: '2027-02-01' });

  const k = uebersicht.kennzahlen(db, HEUTE);
  assert.deepEqual({ ...k.kunden }, { gesamt: 3, aktiv: 1, interessenten: 1 });
  assert.deepEqual({ ...k.offen }, { anzahl: 2, summe_cent: 300000 });
  assert.deepEqual({ ...k.gewonnen }, { anzahl: 2, summe_cent: 1500000 });
  assert.equal(k.wiedervorlagen.ueberfaellig, 1);
  assert.equal(k.wiedervorlagen.heute, 1);
  assert.equal(k.wiedervorlagen.faellig, 2);
  assert.equal(k.wiedervorlagen.offen, 3);
});

test('auch sehr große Summen ergeben eine Zahl und keinen Fehler', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const jetzt = new Date(2027, 0, 15, 10).toISOString();
  // 10.000 Verkaufschancen zum höchsten Betrag, den das Formular annimmt: zusammen mehr, als sich
  // als ganze Zahl sicher darstellen lässt (2^53 Cent).
  db.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10000)
     INSERT INTO verkaufschancen (kunde_id, titel, wert_cent, status, abgeschlossen_am, erstellt_am, geaendert_am)
     SELECT ?, 'Großauftrag ' || i, 999999999999, CASE WHEN i % 2 = 0 THEN 'angebot' ELSE 'gewonnen' END,
            CASE WHEN i % 2 = 0 THEN NULL ELSE ? END, ?, ? FROM n`,
  ).run(kunde, jetzt, jetzt, jetzt);
  const k = uebersicht.kennzahlen(db, HEUTE);
  assert.equal(k.offen.anzahl, 5000);
  assert.equal(k.offen.summe_cent, 5000 * 999999999999);
  assert.equal(k.gewonnen.summe_cent, 5000 * 999999999999);
  const liste = verkaufschancen.suche(db, {});
  assert.equal(liste.gesamt, 10000);
  assert.ok(liste.summe_cent > Number.MAX_SAFE_INTEGER);
  assert.equal(verkaufschancen.summenJeStatus(db).find((spalte) => spalte.status === 'angebot').summe_cent, 5000 * 999999999999);
});
