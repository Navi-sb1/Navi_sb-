'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { starteApp, sichtbar } = require('./hilfe');
const verkaufschancen = require('../../src/domain/verkaufschancen');
const { STATUS_IDS, UEBERGAENGE, uebergangErlaubt } = require('../../src/domain/status');
const { JETZT } = require('../hilfe');

async function mitChance(t) {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Österle Feinblech KG', ort: 'Köln' });
  await app.sende('/kunden/1/ansprechpartner', { vorname: 'René', nachname: 'Weiß' });
  const antwort = await app.sende('/verkaufschancen', {
    kunde_id: '1', titel: 'Rahmenvertrag Feinblech 2027', wert: '48.500,00', erwarteter_abschluss: '2027-02-15',
    ansprechpartner_id: '1', beschreibung: 'Jahresbedarf ca. 40 t.\nMuster liegen vor.',
  });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/verkaufschancen/1?ok=chance-angelegt');
  return app;
}

/** Die Status, zu denen die Detailseite eine Schaltfläche anbietet. */
const angebotene = (html) => [...html.matchAll(/<button class="[^"]*" type="submit" name="nach" value="([a-z]+)">/g)].map((treffer) => treffer[1]);

const status = (app, id = 1) => verkaufschancen.finde(app.db, id).status;

/** Führt eine Verkaufschance per Formular über die angegebenen Schritte. */
async function fuehre(app, id, schritte) {
  for (const nach of schritte) {
    const antwort = await app.sende(`/verkaufschancen/${id}/status`, { von: status(app, id), nach, kommentar: nach === 'verloren' ? 'Grund' : '' });
    assert.equal(antwort.status, 303, `nach ${nach}`);
  }
}

test('Verkaufschance anlegen: beginnt im Status „Neu“ und zeigt alle Angaben', async (t) => {
  const app = await mitChance(t);
  const detail = await app.hole('/verkaufschancen/1?ok=chance-angelegt');
  const text = sichtbar(detail.html);
  assert.match(text, /Die Verkaufschance wurde angelegt\. Sie beginnt im Status „Neu“\./);
  assert.match(text, /Aktueller Status: Neu/);
  for (const erwartet of ['Rahmenvertrag Feinblech 2027', 'Österle Feinblech KG (K-10001)', 'René Weiß', '48.500,00 €', '15.02.2027', 'Jahresbedarf ca. 40 t.']) {
    assert.ok(text.includes(erwartet), erwartet);
  }
  assert.match(detail.html, /<li class="schritt schritt-aktuell" aria-current="step">/);
  assert.equal(status(app), 'neu');
  // Auch beim Kunden erscheint sie.
  assert.match(sichtbar((await app.hole('/kunden/1')).html), /Verkaufschancen \(1\).*Rahmenvertrag Feinblech 2027/);
});

test('Verkaufschance anlegen: das Formular ist für den Kunden vorbereitet', async (t) => {
  const app = await mitChance(t);
  const formular = await app.hole('/verkaufschancen/neu?kunde=1');
  assert.match(formular.html, /<input type="hidden" name="kunde_id" value="1">/);
  assert.match(formular.html, /<option value="1">René Weiß<\/option>/);
  const auswahl = await app.hole('/verkaufschancen/neu');
  assert.match(sichtbar(auswahl.html), /Für welchen Kunden\?/);
});

test('Verkaufschance anlegen: Eingabefehler werden gemeldet', async (t) => {
  const app = await mitChance(t);
  const antwort = await app.sende('/verkaufschancen', { kunde_id: '1', titel: '', wert: '12.5', erwarteter_abschluss: '2027-02-31' });
  assert.equal(antwort.status, 422);
  const text = sichtbar(antwort.html);
  assert.ok(text.includes('Bitte das Feld „Titel“ ausfüllen.'));
  assert.ok(text.includes('„Wert in Euro“: Bitte einen Betrag wie 12.500,00 eingeben (Komma als Dezimaltrennzeichen).'));
  assert.ok(text.includes('„Erwarteter Abschluss“: Bitte ein gültiges Datum angeben, z. B. 31.01.2027.'));
  assert.match(antwort.html, /name="wert" type="text" value="12\.5"/, 'die Eingabe bleibt stehen');
  assert.equal(verkaufschancen.suche(app.db, {}).gesamt, 1);

  const ohneKunde = await app.sende('/verkaufschancen', { titel: 'Ohne Kunde' });
  assert.equal(ohneKunde.status, 400);
  assert.match(sichtbar(ohneKunde.html), /Der Kunde für diese Verkaufschance fehlt oder existiert nicht mehr\./);
  const fremderKontakt = await app.sende('/kunden', { firma: 'Anderer Kunde GmbH' });
  assert.equal(fremderKontakt.status, 303);
  const falsch = await app.sende('/verkaufschancen', { kunde_id: '2', titel: 'T', ansprechpartner_id: '1' });
  assert.equal(falsch.status, 422);
  assert.ok(sichtbar(falsch.html).includes('gehört nicht zu diesem Kunden'));
});

test('in jedem Status bietet die Seite genau die erlaubten Wechsel an', async (t) => {
  const app = await mitChance(t);
  const wege = {
    neu: [], qualifiziert: ['qualifiziert'], angebot: ['qualifiziert', 'angebot'], verhandlung: ['qualifiziert', 'angebot', 'verhandlung'],
    gewonnen: ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'], verloren: ['verloren'],
  };
  let id = 1;
  for (const ziel of STATUS_IDS) {
    if (ziel !== 'neu') {
      id = Number(/\/(\d+)\?/.exec((await app.sende('/verkaufschancen', { kunde_id: '1', titel: `Chance ${ziel}` })).ziel)[1]);
    }
    await fuehre(app, id, wege[ziel]);
    const { html } = await app.hole(`/verkaufschancen/${id}`);
    assert.deepEqual(angebotene(html), UEBERGAENGE[ziel], `Schaltflächen im Status ${ziel}`);
  }
});

test('der Regelweg per Formular: Neu → Qualifiziert → Angebot → Verhandlung → Gewonnen', async (t) => {
  const app = await mitChance(t);
  const weg = ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'];
  for (const [i, nach] of weg.entries()) {
    app.zeit.jetzt = new Date(JETZT.getTime() + (i + 1) * 3_600_000);
    const antwort = await app.sende('/verkaufschancen/1/status', { von: status(app), nach, kommentar: `Schritt ${i + 1}` });
    assert.equal(antwort.status, 303);
    assert.equal(antwort.ziel, '/verkaufschancen/1?ok=status-geaendert');
    assert.equal(status(app), nach);
  }
  const detail = await app.hole('/verkaufschancen/1?ok=status-geaendert');
  const text = sichtbar(detail.html);
  assert.match(text, /Der Status der Verkaufschance wurde geändert\./);
  assert.match(text, /Aktueller Status: Gewonnen/);
  assert.match(text, /Abgeschlossen am 15\.01\.2027, 14:00 /);
  // Der Verlauf nennt jeden Schritt, den neuesten zuerst.
  const verlauf = text.slice(text.indexOf('Zeitpunkt Statuswechsel Kommentar'));
  assert.match(
    verlauf,
    /15\.01\.2027, 14:00 Verhandlung →nach Gewonnen Schritt 4 15\.01\.2027, 13:00 Angebot →nach Verhandlung Schritt 3 15\.01\.2027, 12:00 Qualifiziert →nach Angebot Schritt 2 15\.01\.2027, 11:00 Neu →nach Qualifiziert Schritt 1 15\.01\.2027, 10:00 Neu Verkaufschance angelegt/,
  );
});

test('nicht vorgesehene Wechsel werden abgelehnt – jedes Paar, per Formular', async (t) => {
  const app = await mitChance(t);
  const wege = {
    neu: [], qualifiziert: ['qualifiziert'], angebot: ['qualifiziert', 'angebot'], verhandlung: ['qualifiziert', 'angebot', 'verhandlung'],
    gewonnen: ['qualifiziert', 'angebot', 'verhandlung', 'gewonnen'], verloren: ['verloren'],
  };
  let abgelehnt = 0;
  for (const von of STATUS_IDS) {
    for (const nach of STATUS_IDS) {
      if (uebergangErlaubt(von, nach)) continue;
      const id = verkaufschancen.anlegen(app.db, verkaufschancen.pruefe(app.db, { kunde_id: 1, titel: `${von}-${nach}` }).werte, JETZT);
      await fuehre(app, id, wege[von]);
      const antwort = await app.sende(`/verkaufschancen/${id}/status`, { von, nach, kommentar: 'Begründung' });
      assert.equal(antwort.status, 409, `${von} → ${nach}`);
      assert.match(sichtbar(antwort.html), /Aktion nicht möglich.*ist nicht vorgesehen\./, `${von} → ${nach}`);
      assert.match(antwort.html, new RegExp(`href="/verkaufschancen/${id}">Zurück`));
      assert.equal(status(app, id), von, 'der Status bleibt');
      abgelehnt++;
    }
  }
  assert.equal(abgelehnt, 36 - 14, '22 der 36 Paare sind nicht vorgesehen');
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('Sprung von „Neu“ direkt auf „Gewonnen“ ist nicht möglich', async (t) => {
  const app = await mitChance(t);
  const antwort = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach: 'gewonnen' });
  assert.equal(antwort.status, 409);
  assert.match(sichtbar(antwort.html), /Der Wechsel von „Neu“ nach „Gewonnen“ ist nicht vorgesehen\./);
  assert.equal(status(app), 'neu');
  assert.equal(verkaufschancen.verlauf(app.db, 1).length, 1);
});

test('unbekannter oder fehlender Zielstatus', async (t) => {
  const app = await mitChance(t);
  for (const nach of ['fast-gewonnen', '', 'GEWONNEN', '<script>']) {
    const antwort = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach });
    assert.equal(antwort.status, 400, JSON.stringify(nach));
    assert.match(sichtbar(antwort.html), /Dieser Status ist nicht bekannt\./);
  }
  assert.equal((await app.sende('/verkaufschancen/999/status', { nach: 'qualifiziert' })).status, 404);
  assert.equal(status(app), 'neu');
});

