'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { starteApp, sichtbar } = require('./hilfe');
const kunden = require('../../src/domain/kunden');
const { MAX_FORMULAR_BYTES } = require('../../src/app');

const FORMULAR = { 'Content-Type': 'application/x-www-form-urlencoded' };

test('Formulare von fremden Seiten werden abgelehnt (CSRF)', async (t) => {
  const app = await starteApp(t);
  const host = `127.0.0.1:${app.port}`;
  const abgelehnt = [
    { 'Sec-Fetch-Site': 'cross-site' },
    { 'Sec-Fetch-Site': 'same-site' },
    { Origin: 'https://boese.example' },
    { Origin: `http://127.0.0.1:${app.port + 1}` },
    { Origin: `https://${host}.boese.example` },
    { Origin: 'null' },
    { Origin: 'kein-url' },
    { 'Sec-Fetch-Site': 'cross-site', Origin: `http://${host}` },
    // Ältere Browser nennen nur die verweisende Seite.
    { Referer: 'https://boese.example/formular.html' },
    { Referer: `http://${host}.boese.example/kunden/neu` },
    { Origin: 'https://boese.example', Referer: `http://${host}/kunden/neu` },
    // Ganz ohne Herkunftsangabe: kein Formular des CRM.
    {},
  ];
  for (const kopf of abgelehnt) {
    const antwort = await app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR, ...kopf }, koerper: 'firma=Eingeschleust+GmbH' });
    assert.equal(antwort.status, 403, JSON.stringify(kopf));
    assert.match(antwort.text, /kam nicht aus dem CRM selbst/);
  }
  assert.equal(kunden.anzahl(app.db), 0, 'nichts wurde angelegt');
});

test('Formulare aus dem CRM selbst werden angenommen – erkannt an Sec-Fetch-Site, Origin oder Referer', async (t) => {
  const app = await starteApp(t);
  const host = `127.0.0.1:${app.port}`;
  const erlaubt = [
    { 'Sec-Fetch-Site': 'same-origin' },
    { 'Sec-Fetch-Site': 'none' },
    { Origin: `http://${host}` },
    // Ältere Browser ohne Origin: Die verweisende Seite ist das Formular des CRM.
    { Referer: `http://${host}/kunden/neu` },
  ];
  for (const [i, kopf] of erlaubt.entries()) {
    const antwort = await app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR, ...kopf }, koerper: `firma=Kunde+${i}` });
    assert.equal(antwort.status, 303, JSON.stringify(kopf));
  }
  assert.equal(kunden.anzahl(app.db), 4);
});

test('hinter einem vorgeschalteten Webserver zählt der freigegebene Name als eigene Herkunft', async (t) => {
  // Der Webserver reicht die Anfrage an 127.0.0.1 weiter; der Browser kennt nur den Namen davor.
  const app = await starteApp(t, { konfiguration: { hostnamen: ['crm.firma.example'] } });
  const host = `127.0.0.1:${app.port}`;
  const sende = (kopf, firma) => app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR, ...kopf }, koerper: `firma=${firma}` });
  assert.equal((await sende({ Origin: 'http://crm.firma.example' }, 'Ueber+Proxy+GmbH')).status, 303);
  assert.equal((await sende({ Referer: 'http://crm.firma.example/kunden/neu' }, 'Alter+Browser+GmbH')).status, 303);
  const fremd = await sende({ Origin: 'http://anders.firma.example' }, 'Fremd+GmbH');
  assert.equal(fremd.status, 403);
  assert.match(fremd.text, /CRM_HOSTNAMEN/);
  assert.equal(kunden.anzahl(app.db), 2);

  // Ohne Freigabe gilt der Name als fremd.
  const ohne = await starteApp(t);
  const antwort = await ohne.roh({
    methode: 'POST', pfad: '/kunden', kopf: { Host: `127.0.0.1:${ohne.port}`, ...FORMULAR, Origin: 'http://crm.firma.example' }, koerper: 'firma=X',
  });
  assert.equal(antwort.status, 403);
  assert.equal(kunden.anzahl(ohne.db), 0);
});

