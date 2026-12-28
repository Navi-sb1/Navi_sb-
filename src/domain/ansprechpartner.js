'use strict';

const { Pruefung } = require('../validierung');
const { suchbegriffe, rufnummerAusSuche } = require('../text');
const { transaktion } = require('../db');
const { seitenweise } = require('./seiten');
const { ANSPRECHPARTNER_SUCHTEXT } = require('./kunden');

const ANREDEN = ['', 'Herr', 'Frau', 'Divers'];

function pruefe(eingabe) {
  const p = new Pruefung(eingabe);
  p.auswahl('anrede', 'Anrede', ANREDEN);
  p.text('vorname', 'Vorname', { max: 100 });
  p.text('nachname', 'Nachname', { pflicht: true, max: 100 });
  p.text('funktion', 'Funktion', { max: 100 });
  p.telefon('telefon', 'Telefon');
  p.telefon('mobil', 'Mobil');
  p.email('email', 'E-Mail');
  p.haken('ist_hauptkontakt');
  p.text('notizen', 'Notizen', { max: 5000, zeilen: true });
  return p.ergebnis();
}

/*
 * Hauptkontakt: Hat ein Kunde Ansprechpartner, ist genau einer davon der Hauptkontakt.
 * Der erste wird es automatisch; gewechselt wird, indem ein anderer dazu gemacht wird.
 * Abwählen lässt er sich nicht, und wird er gelöscht, rückt der am längsten erfasste nach.
 */

function entferneHauptkontakt(db, kundeId, ausserId = 0) {
  db.prepare('UPDATE ansprechpartner SET ist_hauptkontakt = 0 WHERE kunde_id = ? AND id <> ?').run(kundeId, ausserId);
}

/** Gibt es beim Kunden einen Hauptkontakt – den Ansprechpartner `ausserId` nicht mitgezählt? */
function hatHauptkontakt(db, kundeId, ausserId = 0) {
  return (
    db
      .prepare('SELECT COUNT(*) AS anzahl FROM ansprechpartner WHERE kunde_id = ? AND id <> ? AND ist_hauptkontakt = 1')
      .get(kundeId, ausserId).anzahl > 0
  );
}

