'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const kunden = require('../../src/domain/kunden');
const { neueDatenbank, legeKundeAn, legeAnsprechpartnerAn, legeChanceAn, legeWiedervorlageAn, JETZT } = require('../hilfe');

const firmen = (ergebnis) => ergebnis.eintraege.map((kunde) => kunde.firma);

function bestand() {
  const db = neueDatenbank();
  const oesterle = legeKundeAn(db, { firma: 'Österle Feinblech KG', ort: 'Köln', plz: '50667', status: 'aktiv', branche: 'Blechbearbeitung', telefon: '0221 4710 101' });
  const brueckner = legeKundeAn(db, { firma: 'Brückner & Söhne Stahlbau GmbH', ort: 'Hamburg', plz: '20095', status: 'aktiv' });
  const kupferhof = legeKundeAn(db, { firma: 'Kupferhof Elektrotechnik e. K.', ort: 'Berlin', plz: '10115', status: 'interessent' });
  const zeta = legeKundeAn(db, { firma: 'Zeta Metall AG', ort: 'Aachen', plz: '52062', status: 'inaktiv' });
  legeAnsprechpartnerAn(db, oesterle, { vorname: 'René', nachname: 'Weiß', funktion: 'Einkaufsleitung' });
  legeAnsprechpartnerAn(db, oesterle, { vorname: 'Aylin', nachname: 'Öztürk' });
  legeAnsprechpartnerAn(db, kupferhof, { vorname: 'Małgorzata', nachname: 'Nowak', email: 'm.nowak@kupferhof-elektro.example' });
  return { db, oesterle, brueckner, kupferhof, zeta };
}

test('pruefe: Firma ist Pflicht, Vorgaben für Status', () => {
  const leer = kunden.pruefe({});
  assert.equal(leer.ok, false);
  assert.deepEqual(Object.keys(leer.fehler), ['firma']);
  assert.equal(leer.werte.status, 'interessent');
  const gut = kunden.pruefe({ firma: '  Alpha   GmbH ', website: 'alpha.example', plz: '50667', land: 'Deutschland' });
  assert.equal(gut.ok, true);
  assert.equal(gut.werte.firma, 'Alpha GmbH');
  assert.equal(gut.werte.website, 'https://alpha.example');
});

test('pruefe: jede fehlerhafte Angabe wird einzeln gemeldet', () => {
  const p = kunden.pruefe({
    firma: 'A', status: 'vip', telefon: 'bitte anrufen', email: 'keine-adresse', website: 'javascript:alert(1)',
    plz: '5066', land: 'Deutschland', branche: 'x'.repeat(101), notizen: 'y'.repeat(5001),
  });
  assert.deepEqual(Object.keys(p.fehler).sort(), ['branche', 'email', 'notizen', 'plz', 'status', 'telefon', 'website']);
});

test('pruefe: Postleitzahl wird nur für Deutschland auf fünf Ziffern geprüft', () => {
  assert.equal(kunden.pruefe({ firma: 'A', plz: '1010', land: 'Österreich' }).ok, true);
  assert.equal(kunden.pruefe({ firma: 'A', plz: 'SW1A 1AA', land: 'Vereinigtes Königreich' }).ok, true);
  assert.equal(kunden.pruefe({ firma: 'A', plz: '1010', land: 'deutschland' }).ok, false);
  assert.equal(kunden.pruefe({ firma: 'A', plz: '', land: 'Deutschland' }).ok, true);
});

test('anlegen, finden, aktualisieren', () => {
  const db = neueDatenbank();
  const id = legeKundeAn(db, { firma: 'Alpha GmbH', ort: 'Köln' });
  const kunde = kunden.finde(db, id);
  assert.equal(kunde.kundennummer, 'K-10001');
  assert.equal(kunde.firma, 'Alpha GmbH');
  assert.equal(kunde.status, 'interessent');
  assert.equal(kunde.erstellt_am, JETZT.toISOString());

  const spaeter = new Date(JETZT.getTime() + 60_000);
  const neu = kunden.pruefe({ firma: 'Alpha Metall GmbH', status: 'aktiv', ort: 'Bonn', land: 'Deutschland' }).werte;
  assert.equal(kunden.aktualisieren(db, id, neu, spaeter), true);
  const danach = kunden.finde(db, id);
  assert.equal(danach.firma, 'Alpha Metall GmbH');
  assert.equal(danach.status, 'aktiv');
  assert.equal(danach.ort, 'Bonn');
  assert.equal(danach.kundennummer, 'K-10001', 'die Kundennummer ändert sich nie');
  assert.equal(danach.erstellt_am, JETZT.toISOString());
  assert.equal(danach.geaendert_am, spaeter.toISOString());

  assert.equal(kunden.aktualisieren(db, 999, neu), false);
  assert.equal(kunden.finde(db, 999), undefined);
});

