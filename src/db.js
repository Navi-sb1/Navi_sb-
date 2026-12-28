'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normA, enthaelt, rufnummer } = require('./text');

// Die eingebaute SQLite-Anbindung von Node.js meldet sich je nach Version als
// „experimentell“. Dieser eine Hinweis wird unterdrückt, alle anderen Warnungen bleiben.
const urspruenglicheWarnung = process.emitWarning;
process.emitWarning = function warnungOhneSqliteHinweis(warnung, ...rest) {
  const text = typeof warnung === 'string' ? warnung : String(warnung?.message ?? '');
  if (text.includes('SQLite is an experimental feature')) return;
  urspruenglicheWarnung.call(process, warnung, ...rest);
};

const { DatabaseSync } = require('node:sqlite');

/**
 * Schemaänderungen kommen als weiterer Eintrag ans Ende dieser Liste; bestehende
 * Einträge bleiben unverändert. Der Stand steht in PRAGMA user_version.
 */
const MIGRATIONEN = [
  {
    version: 1,
    sql: `
      CREATE TABLE kunden (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        kundennummer  TEXT GENERATED ALWAYS AS ('K-' || (10000 + id)) VIRTUAL,
        firma         TEXT NOT NULL CHECK (length(firma) > 0),
        status        TEXT NOT NULL DEFAULT 'interessent'
                      CHECK (status IN ('interessent', 'aktiv', 'inaktiv')),
        branche       TEXT NOT NULL DEFAULT '',
        strasse       TEXT NOT NULL DEFAULT '',
        plz           TEXT NOT NULL DEFAULT '',
        ort           TEXT NOT NULL DEFAULT '',
        land          TEXT NOT NULL DEFAULT '',
        telefon       TEXT NOT NULL DEFAULT '',
        email         TEXT NOT NULL DEFAULT '',
        website       TEXT NOT NULL DEFAULT '',
        notizen       TEXT NOT NULL DEFAULT '',
        erstellt_am   TEXT NOT NULL,
        geaendert_am  TEXT NOT NULL
      );

      CREATE TABLE ansprechpartner (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        kunde_id          INTEGER NOT NULL REFERENCES kunden(id) ON DELETE CASCADE,
        anrede            TEXT NOT NULL DEFAULT '' CHECK (anrede IN ('', 'Herr', 'Frau', 'Divers')),
        vorname           TEXT NOT NULL DEFAULT '',
        nachname          TEXT NOT NULL CHECK (length(nachname) > 0),
        funktion          TEXT NOT NULL DEFAULT '',
        telefon           TEXT NOT NULL DEFAULT '',
        mobil             TEXT NOT NULL DEFAULT '',
        email             TEXT NOT NULL DEFAULT '',
        ist_hauptkontakt  INTEGER NOT NULL DEFAULT 0 CHECK (ist_hauptkontakt IN (0, 1)),
        notizen           TEXT NOT NULL DEFAULT '',
        erstellt_am       TEXT NOT NULL,
        geaendert_am      TEXT NOT NULL
      );
      CREATE INDEX ansprechpartner_kunde ON ansprechpartner(kunde_id);

      CREATE TABLE verkaufschancen (
        id                    INTEGER PRIMARY KEY AUTOINCREMENT,
        kunde_id              INTEGER NOT NULL REFERENCES kunden(id) ON DELETE CASCADE,
        ansprechpartner_id    INTEGER REFERENCES ansprechpartner(id) ON DELETE SET NULL,
        titel                 TEXT NOT NULL CHECK (length(titel) > 0),
        beschreibung          TEXT NOT NULL DEFAULT '',
        wert_cent             INTEGER NOT NULL DEFAULT 0 CHECK (wert_cent >= 0),
        status                TEXT NOT NULL DEFAULT 'neu'
                              CHECK (status IN ('neu', 'qualifiziert', 'angebot', 'verhandlung', 'gewonnen', 'verloren')),
        erwarteter_abschluss  TEXT,
        verlustgrund          TEXT NOT NULL DEFAULT '',
        abgeschlossen_am      TEXT,
        erstellt_am           TEXT NOT NULL,
        geaendert_am          TEXT NOT NULL
      );
      CREATE INDEX verkaufschancen_kunde ON verkaufschancen(kunde_id);
      CREATE INDEX verkaufschancen_status ON verkaufschancen(status);

      CREATE TABLE verkaufschancen_verlauf (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        verkaufschance_id  INTEGER NOT NULL REFERENCES verkaufschancen(id) ON DELETE CASCADE,
        von_status         TEXT,
        nach_status        TEXT NOT NULL,
        kommentar          TEXT NOT NULL DEFAULT '',
        zeitpunkt          TEXT NOT NULL
      );
      CREATE INDEX verkaufschancen_verlauf_chance ON verkaufschancen_verlauf(verkaufschance_id);

      CREATE TABLE wiedervorlagen (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        kunde_id            INTEGER NOT NULL REFERENCES kunden(id) ON DELETE CASCADE,
        verkaufschance_id   INTEGER REFERENCES verkaufschancen(id) ON DELETE SET NULL,
        ansprechpartner_id  INTEGER REFERENCES ansprechpartner(id) ON DELETE SET NULL,
        betreff             TEXT NOT NULL CHECK (length(betreff) > 0),
        notiz               TEXT NOT NULL DEFAULT '',
        faellig_am          TEXT NOT NULL,
        erledigt_am         TEXT,
        erstellt_am         TEXT NOT NULL,
        geaendert_am        TEXT NOT NULL
      );
      CREATE INDEX wiedervorlagen_kunde ON wiedervorlagen(kunde_id);
      CREATE INDEX wiedervorlagen_faellig ON wiedervorlagen(erledigt_am, faellig_am);
    `,
  },
];