function anlegen(db, kundeId, werte, jetzt = new Date()) {
  return transaktion(db, () => {
    const zeitstempel = jetzt.toISOString();
    const hauptkontakt = werte.ist_hauptkontakt || !hatHauptkontakt(db, kundeId) ? 1 : 0;
    if (hauptkontakt) entferneHauptkontakt(db, kundeId);
    const ergebnis = db
      .prepare(
        `INSERT INTO ansprechpartner (kunde_id, anrede, vorname, nachname, funktion, telefon, mobil, email,
                                      ist_hauptkontakt, notizen, erstellt_am, geaendert_am)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        kundeId, werte.anrede, werte.vorname, werte.nachname, werte.funktion, werte.telefon, werte.mobil,
        werte.email, hauptkontakt, werte.notizen, zeitstempel, zeitstempel,
      );
    return Number(ergebnis.lastInsertRowid);
  });
}

function aktualisieren(db, id, werte, jetzt = new Date()) {
  return transaktion(db, () => {
    const vorhanden = db.prepare('SELECT kunde_id FROM ansprechpartner WHERE id = ?').get(id);
    if (!vorhanden) return false;
    // Ohne anderen Hauptkontakt bleibt (oder wird) dieser es – auch wenn das Häkchen fehlt.
    const hauptkontakt = werte.ist_hauptkontakt || !hatHauptkontakt(db, vorhanden.kunde_id, id) ? 1 : 0;
    if (hauptkontakt) entferneHauptkontakt(db, vorhanden.kunde_id, id);
    db.prepare(
      `UPDATE ansprechpartner
          SET anrede = ?, vorname = ?, nachname = ?, funktion = ?, telefon = ?, mobil = ?, email = ?,
              ist_hauptkontakt = ?, notizen = ?, geaendert_am = ?
        WHERE id = ?`,
    ).run(
      werte.anrede, werte.vorname, werte.nachname, werte.funktion, werte.telefon, werte.mobil, werte.email,
      hauptkontakt, werte.notizen, jetzt.toISOString(), id,
    );
    return true;
  });
}

function loeschen(db, id) {
  return transaktion(db, () => {
    const vorhanden = db.prepare('SELECT kunde_id FROM ansprechpartner WHERE id = ?').get(id);
    if (!vorhanden) return false;
    db.prepare('DELETE FROM ansprechpartner WHERE id = ?').run(id);
    if (!hatHauptkontakt(db, vorhanden.kunde_id)) {
      db.prepare(
        'UPDATE ansprechpartner SET ist_hauptkontakt = 1 WHERE id = (SELECT MIN(id) FROM ansprechpartner WHERE kunde_id = ?)',
      ).run(vorhanden.kunde_id);
    }
    return true;
  });
}

function finde(db, id) {
  return db
    .prepare(
      `SELECT a.*, k.firma, k.kundennummer
         FROM ansprechpartner a JOIN kunden k ON k.id = a.kunde_id
        WHERE a.id = ?`,
    )
    .get(id);
}

function fuerKunde(db, kundeId) {
  return db
    .prepare(
      `SELECT * FROM ansprechpartner
        WHERE kunde_id = ?
        ORDER BY ist_hauptkontakt DESC, suchnorm(nachname), suchnorm(vorname), id`,
    )
    .all(kundeId);
}

/** Suche über alle Ansprechpartner; findet auch über Firma, Kundennummer und Ort des Kunden. */
function suche(db, { q = '', seite = 1 } = {}) {
  const bedingungen = [];
  const parameter = [];
  const textbedingungen = [];
  for (const begriff of suchbegriffe(q)) {
    textbedingungen.push(`sucht(${ANSPRECHPARTNER_SUCHTEXT} || ' ' || k.firma || ' ' || k.kundennummer || ' ' || k.ort, ?, ?) = 1`);
    parameter.push(begriff.a, begriff.b);
  }
  // Eine Rufnummer wird unabhängig von ihrer Schreibweise gefunden (Leerzeichen, Bindestriche, +49).
  const nummer = rufnummerAusSuche(q);
  if (nummer !== null) {
    bedingungen.push(
      `((${textbedingungen.join(' AND ')}) OR instr(rufnummer(a.telefon), ?) > 0 OR instr(rufnummer(a.mobil), ?) > 0)`,
    );
    parameter.push(nummer, nummer);
  } else {
    bedingungen.push(...textbedingungen);
  }
  const wo = bedingungen.length > 0 ? `WHERE ${bedingungen.join(' AND ')}` : '';
  const von = 'FROM ansprechpartner a JOIN kunden k ON k.id = a.kunde_id';
  const gesamt = db.prepare(`SELECT COUNT(*) AS anzahl ${von} ${wo}`).get(...parameter).anzahl;
  const blatt = seitenweise(gesamt, seite);
  const eintraege = db
    .prepare(
      `SELECT a.*, k.firma, k.kundennummer, k.ort ${von} ${wo}
        ORDER BY suchnorm(a.nachname), suchnorm(a.vorname), a.id
        LIMIT ? OFFSET ?`,
    )
    .all(...parameter, blatt.proSeite, blatt.versatz);
  return { eintraege, gesamt, seite: blatt.seite, seiten: blatt.seiten };
}

/** „Frau Dr. Erika Beispiel“ – Anrede nur, wenn gewünscht. */
function vollerName(person, { mitAnrede = false } = {}) {
  const teile = [mitAnrede && person.anrede !== 'Divers' ? person.anrede : '', person.vorname, person.nachname];
  return teile.filter(Boolean).join(' ');
}

module.exports = { ANREDEN, pruefe, anlegen, aktualisieren, loeschen, finde, fuerKunde, suche, vollerName };
