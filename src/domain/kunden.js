'use strict';

const { Pruefung } = require('../validierung');
const { suchbegriffe, rufnummerAusSuche } = require('../text');
const { seitenweise } = require('./seiten');

const KUNDENSTATUS = [
  { id: 'interessent', name: 'Interessent' },
  { id: 'aktiv', name: 'Aktiv' },
  { id: 'inaktiv', name: 'Inaktiv' },
];

const SORTIERUNGEN = [
  { id: 'firma', name: 'Firma A–Z', sql: 'suchnorm(k.firma), k.id' },
  { id: 'ort', name: 'Ort A–Z', sql: 'suchnorm(k.ort), suchnorm(k.firma), k.id' },
  { id: 'nummer', name: 'Kundennummer', sql: 'k.id' },
  { id: 'geaendert', name: 'Zuletzt geändert', sql: 'k.geaendert_am DESC, k.id DESC' },
];

// Worin die Kundensuche sucht: Stammdaten des Kunden …
const KUNDEN_SUCHTEXT = [
  'k.firma', 'k.kundennummer', 'k.branche', 'k.strasse', 'k.plz', 'k.ort', 'k.land', 'k.telefon', 'k.email', 'k.website',
].join(" || ' ' || ");
// … und die seiner Ansprechpartner.
const ANSPRECHPARTNER_SUCHTEXT = [
  'a.vorname', 'a.nachname', 'a.funktion', 'a.telefon', 'a.mobil', 'a.email',
].join(" || ' ' || ");

function kundenstatusName(id) {
  return KUNDENSTATUS.find((status) => status.id === id)?.name ?? id;
}

function pruefe(eingabe) {
  const p = new Pruefung(eingabe);
  p.text('firma', 'Firma', { pflicht: true });
  p.auswahl('status', 'Status', KUNDENSTATUS.map((status) => status.id), { standard: 'interessent' });
  p.text('branche', 'Branche', { max: 100 });
  p.text('strasse', 'Straße und Hausnummer');
  const plz = p.text('plz', 'PLZ', { max: 10 });
  p.text('ort', 'Ort', { max: 100 });
  const land = p.text('land', 'Land', { max: 100 });
  p.telefon('telefon', 'Telefon');
  p.email('email', 'E-Mail');
  p.website('website', 'Website');
  p.text('notizen', 'Notizen', { max: 5000, zeilen: true });
  if (plz !== '' && !p.fehler.plz && land.toLowerCase() === 'deutschland' && !/^\d{5}$/.test(plz)) {
    p.fehler.plz = 'Deutsche Postleitzahlen haben fünf Ziffern. Bei einer Auslandsadresse bitte das Land anpassen.';
  }
  return p.ergebnis();
}

function anlegen(db, werte, jetzt = new Date()) {
  const zeitstempel = jetzt.toISOString();
  const ergebnis = db
    .prepare(
      `INSERT INTO kunden (firma, status, branche, strasse, plz, ort, land, telefon, email, website, notizen, erstellt_am, geaendert_am)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      werte.firma, werte.status, werte.branche, werte.strasse, werte.plz, werte.ort, werte.land,
      werte.telefon, werte.email, werte.website, werte.notizen, zeitstempel, zeitstempel,
    );
  return Number(ergebnis.lastInsertRowid);
}

function aktualisieren(db, id, werte, jetzt = new Date()) {
  const ergebnis = db
    .prepare(
      `UPDATE kunden
          SET firma = ?, status = ?, branche = ?, strasse = ?, plz = ?, ort = ?, land = ?,
              telefon = ?, email = ?, website = ?, notizen = ?, geaendert_am = ?
        WHERE id = ?`,
    )
    .run(
      werte.firma, werte.status, werte.branche, werte.strasse, werte.plz, werte.ort, werte.land,
      werte.telefon, werte.email, werte.website, werte.notizen, jetzt.toISOString(), id,
    );
  return ergebnis.changes > 0;
}

/** Löscht den Kunden samt Ansprechpartnern, Verkaufschancen und Wiedervorlagen (ON DELETE CASCADE). */
function loeschen(db, id) {
  return db.prepare('DELETE FROM kunden WHERE id = ?').run(id).changes > 0;
}

function finde(db, id) {
  return db.prepare('SELECT * FROM kunden WHERE id = ?').get(id);
}

/** Was beim Löschen des Kunden mit verschwindet. */
function abhaengige(db, id) {
  return db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM ansprechpartner WHERE kunde_id = :id) AS ansprechpartner,
              (SELECT COUNT(*) FROM verkaufschancen WHERE kunde_id = :id) AS verkaufschancen,
              (SELECT COUNT(*) FROM wiedervorlagen  WHERE kunde_id = :id) AS wiedervorlagen`,
    )
    .get({ id });
}

