'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { starteApp, sichtbar, kennungAus } = require('./hilfe');
const kunden = require('../../src/domain/kunden');
const { JETZT } = require('../hilfe');

const OESTERLE = {
  firma: 'Österle Feinblech KG', status: 'aktiv', branche: 'Blechbearbeitung', strasse: 'Musterweg 12', plz: '50667',
  ort: 'Köln', land: 'Deutschland', telefon: '0221 4710 101', email: 'info@oesterle-feinblech.example',
  website: 'www.oesterle-feinblech.example', notizen: 'Stammkunde seit 2019.\nLieferung bevorzugt dienstags.',
};

test('Kunde anlegen: Umleitung zur Detailseite mit Rückmeldung und allen Angaben', async (t) => {
  const app = await starteApp(t);
  const antwort = await app.sende('/kunden', OESTERLE);
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/kunden/1?ok=kunde-angelegt');

  const detail = await app.hole(antwort.ziel);
  const text = sichtbar(detail.html);
  assert.match(text, /Der Kunde wurde angelegt\./);
  for (const erwartet of ['Österle Feinblech KG', 'K-10001', 'Musterweg 12', '50667 Köln', 'Deutschland', '0221 4710 101', 'info@oesterle-feinblech.example', 'www.oesterle-feinblech.example', 'Blechbearbeitung', 'Stammkunde seit 2019.', 'Aktiv']) {
    assert.ok(text.includes(erwartet), `Detailseite zeigt „${erwartet}“`);
  }
  assert.match(detail.html, /href="tel:02214710101"/);
  assert.match(detail.html, /href="mailto:info@oesterle-feinblech\.example"/);
  assert.match(detail.html, /href="https:\/\/www\.oesterle-feinblech\.example" target="_blank" rel="noopener noreferrer"/);
  assert.match(detail.html, /Stammkunde seit 2019\.\nLieferung bevorzugt dienstags\./, 'Zeilenumbruch der Notiz bleibt erhalten');

  const gespeichert = kunden.finde(app.db, 1);
  assert.equal(gespeichert.erstellt_am, JETZT.toISOString());
});

test('Kunde anlegen: fehlende und fehlerhafte Angaben werden gemeldet, nichts wird gespeichert', async (t) => {
  const app = await starteApp(t);
  const antwort = await app.sende('/kunden', {
    firma: '   ', ort: 'Köln', plz: '5066', land: 'Deutschland', telefon: 'bitte anrufen', email: 'keine-adresse', website: 'javascript:alert(1)',
  });
  assert.equal(antwort.status, 422);
  const text = sichtbar(antwort.html);
  assert.match(text, /Bitte die Eingaben prüfen/);
  for (const meldung of [
    'Bitte das Feld „Firma“ ausfüllen.',
    'Deutsche Postleitzahlen haben fünf Ziffern.',
    '„Telefon“: Bitte nur Ziffern, Leerzeichen und die Zeichen + - / ( ) verwenden.',
    '„E-Mail“: Bitte eine gültige E-Mail-Adresse angeben, z. B. name@firma.de.',
    '„Website“: Bitte eine gültige Internetadresse angeben, z. B. www.firma.de.',
  ]) {
    assert.ok(text.includes(meldung), meldung);
  }
  // Die Eingaben stehen wieder im Formular, die Fehler sind den Feldern zugeordnet.
  assert.match(antwort.html, /name="ort" type="text" value="Köln"/);
  assert.match(antwort.html, /name="telefon" type="tel" value="bitte anrufen"[^>]*aria-describedby="f-telefon-fehler" aria-invalid="true"/);
  assert.match(antwort.html, /<a href="#f-firma">Bitte das Feld „Firma“ ausfüllen\.<\/a>/);
  assert.equal(kunden.anzahl(app.db), 0);
});

test('Kunde anlegen: nur die Firma ist Pflicht', async (t) => {
  const app = await starteApp(t);
  const antwort = await app.sende('/kunden', { firma: 'Minimal GmbH' });
  assert.equal(antwort.status, 303);
  const kunde = kunden.finde(app.db, kennungAus(antwort.ziel));
  assert.equal(kunde.firma, 'Minimal GmbH');
  assert.equal(kunde.status, 'interessent');
  assert.equal((await app.hole(antwort.ziel)).status, 200);
});