test('„Verloren“ nur mit Verlustgrund; der Grund steht danach bei der Verkaufschance', async (t) => {
  const app = await mitChance(t);
  await fuehre(app, 1, ['qualifiziert', 'angebot']);
  const ohne = await app.sende('/verkaufschancen/1/status', { von: 'angebot', nach: 'verloren', kommentar: '   ' });
  assert.equal(ohne.status, 422);
  assert.match(sichtbar(ohne.html), /Bitte den Verlustgrund angeben, bevor die Verkaufschance als verloren abgeschlossen wird\./);
  assert.match(ohne.html, /<textarea id="f-kommentar" name="kommentar"[^>]*aria-invalid="true"/);
  assert.equal(status(app), 'angebot');

  const mit = await app.sende('/verkaufschancen/1/status', { von: 'angebot', nach: 'verloren', kommentar: 'Wettbewerber war 8 % günstiger' });
  assert.equal(mit.status, 303);
  const detail = await app.hole('/verkaufschancen/1');
  const text = sichtbar(detail.html);
  assert.match(text, /Aktueller Status: Verloren/);
  assert.match(text, /Verlustgrund Wettbewerber war 8 % günstiger/);
  assert.deepEqual(angebotene(detail.html), ['neu']);

  // Wieder öffnen: zurück auf „Neu“, Verlustgrund und Abschlussdatum entfallen.
  await app.sende('/verkaufschancen/1/status', { von: 'verloren', nach: 'neu', kommentar: 'Kunde fragt erneut an' });
  const offen = sichtbar((await app.hole('/verkaufschancen/1')).html);
  assert.match(offen, /Aktueller Status: Neu/);
  assert.doesNotMatch(offen, /Verlustgrund Wettbewerber/);
  assert.doesNotMatch(offen, /Abgeschlossen am/);
  assert.match(offen, /Verloren →nach Neu Kunde fragt erneut an/);
});