test('auch Löschen und Statuswechsel sind gegen fremde Seiten geschützt', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Bleibt GmbH' });
  await app.sende('/verkaufschancen', { kunde_id: '1', titel: 'Bleibt neu' });
  await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: 'Bleibt offen', faellig_am: '2027-01-15' });
  const fremd = { Origin: 'https://boese.example' };
  for (const [pfad, felder] of [
    ['/kunden/1/loeschen', {}], ['/kunden/1', { firma: 'Geändert' }], ['/verkaufschancen/1/status', { nach: 'qualifiziert' }],
    ['/verkaufschancen/1/loeschen', {}], ['/wiedervorlagen/1/erledigen', {}], ['/wiedervorlagen/1/loeschen', {}],
    ['/kunden/1/ansprechpartner', { nachname: 'Fremd' }],
  ]) {
    assert.equal((await app.sende(pfad, felder, fremd)).status, 403, pfad);
  }
  assert.equal(kunden.finde(app.db, 1).firma, 'Bleibt GmbH');
  assert.equal(app.db.prepare('SELECT status FROM verkaufschancen').get().status, 'neu');
  assert.equal(app.db.prepare('SELECT erledigt_am FROM wiedervorlagen').get().erledigt_am, null);
});

test('lesende Aufrufe ändern nie etwas', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'Bleibt GmbH' });
  await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: 'Bleibt offen', faellig_am: '2027-01-15' });
  for (const pfad of ['/kunden/1/loeschen', '/wiedervorlagen/1/loeschen', '/wiedervorlagen/1/erledigen', '/wiedervorlagen/1/verschieben?tage=7', '/kunden/1?firma=Neu']) {
    await app.hole(pfad);
  }
  assert.equal(kunden.finde(app.db, 1).firma, 'Bleibt GmbH');
  const wv = app.db.prepare('SELECT erledigt_am, faellig_am FROM wiedervorlagen').get();
  assert.equal(wv.erledigt_am, null);
  assert.equal(wv.faellig_am, '2027-01-15');
});

test('nur unter lokalem Namen erreichbar, solange das CRM nur auf diesem Rechner läuft', async (t) => {
  const app = await starteApp(t);
  for (const host of [`localhost:${app.port}`, `127.0.0.1:${app.port}`, `[::1]:${app.port}`, 'LOCALHOST']) {
    assert.equal((await app.roh({ pfad: '/', kopf: { Host: host } })).status, 200, host);
  }
  for (const host of ['boese.example', `boese.example:${app.port}`, 'localhost.boese.example', '192.168.1.20', '127.0.0.1.boese.example', '[::2]']) {
    const antwort = await app.roh({ pfad: '/', kopf: { Host: host } });
    assert.equal(antwort.status, 421, host);
    assert.match(antwort.text, /nur unter http:\/\/localhost erreichbar/);
    assert.doesNotMatch(antwort.text, /<html/);
  }
  const post = await app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: 'boese.example', ...FORMULAR }, koerper: 'firma=X' });
  assert.equal(post.status, 421);
  assert.equal(kunden.anzahl(app.db), 0);
});

test('zusätzliche Hostnamen lassen sich freigeben', async (t) => {
  const app = await starteApp(t, { konfiguration: { hostnamen: ['crm.firma.example'] } });
  assert.equal((await app.roh({ pfad: '/', kopf: { Host: 'crm.firma.example' } })).status, 200);
  assert.equal((await app.roh({ pfad: '/', kopf: { Host: 'anders.firma.example' } })).status, 421);
});