test('suche findet über Firma, Ort, Kundennummer, Telefon und Ansprechpartner', () => {
  const { db } = bestand();
  const such = (q) => firmen(kunden.suche(db, { q }));
  assert.deepEqual(such('österle'), ['Österle Feinblech KG']);
  assert.deepEqual(such('OSTERLE'), ['Österle Feinblech KG']);
  assert.deepEqual(such('oesterle'), ['Österle Feinblech KG']);
  assert.deepEqual(such('koeln'), ['Österle Feinblech KG']);
  assert.deepEqual(such('K-10002'), ['Brückner & Söhne Stahlbau GmbH']);
  assert.deepEqual(such('k10002'), ['Brückner & Söhne Stahlbau GmbH']);
  assert.deepEqual(such('4710'), ['Österle Feinblech KG']);
  assert.deepEqual(such('rene weiss'), ['Österle Feinblech KG'], 'Ansprechpartner');
  assert.deepEqual(such('ozturk'), ['Österle Feinblech KG']);
  assert.deepEqual(such('malgorzata'), ['Kupferhof Elektrotechnik e. K.']);
  assert.deepEqual(such('m.nowak@kupferhof'), ['Kupferhof Elektrotechnik e. K.']);
  assert.deepEqual(such('einkaufsleitung'), ['Österle Feinblech KG'], 'Funktion des Ansprechpartners');
  assert.deepEqual(such('gibt-es-nicht'), []);
});

test('suche: eine Rufnummer wird in jeder Schreibweise gefunden – auch die eines Ansprechpartners', () => {
  const { db, oesterle, kupferhof } = bestand();
  const ansprechpartner = require('../../src/domain/ansprechpartner');
  legeAnsprechpartnerAn(db, kupferhof, { nachname: 'Mobil', mobil: '+49 171 39200 46' });
  legeAnsprechpartnerAn(db, oesterle, { nachname: 'Durchwahl', telefon: '0221/4710-102' });
  const such = (q) => firmen(kunden.suche(db, { q }));
  for (const q of ['0221 4710 101', '02214710101', '0221/4710-101', '(0221) 4710101', '+49 221 4710 101', '0049 221 4710101', '4710101']) {
    assert.deepEqual(such(q), ['Österle Feinblech KG'], q);
  }
  assert.deepEqual(such('02214710102'), ['Österle Feinblech KG'], 'Durchwahl eines Ansprechpartners');
  assert.deepEqual(such('0171 3920046'), ['Kupferhof Elektrotechnik e. K.'], 'Mobilnummer, gespeichert mit +49');
  assert.deepEqual(such('0221 9999999'), []);
  assert.deepEqual(such('50667'), ['Österle Feinblech KG'], 'Postleitzahl bleibt eine Textsuche');
  assert.deepEqual(firmen(kunden.suche(db, { q: '02214710101', status: 'inaktiv' })), [], 'der Statusfilter gilt weiter');
  const personen = (q) => ansprechpartner.suche(db, { q }).eintraege.map((person) => person.nachname);
  assert.deepEqual(personen('02214710102'), ['Durchwahl']);
  assert.deepEqual(personen('+49 171 3920046'), ['Mobil']);
});

test('suche: alle Begriffe müssen passen, jeder beim Kunden oder bei einem Ansprechpartner', () => {
  const { db } = bestand();
  const such = (q) => firmen(kunden.suche(db, { q }));
  assert.deepEqual(such('weiß köln'), ['Österle Feinblech KG'], 'ein Begriff beim Ansprechpartner, einer beim Kunden');
  assert.deepEqual(such('stahlbau hamburg'), ['Brückner & Söhne Stahlbau GmbH']);
  assert.deepEqual(such('stahlbau köln'), []);
});

