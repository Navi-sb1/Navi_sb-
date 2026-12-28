'use strict';

/** Startet das CRM für einen Test auf einem freien Port, mit leerer Datenbank und fester Uhr. */

const http = require('node:http');
const { oeffneDatenbank } = require('../../src/db');
const { erstelleApp } = require('../../src/app');
const { ladeKonfiguration } = require('../../src/config');
const { JETZT } = require('../hilfe');

async function starteApp(t, { konfiguration = {} } = {}) {
  const db = oeffneDatenbank(':memory:');
  const zeit = { jetzt: JETZT };
  const fehlerprotokoll = [];
  const app = erstelleApp({
    db,
    konfiguration: { ...ladeKonfiguration([], {}), ...konfiguration },
    uhr: () => zeit.jetzt,
    protokoll: { info() {}, error: (...teile) => fehlerprotokoll.push(teile.map(String).join(' ')) },
  });
  await new Promise((fertig) => app.server.listen(0, '127.0.0.1', fertig));
  const port = app.server.address().port;
  const basis = `http://127.0.0.1:${port}`;
  t.after(() => {
    app.server.closeAllConnections();
    app.server.close();
    db.close();
  });

  async function antwortVon(anfrage) {
    const antwort = await anfrage;
    return {
      status: antwort.status,
      kopf: antwort.headers,
      ziel: antwort.headers.get('location'),
      html: await antwort.text(),
    };
  }

  /** GET wie ein Browser, ohne Umleitungen zu folgen. */
  const hole = (pfad, optionen = {}) => antwortVon(fetch(basis + pfad, { redirect: 'manual', ...optionen }));

  /** POST eines Formulars wie aus dem CRM selbst heraus (gleiche Herkunft). */
  const sende = (pfad, felder = {}, kopf = {}) =>
    antwortVon(
      fetch(basis + pfad, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: basis, ...kopf },
        body: new URLSearchParams(felder).toString(),
      }),
    );

  /** Anfrage ohne die Aufbereitung von fetch: eigener Host-Kopf, Pfad unverändert. */
  const roh = ({ methode = 'GET', pfad = '/', kopf = {}, koerper = null }) =>
    new Promise((erfuellt, abgelehnt) => {
      const anfrage = http.request({ host: '127.0.0.1', port, method: methode, path: pfad, headers: kopf }, (antwort) => {
        const teile = [];
        antwort.on('data', (teil) => teile.push(teil));
        antwort.on('end', () => erfuellt({ status: antwort.statusCode, kopf: antwort.headers, text: Buffer.concat(teile).toString('utf8') }));
      });
      anfrage.on('error', abgelehnt);
      if (koerper !== null) anfrage.write(koerper);
      anfrage.end();
    });

  return { db, basis, port, zeit, fehlerprotokoll, hole, sende, roh };
}

/** Der sichtbare Text einer Seite: ohne Markup, mit aufgelösten Zeichenverweisen. */
function sichtbar(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<title>[\s\S]*?<\/title>/g, ' ')
    // Auszeichnungen im Fließtext trennen keine Wörter, alle anderen Elemente schon.
    .replace(/<\/?(?:a|abbr|b|code|em|i|small|span|strong)(?:\s[^>]*)?>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Kennung aus einer Umleitung wie /kunden/12?ok=… */
function kennungAus(ziel) {
  const treffer = /\/(\d+)(?:[?#]|$)/.exec(ziel ?? '');
  if (!treffer) throw new Error(`Keine Kennung in der Umleitung: ${ziel}`);
  return Number(treffer[1]);
}

module.exports = { starteApp, sichtbar, kennungAus };
