'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { starteApp, sichtbar } = require('./hilfe');
const ansprechpartner = require('../../src/domain/ansprechpartner');

async function mitKunden(t) {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Österle Feinblech KG', ort: 'Köln' });
  await app.sende('/kunden', { firma: 'Kupferhof Elektrotechnik e. K.', ort: 'Berlin' });
  return app;
}

test('Ansprechpartner anlegen: der erste wird Hauptkontakt und erscheint beim Kunden und in der Kundenliste', async (t) => {
  const app = await mitKunden(t);
  const formular = await app.hole('/kunden/1/ansprechpartner/neu');
  assert.match(sichtbar(formular.html), /Der erste Ansprechpartner eines Kunden wird automatisch Hauptkontakt\./);
  assert.match(formular.html, /name="ist_hauptkontakt" type="checkbox" value="1" checked/);

  const antwort = await app.sende('/kunden/1/ansprechpartner', {
    anrede: 'Herr', vorname: 'René', nachname: 'Weiß', funktion: 'Einkaufsleitung', telefon: '0221 4710 102',
    mobil: '0171 39200 11', email: 'rene.weiss@oesterle-feinblech.example',
  });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/kunden/1?ok=ansprechpartner-angelegt#ansprechpartner');
  const text = sichtbar((await app.hole('/kunden/1?ok=ansprechpartner-angelegt')).html);
  assert.match(text, /Der Ansprechpartner wurde angelegt\./);
  assert.match(text, /Ansprechpartner \(1\)/);
  assert.match(text, /Herr René Weiß Hauptkontakt Einkaufsleitung 0221 4710 102 0171 39200 11 rene\.weiss@oesterle-feinblech\.example/);
  assert.match(sichtbar((await app.hole('/kunden')).html), /Österle Feinblech KG Köln – René Weiß/);
});

test('Ansprechpartner anlegen: Nachname ist Pflicht, Kontaktdaten werden geprüft', async (t) => {
  const app = await mitKunden(t);
  const antwort = await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', email: 'kaputt', mobil: 'abc' });
  assert.equal(antwort.status, 422);
  const text = sichtbar(antwort.html);
  assert.ok(text.includes('Bitte das Feld „Nachname“ ausfüllen.'));
  assert.ok(text.includes('„E-Mail“: Bitte eine gültige E-Mail-Adresse angeben'));
  assert.ok(text.includes('„Mobil“: Bitte nur Ziffern'));
  assert.match(antwort.html, /name="vorname" type="text" value="René"/);
  assert.equal(ansprechpartner.fuerKunde(app.db, 1).length, 0);
  assert.equal((await app.sende('/kunden/999/ansprechpartner', { nachname: 'X' })).status, 404);
});

test('Hauptkontakt wechseln, bearbeiten und löschen', async (t) => {
  const app = await mitKunden(t);
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', nachname: 'Weiß' });
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'Aylin', nachname: 'Öztürk', ist_hauptkontakt: '1' });
  const haupt = () => ansprechpartner.fuerKunde(app.db, 1).filter((person) => person.ist_hauptkontakt).map((person) => person.nachname);
  assert.deepEqual(haupt(), ['Öztürk']);

  const formular = await app.hole('/ansprechpartner/1/bearbeiten');
  assert.match(formular.html, /name="nachname" type="text" value="Weiß"/);
  assert.doesNotMatch(formular.html, /name="ist_hauptkontakt" type="checkbox" value="1" checked/);

  const antwort = await app.sende('/ansprechpartner/1', { vorname: 'René', nachname: 'Weiß-Krämer', funktion: 'Einkauf', ist_hauptkontakt: '1' });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/kunden/1?ok=ansprechpartner-gespeichert#ansprechpartner');
  assert.deepEqual(haupt(), ['Weiß-Krämer']);
  assert.equal((await app.sende('/ansprechpartner/1', { nachname: '' })).status, 422);
  assert.equal(ansprechpartner.finde(app.db, 1).nachname, 'Weiß-Krämer');

  const rueckfrage = sichtbar((await app.hole('/ansprechpartner/2/loeschen')).html);
  assert.match(rueckfrage, /Ansprechpartner „Aylin Öztürk“ bei Österle Feinblech KG wirklich löschen\?/);
  const geloescht = await app.sende('/ansprechpartner/2/loeschen');
  assert.equal(geloescht.ziel, '/kunden/1?ok=ansprechpartner-geloescht#ansprechpartner');
  assert.equal(ansprechpartner.fuerKunde(app.db, 1).length, 1);
  assert.equal((await app.sende('/ansprechpartner/2/loeschen')).status, 404);
});

