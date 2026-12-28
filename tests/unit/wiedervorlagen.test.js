'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const wiedervorlagen = require('../../src/domain/wiedervorlagen');
const fmt = require('../../src/format');
const { neueDatenbank, legeKundeAn, legeAnsprechpartnerAn, legeChanceAn, legeWiedervorlageAn, JETZT, HEUTE } = require('../hilfe');

const tag = (versatz) => fmt.addiereTage(HEUTE, versatz);

/** Ein Kunde mit Wiedervorlagen rund um „heute“: zwei überfällig, eine heute, zwei in der Vorschau, eine später, eine erledigt. */
function bestand() {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const ids = {
    vorFuenfTagen: legeWiedervorlageAn(db, kunde, { betreff: 'vor fünf Tagen', faellig_am: tag(-5) }),
    gestern: legeWiedervorlageAn(db, kunde, { betreff: 'gestern', faellig_am: tag(-1) }),
    heute: legeWiedervorlageAn(db, kunde, { betreff: 'heute', faellig_am: tag(0) }),
    morgen: legeWiedervorlageAn(db, kunde, { betreff: 'morgen', faellig_am: tag(1) }),
    inSiebenTagen: legeWiedervorlageAn(db, kunde, { betreff: 'in sieben Tagen', faellig_am: tag(7) }),
    inAchtTagen: legeWiedervorlageAn(db, kunde, { betreff: 'in acht Tagen', faellig_am: tag(8) }),
    erledigt: legeWiedervorlageAn(db, kunde, { betreff: 'erledigt, war überfällig', faellig_am: tag(-3) }),
  };
  wiedervorlagen.erledigen(db, ids.erledigt, JETZT);
  return { db, kunde, ids };
}

const betreffs = (liste) => liste.map((eintrag) => eintrag.betreff);

test('pruefe: Kunde, Betreff und Fälligkeit sind Pflicht', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  assert.deepEqual(Object.keys(wiedervorlagen.pruefe(db, {}).fehler).sort(), ['betreff', 'faellig_am', 'kunde_id']);
  assert.match(wiedervorlagen.pruefe(db, { kunde_id: kunde, betreff: 'x', faellig_am: '31.02.2027' }).fehler.faellig_am, /gültiges Datum/);
  const gut = wiedervorlagen.pruefe(db, { kunde_id: kunde, betreff: ' Anrufen ', faellig_am: '20.01.2027' });
  assert.equal(gut.ok, true);
  assert.equal(gut.werte.faellig_am, '2027-01-20');
  assert.equal(gut.werte.betreff, 'Anrufen');
  assert.match(wiedervorlagen.pruefe(db, { kunde_id: 999, betreff: 'x', faellig_am: HEUTE }).fehler.kunde_id, /existiert nicht/);
});

test('pruefe: Verkaufschance und Ansprechpartner müssen zum Kunden gehören', () => {
  const db = neueDatenbank();
  const a = legeKundeAn(db, { firma: 'A GmbH' });
  const b = legeKundeAn(db, { firma: 'B GmbH' });
  const chanceB = legeChanceAn(db, b);
  const personB = legeAnsprechpartnerAn(db, b);
  const fremd = wiedervorlagen.pruefe(db, { kunde_id: a, betreff: 'x', faellig_am: HEUTE, verkaufschance_id: chanceB, ansprechpartner_id: personB });
  assert.deepEqual(Object.keys(fremd.fehler).sort(), ['ansprechpartner_id', 'verkaufschance_id']);
  assert.equal(
    wiedervorlagen.pruefe(db, { kunde_id: b, betreff: 'x', faellig_am: HEUTE, verkaufschance_id: chanceB, ansprechpartner_id: personB }).ok,
    true,
  );
});

test('fällig ist, was offen ist und heute oder früher fällig war', () => {
  const { db } = bestand();
  const faellig = wiedervorlagen.liste(db, { filter: 'faellig', heute: HEUTE });
  assert.deepEqual(betreffs(faellig.eintraege), ['vor fünf Tagen', 'gestern', 'heute'], 'älteste zuerst; Erledigtes und Künftiges fehlen');
  assert.equal(faellig.gesamt, 3);
});