test('mögliche Dublette: erst nachfragen, auf Wunsch trotzdem anlegen', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  const zweiter = await app.sende('/kunden', { ...OESTERLE, firma: 'österle feinblech kg', ort: 'KÖLN' });
  assert.equal(zweiter.status, 409);
  const text = sichtbar(zweiter.html);
  assert.match(text, /Diesen Kunden gibt es möglicherweise schon/);
  assert.match(text, /Österle Feinblech KG \(K-10001, Köln\)/);
  assert.match(zweiter.html, /<input type="hidden" name="trotzdem" value="1">/);
  assert.match(text, /Trotzdem anlegen/);
  assert.equal(kunden.anzahl(app.db), 1, 'noch nichts angelegt');

  const bestaetigt = await app.sende('/kunden', { ...OESTERLE, trotzdem: '1' });
  assert.equal(bestaetigt.status, 303);
  assert.equal(kunden.anzahl(app.db), 2);

  const andererOrt = await app.sende('/kunden', { ...OESTERLE, ort: 'Bonn', plz: '53111' });
  assert.equal(andererOrt.status, 303, 'gleicher Name in anderem Ort ist keine Dublette');
});

test('Kunde bearbeiten: Formular ist vorbelegt, Änderungen werden gespeichert', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  const formular = await app.hole('/kunden/1/bearbeiten');
  assert.match(formular.html, /name="firma" type="text" value="Österle Feinblech KG"/);
  assert.match(formular.html, /<option value="aktiv" selected>Aktiv<\/option>/);
  assert.match(formular.html, /name="website" type="text" value="https:\/\/www\.oesterle-feinblech\.example"/);
  assert.match(formular.html, />Stammkunde seit 2019\.\nLieferung bevorzugt dienstags\.<\/textarea>/);

  app.zeit.jetzt = new Date(JETZT.getTime() + 3_600_000);
  const antwort = await app.sende('/kunden/1', { ...OESTERLE, firma: 'Österle Feinblech GmbH & Co. KG', status: 'inaktiv', telefon: '0221 4710 199', notizen: '' });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/kunden/1?ok=kunde-gespeichert');
  const text = sichtbar((await app.hole(antwort.ziel)).html);
  assert.match(text, /Die Änderungen am Kunden wurden gespeichert\./);
  assert.match(text, /Österle Feinblech GmbH & Co\. KG/);
  assert.match(text, /0221 4710 199/);
  assert.match(text, /Inaktiv/);
  assert.doesNotMatch(text, /Stammkunde seit 2019/);

  const kunde = kunden.finde(app.db, 1);
  assert.equal(kunde.kundennummer, 'K-10001');
  assert.equal(kunde.erstellt_am, JETZT.toISOString());
  assert.equal(kunde.geaendert_am, app.zeit.jetzt.toISOString());
});

test('Kunde bearbeiten: bei Fehlern bleibt der gespeicherte Stand unverändert', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  const antwort = await app.sende('/kunden/1', { ...OESTERLE, firma: '', email: 'kaputt' });
  assert.equal(antwort.status, 422);
  assert.match(antwort.html, /action="\/kunden\/1"/, 'das Formular zeigt weiter auf denselben Kunden');
  assert.equal(kunden.finde(app.db, 1).firma, 'Österle Feinblech KG');
  assert.equal(kunden.finde(app.db, 1).email, 'info@oesterle-feinblech.example');
  assert.equal((await app.sende('/kunden/999', OESTERLE)).status, 404);
});

