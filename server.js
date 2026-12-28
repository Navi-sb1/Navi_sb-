'use strict';

const os = require('node:os');
const { ladeKonfiguration, Konfigurationsfehler, HILFE } = require('./src/config');

const [hauptversion, nebenversion] = process.versions.node.split('.').map(Number);
if (hauptversion < 22 || (hauptversion === 22 && nebenversion < 13)) {
  console.error(`Das CRM braucht Node.js 22.13 oder neuer (installiert ist ${process.versions.node}). Download: https://nodejs.org`);
  process.exit(1);
}

let konfiguration;
try {
  konfiguration = ladeKonfiguration();
} catch (fehler) {
  if (!(fehler instanceof Konfigurationsfehler)) throw fehler;
  console.error(fehler.message);
  process.exit(1);
}
if (konfiguration.hilfe) {
  console.log(HILFE);
  process.exit(0);
}

const { oeffneDatenbank } = require('./src/db');
const { erstelleApp } = require('./src/app');

const db = oeffneDatenbank(konfiguration.datenbank);
const { server } = erstelleApp({ db, konfiguration });

server.on('error', (fehler) => {
  if (fehler.code === 'EADDRINUSE') {
    console.error(
      `Port ${konfiguration.port} ist bereits belegt – läuft das CRM schon? Sonst mit anderem Port starten: npm start -- --port 3001`,
    );
  } else if (fehler.code === 'EACCES' || fehler.code === 'EADDRNOTAVAIL') {
    console.error(`Unter ${konfiguration.host}:${konfiguration.port} kann das CRM nicht gestartet werden (${fehler.code}).`);
  } else {
    console.error(fehler);
  }
  process.exit(1);
});

/** Adressen dieses Rechners im Netz – das, was Kolleginnen und Kollegen im Browser eingeben. */
function netzadressen(port) {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((adresse) => adresse && adresse.family === 'IPv4' && !adresse.internal)
    .map((adresse) => `http://${adresse.address}:${port}`);
}

server.listen(konfiguration.port, konfiguration.host, () => {
  const { port } = server.address();
  const alleAdressen = ['0.0.0.0', '::'].includes(konfiguration.host);
  const host = konfiguration.host.includes(':') ? `[${konfiguration.host}]` : konfiguration.host;
  console.log(`CRM ${konfiguration.firmenname} läuft: http://${konfiguration.nurLokal || alleAdressen ? 'localhost' : host}:${port}`);
  if (alleAdressen) {
    const imNetz = netzadressen(port);
    if (imNetz.length > 0) console.log(`Im Netz erreichbar unter: ${imNetz.join(', ')}`);
  }
  console.log(`Datenbank: ${konfiguration.datenbank}`);
  if (konfiguration.passwort !== '') {
    console.log(`Anmeldung: Benutzer „${konfiguration.benutzer}“ mit dem Passwort aus CRM_PASSWORT`);
  } else if (konfiguration.hostnamen.length > 0) {
    console.log(
      `Achtung: CRM_HOSTNAMEN ist gesetzt, aber kein CRM_PASSWORT. Wer das CRM unter ${konfiguration.hostnamen.join(', ')} erreicht, ` +
        'braucht keine Anmeldung. Das ist nur richtig, wenn der vorgeschaltete Webserver die Anmeldung übernimmt.',
    );
  }
  console.log('Beenden mit Strg+C');
});

let beendet = false;
function beende() {
  if (beendet) return;
  beendet = true;
  console.log('\nCRM wird beendet …');
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  // Hängende Verbindungen halten das Beenden nicht auf.
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', beende);
process.on('SIGTERM', beende);