test('Liste aller Ansprechpartner mit Suche; Aufruf eines Ansprechpartners führt zum Kunden', async (t) => {
  const app = await mitKunden(t);
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', nachname: 'Weiß' });
  await app.sende('/kunden/2/ansprechpartner', { vorname: 'Małgorzata', nachname: 'Nowak', funktion: 'Inhaberin' });

  const namen = (html) => [...html.matchAll(/<tr>\s*<td><b>([^<]+)<\/b>/g)].map((treffer) => treffer[1]);
  assert.deepEqual(namen((await app.hole('/ansprechpartner')).html), ['Małgorzata Nowak', 'René Weiß']);
  assert.deepEqual(namen((await app.hole('/ansprechpartner?q=malgorzata')).html), ['Małgorzata Nowak']);
  assert.deepEqual(namen((await app.hole('/ansprechpartner?q=k%C3%B6ln')).html), ['René Weiß']);
  assert.deepEqual(namen((await app.hole('/ansprechpartner?q=inhaberin+berlin')).html), ['Małgorzata Nowak']);
  assert.match(sichtbar((await app.hole('/ansprechpartner?q=niemand')).html), /Kein Ansprechpartner gefunden für „niemand“\./);

  const weiter = await app.hole('/ansprechpartner/2');
  assert.equal(weiter.status, 303);
  assert.equal(weiter.ziel, '/kunden/2#ansprechpartner');
});

test('„Ansprechpartner anlegen“ ohne Kunde fragt erst nach dem Kunden', async (t) => {
  const app = await mitKunden(t);
  const auswahl = await app.hole('/ansprechpartner/neu');
  assert.match(sichtbar(auswahl.html), /Für welchen Kunden\?/);
  assert.match(auswahl.html, /<option value="2">Kupferhof Elektrotechnik e\. K\. \(K-10002, Berlin\)<\/option>/);
  const ohne = await app.hole('/ansprechpartner/neu?kunde=');
  assert.equal(ohne.status, 200);
  assert.match(sichtbar(ohne.html), /Bitte einen Kunden auswählen\./);
  const mit = await app.hole('/ansprechpartner/neu?kunde=2');
  assert.equal(mit.status, 303);
  assert.equal(mit.ziel, '/kunden/2/ansprechpartner/neu');
  assert.equal((await app.hole('/ansprechpartner/neu?kunde=999')).status, 404);
});

test('nach dem Bearbeiten aus der Liste geht es zurück in die Liste', async (t) => {
  const app = await mitKunden(t);
  await app.sende('/kunden/1/ansprechpartner', { nachname: 'Weiß' });
  const liste = await app.hole('/ansprechpartner?q=weiss');
  assert.match(liste.html, /href="\/ansprechpartner\/1\/bearbeiten\?zurueck=%2Fansprechpartner%3Fq%3Dweiss"/);
  const formular = await app.hole('/ansprechpartner/1/bearbeiten?zurueck=%2Fansprechpartner%3Fq%3Dweiss');
  assert.match(formular.html, /<input type="hidden" name="zurueck" value="\/ansprechpartner\?q=weiss">/);
  const antwort = await app.sende('/ansprechpartner/1', { nachname: 'Weiß', zurueck: '/ansprechpartner?q=weiss' });
  assert.equal(antwort.ziel, '/ansprechpartner?q=weiss&ok=ansprechpartner-gespeichert');
});

test('Hauptkontakt: nicht abwählbar; wird er gelöscht, rückt der nächste nach – auf Kundenseite und in der Kundenliste', async (t) => {
  const app = await mitKunden(t);
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', nachname: 'Weiß' });
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'Aylin', nachname: 'Öztürk' });
  const haupt = () => ansprechpartner.fuerKunde(app.db, 1).filter((person) => person.ist_hauptkontakt).map((person) => person.nachname);

  // Beim Hauptkontakt steht das Häkchen fest, und die Seite sagt, wie gewechselt wird.
  const formular = await app.hole('/ansprechpartner/1/bearbeiten');
  assert.match(formular.html, /name="ist_hauptkontakt" type="checkbox" value="1" checked disabled/);
  assert.match(sichtbar(formular.html), /Zum Wechseln bei einem anderen Ansprechpartner dieses Kunden „Hauptkontakt“ ankreuzen\./);
  const beimAnderen = (await app.hole('/ansprechpartner/2/bearbeiten')).html;
  assert.match(beimAnderen, /name="ist_hauptkontakt" type="checkbox" value="1" aria-describedby/, 'frei wählbar');

  // Ein gesperrtes Feld sendet der Browser nicht mit: Speichern ohne Häkchen lässt den Hauptkontakt bestehen.
  const antwort = await app.sende('/ansprechpartner/1', { vorname: 'René', nachname: 'Weiß', funktion: 'Einkauf' });
  assert.equal(antwort.status, 303);
  assert.deepEqual(haupt(), ['Weiß']);
  assert.match(sichtbar((await app.hole('/kunden/1')).html), /René Weiß Hauptkontakt Einkauf/);

  await app.sende('/ansprechpartner/1/loeschen');
  assert.deepEqual(haupt(), ['Öztürk']);
  const kundenseite = sichtbar((await app.hole('/kunden/1')).html);
  assert.match(kundenseite, /Ansprechpartner \(1\)/);
  assert.match(kundenseite, /Aylin Öztürk Hauptkontakt/);
  assert.match(sichtbar((await app.hole('/kunden')).html), /Österle Feinblech KG Köln – Aylin Öztürk/);

  // Der nächste neue Ansprechpartner löst den Hauptkontakt nicht ungefragt ab.
  await app.sende('/kunden/1/ansprechpartner', { nachname: 'Dritte' });
  assert.deepEqual(haupt(), ['Öztürk']);
});