test('suche: Filter nach Status, Sortierung, leere Suche zeigt alle', () => {
  const { db } = bestand();
  assert.deepEqual(firmen(kunden.suche(db, {})), [
    'Brückner & Söhne Stahlbau GmbH', 'Kupferhof Elektrotechnik e. K.', 'Österle Feinblech KG', 'Zeta Metall AG',
  ], 'Ö sortiert wie O, nicht hinter Z');
  assert.deepEqual(firmen(kunden.suche(db, { status: 'aktiv' })), ['Brückner & Söhne Stahlbau GmbH', 'Österle Feinblech KG']);
  assert.deepEqual(firmen(kunden.suche(db, { status: 'unbekannt' })).length, 4, 'unbekannter Status filtert nicht');
  assert.deepEqual(firmen(kunden.suche(db, { sortierung: 'ort' })), [
    'Zeta Metall AG', 'Kupferhof Elektrotechnik e. K.', 'Brückner & Söhne Stahlbau GmbH', 'Österle Feinblech KG',
  ]);
  assert.deepEqual(firmen(kunden.suche(db, { sortierung: 'nummer' }))[0], 'Österle Feinblech KG');
  assert.deepEqual(firmen(kunden.suche(db, { q: 'e', status: 'interessent' })), ['Kupferhof Elektrotechnik e. K.']);
});

test('suche: Zeichen mit Sonderbedeutung richten nichts an', () => {
  const { db } = bestand();
  for (const q of ["'; DROP TABLE kunden; --", '%', '_', '"', '\\', '<script>alert(1)</script>', '*', '(']) {
    const ergebnis = kunden.suche(db, { q });
    assert.ok(Array.isArray(ergebnis.eintraege), q);
  }
  assert.equal(kunden.anzahl(db), 4, 'die Tabelle ist noch da');
  assert.equal(kunden.suche(db, { q: '%' }).gesamt, 0, '% ist kein Platzhalter');
});

test('suche liefert Hauptkontakt und Zahl der offenen Verkaufschancen', () => {
  const { db, oesterle, brueckner } = bestand();
  legeChanceAn(db, oesterle);
  legeChanceAn(db, oesterle);
  const verkaufschancen = require('../../src/domain/verkaufschancen');
  const verloren = legeChanceAn(db, oesterle);
  verkaufschancen.statusAendern(db, verloren, { nach: 'verloren', kommentar: 'zu teuer' });
  const nachFirma = Object.fromEntries(kunden.suche(db, {}).eintraege.map((kunde) => [kunde.id, kunde]));
  assert.equal(nachFirma[oesterle].hauptkontakt, 'René Weiß');
  assert.equal(nachFirma[oesterle].offene_chancen, 2);
  assert.equal(nachFirma[brueckner].hauptkontakt, null);
  assert.equal(nachFirma[brueckner].offene_chancen, 0);
});

test('suche blättert in Seiten zu 25', () => {
  const db = neueDatenbank();
  for (let i = 1; i <= 30; i++) legeKundeAn(db, { firma: `Firma ${String(i).padStart(2, '0')}` });
  const eins = kunden.suche(db, { seite: 1 });
  assert.equal(eins.gesamt, 30);
  assert.equal(eins.seiten, 2);
  assert.equal(eins.eintraege.length, 25);
  assert.equal(eins.eintraege[0].firma, 'Firma 01');
  const zwei = kunden.suche(db, { seite: 2 });
  assert.equal(zwei.eintraege.length, 5);
  assert.equal(zwei.eintraege[0].firma, 'Firma 26');
  assert.equal(kunden.suche(db, { seite: 99 }).seite, 2, 'zu hohe Seitenzahl landet auf der letzten Seite');
});

test('dubletten: gleicher Name im selben Ort, unabhängig von der Schreibweise', () => {
  const { db, oesterle } = bestand();
  assert.deepEqual(kunden.dubletten(db, { firma: 'österle feinblech kg', ort: 'KÖLN' }).map((k) => k.id), [oesterle]);
  assert.deepEqual(kunden.dubletten(db, { firma: 'Österle Feinblech KG', ort: 'Bonn' }), []);
  assert.deepEqual(kunden.dubletten(db, { firma: 'Österle Feinblech', ort: 'Köln' }), [], 'anderer Name ist keine Dublette');
});

