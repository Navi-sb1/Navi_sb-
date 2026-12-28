#!/usr/bin/env node
'use strict';

/**
 * Abnahmetest im Browser.
 *
 * Startet das CRM als echten Prozess mit einer leeren Datenbank und führt die
 * Kernabläufe über die Oberfläche durch – mit den zehn fiktiven Kunden aus
 * demo/demodaten.js:
 *
 *   A  Kunden anlegen          F  Fällige Wiedervorlagen
 *   B  Kunden bearbeiten       G  Löschen
 *   C  Kunden suchen           H  Daten bleiben nach Neustart erhalten
 *   D  Ansprechpartner         I  Qualität (Sicherheit, Bedienbarkeit, Mobilansicht)
 *   E  Verkaufschancen durch die definierten Status
 *
 * Die erwarteten Ergebnisse stehen hier ausgeschrieben und werden nicht aus dem
 * Programm abgeleitet – sonst würde der Test nur bestätigen, was das Programm tut.
 *
 * Aufruf:  npm run test:e2e        (benötigt Playwright mit Chromium)
 * Ergebnis: tests/ergebnisse/abnahme.json und Bildschirmfotos in tests/ergebnisse/bilder/
 */

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
require('../../src/db'); // unterdrückt den Hinweis, dass die SQLite-Anbindung von Node.js als experimentell gilt
const { DatabaseSync } = require('node:sqlite');

let chromium;
let playwrightVersion = '';
try {
  ({ chromium } = require('playwright'));
  playwrightVersion = require('playwright/package.json').version;
} catch {
  console.error(
    'Für den Browsertest wird Playwright benötigt:\n  npm install --no-save playwright\n  npx playwright install chromium\n' +
      'Die übrigen Tests (npm test) laufen ohne zusätzliche Pakete.',
  );
  process.exit(2);
}

const { KUNDEN } = require('../../demo/demodaten');

const WURZEL = path.join(__dirname, '..', '..');
const ERGEBNISSE = path.join(WURZEL, 'tests', 'ergebnisse');
const BILDER = path.join(ERGEBNISSE, 'bilder');

/** Die Prüfgruppen; der Buchstabe steht am Anfang jeder Prüfnummer. */
const GRUPPEN = {
  A: 'Kunden anlegen',
  B: 'Kunden bearbeiten',
  C: 'Kunden suchen',
  D: 'Ansprechpartner pflegen',
  E: 'Verkaufschancen durch die definierten Status führen',
  F: 'Fällige Wiedervorlagen sehen',
  G: 'Löschen',
  H: 'Neustart und Datensicherung',
  I: 'Sicherheit, Bedienbarkeit und Gestaltung',
};

// ── Erwartete Regeln und Ergebnisse (unabhängig vom Programm aufgeschrieben) ──

/** Die definierten Status und die jeweils erlaubten nächsten Status. */
const ERLAUBT = {
  neu: ['qualifiziert', 'verloren'],
  qualifiziert: ['angebot', 'neu', 'verloren'],
  angebot: ['verhandlung', 'gewonnen', 'qualifiziert', 'verloren'],
  verhandlung: ['gewonnen', 'angebot', 'verloren'],
  gewonnen: ['verhandlung'],
  verloren: ['neu'],
};
const STATUSNAME = { neu: 'Neu', qualifiziert: 'Qualifiziert', angebot: 'Angebot', verhandlung: 'Verhandlung', gewonnen: 'Gewonnen', verloren: 'Verloren' };

/** Welcher Wechsel je Status als Hauptaktion (rote Schaltfläche) angeboten wird. */
const REGELSCHRITT = { neu: 'qualifiziert', qualifiziert: 'angebot', angebot: 'verhandlung', verhandlung: 'gewonnen', gewonnen: null, verloren: null };

/** Pipeline, nachdem alle 15 Verkaufschancen durch ihre Status geführt wurden. */
const PIPELINE_ERWARTET = {
  neu: { anzahl: 3, summe: '23.150 €' },
  qualifiziert: { anzahl: 2, summe: '46.650 €' },
  angebot: { anzahl: 3, summe: '86.500 €' },
  verhandlung: { anzahl: 3, summe: '235.800 €' },
  gewonnen: { anzahl: 2, summe: '93.550 €' },
  verloren: { anzahl: 2, summe: '7.680 €' },
};

/** Fällige Wiedervorlagen in der erwarteten Reihenfolge (am längsten überfällig zuerst). */
const FAELLIG_ERWARTET = [
  ['Auftragsbestätigung Verbundplatten versenden', 'überfällig seit 5 Tagen'],
  ['Angebot Rahmenvertrag nachfassen', 'überfällig seit 3 Tagen'],
  ['Gegenangebot Jahresbedarf prüfen', 'überfällig seit 2 Tagen'],
  ['Muster und Werkszeugnisse zusenden', 'überfällig seit gestern'],
  ['Liefertermin Sonderformat bestätigen', 'heute fällig'],
  ['Entscheidung Behälterserie abfragen', 'heute fällig'],
];
const BALD_ERWARTET = [
  ['Erstbesuch vereinbaren', 'morgen fällig'],
  ['Preisgespräch Hallenneubau vorbereiten', 'in 2 Tagen fällig'],
  ['Zeichnung Konsolen anfordern', 'in 3 Tagen fällig'],
  ['Musterbleche abholen lassen', 'in 4 Tagen fällig'],
  ['Bedarf und Mengen telefonisch klären', 'in 5 Tagen fällig'],
  ['Kalkulation Unterkonstruktion besprechen', 'in 6 Tagen fällig'],
];

const F = {
  oesterle: 'Österle Feinblech KG',
  brueckner: 'Brückner & Söhne Stahlbau GmbH',
  nordkante: 'Nordkante Maschinenbau AG',
  weissgerber: 'Weißgerber Apparatebau GmbH',
  gruenwald: 'Fördertechnik Grünwald GmbH',
  kupferhof: 'Kupferhof Elektrotechnik e. K.',
  alpenrand: 'Alpenrand Fassadenbau GmbH',
  mainufer: 'Mainufer Aufzugskomponenten GmbH',
  spreewerk: 'Spreewerk Metallwaren UG',
  rheinbogen: 'Rheinbogen Kälte- und Klimatechnik GmbH',
};

/** Suchanfragen und die Kunden, die sie finden müssen (und nur diese). */
const SUCHEN = [
  ['österle', [F.oesterle], 'Firmenname mit Umlaut'],
  ['OSTERLE', [F.oesterle], 'ohne Umlaut, Großbuchstaben'],
  ['oesterle', [F.oesterle], 'Umlaut ausgeschrieben'],
  ['feinbl', [F.oesterle], 'Wortteil'],
  ['Brückner & Söhne', [F.brueckner], 'mit Und-Zeichen'],
  ['brueckner', [F.brueckner], 'ue statt ü'],
  ['weissgerber', [F.weissgerber], 'ss statt ß'],
  ['K-10003', [F.nordkante], 'Kundennummer'],
  ['k10003', [F.nordkante], 'Kundennummer ohne Bindestrich'],
  ['hamburg', [F.brueckner, F.nordkante], 'Ort mit zwei Kunden'],
  ['muenchen', [F.alpenrand, F.weissgerber], 'Ort, ue statt ü'],
  ['Frankfurt am Main', [F.gruenwald, F.mainufer], 'Ort aus mehreren Wörtern'],
  ['60327', [F.mainufer], 'Postleitzahl'],
  ['gmbh köln', [F.rheinbogen], 'zwei Begriffe, beide müssen passen'],
  ['öztürk', [F.oesterle], 'Nachname eines Ansprechpartners'],
  ['ozturk', [F.oesterle], 'Ansprechpartner ohne Umlaute'],
  ['malgorzata', [F.kupferhof], 'Vorname mit ł, getippt als l'],
  ['yildiz', [F.mainufer], 'Nachname mit ı, getippt als i'],
  ['zoe kraemer', [F.weissgerber], 'Vor- und Nachname, vereinfacht geschrieben'],
  ['mueller', [F.rheinbogen], 'zweiter Ansprechpartner des Kunden'],
  ['Einkaufsleitung', [F.oesterle], 'Funktion eines Ansprechpartners'],
  ['fassaden', [F.alpenrand], 'Branche'],
  ['0221 4710 660', [F.rheinbogen], 'Telefonnummer wie gespeichert'],
  ['02214710660', [F.rheinbogen], 'Telefonnummer ohne Leerzeichen'],
  ['+49 221 4710660', [F.rheinbogen], 'Telefonnummer mit Ländervorwahl'],
  ['0171 3920046', [F.kupferhof], 'Mobilnummer eines Ansprechpartners'],
  ['rheinbogen-klima.example', [F.rheinbogen], 'Teil der E-Mail-Adresse'],
  ['stahlbau hamburg jörg', [F.brueckner], 'drei Begriffe: Firma, Ort, Ansprechpartner'],
  ['stahlbau köln', [], 'Begriffe, die nur getrennt vorkommen'],
  ['gibt-es-nicht', [], 'kein Treffer'],
  ['%', [], 'Prozentzeichen ist kein Platzhalter'],
  ['_', [], 'Unterstrich ist kein Platzhalter'],
  ["'; DROP TABLE kunden; --", [], 'SQL-Fragment'],
  ['<script>alert(1)</script>', [], 'Markup'],
];

// ── Kleine Helfer ────────────────────────────────────────────────────────────

function heuteLokal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function plusTage(isoDatum, tage) {
  const [j, m, t] = isoDatum.split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t + tage));
  return d.toISOString().slice(0, 10);
}

const deutsch = (isoDatum) => isoDatum.split('-').reverse().join('.');
const sortiert = (liste) => [...liste].sort((a, b) => a.localeCompare(b, 'de'));
const eineZeile = (text) => text.replace(/\s+/g, ' ').trim();
const ohneProtokoll = (adresse) => adresse.replace(/^https?:\/\//, '');
const alsMuster = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Name einer Schaltfläche mit unsichtbarem Zusatz für Vorleseprogramme, z. B.
 * „Erledigt: Angebot nachfassen“ – unabhängig davon, wo dabei Leerzeichen stehen.
 */
const benannt = (aktion, betreff) => new RegExp(`^${alsMuster(aktion).replace(/ /g, '\\s+')}\\s*:\\s*${alsMuster(betreff)}$`);

function freierPort() {
  return new Promise((erfuellt, abgelehnt) => {
    const probe = net.createServer();
    probe.once('error', abgelehnt);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => erfuellt(port));
    });
  });
}

function hole(url) {
  return new Promise((erfuellt, abgelehnt) => {
    http
      .get(url, (antwort) => {
        antwort.resume();
        antwort.on('end', () => erfuellt(antwort.statusCode));
      })
      .on('error', abgelehnt);
  });
}

/** Anfrage mit unverändertem Pfad (für Adressen, die ein Browser so nie senden würde). */
function rohAnfrage(port, pfad) {
  return new Promise((erfuellt) => {
    const anfrage = http.request({ host: '127.0.0.1', port, path: pfad, method: 'GET', headers: { Host: `127.0.0.1:${port}` } }, (antwort) => {
      antwort.resume();
      antwort.on('end', () => erfuellt(antwort.statusCode));
    });
    anfrage.on('error', () => erfuellt(0));
    anfrage.end();
  });
}