test('die Grenze verläuft genau am Tageswechsel', () => {
  const { db } = bestand();
  const morgen = wiedervorlagen.liste(db, { filter: 'faellig', heute: tag(1) });
  assert.deepEqual(betreffs(morgen.eintraege), ['vor fünf Tagen', 'gestern', 'heute', 'morgen']);
  const gestern = wiedervorlagen.liste(db, { filter: 'faellig', heute: tag(-1) });
  assert.deepEqual(betreffs(gestern.eintraege), ['vor fünf Tagen', 'gestern']);
});

test('Vorschau: die nächsten sieben Tage ohne heute', () => {
  const { db } = bestand();
  assert.deepEqual(betreffs(wiedervorlagen.liste(db, { filter: 'bald', heute: HEUTE }).eintraege), ['morgen', 'in sieben Tagen']);
});

test('offen, erledigt und unbekannter Filter', () => {
  const { db } = bestand();
  assert.equal(wiedervorlagen.liste(db, { filter: 'offen', heute: HEUTE }).gesamt, 6);
  assert.deepEqual(betreffs(wiedervorlagen.liste(db, { filter: 'erledigt', heute: HEUTE }).eintraege), ['erledigt, war überfällig']);
  assert.equal(wiedervorlagen.liste(db, { filter: 'quatsch', heute: HEUTE }).gesamt, 3, 'unbekannter Filter zeigt die fälligen');
});

test('zaehler stimmen mit den Listen überein', () => {
  const { db } = bestand();
  assert.deepEqual(wiedervorlagen.zaehler(db, HEUTE), { ueberfaellig: 2, heute: 1, bald: 2, offen: 6, erledigt: 1, faellig: 3 });
  const leer = neueDatenbank();
  assert.deepEqual(wiedervorlagen.zaehler(leer, HEUTE), { ueberfaellig: 0, heute: 0, bald: 0, offen: 0, erledigt: 0, faellig: 0 });
});

test('erledigen nimmt die Wiedervorlage aus den fälligen, wieder öffnen bringt sie zurück', () => {
  const { db, ids } = bestand();
  assert.equal(wiedervorlagen.erledigen(db, ids.gestern, JETZT), true);
  assert.equal(wiedervorlagen.erledigen(db, ids.gestern, JETZT), false, 'zweimal erledigen ändert nichts');
  assert.equal(wiedervorlagen.finde(db, ids.gestern).erledigt_am, JETZT.toISOString());
  assert.equal(wiedervorlagen.zaehler(db, HEUTE).faellig, 2);
  assert.equal(wiedervorlagen.zaehler(db, HEUTE).erledigt, 2);

  assert.equal(wiedervorlagen.wiederOeffnen(db, ids.gestern, JETZT), true);
  assert.equal(wiedervorlagen.wiederOeffnen(db, ids.gestern, JETZT), false);
  assert.equal(wiedervorlagen.finde(db, ids.gestern).erledigt_am, null);
  assert.equal(wiedervorlagen.zaehler(db, HEUTE).faellig, 3);
  assert.equal(wiedervorlagen.erledigen(db, 999, JETZT), false);
});

test('verschieben: Überfälliges ab heute, Künftiges ab seinem Termin', () => {
  const { db, ids } = bestand();
  assert.equal(wiedervorlagen.verschieben(db, ids.vorFuenfTagen, 1, HEUTE), tag(1), 'überfällig + 1 Tag = morgen, nicht „vor vier Tagen“');
  assert.equal(wiedervorlagen.verschieben(db, ids.heute, 7, HEUTE), tag(7));
  assert.equal(wiedervorlagen.verschieben(db, ids.inAchtTagen, 7, HEUTE), tag(15));
  assert.equal(wiedervorlagen.finde(db, ids.vorFuenfTagen).faellig_am, tag(1));
  assert.deepEqual(betreffs(wiedervorlagen.liste(db, { filter: 'faellig', heute: HEUTE }).eintraege), ['gestern']);
  assert.equal(wiedervorlagen.verschieben(db, ids.erledigt, 1, HEUTE), null, 'Erledigtes wird nicht verschoben');
  assert.equal(wiedervorlagen.verschieben(db, 999, 1, HEUTE), null);
});

