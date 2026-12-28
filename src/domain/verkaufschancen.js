'use strict';

const { Pruefung } = require('../validierung');
const { HttpFehler, Validierungsfehler, nichtGefunden } = require('../fehler');
const { suchbegriffe } = require('../text');
const { transaktion } = require('../db');
const { seitenweise } = require('./seiten');
const { STATUS, STATUS_IDS, OFFENE_STATUS, statusName, istOffen, uebergangErlaubt } = require('./status');

const AUSWAHL = `
  SELECT v.*, k.firma, k.kundennummer,
         trim(coalesce(a.vorname, '') || ' ' || coalesce(a.nachname, '')) AS ansprechpartner_name
    FROM verkaufschancen v
    JOIN kunden k ON k.id = v.kunde_id
    LEFT JOIN ansprechpartner a ON a.id = v.ansprechpartner_id`;

const OFFEN_SQL = OFFENE_STATUS.map((id) => `'${id}'`).join(', ');
// Offene zuerst, darin nach erwartetem Abschluss (ohne Datum ans Ende)
const REIHENFOLGE = `(v.status NOT IN (${OFFEN_SQL})), v.erwarteter_abschluss IS NULL, v.erwarteter_abschluss, v.id`;

/** So viele Karten zeigt die Pipeline je Spalte; der Rest steht in der Liste. */
const KARTEN_JE_SPALTE = 50;

function pruefe(db, eingabe) {
  const p = new Pruefung(eingabe);
  const kundeId = p.verweis('kunde_id', 'Kunde', { pflicht: true });
  const ansprechpartnerId = p.verweis('ansprechpartner_id', 'Ansprechpartner');
  p.text('titel', 'Titel', { pflicht: true });
  p.betrag('wert', 'Wert in Euro');
  p.datum('erwarteter_abschluss', 'Erwarteter Abschluss');
  p.text('beschreibung', 'Beschreibung', { max: 5000, zeilen: true });
  if (kundeId !== null && !db.prepare('SELECT 1 FROM kunden WHERE id = ?').get(kundeId)) {
    p.fehler.kunde_id = 'Der gewählte Kunde existiert nicht (mehr).';
  } else if (
    kundeId !== null &&
    ansprechpartnerId !== null &&
    !db.prepare('SELECT 1 FROM ansprechpartner WHERE id = ? AND kunde_id = ?').get(ansprechpartnerId, kundeId)
  ) {
    p.fehler.ansprechpartner_id = 'Der gewählte Ansprechpartner gehört nicht zu diesem Kunden.';
  }
  return p.ergebnis();
}

