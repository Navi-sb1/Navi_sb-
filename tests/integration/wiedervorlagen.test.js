'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { starteApp, sichtbar } = require('./hilfe');
const wiedervorlagen = require('../../src/domain/wiedervorlagen');
const fmt = require('../../src/format');
const { JETZT, HEUTE } = require('../hilfe');

const tag = (versatz) => fmt.addiereTage(HEUTE, versatz);

/** Zwei Kunden und Wiedervorlagen rund um „heute“ (15.01.2027). */
async function mitWiedervorlagen(t) {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Österle Feinblech KG', ort: 'Köln' });
  await app.sende('/kunden', { firma: 'Kupferhof Elektrotechnik e. K.', ort: 'Berlin' });
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', nachname: 'Weiß' });
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Rahmenvertrag Feinblech 2027', ansprechpartner_id: '1' });
  const eintraege = [
    ['Muster zurückfordern', -5, '1'], ['Angebot nachfassen', -1, '1'], ['Rückruf Einkauf', 0, '2'], ['Termin bestätigen', 1, '1'],
    ['Preisliste senden', 7, '2'], ['Jahresgespräch planen', 8, '1'],
  ];
  for (const [betreff, versatz, kunde] of eintraege) {
    const antwort = await app.sende('/wiedervorlagen', { kunde_id: kunde, betreff, faellig_am: tag(versatz) });
    assert.equal(antwort.status, 303, betreff);
  }
  return app;
}

/** Betreff und Fristtext der Tabellenzeilen, in der Reihenfolge der Seite. */
function zeilen(html) {
  return [...html.matchAll(/<tr role="row"(?: class="([^"]*)")?>\s*<td role="cell" class="spalte-termin">\s*<span class="termin">([^<]+)<\/span>\s*<span class="frist">([^<]+)<\/span>\s*<\/td>\s*<td role="cell" class="spalte-betreff"><b>([^<]+)<\/b>/g)].map(
    (treffer) => ({ klasse: treffer[1] ?? '', termin: treffer[2], frist: treffer[3], betreff: treffer[4] }),
  );
}

const reiter = (html) =>
  Object.fromEntries([...html.matchAll(/>([^<>]+) <span class="anzahl">(\d+)<\/span><\/a>/g)].map((treffer) => [treffer[1].trim(), Number(treffer[2])]));

test('fällige Wiedervorlagen: überfällige zuerst, dann die von heute – Künftiges fehlt', async (t) => {
  const app = await mitWiedervorlagen(t);
  const seite = await app.hole('/wiedervorlagen');
  assert.deepEqual(zeilen(seite.html), [
    { klasse: 'zeile-ueberfaellig', termin: '10.01.2027', frist: 'überfällig seit 5 Tagen', betreff: 'Muster zurückfordern' },
    { klasse: 'zeile-ueberfaellig', termin: '14.01.2027', frist: 'überfällig seit gestern', betreff: 'Angebot nachfassen' },
    { klasse: 'zeile-heute', termin: '15.01.2027', frist: 'heute fällig', betreff: 'Rückruf Einkauf' },
  ]);
  assert.match(sichtbar(seite.html), /3 fällige Wiedervorlagen, davon 2 überfällig\./);
  assert.deepEqual(reiter(seite.html), { Fällig: 3, 'Nächste 7 Tage': 2, 'Alle offenen': 6, Erledigt: 0 });
  assert.match(seite.html, /<a href="\/wiedervorlagen" aria-current="true">Fällig /);
});

test('die Zahl der fälligen Wiedervorlagen steht auf jeder Seite in der Navigation', async (t) => {
  const app = await mitWiedervorlagen(t);
  for (const pfad of ['/', '/kunden', '/verkaufschancen', '/kunden/1', '/gibt-es-nicht']) {
    const { html } = await app.hole(pfad);
    assert.match(html, /Wiedervorlagen <span class="zaehler">3<span class="unsichtbar"> fällig<\/span><\/span><\/a>/, pfad);
  }
});

