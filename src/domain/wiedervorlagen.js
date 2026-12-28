'use strict';

const { Pruefung } = require('../validierung');
const { addiereTage } = require('../format');
const { seitenweise } = require('./seiten');

const AUSWAHL = `
  SELECT w.*, k.firma, k.kundennummer, v.titel AS chance_titel,
         trim(coalesce(a.vorname, '') || ' ' || coalesce(a.nachname, '')) AS ansprechpartner_name
    FROM wiedervorlagen w
    JOIN kunden k ON k.id = w.kunde_id
    LEFT JOIN verkaufschancen v ON v.id = w.verkaufschance_id
    LEFT JOIN ansprechpartner a ON a.id = w.ansprechpartner_id`;

/** „Fällig“ heißt: noch nicht erledigt und Fälligkeitsdatum heute oder früher. */
const FILTER = [
  { id: 'faellig', name: 'Fällig' },
  { id: 'bald', name: 'Nächste 7 Tage' },
  { id: 'offen', name: 'Alle offenen' },
  { id: 'erledigt', name: 'Erledigt' },
];

const VORSCHAU_TAGE = 7;

function filterBedingung(filter, heute) {
  switch (filter) {
    case 'bald':
      return {
        wo: 'w.erledigt_am IS NULL AND w.faellig_am > ? AND w.faellig_am <= ?',
        parameter: [heute, addiereTage(heute, VORSCHAU_TAGE)],
        reihenfolge: 'w.faellig_am, w.id',
      };
    case 'offen':
      return { wo: 'w.erledigt_am IS NULL', parameter: [], reihenfolge: 'w.faellig_am, w.id' };
    case 'erledigt':
      return { wo: 'w.erledigt_am IS NOT NULL', parameter: [], reihenfolge: 'w.erledigt_am DESC, w.id DESC' };
    case 'faellig':
    default:
      return { wo: 'w.erledigt_am IS NULL AND w.faellig_am <= ?', parameter: [heute], reihenfolge: 'w.faellig_am, w.id' };
  }
}

function pruefe(db, eingabe) {
  const p = new Pruefung(eingabe);
  const kundeId = p.verweis('kunde_id', 'Kunde', { pflicht: true });
  const chanceId = p.verweis('verkaufschance_id', 'Verkaufschance');
  const ansprechpartnerId = p.verweis('ansprechpartner_id', 'Ansprechpartner');
  p.text('betreff', 'Betreff', { pflicht: true });
  p.datum('faellig_am', 'Fällig am', { pflicht: true });
  p.text('notiz', 'Notiz', { max: 5000, zeilen: true });
  if (kundeId !== null && !db.prepare('SELECT 1 FROM kunden WHERE id = ?').get(kundeId)) {
    p.fehler.kunde_id = 'Der gewählte Kunde existiert nicht (mehr).';
  } else if (kundeId !== null) {
    if (chanceId !== null && !db.prepare('SELECT 1 FROM verkaufschancen WHERE id = ? AND kunde_id = ?').get(chanceId, kundeId)) {
      p.fehler.verkaufschance_id = 'Die gewählte Verkaufschance gehört nicht zu diesem Kunden.';
    }
    if (
      ansprechpartnerId !== null &&
      !db.prepare('SELECT 1 FROM ansprechpartner WHERE id = ? AND kunde_id = ?').get(ansprechpartnerId, kundeId)
    ) {
      p.fehler.ansprechpartner_id = 'Der gewählte Ansprechpartner gehört nicht zu diesem Kunden.';
    }
  }
  return p.ergebnis();
}

