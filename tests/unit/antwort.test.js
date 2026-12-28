'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lokalesZiel, mitMeldung, seitenzahl, suchtext, kennung } = require('../../src/antwort');

test('lokalesZiel lässt Adressen innerhalb der Anwendung durch', () => {
  assert.equal(lokalesZiel('/kunden/5#wiedervorlagen', '/x'), '/kunden/5#wiedervorlagen');
  assert.equal(lokalesZiel('/#faellig', '/x'), '/#faellig');
  assert.equal(lokalesZiel('/kunden?q=a+b&seite=2', '/x'), '/kunden?q=a+b&seite=2');
  assert.equal(lokalesZiel('/', '/x'), '/');
});

test('lokalesZiel ersetzt alles, was aus der Anwendung hinausführen könnte', () => {
  const boese = [
    'https://boese.example/', '//boese.example/x', '/\\boese.example', '\\\\boese.example', '/.//boese.example',
    '/..//boese.example', 'javascript:alert(1)', 'kunden', '', '/a\tb', '/a\nb', '/a b', ` /kunden`, `/${'x'.repeat(600)}`,
  ];
  for (const ziel of boese) assert.equal(lokalesZiel(ziel, '/ersatz'), '/ersatz', JSON.stringify(ziel));
  assert.equal(lokalesZiel(null, '/ersatz'), '/ersatz');
  assert.equal(lokalesZiel(undefined), '');
});

test('lokalesZiel löst Punktsegmente auf, bleibt aber lokal', () => {
  assert.equal(lokalesZiel('/kunden/../../wiedervorlagen', '/x'), '/wiedervorlagen');
  assert.equal(lokalesZiel('/%2F%2Fboese.example', '/x'), '/%2F%2Fboese.example', 'kodierte Schrägstriche bleiben ein Pfad');
});

test('mitMeldung hängt den Schlüssel vor dem Sprungziel an und ersetzt einen alten', () => {
  assert.equal(mitMeldung('/kunden/5#wiedervorlagen', 'wv-erledigt'), '/kunden/5?ok=wv-erledigt#wiedervorlagen');
  assert.equal(mitMeldung('/wiedervorlagen?filter=bald', 'wv-verschoben'), '/wiedervorlagen?filter=bald&ok=wv-verschoben');
  assert.equal(mitMeldung('/wiedervorlagen?ok=alt', 'neu'), '/wiedervorlagen?ok=neu');
  assert.equal(mitMeldung('/#faellig', 'wv-erledigt'), '/?ok=wv-erledigt#faellig');
});

test('seitenzahl, suchtext, kennung', () => {
  const q = (text) => new URLSearchParams(text);
  assert.equal(seitenzahl(q('seite=3')), 3);
  assert.equal(seitenzahl(q('seite=0')), 1);
  assert.equal(seitenzahl(q('seite=-2')), 1);
  assert.equal(seitenzahl(q('seite=abc')), 1);
  assert.equal(seitenzahl(q('seite=1.5')), 1);
  assert.equal(seitenzahl(q('')), 1);
  assert.equal(suchtext(q('q=++M%C3%BCller%09GmbH++')), 'Müller GmbH');
  assert.equal(suchtext(q('')), '');
  assert.equal(suchtext(q(`q=${'x'.repeat(500)}`)).length, 200);
  assert.equal(kennung('12'), 12);
  assert.equal(kennung(' 12 '), 12);
  assert.equal(kennung(''), null);
  assert.equal(kennung(null), null);
  assert.equal(kennung('12a'), null);
  assert.equal(kennung('-1'), null);
});
