'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Router } = require('../../src/router');

function beispiel() {
  const router = new Router();
  router.get('/', () => 'start');
  router.get('/kunden', () => 'liste');
  router.get('/kunden/neu', () => 'neu');
  router.get('/kunden/:id', () => 'detail');
  router.post('/kunden/:id', () => 'speichern');
  router.post('/kunden/:id/ansprechpartner/:person', () => 'zwei');
  return router;
}

test('feste Pfade und Pfade mit Kennung', () => {
  const router = beispiel();
  assert.equal(router.finde('GET', '/').behandler(), 'start');
  assert.equal(router.finde('GET', '/kunden').behandler(), 'liste');
  assert.equal(router.finde('GET', '/kunden/neu').behandler(), 'neu');
  const treffer = router.finde('GET', '/kunden/42');
  assert.equal(treffer.behandler(), 'detail');
  assert.deepEqual(treffer.parameter, { id: 42 });
  assert.deepEqual(router.finde('POST', '/kunden/7/ansprechpartner/9').parameter, { id: 7, person: 9 });
});

test('Kennungen sind immer Zahlen', () => {
  const router = beispiel();
  assert.equal(router.finde('GET', '/kunden/abc'), null);
  assert.equal(router.finde('GET', '/kunden/1e3'), null);
  assert.equal(router.finde('GET', '/kunden/-1'), null);
  assert.equal(router.finde('GET', '/kunden/1/'), null);
  assert.equal(router.finde('GET', '/kunden/1%27'), null);
  assert.equal(router.finde('GET', `/kunden/${'9'.repeat(16)}`), null, 'überlange Zahlen passen nicht');
});

test('bekannter Pfad mit anderer Methode nennt die erlaubten Methoden', () => {
  const router = beispiel();
  assert.deepEqual(router.finde('POST', '/kunden'), { erlaubt: ['GET'] });
  assert.deepEqual(router.finde('GET', '/kunden/7/ansprechpartner/9'), { erlaubt: ['POST'] });
  assert.equal(router.finde('GET', '/gibt-es-nicht'), null);
});

test('Sonderzeichen im Muster sind wörtlich gemeint', () => {
  const router = new Router();
  router.get('/a.b', () => 'punkt');
  assert.equal(router.finde('GET', '/a.b').behandler(), 'punkt');
  assert.equal(router.finde('GET', '/aXb'), null);
});
