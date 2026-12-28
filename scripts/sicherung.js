'use strict';

/**
 * Sichert die Datenbank in eine neue Datei – auch während das CRM läuft:
 *   npm run sicherung                  (nach data/sicherungen/)
 *   npm run sicherung -- --db <datei>
 *
 * Die Datenbank wird dabei nur gelesen. Eine vorhandene Sicherung wird nie überschrieben.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ladeKonfiguration, Konfigurationsfehler } = require('../src/config');
require('../src/db'); // unterdrückt den Hinweis, dass die SQLite-Anbindung von Node.js als experimentell gilt
const { DatabaseSync } = require('node:sqlite');

let konfiguration;
try {
  konfiguration = ladeKonfiguration(undefined, undefined, { nurDatenbank: true });
} catch (fehler) {
  if (!(fehler instanceof Konfigurationsfehler)) throw fehler;
  console.error(fehler.message);
  process.exit(1);
}

if (!fs.existsSync(konfiguration.datenbank)) {
  console.error(`Es gibt noch keine Datenbank unter ${konfiguration.datenbank} – nichts zu sichern.`);
  process.exit(1);
}

const zeit = new Date();
const zwei = (zahl) => String(zahl).padStart(2, '0');
const stempel =
  `${zeit.getFullYear()}-${zwei(zeit.getMonth() + 1)}-${zwei(zeit.getDate())}` +
  `_${zwei(zeit.getHours())}${zwei(zeit.getMinutes())}${zwei(zeit.getSeconds())}`;
const ordner = path.join(path.dirname(konfiguration.datenbank), 'sicherungen');

/**
 * Legt die Zieldatei leer an. Zwei Sicherungen in derselben Sekunde bekommen verschiedene Namen
 * (…_2, …_3): Das Anlegen scheitert, wenn es die Datei schon gibt – so schreibt nie ein zweiter
 * Lauf in dieselbe Datei, und eine vorhandene Sicherung wird nie überschrieben.
 */
function reserviere() {
  fs.mkdirSync(ordner, { recursive: true });
  for (let nummer = 1; nummer <= 50; nummer += 1) {
    const ziel = path.join(ordner, `crm_${stempel}${nummer === 1 ? '' : `_${nummer}`}.sqlite`);
    try {
      fs.closeSync(fs.openSync(ziel, 'wx'));
      return ziel;
    } catch (fehler) {
      if (fehler.code !== 'EEXIST') throw fehler;
    }
  }
  throw new Error(`In ${ordner} ließ sich kein freier Dateiname finden.`);
}

function sichere(ziel) {
  const db = new DatabaseSync(konfiguration.datenbank, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    // VACUUM INTO schreibt einen in sich stimmigen Stand, auch wenn gerade gearbeitet wird.
    db.prepare('VACUUM INTO ?').run(ziel);
  } finally {
    db.close();
  }
}

/** Die Kopie muss sich öffnen lassen und in sich stimmig sein. */
function pruefe(datei) {
  const kopie = new DatabaseSync(datei, { readOnly: true });
  try {
    const befund = kopie.prepare('PRAGMA integrity_check').get();
    if (Object.values(befund ?? {})[0] !== 'ok') throw new Error('Die Prüfung der Kopie meldet Fehler.');
    return kopie.prepare('SELECT COUNT(*) AS anzahl FROM kunden').get().anzahl;
  } finally {
    kopie.close();
  }
}

let ziel = null;
try {
  ziel = reserviere();
  sichere(ziel);
  const kunden = pruefe(ziel);
  console.log(
    `Sicherung geschrieben und geprüft: ${ziel} (${Math.round(fs.statSync(ziel).size / 1024)} KB, ${kunden} ${kunden === 1 ? 'Kunde' : 'Kunden'})`,
  );
  console.log('Wiederherstellen: CRM beenden und die Sicherung an die Stelle der Datenbankdatei kopieren.');
} catch (fehler) {
  // Eine unvollständige oder ungeprüfte Datei soll niemand für eine Sicherung halten.
  if (ziel !== null) {
    for (const rest of [ziel, `${ziel}-journal`]) fs.rmSync(rest, { force: true });
  }
  console.error(`Die Sicherung ist fehlgeschlagen: ${fehler?.message ?? fehler}`);
  console.error('Es wurde keine Sicherungsdatei geschrieben.');
  process.exit(1);
}