test('aktualisieren ändert Inhalt und Termin, nicht den Kunden', () => {
  const { db, kunde, ids } = bestand();
  const anderer = legeKundeAn(db, { firma: 'Anderer Kunde GmbH' });
  const werte = wiedervorlagen.pruefe(db, { kunde_id: anderer, betreff: 'Neuer Betreff', faellig_am: tag(30), notiz: 'Zeile 1\nZeile 2' }).werte;
  assert.equal(wiedervorlagen.aktualisieren(db, ids.heute, werte), true);
  const danach = wiedervorlagen.finde(db, ids.heute);
  assert.equal(danach.betreff, 'Neuer Betreff');
  assert.equal(danach.faellig_am, tag(30));
  assert.equal(danach.notiz, 'Zeile 1\nZeile 2');
  assert.equal(danach.kunde_id, kunde);
  assert.equal(wiedervorlagen.aktualisieren(db, 999, werte), false);
});

test('Listen liefern Kunde, Verkaufschance und Ansprechpartner mit', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db, { firma: 'Österle Feinblech KG' });
  const person = legeAnsprechpartnerAn(db, kunde, { vorname: 'René', nachname: 'Weiß' });
  const chance = legeChanceAn(db, kunde, { titel: 'Rahmenvertrag' });
  legeWiedervorlageAn(db, kunde, { verkaufschance_id: chance, ansprechpartner_id: person });
  const eintrag = wiedervorlagen.liste(db, { filter: 'faellig', heute: HEUTE }).eintraege[0];
  assert.equal(eintrag.firma, 'Österle Feinblech KG');
  assert.equal(eintrag.kundennummer, 'K-10001');
  assert.equal(eintrag.chance_titel, 'Rahmenvertrag');
  assert.equal(eintrag.ansprechpartner_name, 'René Weiß');
  assert.equal(wiedervorlagen.fuerKunde(db, kunde).length, 1);
  assert.equal(wiedervorlagen.fuerVerkaufschance(db, chance).length, 1);
  assert.equal(wiedervorlagen.fuerVerkaufschance(db, 999).length, 0);
});

test('wird die Verkaufschance gelöscht, bleibt die Wiedervorlage beim Kunden', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  const chance = legeChanceAn(db, kunde);
  const id = legeWiedervorlageAn(db, kunde, { verkaufschance_id: chance });
  require('../../src/domain/verkaufschancen').loeschen(db, chance);
  const danach = wiedervorlagen.finde(db, id);
  assert.equal(danach.verkaufschance_id, null);
  assert.equal(danach.chance_titel, null);
  assert.equal(danach.kunde_id, kunde);
});

test('auszug begrenzt die Anzahl, fuerKunde zeigt Offenes vor Erledigtem', () => {
  const { db, kunde } = bestand();
  assert.deepEqual(betreffs(wiedervorlagen.auszug(db, 'faellig', HEUTE, 2)), ['vor fünf Tagen', 'gestern']);
  const alle = wiedervorlagen.fuerKunde(db, kunde);
  assert.equal(alle.length, 7);
  assert.equal(alle[alle.length - 1].betreff, 'erledigt, war überfällig');
});

test('liste blättert in Seiten', () => {
  const db = neueDatenbank();
  const kunde = legeKundeAn(db);
  for (let i = 0; i < 30; i++) legeWiedervorlageAn(db, kunde, { betreff: `Nr. ${i}`, faellig_am: tag(-i) });
  const eins = wiedervorlagen.liste(db, { filter: 'faellig', heute: HEUTE, seite: 1 });
  assert.equal(eins.gesamt, 30);
  assert.equal(eins.seiten, 2);
  assert.equal(eins.eintraege.length, 25);
  assert.equal(eins.eintraege[0].betreff, 'Nr. 29', 'am längsten überfällig zuerst');
  assert.equal(wiedervorlagen.liste(db, { filter: 'faellig', heute: HEUTE, seite: 2 }).eintraege.length, 5);
});
