'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ansprechpartner = require('../../src/domain/ansprechpartner');
const kunden = require('../../src/domain/kunden');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const { neueDatenbank, legeKundeAn, legeAnsprechpartnerAn, legeChanceAn, legeWiedervorlageAn } = require('../hilfe');

/** Kennungen der Hauptkontakte eines Kunden – es soll immer genau einer sein, sobald es Ansprechpartner gibt. */
const hauptkontakte = (db, kunde) =>
  ansprechpartner.fuerKunde(db, kunde).filter((person) => person.ist_hauptkontakt).map((person) => person.id);

test('pruefe: Nachname ist Pflicht, Kontaktdaten werden geprüft', () => {
  const leer = ansprechpartner.pruefe({});
  assert.deepEqual(Object.keys(leer.fehler), ['nachname']);
  const schlecht = ansprechpartner.pruefe({ nachname: 'Weiß', anrede: 'Sir', telefon: 'abc', mobil: 'x', email: 'kaputt' });
  assert.deepEqual(Object.keys(schlecht.fehler).sort(), ['anrede', 'email', 'mobil', 'telefon']);
  const gut = ansprechpartner.pruefe({ anrede: 'Herr', vorname: 'René', nachname: 'Weiß', ist_hauptkontakt: '1' });
  assert.equal(gut.ok, true);
  assert.equal(gut.werte.ist_hauptkontakt, 1);
});

test('der erste Ansprechpartner wird Hauptkontakt, es gibt immer nur einen', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const erste = legeAnsprechpartnerAn(db, kunde, { nachname: 'Erste' });
  const zweite = legeAnsprechpartnerAn(db, kunde, { nachname: 'Zweite' });
  const haupt = () => ansprechpartner.fuerKunde(db, kunde).filter((person) => person.ist_hauptkontakt).map((person) => person.id);
  assert.deepEqual(haupt(), [erste]);

  const dritte = legeAnsprechpartnerAn(db, kunde, { nachname: 'Dritte', ist_hauptkontakt: '1' });
  assert.deepEqual(haupt(), [dritte], 'ein neuer Hauptkontakt löst den alten ab');

  ansprechpartner.aktualisieren(db, zweite, ansprechpartner.pruefe({ nachname: 'Zweite', ist_hauptkontakt: '1' }).werte);
  assert.deepEqual(haupt(), [zweite]);
  assert.equal(ansprechpartner.fuerKunde(db, kunde)[0].id, zweite, 'der Hauptkontakt steht oben');
});

test('der Hauptkontakt eines Kunden berührt andere Kunden nicht', () => {
  const db = neueDatenbank();
  const a = legeKundeAn(db, { firma: 'A GmbH' });
  const b = legeKundeAn(db, { firma: 'B GmbH' });
  const personA = legeAnsprechpartnerAn(db, a);
  const personB = legeAnsprechpartnerAn(db, b);
  legeAnsprechpartnerAn(db, b, { nachname: 'Neu', ist_hauptkontakt: '1' });
  assert.equal(ansprechpartner.finde(db, personA).ist_hauptkontakt, 1);
  assert.equal(ansprechpartner.finde(db, personB).ist_hauptkontakt, 0);
});

test('finde liefert den Kunden mit, aktualisieren ändert die Angaben', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const id = legeAnsprechpartnerAn(db, kunde, { anrede: 'Herr', vorname: 'René', nachname: 'Weiß' });
  const person = ansprechpartner.finde(db, id);
  assert.equal(person.firma, 'Österle Feinblech KG');
  assert.equal(person.kundennummer, 'K-10001');
  assert.equal(ansprechpartner.vollerName(person), 'René Weiß');
  assert.equal(ansprechpartner.vollerName(person, { mitAnrede: true }), 'Herr René Weiß');
  assert.equal(ansprechpartner.vollerName({ anrede: 'Divers', vorname: 'Kim', nachname: 'Schäfer' }, { mitAnrede: true }), 'Kim Schäfer');
  assert.equal(ansprechpartner.vollerName({ anrede: '', vorname: '', nachname: 'Nowak' }, { mitAnrede: true }), 'Nowak');

  ansprechpartner.aktualisieren(db, id, ansprechpartner.pruefe({ nachname: 'Weiß-Krämer', funktion: 'Einkauf', mobil: '0171 39200 11' }).werte);
  const danach = ansprechpartner.finde(db, id);
  assert.equal(danach.nachname, 'Weiß-Krämer');
  assert.equal(danach.funktion, 'Einkauf');
  assert.equal(danach.vorname, '');
  assert.equal(ansprechpartner.aktualisieren(db, 999, ansprechpartner.pruefe({ nachname: 'X' }).werte), false);
});

