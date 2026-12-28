'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { KUNDEN } = require('../../demo/demodaten');
const { ladeDemodaten } = require('../../demo/laden');
const kunden = require('../../src/domain/kunden');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const wiedervorlagen = require('../../src/domain/wiedervorlagen');
const { uebergangErlaubt } = require('../../src/domain/status');
const { neueDatenbank, JETZT, HEUTE } = require('../hilfe');

// Nummernblöcke, die die Bundesnetzagentur für Medienproduktionen freihält
const FREIE_NUMMERN = [/^030 23125 \d{3}$/, /^069 90009 \d{3}$/, /^040 66969 \d{3}$/, /^0221 4710 \d{3}$/, /^089 99998 \d{3}$/, /^0171 39200 \d{2}$/, /^0176 040690 \d{2}$/];

test('es sind genau zehn Beispielkunden', () => {
  assert.equal(KUNDEN.length, 10);
  assert.equal(new Set(KUNDEN.map((kunde) => kunde.firma)).size, 10, 'keine doppelten Firmennamen');
});

test('die Beispieldaten sind erkennbar fiktiv: .example-Adressen und nicht vergebene Rufnummern', () => {
  for (const kunde of KUNDEN) {
    const personen = kunde.ansprechpartner;
    for (const adresse of [kunde.email, ...personen.map((person) => person.email)].filter(Boolean)) {
      assert.match(adresse, /\.example$/, adresse);
    }
    if (kunde.website) assert.match(kunde.website, /\.example$/, kunde.website);
    for (const nummer of [kunde.telefon, ...personen.flatMap((person) => [person.telefon, person.mobil])].filter(Boolean)) {
      assert.ok(FREIE_NUMMERN.some((muster) => muster.test(nummer)), `${nummer} liegt in keinem freigehaltenen Nummernblock`);
    }
  }
});

test('die Wege der Beispiel-Verkaufschancen folgen den definierten Übergängen', () => {
  for (const kunde of KUNDEN) {
    for (const chance of kunde.verkaufschancen) {
      let status = 'neu';
      for (const nach of chance.weg) {
        assert.equal(uebergangErlaubt(status, nach), true, `${chance.titel}: ${status} → ${nach}`);
        status = nach;
      }
      if (status === 'verloren') assert.ok(chance.verlustgrund, `${chance.titel} braucht einen Verlustgrund`);
    }
  }
});

test('ladeDemodaten legt alles an – mit fälligen, kommenden und erledigten Wiedervorlagen', () => {
  const db = neueDatenbank();
  const zaehler = ladeDemodaten(db, { jetzt: JETZT });
  assert.deepEqual(zaehler, { kunden: 10, ansprechpartner: 15, verkaufschancen: 15, wiedervorlagen: 16 });
  assert.equal(kunden.anzahl(db), 10);

  const summen = Object.fromEntries(verkaufschancen.summenJeStatus(db).map((zeile) => [zeile.status, zeile.anzahl]));
  assert.deepEqual(summen, { neu: 3, qualifiziert: 2, angebot: 3, verhandlung: 3, gewonnen: 2, verloren: 2 });
  assert.equal(Object.values(summen).reduce((a, b) => a + b, 0), 15);

  const z = wiedervorlagen.zaehler(db, HEUTE);
  assert.deepEqual(z, { ueberfaellig: 4, heute: 2, bald: 6, offen: 14, erledigt: 2, faellig: 6 });

  // Jede Verkaufschance hat einen lückenlosen Verlauf vom Anlegen bis zum heutigen Status.
  for (const chance of verkaufschancen.suche(db, {}).eintraege) {
    const verlauf = verkaufschancen.verlauf(db, chance.id).reverse();
    assert.equal(verlauf[0].nach_status, 'neu');
    assert.equal(verlauf[verlauf.length - 1].nach_status, chance.status);
    for (let i = 1; i < verlauf.length; i++) assert.equal(verlauf[i].von_status, verlauf[i - 1].nach_status);
  }
});