const AKTUELLE_VERSION = MIGRATIONEN[MIGRATIONEN.length - 1].version;

/**
 * Führt `aktion` in einer Transaktion aus. Ein Aufruf innerhalb einer laufenden
 * Transaktion schließt sich dieser an.
 */
function transaktion(db, aktion) {
  if (db.isTransaction) return aktion();
  db.exec('BEGIN IMMEDIATE');
  try {
    const ergebnis = aktion();
    db.exec('COMMIT');
    return ergebnis;
  } catch (fehler) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw fehler;
  }
}

function migriere(db) {
  const stand = db.prepare('PRAGMA user_version').get().user_version;
  if (stand > AKTUELLE_VERSION) {
    throw new Error(
      `Die Datenbank hat Schemaversion ${stand}, dieses Programm kennt nur Version ${AKTUELLE_VERSION}. ` +
        'Bitte eine neuere Programmversion verwenden.',
    );
  }
  for (const migration of MIGRATIONEN) {
    if (migration.version <= stand) continue;
    transaktion(db, () => {
      db.exec(migration.sql);
      db.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
}

/**
 * Öffnet die Datenbank (Datei oder ':memory:'), legt fehlende Tabellen an und
 * registriert die Suchfunktionen.
 */
function oeffneDatenbank(pfad) {
  if (pfad !== ':memory:') fs.mkdirSync(path.dirname(pfad), { recursive: true });
  const db = new DatabaseSync(pfad);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  // suchnorm: Sortierung nach deutschem Alphabet; sucht: Suche ohne Rücksicht auf Groß-/Kleinschreibung und Umlaute
  db.function('suchnorm', { deterministic: true }, (text) => normA(text));
  db.function('sucht', { deterministic: true }, (text, begriffA, begriffB) =>
    enthaelt(text, String(begriffA), String(begriffB)) ? 1 : 0,
  );
  // rufnummer: nur die Ziffern, damit die Schreibweise einer Telefonnummer bei der Suche keine Rolle spielt
  db.function('rufnummer', { deterministic: true }, (text) => rufnummer(text));
  migriere(db);
  return db;
}

module.exports = { oeffneDatenbank, transaktion, AKTUELLE_VERSION };
