#!/usr/bin/env node
'use strict';

/**
 * Führt alle Tests aus und schreibt den Testbericht:
 *
 *   docs/TESTBERICHT.md      liest sich direkt im Repository
 *   docs/Testbericht.html    im Corporate Design, zum Öffnen im Browser und zum Drucken
 *   docs/bilder/             Bildschirmfotos aus dem Abnahmetest
 *
 *   npm run testbericht
 *   npm run testbericht -- --ohne-browser            ohne den Abnahmetest im Browser (kein Playwright nötig)
 *   npm run testbericht -- --eigenstaendig <datei>   zusätzlich eine einzelne HTML-Datei mit eingebetteten
 *                                                    Bildern, zum Weitergeben
 *
 * Die Zahlen im Bericht stammen immer aus diesem Lauf. Fest hinterlegt ist nur, was sich
 * nicht messen lässt: die Liste der behobenen Fehler und der bekannten Grenzen
 * (scripts/testbericht/inhalt.js).
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');

require('../src/db'); // unterdrückt den Hinweis, dass die SQLite-Anbindung von Node.js als experimentell gilt
const { DatabaseSync } = require('node:sqlite');
const fmt = require('../src/format');
const { STATUS, UEBERGAENGE, statusName } = require('../src/domain/status');
const { kundenstatusName } = require('../src/domain/kunden');
const { vollerName } = require('../src/domain/ansprechpartner');
const { KUNDEN } = require('../demo/demodaten');
const inhalt = require('./testbericht/inhalt');
const { alsHtml } = require('./testbericht/seite');
const { alsMarkdown } = require('./testbericht/markdown');

const WURZEL = path.join(__dirname, '..');
const DOCS = path.join(WURZEL, 'docs');
const BILDER = path.join(DOCS, 'bilder');
const ERGEBNISSE = path.join(WURZEL, 'tests', 'ergebnisse');
const FIRMENNAME = 'MAG Metall GmbH';

/** Einstellungen des eigenen CRM (Passwort, Port …) sollen keinen Testlauf beeinflussen. */
const UMGEBUNG = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CRM_') && name !== 'PORT'));

const GRUPPEN = [
  { name: 'Unit-Tests', ordner: 'tests/unit' },
  { name: 'Integrationstests', ordner: 'tests/integration' },
];

const zahl = (wert) => wert.toLocaleString('de-DE');
const sekunden = (ms) => (ms / 1000).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const mehrzahl = (anzahl, einzahl, mehrzahlform) => `${zahl(anzahl)} ${anzahl === 1 ? einzahl : mehrzahlform}`;
/** „a“, „a und b“, „a, b und c“ */
const aufgezaehlt = (teile) => (teile.length <= 1 ? teile.join('') : `${teile.slice(0, -1).join(', ')} und ${teile.at(-1)}`);

// ── Testläufe ────────────────────────────────────────────────────────────────

