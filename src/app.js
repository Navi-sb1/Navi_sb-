'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const fmt = require('./format');
const { Router } = require('./router');
const { HttpFehler } = require('./fehler');
const { seite, lokalesZiel } = require('./antwort');
const { fehlerSeite } = require('./views/fehler');

/** Größte Formulareingabe, die angenommen wird. Die Formulare selbst bleiben weit darunter. */
const MAX_FORMULAR_BYTES = 256 * 1024;

const DATEITYPEN = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Für jede HTML-Antwort. Die Seiten kommen ohne eingebettete Skripte und Stile
 * aus; die Richtlinie lässt deshalb nur Dateien der Anwendung selbst zu.
 */
const SEITENKOPF = {
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

/** Liest alle Dateien unter public/ einmal ein; die Prüfsumme dient als Versionskennung in der Adresse. */
function ladeStatischeDateien(verzeichnis, vorsilbe = '', dateien = new Map()) {
  for (const eintrag of fs.readdirSync(verzeichnis, { withFileTypes: true })) {
    const ziel = path.join(verzeichnis, eintrag.name);
    if (eintrag.isDirectory()) {
      ladeStatischeDateien(ziel, `${vorsilbe}/${eintrag.name}`, dateien);
    } else if (eintrag.isFile() && DATEITYPEN[path.extname(eintrag.name)]) {
      const inhalt = fs.readFileSync(ziel);
      dateien.set(`${vorsilbe}/${eintrag.name}`, {
        inhalt,
        typ: DATEITYPEN[path.extname(eintrag.name)],
        kennung: crypto.createHash('sha256').update(inhalt).digest('hex').slice(0, 12),
      });
    }
  }
  return dateien;
}

function schlicht(status, text, kopf = {}) {
  return { status, koerper: `${text}\n`, typ: 'text/plain; charset=utf-8', kopf };
}

/** Vergleich ohne Rückschluss über die Antwortzeit. */
function gleich(a, b) {
  const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

function angemeldet(kopfzeile, konfiguration) {
  const treffer = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(String(kopfzeile ?? ''));
  if (!treffer) return false;
  const klartext = Buffer.from(treffer[1], 'base64').toString('utf8');
  const trenner = klartext.indexOf(':');
  if (trenner === -1) return false;
  const benutzerPasst = gleich(klartext.slice(0, trenner), konfiguration.benutzer);
  const passwortPasst = gleich(klartext.slice(trenner + 1), konfiguration.passwort);
  return benutzerPasst && passwortPasst;
}

/** Hostname ohne Port aus der Host-Kopfzeile; IPv6-Adressen stehen in eckigen Klammern. */
function hostname(kopfzeile) {
  const text = String(kopfzeile ?? '').toLowerCase();
  if (text.startsWith('[')) return text.slice(0, text.indexOf(']') + 1);
  return text.split(':')[0];
}

/**
 * Schutz vor fremden Seiten, die im Browser des Nutzers Formulare an das CRM
 * schicken (CSRF): Der Browser sagt selbst, woher eine Anfrage stammt – aktuelle
 * Browser mit Sec-Fetch-Site, sonst mit Origin, ältere zumindest mit Referer.
 * Fehlen alle drei Angaben, kommt die Anfrage nicht aus einem Formular des CRM
 * und wird ebenfalls abgelehnt.
 *
 * @param {string[]} hostnamen  weitere Namen, unter denen das CRM aufgerufen wird (CRM_HOSTNAMEN):
 *                              Hinter einem vorgeschalteten Webserver nennt der Host-Kopf oft nur dessen Ziel.
 */
function vonFremderSeite(req, hostnamen = []) {
  const herkunft = req.headers['sec-fetch-site'];
  if (herkunft !== undefined) return herkunft !== 'same-origin' && herkunft !== 'none';
  const quelle = req.headers.origin ?? req.headers.referer;
  if (quelle === undefined) return true;
  try {
    const host = new URL(quelle).host;
    return host !== req.headers.host && !hostnamen.includes(hostname(host));
  } catch {
    return true;
  }
}

function leseFormular(req) {
  return new Promise((erfuellt, abgelehnt) => {
    const typ = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (typ !== 'application/x-www-form-urlencoded') {
      req.resume();
      abgelehnt(new HttpFehler(415, 'Dieses Format wird nicht unterstützt.'));
      return;
    }
    const teile = [];
    let groesse = 0;
    let zuGross = Number(req.headers['content-length'] ?? 0) > MAX_FORMULAR_BYTES;
    req.on('data', (teil) => {
      groesse += teil.length;
      if (groesse > MAX_FORMULAR_BYTES) zuGross = true;
      if (!zuGross) teile.push(teil);
      // Wer weit über das Erlaubte hinaus sendet, wird getrennt statt weiter gelesen.
      if (groesse > 8 * MAX_FORMULAR_BYTES) req.destroy();
    });
    req.on('end', () => {
      if (zuGross) abgelehnt(new HttpFehler(413, 'Die Eingabe ist zu groß.'));
      else erfuellt(new URLSearchParams(Buffer.concat(teile).toString('utf8')));
    });
    // Bricht der Browser die Übertragung ab, ist das kein Fehler des Programms.
    req.on('error', () => abgelehnt(new HttpFehler(400, 'Die Übertragung wurde abgebrochen.')));
    req.on('close', () => abgelehnt(new HttpFehler(400, 'Die Übertragung wurde abgebrochen.')));
  });
}

/**
 * Baut die Anwendung.
 *
 * @param {object} optionen
 * @param {import('node:sqlite').DatabaseSync} optionen.db
 * @param {object} optionen.konfiguration  siehe config.js
 * @param {() => Date} [optionen.uhr]      liefert „jetzt“; in Tests austauschbar
 * @param {{info: Function, error: Function}} [optionen.protokoll]
 */
function erstelleApp({ db, konfiguration, uhr = () => new Date(), protokoll = console }) {
  const router = new Router();
  require('./routen/uebersicht')(router);
  require('./routen/kunden')(router);
  require('./routen/ansprechpartner')(router);
  require('./routen/verkaufschancen')(router);
  require('./routen/wiedervorlagen')(router);

  const dateien = ladeStatischeDateien(path.join(__dirname, '..', 'public'));
  const statisch = (pfad) => {
    const datei = dateien.get(pfad);
    return datei ? `/static${pfad}?v=${datei.kennung}` : `/static${pfad}`;
  };

  function statischeAntwort(pfad, query) {
    const datei = dateien.get(pfad.slice('/static'.length));
    if (!datei) return schlicht(404, 'Datei nicht gefunden.');
    const unveraenderlich = query.get('v') === datei.kennung;
    return {
      status: 200,
      koerper: datei.inhalt,
      typ: datei.typ,
      kopf: {
        'Cache-Control': unveraenderlich ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    };
  }

  async function verarbeite(req) {
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
      return schlicht(405, 'Diese Methode wird nicht unterstützt.', { Allow: 'GET, HEAD, POST' });
    }
    // Läuft das CRM nur auf diesem Rechner, muss es auch unter einem lokalen Namen angesprochen
    // werden. Das verhindert, dass eine fremde Internetseite es über einen eigenen
    // Namen erreicht, der auf 127.0.0.1 zeigt (DNS-Rebinding).
    if (
      konfiguration.nurLokal &&
      !['localhost', '127.0.0.1', '[::1]', ...(konfiguration.hostnamen ?? [])].includes(hostname(req.headers.host))
    ) {
      return schlicht(421, 'Das CRM ist nur unter http://localhost erreichbar.');
    }
    if (konfiguration.passwort !== '' && !angemeldet(req.headers.authorization, konfiguration)) {
      if (req.headers.authorization !== undefined) await new Promise((weiter) => setTimeout(weiter, 400));
      return schlicht(401, 'Anmeldung erforderlich.', { 'WWW-Authenticate': 'Basic realm="CRM", charset="UTF-8"' });
    }

    const trenner = req.url.indexOf('?');
    const pfadRoh = trenner === -1 ? req.url : req.url.slice(0, trenner);
    const query = new URLSearchParams(trenner === -1 ? '' : req.url.slice(trenner + 1));
    let pfad;
    try {
      pfad = decodeURIComponent(pfadRoh);
    } catch {
      return schlicht(400, 'Ungültige Adresse.');
    }
    const lesend = req.method !== 'POST';

    if (pfad.startsWith('/static/')) {
      return lesend ? statischeAntwort(pfad, query) : schlicht(405, 'Nur lesender Zugriff.', { Allow: 'GET, HEAD' });
    }
    if (lesend && pfadRoh.length > 1 && pfadRoh.endsWith('/') && /^[/A-Za-z0-9._~-]+$/.test(pfadRoh)) {
      // „/kunden/“ → „/kunden“. Nur für schlichte Pfade, wie die Anwendung sie selbst verwendet:
      // Kodierte Zeichen (%0D%0A, %5C …) haben in einer Umleitung nichts verloren.
      const ziel = lokalesZiel(`${pfadRoh.replace(/\/+$/, '')}${trenner === -1 ? '' : req.url.slice(trenner)}`);
      if (ziel !== '') return { status: 308, ziel };
    }

    const jetzt = uhr();
    const ctx = {
      db,
      konfiguration,
      jetzt,
      heute: fmt.heuteLokal(jetzt),
      pfad,
      query,
      formular: new URLSearchParams(),
      parameter: {},
      statisch,
    };

    try {
      const treffer = router.finde(lesend ? 'GET' : 'POST', pfad);
      if (treffer === null) {
        throw new HttpFehler(404, 'Diese Seite gibt es nicht. Vielleicht wurde der Datensatz inzwischen gelöscht.');
      }
      if (!treffer.behandler) {
        const antwort = seite(
          fehlerSeite(ctx, { status: 405, meldung: 'Diese Aktion lässt sich so nicht aufrufen. Bitte die Schaltflächen der Anwendung benutzen.' }),
          405,
        );
        antwort.kopf = { Allow: treffer.erlaubt.includes('GET') ? 'GET, HEAD' : treffer.erlaubt.join(', ') };
        return antwort;
      }
      if (!lesend) {
        if (vonFremderSeite(req, konfiguration.hostnamen)) {
          req.resume();
          return schlicht(
            403,
            'Die Anfrage kam nicht aus dem CRM selbst und wurde abgelehnt. Läuft das CRM hinter einem ' +
              'vorgeschalteten Webserver, muss dessen Name in CRM_HOSTNAMEN stehen.',
          );
        }
        ctx.formular = await leseFormular(req);
      }
      ctx.parameter = treffer.parameter;
      return await treffer.behandler(ctx);
    } catch (fehler) {
      if (fehler instanceof HttpFehler) {
        return seite(fehlerSeite(ctx, { status: fehler.status, meldung: fehler.message, zurueck: fehler.zurueck }), fehler.status);
      }
      protokoll.error(`Fehler bei ${req.method} ${pfad}:`, fehler);
      return seite(
        fehlerSeite(ctx, {
          status: 500,
          meldung: 'Es ist ein unerwarteter Fehler aufgetreten. Falls gerade etwas gespeichert werden sollte: Es wurde nicht gespeichert. Bitte erneut versuchen.',
        }),
        500,
      );
    }
  }

  function sende(req, res, antwort) {
    if (antwort.ziel !== undefined) {
      res.writeHead(antwort.status, { ...SEITENKOPF, Location: antwort.ziel, 'Content-Length': 0 });
      res.end();
      return;
    }
    const koerper = Buffer.isBuffer(antwort.koerper) ? antwort.koerper : Buffer.from(antwort.koerper, 'utf8');
    const html = antwort.typ === undefined;
    res.writeHead(antwort.status, {
      ...(html ? SEITENKOPF : { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }),
      'Content-Type': antwort.typ ?? 'text/html; charset=utf-8',
      'Content-Length': koerper.length,
      ...antwort.kopf,
    });
    res.end(req.method === 'HEAD' ? undefined : koerper);
  }

  async function bearbeite(req, res) {
    const beginn = process.hrtime.bigint();
    let antwort;
    try {
      antwort = await verarbeite(req);
      if (res.destroyed || res.writableEnded) return;
      sende(req, res, antwort);
    } catch (fehler) {
      // Nichts, was bei einer einzelnen Anfrage schiefgeht, darf das Programm beenden.
      protokoll.error(`Fehler bei ${req.method} ${req.url}:`, fehler);
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      antwort = schlicht(500, 'Interner Fehler.');
      sende(req, res, antwort);
    }
    if (!req.url.startsWith('/static/')) {
      const dauer = Number(process.hrtime.bigint() - beginn) / 1e6;
      protokoll.info(`${req.method} ${req.url.split('?')[0]} ${antwort.status} ${dauer.toFixed(1)} ms`);
    }
  }

  return { bearbeite, server: http.createServer(bearbeite), statisch };
}

module.exports = { erstelleApp, MAX_FORMULAR_BYTES };
