'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { starteApp, sichtbar } = require('./hilfe');
const { ladeDemodaten } = require('../../demo/laden');
const { JETZT } = require('../hilfe');

const SEITEN_OHNE_DATEN = [
  '/', '/kunden', '/kunden/neu', '/ansprechpartner', '/ansprechpartner/neu', '/verkaufschancen', '/verkaufschancen?ansicht=liste',
  '/verkaufschancen/neu', '/wiedervorlagen', '/wiedervorlagen?filter=bald', '/wiedervorlagen?filter=offen',
  '/wiedervorlagen?filter=erledigt', '/wiedervorlagen/neu',
];

const SEITEN_MIT_DATEN = [
  ...SEITEN_OHNE_DATEN,
  '/kunden?q=k%C3%B6ln', '/kunden?status=aktiv&sortierung=ort', '/kunden/1', '/kunden/1/bearbeiten', '/kunden/1/loeschen',
  '/kunden/1/ansprechpartner/neu', '/ansprechpartner?q=weiss', '/ansprechpartner/1/bearbeiten', '/ansprechpartner/1/loeschen',
  '/verkaufschancen?ansicht=liste&status=offen&q=blech', '/verkaufschancen/neu?kunde=1', '/verkaufschancen/1',
  '/verkaufschancen/1/bearbeiten', '/verkaufschancen/1/loeschen', '/verkaufschancen/2', '/verkaufschancen/7',
  '/wiedervorlagen/neu?kunde=1', '/wiedervorlagen/neu?kunde=1&chance=1', '/wiedervorlagen/1/bearbeiten', '/wiedervorlagen/1/loeschen',
];

