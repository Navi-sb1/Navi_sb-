'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const { HttpFehler, Validierungsfehler } = require('../../src/fehler');
const { STATUS_IDS, uebergangErlaubt } = require('../../src/domain/status');
const { neueDatenbank, legeKundeAn, legeAnsprechpartnerAn, legeChanceAn, JETZT } = require('../hilfe');

const minuten = (n) => new Date(JETZT.getTime() + n * 60_000);

/** Bringt eine neue Verkaufschance über erlaubte Schritte in den gewünschten Status. */
function chanceImStatus(db, kunde, status) {
  const wege = {
    neu: [],
    qualifiziert: ['qualifiziert'],
    angebot: ['qualifiziert', 'angebot'],
    verhandlung: ['qualifiziert', 'angebot', 'verhandlung'],
    gewonnen: ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'],
    verloren: ['verloren'],
  };
  const id = legeChanceAn(db, kunde);
  for (const nach of wege[status]) verkaufschancen.statusAendern(db, id, { nach, kommentar: nach === 'verloren' ? 'Grund' : '' });
  return id;
}

test('pruefe: Kunde und Titel sind Pflicht, Betrag und Datum werden gelesen', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const leer = verkaufschancen.pruefe(db, {});
  assert.deepEqual(Object.keys(leer.fehler).sort(), ['kunde_id', 'titel']);
  const gut = verkaufschancen.pruefe(db, { kunde_id: kunde, titel: 'Rahmenvertrag', wert: '48.500,00', erwarteter_abschluss: '15.02.2027' });
  assert.equal(gut.ok, true);
  assert.equal(gut.werte.wert_cent, 4850000);
  assert.equal(gut.werte.erwarteter_abschluss, '2027-02-15');
  assert.equal(gut.werte.ansprechpartner_id, null);
  const schlecht = verkaufschancen.pruefe(db, { kunde_id: kunde, titel: 'T', wert: '12.5', erwarteter_abschluss: '31.02.2027' });
  assert.deepEqual(Object.keys(schlecht.fehler).sort(), ['erwarteter_abschluss', 'wert']);
  assert.match(verkaufschancen.pruefe(db, { kunde_id: 999, titel: 'T' }).fehler.kunde_id, /existiert nicht/);
});

test('pruefe: der Ansprechpartner muss zum Kunden gehören', () => {
  const db = neueDatenbank();
  const a = legeKundeAn(db, { firma: 'A GmbH' });
  const b = legeKundeAn(db, { firma: 'B GmbH' });
  const personB = legeAnsprechpartnerAn(db, b);
  assert.match(verkaufschancen.pruefe(db, { kunde_id: a, titel: 'T', ansprechpartner_id: personB }).fehler.ansprechpartner_id, /gehört nicht/);
  assert.equal(verkaufschancen.pruefe(db, { kunde_id: b, titel: 'T', ansprechpartner_id: personB }).ok, true);
});

test('jede Verkaufschance beginnt im Status „Neu“ – mit Eintrag im Verlauf', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const id = legeChanceAn(db, kunde, { titel: 'Rahmenvertrag', wert: '48.500,00' });
  const chance = verkaufschancen.finde(db, id);
  assert.equal(chance.status, 'neu');
  assert.equal(chance.wert_cent, 4850000);
  assert.equal(chance.firma, 'Österle Feinblech KG');
  assert.equal(chance.abgeschlossen_am, null);
  const verlauf = verkaufschancen.verlauf(db, id);
  assert.equal(verlauf.length, 1);
  assert.equal(verlauf[0].von_status, null);
  assert.equal(verlauf[0].nach_status, 'neu');
});

test('der Regelweg Neu → Qualifiziert → Angebot → Verhandlung → Gewonnen wird lückenlos protokolliert', () => {
  const db = neueDatenbank();
  const id = legeChanceAn(db, legeKundeAn(db));
  const weg = ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'];
  weg.forEach((nach, i) => {
    const ergebnis = verkaufschancen.statusAendern(db, id, { nach, kommentar: `Schritt ${i + 1}` }, minuten(i + 1));
    assert.equal(ergebnis.nach, nach);
    assert.equal(verkaufschancen.finde(db, id).status, nach);
  });
  const chance = verkaufschancen.finde(db, id);
  assert.equal(chance.abgeschlossen_am, minuten(4).toISOString());
  assert.equal(chance.verlustgrund, '');
  const verlauf = verkaufschancen.verlauf(db, id).reverse();
  assert.deepEqual(verlauf.map((eintrag) => [eintrag.von_status, eintrag.nach_status]), [
    [null, 'neu'], ['neu', 'qualifiziert'], ['qualifiziert', 'angebot'], ['angebot', 'verhandlung'], ['verhandlung', 'gewonnen'],
  ]);
  assert.equal(verlauf[2].kommentar, 'Schritt 2');
});