class Server {
  constructor(port, datenbank) {
    this.port = port;
    this.datenbank = datenbank;
    this.ausgabe = '';
    this.prozess = null;
  }

  async starte() {
    const umgebung = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CRM_') && name !== 'PORT'));
    this.prozess = spawn(process.execPath, ['server.js', '--port', String(this.port), '--db', this.datenbank], {
      cwd: WURZEL,
      env: umgebung,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.prozess.stdout.on('data', (teil) => (this.ausgabe += teil));
    this.prozess.stderr.on('data', (teil) => (this.ausgabe += teil));
    const frist = Date.now() + 15_000;
    for (;;) {
      if (this.prozess.exitCode !== null) throw new Error(`Der Server hat sich beendet:\n${this.ausgabe}`);
      try {
        if ((await hole(`http://127.0.0.1:${this.port}/`)) === 200) return;
      } catch {
        // noch nicht bereit
      }
      if (Date.now() > frist) throw new Error(`Der Server antwortet nicht:\n${this.ausgabe}`);
      await new Promise((weiter) => setTimeout(weiter, 100));
    }
  }

  laeuft() {
    return this.prozess !== null && this.prozess.exitCode === null;
  }

  async stoppe() {
    if (!this.laeuft()) return;
    const beendet = new Promise((erfuellt) => this.prozess.once('exit', erfuellt));
    this.prozess.kill('SIGTERM');
    await beendet;
  }
}

// ── Ablauf ───────────────────────────────────────────────────────────────────

async function main() {
  fs.rmSync(ERGEBNISSE, { recursive: true, force: true });
  fs.mkdirSync(BILDER, { recursive: true });
  const arbeitsordner = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-abnahme-'));
  const datenbank = path.join(arbeitsordner, 'crm.sqlite');
  const port = await freierPort();
  const basis = `http://127.0.0.1:${port}`;
  const server = new Server(port, datenbank);
  const beginn = Date.now();
  const heute = heuteLokal();

  const pruefungen = [];
  const bilder = [];
  const unerwartet = []; // Konsolenmeldungen, Skriptfehler, unerwartete Fehlerantworten
  const erwarteteAntworten = []; // angekündigte Fehlerantworten, z. B. 422 bei absichtlich falscher Eingabe
  const dialoge = [];

  await server.starte();
  const browser = await chromium.launch();
  const browserVersion = browser.version();
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, locale: 'de-DE' });
  const seite = await kontext.newPage();
  seite.setDefaultTimeout(15_000);

  function beobachte(blatt, name) {
    blatt.on('console', (meldung) => {
      if (!['error', 'warning'].includes(meldung.type())) return;
      // Fehlerantworten des Servers werden unten über „response“ genauer geprüft.
      if (/Failed to load resource: the server responded with a status of \d+/.test(meldung.text())) return;
      unerwartet.push(`${name}: Konsole (${meldung.type()}): ${meldung.text()} @ ${blatt.url()}`);
    });
    blatt.on('pageerror', (fehler) => unerwartet.push(`${name}: Skriptfehler: ${fehler} @ ${blatt.url()}`));
    blatt.on('requestfailed', (anfrage) => {
      const grund = anfrage.failure()?.errorText ?? '';
      if (grund.includes('ERR_ABORTED')) return; // abgebrochene Navigation, z. B. beim absichtlichen Doppelklick
      unerwartet.push(`${name}: Anfrage fehlgeschlagen: ${anfrage.method()} ${anfrage.url()} ${grund}`);
    });
    blatt.on('response', (antwort) => {
      if (antwort.status() < 400) return;
      const stelle = erwarteteAntworten.indexOf(antwort.status());
      if (stelle !== -1) erwarteteAntworten.splice(stelle, 1);
      else unerwartet.push(`${name}: unerwartete Antwort ${antwort.status()} auf ${antwort.request().method()} ${antwort.url()}`);
    });
    blatt.on('dialog', async (dialog) => {
      dialoge.push(dialog.message());
      await dialog.dismiss();
    });
  }
  beobachte(seite, 'Hauptfenster');

  /** Kündigt eine absichtlich herbeigeführte Fehlerantwort an. */
  const erwarte = (status) => erwarteteAntworten.push(status);

  async function pruefe(id, titel, ablauf) {
    const eintrag = { id, gruppe: id[0], titel, ok: false, hinweis: '', dauer_ms: 0 };
    const start = Date.now();
    try {
      eintrag.hinweis = (await ablauf()) ?? '';
      eintrag.ok = true;
    } catch (fehler) {
      eintrag.fehler = String(fehler?.message ?? fehler).split('\n').slice(0, 14).join('\n');
      try {
        await seite.screenshot({ path: path.join(BILDER, `fehler-${id}.png`) });
      } catch {
        // ohne Bild weiter
      }
    }
    eintrag.dauer_ms = Date.now() - start;
    pruefungen.push(eintrag);
    console.log(`  ${eintrag.ok ? '✓' : '✗'} ${id}  ${titel}${eintrag.ok ? '' : `\n      ${eintrag.fehler.replace(/\n/g, '\n      ')}`}`);
  }

  async function bild(name, titel, { ganzeSeite = false, blatt = seite } = {}) {
    const datei = `${name}.png`;
    // Das rote Band haftet am oberen Fensterrand. Für ein Bild gehört es an den Seitenanfang –
    // sonst läge es nach einem Klick weiter unten mitten im Bild der ganzen Seite.
    await blatt.evaluate(() => window.scrollTo(0, 0));
    await blatt.screenshot({ path: path.join(BILDER, datei), fullPage: ganzeSeite });
    bilder.push({ datei, titel });
  }

  // Navigation: Aktion ausführen und warten, bis die nächste Seite geladen ist.
  async function mitLaden(aktion, blatt = seite) {
    const geladen = blatt.waitForEvent('load');
    geladen.catch(() => {}); // scheitert schon die Aktion, soll das Warten nicht zusätzlich als Fehler auftauchen
    await aktion();
    await geladen;
  }
  const gehe = (pfad) => seite.goto(basis + pfad, { waitUntil: 'load' });
  const klicke = (ziel) => mitLaden(() => ziel.click());
  const link = (name, bereich = seite) => bereich.getByRole('link', { name, exact: true });
  const knopf = (name, bereich = seite) => bereich.getByRole('button', { name, exact: true });
  const inhalt = async () => eineZeile(await seite.locator('main').innerText());
  // textContent statt innerText: Kennzeichen und Feldnamen stehen per CSS in Großbuchstaben, gemeint ist der Text selbst.
  const ueberschrift = async () => eineZeile(await seite.locator('h1').textContent());
  const meldung = async () => eineZeile(await seite.locator('.meldung-ok').innerText());
  const pfad = () => new URL(seite.url()).pathname;
  const idAusAdresse = () => Number(/\/(\d+)$/.exec(pfad())[1]);

  /** Formular am Browser vorbei senden – mit der Herkunftsangabe, die ein Browser bei eigenen Formularen mitschickt. */
  const sendeDirekt = (pfad, form) => kontext.request.post(basis + pfad, { form, maxRedirects: 0, headers: { Origin: basis } });

  async function fuelle(felder) {
    for (const [name, wert] of Object.entries(felder)) {
      const feld = seite.locator(`#f-${name}`);
      const art = await feld.evaluate((element) => (element.tagName === 'SELECT' ? 'auswahl' : element.type === 'checkbox' ? 'haken' : 'text'));
      if (art === 'auswahl') await feld.selectOption(wert);
      else if (art === 'haken') await feld.setChecked(Boolean(wert));
      else await feld.fill(String(wert));
    }
  }
  const speichere = (name = 'Speichern') => klicke(knopf(name));

  /** Firmennamen der Kundenliste in der angezeigten Reihenfolge. */
  const kundenInListe = async () => (await seite.locator('table.tabelle tbody tr td:nth-child(2)').allInnerTexts()).map(eineZeile);
  const trefferzeile = async () => eineZeile(await seite.locator('.trefferzeile').first().innerText());

  async function sucheKunden(q) {
    await gehe('/kunden');
    await seite.fill('#f-q', q);
    await mitLaden(() => seite.press('#f-q', 'Enter'));
    return kundenInListe();
  }

  /** Wiedervorlagen einer Tabelle: [Betreff, Fristtext]. */
  async function wiedervorlagenIn(bereich) {
    const zeilen = bereich.locator('table.tabelle-wiedervorlagen tbody tr');
    const ergebnis = [];
    for (let i = 0; i < (await zeilen.count()); i++) {
      const zeile = zeilen.nth(i);
      ergebnis.push([eineZeile(await zeile.locator('.spalte-betreff b').innerText()), eineZeile(await zeile.locator('.frist').innerText())]);
    }
    return ergebnis;
  }

  async function reiterZahlen() {
    const texte = await seite.locator('.filterreiter a').allInnerTexts();
    return Object.fromEntries(texte.map((text) => /^(.*?)\s*(\d+)$/.exec(eineZeile(text)).slice(1, 3)).map(([name, zahl]) => [name, Number(zahl)]));
  }

  const zaehlerInNavigation = async () => {
    const zaehler = seite.locator('nav.reiter .zaehler');
    return (await zaehler.count()) === 0 ? 0 : Number(/\d+/.exec(await zaehler.innerText())[0]);
  };

  async function kennzahlen() {
    const kacheln = seite.locator('.kennzahl');
    const ergebnis = {};
    for (let i = 0; i < (await kacheln.count()); i++) {
      const kachel = kacheln.nth(i);
      ergebnis[eineZeile(await kachel.locator('.kennzahl-name').textContent())] = {
        wert: eineZeile(await kachel.locator('.kennzahl-wert').textContent()),
        zusatz: eineZeile(await kachel.locator('.kennzahl-zusatz').textContent()),
      };
    }
    return ergebnis;
  }

  async function pipeline() {
    const spalten = seite.locator('.pipeline-spalte');
    const ergebnis = {};
    for (let i = 0; i < (await spalten.count()); i++) {
      const spalte = spalten.nth(i);
      const id = (await spalte.getAttribute('aria-labelledby')).replace('sp-', '');
      ergebnis[id] = {
        anzahl: Number(await spalte.locator('h2 .anzahl').innerText()),
        summe: eineZeile(await spalte.locator('.pipeline-summe').innerText()),
      };
    }
    return ergebnis;
  }

  const angeboteneStatus = () => seite.locator('button[name="nach"]').evaluateAll((knoepfe) => knoepfe.map((knopfElement) => knopfElement.value));
  const aktuellerStatus = async () => /Aktueller Status: (\S+)/.exec(await inhalt())[1];

  // Merkzettel für Kennungen
  const kundenIds = [];
  const chancenIds = KUNDEN.map(() => []);

  console.log(`\nAbnahmetest gegen ${basis} (Datenbank: ${datenbank})\n`);

  // ═══ A  Kunden anlegen ════════════════════════════════════════════════════
  console.log(`A  ${GRUPPEN.A}`);

  await pruefe('A1', 'Leeres CRM: Übersicht führt zum Anlegen des ersten Kunden', async () => {
    await gehe('/');
    assert.match(await inhalt(), /Willkommen im CRM/);
    await klicke(link('Ersten Kunden anlegen'));
    assert.equal(pfad(), '/kunden/neu');
    assert.equal(await ueberschrift(), 'Kunde anlegen');
    assert.equal(await seite.inputValue('#f-land'), 'Deutschland', 'Land ist vorbelegt');
  });

