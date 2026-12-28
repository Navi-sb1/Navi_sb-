'use strict';

/** Die Befehle neben dem Server: Beispieldaten laden (npm run demo) und Datensicherung (npm run sicherung). */

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { oeffneDatenbank } = require('../../src/db');
const kunden = require('../../src/domain/kunden');

const WURZEL = path.join(__dirname, '..', '..');
/** Einstellungen des eigenen CRM sollen keinen Testlauf beeinflussen. */
const UMGEBUNG = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CRM_') && name !== 'PORT'));

function ordnerFuer(t) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-skripte-'));
  t.after(() => fs.rmSync(ordner, { recursive: true, force: true }));
  return ordner;
}

const starte = (skript, argumente, umgebung = {}) =>
  spawnSync(process.execPath, [path.join('scripts', skript), ...argumente], { cwd: WURZEL, env: { ...UMGEBUNG, ...umgebung }, encoding: 'utf8' });

const pruefsumme = (datei) => crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex');

function mitBeispieldaten(t) {
  const ordner = ordnerFuer(t);
  const datenbank = path.join(ordner, 'crm.sqlite');
  const lauf = starte('demo-laden.js', ['--db', datenbank]);
  assert.equal(lauf.status, 0, lauf.stderr);
  return { ordner, datenbank, sicherungen: path.join(ordner, 'sicherungen') };
}

test('Beispieldaten: zehn Kunden in eine leere Datenbank – und nur in eine leere', (t) => {
  const { datenbank } = mitBeispieldaten(t);
  const db = oeffneDatenbank(datenbank);
  assert.equal(kunden.anzahl(db), 10);
  db.close();

  const nochmal = starte('demo-laden.js', ['--db', datenbank]);
  assert.equal(nochmal.status, 1);
  assert.match(nochmal.stderr, /stehen bereits 10 Kunden/);
  assert.doesNotMatch(nochmal.stderr, /\n\s+at /, 'eine Meldung, kein Programmabbruch mit Aufrufliste');
});

test('Datensicherung: vollständige Kopie, die Datenbank selbst bleibt unverändert', (t) => {
  const { datenbank, sicherungen } = mitBeispieldaten(t);
  const vorher = pruefsumme(datenbank);
  const lauf = starte('sicherung.js', ['--db', datenbank]);
  assert.equal(lauf.status, 0, lauf.stderr);
  assert.match(lauf.stdout, /Sicherung geschrieben und geprüft: .*crm_\d{4}-\d{2}-\d{2}_\d{6}\.sqlite \(\d+ KB, 10 Kunden\)/);
  assert.equal(pruefsumme(datenbank), vorher, 'die Sicherung liest nur');

  // Wiederherstellen wie in der Anleitung: Sicherung an die Stelle der Datenbank kopieren, CRM damit öffnen.
  const [datei] = fs.readdirSync(sicherungen);
  const wiederhergestellt = path.join(path.dirname(datenbank), 'wiederhergestellt.sqlite');
  fs.copyFileSync(path.join(sicherungen, datei), wiederhergestellt);
  const db = oeffneDatenbank(wiederhergestellt);
  t.after(() => db.close());
  assert.equal(kunden.anzahl(db), 10);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ansprechpartner').get().n, 15);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM verkaufschancen').get().n, 15);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wiedervorlagen').get().n, 16);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.deepEqual(kunden.suche(db, { q: 'österle' }).eintraege.map((kunde) => kunde.kundennummer), ['K-10001']);
});

test('Datensicherung: mehrere Läufe in derselben Sekunde ergeben je eine eigene Datei', async (t) => {
  const { datenbank, sicherungen } = mitBeispieldaten(t);
  const laeufe = await Promise.all(
    [1, 2, 3, 4, 5, 6].map(
      () =>
        new Promise((fertig) => {
          const kind = spawn(process.execPath, [path.join('scripts', 'sicherung.js'), '--db', datenbank], { cwd: WURZEL, env: UMGEBUNG });
          let fehlerausgabe = '';
          kind.stderr.on('data', (teil) => {
            fehlerausgabe += teil;
          });
          kind.on('exit', (status) => fertig({ status, fehlerausgabe }));
        }),
    ),
  );
  for (const lauf of laeufe) assert.equal(lauf.status, 0, lauf.fehlerausgabe);
  const dateien = fs.readdirSync(sicherungen);
  assert.equal(dateien.length, 6, dateien.join(', '));
  for (const datei of dateien) {
    const db = oeffneDatenbank(path.join(sicherungen, datei));
    assert.equal(kunden.anzahl(db), 10, datei);
    db.close();
  }
});

test('Datensicherung läuft auch mit den Netz-Einstellungen des Servers, ohne dessen Passwort zu kennen', (t) => {
  // So startet sie z. B. ein zeitgesteuerter Auftrag, der die Umgebung des Servers übernimmt.
  const { datenbank, sicherungen } = mitBeispieldaten(t);
  const lauf = starte('sicherung.js', [], { CRM_HOST: '0.0.0.0', CRM_DB: datenbank });
  assert.equal(lauf.status, 0, lauf.stderr);
  assert.equal(fs.readdirSync(sicherungen).length, 1);
});

test('Datensicherung meldet verständlich, wenn es nichts zu sichern gibt', (t) => {
  const ordner = ordnerFuer(t);
  const fehlt = starte('sicherung.js', ['--db', path.join(ordner, 'gibt-es-nicht.sqlite')]);
  assert.equal(fehlt.status, 1);
  assert.match(fehlt.stderr, /Es gibt noch keine Datenbank unter .*gibt-es-nicht\.sqlite – nichts zu sichern\./);
  assert.equal(fs.existsSync(path.join(ordner, 'gibt-es-nicht.sqlite')), false, 'es wird auch keine leere Datenbank angelegt');

  const kaputt = path.join(ordner, 'kaputt.sqlite');
  fs.writeFileSync(kaputt, crypto.randomBytes(4096));
  const lauf = starte('sicherung.js', ['--db', kaputt]);
  assert.equal(lauf.status, 1);
  assert.match(lauf.stderr, /^Die Sicherung ist fehlgeschlagen: /);
  assert.doesNotMatch(lauf.stderr, /\n\s+at /, 'eine Meldung, kein Programmabbruch mit Aufrufliste');
});

test('Datensicherung: scheitert sie an einer beschädigten Datenbank, bleibt keine halbe Sicherungsdatei zurück', (t) => {
  const { datenbank, sicherungen } = mitBeispieldaten(t);
  // Gültiger Anfang, danach überschriebene Seiten – so sieht eine Datei nach einem Plattenfehler aus.
  const inhalt = fs.readFileSync(datenbank);
  inhalt.fill(0x5a, 4096 * 3);
  fs.writeFileSync(datenbank, inhalt);
  const lauf = starte('sicherung.js', ['--db', datenbank]);
  assert.equal(lauf.status, 1);
  assert.match(lauf.stderr, /^Die Sicherung ist fehlgeschlagen: .*\nEs wurde keine Sicherungsdatei geschrieben\./);
  assert.deepEqual(fs.readdirSync(sicherungen), [], 'nichts, was jemand für eine Sicherung halten könnte');
});
