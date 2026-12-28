'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { oeffneDatenbank, transaktion, AKTUELLE_VERSION } = require('../../src/db');

function tempDatei(t) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-db-'));
  t.after(() => fs.rmSync(ordner, { recursive: true, force: true }));
  return path.join(ordner, 'unterordner', 'crm.sqlite');
}

test('neue Datenbank: Ordner und Tabellen werden angelegt, Schemaversion gesetzt', (t) => {
  const datei = tempDatei(t);
  const db = oeffneDatenbank(datei);
  const tabellen = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  assert.deepEqual(tabellen.map((zeile) => zeile.name), [
    'ansprechpartner', 'kunden', 'verkaufschancen', 'verkaufschancen_verlauf', 'wiedervorlagen',
  ]);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, AKTUELLE_VERSION);
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  db.close();
  assert.equal(fs.existsSync(datei), true);
});

test('erneutes Öffnen behält die Daten und migriert nicht doppelt', (t) => {
  const datei = tempDatei(t);
  let db = oeffneDatenbank(datei);
  db.prepare("INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('Bleibt GmbH', 'x', 'x')").run();
  db.close();
  db = oeffneDatenbank(datei);
  assert.equal(db.prepare('SELECT firma FROM kunden').get().firma, 'Bleibt GmbH');
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, AKTUELLE_VERSION);
  db.close();
});

test('eine Datenbank aus einer neueren Programmversion wird nicht angefasst', (t) => {
  const datei = tempDatei(t);
  const db = oeffneDatenbank(datei);
  db.exec(`PRAGMA user_version = ${AKTUELLE_VERSION + 1}`);
  db.close();
  assert.throws(() => oeffneDatenbank(datei), /neuere Programmversion/);
});

test('Kundennummer wird aus der laufenden Nummer gebildet', () => {
  const db = oeffneDatenbank(':memory:');
  db.prepare("INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('A', 'x', 'x'), ('B', 'x', 'x')").run();
  assert.deepEqual(db.prepare('SELECT kundennummer FROM kunden ORDER BY id').all().map((z) => z.kundennummer), ['K-10001', 'K-10002']);
  db.close();
});

test('gelöschte Kundennummern werden nicht neu vergeben', () => {
  const db = oeffneDatenbank(':memory:');
  db.prepare("INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('A', 'x', 'x'), ('B', 'x', 'x')").run();
  db.prepare("DELETE FROM kunden WHERE firma = 'B'").run();
  db.prepare("INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('C', 'x', 'x')").run();
  assert.equal(db.prepare("SELECT kundennummer FROM kunden WHERE firma = 'C'").get().kundennummer, 'K-10003');
  db.close();
});

test('die Datenbank selbst weist Unzulässiges ab', () => {
  const db = oeffneDatenbank(':memory:');
  const stempel = "'x', 'x'";
  assert.throws(() => db.exec(`INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('', ${stempel})`), /CHECK/);
  assert.throws(() => db.exec(`INSERT INTO kunden (firma, status, erstellt_am, geaendert_am) VALUES ('A', 'geheim', ${stempel})`), /CHECK/);
  assert.throws(
    () => db.exec(`INSERT INTO ansprechpartner (kunde_id, nachname, erstellt_am, geaendert_am) VALUES (999, 'Niemand', ${stempel})`),
    /FOREIGN KEY/,
  );
  db.exec(`INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('A', ${stempel})`);
  assert.throws(
    () => db.exec(`INSERT INTO verkaufschancen (kunde_id, titel, status, erstellt_am, geaendert_am) VALUES (1, 'T', 'fast gewonnen', ${stempel})`),
    /CHECK/,
  );
  assert.throws(
    () => db.exec(`INSERT INTO verkaufschancen (kunde_id, titel, wert_cent, erstellt_am, geaendert_am) VALUES (1, 'T', -1, ${stempel})`),
    /CHECK/,
  );
  db.close();
});

test('transaktion: bei einem Fehler bleibt nichts halb gespeichert', () => {
  const db = oeffneDatenbank(':memory:');
  assert.throws(() =>
    transaktion(db, () => {
      db.exec("INSERT INTO kunden (firma, erstellt_am, geaendert_am) VALUES ('Halb', 'x', 'x')");
      throw new Error('mittendrin');
    }),
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM kunden').get().n, 0);
  assert.equal(db.isTransaction, false);
  const ergebnis = transaktion(db, () => transaktion(db, () => 'verschachtelt'));
  assert.equal(ergebnis, 'verschachtelt');
  assert.equal(db.isTransaction, false);
  db.close();
});

test('suchnorm und sucht stehen in SQL zur Verfügung', () => {
  const db = oeffneDatenbank(':memory:');
  assert.equal(db.prepare("SELECT suchnorm('Österle') AS n").get().n, 'osterle');
  assert.equal(db.prepare("SELECT sucht('Österle Feinblech', 'osterle', 'oesterle') AS n").get().n, 1);
  assert.equal(db.prepare("SELECT sucht('Österle Feinblech', 'hamburg', 'hamburg') AS n").get().n, 0);
  assert.equal(db.prepare('SELECT suchnorm(NULL) AS n').get().n, '');
  db.close();
});