test('mit Passwort: ohne Anmeldung gibt es nichts zu sehen – auch keine Dateien', async (t) => {
  const app = await starteApp(t, { konfiguration: { passwort: 'streng geheim: 4711', benutzer: 'vertrieb', nurLokal: false } });
  const host = `crm.firma.example`;
  const anmeldung = (benutzer, passwort) => ({ Authorization: `Basic ${Buffer.from(`${benutzer}:${passwort}`).toString('base64')}` });

  for (const pfad of ['/', '/kunden', '/static/css/crm.css', '/gibt-es-nicht']) {
    const antwort = await app.roh({ pfad, kopf: { Host: host } });
    assert.equal(antwort.status, 401, pfad);
    assert.equal(antwort.kopf['www-authenticate'], 'Basic realm="CRM", charset="UTF-8"');
    assert.doesNotMatch(antwort.text, /<html|--rot/);
  }
  const falsch = [anmeldung('vertrieb', 'falsch'), anmeldung('crm', 'streng geheim: 4711'), anmeldung('vertrieb', ''), { Authorization: 'Basic !!!' }, { Authorization: 'Bearer abc' }];
  for (const kopf of falsch) {
    assert.equal((await app.roh({ pfad: '/', kopf: { Host: host, ...kopf } })).status, 401, JSON.stringify(kopf));
  }
  const richtig = anmeldung('vertrieb', 'streng geheim: 4711');
  assert.equal((await app.roh({ pfad: '/', kopf: { Host: host, ...richtig } })).status, 200);
  assert.equal((await app.roh({ pfad: '/static/css/crm.css', kopf: { Host: host, ...richtig } })).status, 200);

  const ohne = await app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR }, koerper: 'firma=X' });
  assert.equal(ohne.status, 401);
  const herkunft = { Origin: `http://${host}` };
  const mit = await app.roh({ methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR, ...herkunft, ...richtig }, koerper: 'firma=Angemeldet+GmbH' });
  assert.equal(mit.status, 303);
  // Die Anmeldung ersetzt die Herkunftsprüfung nicht: Der Browser schickt sie auch bei fremden Formularen mit.
  const fremd = await app.roh({
    methode: 'POST', pfad: '/kunden', kopf: { Host: host, ...FORMULAR, Origin: 'https://boese.example', ...richtig }, koerper: 'firma=Eingeschleust+GmbH',
  });
  assert.equal(fremd.status, 403);
  assert.equal(kunden.anzahl(app.db), 1);
});

test('nur Formulardaten in vernünftiger Größe werden angenommen', async (t) => {
  const app = await starteApp(t);
  const json = await app.sende('/kunden', {}, { 'Content-Type': 'application/json' });
  assert.equal(json.status, 415);
  assert.match(sichtbar(json.html), /Dieses Format wird nicht unterstützt\./);
  const mehrteilig = await app.sende('/kunden', {}, { 'Content-Type': 'multipart/form-data; boundary=x' });
  assert.equal(mehrteilig.status, 415);

  const zuGross = await app.sende('/kunden', { firma: 'A', notizen: 'x'.repeat(MAX_FORMULAR_BYTES) });
  assert.equal(zuGross.status, 413);
  assert.match(sichtbar(zuGross.html), /Die Eingabe ist zu groß\./);
  const geradeNoch = await app.sende('/kunden', { firma: 'Passt GmbH', notizen: 'x'.repeat(4000) });
  assert.equal(geradeNoch.status, 303);
  assert.equal(kunden.anzahl(app.db), 1);
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('zu lange Eingaben werden gemeldet, nicht stillschweigend gekürzt', async (t) => {
  const app = await starteApp(t);
  const antwort = await app.sende('/kunden', { firma: 'x'.repeat(201), notizen: 'y'.repeat(5001) });
  assert.equal(antwort.status, 422);
  const text = sichtbar(antwort.html);
  assert.ok(text.includes('„Firma“ darf höchstens 200 Zeichen lang sein.'));
  assert.ok(text.includes('„Notizen“ darf höchstens 5000 Zeichen lang sein.'));
  assert.equal(kunden.anzahl(app.db), 0);
});

test('Rücksprungadressen führen nie aus dem CRM hinaus', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'A GmbH' });
  const boese = ['https://boese.example/', '//boese.example', '/\\boese.example', '/.//boese.example', 'javascript:alert(1)', '\\\\boese.example', '/%0d%0aSet-Cookie:x=1'];
  for (const zurueck of boese) {
    await app.sende('/wiedervorlagen', { kunde_id: '1', betreff: 'x', faellig_am: '2027-01-15' });
    const id = app.db.prepare('SELECT MAX(id) AS id FROM wiedervorlagen').get().id;
    const antworten = [
      await app.sende(`/wiedervorlagen/${id}/verschieben`, { tage: '1', zurueck }),
      await app.sende(`/wiedervorlagen/${id}/erledigen`, { zurueck }),
      await app.sende(`/wiedervorlagen/${id}/oeffnen`, { zurueck }),
      await app.sende(`/wiedervorlagen/${id}`, { betreff: 'y', faellig_am: '2027-01-15', zurueck }),
      await app.sende(`/wiedervorlagen/${id}/loeschen`, { zurueck }),
    ];
    for (const antwort of antworten) {
      assert.equal(antwort.status, 303, zurueck);
      assert.match(antwort.ziel, /^\/(?![/\\])[\x21-\x7e]*$/, `${zurueck} → ${antwort.ziel}`);
      assert.doesNotMatch(antwort.ziel, /boese|javascript/i, `${zurueck} → ${antwort.ziel}`);
    }
    const seite = await app.hole(`/wiedervorlagen/neu?kunde=1&zurueck=${encodeURIComponent(zurueck)}`);
    assert.doesNotMatch(seite.html, /boese\.example|javascript:/, zurueck);
  }
});