function anlegen(db, werte, jetzt = new Date()) {
  const zeitstempel = jetzt.toISOString();
  const ergebnis = db
    .prepare(
      `INSERT INTO wiedervorlagen (kunde_id, verkaufschance_id, ansprechpartner_id, betreff, notiz, faellig_am, erstellt_am, geaendert_am)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      werte.kunde_id, werte.verkaufschance_id, werte.ansprechpartner_id, werte.betreff, werte.notiz,
      werte.faellig_am, zeitstempel, zeitstempel,
    );
  return Number(ergebnis.lastInsertRowid);
}

/** Der Kunde einer Wiedervorlage bleibt fest; geändert werden Inhalt, Termin und Bezüge. */
function aktualisieren(db, id, werte, jetzt = new Date()) {
  const ergebnis = db
    .prepare(
      `UPDATE wiedervorlagen
          SET verkaufschance_id = ?, ansprechpartner_id = ?, betreff = ?, notiz = ?, faellig_am = ?, geaendert_am = ?
        WHERE id = ?`,
    )
    .run(
      werte.verkaufschance_id, werte.ansprechpartner_id, werte.betreff, werte.notiz, werte.faellig_am,
      jetzt.toISOString(), id,
    );
  return ergebnis.changes > 0;
}

function erledigen(db, id, jetzt = new Date()) {
  const zeitstempel = jetzt.toISOString();
  return (
    db
      .prepare('UPDATE wiedervorlagen SET erledigt_am = ?, geaendert_am = ? WHERE id = ? AND erledigt_am IS NULL')
      .run(zeitstempel, zeitstempel, id).changes > 0
  );
}

function wiederOeffnen(db, id, jetzt = new Date()) {
  return (
    db
      .prepare('UPDATE wiedervorlagen SET erledigt_am = NULL, geaendert_am = ? WHERE id = ? AND erledigt_am IS NOT NULL')
      .run(jetzt.toISOString(), id).changes > 0
  );
}

/**
 * Verschiebt eine offene Wiedervorlage um `tage`. Gerechnet wird ab heute, wenn sie
 * schon überfällig ist – „um eine Woche verschieben“ soll sie nicht überfällig lassen.
 */
function verschieben(db, id, tage, heute, jetzt = new Date()) {
  const vorhanden = db.prepare('SELECT faellig_am FROM wiedervorlagen WHERE id = ? AND erledigt_am IS NULL').get(id);
  if (!vorhanden) return null;
  const basis = vorhanden.faellig_am > heute ? vorhanden.faellig_am : heute;
  const neu = addiereTage(basis, tage);
  db.prepare('UPDATE wiedervorlagen SET faellig_am = ?, geaendert_am = ? WHERE id = ?').run(neu, jetzt.toISOString(), id);
  return neu;
}

function loeschen(db, id) {
  return db.prepare('DELETE FROM wiedervorlagen WHERE id = ?').run(id).changes > 0;
}

function finde(db, id) {
  return db.prepare(`${AUSWAHL} WHERE w.id = ?`).get(id);
}

function liste(db, { filter = 'faellig', heute, seite = 1 }) {
  const { wo, parameter, reihenfolge } = filterBedingung(filter, heute);
  const gesamt = db.prepare(`SELECT COUNT(*) AS anzahl FROM wiedervorlagen w WHERE ${wo}`).get(...parameter).anzahl;
  const blatt = seitenweise(gesamt, seite);
  const eintraege = db
    .prepare(`${AUSWAHL} WHERE ${wo} ORDER BY ${reihenfolge} LIMIT ? OFFSET ?`)
    .all(...parameter, blatt.proSeite, blatt.versatz);
  return { eintraege, gesamt, seite: blatt.seite, seiten: blatt.seiten };
}

/** Die ersten `anzahl` Einträge eines Filters, für die Übersicht. */
function auszug(db, filter, heute, anzahl) {
  const { wo, parameter, reihenfolge } = filterBedingung(filter, heute);
  return db.prepare(`${AUSWAHL} WHERE ${wo} ORDER BY ${reihenfolge} LIMIT ?`).all(...parameter, anzahl);
}

/** Zähler für Navigation, Übersicht und Filterreiter. */
function zaehler(db, heute) {
  const zeile = db
    .prepare(
      `SELECT COALESCE(SUM(erledigt_am IS NULL AND faellig_am < :heute), 0) AS ueberfaellig,
              COALESCE(SUM(erledigt_am IS NULL AND faellig_am = :heute), 0) AS heute,
              COALESCE(SUM(erledigt_am IS NULL AND faellig_am > :heute AND faellig_am <= :bis), 0) AS bald,
              COALESCE(SUM(erledigt_am IS NULL), 0) AS offen,
              COALESCE(SUM(erledigt_am IS NOT NULL), 0) AS erledigt
         FROM wiedervorlagen`,
    )
    .get({ heute, bis: addiereTage(heute, VORSCHAU_TAGE) });
  return { ...zeile, faellig: zeile.ueberfaellig + zeile.heute };
}

function fuerKunde(db, kundeId) {
  return db
    .prepare(`${AUSWAHL} WHERE w.kunde_id = ? ORDER BY (w.erledigt_am IS NOT NULL), w.faellig_am, w.id`)
    .all(kundeId);
}

function fuerVerkaufschance(db, chanceId) {
  return db
    .prepare(`${AUSWAHL} WHERE w.verkaufschance_id = ? ORDER BY (w.erledigt_am IS NOT NULL), w.faellig_am, w.id`)
    .all(chanceId);
}

module.exports = {
  FILTER,
  VORSCHAU_TAGE,
  pruefe,
  anlegen,
  aktualisieren,
  erledigen,
  wiederOeffnen,
  verschieben,
  loeschen,
  finde,
  liste,
  auszug,
  zaehler,
  fuerKunde,
  fuerVerkaufschance,
};