test('loeschen lässt Verkaufschancen und Wiedervorlagen stehen, nur der Bezug entfällt', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const person = legeAnsprechpartnerAn(db, kunde);
  const chance = legeChanceAn(db, kunde, { ansprechpartner_id: person });
  const wiedervorlage = legeWiedervorlageAn(db, kunde, { ansprechpartner_id: person });
  assert.equal(ansprechpartner.loeschen(db, person), true);
  assert.equal(db.prepare('SELECT ansprechpartner_id FROM verkaufschancen WHERE id = ?').get(chance).ansprechpartner_id, null);
  assert.equal(db.prepare('SELECT ansprechpartner_id FROM wiedervorlagen WHERE id = ?').get(wiedervorlage).ansprechpartner_id, null);
  assert.equal(ansprechpartner.loeschen(db, person), false);
});

test('suche über alle Ansprechpartner, auch über Firma und Ort', () => {
  const db = neueDatenbank();
  const koeln = legeKundeAn(db, { firma: 'Österle Feinblech KG', ort: 'Köln' });
  const berlin = legeKundeAn(db, { firma: 'Kupferhof Elektrotechnik e. K.', ort: 'Berlin' });
  legeAnsprechpartnerAn(db, koeln, { vorname: 'René', nachname: 'Weiß' });
  legeAnsprechpartnerAn(db, koeln, { vorname: 'Aylin', nachname: 'Öztürk' });
  legeAnsprechpartnerAn(db, berlin, { vorname: 'Małgorzata', nachname: 'Nowak' });
  const namen = (q) => ansprechpartner.suche(db, { q }).eintraege.map((person) => person.nachname);
  assert.deepEqual(namen(''), ['Nowak', 'Öztürk', 'Weiß'], 'alphabetisch, Ö bei O');
  assert.deepEqual(namen('weiss'), ['Weiß']);
  assert.deepEqual(namen('koeln'), ['Öztürk', 'Weiß']);
  assert.deepEqual(namen('kupferhof'), ['Nowak']);
  assert.deepEqual(namen('aylin köln'), ['Öztürk']);
  assert.deepEqual(namen('niemand'), []);
  assert.equal(ansprechpartner.suche(db, {}).gesamt, 3);
});

test('der Hauptkontakt lässt sich nicht abwählen, nur wechseln', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const weiss = legeAnsprechpartnerAn(db, kunde, { nachname: 'Weiß' });
  const oeztuerk = legeAnsprechpartnerAn(db, kunde, { nachname: 'Öztürk' });
  const speichere = (id, angaben) => ansprechpartner.aktualisieren(db, id, ansprechpartner.pruefe(angaben).werte);

  speichere(weiss, { nachname: 'Weiß', funktion: 'Einkauf' }); // ohne Häkchen
  assert.deepEqual(hauptkontakte(db, kunde), [weiss], 'bleibt Hauptkontakt');
  assert.equal(ansprechpartner.finde(db, weiss).funktion, 'Einkauf', 'die übrigen Änderungen sind gespeichert');

  speichere(oeztuerk, { nachname: 'Öztürk', funktion: 'Disposition' }); // ohne Häkchen
  assert.deepEqual(hauptkontakte(db, kunde), [weiss], 'wer es nicht ist, wird es nicht ungefragt');

  speichere(oeztuerk, { nachname: 'Öztürk', ist_hauptkontakt: '1' });
  assert.deepEqual(hauptkontakte(db, kunde), [oeztuerk], 'gewechselt wird, indem ein anderer Hauptkontakt wird');
});