test('Kunden suchen: Treffer, Trefferzeile, Filter und leeres Ergebnis', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  await app.sende('/kunden', { firma: 'Brückner & Söhne Stahlbau GmbH', ort: 'Hamburg', status: 'aktiv' });
  await app.sende('/kunden', { firma: 'Kupferhof Elektrotechnik e. K.', ort: 'Berlin', status: 'interessent' });

  const zeilen = (html) => [...html.matchAll(/<td><a href="\/kunden\/\d+"><b>([^<]+)<\/b>/g)].map((treffer) => sichtbar(treffer[1]));

  const alle = await app.hole('/kunden');
  assert.deepEqual(zeilen(alle.html), ['Brückner & Söhne Stahlbau GmbH', 'Kupferhof Elektrotechnik e. K.', 'Österle Feinblech KG']);
  assert.match(sichtbar(alle.html), /3 Kunden/);

  for (const q of ['österle', 'OSTERLE', 'oesterle', 'K-10001', 'k10001', 'köln', '0221']) {
    const antwort = await app.hole(`/kunden?q=${encodeURIComponent(q)}`);
    assert.deepEqual(zeilen(antwort.html), ['Österle Feinblech KG'], q);
    assert.ok(sichtbar(antwort.html).includes(`1 Treffer für „${q}“`), q);
    assert.ok(antwort.html.includes(`name="q" type="search" value="${q}"`), 'die Suche bleibt im Feld stehen');
  }

  assert.deepEqual(zeilen((await app.hole('/kunden?status=aktiv')).html), ['Brückner & Söhne Stahlbau GmbH', 'Österle Feinblech KG']);
  assert.deepEqual(zeilen((await app.hole('/kunden?q=e&status=interessent')).html), ['Kupferhof Elektrotechnik e. K.']);
  assert.deepEqual(zeilen((await app.hole('/kunden?sortierung=nummer')).html)[0], 'Österle Feinblech KG');
  assert.deepEqual(zeilen((await app.hole('/kunden?sortierung=quatsch&status=quatsch')).html).length, 3, 'unbekannte Filterwerte werden übergangen');

  const nichts = await app.hole('/kunden?q=gibt-es-nicht');
  assert.deepEqual(zeilen(nichts.html), []);
  assert.match(sichtbar(nichts.html), /Kein Kunde gefunden für „gibt-es-nicht“\./);
  assert.match(nichts.html, /href="\/kunden">Zurücksetzen/);
});