function schreibeVerlauf(db, id, von, nach, kommentar, zeitstempel) {
  db.prepare(
    `INSERT INTO verkaufschancen_verlauf (verkaufschance_id, von_status, nach_status, kommentar, zeitpunkt)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, von, nach, kommentar, zeitstempel);
}

/** Jede Verkaufschance beginnt im Status „Neu“. */
function anlegen(db, werte, jetzt = new Date()) {
  return transaktion(db, () => {
    const zeitstempel = jetzt.toISOString();
    const ergebnis = db
      .prepare(
        `INSERT INTO verkaufschancen (kunde_id, ansprechpartner_id, titel, beschreibung, wert_cent, status,
                                      erwarteter_abschluss, erstellt_am, geaendert_am)
         VALUES (?, ?, ?, ?, ?, 'neu', ?, ?, ?)`,
      )
      .run(
        werte.kunde_id, werte.ansprechpartner_id, werte.titel, werte.beschreibung, werte.wert_cent,
        werte.erwarteter_abschluss, zeitstempel, zeitstempel,
      );
    const id = Number(ergebnis.lastInsertRowid);
    schreibeVerlauf(db, id, null, 'neu', 'Verkaufschance angelegt', zeitstempel);
    return id;
  });
}

/** Ändert die Stammdaten; Kunde und Status bleiben unberührt (Status nur über statusAendern). */
function aktualisieren(db, id, werte, jetzt = new Date()) {
  const ergebnis = db
    .prepare(
      `UPDATE verkaufschancen
          SET ansprechpartner_id = ?, titel = ?, beschreibung = ?, wert_cent = ?, erwarteter_abschluss = ?, geaendert_am = ?
        WHERE id = ?`,
    )
    .run(
      werte.ansprechpartner_id, werte.titel, werte.beschreibung, werte.wert_cent, werte.erwarteter_abschluss,
      jetzt.toISOString(), id,
    );
  return ergebnis.changes > 0;
}

/**
 * Führt die Verkaufschance in einen anderen Status – nur entlang der definierten
 * Übergänge. `von` ist der Status, den der Nutzer beim Klick gesehen hat; weicht er
 * vom gespeicherten ab (Doppelklick, zweites Fenster), wird nichts geändert.
 */
function statusAendern(db, id, { nach, von = null, kommentar = '' }, jetzt = new Date()) {
  return transaktion(db, () => {
    const chance = db.prepare('SELECT id, status FROM verkaufschancen WHERE id = ?').get(id);
    if (!chance) throw nichtGefunden('Die Verkaufschance');
    if (!STATUS_IDS.includes(nach)) throw new HttpFehler(400, 'Dieser Status ist nicht bekannt.');
    if (von !== null && von !== chance.status) {
      throw new HttpFehler(
        409,
        `Der Status wurde inzwischen bereits geändert und steht jetzt auf „${statusName(chance.status)}“. Bitte die Verkaufschance neu aufrufen.`,
      );
    }
    if (!uebergangErlaubt(chance.status, nach)) {
      throw new HttpFehler(
        409,
        `Der Wechsel von „${statusName(chance.status)}“ nach „${statusName(nach)}“ ist nicht vorgesehen.`,
      );
    }
    const text = String(kommentar ?? '').trim();
    if (nach === 'verloren' && text === '') {
      throw new Validierungsfehler({ kommentar: 'Bitte den Verlustgrund angeben, bevor die Verkaufschance als verloren abgeschlossen wird.' });
    }
    const zeitstempel = jetzt.toISOString();
    db.prepare(
      'UPDATE verkaufschancen SET status = ?, verlustgrund = ?, abgeschlossen_am = ?, geaendert_am = ? WHERE id = ?',
    ).run(nach, nach === 'verloren' ? text : '', istOffen(nach) ? null : zeitstempel, zeitstempel, id);
    schreibeVerlauf(db, id, chance.status, nach, text, zeitstempel);
    return { von: chance.status, nach };
  });
}

function loeschen(db, id) {
  return db.prepare('DELETE FROM verkaufschancen WHERE id = ?').run(id).changes > 0;
}

function finde(db, id) {
  return db.prepare(`${AUSWAHL} WHERE v.id = ?`).get(id);
}

function verlauf(db, id) {
  return db.prepare('SELECT * FROM verkaufschancen_verlauf WHERE verkaufschance_id = ? ORDER BY id DESC').all(id);
}

function fuerKunde(db, kundeId) {
  return db.prepare(`${AUSWAHL} WHERE v.kunde_id = ? ORDER BY ${REIHENFOLGE}`).all(kundeId);
}

/** Anzahl und Summe je Status – auch für Status ohne Verkaufschancen. */
function summenJeStatus(db) {
  const zeilen = db
    .prepare('SELECT status, COUNT(*) AS anzahl, TOTAL(wert_cent) AS summe_cent FROM verkaufschancen GROUP BY status')
    .all();
  const nachStatus = new Map(zeilen.map((zeile) => [zeile.status, zeile]));
  return STATUS.map((status) => ({
    status: status.id,
    name: status.name,
    offen: status.offen,
    anzahl: nachStatus.get(status.id)?.anzahl ?? 0,
    summe_cent: nachStatus.get(status.id)?.summe_cent ?? 0,
  }));
}

/** Daten der Pipeline-Ansicht: je Status die Verkaufschancen, dazu Anzahl und Summe. */
function pipeline(db) {
  const jeStatus = db.prepare(
    `${AUSWAHL} WHERE v.status = ?
      ORDER BY CASE WHEN v.abgeschlossen_am IS NULL THEN 0 ELSE 1 END, v.abgeschlossen_am DESC,
               v.erwarteter_abschluss IS NULL, v.erwarteter_abschluss, v.id
      LIMIT ?`,
  );
  return summenJeStatus(db).map((spalte) => ({
    ...spalte,
    chancen: jeStatus.all(spalte.status, spalte.offen ? KARTEN_JE_SPALTE : 5),
  }));
}

/** Listenansicht. status: '' (alle), 'offen', 'abgeschlossen' oder ein einzelner Status. */
function suche(db, { q = '', status = '', seite = 1 } = {}) {
  const bedingungen = [];
  const parameter = [];
  for (const begriff of suchbegriffe(q)) {
    bedingungen.push("sucht(v.titel || ' ' || k.firma || ' ' || k.kundennummer, ?, ?) = 1");
    parameter.push(begriff.a, begriff.b);
  }
  if (status === 'offen') bedingungen.push(`v.status IN (${OFFEN_SQL})`);
  else if (status === 'abgeschlossen') bedingungen.push(`v.status NOT IN (${OFFEN_SQL})`);
  else if (STATUS_IDS.includes(status)) {
    bedingungen.push('v.status = ?');
    parameter.push(status);
  }
  const wo = bedingungen.length > 0 ? `WHERE ${bedingungen.join(' AND ')}` : '';
  const zusammenfassung = db
    .prepare(
      `SELECT COUNT(*) AS anzahl, TOTAL(v.wert_cent) AS summe_cent
         FROM verkaufschancen v JOIN kunden k ON k.id = v.kunde_id ${wo}`,
    )
    .get(...parameter);
  const blatt = seitenweise(zusammenfassung.anzahl, seite);
  const eintraege = db
    .prepare(`${AUSWAHL} ${wo} ORDER BY ${REIHENFOLGE} LIMIT ? OFFSET ?`)
    .all(...parameter, blatt.proSeite, blatt.versatz);
  return {
    eintraege,
    gesamt: zusammenfassung.anzahl,
    summe_cent: zusammenfassung.summe_cent,
    seite: blatt.seite,
    seiten: blatt.seiten,
  };
}

module.exports = {
  KARTEN_JE_SPALTE,
  pruefe,
  anlegen,
  aktualisieren,
  statusAendern,
  loeschen,
  finde,
  verlauf,
  fuerKunde,
  summenJeStatus,
  pipeline,
  suche,
};