test('wird der Hauptkontakt gelöscht, rückt der am längsten erfasste Ansprechpartner nach', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const zimmer = legeAnsprechpartnerAn(db, kunde, { vorname: 'Zoe', nachname: 'Zimmer' });
  const adler = legeAnsprechpartnerAn(db, kunde, { vorname: 'Ada', nachname: 'Adler' });
  const maier = legeAnsprechpartnerAn(db, kunde, { vorname: 'Max', nachname: 'Maier', ist_hauptkontakt: '1' });
  const inDerKundenliste = () => kunden.suche(db).eintraege[0].hauptkontakt;
  assert.deepEqual(hauptkontakte(db, kunde), [maier]);
  assert.equal(inDerKundenliste(), 'Max Maier');

  assert.equal(ansprechpartner.loeschen(db, maier), true);
  assert.deepEqual(hauptkontakte(db, kunde), [zimmer], 'der zuerst erfasste, nicht der im Alphabet erste');
  assert.equal(inDerKundenliste(), 'Zoe Zimmer', 'Kundenliste und Kundenseite nennen denselben');

  ansprechpartner.loeschen(db, adler);
  assert.deepEqual(hauptkontakte(db, kunde), [zimmer], 'das Löschen eines anderen ändert nichts');

  ansprechpartner.loeschen(db, zimmer);
  assert.deepEqual(ansprechpartner.fuerKunde(db, kunde), []);
  assert.equal(inDerKundenliste(), null);
  const neu = legeAnsprechpartnerAn(db, kunde, { nachname: 'Neu' });
  assert.deepEqual(hauptkontakte(db, kunde), [neu], 'danach ist der nächste wieder der erste');
});

test('Kunde ohne Hauptkontakt: der nächste gespeicherte Ansprechpartner wird es', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  legeAnsprechpartnerAn(db, kunde, { nachname: 'A' });
  const b = legeAnsprechpartnerAn(db, kunde, { nachname: 'B' });
  // Ein solcher Stand kann nur von außerhalb des Programms kommen; er heilt sich beim nächsten Speichern.
  db.prepare('UPDATE ansprechpartner SET ist_hauptkontakt = 0').run();
  const c = legeAnsprechpartnerAn(db, kunde, { nachname: 'C' });
  assert.deepEqual(hauptkontakte(db, kunde), [c]);
  db.prepare('UPDATE ansprechpartner SET ist_hauptkontakt = 0').run();
  ansprechpartner.aktualisieren(db, b, ansprechpartner.pruefe({ nachname: 'B' }).werte);
  assert.deepEqual(hauptkontakte(db, kunde), [b]);
});

test('suche: „k10001“ ohne Bindestrich findet die Ansprechpartner und Verkaufschancen des Kunden K-10001', () => {
  const db = neueDatenbank();
  const koeln = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const berlin = legeKundeAn(db, { firma: 'Kupferhof Elektrotechnik e. K.' });
  legeAnsprechpartnerAn(db, koeln, { nachname: 'Weiß' });
  legeAnsprechpartnerAn(db, berlin, { nachname: 'Nowak' });
  legeChanceAn(db, koeln, { titel: 'Rahmenvertrag' });
  legeChanceAn(db, berlin, { titel: 'Kupferschienen' });
  const namen = (q) => ansprechpartner.suche(db, { q }).eintraege.map((person) => person.nachname);
  const titel = (q) => verkaufschancen.suche(db, { q }).eintraege.map((chance) => chance.titel);
  for (const q of ['K-10001', 'k10001', 'K10001']) {
    assert.deepEqual(namen(q), ['Weiß'], q);
    assert.deepEqual(titel(q), ['Rahmenvertrag'], q);
  }
  assert.deepEqual(namen('k10002'), ['Nowak']);
  assert.deepEqual(namen('k10003'), []);
});