test('Übersicht: Kennzahl und Liste der fälligen Wiedervorlagen, dazu die Vorschau auf 7 Tage', async (t) => {
  const app = await mitWiedervorlagen(t);
  const seite = await app.hole('/');
  const text = sichtbar(seite.html);
  assert.match(text, /Fällige Wiedervorlagen 3 2 überfällig · 1 heute/);
  assert.match(text, /Fällige Wiedervorlagen \(3\)/);
  assert.deepEqual(zeilen(seite.html).map((zeile) => zeile.betreff), ['Muster zurückfordern', 'Angebot nachfassen', 'Rückruf Einkauf']);
  assert.match(text, /Nächste 7 Tage.*Termin bestätigen.*Preisliste senden/);
  assert.doesNotMatch(text, /Jahresgespräch planen/, 'was später als in 7 Tagen fällig ist, steht nicht auf der Übersicht');
  assert.match(seite.html, /<input type="hidden" name="zurueck" value="\/#faellig">/);
});

test('Filter: nächste 7 Tage, alle offenen, erledigte', async (t) => {
  const app = await mitWiedervorlagen(t);
  const bald = await app.hole('/wiedervorlagen?filter=bald');
  assert.deepEqual(zeilen(bald.html), [
    { klasse: '', termin: '16.01.2027', frist: 'morgen fällig', betreff: 'Termin bestätigen' },
    { klasse: '', termin: '22.01.2027', frist: 'in 7 Tagen fällig', betreff: 'Preisliste senden' },
  ]);
  const offen = await app.hole('/wiedervorlagen?filter=offen');
  assert.deepEqual(zeilen(offen.html).map((zeile) => zeile.betreff), [
    'Muster zurückfordern', 'Angebot nachfassen', 'Rückruf Einkauf', 'Termin bestätigen', 'Preisliste senden', 'Jahresgespräch planen',
  ]);
  const erledigt = await app.hole('/wiedervorlagen?filter=erledigt');
  assert.deepEqual(zeilen(erledigt.html), []);
  assert.match(sichtbar(erledigt.html), /Noch keine erledigten Wiedervorlagen\./);
  const unbekannt = await app.hole('/wiedervorlagen?filter=quatsch');
  assert.equal(zeilen(unbekannt.html).length, 3, 'unbekannter Filter zeigt die fälligen');
});

test('am nächsten Tag wird fällig, was gestern noch „morgen“ war', async (t) => {
  const app = await mitWiedervorlagen(t);
  app.zeit.jetzt = new Date(2027, 0, 16, 0, 0, 5);
  const seite = await app.hole('/wiedervorlagen');
  assert.deepEqual(zeilen(seite.html).map((zeile) => [zeile.betreff, zeile.frist]), [
    ['Muster zurückfordern', 'überfällig seit 6 Tagen'],
    ['Angebot nachfassen', 'überfällig seit 2 Tagen'],
    ['Rückruf Einkauf', 'überfällig seit gestern'],
    ['Termin bestätigen', 'heute fällig'],
  ]);
  app.zeit.jetzt = new Date(2027, 0, 15, 23, 59, 59);
  assert.equal(zeilen((await app.hole('/wiedervorlagen')).html).length, 3, 'eine Sekunde vor Mitternacht gilt noch der alte Tag');
});