test('aus jedem Status sind genau die definierten Wechsel möglich – alle 36 Paare', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  for (const von of STATUS_IDS) {
    for (const nach of STATUS_IDS) {
      const id = chanceImStatus(db, kunde, von);
      const versuch = () => verkaufschancen.statusAendern(db, id, { nach, kommentar: 'Begründung' });
      if (uebergangErlaubt(von, nach)) {
        assert.doesNotThrow(versuch, `${von} → ${nach} muss gehen`);
        assert.equal(verkaufschancen.finde(db, id).status, nach);
      } else {
        assert.throws(versuch, (fehler) => fehler instanceof HttpFehler && fehler.status === 409, `${von} → ${nach} muss abgelehnt werden`);
        assert.equal(verkaufschancen.finde(db, id).status, von, 'ein abgelehnter Wechsel ändert nichts');
      }
    }
  }
});

test('ein abgelehnter Wechsel hinterlässt keinen Verlaufseintrag', () => {
  const db = neueDatenbank();
  const id = legeChanceAn(db, legeKundeAn(db));
  assert.throws(() => verkaufschancen.statusAendern(db, id, { nach: 'gewonnen' }), HttpFehler);
  assert.throws(() => verkaufschancen.statusAendern(db, id, { nach: 'verloren', kommentar: '   ' }), Validierungsfehler);
  assert.equal(verkaufschancen.verlauf(db, id).length, 1);
  assert.equal(verkaufschancen.finde(db, id).status, 'neu');
});

test('unbekannter Status und unbekannte Verkaufschance', () => {
  const db = neueDatenbank();
  const id = legeChanceAn(db, legeKundeAn(db));
  assert.throws(() => verkaufschancen.statusAendern(db, id, { nach: 'fast gewonnen' }), (fehler) => fehler.status === 400);
  assert.throws(() => verkaufschancen.statusAendern(db, id, { nach: '' }), (fehler) => fehler.status === 400);
  assert.throws(() => verkaufschancen.statusAendern(db, 999, { nach: 'qualifiziert' }), (fehler) => fehler.status === 404);
});

test('„Verloren“ verlangt einen Verlustgrund und speichert ihn', () => {
  const db = neueDatenbank();
  const id = chanceImStatus(db, legeKundeAn(db), 'angebot');
  assert.throws(
    () => verkaufschancen.statusAendern(db, id, { nach: 'verloren' }),
    (fehler) => fehler instanceof Validierungsfehler && /Verlustgrund/.test(fehler.fehler.kommentar),
  );
  verkaufschancen.statusAendern(db, id, { nach: 'verloren', kommentar: ' Wettbewerber war günstiger ' }, minuten(9));
  const chance = verkaufschancen.finde(db, id);
  assert.equal(chance.status, 'verloren');
  assert.equal(chance.verlustgrund, 'Wettbewerber war günstiger');
  assert.equal(chance.abgeschlossen_am, minuten(9).toISOString());
});

test('wieder öffnen nimmt Abschlussdatum und Verlustgrund zurück', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const verloren = chanceImStatus(db, kunde, 'verloren');
  verkaufschancen.statusAendern(db, verloren, { nach: 'neu', kommentar: 'Kunde meldet sich wieder' });
  let chance = verkaufschancen.finde(db, verloren);
  assert.equal(chance.status, 'neu');
  assert.equal(chance.verlustgrund, '');
  assert.equal(chance.abgeschlossen_am, null);

  const gewonnen = chanceImStatus(db, kunde, 'gewonnen');
  verkaufschancen.statusAendern(db, gewonnen, { nach: 'verhandlung' });
  chance = verkaufschancen.finde(db, gewonnen);
  assert.equal(chance.status, 'verhandlung');
  assert.equal(chance.abgeschlossen_am, null);
});

test('veralteter Ausgangsstatus (Doppelklick, zweites Fenster) ändert nichts', () => {
  const db = neueDatenbank();
  const id = legeChanceAn(db, legeKundeAn(db));
  verkaufschancen.statusAendern(db, id, { nach: 'qualifiziert', von: 'neu' });
  // Derselbe Klick kommt noch einmal an: „von“ stimmt nicht mehr.
  assert.throws(
    () => verkaufschancen.statusAendern(db, id, { nach: 'qualifiziert', von: 'neu' }),
    (fehler) => fehler.status === 409 && /inzwischen bereits geändert/.test(fehler.message),
  );
  assert.equal(verkaufschancen.finde(db, id).status, 'qualifiziert');
  assert.equal(verkaufschancen.verlauf(db, id).length, 2);
});