test('alle Seiten lassen sich mit leerer Datenbank aufrufen', async (t) => {
  const app = await starteApp(t);
  for (const pfad of SEITEN_OHNE_DATEN) {
    const antwort = await app.hole(pfad);
    assert.equal(antwort.status, 200, pfad);
    assert.match(antwort.html, /^<!doctype html>\n<html lang="de">/, pfad);
    assert.match(antwort.html, /<title>[^<]+ · CRM MAG Metall GmbH<\/title>/, pfad);
  }
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('leere Datenbank: die Übersicht führt zum ersten Kunden', async (t) => {
  const app = await starteApp(t);
  const text = sichtbar((await app.hole('/')).html);
  assert.match(text, /Willkommen im CRM/);
  assert.match(text, /Ersten Kunden anlegen/);
  assert.match(sichtbar((await app.hole('/kunden')).html), /Es sind noch keine Kunden erfasst\./);
  assert.match(sichtbar((await app.hole('/wiedervorlagen')).html), /Keine fälligen Wiedervorlagen/);
  assert.match(sichtbar((await app.hole('/wiedervorlagen/neu')).html), /Bitte zuerst einen Kunden anlegen/);
});

test('alle Seiten lassen sich mit den zehn Beispielkunden aufrufen', async (t) => {
  const app = await starteApp(t);
  ladeDemodaten(app.db, { jetzt: JETZT });
  for (const pfad of SEITEN_MIT_DATEN) {
    const antwort = await app.hole(pfad);
    assert.equal(antwort.status, 200, pfad);
  }
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('keine Seite enthält eingebettete Skripte, Stile oder Ereignisattribute', async (t) => {
  const app = await starteApp(t);
  ladeDemodaten(app.db, { jetzt: JETZT });
  for (const pfad of SEITEN_MIT_DATEN) {
    const { html } = await app.hole(pfad);
    assert.doesNotMatch(html, /<style/i, `${pfad}: <style>`);
    assert.doesNotMatch(html, /\sstyle\s*=/i, `${pfad}: style-Attribut`);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, `${pfad}: Skript ohne src`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${pfad}: Ereignisattribut`);
    assert.doesNotMatch(html, /javascript:/i, `${pfad}: javascript:-Adresse`);
  }
});

test('der aktuelle Bereich ist in der Navigation markiert', async (t) => {
  const app = await starteApp(t);
  const bereiche = { '/': 'Übersicht', '/kunden': 'Kunden', '/ansprechpartner': 'Ansprechpartner', '/verkaufschancen': 'Verkaufschancen', '/wiedervorlagen': 'Wiedervorlagen' };
  for (const [pfad, name] of Object.entries(bereiche)) {
    const { html } = await app.hole(pfad);
    const markiert = [...html.matchAll(/<a href="[^"]*" aria-current="page">([^<]+)/g)].map((treffer) => treffer[1].trim());
    assert.deepEqual(markiert, [name], pfad);
  }
});

test('Sicherheitskopfzeilen auf jeder Seite', async (t) => {
  const app = await starteApp(t);
  for (const pfad of ['/', '/kunden', '/gibt-es-nicht']) {
    const { kopf } = await app.hole(pfad);
    assert.equal(
      kopf.get('content-security-policy'),
      "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      pfad,
    );
    assert.equal(kopf.get('x-content-type-options'), 'nosniff');
    assert.equal(kopf.get('x-frame-options'), 'DENY');
    assert.equal(kopf.get('referrer-policy'), 'same-origin');
    assert.equal(kopf.get('cache-control'), 'no-store');
    assert.equal(kopf.get('content-type'), 'text/html; charset=utf-8');
  }
});

test('statische Dateien: Typ, Zwischenspeicherung, Unbekanntes', async (t) => {
  const app = await starteApp(t);
  const { html } = await app.hole('/');
  const css = /href="(\/static\/css\/crm\.css\?v=[0-9a-f]{12})"/.exec(html)?.[1];
  const js = /src="(\/static\/js\/crm\.js\?v=[0-9a-f]{12})"/.exec(html)?.[1];
  const logo = /src="(\/static\/img\/smx_logo_2018_srgb_black\.svg\?v=[0-9a-f]{12})"/.exec(html)?.[1];
  assert.ok(css && js && logo, 'die Seite verweist mit Versionskennung auf Stylesheet, Skript und Logo');

  const stylesheet = await app.hole(css);
  assert.equal(stylesheet.status, 200);
  assert.equal(stylesheet.kopf.get('content-type'), 'text/css; charset=utf-8');
  assert.equal(stylesheet.kopf.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(stylesheet.kopf.get('x-content-type-options'), 'nosniff');
  assert.match(stylesheet.html, /--rot: #e64135/);

  assert.equal((await app.hole(js)).kopf.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await app.hole(logo)).kopf.get('content-type'), 'image/svg+xml');
  assert.equal((await app.hole('/static/css/crm.css')).kopf.get('cache-control'), 'no-cache', 'ohne Kennung nicht dauerhaft zwischenspeichern');
  assert.equal((await app.hole('/static/css/gibt-es-nicht.css')).status, 404);
  assert.equal((await app.hole('/static/')).status, 404);
});

test('statische Dateien: kein Weg aus dem öffentlichen Ordner hinaus', async (t) => {
  const app = await starteApp(t);
  const versuche = [
    '/static/../package.json', '/static/../src/app.js', '/static/css/../../server.js', '/static/%2e%2e/package.json',
    '/static/..%2fpackage.json', '/static/css/..%5c..%5cserver.js', '/static//etc/passwd', '/static/%00',
  ];
  for (const pfad of versuche) {
    const antwort = await app.roh({ pfad, kopf: { Host: `127.0.0.1:${app.port}` } });
    assert.equal(antwort.status, 404, pfad);
    assert.doesNotMatch(antwort.text, /mag-metall-crm|erstelleApp|require\(/, pfad);
  }
});

test('HEAD liefert Kopfzeilen ohne Inhalt', async (t) => {
  const app = await starteApp(t);
  const antwort = await app.hole('/kunden', { method: 'HEAD' });
  assert.equal(antwort.status, 200);
  assert.equal(antwort.html, '');
  assert.ok(Number(antwort.kopf.get('content-length')) > 1000);
});

test('unbekannte Adressen und Datensätze ergeben eine verständliche Fehlerseite', async (t) => {
  const app = await starteApp(t);
  const unbekannt = await app.hole('/gibt-es-nicht');
  assert.equal(unbekannt.status, 404);
  assert.match(sichtbar(unbekannt.html), /Seite nicht gefunden.*Diese Seite gibt es nicht\./);
  assert.match(unbekannt.html, /href="\/">Zur Übersicht/);
  const erwartet = {
    '/kunden/999': 'Der Kunde wurde nicht gefunden.',
    '/kunden/999/bearbeiten': 'Der Kunde wurde nicht gefunden.',
    '/ansprechpartner/999/bearbeiten': 'Der Ansprechpartner wurde nicht gefunden.',
    '/verkaufschancen/999': 'Die Verkaufschance wurde nicht gefunden.',
    '/wiedervorlagen/999/bearbeiten': 'Die Wiedervorlage wurde nicht gefunden.',
    '/verkaufschancen/neu?kunde=999': 'Der Kunde wurde nicht gefunden.',
    '/wiedervorlagen/neu?kunde=999': 'Der Kunde wurde nicht gefunden.',
  };
  for (const [pfad, meldung] of Object.entries(erwartet)) {
    const antwort = await app.hole(pfad);
    assert.equal(antwort.status, 404, pfad);
    assert.ok(sichtbar(antwort.html).includes(meldung), pfad);
  }
  for (const pfad of ['/kunden/abc', '/kunden/1e3', '/kunden/-1', "/kunden/1'--", '/kunden/1/unbekannt']) {
    assert.equal((await app.hole(pfad)).status, 404, pfad);
  }
  assert.deepEqual(app.fehlerprotokoll, [], '404 ist kein Programmfehler');
});

test('falsche Methode, abschließender Schrägstrich, fremde Methoden', async (t) => {
  const app = await starteApp(t);
  const lesend = await app.hole('/kunden/1/status');
  assert.equal(lesend.status, 404);
  const nurPost = await app.hole('/wiedervorlagen/1/erledigen');
  assert.equal(nurPost.status, 405);
  assert.equal(nurPost.kopf.get('allow'), 'POST');
  assert.match(sichtbar(nurPost.html), /Bitte die Schaltflächen der Anwendung benutzen/);
  const nurGet = await app.sende('/kunden/neu', {});
  assert.equal(nurGet.status, 405);
  assert.equal(nurGet.kopf.get('allow'), 'GET, HEAD');

  const umleitung = await app.hole('/kunden/?q=test');
  assert.equal(umleitung.status, 308);
  assert.equal(umleitung.ziel, '/kunden?q=test');

  for (const methode of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const antwort = await app.hole('/kunden', { method: methode });
    assert.equal(antwort.status, 405, methode);
    assert.equal(antwort.kopf.get('allow'), 'GET, HEAD, POST');
  }
});

test('Rückmeldungen erscheinen nur für bekannte Schlüssel', async (t) => {
  const app = await starteApp(t);
  assert.match((await app.hole('/kunden?ok=kunde-geloescht')).html, /<p class="meldung meldung-ok" role="status">Der Kunde wurde gelöscht\.<\/p>/);
  const fremd = await app.hole('/kunden?ok=%3Cscript%3Ealert(1)%3C/script%3E');
  assert.doesNotMatch(fremd.html, /meldung-ok/);
  assert.doesNotMatch(fremd.html, /<script>alert/);
  // Namen, die jedes JavaScript-Objekt von Haus aus kennt, sind keine Schlüssel der Liste.
  for (const schluessel of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    const antwort = await app.hole(`/kunden?ok=${schluessel}`);
    assert.equal(antwort.status, 200, schluessel);
    assert.doesNotMatch(antwort.html, /meldung-ok|native code|\[object Object\]/, schluessel);
  }
});