test('doppelt abgeschicktes Formular ändert den Status nur einmal', async (t) => {
  const app = await mitChance(t);
  const erster = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach: 'qualifiziert' });
  const zweiter = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach: 'qualifiziert' });
  assert.equal(erster.status, 303);
  assert.equal(zweiter.status, 409);
  assert.match(sichtbar(zweiter.html), /Der Status wurde inzwischen bereits geändert und steht jetzt auf „Qualifiziert“\./);
  assert.equal(verkaufschancen.verlauf(app.db, 1).length, 2);
});

test('ein überlanger Kommentar wird gemeldet statt abgeschnitten', async (t) => {
  const app = await mitChance(t);
  const antwort = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach: 'qualifiziert', kommentar: 'x'.repeat(1001) });
  assert.equal(antwort.status, 422);
  assert.match(sichtbar(antwort.html), /„Kommentar zum Statuswechsel“ darf höchstens 1000 Zeichen lang sein\./);
  assert.equal(status(app), 'neu');
});

test('Pipeline: Spalten je Status mit Anzahl und Summe, Weiter-Schaltfläche führt zurück in die Pipeline', async (t) => {
  const app = await mitChance(t);
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Zweite Chance', wert: '1.500,00' });
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Dritte Chance', wert: '10.000,00' });
  await fuehre(app, 3, ['qualifiziert', 'angebot']);

  const spalten = (html) =>
    Object.fromEntries(
      [...html.matchAll(/<h2 id="sp-([a-z]+)">[^<]+<span class="anzahl">(\d+)<\/span><\/h2>\s*<p class="pipeline-summe">([^<]+)<\/p>/g)].map(
        (treffer) => [treffer[1], [Number(treffer[2]), treffer[3].replace(/&nbsp;|\u00a0/g, ' ')]],
      ),
    );
  const vorher = await app.hole('/verkaufschancen');
  assert.deepEqual(spalten(vorher.html), {
    neu: [2, '50.000 €'], qualifiziert: [0, '0 €'], angebot: [1, '10.000 €'], verhandlung: [0, '0 €'], gewonnen: [0, '0 €'], verloren: [0, '0 €'],
  });
  assert.match(vorher.html, /<input type="hidden" name="von" value="neu">\s*<input type="hidden" name="nach" value="qualifiziert">\s*<input type="hidden" name="zurueck" value="\/verkaufschancen">/);

  const antwort = await app.sende('/verkaufschancen/1/status', { von: 'neu', nach: 'qualifiziert', zurueck: '/verkaufschancen' });
  assert.equal(antwort.ziel, '/verkaufschancen?ok=status-geaendert');
  const nachher = spalten((await app.hole('/verkaufschancen')).html);
  assert.deepEqual(nachher.neu, [1, '1.500 €']);
  assert.deepEqual(nachher.qualifiziert, [1, '48.500 €']);
});