test('erledigen und wieder öffnen', async (t) => {
  const app = await mitWiedervorlagen(t);
  const antwort = await app.sende('/wiedervorlagen/2/erledigen', { zurueck: '/wiedervorlagen' });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/wiedervorlagen?ok=wv-erledigt');
  const danach = await app.hole(antwort.ziel);
  assert.match(sichtbar(danach.html), /Die Wiedervorlage wurde als erledigt markiert\./);
  assert.deepEqual(zeilen(danach.html).map((zeile) => zeile.betreff), ['Muster zurückfordern', 'Rückruf Einkauf']);
  assert.match(danach.html, /<span class="zaehler">2<span/);

  const erledigt = await app.hole('/wiedervorlagen?filter=erledigt');
  assert.deepEqual(zeilen(erledigt.html), [
    { klasse: 'zeile-erledigt', termin: '14.01.2027', frist: 'erledigt am 15.01.2027, 10:00', betreff: 'Angebot nachfassen' },
  ]);
  assert.match(erledigt.html, /action="\/wiedervorlagen\/2\/oeffnen"/);
  assert.doesNotMatch(erledigt.html, /action="\/wiedervorlagen\/2\/erledigen"/);

  const geoeffnet = await app.sende('/wiedervorlagen/2/oeffnen', { zurueck: '/wiedervorlagen?filter=erledigt' });
  assert.equal(geoeffnet.ziel, '/wiedervorlagen?filter=erledigt&ok=wv-geoeffnet');
  assert.equal(zeilen((await app.hole('/wiedervorlagen')).html).length, 3);
  assert.equal((await app.sende('/wiedervorlagen/999/erledigen')).status, 404);
});

test('ein doppelter Klick auf „Erledigt“ schadet nicht', async (t) => {
  const app = await mitWiedervorlagen(t);
  await app.sende('/wiedervorlagen/1/erledigen');
  const zweiter = await app.sende('/wiedervorlagen/1/erledigen');
  assert.equal(zweiter.status, 303);
  assert.equal(wiedervorlagen.finde(app.db, 1).erledigt_am, JETZT.toISOString());
});

test('verschieben: +1 Tag und +1 Woche rechnen ab heute, wenn die Wiedervorlage überfällig ist', async (t) => {
  const app = await mitWiedervorlagen(t);
  const antwort = await app.sende('/wiedervorlagen/1/verschieben', { tage: '1', zurueck: '/#faellig' });
  assert.equal(antwort.ziel, '/?ok=wv-verschoben#faellig');
  assert.equal(wiedervorlagen.finde(app.db, 1).faellig_am, tag(1));
  await app.sende('/wiedervorlagen/3/verschieben', { tage: '7' });
  assert.equal(wiedervorlagen.finde(app.db, 3).faellig_am, tag(7));
  await app.sende('/wiedervorlagen/6/verschieben', { tage: '7' });
  assert.equal(wiedervorlagen.finde(app.db, 6).faellig_am, tag(15), 'Künftiges rechnet ab seinem Termin');
  assert.deepEqual(zeilen((await app.hole('/wiedervorlagen')).html).map((zeile) => zeile.betreff), ['Angebot nachfassen']);
  assert.match(sichtbar((await app.hole('/?ok=wv-verschoben')).html), /Die Wiedervorlage wurde verschoben\./);
});

test('verschieben: nur 1 bis 365 Tage, Erledigtes gar nicht', async (t) => {
  const app = await mitWiedervorlagen(t);
  for (const tage of ['0', '-1', '366', 'abc', '', '1.5']) {
    const antwort = await app.sende('/wiedervorlagen/1/verschieben', { tage });
    assert.equal(antwort.status, 400, JSON.stringify(tage));
    assert.match(sichtbar(antwort.html), /Verschoben werden kann um 1 bis 365 Tage\./);
  }
  assert.equal(wiedervorlagen.finde(app.db, 1).faellig_am, tag(-5));
  await app.sende('/wiedervorlagen/1/erledigen');
  const erledigt = await app.sende('/wiedervorlagen/1/verschieben', { tage: '1' });
  assert.equal(erledigt.status, 409);
  assert.match(sichtbar(erledigt.html), /bereits erledigt und kann nicht mehr verschoben werden/);
  assert.equal(wiedervorlagen.finde(app.db, 1).faellig_am, tag(-5));
});