  await pruefe('A2', 'Pflichtfeld: ohne Firma wird nichts angelegt, die Meldung nennt das Feld', async () => {
    await gehe('/kunden/neu');
    await fuelle({ ort: 'Köln' });
    erwarte(422);
    await speichere();
    const text = await inhalt();
    assert.match(text, /Bitte die Eingaben prüfen/);
    assert.match(text, /Bitte das Feld „Firma“ ausfüllen\./);
    assert.equal(await seite.inputValue('#f-ort'), 'Köln', 'die übrigen Eingaben bleiben stehen');
    assert.equal(await seite.getAttribute('#f-firma', 'aria-invalid'), 'true');
    await gehe('/kunden');
    assert.match(await inhalt(), /Es sind noch keine Kunden erfasst\./);
  });

  await pruefe('A3', 'Eingabeprüfung: PLZ, Telefon, E-Mail und Website werden einzeln beanstandet', async () => {
    await gehe('/kunden/neu');
    await fuelle({ firma: 'Prüfling GmbH', plz: '5066', telefon: 'bitte anrufen', email: 'keine-adresse', website: 'javascript:alert(1)' });
    erwarte(422);
    await speichere();
    const text = await inhalt();
    for (const erwartet of [
      'Deutsche Postleitzahlen haben fünf Ziffern.',
      '„Telefon“: Bitte nur Ziffern, Leerzeichen und die Zeichen + - / ( ) verwenden.',
      '„E-Mail“: Bitte eine gültige E-Mail-Adresse angeben',
      '„Website“: Bitte eine gültige Internetadresse angeben',
    ]) {
      assert.ok(text.includes(erwartet), `Meldung fehlt: ${erwartet}`);
    }
    assert.equal(await seite.inputValue('#f-firma'), 'Prüfling GmbH');
    await bild('03-kunde-anlegen-pruefung', 'Kunde anlegen: fehlerhafte Eingaben werden je Feld gemeldet');
    await gehe('/kunden');
    assert.match(await inhalt(), /Es sind noch keine Kunden erfasst\./, 'nichts gespeichert');
  });

  await pruefe('A4', 'Die zehn fiktiven Kunden über das Formular anlegen', async () => {
    for (const [i, kunde] of KUNDEN.entries()) {
      await gehe('/kunden');
      await klicke(link('Kunde anlegen'));
      await fuelle({
        firma: kunde.firma, status: kunde.status, branche: kunde.branche, strasse: kunde.strasse, plz: kunde.plz, ort: kunde.ort,
        land: kunde.land, telefon: kunde.telefon, email: kunde.email, website: kunde.website, notizen: kunde.notizen,
      });
      await speichere();
      assert.equal(await meldung(), 'Der Kunde wurde angelegt.', kunde.firma);
      assert.ok((await ueberschrift()).startsWith(kunde.firma), kunde.firma);
      const stammdaten = eineZeile(await seite.locator('#stammdaten').innerText());
      const nummer = `K-${10001 + i}`;
      for (const erwartet of [nummer, kunde.strasse, `${kunde.plz} ${kunde.ort}`, kunde.telefon, kunde.email, ohneProtokoll(kunde.website), kunde.branche, eineZeile(kunde.notizen)]) {
        assert.ok(stammdaten.includes(erwartet), `${kunde.firma}: „${erwartet}“ fehlt in den Stammdaten`);
      }
      kundenIds.push(idAusAdresse());
    }
    return 'Kundennummern K-10001 bis K-10010 fortlaufend vergeben';
  });

  await pruefe('A5', 'Kundenliste zeigt alle zehn Kunden, alphabetisch (Ö bei O, nicht hinter Z)', async () => {
    await gehe('/kunden');
    assert.equal(await trefferzeile(), '10 Kunden');
    assert.deepEqual(await kundenInListe(), [
      F.alpenrand, F.brueckner, F.gruenwald, F.kupferhof, F.mainufer, F.nordkante, F.oesterle, F.rheinbogen, F.spreewerk, F.weissgerber,
    ]);
    await bild('02-kundenliste', 'Kundenliste mit den zehn fiktiven Kunden');
  });

  await pruefe('A6', 'Mögliche Dublette: gleicher Name im selben Ort wird erst nach Rückfrage angelegt', async () => {
    await gehe('/kunden/neu');
    await fuelle({ firma: 'österle feinblech kg', ort: 'KÖLN' });
    erwarte(409);
    await speichere();
    const text = await inhalt();
    assert.match(text, /Diesen Kunden gibt es möglicherweise schon/);
    assert.match(text, /Österle Feinblech KG \(K-10001, Köln\)/);
    assert.equal(await knopf('Trotzdem anlegen').count(), 1);
    await klicke(link('Abbrechen'));
    assert.equal(await trefferzeile(), '10 Kunden', 'ohne Bestätigung wurde nichts angelegt');
  });

  await pruefe('A7', 'Nach dem Anlegen: „Neu laden“ und „Zurück“ legen keinen zweiten Kunden an', async () => {
    await gehe('/kunden/neu');
    await fuelle({ firma: 'Neuladen Probe GmbH', ort: 'Bonn' });
    await speichere();
    const id = idAusAdresse();
    await seite.reload({ waitUntil: 'load' });
    assert.equal(await seite.locator('.meldung-ok').count(), 0, 'die Rückmeldung erscheint nur einmal');
    await seite.goBack({ waitUntil: 'load' });
    assert.equal(pfad(), '/kunden/neu');
    assert.deepEqual(await sucheKunden('Neuladen Probe'), ['Neuladen Probe GmbH']);
    // wieder entfernen, damit es bei den zehn Kunden bleibt
    await gehe(`/kunden/${id}/loeschen`);
    await klicke(knopf('Endgültig löschen'));
    assert.equal(await trefferzeile(), '10 Kunden');
  });

  // ═══ B  Kunden bearbeiten ═════════════════════════════════════════════════
  console.log(`B  ${GRUPPEN.B}`);

  await pruefe('B1', 'Bearbeiten-Formular ist mit den gespeicherten Angaben vorbelegt', async () => {
    const kunde = KUNDEN[2];
    await gehe(`/kunden/${kundenIds[2]}`);
    await klicke(link('Bearbeiten'));
    assert.equal(await ueberschrift(), 'Kunde bearbeiten');
    assert.equal(await seite.inputValue('#f-firma'), kunde.firma);
    assert.equal(await seite.inputValue('#f-status'), 'interessent');
    assert.equal(await seite.inputValue('#f-plz'), kunde.plz);
    assert.equal(await seite.inputValue('#f-ort'), kunde.ort);
    assert.equal(await seite.inputValue('#f-telefon'), kunde.telefon);
    assert.equal(await seite.inputValue('#f-email'), kunde.email);
    assert.equal(await seite.inputValue('#f-website'), `https://${ohneProtokoll(kunde.website)}`, 'die Internetadresse ist mit https:// vervollständigt');
    assert.equal(await seite.inputValue('#f-notizen'), kunde.notizen);
  });

  await pruefe('B2', 'Änderungen (Status, Telefon, Notiz) werden gespeichert und überall angezeigt', async () => {
    await gehe(`/kunden/${kundenIds[2]}/bearbeiten`);
    await fuelle({ status: 'aktiv', telefon: '040 66969 399', notizen: 'Erstauftrag in Aussicht.\nRückfragen an den strategischen Einkauf.' });
    await speichere();
    assert.equal(await meldung(), 'Die Änderungen am Kunden wurden gespeichert.');
    const text = await inhalt();
    assert.match(text, /040 66969 399/);
    assert.doesNotMatch(text, /040 66969 330/, 'die alte Nummer ist ersetzt');
    assert.match(text, /Erstauftrag in Aussicht\./);
    assert.match(await ueberschrift(), /Nordkante Maschinenbau AG Aktiv/);
    assert.match(eineZeile(await seite.locator('#stammdaten').innerText()), /K-10003/, 'die Kundennummer bleibt');
    await gehe('/kunden');
    const zeile = eineZeile(await seite.locator('table.tabelle tbody tr', { hasText: 'Nordkante' }).textContent());
    assert.match(zeile, /040 66969 399/);
    assert.match(zeile, /Aktiv/);
  });

  await pruefe('B3', 'Ungültige Änderung wird abgelehnt, der gespeicherte Stand bleibt', async () => {
    await gehe(`/kunden/${kundenIds[2]}/bearbeiten`);
    await fuelle({ firma: '', email: 'kaputt' });
    erwarte(422);
    await speichere();
    const text = await inhalt();
    assert.match(text, /Bitte das Feld „Firma“ ausfüllen\./);
    assert.match(text, /„E-Mail“: Bitte eine gültige E-Mail-Adresse angeben/);
    await gehe(`/kunden/${kundenIds[2]}`);
    assert.match(await ueberschrift(), /^Nordkante Maschinenbau AG/);
    assert.match(await inhalt(), /einkauf@nordkante-maschinenbau\.example/);
  });

  await pruefe('B4', 'Firmenname ändern: Liste und Suche kennen den neuen Namen, die Kundennummer bleibt', async () => {
    await gehe(`/kunden/${kundenIds[8]}/bearbeiten`);
    await fuelle({ firma: 'Spreewerk Metallwaren UG (haftungsbeschränkt)' });
    await speichere();
    assert.deepEqual(await sucheKunden('haftungsbeschränkt'), ['Spreewerk Metallwaren UG (haftungsbeschränkt)']);
    assert.match(eineZeile(await seite.locator('table.tabelle tbody tr').first().innerText()), /^K-10009/);
    // zurück zum ursprünglichen Namen, damit die weiteren Erwartungen stimmen
    await gehe(`/kunden/${kundenIds[8]}/bearbeiten`);
    await fuelle({ firma: F.spreewerk });
    await speichere();
    assert.match(await ueberschrift(), /^Spreewerk Metallwaren UG Inaktiv$/);
  });

  await pruefe('B5', '„Abbrechen“ im Formular verwirft die Eingaben', async () => {
    await gehe(`/kunden/${kundenIds[0]}/bearbeiten`);
    await fuelle({ firma: 'Wird verworfen' });
    await klicke(link('Abbrechen'));
    assert.match(await ueberschrift(), /^Österle Feinblech KG/);
  });

  // ═══ D  Ansprechpartner (vor der Suche, weil die Suche auch Ansprechpartner findet) ═══
  console.log(`D  ${GRUPPEN.D}`);

  await pruefe('D1', 'Alle 15 Ansprechpartner bei ihren Kunden anlegen; der erste wird Hauptkontakt', async () => {
    for (const [i, kunde] of KUNDEN.entries()) {
      for (const [j, person] of kunde.ansprechpartner.entries()) {
        await gehe(`/kunden/${kundenIds[i]}`);
        await klicke(link('Ansprechpartner hinzufügen'));
        assert.equal(await seite.isChecked('#f-ist_hauptkontakt'), j === 0, 'Haken „Hauptkontakt“ nur beim ersten vorbelegt');
        await fuelle({
          anrede: person.anrede, vorname: person.vorname, nachname: person.nachname, funktion: person.funktion,
          telefon: person.telefon, mobil: person.mobil, email: person.email,
        });
        await speichere();
        assert.equal(await meldung(), 'Der Ansprechpartner wurde angelegt.');
      }
      const abschnitt = seite.locator('#ansprechpartner');
      assert.match(eineZeile(await abschnitt.locator('h2').innerText()), new RegExp(`Ansprechpartner \\(${kunde.ansprechpartner.length}\\)`));
      const haupt = await abschnitt.locator('tbody tr', { hasText: 'Hauptkontakt' }).allInnerTexts();
      assert.equal(haupt.length, 1, `${kunde.firma}: genau ein Hauptkontakt`);
      assert.ok(haupt[0].includes(kunde.ansprechpartner[0].nachname), `${kunde.firma}: der zuerst angelegte ist Hauptkontakt`);
    }
  });

