'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKonfiguration, Konfigurationsfehler, WURZEL } = require('../../src/config');

test('Vorgaben: nur dieser Rechner, Port 3000, Datenbank unter data/', () => {
  const k = ladeKonfiguration([], {});
  assert.equal(k.port, 3000);
  assert.equal(k.host, '127.0.0.1');
  assert.equal(k.nurLokal, true);
  assert.equal(k.datenbank, path.join(WURZEL, 'data', 'crm.sqlite'));
  assert.equal(k.firmenname, 'MAG Metall GmbH');
  assert.equal(k.benutzer, 'crm');
  assert.equal(k.passwort, '');
  assert.deepEqual(k.hostnamen, []);
  assert.equal(k.hilfe, false);
});

test('Optionen haben Vorrang vor Umgebungsvariablen', () => {
  const k = ladeKonfiguration(['--port', '4000', '--db', '/tmp/x.sqlite'], { PORT: '5000', CRM_DB: '/tmp/y.sqlite', CRM_FIRMA: ' Beispiel AG ' });
  assert.equal(k.port, 4000);
  assert.equal(k.datenbank, '/tmp/x.sqlite');
  assert.equal(k.firmenname, 'Beispiel AG');
  assert.equal(ladeKonfiguration([], { PORT: '5000' }).port, 5000);
});

test('ungültige Ports und unbekannte Optionen werden mit verständlicher Meldung abgelehnt', () => {
  for (const port of ['abc', '70000', '-1', '3000.5', '']) {
    assert.throws(() => ladeKonfiguration(['--port', port], {}), Konfigurationsfehler, `Port „${port}“`);
  }
  assert.throws(() => ladeKonfiguration(['--gibtsnicht'], {}), Konfigurationsfehler);
  assert.throws(() => ladeKonfiguration(['--port'], {}), Konfigurationsfehler);
  assert.equal(ladeKonfiguration(['--port', '0'], {}).port, 0, 'Port 0 = freier Port, für Tests');
});

test('im Netzwerk erreichbar nur mit Passwort', () => {
  assert.throws(() => ladeKonfiguration(['--host', '0.0.0.0'], {}), /CRM_PASSWORT/);
  assert.throws(() => ladeKonfiguration([], { CRM_HOST: '192.168.1.20' }), Konfigurationsfehler);
  const k = ladeKonfiguration(['--host', '0.0.0.0'], { CRM_PASSWORT: 'geheim', CRM_BENUTZER: 'vertrieb' });
  assert.equal(k.nurLokal, false);
  assert.equal(k.passwort, 'geheim');
  assert.equal(k.benutzer, 'vertrieb');
  assert.equal(ladeKonfiguration(['--host', 'localhost'], {}).nurLokal, true);
  assert.equal(ladeKonfiguration(['--host', '::1'], {}).nurLokal, true);
});

test('zusätzliche Hostnamen und Hilfe', () => {
  assert.deepEqual(ladeKonfiguration([], { CRM_HOSTNAMEN: ' CRM.firma.example , intern ' }).hostnamen, ['crm.firma.example', 'intern']);
  assert.equal(ladeKonfiguration(['--hilfe'], {}).hilfe, true);
  assert.equal(ladeKonfiguration(['-h'], {}).hilfe, true);
});

test('Skripte, die nur die Datenbank brauchen, scheitern nicht an den Einstellungen für den Netzbetrieb', () => {
  // Die Datensicherung läuft z. B. zeitgesteuert mit der Umgebung des Servers, aber ohne dessen Passwort.
  const umgebung = { CRM_HOST: '0.0.0.0', CRM_DB: '/tmp/x/crm.sqlite' };
  assert.throws(() => ladeKonfiguration([], umgebung), /CRM_PASSWORT/);
  const k = ladeKonfiguration([], umgebung, { nurDatenbank: true });
  assert.equal(k.datenbank, '/tmp/x/crm.sqlite');
  assert.throws(() => ladeKonfiguration(['--gibt-es-nicht'], {}, { nurDatenbank: true }), Konfigurationsfehler);
});