test('Wiedervorlage anlegen: Formular schlägt „in einer Woche“ vor und prüft die Eingaben', async (t) => {
  const app = await mitWiedervorlagen(t);
  const formular = await app.hole('/wiedervorlagen/neu?kunde=1');
  assert.match(formular.html, /name="faellig_am" type="date" value="2027-01-22"/);
  assert.match(formular.html, /<option value="1">Rahmenvertrag Feinblech 2027 \(Neu\)<\/option>/);
  assert.match(formular.html, /<option value="1">René Weiß<\/option>/);

  const leer = await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: '', faellig_am: '' });
  assert.equal(leer.status, 422);
  const text = sichtbar(leer.html);
  assert.ok(text.includes('Bitte das Feld „Betreff“ ausfüllen.'));
  assert.ok(text.includes('Bitte das Feld „Fällig am“ ausfüllen.'));
  const falsch = await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: 'x', faellig_am: '2027-02-30' });
  assert.equal(falsch.status, 422);
  assert.ok(sichtbar(falsch.html).includes('„Fällig am“: Bitte ein gültiges Datum angeben'));
  const ohneKunde = await app.sende('/wiedervorlagen', { betreff: 'x', faellig_am: HEUTE });
  assert.equal(ohneKunde.status, 400);
  const fremdeChance = await app.sende('/wiedervorlagen', { kunde_id: '2', betreff: 'x', faellig_am: HEUTE, verkaufschance_id: '1' });
  assert.equal(fremdeChance.status, 422);
  assert.ok(sichtbar(fremdeChance.html).includes('gehört nicht zu diesem Kunden'));
  assert.equal(wiedervorlagen.zaehler(app.db, HEUTE).offen, 6, 'nichts davon wurde gespeichert');
});

test('Wiedervorlage aus einer Verkaufschance: Bezug ist vorbelegt, danach geht es zurück zur Verkaufschance', async (t) => {
  const app = await mitWiedervorlagen(t);
  const detail = await app.hole('/verkaufschancen/1');
  assert.match(detail.html, /href="\/wiedervorlagen\/neu\?kunde=1&amp;chance=1&amp;zurueck=%2Fverkaufschancen%2F1%23wiedervorlagen"/);
  const formular = await app.hole('/wiedervorlagen/neu?kunde=1&chance=1&zurueck=%2Fverkaufschancen%2F1%23wiedervorlagen');
  assert.match(formular.html, /<option value="1" selected>Rahmenvertrag Feinblech 2027 \(Neu\)<\/option>/);
  assert.match(formular.html, /<option value="1" selected>René Weiß<\/option>/);
  assert.match(formular.html, /<input type="hidden" name="zurueck" value="\/verkaufschancen\/1#wiedervorlagen">/);

  const antwort = await app.sende('/wiedervorlagen', {
    kunde_id: '1', betreff: 'Angebot besprechen', faellig_am: HEUTE, verkaufschance_id: '1', ansprechpartner_id: '1',
    notiz: 'Liefertermin klären', zurueck: '/verkaufschancen/1#wiedervorlagen',
  });
  assert.equal(antwort.ziel, '/verkaufschancen/1?ok=wv-angelegt#wiedervorlagen');
  const danach = sichtbar((await app.hole('/verkaufschancen/1?ok=wv-angelegt')).html);
  assert.match(danach, /Die Wiedervorlage wurde angelegt\./);
  assert.match(danach, /Wiedervorlagen \(1 offen\).*15\.01\.2027 heute fällig Angebot besprechen Liefertermin klären René Weiß/);
  // Die Chance eines anderen Kunden wird nicht vorbelegt.
  const fremd = await app.hole('/wiedervorlagen/neu?kunde=2&chance=1');
  assert.doesNotMatch(fremd.html, /Rahmenvertrag Feinblech/);
});