test('aktualisieren ändert Angaben, aber weder Kunde noch Status', () => {
  const db = neueDatenbank();
  const a = legeKundeAn(db, { firma: 'A GmbH' });
  const b = legeKundeAn(db, { firma: 'B GmbH' });
  const id = chanceImStatus(db, a, 'angebot');
  const werte = verkaufschancen.pruefe(db, { kunde_id: b, titel: 'Neuer Titel', wert: '2.000,50', erwarteter_abschluss: '2027-03-01' }).werte;
  assert.equal(verkaufschancen.aktualisieren(db, id, werte), true);
  const chance = verkaufschancen.finde(db, id);
  assert.equal(chance.titel, 'Neuer Titel');
  assert.equal(chance.wert_cent, 200050);
  assert.equal(chance.erwarteter_abschluss, '2027-03-01');
  assert.equal(chance.kunde_id, a);
  assert.equal(chance.status, 'angebot');
  assert.equal(verkaufschancen.aktualisieren(db, 999, werte), false);
});

test('pipeline und summenJeStatus zählen und summieren je Status', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  legeChanceAn(db, kunde, { wert: '1.000,00' });
  legeChanceAn(db, kunde, { wert: '2.500,00' });
  const angebot = legeChanceAn(db, kunde, { wert: '10.000,00' });
  verkaufschancen.statusAendern(db, angebot, { nach: 'qualifiziert' });
  verkaufschancen.statusAendern(db, angebot, { nach: 'angebot' });
  const summen = Object.fromEntries(verkaufschancen.summenJeStatus(db).map((zeile) => [zeile.status, zeile]));
  assert.deepEqual(Object.keys(summen), STATUS_IDS, 'auch leere Status erscheinen');
  assert.equal(summen.neu.anzahl, 2);
  assert.equal(summen.neu.summe_cent, 350000);
  assert.equal(summen.angebot.anzahl, 1);
  assert.equal(summen.angebot.summe_cent, 1000000);
  assert.equal(summen.gewonnen.anzahl, 0);
  assert.equal(summen.gewonnen.summe_cent, 0);
  const spalten = verkaufschancen.pipeline(db);
  assert.deepEqual(spalten.map((spalte) => spalte.chancen.length), [2, 0, 1, 0, 0, 0]);
  assert.equal(spalten[2].chancen[0].id, angebot);
});

test('pipeline: abgeschlossene Spalten zeigen nur die letzten fünf, die Zahl bleibt vollständig', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  for (let i = 0; i < 7; i++) {
    const id = legeChanceAn(db, kunde, { titel: `Verloren ${i}` });
    verkaufschancen.statusAendern(db, id, { nach: 'verloren', kommentar: 'Grund' }, minuten(i));
  }
  const verloren = verkaufschancen.pipeline(db).find((spalte) => spalte.status === 'verloren');
  assert.equal(verloren.anzahl, 7);
  assert.equal(verloren.chancen.length, 5);
  assert.equal(verloren.chancen[0].titel, 'Verloren 6', 'zuletzt abgeschlossene zuerst');
});

test('suche: Text, Statusfilter und Gesamtwert', () => {
  const db = neueDatenbank();
  const oesterle = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const brueckner = legeKundeAn(db, { firma: 'Brückner Stahlbau GmbH' });
  legeChanceAn(db, oesterle, { titel: 'Rahmenvertrag Feinblech', wert: '48.500,00' });
  const gewonnen = chanceImStatus(db, brueckner, 'gewonnen');
  const verloren = chanceImStatus(db, brueckner, 'verloren');
  const titel = (filter) => verkaufschancen.suche(db, filter).eintraege.map((chance) => chance.id);
  assert.equal(verkaufschancen.suche(db, {}).gesamt, 3);
  assert.equal(verkaufschancen.suche(db, {}).summe_cent, 4850000 + 100000 + 100000);
  assert.equal(titel({ q: 'feinblech' }).length, 1);
  assert.equal(titel({ q: 'bruckner' }).length, 2, 'findet über den Kunden');
  assert.equal(titel({ q: 'K-10001' }).length, 1, 'findet über die Kundennummer');
  assert.equal(titel({ status: 'offen' }).length, 1);
  assert.deepEqual(titel({ status: 'abgeschlossen' }).sort(), [gewonnen, verloren].sort());
  assert.deepEqual(titel({ status: 'gewonnen' }), [gewonnen]);
  assert.equal(titel({ status: 'quatsch' }).length, 3);
  assert.equal(verkaufschancen.suche(db, { status: 'gewonnen' }).summe_cent, 100000);
});

test('loeschen entfernt auch den Verlauf', () => {
  const db = neueDatenbank();
  const id = chanceImStatus(db, legeKundeAn(db), 'angebot');
  assert.equal(verkaufschancen.loeschen(db, id), true);
  assert.equal(verkaufschancen.finde(db, id), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM verkaufschancen_verlauf').get().n, 0);
  assert.equal(verkaufschancen.loeschen(db, id), false);
});