function automatischeTests() {
  return GRUPPEN.map((gruppe) => {
    const dateien = fs
      .readdirSync(path.join(WURZEL, gruppe.ordner))
      .filter((name) => name.endsWith('.test.js'))
      .sort()
      .map((name) => `${gruppe.ordner}/${name}`);
    console.log(`${gruppe.name}: ${dateien.length} Dateien …`);
    const beginn = Date.now();
    const lauf = spawnSync(
      process.execPath,
      ['--test', '--test-reporter=./tests/berichter.js', '--test-reporter-destination=stdout', ...dateien],
      { cwd: WURZEL, env: UMGEBUNG, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    const ereignisse = String(lauf.stdout ?? '')
      .split('\n')
      .filter((zeile) => zeile.startsWith('{"ok":'))
      .map((zeile) => JSON.parse(zeile))
      .filter((ereignis) => ereignis.art !== 'suite');

    const jeDatei = dateien.map((datei) => {
      const eigene = ereignisse.filter((ereignis) => path.resolve(ereignis.datei) === path.join(WURZEL, datei));
      return {
        name: datei,
        inhalt: inhalt.TESTDATEIEN[datei] ?? '',
        tests: eigene.length,
        bestanden: eigene.filter((ereignis) => ereignis.ok).length,
        fehlgeschlagen: eigene.filter((ereignis) => !ereignis.ok).length,
      };
    });
    const fehler = ereignisse
      .filter((ereignis) => !ereignis.ok)
      .map((ereignis) => ({
        datei: path.relative(WURZEL, ereignis.datei || WURZEL).split(path.sep).join('/'),
        name: ereignis.name,
        meldung: ereignis.fehler.split('\n').slice(0, 12).join('\n'),
      }));
    // Bricht der Lauf ab, ohne dass ein einzelner Test als fehlgeschlagen gemeldet wurde,
    // darf das nicht als „bestanden“ durchgehen.
    if (lauf.status !== 0 && fehler.length === 0) {
      fehler.push({ datei: gruppe.ordner, name: 'Testlauf abgebrochen', meldung: String(lauf.stderr || lauf.error || `Exit-Code ${lauf.status}`).slice(0, 2000) });
    }
    const tests = jeDatei.reduce((summe, datei) => summe + datei.tests, 0);
    const bestanden = jeDatei.reduce((summe, datei) => summe + datei.bestanden, 0);
    console.log(`  ${bestanden} von ${tests} bestanden`);
    return { name: gruppe.name, dateien: jeDatei, tests, bestanden, fehlgeschlagen: fehler.length, fehler, dauer_ms: Date.now() - beginn };
  });
}

/** „npm run demo“: lädt die zehn Beispielkunden in eine leere Datenbank – und nur in eine leere. */
function beispieldaten() {
  console.log('Beispieldaten …');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-bericht-'));
  const datei = path.join(ordner, 'demo.sqlite');
  try {
    const lade = () => spawnSync(process.execPath, ['scripts/demo-laden.js', '--db', datei], { cwd: WURZEL, env: UMGEBUNG, encoding: 'utf8' });
    const erster = lade();
    const zweiter = lade();
    let zahlen = {};
    if (erster.status === 0) {
      const db = new DatabaseSync(datei, { readOnly: true });
      const anzahl = (tabelle) => db.prepare(`SELECT COUNT(*) AS n FROM ${tabelle}`).get().n;
      zahlen = { kunden: anzahl('kunden'), ansprechpartner: anzahl('ansprechpartner'), verkaufschancen: anzahl('verkaufschancen'), wiedervorlagen: anzahl('wiedervorlagen') };
      db.close();
    }
    const erwartet = {
      kunden: KUNDEN.length,
      ansprechpartner: KUNDEN.reduce((summe, kunde) => summe + kunde.ansprechpartner.length, 0),
      verkaufschancen: KUNDEN.reduce((summe, kunde) => summe + kunde.verkaufschancen.length, 0),
      wiedervorlagen: KUNDEN.reduce((summe, kunde) => summe + kunde.wiedervorlagen.length, 0),
    };
    const geladen = erster.status === 0 && JSON.stringify(zahlen) === JSON.stringify(erwartet);
    const geschuetzt = zweiter.status === 1;
    const ok = geladen && geschuetzt;
    console.log(`  ${ok ? 'bestanden' : 'fehlgeschlagen'}`);
    return {
      ok,
      text: ok
        ? `Der Befehl npm run demo lädt ${mehrzahl(zahlen.kunden, 'Kunde', 'Kunden')}, ${zahlen.ansprechpartner} Ansprechpartner, ` +
          `${zahlen.verkaufschancen} Verkaufschancen und ${zahlen.wiedervorlagen} Wiedervorlagen in eine leere Datenbank. ` +
          'In eine bereits gefüllte Datenbank lädt er nichts, damit sich Beispiel- und echte Daten nicht vermischen.'
        : !geladen
          ? `Das Laden der Beispieldaten ist fehlgeschlagen: ${String(erster.stderr || erster.stdout).trim() || JSON.stringify(zahlen)}`
          : 'Ein zweiter Aufruf hätte abgelehnt werden müssen, weil die Datenbank bereits gefüllt war.',
    };
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
}

function browsertest(ohneBrowser) {
  if (ohneBrowser) return { daten: null, grund: 'Der Bericht wurde mit der Option --ohne-browser erzeugt.' };
  console.log('Abnahmetest im Browser …');
  const ergebnisdatei = path.join(ERGEBNISSE, 'abnahme.json');
  fs.rmSync(ergebnisdatei, { force: true });
  const lauf = spawnSync(process.execPath, ['tests/e2e/abnahme.js'], { cwd: WURZEL, env: UMGEBUNG, stdio: 'inherit' });
  if (lauf.status === 2) {
    return { daten: null, grund: 'Playwright mit Chromium ist auf diesem Rechner nicht installiert (siehe README, Abschnitt Tests).' };
  }
  if (!fs.existsSync(ergebnisdatei)) {
    return { daten: null, grund: `Der Abnahmetest wurde vorzeitig beendet (Exit-Code ${lauf.status}); es liegt kein Ergebnis vor.`, abgebrochen: true };
  }
  return { daten: JSON.parse(fs.readFileSync(ergebnisdatei, 'utf8')), grund: '' };
}

// ── Aufbereitung ─────────────────────────────────────────────────────────────

function bildgroesse(datei) {
  const kopf = Buffer.alloc(24);
  const fd = fs.openSync(datei, 'r');
  try {
    fs.readSync(fd, kopf, 0, 24, 0);
  } finally {
    fs.closeSync(fd);
  }
  return { breite: kopf.readUInt32BE(16), hoehe: kopf.readUInt32BE(20) };
}

function kundenzeilen() {
  return KUNDEN.map((kunde, i) => {
    const offen = kunde.wiedervorlagen.filter((eintrag) => !eintrag.erledigt);
    const teile = [
      [offen.filter((eintrag) => eintrag.inTagen < 0).length, 'überfällig'],
      [offen.filter((eintrag) => eintrag.inTagen === 0).length, 'heute fällig'],
      [offen.filter((eintrag) => eintrag.inTagen > 0).length, 'künftig'],
      [kunde.wiedervorlagen.length - offen.length, 'erledigt'],
    ].filter(([anzahl]) => anzahl > 0);
    return {
      nummer: `K-${10001 + i}`,
      firma: kunde.firma,
      ort: kunde.ort,
      status: kundenstatusName(kunde.status),
      ansprechpartner: kunde.ansprechpartner.map((person) => vollerName(person)),
      verkaufschancen: kunde.verkaufschancen.map((chance) => ({ titel: chance.titel, wert: chance.wert, status: statusName(chance.weg.at(-1) ?? 'neu') })),
      wiedervorlagen: teile.map(([anzahl, was]) => `${anzahl} ${was}`).join(', '),
    };
  });
}

function baueModell({ automatisch, demo, abnahme, abnahmeGrund, abgebrochen = false, jetzt }) {
  const alleDateien = automatisch.flatMap((gruppe) => gruppe.dateien);
  const a = {
    gruppen: automatisch,
    tests: automatisch.reduce((summe, gruppe) => summe + gruppe.tests, 0),
    bestanden: automatisch.reduce((summe, gruppe) => summe + gruppe.bestanden, 0),
    fehler: automatisch.flatMap((gruppe) => gruppe.fehler),
    dauer_ms: automatisch.reduce((summe, gruppe) => summe + gruppe.dauer_ms, 0),
  };
  a.fehlgeschlagen = a.fehler.length;
  a.zusammenfassung =
    `${zahl(a.bestanden)} von ${zahl(a.tests)} Tests in ${alleDateien.length} Dateien bestanden (Laufzeit ${sekunden(a.dauer_ms)} Sekunden). ` +
    'Sie laufen mit „npm test“ ohne zusätzliche Pakete und arbeiten mit einem festen Datum, damit das Ergebnis nicht vom Tag der Ausführung abhängt.';

  const summen = {
    ansprechpartner: KUNDEN.reduce((summe, kunde) => summe + kunde.ansprechpartner.length, 0),
    verkaufschancen: KUNDEN.reduce((summe, kunde) => summe + kunde.verkaufschancen.length, 0),
    wiedervorlagen: KUNDEN.reduce((summe, kunde) => summe + kunde.wiedervorlagen.length, 0),
  };

  // Abnahmetest: Prüfungen je Gruppe, in der Reihenfolge der Buchstaben
  let abnahmeModell = null;
  const jeGruppe = new Map();
  if (abnahme) {
    for (const pruefung of abnahme.pruefungen) {
      if (!jeGruppe.has(pruefung.gruppe)) jeGruppe.set(pruefung.gruppe, []);
      jeGruppe.get(pruefung.gruppe).push(pruefung);
    }
    abnahmeModell = {
      gesamt: abnahme.gesamt,
      bestanden: abnahme.bestanden,
      fehlgeschlagen: abnahme.fehlgeschlagen,
      zusammenfassung:
        `${abnahme.bestanden} von ${abnahme.gesamt} Prüfungen bestanden (Laufzeit ${sekunden(abnahme.dauer_s * 1000)} Sekunden, ${abnahme.browser}). ` +
        'Die Prüfungen bauen aufeinander auf: Die Datensätze der zehn Kunden entstehen in den Gruppen A, D, E und F und werden in den übrigen weiterverwendet.',
      gruppen: [...jeGruppe.keys()].sort().map((buchstabe) => {
        const pruefungen = jeGruppe.get(buchstabe);
        return {
          buchstabe,
          name: abnahme.gruppen?.[buchstabe] ?? '',
          pruefungen,
          gesamt: pruefungen.length,
          bestanden: pruefungen.filter((pruefung) => pruefung.ok).length,
        };
      }),
    };
  }

  const nachweis = (gruppe) => {
    const pruefungen = jeGruppe.get(gruppe) ?? [];
    if (!abnahme || pruefungen.length === 0) {
      return { nachweis: 'Abnahmetest im Browser', ergebnis: { art: 'offen', text: 'nicht im Browser geprüft' } };
    }
    const ok = pruefungen.filter((pruefung) => pruefung.ok).length;
    const bereich = pruefungen.length === 1 ? pruefungen[0].id : `${pruefungen[0].id}–${pruefungen.at(-1).id}`;
    return {
      nachweis: `${pruefungen.length === 1 ? 'Prüfung' : 'Prüfungen'} ${bereich} im Browser`,
      ergebnis:
        ok === pruefungen.length
          ? { art: 'ok', text: `erfüllt (${ok} von ${ok})` }
          : { art: 'fehler', text: `nicht erfüllt (${ok} von ${pruefungen.length})` },
    };
  };
  const eingabe = abnahme ? abnahme.pruefungen.filter((pruefung) => inhalt.EINGABE_DER_ZEHN_KUNDEN.includes(pruefung.id)) : [];
  const ziele = [
    ...inhalt.ZIELE.map((eintrag) => ({ ziel: eintrag.ziel, ...nachweis(eintrag.gruppe) })),
    {
      ziel: 'Verifikation mit zehn fiktiven Kunden',
      nachweis: `Prüfungen ${inhalt.EINGABE_DER_ZEHN_KUNDEN.join(', ')}: alle Datensätze über die Oberfläche eingegeben`,
      ergebnis:
        eingabe.length === 0
          ? { art: 'offen', text: 'nicht im Browser geprüft' }
          : eingabe.every((pruefung) => pruefung.ok) && eingabe.length === inhalt.EINGABE_DER_ZEHN_KUNDEN.length
            ? { art: 'ok', text: 'erfüllt' }
            : { art: 'fehler', text: 'nicht erfüllt' },
    },
  ];

  // Was in diesem Lauf nicht bestanden ist – genau benannt, damit die Überschrift nichts zusammenzählt, was nicht zusammengehört.
  const nichtBestandeneTests = a.tests - a.bestanden;
  const nichtBestanden = [
    abnahme && abnahme.fehlgeschlagen > 0 ? `${abnahme.fehlgeschlagen} von ${abnahme.gesamt} Abnahmeprüfungen im Browser` : null,
    nichtBestandeneTests > 0
      ? `${zahl(nichtBestandeneTests)} von ${zahl(a.tests)} automatischen Tests`
      : a.fehlgeschlagen > 0
        ? 'ein abgebrochener Lauf der automatischen Tests'
        : null,
    demo.ok ? null : 'das Laden der Beispieldaten',
  ].filter(Boolean);
  const fehlgeschlagen = a.fehlgeschlagen + (abnahme ? abnahme.fehlgeschlagen : 0) + (demo.ok ? 0 : 1);
  const allesBestanden = fehlgeschlagen === 0 && !abgebrochen;
  const ohneAbnahme = abgebrochen ? 'der Abnahmetest im Browser wurde vorzeitig beendet' : 'der Abnahmetest im Browser wurde nicht ausgeführt';
  const ueberschrift =
    fehlgeschlagen > 0
      ? `Nicht bestanden: ${aufgezaehlt(nichtBestanden)}${abnahme ? '' : `; ${ohneAbnahme}`}`
      : abnahme
        ? 'Alle geforderten Abläufe funktionieren mit den zehn fiktiven Kunden'
        : `Die automatischen Tests sind bestanden; ${ohneAbnahme}`;
  const durchsicht = inhalt.BEHOBENE_FEHLER.map((eintrag, i) => (eintrag.gefunden === inhalt.DURCHSICHT ? i + 1 : 0)).filter(Boolean);

  const erlaubt = Object.values(UEBERGAENGE).reduce((summe, liste) => summe + liste.length, 0);
  const denkbar = STATUS.length * STATUS.length;

  const bilder = (abnahme?.bilder ?? [])
    .filter((bild) => fs.existsSync(path.join(ERGEBNISSE, 'bilder', bild.datei)))
    .sort((a, b) => a.datei.localeCompare(b.datei)) // die Nummer im Dateinamen gibt die Reihenfolge im Bericht vor
    .map((bild) => {
      const groesse = bildgroesse(path.join(ERGEBNISSE, 'bilder', bild.datei));
      return { ...bild, ...groesse, schmal: groesse.breite <= 800 };
    });

  return {
    titel: `Testbericht – CRM ${FIRMENNAME}`,
    firmenname: FIRMENNAME,
    zeitpunkt: `${fmt.zeitpunkt(jetzt.toISOString())} Uhr`,
    ueberschrift,
    einleitung: [
      'Geprüft wurde, ob sich mit dem CRM Kunden anlegen, bearbeiten und suchen, Verkaufschancen durch die definierten Status ' +
        'führen und fällige Wiedervorlagen sehen lassen. ' +
        (abnahme
          ? `Dafür wurden zehn frei erfundene Kunden mit ${summen.ansprechpartner} Ansprechpartnern, ${summen.verkaufschancen} Verkaufschancen ` +
            `und ${summen.wiedervorlagen} Wiedervorlagen in einem Browser über die Oberfläche eingegeben – in ein frisch gestartetes Programm mit leerer Datenbank.`
          : `Vorgesehen ist dafür ein Abnahmetest, der zehn frei erfundene Kunden mit ${summen.ansprechpartner} Ansprechpartnern, ` +
            `${summen.verkaufschancen} Verkaufschancen und ${summen.wiedervorlagen} Wiedervorlagen in einem Browser über die Oberfläche eingibt. ` +
            'Dieser Teil fehlt in diesem Lauf; die Aussagen unten stützen sich allein auf die automatischen Tests.'),
      (abnahme
        ? `Ergebnis: ${abnahme.bestanden} von ${abnahme.gesamt} Abnahmeprüfungen im Browser und ${zahl(a.bestanden)} von ${zahl(a.tests)} automatischen Tests sind bestanden. `
        : `Ergebnis: ${zahl(a.bestanden)} von ${zahl(a.tests)} automatischen Tests sind bestanden; ${ohneAbnahme}. `) +
        (allesBestanden
          ? `Beim Testen und bei der Durchsicht des Programmcodes wurden ${inhalt.BEHOBENE_FEHLER.length} Fehler gefunden und behoben (Abschnitt 7).`
          : `Zuvor wurden ${inhalt.BEHOBENE_FEHLER.length} Fehler gefunden und behoben (Abschnitt 7); was in diesem Lauf nicht bestanden ist, ist dort nicht enthalten und offen.`),
    ],
    kennzahlen: [
      {
        name: 'Abnahme im Browser',
        wert: abnahme ? `${abnahme.bestanden} / ${abnahme.gesamt}` : '–',
        zusatz: abnahme ? (abnahme.fehlgeschlagen === 0 ? 'alle Prüfungen bestanden' : `${abnahme.fehlgeschlagen} Prüfungen fehlgeschlagen`) : 'nicht ausgeführt',
        hervorgehoben: !abnahme || abnahme.fehlgeschlagen > 0,
      },
      {
        name: 'Automatische Tests',
        wert: `${zahl(a.bestanden)} / ${zahl(a.tests)}`,
        zusatz: a.fehlgeschlagen === 0 ? `alle bestanden · ${alleDateien.length} Testdateien` : `${a.fehlgeschlagen} fehlgeschlagen`,
        hervorgehoben: a.fehlgeschlagen > 0,
      },
      {
        name: 'Fiktive Kunden',
        wert: String(KUNDEN.length),
        zusatz: `${summen.ansprechpartner} Ansprechpartner · ${summen.verkaufschancen} Verkaufschancen · ${summen.wiedervorlagen} Wiedervorlagen`,
      },
      {
        name: allesBestanden ? 'Gefundene Fehler' : 'Behobene Fehler',
        wert: String(inhalt.BEHOBENE_FEHLER.length),
        zusatz: allesBestanden ? 'alle behoben und durch Tests abgesichert' : 'aus früheren Läufen – die offenen Punkte dieses Laufs kommen hinzu',
      },
    ],
    ziele,
    ergaenzend: inhalt.ERGAENZEND.map((eintrag) => ({ ziel: eintrag.ziel, ...nachweis(eintrag.gruppe) })),
    vorgehen: {
      absaetze: [
        'Das Repository war zu Beginn leer; es gab keinen vorhandenen Code, der hätte weiterverwendet werden können. ' +
          'Übernommen wurde das vorhandene Corporate Design (Farben, Schrift, Logo). Geprüft wurde auf drei Ebenen:',
      ],
      ebenen: [
        {
          name: 'Abnahmetest im Browser',
          ort: 'tests/e2e/abnahme.js',
          text:
            'Das CRM wird als eigenes Programm mit leerer Datenbank gestartet. Ein ferngesteuerter Browser legt die zehn Kunden über die ' +
            'Formulare an und führt alle Abläufe so aus wie bei der täglichen Arbeit – einschließlich Fehleingaben, Neustart des Programms ' +
            'und Smartphone-Breite. Die erwarteten Ergebnisse (Trefferlisten, Summen, Reihenfolgen) stehen ausgeschrieben im Test und werden ' +
            'nicht aus dem Programm abgeleitet.',
        },
        {
          name: 'Integrationstests',
          ort: 'tests/integration/',
          text: 'Anfragen an die laufende Anwendung mit festem Datum, vor allem für Sonderfälle und Sicherheit: fremde Formulare, manipulierte Adressen, Anmeldung, Tageswechsel.',
        },
        {
          name: 'Unit-Tests',
          ort: 'tests/unit/',
          text: 'Die Regeln für sich: Statuswechsel, Fälligkeit, Suche, Beträge, Datum und Zeitzonen.',
        },
      ],
      danach: [
        'Zusätzlich wurde der Programmcode unabhängig von diesen Tests durchgesehen: Eine zweite, getrennt arbeitende KI-Instanz hat ' +
          'gezielt nach Schwachstellen gesucht; jeder Fund wurde mit einer Gegenprobe am Programm bestätigt, bevor er behoben wurde. Dabei fielen ' +
          `${mehrzahl(durchsicht.length, 'weiterer Fehler', 'weitere Fehler')} auf, die die Tests bis dahin nicht erfasst hatten ` +
          `(Abschnitt 7, Nr. ${durchsicht[0]}–${durchsicht.at(-1)}) – einer von mittlerem Gewicht (Nr. ${durchsicht[0]}), die übrigen gering. ` +
          'Jeder davon ist behoben und seither durch eigene Tests abgesichert. Eine Prüfung durch Menschen – fachlich oder als ' +
          'Sicherheitsgutachten – hat nicht stattgefunden.',
      ],
    },
    umgebung: [
      ['Datum des Testlaufs', fmt.langesDatum(fmt.heuteLokal(jetzt))],
      ['Node.js', process.version],
      ['Browser', abnahme ? `${abnahme.browser}${abnahme.playwright ? `, ferngesteuert mit Playwright ${abnahme.playwright}` : ''}` : 'nicht verwendet'],
      ['Betriebssystem', `${os.type()} (${os.arch()})`],
      ['Zeitzone', Intl.DateTimeFormat().resolvedOptions().timeZone],
    ],
    kundenHinweis:
      'Alle Firmen, Personen, Anschriften und Vorgänge sind frei erfunden: E-Mail- und Internetadressen enden auf „.example“, die Rufnummern ' +
      'stammen aus Bereichen, die die Bundesnetzagentur für solche Zwecke freihält. Dieselben Daten lädt der Befehl „npm run demo“ zum Ausprobieren.',
    kunden: kundenzeilen(),
    abnahme: abnahmeModell,
    abnahmeGrund,
    statusText:
      'Jede Verkaufschance beginnt in „Neu“ und wird Schritt für Schritt weitergeführt; nur die Verhandlung darf entfallen. Der Abschluss als ' +
      '„Verloren“ verlangt einen Verlustgrund, ein Abschluss lässt sich zurücknehmen. Jeder Wechsel steht mit Zeitpunkt im Verlauf. ' +
      `Von den ${denkbar} denkbaren Kombinationen sind ${erlaubt} erlaubt; die übrigen ${denkbar - erlaubt} lehnt das Programm ab – auch dann, ` +
      'wenn die Anfrage an der Oberfläche vorbei gesendet wird (Prüfung E6).',
    status: STATUS.map((eintrag) => ({ name: eintrag.name, beschreibung: eintrag.beschreibung, wechsel: UEBERGAENGE[eintrag.id].map(statusName) })),
    automatisch: a,
    demo,
    fehlerText:
      'Beim Testen und bei der Durchsicht des Programmcodes sind die folgenden Fehler aufgefallen. ' +
      (allesBestanden
        ? 'Alle sind behoben; die letzte Spalte nennt die Prüfung, die den Fehler heute absichert.'
        : 'Sie wurden behoben; die letzte Spalte nennt die Prüfung, die den Fehler absichert. In diesem Lauf ist allerdings nicht alles ' +
          'bestanden (Abschnitte 4 und 6) – ob einer dieser Fehler wieder aufgetreten ist, zeigt dort die jeweils genannte Prüfung.'),
    fehler: inhalt.BEHOBENE_FEHLER,
    grenzenText: 'Was bewusst nicht gebaut oder nicht geprüft wurde – als Grundlage für die Entscheidung, wie das CRM eingesetzt wird.',
    grenzen: inhalt.GRENZEN,
    bilderText: 'Aufgenommen während des Abnahmetests, mit den Daten der zehn fiktiven Kunden.',
    bilder,
    wiederholenText: 'Alle Tests lassen sich jederzeit erneut ausführen. Sie arbeiten mit eigenen, vorübergehenden Datenbanken und berühren die echten Daten nicht.',
    befehle: [
      ['npm test', 'Unit- und Integrationstests, ohne zusätzliche Pakete'],
      ['npm run test:e2e', 'Abnahmetest im Browser (benötigt Playwright mit Chromium)'],
      ['npm run testbericht', 'alles ausführen und diesen Bericht neu schreiben'],
    ],
    fehlgeschlagen,
  };
}

// ── Ablauf ───────────────────────────────────────────────────────────────────

function main() {
  let optionen;
  try {
    ({ values: optionen } = parseArgs({
      options: { 'ohne-browser': { type: 'boolean' }, eigenstaendig: { type: 'string' } },
      strict: true,
      allowPositionals: false,
    }));
  } catch (fehler) {
    console.error(`Unbekannte oder unvollständige Option (${fehler.message}).\nErlaubt: --ohne-browser, --eigenstaendig <datei>`);
    process.exit(2);
  }

  const jetzt = new Date();
  const automatisch = automatischeTests();
  const demo = beispieldaten();
  const { daten: abnahme, grund: abnahmeGrund, abgebrochen } = browsertest(Boolean(optionen['ohne-browser']));
  const modell = baueModell({ automatisch, demo, abnahme, abnahmeGrund, abgebrochen: Boolean(abgebrochen), jetzt });

  // Bildschirmfotos des letzten Laufs ersetzen die bisherigen.
  fs.mkdirSync(BILDER, { recursive: true });
  for (const name of fs.readdirSync(BILDER)) {
    if (/^\d\d-[a-z0-9-]+\.png$/.test(name)) fs.rmSync(path.join(BILDER, name));
  }
  for (const bild of modell.bilder) fs.copyFileSync(path.join(ERGEBNISSE, 'bilder', bild.datei), path.join(BILDER, bild.datei));
  if (fs.readdirSync(BILDER).length === 0) fs.rmdirSync(BILDER);

  fs.writeFileSync(path.join(DOCS, 'TESTBERICHT.md'), alsMarkdown(modell));
  fs.writeFileSync(path.join(DOCS, 'Testbericht.html'), alsHtml(modell, (datei) => `bilder/${datei}`));
  console.log('\nGeschrieben: docs/TESTBERICHT.md, docs/Testbericht.html' + (modell.bilder.length > 0 ? `, docs/bilder/ (${modell.bilder.length} Bilder)` : ''));

  if (optionen.eigenstaendig) {
    const ziel = path.resolve(optionen.eigenstaendig);
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    const eingebettet = (datei) => `data:image/png;base64,${fs.readFileSync(path.join(ERGEBNISSE, 'bilder', datei)).toString('base64')}`;
    fs.writeFileSync(ziel, alsHtml(modell, eingebettet));
    console.log(`Geschrieben: ${ziel} (eine Datei mit eingebetteten Bildern, ${Math.round(fs.statSync(ziel).size / 1024)} KB)`);
  }

  console.log(`\n${modell.ueberschrift}.`);
  process.exitCode = modell.fehlgeschlagen > 0 || abgebrochen ? 1 : 0;
}

main();