test('loeschen entfernt den Kunden mit allem, was an ihm hängt – und nur das', () => {
  const { db, oesterle, kupferhof } = bestand();
  const chance = legeChanceAn(db, oesterle);
  legeWiedervorlageAn(db, oesterle, { verkaufschance_id: chance });
  legeWiedervorlageAn(db, oesterle);
  legeChanceAn(db, kupferhof);
  legeWiedervorlageAn(db, kupferhof);
  assert.deepEqual({ ...kunden.abhaengige(db, oesterle) }, { ansprechpartner: 2, verkaufschancen: 1, wiedervorlagen: 2 });

  assert.equal(kunden.loeschen(db, oesterle), true);
  const zahl = (tabelle) => db.prepare(`SELECT COUNT(*) AS n FROM ${tabelle}`).get().n;
  assert.equal(kunden.finde(db, oesterle), undefined);
  assert.equal(zahl('kunden'), 3);
  assert.equal(zahl('ansprechpartner'), 1, 'nur der Ansprechpartner des anderen Kunden bleibt');
  assert.equal(zahl('verkaufschancen'), 1);
  assert.equal(zahl('verkaufschancen_verlauf'), 1);
  assert.equal(zahl('wiedervorlagen'), 1);
  assert.equal(kunden.loeschen(db, oesterle), false, 'zweites Löschen findet nichts mehr');
});

test('fuerAuswahl und zuletztGeaendert', () => {
  const { db, zeta } = bestand();
  assert.deepEqual(kunden.fuerAuswahl(db).map((kunde) => kunde.firma)[0], 'Brückner & Söhne Stahlbau GmbH');
  kunden.aktualisieren(db, zeta, kunden.pruefe({ firma: 'Zeta Metall AG', ort: 'Aachen' }).werte, new Date(JETZT.getTime() + 1000));
  assert.equal(kunden.zuletztGeaendert(db, 2)[0].id, zeta);
  assert.equal(kunden.zuletztGeaendert(db, 2).length, 2);
});

test('suche: „K12345“ findet die Kundennummer – und eine Firma, die so heißt', () => {
  const db = neueDatenbank();
  legeKundeAn(db, { firma: 'Österle Feinblech KG' }); // K-10001
  legeKundeAn(db, { firma: 'K10001 Logistik GmbH' }); // K-10002, trägt eine fremde Nummer im Namen
  legeKundeAn(db, { firma: 'K77777 Transporte' }); // K-10003
  assert.deepEqual(firmen(kunden.suche(db, { q: 'k10001' })), ['K10001 Logistik GmbH', 'Österle Feinblech KG']);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'K-10001' })), ['Österle Feinblech KG']);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'K77777' })), ['K77777 Transporte'], 'früher: kein Treffer');
  assert.deepEqual(firmen(kunden.suche(db, { q: 'k10003' })), ['K77777 Transporte']);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'k10001 logistik' })), ['K10001 Logistik GmbH']);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'k99999' })), []);
});

test('unsichtbare Zeichen aus kopiertem Text stören weder das Speichern noch die Suche', () => {
  const db = neueDatenbank();
  // weicher Trennstrich und Leerzeichen ohne Breite, wie sie aus Webseiten und PDFs mitkommen
  const pruefung = kunden.pruefe({ firma: 'Stahl\u00adbau Brück\u200bner GmbH', ort: 'Ham\u00adburg' });
  assert.equal(pruefung.ok, true);
  assert.equal(pruefung.werte.firma, 'Stahlbau Brückner GmbH');
  kunden.anlegen(db, pruefung.werte, JETZT);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'stahlbau hamburg' })), ['Stahlbau Brückner GmbH']);
  assert.deepEqual(firmen(kunden.suche(db, { q: 'brück\u00adner' })), ['Stahlbau Brückner GmbH'], 'auch in der Sucheingabe');

  for (const leer of ['\u200b', '\u00ad', '\u2060', '\u3164', '\u2800', '\u200e\u202e', ' \u200d ', '\ufe0f', '\u034f']) {
    const ohneNamen = kunden.pruefe({ firma: leer });
    assert.match(ohneNamen.fehler.firma ?? '', /Bitte das Feld „Firma“ ausfüllen/, `U+${leer.codePointAt(0).toString(16)} ist kein Name`);
  }
});