  await pruefe('D2', 'Kundenliste zeigt den Hauptkontakt; Liste aller Ansprechpartner zählt 15', async () => {
    await gehe('/kunden');
    assert.match(eineZeile(await seite.locator('table.tabelle tbody tr', { hasText: F.oesterle }).innerText()), /René Weiß/);
    await klicke(seite.locator('nav.reiter').getByRole('link', { name: 'Ansprechpartner' }));
    assert.equal(await trefferzeile(), '15 Ansprechpartner');
    assert.equal(await seite.locator('table.tabelle tbody tr').count(), 15);
    await seite.fill('#f-q', 'weiss');
    await mitLaden(() => seite.press('#f-q', 'Enter'));
    const namen = (await seite.locator('table.tabelle tbody tr td:first-child b').allInnerTexts()).map(eineZeile);
    // René Weiß und Maximilian Weißgerber über den Namen, Zoë Krämer über ihre Firma (Weißgerber Apparatebau)
    assert.deepEqual(namen, ['Frau Zoë Krämer', 'Herr René Weiß', 'Herr Maximilian Weißgerber']);
  });

  await pruefe('D3', 'Hauptkontakt wechseln: es bleibt bei genau einem je Kunde', async () => {
    await gehe(`/kunden/${kundenIds[0]}`);
    await klicke(link(benannt('Bearbeiten', 'Aylin Öztürk')));
    await fuelle({ ist_hauptkontakt: true });
    await speichere();
    let haupt = await seite.locator('#ansprechpartner tbody tr', { hasText: 'Hauptkontakt' }).allInnerTexts();
    assert.equal(haupt.length, 1);
    assert.match(haupt[0], /Aylin Öztürk/);
    await gehe('/kunden');
    assert.match(eineZeile(await seite.locator('table.tabelle tbody tr', { hasText: F.oesterle }).innerText()), /Aylin Öztürk/);
    // zurückstellen
    await gehe(`/kunden/${kundenIds[0]}`);
    await klicke(link(benannt('Bearbeiten', 'René Weiß')));
    await fuelle({ ist_hauptkontakt: true });
    await speichere();
    haupt = await seite.locator('#ansprechpartner tbody tr', { hasText: 'Hauptkontakt' }).allInnerTexts();
    assert.equal(haupt.length, 1);
    assert.match(haupt[0], /René Weiß/);
  });

  await pruefe('D4', 'Ansprechpartner bearbeiten und löschen', async () => {
    await gehe(`/kunden/${kundenIds[5]}`);
    await klicke(link('Ansprechpartner hinzufügen'));
    await fuelle({ vorname: 'Probe', nachname: 'Kontakt' });
    erwarte(422);
    await fuelle({ email: 'kaputt' });
    await speichere();
    assert.match(await inhalt(), /„E-Mail“: Bitte eine gültige E-Mail-Adresse angeben/);
    await fuelle({ email: 'probe.kontakt@kupferhof-elektro.example' });
    await speichere();
    await klicke(link(benannt('Bearbeiten', 'Probe Kontakt')));
    assert.equal(await seite.inputValue('#f-email'), 'probe.kontakt@kupferhof-elektro.example');
    await fuelle({ funktion: 'Lager', mobil: '0171 39200 99' });
    await speichere();
    assert.match(eineZeile(await seite.locator('#ansprechpartner tbody tr', { hasText: 'Probe Kontakt' }).innerText()), /Lager.*0171 39200 99/);
    await klicke(link(benannt('Löschen', 'Probe Kontakt')));
    assert.match(await inhalt(), /Ansprechpartner „Probe Kontakt“ bei Kupferhof Elektrotechnik e\. K\. wirklich löschen\?/);
    await klicke(knopf('Endgültig löschen'));
    assert.equal(await meldung(), 'Der Ansprechpartner wurde gelöscht.');
    assert.match(eineZeile(await seite.locator('#ansprechpartner h2').innerText()), /Ansprechpartner \(1\)/);
  });

  await pruefe('D5', 'Hauptkontakt lässt sich nicht abwählen; wird er gelöscht, rückt ein anderer nach', async () => {
    const hauptkontakte = async () =>
      (await seite.locator('#ansprechpartner tbody tr', { hasText: 'Hauptkontakt' }).allInnerTexts()).map(eineZeile);
    await gehe(`/kunden/${kundenIds[5]}`);
    // Beim Hauptkontakt steht das Häkchen fest; die Seite sagt, wie gewechselt wird.
    await klicke(link(benannt('Bearbeiten', 'Małgorzata Nowak')));
    assert.equal(await seite.isChecked('#f-ist_hauptkontakt'), true);
    assert.equal(await seite.isDisabled('#f-ist_hauptkontakt'), true);
    assert.match(await inhalt(), /Zum Wechseln bei einem anderen Ansprechpartner dieses Kunden „Hauptkontakt“ ankreuzen\./);
    await speichere();
    let haupt = await hauptkontakte();
    assert.equal(haupt.length, 1);
    assert.match(haupt[0], /Małgorzata Nowak/);

    // Eine Vertretung übernimmt …
    await klicke(link('Ansprechpartner hinzufügen'));
    assert.equal(await seite.isDisabled('#f-ist_hauptkontakt'), false);
    await fuelle({ vorname: 'Probe', nachname: 'Vertretung', ist_hauptkontakt: true });
    await speichere();
    haupt = await hauptkontakte();
    assert.equal(haupt.length, 1);
    assert.match(haupt[0], /Probe Vertretung/);
    await gehe('/kunden');
    assert.match(eineZeile(await seite.locator('table.tabelle tbody tr', { hasText: F.kupferhof }).innerText()), /Probe Vertretung/);

    // … und wird gelöscht: Die verbliebene Ansprechpartnerin ist wieder Hauptkontakt, auch in der Kundenliste.
    await gehe(`/kunden/${kundenIds[5]}`);
    await klicke(link(benannt('Löschen', 'Probe Vertretung')));
    await klicke(knopf('Endgültig löschen'));
    haupt = await hauptkontakte();
    assert.equal(haupt.length, 1);
    assert.match(haupt[0], /Małgorzata Nowak/);
    await gehe('/kunden');
    assert.match(eineZeile(await seite.locator('table.tabelle tbody tr', { hasText: F.kupferhof }).innerText()), /Małgorzata Nowak/);
  });

  // ═══ C  Kunden suchen ═════════════════════════════════════════════════════
  console.log(`C  ${GRUPPEN.C}`);

  await pruefe('C1', `Suche: ${SUCHEN.length} Anfragen liefern genau die erwarteten Kunden`, async () => {
    const abweichungen = [];
    for (const [q, erwartet, was] of SUCHEN) {
      const gefunden = await sucheKunden(q);
      if (JSON.stringify(sortiert(gefunden)) !== JSON.stringify(sortiert(erwartet))) {
        abweichungen.push(`„${q}“ (${was}): erwartet [${erwartet.join(' | ')}], gefunden [${gefunden.join(' | ')}]`);
      }
      assert.equal(await seite.inputValue('#f-q'), q, 'die Sucheingabe bleibt im Feld stehen');
    }
    assert.deepEqual(abweichungen, []);
    return SUCHEN.map(([q, erwartet]) => `„${q}“ → ${erwartet.length}`).join(' · ');
  });

  await pruefe('C2', 'Trefferzeile und leeres Ergebnis sind verständlich; „Zurücksetzen“ zeigt wieder alle', async () => {
    assert.deepEqual(await sucheKunden('hamburg'), [F.brueckner, F.nordkante]);
    assert.equal(await trefferzeile(), '2 Treffer für „hamburg“');
    await bild('04-kundensuche', 'Kundensuche nach „hamburg“: zwei Treffer');
    await sucheKunden('gibt-es-nicht');
    assert.equal(await trefferzeile(), 'Kein Kunde gefunden für „gibt-es-nicht“.');
    assert.match(await inhalt(), /Tipp: Es genügt ein Teil des Namens/);
    await klicke(link('Zurücksetzen'));
    assert.equal(await trefferzeile(), '10 Kunden');
  });