test('Wiedervorlage bearbeiten: vorbelegt, Termin ändern, Kunde bleibt', async (t) => {
  const app = await mitWiedervorlagen(t);
  const weiter = await app.hole('/wiedervorlagen/1');
  assert.equal(weiter.ziel, '/wiedervorlagen/1/bearbeiten');
  const formular = await app.hole('/wiedervorlagen/1/bearbeiten?zurueck=%2Fwiedervorlagen');
  assert.match(formular.html, /name="betreff" type="text" value="Muster zurückfordern"/);
  assert.match(formular.html, /name="faellig_am" type="date" value="2027-01-10"/);
  assert.match(formular.html, /<input type="hidden" name="zurueck" value="\/wiedervorlagen">/);

  const antwort = await app.sende('/wiedervorlagen/1', {
    kunde_id: '2', betreff: 'Muster zurückfordern (2. Versuch)', faellig_am: '2027-01-20', zurueck: '/wiedervorlagen',
  });
  assert.equal(antwort.ziel, '/wiedervorlagen?ok=wv-gespeichert');
  const danach = wiedervorlagen.finde(app.db, 1);
  assert.equal(danach.betreff, 'Muster zurückfordern (2. Versuch)');
  assert.equal(danach.faellig_am, '2027-01-20');
  assert.equal(danach.kunde_id, 1);
  assert.equal(zeilen((await app.hole('/wiedervorlagen')).html).length, 2, 'nicht mehr fällig');
  assert.equal((await app.sende('/wiedervorlagen/1', { betreff: '', faellig_am: '2027-01-20' })).status, 422);
  assert.equal(wiedervorlagen.finde(app.db, 1).betreff, 'Muster zurückfordern (2. Versuch)');
});

test('Wiedervorlage löschen', async (t) => {
  const app = await mitWiedervorlagen(t);
  const rueckfrage = sichtbar((await app.hole('/wiedervorlagen/3/loeschen')).html);
  assert.match(rueckfrage, /Wiedervorlage „Rückruf Einkauf“ \(fällig am 15\.01\.2027\) wirklich löschen\?/);
  const antwort = await app.sende('/wiedervorlagen/3/loeschen');
  assert.equal(antwort.ziel, '/kunden/2?ok=wv-geloescht#wiedervorlagen');
  assert.equal(wiedervorlagen.finde(app.db, 3), undefined);
  assert.equal((await app.sende('/wiedervorlagen/3/loeschen')).status, 404);
  assert.equal(zeilen((await app.hole('/wiedervorlagen')).html).length, 2);
});

test('beim Kunden: offene Wiedervorlagen oben, erledigte zum Aufklappen', async (t) => {
  const app = await mitWiedervorlagen(t);
  await app.sende('/wiedervorlagen/1/erledigen', { zurueck: '/kunden/1#wiedervorlagen' });
  const seite = await app.hole('/kunden/1');
  const text = sichtbar(seite.html);
  assert.match(text, /Wiedervorlagen \(3 offen\)/);
  assert.match(seite.html, /<details class="aufklappbar">\s*<summary>1 erledigte Wiedervorlage anzeigen<\/summary>/);
  assert.deepEqual(zeilen(seite.html).map((zeile) => zeile.betreff), ['Angebot nachfassen', 'Termin bestätigen', 'Jahresgespräch planen', 'Muster zurückfordern']);
});

test('lange Listen blättern, Aktionen führen auf dieselbe Seite zurück', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Viel zu tun GmbH' });
  for (let i = 0; i < 27; i++) {
    wiedervorlagen.anlegen(app.db, wiedervorlagen.pruefe(app.db, { kunde_id: 1, betreff: `Nr. ${i}`, faellig_am: tag(-i) }).werte, JETZT);
  }
  const eins = await app.hole('/wiedervorlagen');
  assert.equal(zeilen(eins.html).length, 25);
  assert.match(sichtbar(eins.html), /Seite 1 von 2/);
  const zwei = await app.hole('/wiedervorlagen?seite=2');
  assert.equal(zeilen(zwei.html).length, 2);
  assert.match(zwei.html, /<input type="hidden" name="zurueck" value="\/wiedervorlagen\?seite=2">/);
  // Die Übersicht zeigt höchstens zehn und verweist auf den Rest.
  const uebersicht = await app.hole('/');
  assert.equal(zeilen(uebersicht.html).length, 10);
  assert.match(uebersicht.html, /href="\/wiedervorlagen">Alle 27 anzeigen<\/a>/);
});