test('Kunden suchen: Sonderzeichen in der Suche sind harmlos', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  for (const q of ["'; DROP TABLE kunden; --", '%', '_', '"><script>alert(1)</script>', '\\', '\u0000', 'a'.repeat(1000)]) {
    const antwort = await app.hole(`/kunden?q=${encodeURIComponent(q)}`);
    assert.equal(antwort.status, 200, q);
    assert.doesNotMatch(antwort.html, /<script>alert/);
  }
  assert.equal(kunden.anzahl(app.db), 1);
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('Kundenliste blättert und behält dabei Suche und Filter', async (t) => {
  const app = await starteApp(t);
  for (let i = 1; i <= 27; i++) kunden.anlegen(app.db, kunden.pruefe({ firma: `Blech ${String(i).padStart(2, '0')} GmbH`, status: 'aktiv' }).werte, JETZT);
  kunden.anlegen(app.db, kunden.pruefe({ firma: 'Anders AG' }).werte, JETZT);

  const eins = await app.hole('/kunden?q=blech&status=aktiv');
  assert.match(sichtbar(eins.html), /27 Treffer für „blech“, Status Aktiv/);
  assert.match(sichtbar(eins.html), /Seite 1 von 2/);
  assert.match(eins.html, /href="\/kunden\?q=blech&amp;status=aktiv&amp;seite=2" rel="next"/);
  const zwei = await app.hole('/kunden?q=blech&status=aktiv&seite=2');
  assert.match(sichtbar(zwei.html), /Seite 2 von 2/);
  assert.match(zwei.html, /Blech 27 GmbH/);
  assert.doesNotMatch(zwei.html, /Blech 01 GmbH/);
  assert.match(zwei.html, /href="\/kunden\?q=blech&amp;status=aktiv" rel="prev"/);
  assert.match(sichtbar((await app.hole('/kunden?seite=99')).html), /Seite 2 von 2/);
});

test('Eingaben mit Markup erscheinen als Text, nicht als Markup', async (t) => {
  const app = await starteApp(t);
  const boese = '<img src=x onerror=alert(1)>"\'&';
  const antwort = await app.sende('/kunden', { firma: boese, ort: '<b>Ort</b>', notizen: '</textarea><script>alert(2)</script>', branche: boese });
  assert.equal(antwort.status, 303);
  for (const pfad of ['/kunden/1', '/kunden', '/kunden/1/bearbeiten', '/kunden/1/loeschen', '/', '/kunden?q=%3Cimg']) {
    const { html } = await app.hole(pfad);
    assert.doesNotMatch(html, /<img src=x/, pfad);
    assert.doesNotMatch(html, /<script>alert/, pfad);
    assert.doesNotMatch(html, /<b>Ort<\/b>/, pfad);
  }
  const detail = await app.hole('/kunden/1');
  assert.ok(detail.html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'));
  assert.ok(sichtbar(detail.html).includes(boese), 'der Text selbst bleibt vollständig lesbar');
  assert.equal(kunden.finde(app.db, 1).firma, boese, 'gespeichert wird unverändert');
});

test('Kunde löschen: Rückfrage nennt, was mit verschwindet; danach ist alles weg', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', OESTERLE);
  await app.sende('/kunden', { firma: 'Bleibt GmbH' });
  await app.sende('/kunden/1/ansprechpartner', { nachname: 'Weiß', vorname: 'René' });
  await app.sende('/kunden/1/ansprechpartner', { nachname: 'Öztürk' });
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Rahmenvertrag', wert: '1.000,00' });
  await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: 'Nachfassen', faellig_am: '2027-01-15' });
  await app.sende('/wiedervorlagen', { kunde_id: '2', betreff: 'Bleibt', faellig_am: '2027-01-15' });

  const rueckfrage = await app.hole('/kunden/1/loeschen');
  const text = sichtbar(rueckfrage.html);
  assert.match(text, /Kunde „Österle Feinblech KG“ \(K-10001\) wirklich löschen\?/);
  assert.match(text, /Mit dem Kunden werden auch gelöscht: 2 Ansprechpartner, 1 Verkaufschance, 1 Wiedervorlage\./);
  assert.match(text, /Das Löschen lässt sich nicht rückgängig machen\./);
  assert.equal(kunden.anzahl(app.db), 2, 'die Rückfrage selbst löscht nichts');

  const antwort = await app.sende('/kunden/1/loeschen');
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/kunden?ok=kunde-geloescht');
  assert.equal((await app.hole('/kunden/1')).status, 404);
  assert.equal((await app.hole('/verkaufschancen/1')).status, 404);
  assert.equal((await app.hole('/wiedervorlagen/1/bearbeiten')).status, 404);
  assert.equal((await app.hole('/ansprechpartner/1/bearbeiten')).status, 404);
  assert.equal((await app.hole('/kunden/2')).status, 200);
  assert.equal((await app.hole('/wiedervorlagen/2/bearbeiten')).status, 200);
  assert.equal((await app.sende('/kunden/1/loeschen')).status, 404, 'ein zweiter Klick findet nichts mehr');

  const ohne = sichtbar((await app.hole('/kunden/2/loeschen')).html);
  assert.match(ohne, /Mit dem Kunden werden auch gelöscht: 1 Wiedervorlage\./);
});

test('Kopfsuche führt in die Kundenliste', async (t) => {
  const app = await starteApp(t);
  const { html } = await app.hole('/');
  assert.match(html, /<form class="kopf-suche" action="\/kunden" method="get" role="search">/);
  assert.match(html, /<input id="kopf-q" name="q" type="search"/);
});

