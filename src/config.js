'use strict';

const path = require('node:path');
const { parseArgs } = require('node:util');

const WURZEL = path.join(__dirname, '..');
const LOKALE_ADRESSEN = ['127.0.0.1', 'localhost', '::1'];

const HILFE = `CRM starten:  node server.js [Optionen]

  --port <nummer>   Port (Vorgabe 3000, sonst Umgebungsvariable PORT)
  --host <adresse>  Adresse, an der das CRM lauscht (Vorgabe 127.0.0.1 = nur dieser Rechner)
  --db <datei>      Datenbankdatei (Vorgabe data/crm.sqlite)
  --hilfe           diese Hilfe

Umgebungsvariablen:
  PORT, CRM_HOST, CRM_DB   wie die Optionen oben
  CRM_FIRMA                Firmenname in der Kopfzeile (Vorgabe „MAG Metall GmbH“)
  CRM_BENUTZER             Benutzername für die Anmeldung (Vorgabe „crm“)
  CRM_PASSWORT             Passwort für die Anmeldung; Pflicht, sobald das CRM
                           nicht nur auf diesem Rechner erreichbar ist
  CRM_HOSTNAMEN            weitere Namen, unter denen das CRM angesprochen werden darf,
                           durch Komma getrennt (nur hinter einem Reverse-Proxy nötig)
`;

class Konfigurationsfehler extends Error {}

/**
 * @param {object} [optionen]
 * @param {boolean} [optionen.nurDatenbank]  für Skripte, die nur die Datenbank brauchen (Sicherung,
 *        Beispieldaten): Die Einstellungen für den Netzbetrieb werden dann nicht geprüft.
 */
function ladeKonfiguration(argumente = process.argv.slice(2), umgebung = process.env, { nurDatenbank = false } = {}) {
  let werte;
  try {
    ({ values: werte } = parseArgs({
      args: argumente,
      options: {
        port: { type: 'string' },
        host: { type: 'string' },
        db: { type: 'string' },
        hilfe: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (fehler) {
    throw new Konfigurationsfehler(`Unbekannte oder unvollständige Option (${fehler.message}).\n\n${HILFE}`);
  }

  const portText = String(werte.port ?? umgebung.PORT ?? '3000');
  if (!/^\d{1,5}$/.test(portText) || Number(portText) > 65535) {
    throw new Konfigurationsfehler(`„${portText}“ ist kein gültiger Port (0–65535).`);
  }
  const host = String(werte.host ?? umgebung.CRM_HOST ?? '127.0.0.1');
  const passwort = String(umgebung.CRM_PASSWORT ?? '');
  const nurLokal = LOKALE_ADRESSEN.includes(host);
  if (!nurLokal && passwort === '' && !nurDatenbank) {
    throw new Konfigurationsfehler(
      `Mit --host ${host} ist das CRM auch von anderen Rechnern aus erreichbar. Dafür muss ein Passwort ` +
        'gesetzt sein (Umgebungsvariable CRM_PASSWORT), sonst könnte jeder im Netz die Kundendaten lesen und ändern.',
    );
  }

  return {
    hilfe: Boolean(werte.hilfe || werte.help),
    port: Number(portText),
    host,
    nurLokal,
    datenbank: path.resolve(String(werte.db ?? umgebung.CRM_DB ?? path.join(WURZEL, 'data', 'crm.sqlite'))),
    firmenname: String(umgebung.CRM_FIRMA ?? '').trim() || 'MAG Metall GmbH',
    benutzer: String(umgebung.CRM_BENUTZER ?? '').trim() || 'crm',
    passwort,
    hostnamen: String(umgebung.CRM_HOSTNAMEN ?? '')
      .split(',')
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  };
}

module.exports = { ladeKonfiguration, Konfigurationsfehler, HILFE, WURZEL };