/**
 * Kundensuche. Jeder Suchbegriff muss in den Stammdaten des Kunden oder bei einem
 * seiner Ansprechpartner vorkommen; Groß-/Kleinschreibung und Umlaute spielen keine Rolle.
 */
function suche(db, { q = '', status = '', sortierung = 'firma', seite = 1 } = {}) {
  const bedingungen = [];
  const parameter = [];
  const textbedingungen = [];
  for (const begriff of suchbegriffe(q)) {
    textbedingungen.push(
      `(sucht(${KUNDEN_SUCHTEXT}, ?, ?) = 1
        OR EXISTS (SELECT 1 FROM ansprechpartner a
                    WHERE a.kunde_id = k.id AND sucht(${ANSPRECHPARTNER_SUCHTEXT}, ?, ?) = 1))`,
    );
    parameter.push(begriff.a, begriff.b, begriff.a, begriff.b);
  }
  // Eine Rufnummer wird unabhängig von ihrer Schreibweise gefunden (Leerzeichen, Bindestriche, +49).
  const nummer = rufnummerAusSuche(q);
  if (nummer !== null) {
    bedingungen.push(
      `((${textbedingungen.join(' AND ')})
        OR instr(rufnummer(k.telefon), ?) > 0
        OR EXISTS (SELECT 1 FROM ansprechpartner a
                    WHERE a.kunde_id = k.id AND (instr(rufnummer(a.telefon), ?) > 0 OR instr(rufnummer(a.mobil), ?) > 0)))`,
    );
    parameter.push(nummer, nummer, nummer);
  } else {
    bedingungen.push(...textbedingungen);
  }
  if (KUNDENSTATUS.some((eintrag) => eintrag.id === status)) {
    bedingungen.push('k.status = ?');
    parameter.push(status);
  }
  const wo = bedingungen.length > 0 ? `WHERE ${bedingungen.join(' AND ')}` : '';
  const gesamt = db.prepare(`SELECT COUNT(*) AS anzahl FROM kunden k ${wo}`).get(...parameter).anzahl;
  const blatt = seitenweise(gesamt, seite);
  const reihenfolge = (SORTIERUNGEN.find((eintrag) => eintrag.id === sortierung) ?? SORTIERUNGEN[0]).sql;
  const eintraege = db
    .prepare(
      `SELECT k.*,
              (SELECT trim(a.vorname || ' ' || a.nachname) FROM ansprechpartner a
                WHERE a.kunde_id = k.id ORDER BY a.ist_hauptkontakt DESC, a.id LIMIT 1) AS hauptkontakt,
              (SELECT COUNT(*) FROM verkaufschancen v
                WHERE v.kunde_id = k.id AND v.status NOT IN ('gewonnen', 'verloren')) AS offene_chancen
         FROM kunden k ${wo}
        ORDER BY ${reihenfolge}
        LIMIT ? OFFSET ?`,
    )
    .all(...parameter, blatt.proSeite, blatt.versatz);
  return { eintraege, gesamt, seite: blatt.seite, seiten: blatt.seiten };
}

/**
 * Mögliche Dubletten beim Anlegen: gleicher Firmenname im selben Ort, ohne
 * Rücksicht auf Groß-/Kleinschreibung und Umlaute.
 */
function dubletten(db, { firma, ort }) {
  return db
    .prepare(
      `SELECT id, firma, kundennummer, ort FROM kunden
        WHERE suchnorm(firma) = suchnorm(?) AND suchnorm(ort) = suchnorm(?)
        ORDER BY id LIMIT 5`,
    )
    .all(firma, ort);
}

/** Alle Kunden für Auswahllisten, alphabetisch. */
function fuerAuswahl(db) {
  return db.prepare('SELECT id, firma, kundennummer, ort FROM kunden ORDER BY suchnorm(firma), id').all();
}

function zuletztGeaendert(db, anzahl = 5) {
  return db.prepare('SELECT * FROM kunden ORDER BY geaendert_am DESC, id DESC LIMIT ?').all(anzahl);
}

function anzahl(db) {
  return db.prepare('SELECT COUNT(*) AS anzahl FROM kunden').get().anzahl;
}

module.exports = {
  KUNDENSTATUS,
  SORTIERUNGEN,
  ANSPRECHPARTNER_SUCHTEXT,
  kundenstatusName,
  pruefe,
  anlegen,
  aktualisieren,
  loeschen,
  finde,
  abhaengige,
  dubletten,
  suche,
  fuerAuswahl,
  zuletztGeaendert,
  anzahl,
};