test('Rücksprungadressen mit Umlauten und Sonderzeichen ergeben eine gültige Umleitung', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'A GmbH' });
  await app.sende('/kunden/1/ansprechpartner', { nachname: 'Nowak' });
  const antwort = await app.sende('/ansprechpartner/1', { nachname: 'Nowak', zurueck: '/ansprechpartner?q=Małgorzata+Weiß' });
  assert.equal(antwort.status, 303);
  assert.equal(antwort.ziel, '/ansprechpartner?q=Ma%C5%82gorzata+Wei%C3%9F&ok=ansprechpartner-gespeichert');
  assert.equal((await app.hole(antwort.ziel)).status, 200);
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('ungewöhnliche Adressen bringen den Server nicht aus dem Tritt', async (t) => {
  const app = await starteApp(t);
  const host = `127.0.0.1:${app.port}`;
  const adressen = [
    '/kunden%0d%0aX-Eingeschleust:1/', '/%0d%0aLocation:https://boese.example/', '/%5Cboese.example/', '/\\boese.example/',
    '//boese.example/', '///', '/%', '/%zz', '/kunden/%00', '/kunden?q=%', '/kunden?seite=1e309', `/${'a/'.repeat(2000)}`,
    '/kunden/../../etc/passwd', 'http://boese.example/kunden', '*',
  ];
  for (const pfad of adressen) {
    const antwort = await app.roh({ pfad, kopf: { Host: host } });
    assert.ok([200, 308, 400, 404].includes(antwort.status), `${pfad} → ${antwort.status}`);
    assert.equal(antwort.kopf['x-eingeschleust'], undefined, pfad);
    if (antwort.status === 308) {
      assert.match(antwort.kopf.location, /^\/(?![/\\])[\x21-\x7e]*$/, `${pfad} → ${antwort.kopf.location}`);
      assert.doesNotMatch(antwort.kopf.location, /^\/(%5c|%2f)/i, `${pfad} → ${antwort.kopf.location}`);
    }
  }
  assert.equal((await app.hole('/')).status, 200, 'der Server antwortet weiter');
  assert.deepEqual(app.fehlerprotokoll, []);
});

test('ein unerwarteter Programmfehler ergibt eine Fehlerseite statt eines Absturzes', async (t) => {
  const app = await starteApp(t);
  await app.sende('/kunden', { firma: 'A GmbH' });
  app.db.exec('ALTER TABLE kunden RENAME TO kunden_weg');
  const antwort = await app.hole('/kunden');
  assert.equal(antwort.status, 500);
  assert.match(sichtbar(antwort.html), /Interner Fehler.*Es ist ein unerwarteter Fehler aufgetreten\./);
  assert.doesNotMatch(antwort.html, /no such table|SQLITE|at .*\.js:\d+/, 'keine technischen Einzelheiten nach außen');
  assert.equal(app.fehlerprotokoll.length, 1);
  assert.match(app.fehlerprotokoll[0], /no such table/, 'die Ursache steht im Protokoll');
  app.db.exec('ALTER TABLE kunden_weg RENAME TO kunden');
  assert.equal((await app.hole('/kunden')).status, 200, 'danach geht es normal weiter');
});