  await pruefe('C3', 'Filter nach Status und Sortierung, auch zusammen mit der Suche', async () => {
    await gehe('/kunden');
    await seite.selectOption('#f-status', 'aktiv');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), [F.alpenrand, F.brueckner, F.gruenwald, F.nordkante, F.oesterle, F.rheinbogen, F.weissgerber]);
    assert.equal(await trefferzeile(), '7 Treffer für Status Aktiv');
    await seite.selectOption('#f-status', 'interessent');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), [F.kupferhof, F.mainufer]);
    await seite.selectOption('#f-status', 'inaktiv');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), [F.spreewerk]);

    await seite.selectOption('#f-status', 'aktiv');
    await seite.fill('#f-q', 'köln');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), [F.oesterle, F.rheinbogen]);
    assert.equal(await trefferzeile(), '2 Treffer für „köln“, Status Aktiv');

    await gehe('/kunden');
    await seite.selectOption('#f-sortierung', 'nummer');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), Object.values(F));
    await seite.selectOption('#f-sortierung', 'ort');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.deepEqual(await kundenInListe(), [
      F.kupferhof, F.spreewerk, F.gruenwald, F.mainufer, F.brueckner, F.nordkante, F.oesterle, F.rheinbogen, F.alpenrand, F.weissgerber,
    ]);
  });

  await pruefe('C4', 'Suchfeld im Seitenkopf funktioniert von jeder Seite aus', async () => {
    await gehe('/wiedervorlagen');
    await seite.fill('#kopf-q', 'grünwald');
    await mitLaden(() => seite.press('#kopf-q', 'Enter'));
    assert.equal(pfad(), '/kunden');
    assert.deepEqual(await kundenInListe(), [F.gruenwald]);
    await klicke(link(F.gruenwald));
    assert.match(await ueberschrift(), /^Fördertechnik Grünwald GmbH/, 'vom Treffer geht es zum Kunden');
  });

  // ═══ E  Verkaufschancen ═══════════════════════════════════════════════════
  console.log(`E  ${GRUPPEN.E}`);

  await pruefe('E1', 'Alle 15 Verkaufschancen beim Kunden anlegen; jede beginnt im Status „Neu“', async () => {
    for (const [i, kunde] of KUNDEN.entries()) {
      for (const chance of kunde.verkaufschancen) {
        const person = kunde.ansprechpartner[chance.ansprechpartner];
        await gehe(`/kunden/${kundenIds[i]}`);
        await klicke(link('Verkaufschance anlegen'));
        await fuelle({ titel: chance.titel, wert: chance.wert, erwarteter_abschluss: plusTage(heute, chance.abschlussInTagen), beschreibung: chance.beschreibung });
        await seite.selectOption('#f-ansprechpartner_id', { label: [person.vorname, person.nachname].filter(Boolean).join(' ') });
        await speichere();
        assert.equal(await meldung(), 'Die Verkaufschance wurde angelegt. Sie beginnt im Status „Neu“.');
        assert.equal(await aktuellerStatus(), 'Neu');
        assert.deepEqual(await angeboteneStatus(), ERLAUBT.neu);
        const text = await inhalt();
        assert.ok(text.includes(`${chance.wert} €`), `${chance.titel}: Wert`);
        assert.ok(text.includes(deutsch(plusTage(heute, chance.abschlussInTagen))), `${chance.titel}: erwarteter Abschluss`);
        chancenIds[i].push(idAusAdresse());
      }
    }
    await gehe('/verkaufschancen');
    assert.deepEqual((await pipeline()).neu, { anzahl: 15, summe: '493.330 €' });
  });

  await pruefe('E2', 'Eingabeprüfung: Titel fehlt, Betrag „12.5“ ist mehrdeutig und wird nicht geraten', async () => {
    await gehe(`/verkaufschancen/neu?kunde=${kundenIds[0]}`);
    await fuelle({ wert: '12.5' });
    erwarte(422);
    await speichere();
    const text = await inhalt();
    assert.match(text, /Bitte das Feld „Titel“ ausfüllen\./);
    assert.match(text, /„Wert in Euro“: Bitte einen Betrag wie 12\.500,00 eingeben/);
    assert.equal(await seite.inputValue('#f-wert'), '12.5');
  });

  await pruefe('E3', '„Verloren“ verlangt einen Verlustgrund – ohne Grund bleibt der Status', async () => {
    const id = chancenIds[8][0]; // Spreewerk: Neu → Verloren
    await gehe(`/verkaufschancen/${id}`);
    erwarte(422);
    await klicke(seite.locator('button[name="nach"][value="verloren"]'));
    assert.match(await inhalt(), /Bitte den Verlustgrund angeben, bevor die Verkaufschance als verloren abgeschlossen wird\./);
    assert.equal(await aktuellerStatus(), 'Neu');
    await bild('08-verlustgrund', 'Abschluss als „Verloren“ verlangt einen Verlustgrund');
  });

  await pruefe('E4', 'Jede Verkaufschance Schritt für Schritt durch ihre Status führen; angeboten werden nur erlaubte Wechsel', async () => {
    let schritte = 0;
    for (const [i, kunde] of KUNDEN.entries()) {
      for (const [j, chance] of kunde.verkaufschancen.entries()) {
        await gehe(`/verkaufschancen/${chancenIds[i][j]}`);
        let status = 'neu';
        for (const nach of chance.weg) {
          assert.deepEqual(await angeboteneStatus(), ERLAUBT[status], `${chance.titel}: Schaltflächen im Status ${status}`);
          assert.ok(ERLAUBT[status].includes(nach), `${chance.titel}: ${status} → ${nach} ist ein definierter Wechsel`);
          if (nach === 'verloren') await fuelle({ kommentar: chance.verlustgrund });
          await klicke(seite.locator(`button[name="nach"][value="${nach}"]`));
          assert.equal(await meldung(), 'Der Status der Verkaufschance wurde geändert.');
          assert.equal(await aktuellerStatus(), STATUSNAME[nach]);
          status = nach;
          schritte++;
        }
        assert.deepEqual(await angeboteneStatus(), ERLAUBT[status], `${chance.titel}: Schaltflächen im Endstatus ${status}`);
        // Der Verlauf nennt jeden Schritt, den neuesten zuerst.
        // Der Pfeil trägt für Vorleseprogramme das unsichtbare Wort „nach“.
        const verlauf = (await seite.locator('#verlauf tbody tr td:nth-child(2)').allInnerTexts()).map((text) => eineZeile(text).replace(/\s*→\s*nach\s*/, ' → '));
        const erwartet = ['Neu', ...chance.weg.map((nach, n) => `${STATUSNAME[n === 0 ? 'neu' : chance.weg[n - 1]]} → ${STATUSNAME[nach]}`)].reverse();
        assert.deepEqual(verlauf, erwartet, `${chance.titel}: Verlauf`);
        if (status === 'verloren') assert.ok((await inhalt()).includes(`Verlustgrund ${chance.verlustgrund}`), `${chance.titel}: Verlustgrund wird angezeigt`);
      }
    }
    return `${schritte} Statuswechsel über die Oberfläche`;
  });

  await pruefe('E5', 'Regelweg Neu → Qualifiziert → Angebot → Verhandlung → Gewonnen ist vollständig nachvollziehbar', async () => {
    const id = chancenIds[6][0]; // Alpenrand: Aluminium-Verbundplatten, über alle Stufen gewonnen
    await gehe(`/verkaufschancen/${id}`);
    assert.equal(await aktuellerStatus(), 'Gewonnen');
    const leiste = (await seite.locator('.statusleiste li').allInnerTexts()).map(eineZeile);
    assert.deepEqual(leiste, ['1 Neu (durchlaufen)', '2 Qualifiziert (durchlaufen)', '3 Angebot (durchlaufen)', '4 Verhandlung (durchlaufen)', '5 Gewonnen (aktueller Status)']);
    assert.equal(await seite.locator('#verlauf tbody tr').count(), 5);
    assert.match(await inhalt(), new RegExp(`Abgeschlossen am ${deutsch(heute).replace(/\./g, '\\.')}`));
    await bild('07-verkaufschance', 'Verkaufschance im Status „Gewonnen“ mit Fortschrittsleiste und Verlauf', { ganzeSeite: true });
  });

  await pruefe('E6', 'Nicht vorgesehene Wechsel werden auch bei direktem Aufruf abgelehnt (alle 22 Paare)', async () => {
    // Je Ausgangsstatus eine vorhandene Verkaufschance; gesendet wird am Formular vorbei.
    const beispiel = { neu: chancenIds[5][0], qualifiziert: chancenIds[2][0], angebot: chancenIds[0][0], verhandlung: chancenIds[1][0], gewonnen: chancenIds[0][1], verloren: chancenIds[3][1] };
    let abgelehnt = 0;
    for (const [von, id] of Object.entries(beispiel)) {
      for (const nach of Object.keys(ERLAUBT)) {
        if (ERLAUBT[von].includes(nach)) continue;
        const antwort = await sendeDirekt(`/verkaufschancen/${id}/status`, { von, nach, kommentar: 'Versuch' });
        assert.equal(antwort.status(), 409, `${von} → ${nach}`);
        abgelehnt++;
      }
      await gehe(`/verkaufschancen/${id}`);
      assert.equal(await aktuellerStatus(), STATUSNAME[von], `Status ${von} unverändert`);
    }
    assert.equal(abgelehnt, 22);
    const unbekannt = await sendeDirekt(`/verkaufschancen/${beispiel.neu}/status`, { von: 'neu', nach: 'fast-gewonnen' });
    assert.equal(unbekannt.status(), 400);
    return '22 abgelehnte Wechsel, 1 unbekannter Status';
  });

  await pruefe('E7', 'Pipeline zeigt je Status Anzahl und Summe wie erwartet', async () => {
    await gehe('/verkaufschancen');
    assert.deepEqual(await pipeline(), PIPELINE_ERWARTET);
    await bild('06-pipeline', 'Pipeline: 15 Verkaufschancen in den sechs definierten Status', { ganzeSeite: true });
  });

  await pruefe('E8', 'Weiter-Schaltfläche in der Pipeline verschiebt die Karte; zurück geht es über die Detailseite', async () => {
    await gehe('/verkaufschancen');
    const karte = seite.locator('.karte', { hasText: 'Kupferschienen Probebestellung' });
    await klicke(karte.getByRole('button'));
    assert.equal(pfad(), '/verkaufschancen', 'nach dem Klick wieder in der Pipeline');
    let stand = await pipeline();
    assert.deepEqual(stand.neu, { anzahl: 2, summe: '21.200 €' });
    assert.deepEqual(stand.qualifiziert, { anzahl: 3, summe: '48.600 €' });
    await klicke(link('Kupferschienen Probebestellung'));
    await klicke(seite.locator('button[name="nach"][value="neu"]'));
    assert.equal(await aktuellerStatus(), 'Neu');
    await gehe('/verkaufschancen');
    stand = await pipeline();
    assert.deepEqual(stand, PIPELINE_ERWARTET);
  });

  await pruefe('E9', 'Abschluss zurücknehmen: Gewonnen → Verhandlung → Gewonnen, Verloren → Neu → Verloren', async () => {
    const gewonnen = chancenIds[0][1];
    await gehe(`/verkaufschancen/${gewonnen}`);
    await fuelle({ kommentar: 'Kunde hat den Auftrag noch einmal geöffnet' });
    await klicke(seite.locator('button[name="nach"][value="verhandlung"]'));
    assert.equal(await aktuellerStatus(), 'Verhandlung');
    assert.doesNotMatch(await inhalt(), /Abgeschlossen am/);
    await klicke(seite.locator('button[name="nach"][value="gewonnen"]'));
    assert.equal(await aktuellerStatus(), 'Gewonnen');

    const verloren = chancenIds[8][0];
    await gehe(`/verkaufschancen/${verloren}`);
    await klicke(seite.locator('button[name="nach"][value="neu"]'));
    assert.equal(await aktuellerStatus(), 'Neu');
    assert.doesNotMatch(await inhalt(), /Verlustgrund Kein Bedarf/);
    await fuelle({ kommentar: KUNDEN[8].verkaufschancen[0].verlustgrund });
    await klicke(seite.locator('button[name="nach"][value="verloren"]'));
    assert.equal(await aktuellerStatus(), 'Verloren');
    await gehe('/verkaufschancen');
    assert.deepEqual(await pipeline(), PIPELINE_ERWARTET);
  });

  await pruefe('E10', 'Liste der Verkaufschancen: Filter „Alle offenen“, „Gewonnen“ und Suche', async () => {
    await gehe('/verkaufschancen?ansicht=liste');
    assert.equal(await trefferzeile(), '15 Verkaufschancen · Gesamtwert 493.330,00 €');
    await seite.selectOption('#f-status', 'offen');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.equal(await trefferzeile(), '11 Verkaufschancen · Gesamtwert 392.100,00 €');
    await seite.selectOption('#f-status', 'gewonnen');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    assert.equal(await trefferzeile(), '2 Verkaufschancen · Gesamtwert 93.550,00 €');
    await seite.selectOption('#f-status', '');
    await seite.fill('#f-q', 'edelstahl');
    await klicke(knopf('Suchen', seite.locator('form.filterleiste')));
    const titel = (await seite.locator('table.tabelle tbody tr td:first-child').allInnerTexts()).map(eineZeile);
    assert.deepEqual(sortiert(titel), ['Edelstahl-Zuschnitte Sonderformat', 'Edelstahlbleche 1.4404 für Behälterserie', 'Unterkonstruktion Edelstahl']);
  });

  await pruefe('E11', 'Verkaufschance bearbeiten: Wert ändern wirkt sich auf die Summen aus, der Status bleibt', async () => {
    const id = chancenIds[5][0];
    await gehe(`/verkaufschancen/${id}`);
    await klicke(link('Bearbeiten'));
    assert.equal(await seite.inputValue('#f-wert'), '1.950,00');
    await fuelle({ wert: '2.450,00' });
    await speichere();
    assert.equal(await meldung(), 'Die Änderungen an der Verkaufschance wurden gespeichert.');
    assert.equal(await aktuellerStatus(), 'Neu');
    await gehe('/verkaufschancen');
    assert.deepEqual((await pipeline()).neu, { anzahl: 3, summe: '23.650 €' });
    await gehe(`/verkaufschancen/${id}/bearbeiten`);
    await fuelle({ wert: '1.950,00' });
    await speichere();
  });

  await pruefe('E12', 'Je Status ist genau der Regelschritt als Hauptaktion hervorgehoben; abgeschlossene Verkaufschancen haben keine', async () => {
    const beispiel = { neu: chancenIds[5][0], qualifiziert: chancenIds[2][0], angebot: chancenIds[0][0], verhandlung: chancenIds[1][0], gewonnen: chancenIds[0][1], verloren: chancenIds[3][1] };
    for (const [status, id] of Object.entries(beispiel)) {
      await gehe(`/verkaufschancen/${id}`);
      assert.equal(await aktuellerStatus(), STATUSNAME[status]);
      const hervorgehoben = await seite.locator('button[name="nach"].knopf-primaer').evaluateAll((knoepfe) => knoepfe.map((element) => element.value));
      assert.deepEqual(hervorgehoben, REGELSCHRITT[status] === null ? [] : [REGELSCHRITT[status]], `Status ${status}`);
    }
  });

  // ═══ F  Fällige Wiedervorlagen ════════════════════════════════════════════
  console.log(`F  ${GRUPPEN.F}`);

  await pruefe('F1', 'Alle 16 Wiedervorlagen beim Kunden anlegen (überfällig, heute, künftig)', async () => {
    for (const [i, kunde] of KUNDEN.entries()) {
      for (const wv of kunde.wiedervorlagen) {
        await gehe(`/kunden/${kundenIds[i]}`);
        await klicke(link('Wiedervorlage anlegen'));
        assert.equal(await seite.inputValue('#f-faellig_am'), plusTage(heute, 7), 'Vorschlag: in einer Woche');
        await fuelle({ betreff: wv.betreff, faellig_am: plusTage(heute, wv.inTagen), notiz: wv.notiz });
        if (wv.chance !== null) await seite.selectOption('#f-verkaufschance_id', String(chancenIds[i][wv.chance]));
        if (wv.ansprechpartner !== null) {
          const person = kunde.ansprechpartner[wv.ansprechpartner];
          await seite.selectOption('#f-ansprechpartner_id', { label: [person.vorname, person.nachname].filter(Boolean).join(' ') });
        }
        await speichere();
        assert.equal(await meldung(), 'Die Wiedervorlage wurde angelegt.');
        assert.equal(pfad(), `/kunden/${kundenIds[i]}`, 'danach wieder beim Kunden');
      }
    }
    // Zwei davon sind laut Beispieldaten bereits erledigt.
    for (const [i, kunde] of KUNDEN.entries()) {
      for (const wv of kunde.wiedervorlagen.filter((eintrag) => eintrag.erledigt)) {
        await gehe(`/kunden/${kundenIds[i]}`);
        await klicke(knopf(benannt('Erledigt', wv.betreff)));
        assert.equal(await meldung(), 'Die Wiedervorlage wurde als erledigt markiert.');
      }
    }
  });

  await pruefe('F2', 'Eingabeprüfung: Betreff und Fälligkeit sind Pflicht, der 30. Februar ist kein Datum', async () => {
    await gehe(`/wiedervorlagen/neu?kunde=${kundenIds[0]}`);
    await fuelle({ betreff: '', faellig_am: '' });
    erwarte(422);
    await speichere();
    let text = await inhalt();
    assert.match(text, /Bitte das Feld „Betreff“ ausfüllen\./);
    assert.match(text, /Bitte das Feld „Fällig am“ ausfüllen\./);
    const antwort = await sendeDirekt('/wiedervorlagen', { kunde_id: String(kundenIds[0]), betreff: 'Unmögliches Datum', faellig_am: '2027-02-30' });
    assert.equal(antwort.status(), 422);
    text = await antwort.text();
    assert.ok(text.includes('„Fällig am“: Bitte ein gültiges Datum angeben'));
  });

  await pruefe('F3', 'Übersicht: Kennzahl, Zähler in der Navigation und Liste der fälligen Wiedervorlagen stimmen', async () => {
    await gehe('/');
    const zahlen = await kennzahlen();
    assert.deepEqual(zahlen['Fällige Wiedervorlagen'], { wert: '6', zusatz: '4 überfällig · 2 heute' });
    assert.deepEqual(zahlen['Offene Verkaufschancen'], { wert: '11', zusatz: 'Wert 392.100 €' });
    assert.deepEqual(zahlen[`Gewonnen ${heute.slice(0, 4)}`], { wert: '93.550 €', zusatz: '2 Aufträge' });
    assert.deepEqual(zahlen.Kunden, { wert: '10', zusatz: '7 aktiv · 2 Interessenten' });
    assert.equal(await zaehlerInNavigation(), 6);
    assert.deepEqual(await wiedervorlagenIn(seite.locator('#faellig')), FAELLIG_ERWARTET);
    const klassen = await seite.locator('#faellig tbody tr').evaluateAll((zeilen) => zeilen.map((zeile) => zeile.className));
    assert.deepEqual(klassen, ['zeile-ueberfaellig', 'zeile-ueberfaellig', 'zeile-ueberfaellig', 'zeile-ueberfaellig', 'zeile-heute', 'zeile-heute']);
    const kommend = (await seite.locator('#kommend .terminliste li b').allInnerTexts()).map(eineZeile);
    assert.deepEqual(kommend, BALD_ERWARTET.slice(0, 5).map(([betreff]) => betreff), 'Vorschau: die nächsten fünf');
    await bild('01-uebersicht', 'Übersicht: sechs fällige Wiedervorlagen, davon vier überfällig', { ganzeSeite: true });
  });

  await pruefe('F4', 'Wiedervorlagen: „Fällig“, „Nächste 7 Tage“, „Alle offenen“ und „Erledigt“ zeigen das Richtige', async () => {
    await klicke(seite.locator('nav.reiter').getByRole('link', { name: /^Wiedervorlagen/ }));
    assert.deepEqual(await reiterZahlen(), { Fällig: 6, 'Nächste 7 Tage': 6, 'Alle offenen': 14, Erledigt: 2 });
    assert.deepEqual(await wiedervorlagenIn(seite), FAELLIG_ERWARTET);
    assert.equal(await trefferzeile(), '6 fällige Wiedervorlagen, davon 4 überfällig.');
    await bild('09-wiedervorlagen', 'Fällige Wiedervorlagen: überfällige zuerst, mit Aktionen');
    await klicke(seite.locator('.filterreiter').getByRole('link', { name: /^Nächste 7 Tage/ }));
    assert.deepEqual(await wiedervorlagenIn(seite), BALD_ERWARTET);
    await klicke(seite.locator('.filterreiter').getByRole('link', { name: /^Alle offenen/ }));
    assert.equal(await seite.locator('table.tabelle-wiedervorlagen tbody tr').count(), 14);
    await klicke(seite.locator('.filterreiter').getByRole('link', { name: /^Erledigt/ }));
    const erledigt = await wiedervorlagenIn(seite);
    assert.deepEqual(sortiert(erledigt.map(([betreff]) => betreff)), ['Bonitätsauskunft erneuern', 'Rückruf wegen Lieferterminen']);
    assert.ok(erledigt.every(([, frist]) => frist.startsWith(`erledigt am ${deutsch(heute)}`)));
  });

  await pruefe('F5', '„Erledigt“ nimmt eine Wiedervorlage aus den fälligen, „Wieder öffnen“ holt sie zurück', async () => {
    await gehe('/wiedervorlagen');
    await klicke(knopf(benannt('Erledigt', 'Auftragsbestätigung Verbundplatten versenden')));
    assert.equal(await meldung(), 'Die Wiedervorlage wurde als erledigt markiert.');
    assert.equal(pfad(), '/wiedervorlagen');
    assert.deepEqual(await wiedervorlagenIn(seite), FAELLIG_ERWARTET.slice(1));
    assert.equal(await zaehlerInNavigation(), 5);
    assert.deepEqual(await reiterZahlen(), { Fällig: 5, 'Nächste 7 Tage': 6, 'Alle offenen': 13, Erledigt: 3 });
    await gehe('/');
    assert.deepEqual((await kennzahlen())['Fällige Wiedervorlagen'], { wert: '5', zusatz: '3 überfällig · 2 heute' });
    await gehe('/wiedervorlagen?filter=erledigt');
    await klicke(knopf(benannt('Wieder öffnen', 'Auftragsbestätigung Verbundplatten versenden')));
    assert.equal(await meldung(), 'Die Wiedervorlage ist wieder offen.');
    await gehe('/wiedervorlagen');
    assert.deepEqual(await wiedervorlagenIn(seite), FAELLIG_ERWARTET);
  });

  await pruefe('F6', '„+1 Tag“ verschiebt eine überfällige Wiedervorlage auf morgen – sie ist dann nicht mehr fällig', async () => {
    await gehe('/');
    await klicke(seite.locator('#faellig').getByRole('button', { name: benannt('+1 Tag verschieben', 'Muster und Werkszeugnisse zusenden') }));
    assert.equal(await meldung(), 'Die Wiedervorlage wurde verschoben.');
    assert.equal(pfad(), '/', 'nach der Aktion wieder auf der Übersicht');
    assert.deepEqual(await wiedervorlagenIn(seite.locator('#faellig')), FAELLIG_ERWARTET.filter(([betreff]) => betreff !== 'Muster und Werkszeugnisse zusenden'));
    await gehe('/wiedervorlagen?filter=bald');
    const bald = await wiedervorlagenIn(seite);
    assert.ok(bald.some(([betreff, frist]) => betreff === 'Muster und Werkszeugnisse zusenden' && frist === 'morgen fällig'));
    assert.equal(bald.length, 7);
  });

  await pruefe('F7', 'Termin einer Wiedervorlage ändern: mit Datum von gestern ist sie wieder fällig', async () => {
    await gehe('/wiedervorlagen?filter=bald');
    await klicke(link(benannt('Bearbeiten', 'Muster und Werkszeugnisse zusenden')));
    assert.equal(await seite.inputValue('#f-faellig_am'), plusTage(heute, 1));
    assert.equal(await seite.inputValue('#f-betreff'), 'Muster und Werkszeugnisse zusenden');
    await fuelle({ faellig_am: plusTage(heute, -1) });
    await speichere();
    assert.equal(await meldung(), 'Die Änderungen an der Wiedervorlage wurden gespeichert.');
    await gehe('/wiedervorlagen');
    assert.deepEqual(await wiedervorlagenIn(seite), FAELLIG_ERWARTET);
    assert.equal(await zaehlerInNavigation(), 6);
  });

  await pruefe('F8', 'Wiedervorlage aus einer Verkaufschance heraus: Bezug vorbelegt, heute fällig, danach löschen', async () => {
    const id = chancenIds[1][0];
    await gehe(`/verkaufschancen/${id}`);
    await klicke(link('Wiedervorlage anlegen'));
    assert.equal(await seite.inputValue('#f-verkaufschance_id'), String(id), 'die Verkaufschance ist vorbelegt');
    await fuelle({ betreff: 'Statik-Unterlagen nachreichen', faellig_am: heute });
    await speichere();
    assert.equal(pfad(), `/verkaufschancen/${id}`, 'danach wieder bei der Verkaufschance');
    assert.deepEqual(await wiedervorlagenIn(seite.locator('#wiedervorlagen')), [
      ['Statik-Unterlagen nachreichen', 'heute fällig'],
      ['Preisgespräch Hallenneubau vorbereiten', 'in 2 Tagen fällig'],
    ]);
    assert.equal(await zaehlerInNavigation(), 7);
    await klicke(link(benannt('Bearbeiten', 'Statik-Unterlagen nachreichen')));
    await klicke(link('Löschen'));
    assert.match(await inhalt(), new RegExp(`Wiedervorlage „Statik-Unterlagen nachreichen“ \\(fällig am ${deutsch(heute).replace(/\./g, '\\.')}\\) wirklich löschen\\?`));
    await klicke(knopf('Endgültig löschen'));
    assert.equal(await meldung(), 'Die Wiedervorlage wurde gelöscht.');
    assert.equal(await zaehlerInNavigation(), 6);
  });

  await pruefe('F9', 'Kundenseite bündelt Ansprechpartner, Verkaufschancen und Wiedervorlagen des Kunden', async () => {
    await gehe(`/kunden/${kundenIds[9]}`);
    const kopf = async (id) => eineZeile(await seite.locator(`#${id} h2`).innerText());
    assert.equal(await kopf('ansprechpartner'), 'Ansprechpartner (2)');
    assert.equal(await kopf('verkaufschancen'), 'Verkaufschancen (2)');
    assert.equal(await kopf('wiedervorlagen'), 'Wiedervorlagen (2 offen)');
    const offen = await wiedervorlagenIn(seite.locator('#wiedervorlagen > .tabellenrahmen'));
    assert.deepEqual(offen, [['Gegenangebot Jahresbedarf prüfen', 'überfällig seit 2 Tagen'], ['Musterbleche abholen lassen', 'in 4 Tagen fällig']]);
    await seite.locator('#wiedervorlagen summary').click();
    assert.match(eineZeile(await seite.locator('#wiedervorlagen details').innerText()), /Bonitätsauskunft erneuern/);
    await bild('05-kunde', 'Kundenseite: Stammdaten, Ansprechpartner, Verkaufschancen und Wiedervorlagen', { ganzeSeite: true });
  });

  // ═══ G  Löschen ═══════════════════════════════════════════════════════════
  console.log(`G  ${GRUPPEN.G}`);

  await pruefe('G1', 'Elfter Kunde mit Ansprechpartner, Verkaufschance und Wiedervorlage; Löschen nimmt alles mit – und nur das', async () => {
    await gehe('/kunden/neu');
    await fuelle({ firma: 'Testkunde Löschprobe GmbH', ort: 'Leipzig', plz: '04109' });
    await speichere();
    const id = idAusAdresse();
    await klicke(link('Ansprechpartner hinzufügen'));
    await fuelle({ nachname: 'Löschmann' });
    await speichere();
    await klicke(link('Verkaufschance anlegen'));
    await fuelle({ titel: 'Löschprobe Auftrag', wert: '1.000,00' });
    await speichere();
    await gehe(`/kunden/${id}`);
    await klicke(link('Wiedervorlage anlegen'));
    await fuelle({ betreff: 'Löschprobe Wiedervorlage', faellig_am: heute });
    await speichere();
    assert.equal(await zaehlerInNavigation(), 7);
    await gehe('/kunden');
    assert.equal(await trefferzeile(), '11 Kunden');

    await gehe(`/kunden/${id}`);
    await klicke(link('Löschen'));
    const text = await inhalt();
    assert.match(text, /Kunde „Testkunde Löschprobe GmbH“ \(K-10012\) wirklich löschen\?/);
    assert.match(text, /Mit dem Kunden werden auch gelöscht: 1 Ansprechpartner, 1 Verkaufschance, 1 Wiedervorlage\./);
    await klicke(link('Abbrechen'));
    assert.match(await ueberschrift(), /^Testkunde Löschprobe GmbH/, '„Abbrechen“ löscht nichts');

    await klicke(link('Löschen'));
    await klicke(knopf('Endgültig löschen'));
    assert.equal(await meldung(), 'Der Kunde wurde gelöscht.');
    assert.equal(await trefferzeile(), '10 Kunden');
    assert.equal(await zaehlerInNavigation(), 6);
    erwarte(404);
    await gehe(`/kunden/${id}`);
    assert.match(await inhalt(), /Der Kunde wurde nicht gefunden\./);
    await gehe('/verkaufschancen');
    assert.deepEqual(await pipeline(), PIPELINE_ERWARTET);
    await gehe('/ansprechpartner');
    assert.equal(await trefferzeile(), '15 Ansprechpartner');
    return 'Kundennummer K-10012: gelöschte Nummern werden nicht neu vergeben';
  });

  // ═══ H  Dauerhaftigkeit ═══════════════════════════════════════════════════
  console.log(`H  ${GRUPPEN.H}`);

  async function momentaufnahme() {
    const stand = {};
    await gehe('/kunden?sortierung=nummer');
    stand.kunden = (await seite.locator('table.tabelle tbody tr').allInnerTexts()).map(eineZeile);
    await gehe('/verkaufschancen');
    stand.pipeline = await pipeline();
    await gehe('/wiedervorlagen');
    stand.reiter = await reiterZahlen();
    stand.faellig = await wiedervorlagenIn(seite);
    await gehe('/');
    stand.kennzahlen = await kennzahlen();
    return stand;
  }

  await pruefe('H1', 'Programm beenden und neu starten: alle Daten sind unverändert da', async () => {
    const vorher = await momentaufnahme();
    await server.stoppe();
    assert.equal(server.laeuft(), false);
    assert.ok(fs.statSync(datenbank).size > 0);
    await server.starte();
    const nachher = await momentaufnahme();
    assert.deepEqual(nachher, vorher);
    assert.equal(nachher.kunden.length, 10);
    assert.deepEqual(nachher.pipeline, PIPELINE_ERWARTET);
    assert.deepEqual(nachher.faellig, FAELLIG_ERWARTET);
  });

  await pruefe('H2', 'Datensicherung (npm run sicherung) erzeugt eine vollständige, lesbare Kopie', async () => {
    const lauf = spawnSync(process.execPath, ['scripts/sicherung.js', '--db', datenbank], { cwd: WURZEL, encoding: 'utf8' });
    assert.equal(lauf.status, 0, lauf.stderr);
    const ordner = path.join(arbeitsordner, 'sicherungen');
    const dateien = fs.readdirSync(ordner);
    assert.equal(dateien.length, 1);
    const kopie = new DatabaseSync(path.join(ordner, dateien[0]), { readOnly: true });
    const zahl = (tabelle) => kopie.prepare(`SELECT COUNT(*) AS n FROM ${tabelle}`).get().n;
    assert.deepEqual(
      { kunden: zahl('kunden'), ansprechpartner: zahl('ansprechpartner'), verkaufschancen: zahl('verkaufschancen'), wiedervorlagen: zahl('wiedervorlagen') },
      { kunden: 10, ansprechpartner: 15, verkaufschancen: 15, wiedervorlagen: 16 },
    );
    assert.equal(kopie.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    kopie.close();
    return `Sicherung: ${dateien[0]}`;
  });

  // ═══ I  Qualität ══════════════════════════════════════════════════════════
  console.log(`I  ${GRUPPEN.I}`);

  await pruefe('I1', 'Eingaben mit Markup werden als Text angezeigt und nicht ausgeführt', async () => {
    const boese = '<img src=x onerror="window.__xss=1"> & "Söhne" <b>fett</b>';
    await gehe('/kunden/neu');
    await fuelle({ firma: boese, ort: '<script>window.__xss=2</script>', notizen: '</textarea><script>window.__xss=3</script>' });
    await speichere();
    const id = idAusAdresse();
    assert.equal(await ueberschrift(), `${boese} Interessent`, 'der Name erscheint Zeichen für Zeichen als Text');
    for (const adresse of [`/kunden/${id}`, '/kunden', `/kunden/${id}/bearbeiten`, `/kunden/${id}/loeschen`, '/', `/kunden?q=${encodeURIComponent('<img')}`]) {
      await gehe(adresse);
      assert.equal(await seite.evaluate(() => window.__xss), undefined, adresse);
      assert.equal(await seite.locator('main img, main script, main b:text-is("fett")').count(), 0, adresse);
    }
    assert.deepEqual(dialoge, []);
    await gehe(`/kunden/${id}/loeschen`);
    await klicke(knopf('Endgültig löschen'));
    assert.equal(await trefferzeile(), '10 Kunden');
  });

  await pruefe('I2', 'Fremde Internetseite kann im Browser des Nutzers nichts ins CRM schreiben', async () => {
    // Eine zweite „Internetseite“ auf einem anderen Port mit einem Formular, das auf das CRM zielt.
    const fremdPort = await freierPort();
    const fremd = http.createServer((anfrage, antwort) => {
      antwort.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      antwort.end(
        `<!doctype html><title>Fremde Seite</title><form method="post" action="${basis}/kunden">` +
          '<input name="firma" value="Eingeschleust GmbH"><button>Gewinnspiel</button></form>',
      );
    });
    await new Promise((bereit) => fremd.listen(fremdPort, '127.0.0.1', bereit));
    const blatt = await kontext.newPage();
    try {
      await blatt.goto(`http://localhost:${fremdPort}/`);
      const antwort = blatt.waitForResponse((r) => r.url() === `${basis}/kunden` && r.request().method() === 'POST');
      await blatt.getByRole('button', { name: 'Gewinnspiel' }).click();
      const ergebnis = await antwort;
      assert.equal(ergebnis.status(), 403);
      assert.match(await blatt.locator('body').innerText(), /kam nicht aus dem CRM selbst/);
    } finally {
      await blatt.close();
      fremd.close();
    }
    // Auch ein Aufruf ganz ohne Herkunftsangabe kommt nicht aus einem Formular des CRM.
    const ohneHerkunft = await kontext.request.post(`${basis}/kunden`, { form: { firma: 'Eingeschleust GmbH' }, maxRedirects: 0 });
    assert.equal(ohneHerkunft.status(), 403);
    assert.deepEqual(await sucheKunden('Eingeschleust'), []);
  });

  await pruefe('I3', 'Doppelklick auf „Speichern“ legt nur einen Datensatz an', async () => {
    await gehe(`/wiedervorlagen/neu?kunde=${kundenIds[3]}`);
    await fuelle({ betreff: 'Doppelklick-Probe', faellig_am: plusTage(heute, 30) });
    await mitLaden(() => knopf('Speichern').dblclick());
    await seite.waitForLoadState('load');
    await gehe(`/kunden/${kundenIds[3]}`);
    const treffer = (await wiedervorlagenIn(seite.locator('#wiedervorlagen'))).filter(([betreff]) => betreff === 'Doppelklick-Probe');
    assert.equal(treffer.length, 1);
    await klicke(link(benannt('Bearbeiten', 'Doppelklick-Probe')));
    await klicke(link('Löschen'));
    await klicke(knopf('Endgültig löschen'));
  });

  await pruefe('I4', 'Formulare sind beschriftet, jede Seite hat genau eine Hauptüberschrift, Tastaturbedienung beginnt beim Sprunglink', async () => {
    const seiten = ['/', '/kunden', '/kunden/neu', `/kunden/${kundenIds[0]}`, `/kunden/${kundenIds[0]}/ansprechpartner/neu`, '/ansprechpartner', '/verkaufschancen',
      '/verkaufschancen?ansicht=liste', `/verkaufschancen/neu?kunde=${kundenIds[0]}`, `/verkaufschancen/${chancenIds[0][0]}`, '/wiedervorlagen',
      `/wiedervorlagen/neu?kunde=${kundenIds[0]}`, `/kunden/${kundenIds[0]}/loeschen`];
    for (const adresse of seiten) {
      await gehe(adresse);
      const befund = await seite.evaluate(() => {
        const sichtbar = (element) => element.type !== 'hidden' && element.getClientRects().length > 0;
        const ohneBeschriftung = [...document.querySelectorAll('input, select, textarea')]
          .filter(sichtbar)
          .filter((element) => element.labels.length === 0 && !element.getAttribute('aria-label'))
          .map((element) => element.name || element.id);
        const ohneText = [...document.querySelectorAll('button, a')].filter((element) => element.textContent.trim() === '' && !element.querySelector('img[alt]')).length;
        const bilderOhneAlt = [...document.querySelectorAll('img')].filter((element) => !element.hasAttribute('alt')).length;
        const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
        return {
          sprache: document.documentElement.lang,
          h1: document.querySelectorAll('h1').length,
          titel: document.title,
          ohneBeschriftung,
          ohneText,
          bilderOhneAlt,
          doppelteIds: ids.filter((id, i) => ids.indexOf(id) !== i),
        };
      });
      assert.equal(befund.sprache, 'de', adresse);
      assert.equal(befund.h1, 1, `${adresse}: genau eine h1`);
      assert.match(befund.titel, / · CRM MAG Metall GmbH$/, adresse);
      assert.deepEqual(befund.ohneBeschriftung, [], `${adresse}: Felder ohne Beschriftung`);
      assert.equal(befund.ohneText, 0, `${adresse}: Schaltflächen/Verweise ohne Text`);
      assert.equal(befund.bilderOhneAlt, 0, `${adresse}: Bilder ohne Alternativtext`);
      assert.deepEqual(befund.doppelteIds, [], `${adresse}: doppelte id`);
    }
    await gehe('/kunden');
    await seite.keyboard.press('Tab');
    assert.equal(await seite.evaluate(() => document.activeElement.textContent.trim()), 'Zum Inhalt springen');
    await seite.keyboard.press('Enter');
    assert.equal(await seite.evaluate(() => document.activeElement.id), 'inhalt');
    return `${seiten.length} Seiten geprüft`;
  });

  await pruefe('I5', 'Corporate Design: Simplex-Logo unverändert, Hausfarben und Schrift wie vorgegeben', async () => {
    await gehe('/');
    const befund = await seite.evaluate(() => {
      const stil = (auswahl, eigenschaft) => getComputedStyle(document.querySelector(auswahl)).getPropertyValue(eigenschaft);
      const logo = document.querySelector('.kopf-logo img');
      return {
        logoGeladen: logo.complete && logo.naturalWidth > 0,
        logoSeitenverhaeltnis: Math.round((logo.getBoundingClientRect().width / logo.getBoundingClientRect().height) * 100) / 100,
        logoNatuerlich: Math.round((logo.naturalWidth / logo.naturalHeight) * 100) / 100,
        band: stil('.band', 'background-color'),
        schrift: stil('body', 'font-family'),
        text: stil('body', 'color'),
        grund: stil('body', 'background-color'),
        tabellenkopf: stil('table.tabelle th', 'background-color'),
        primaer: stil('.knopf-primaer', 'background-color'),
        rundung: stil('.knopf-primaer', 'border-radius'),
        schatten: stil('.kennzahl', 'box-shadow'),
      };
    });
    assert.equal(befund.logoGeladen, true);
    assert.ok(Math.abs(befund.logoSeitenverhaeltnis - befund.logoNatuerlich) < 0.1, `das Logo wird nicht verzerrt (${befund.logoSeitenverhaeltnis} statt ${befund.logoNatuerlich})`);
    assert.equal(befund.band, 'rgb(230, 65, 53)', 'Signalrot #e64135');
    assert.match(befund.schrift, /^Arial/);
    assert.equal(befund.text, 'rgb(0, 0, 0)');
    assert.equal(befund.grund, 'rgb(255, 255, 255)');
    assert.equal(befund.tabellenkopf, 'rgb(92, 126, 150)', 'Stahlblau #5c7e96');
    assert.equal(befund.primaer, 'rgb(230, 65, 53)');
    assert.equal(befund.rundung, '2px');
    assert.equal(befund.schatten, 'none');
    const original = fs.readFileSync(path.join(WURZEL, 'public', 'img', 'smx_logo_2018_srgb_black.svg'));
    const geliefert = await kontext.request.get(basis + (await seite.getAttribute('.kopf-logo img', 'src')));
    assert.ok(original.equals(await geliefert.body()), 'das Logo wird unverändert ausgeliefert');
  });

  await pruefe('I6', 'Schmale Bildschirme (390 px): keine Seite läuft seitlich über, alles bleibt erreichbar', async () => {
    const mobil = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'de-DE' });
    const blatt = await mobil.newPage();
    beobachte(blatt, 'Mobilansicht');
    try {
      const seiten = ['/', '/kunden', `/kunden/${kundenIds[0]}`, '/kunden/neu', '/ansprechpartner', '/verkaufschancen', '/verkaufschancen?ansicht=liste',
        `/verkaufschancen/${chancenIds[6][0]}`, '/wiedervorlagen', '/wiedervorlagen?filter=offen', `/wiedervorlagen/neu?kunde=${kundenIds[0]}`];
      for (const adresse of seiten) {
        await blatt.goto(basis + adresse, { waitUntil: 'load' });
        const breite = await blatt.evaluate(() => ({ inhalt: document.documentElement.scrollWidth, fenster: document.documentElement.clientWidth }));
        assert.ok(breite.inhalt <= breite.fenster, `${adresse}: Inhalt ${breite.inhalt} px breiter als Fenster ${breite.fenster} px`);
      }
      await blatt.goto(`${basis}/`, { waitUntil: 'load' });
      await bild('10-mobil-uebersicht', 'Übersicht auf dem Smartphone (390 px)', { blatt });
      await blatt.goto(`${basis}/wiedervorlagen`, { waitUntil: 'load' });
      await blatt.getByRole('button', { name: benannt('+1 Woche verschieben', 'Entscheidung Behälterserie abfragen') }).click();
      await blatt.waitForLoadState('load');
      assert.match(await blatt.locator('.meldung-ok').innerText(), /verschoben/);
      await bild('11-mobil-wiedervorlagen', 'Fällige Wiedervorlagen auf dem Smartphone', { blatt });
      return `${seiten.length} Seiten geprüft`;
    } finally {
      await mobil.close();
    }
  });

  await pruefe('I7', 'Ohne JavaScript bleibt das CRM vollständig bedienbar', async () => {
    const ohne = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
    const blatt = await ohne.newPage();
    try {
      await blatt.goto(`${basis}/kunden/neu`, { waitUntil: 'load' });
      await blatt.fill('#f-firma', 'Ohne Skript GmbH');
      await Promise.all([blatt.waitForEvent('load'), blatt.getByRole('button', { name: 'Speichern' }).click()]);
      assert.match(await blatt.locator('h1').innerText(), /^Ohne Skript GmbH/);
      assert.match(await blatt.locator('.meldung-ok').innerText(), /Der Kunde wurde angelegt\./);
      const id = Number(/\/kunden\/(\d+)/.exec(blatt.url())[1]);
      await blatt.goto(`${basis}/kunden/${id}/loeschen`, { waitUntil: 'load' });
      await Promise.all([blatt.waitForEvent('load'), blatt.getByRole('button', { name: 'Endgültig löschen' }).click()]);
      assert.match(await blatt.locator('.trefferzeile').innerText(), /^10 Kunden$/);
    } finally {
      await ohne.close();
    }
  });

  await pruefe('I8', 'Ungewöhnliche Adressen bringen den Server nicht zum Absturz', async () => {
    const adressen = ['/kunden%0d%0aX-Test:1/', '/%5Cboese.example/', '//boese.example/', '/%', '/kunden/%00', '/static/../package.json', `/${'a/'.repeat(3000)}`];
    const antworten = [];
    for (const adresse of adressen) antworten.push(await rohAnfrage(port, adresse));
    assert.ok(antworten.every((status) => [400, 404].includes(status)), `Antworten: ${antworten.join(', ')}`);
    assert.equal(server.laeuft(), true, 'der Serverprozess läuft weiter');
    assert.equal(await hole(`${basis}/`), 200);
    return `Antworten: ${antworten.join(', ')}`;
  });

  await pruefe('I9', 'Unbekannte Adressen und gelöschte Datensätze ergeben eine verständliche Fehlerseite', async () => {
    erwarte(404);
    await gehe('/gibt-es-nicht');
    assert.equal(await ueberschrift(), 'Seite nicht gefunden');
    assert.match(await inhalt(), /Diese Seite gibt es nicht\./);
    await klicke(link('Zur Übersicht'));
    assert.equal(pfad(), '/');
    erwarte(404);
    await gehe('/verkaufschancen/99999');
    assert.match(await inhalt(), /Die Verkaufschance wurde nicht gefunden\./);
  });

  await pruefe('I10', 'Während des gesamten Laufs: keine Skriptfehler, keine verletzte Inhaltsrichtlinie, keine unerwarteten Fehlerantworten', async () => {
    assert.deepEqual(unerwartet, []);
    assert.deepEqual(erwarteteAntworten, [], 'jede angekündigte Fehlerantwort ist auch eingetreten');
    assert.deepEqual(dialoge, []);
    assert.doesNotMatch(server.ausgabe, /Fehler bei|Error|Unhandled|uncaught/i, 'das Serverprotokoll enthält keine Fehler');
  });

  await browser.close();
  await server.stoppe();
  fs.rmSync(arbeitsordner, { recursive: true, force: true });

  const bestanden = pruefungen.filter((eintrag) => eintrag.ok).length;
  const ergebnis = {
    zeitpunkt: new Date().toISOString(),
    datum: heute,
    dauer_s: Math.round((Date.now() - beginn) / 100) / 10,
    node: process.version,
    browser: `Chromium ${browserVersion}`,
    playwright: playwrightVersion,
    kunden: KUNDEN.map((kunde, i) => ({
      nummer: `K-${10001 + i}`, firma: kunde.firma, ort: kunde.ort, ansprechpartner: kunde.ansprechpartner.length,
      verkaufschancen: kunde.verkaufschancen.length, wiedervorlagen: kunde.wiedervorlagen.length,
    })),
    gruppen: GRUPPEN,
    gesamt: pruefungen.length,
    bestanden,
    fehlgeschlagen: pruefungen.length - bestanden,
    pruefungen,
    bilder,
  };
  fs.writeFileSync(path.join(ERGEBNISSE, 'abnahme.json'), `${JSON.stringify(ergebnis, null, 2)}\n`);
  console.log(`\n${bestanden} von ${pruefungen.length} Prüfungen bestanden (${ergebnis.dauer_s} s). Ergebnis: tests/ergebnisse/abnahme.json\n`);
  process.exitCode = bestanden === pruefungen.length ? 0 : 1;
}

main().catch((fehler) => {
  console.error(fehler);
  process.exit(1);
});