test('Liste: Suche, Statusfilter und Gesamtwert', async (t) => {
  const app = await mitChance(t);
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Laserzuschnitte', wert: '1.500,00' });
  await fuehre(app, 2, ['qualifiziert', 'angebot', 'gewonnen']);
  const titel = (html) => [...html.matchAll(/<td><a href="\/verkaufschancen\/\d+"><b>([^<]+)<\/b>/g)].map((treffer) => treffer[1]);

  const alle = await app.hole('/verkaufschancen?ansicht=liste');
  assert.deepEqual(titel(alle.html).sort(), ['Laserzuschnitte', 'Rahmenvertrag Feinblech 2027']);
  assert.match(sichtbar(alle.html), /2 Verkaufschancen · Gesamtwert 50\.000,00 €/);
  assert.deepEqual(titel((await app.hole('/verkaufschancen?ansicht=liste&status=offen')).html), ['Rahmenvertrag Feinblech 2027']);
  assert.deepEqual(titel((await app.hole('/verkaufschancen?ansicht=liste&status=gewonnen')).html), ['Laserzuschnitte']);
  assert.deepEqual(titel((await app.hole('/verkaufschancen?ansicht=liste&status=abgeschlossen')).html), ['Laserzuschnitte']);
  assert.deepEqual(titel((await app.hole('/verkaufschancen?ansicht=liste&q=laser')).html), ['Laserzuschnitte']);
  assert.deepEqual(titel((await app.hole('/verkaufschancen?ansicht=liste&q=oesterle')).html).length, 2);
  const nichts = await app.hole('/verkaufschancen?ansicht=liste&status=verloren');
  assert.match(sichtbar(nichts.html), /0 Verkaufschancen.*Zu dieser Auswahl gibt es keine Verkaufschancen\./);
});