test('Schreibversuche auf statische Dateien und fremde Formularfelder bleiben folgenlos', async (t) => {
  const app = await starteApp(t);
  assert.equal((await app.sende('/static/css/crm.css', { x: '1' })).status, 405);
  // Felder, die das Formular gar nicht hat, werden übergangen.
  const antwort = await app.sende('/kunden', { firma: 'A GmbH', id: '999', kundennummer: 'K-1', erstellt_am: '2000-01-01', geaendert_am: 'x' });
  assert.equal(antwort.ziel, '/kunden/1?ok=kunde-angelegt');
  const kunde = kunden.finde(app.db, 1);
  assert.equal(kunde.kundennummer, 'K-10001');
  assert.notEqual(kunde.erstellt_am, '2000-01-01');
  // Mehrfach gesendete Felder: es zählt der erste Wert, nichts stürzt ab.
  const doppelt = await app.roh({
    methode: 'POST', pfad: '/kunden', kopf: { Host: `127.0.0.1:${app.port}`, Origin: app.basis, ...FORMULAR }, koerper: 'firma=Erste&firma=Zweite&status=aktiv&status=inaktiv',
  });
  assert.equal(doppelt.status, 303);
  assert.equal(kunden.finde(app.db, 2).firma, 'Erste');
});

test('abgebrochene und viel zu große Übertragungen sind kein Programmfehler', async (t) => {
  const app = await starteApp(t);
  const kopf =
    `POST /kunden HTTP/1.1\r\nHost: 127.0.0.1:${app.port}\r\nOrigin: ${app.basis}\r\n` +
    'Content-Type: application/x-www-form-urlencoded\r\n';

  // 1) Der Browser trennt mitten im Formular (Tab geschlossen, Netz weg).
  await new Promise((fertig, abgelehnt) => {
    const verbindung = net.connect(app.port, '127.0.0.1', () => {
      verbindung.write(`${kopf}Content-Length: 500\r\n\r\nfirma=Halb`);
      setTimeout(() => {
        verbindung.destroy();
        fertig();
      }, 60);
    });
    verbindung.on('error', abgelehnt);
  });

  // 2) Jemand sendet weit mehr als erlaubt: Die Verbindung wird getrennt statt weiter gelesen.
  await new Promise((fertig) => {
    const verbindung = net.connect(app.port, '127.0.0.1', () => {
      verbindung.write(`${kopf}Transfer-Encoding: chunked\r\n\r\n`);
      const block = Buffer.alloc(64 * 1024, 'x');
      const stueck = Buffer.concat([Buffer.from(`${block.length.toString(16)}\r\n`), block, Buffer.from('\r\n')]);
      let gesendet = 0;
      const sende = () => {
        while (gesendet < 3 * 1024 * 1024 && !verbindung.destroyed) {
          gesendet += block.length;
          if (!verbindung.write(stueck)) return verbindung.once('drain', sende);
        }
        return undefined;
      };
      sende();
    });
    verbindung.on('error', () => {});
    verbindung.on('close', fertig);
    setTimeout(() => verbindung.destroy(), 3000).unref();
  });

  await new Promise((weiter) => setTimeout(weiter, 150));
  assert.deepEqual(app.fehlerprotokoll, [], 'nichts davon steht als Fehler im Protokoll');
  assert.equal(kunden.anzahl(app.db), 0);
  assert.equal((await app.hole('/')).status, 200, 'das CRM läuft weiter');
  assert.equal((await app.sende('/kunden', { firma: 'Danach GmbH' })).status, 303);
});
