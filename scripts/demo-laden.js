'use strict';

/**
 * Lädt zehn frei erfundene Beispielkunden in eine leere Datenbank:
 *   npm run demo                       (in data/crm.sqlite)
 *   npm run demo -- --db data/demo.sqlite
 */
const { ladeKonfiguration, Konfigurationsfehler } = require('../src/config');
const { oeffneDatenbank } = require('../src/db');
const kunden = require('../src/domain/kunden');
const { ladeDemodaten } = require('../demo/laden');

let konfiguration;
try {
  konfiguration = ladeKonfiguration(undefined, undefined, { nurDatenbank: true });
} catch (fehler) {
  if (!(fehler instanceof Konfigurationsfehler)) throw fehler;
  console.error(fehler.message);
  process.exit(1);
}

const db = oeffneDatenbank(konfiguration.datenbank);
try {
  const vorhanden = kunden.anzahl(db);
  if (vorhanden > 0) {
    console.error(
      `In ${konfiguration.datenbank} stehen bereits ${vorhanden} Kunden. Beispieldaten werden nur in eine leere ` +
        'Datenbank geladen, damit nichts vermischt wird.\nZum Ausprobieren eine eigene Datei verwenden:\n' +
        '  npm run demo -- --db data/demo.sqlite\n  npm start -- --db data/demo.sqlite',
    );
    process.exitCode = 1;
  } else {
    const zaehler = ladeDemodaten(db);
    console.log(
      `Beispieldaten geladen in ${konfiguration.datenbank}: ${zaehler.kunden} Kunden, ${zaehler.ansprechpartner} Ansprechpartner, ` +
        `${zaehler.verkaufschancen} Verkaufschancen, ${zaehler.wiedervorlagen} Wiedervorlagen. Alle Angaben sind frei erfunden.`,
    );
  }
} finally {
  db.close();
}