test('Verkaufschance bearbeiten: vorbelegt; Kunde und Status lassen sich nicht über das Formular ändern', async (t) => {
  const app = await mitChance(t);
  await app.sende('/kunden', { firma: 'Anderer Kunde GmbH' });
  await fuehre(app, 1, ['qualifiziert']);
  const formular = await app.hole('/verkaufschancen/1/bearbeiten');
  assert.match(formular.html, /name="titel" type="text" value="Rahmenvertrag Feinblech 2027"/);
  assert.match(formular.html, /name="wert" type="text" value="48\.500,00"/);
  assert.match(formular.html, /name="erwarteter_abschluss" type="date" value="2027-02-15"/);
  assert.match(formular.html, /<option value="1" selected>René Weiß<\/option>/);

  const antwort = await app.sende('/verkaufschancen/1', {
    kunde_id: '2', status: 'gewonnen', titel: 'Rahmenvertrag Feinblech 2027/28', wert: '52000', erwarteter_abschluss: '2027-03-31', ansprechpartner_id: '',
  });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/verkaufschancen/1?ok=chance-gespeichert');
  const chance = verkaufschancen.finde(app.db, 1);
  assert.equal(chance.titel, 'Rahmenvertrag Feinblech 2027/28');
  assert.equal(chance.wert_cent, 5200000);
  assert.equal(chance.erwarteter_abschluss, '2027-03-31');
  assert.equal(chance.ansprechpartner_id, null);
  assert.equal(chance.kunde_id, 1, 'der Kunde bleibt');
  assert.equal(chance.status, 'qualifiziert', 'der Status bleibt');
  assert.equal((await app.sende('/verkaufschancen/1', { titel: '' })).status, 422);
  assert.equal((await app.sende('/verkaufschancen/999', { titel: 'X' })).status, 404);
});

test('Verkaufschance löschen: Wiedervorlagen bleiben beim Kunden', async (t) => {
  const app = await mitChance(t);
  await app.sende('/wiedervorlagen', { kunde_id: '1', verkaufschance_id: '1', betreff: 'Angebot nachfassen', faellig_am: '2027-01-15' });
  const rueckfrage = sichtbar((await app.hole('/verkaufschancen/1/loeschen')).html);
  assert.match(rueckfrage, /Verkaufschance „Rahmenvertrag Feinblech 2027“ \(Österle Feinblech KG, 48\.500,00 €\) wirklich löschen\?/);
  assert.match(rueckfrage, /Der Statusverlauf wird mit gelöscht\./);
  assert.match(rueckfrage, /1 Wiedervorlage bleibt beim Kunden erhalten, verliert aber den Bezug zu dieser Verkaufschance\./);

  const antwort = await app.sende('/verkaufschancen/1/loeschen');
  assert.equal(antwort.ziel, '/verkaufschancen?ok=chance-geloescht');
  assert.equal((await app.hole('/verkaufschancen/1')).status, 404);
  const kunde = sichtbar((await app.hole('/kunden/1')).html);
  assert.match(kunde, /Verkaufschancen \(0\)/);
  assert.match(kunde, /Angebot nachfassen/);
});