test('Telefonnummern sind wählbar verlinkt – bei „+49 (0) …“ ohne die eingeklammerte 0', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'A GmbH', telefon: '+49 (0) 221 4710-101' });
  await app.sende('/kunden', { firma: 'B GmbH', telefon: '(0221) 4710 102' });
  await app.sende('/kunden', { firma: 'C GmbH', telefon: '0049 221 4710 103' });
  assert.match((await app.hole('/kunden/1')).html, /<a href="tel:\+492214710101">\+49 \(0\) 221 4710-101<\/a>/);
  assert.match((await app.hole('/kunden/2')).html, /<a href="tel:02214710102">\(0221\) 4710 102<\/a>/);
  assert.match((await app.hole('/kunden/3')).html, /<a href="tel:00492214710103">0049 221 4710 103<\/a>/);
  // Gefunden werden alle drei in jeder Schreibweise.
  for (const [q, firma] of [['0221 4710101', 'A GmbH'], ['+49 221 4710 102', 'B GmbH'], ['02214710103', 'C GmbH']]) {
    const text = sichtbar((await app.hole(`/kunden?q=${encodeURIComponent(q)}`)).html);
    assert.ok(text.includes(`1 Treffer für „${q}“`), q);
    assert.ok(text.includes(firma), q);
  }
});

test('Kunde anlegen: ein Name nur aus unsichtbaren Zeichen ist kein Name', async (t) => {
  const app = await starteApp(t);
  for (const firma of ['\u200b', '\u00ad\u2060', '\u3164', '\u2800', '\u200e\u202e']) {
    const antwort = await app.sende('/kunden', { firma });
    assert.equal(antwort.status, 422, `U+${firma.codePointAt(0).toString(16)}`);
    assert.ok(sichtbar(antwort.html).includes('Bitte das Feld „Firma“ ausfüllen.'));
  }
  assert.equal(kunden.anzahl(app.db), 0);
  // Aus kopiertem Text verschwinden die unsichtbaren Zeichen, der Kunde ist danach normal auffindbar.
  await app.sende('/kunden', { firma: 'Stahl\u00adbau Nord\u200b GmbH' });
  assert.equal(kunden.finde(app.db, 1).firma, 'Stahlbau Nord GmbH');
  assert.match(sichtbar((await app.hole('/kunden?q=stahlbau+nord')).html), /1 Treffer für „stahlbau nord“.*Stahlbau Nord GmbH/);
});

test('Website: Adresse mit Port wird angenommen, eine E-Mail-Adresse nicht', async (t) => {
  const app = await starteApp(t);
  const mitPort = await app.sende('/kunden', { firma: 'Port GmbH', website: 'www.port-gmbh.example:8443/shop' });
  assert.equal(mitPort.status, 303);
  assert.match((await app.hole('/kunden/1')).html, /<a href="https:\/\/www\.port-gmbh\.example:8443\/shop"/);
  const mail = await app.sende('/kunden', { firma: 'Mail GmbH', website: 'info@mail-gmbh.example' });
  assert.equal(mail.status, 422);
  assert.ok(sichtbar(mail.html).includes('„Website“: Bitte eine gültige Internetadresse angeben'));
  assert.match(mail.html, /name="website"[^>]* value="info@mail-gmbh\.example"/, 'die Eingabe bleibt zum Korrigieren stehen');
});

test('Postleitzahl: ausländische Schreibweisen mit Buchstaben lassen sich eingeben und speichern', async (t) => {
  const app = await starteApp(t);
  const formular = (await app.hole('/kunden/neu')).html;
  const plzFeld = formular.match(/<input[^>]*name="plz"[^>]*>/)[0];
  assert.doesNotMatch(plzFeld, /inputmode|pattern/, 'keine Zifferntastatur auf dem Smartphone, kein Muster nur für Ziffern');
  const antwort = await app.sende('/kunden', { firma: 'Tulpenstaal B.V.', plz: '1017 AB', ort: 'Amsterdam', land: 'Niederlande' });
  assert.equal(antwort.status, 303);
  assert.match(sichtbar((await app.hole('/kunden/1')).html), /1017 AB Amsterdam/);
  const deutsch = await app.sende('/kunden', { firma: 'Inland GmbH', plz: '1017 AB', ort: 'Köln', land: 'Deutschland' });
  assert.equal(deutsch.status, 422, 'für Deutschland bleibt es bei fünf Ziffern');
});
