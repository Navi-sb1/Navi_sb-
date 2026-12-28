'use strict';

/**
 * Feste Inhalte des Testberichts: was die Testdateien abdecken, welche Fehler beim
 * Testen gefunden und behoben wurden und was bewusst nicht gebaut oder geprüft ist.
 * Alle Zahlen des Berichts stammen dagegen aus dem jeweils aktuellen Testlauf.
 */

/** Die Ziele aus dem Auftrag und die Prüfgruppe des Browsertests, die sie nachweist. */
const ZIELE = [
  { gruppe: 'A', ziel: 'Kunden anlegen' },
  { gruppe: 'B', ziel: 'Kunden bearbeiten' },
  { gruppe: 'C', ziel: 'Kunden suchen' },
  { gruppe: 'E', ziel: 'Verkaufschancen durch definierte Status führen' },
  { gruppe: 'F', ziel: 'Fällige Wiedervorlagen sehen' },
];

/** Zusätzlich geprüft, ohne dass der Auftrag es ausdrücklich verlangt. */
const ERGAENZEND = [
  { gruppe: 'D', ziel: 'Ansprechpartner pflegen' },
  { gruppe: 'G', ziel: 'Löschen mit Rückfrage' },
  { gruppe: 'H', ziel: 'Daten bleiben erhalten (Neustart, Datensicherung)' },
  { gruppe: 'I', ziel: 'Sicherheit, Bedienbarkeit, Corporate Design' },
];

/** Prüfungen, in denen die Datensätze der zehn Kunden über die Oberfläche eingegeben werden. */
const EINGABE_DER_ZEHN_KUNDEN = ['A4', 'D1', 'E1', 'F1'];

const TESTDATEIEN = {
  'tests/unit/ansprechpartner.test.js': 'Ansprechpartner: Prüfung, genau ein Hauptkontakt je Kunde (auch nach Abwählen und Löschen), Suche',
  'tests/unit/antwort.test.js': 'Weiterleitungen: nur Ziele innerhalb des CRM',
  'tests/unit/config.test.js': 'Startoptionen; Netzbetrieb nur mit Passwort; Einstellungen für die Befehle neben dem Server',
  'tests/unit/db.test.js': 'Datenbank: Schema, Verknüpfungen, Löschen mit Abhängigkeiten',
  'tests/unit/demodaten.test.js': 'Die zehn Beispielkunden sind vollständig und in sich stimmig',
  'tests/unit/format.test.js': 'Beträge und Datumsangaben lesen und schreiben; mehrdeutige Beträge werden abgelehnt',
  'tests/unit/html.test.js': 'Ausgaben werden maskiert (Schutz vor eingeschleustem Markup)',
  'tests/unit/kunden.test.js': 'Kunden: Prüfung, Anlegen, Ändern, Suche, Dubletten, Blättern',
  'tests/unit/router.test.js': 'Zuordnung der Adressen zu den Seiten',
  'tests/unit/status.test.js': 'Die sechs Status und alle 36 Kombinationen von Wechseln',
  'tests/unit/text.test.js': 'Suche: Umlaute, ß, Sonderbuchstaben, Telefonnummern, Kundennummern, unsichtbare Zeichen',
  'tests/unit/uebersicht.test.js': 'Kennzahlen der Übersicht, auch bei sehr großen Summen',
  'tests/unit/validierung.test.js': 'Eingabeprüfung: Pflichtfelder, Längen, E-Mail, Telefon, Website, PLZ, Datum, Betrag',
  'tests/unit/verkaufschancen.test.js': 'Verkaufschancen: Statuswechsel, Verlustgrund, Verlauf, Summen',
  'tests/unit/wiedervorlagen.test.js': 'Wiedervorlagen: Fälligkeit, Filter, Erledigen, Verschieben',
  'tests/unit/zeitzone.test.js': 'Datum in Ortszeit: Mitternacht, Jahreswechsel, Zeitumstellung',
  'tests/integration/ansprechpartner.test.js': 'Ansprechpartner über die Seiten des CRM',
  'tests/integration/kunden.test.js': 'Kunden anlegen, ändern, suchen, löschen über die Seiten des CRM',
  'tests/integration/seiten.test.js': 'Alle Seiten mit leerer und gefüllter Datenbank, Fehlerseiten, Dateien',
  'tests/integration/sicherheit.test.js': 'Fremde Formulare, manipulierte Adressen, Anmeldung, Eingabegrenzen, abgebrochene Übertragungen',
  'tests/integration/skripte.test.js': 'Befehle neben dem Server: Beispieldaten laden, Datensicherung',
  'tests/integration/verkaufschancen.test.js': 'Statuswechsel über die Seiten, alle unzulässigen Wechsel, Pipeline',
  'tests/integration/wiedervorlagen.test.js': 'Fällige Wiedervorlagen, Tageswechsel, Erledigen, Verschieben',
};

/** So steht es bei den Fehlern, die erst die Durchsicht des Programmcodes zutage brachte (siehe Abschnitt „Vorgehen“). */
const DURCHSICHT = 'Durchsicht des Programmcodes mit Gegenprobe';

/**
 * Beim Testen und bei der Durchsicht gefundene und behobene Fehler.
 * gefunden: wodurch der Fehler auffiel; nachtest: welche Prüfung ihn heute absichert.
 */
const BEHOBENE_FEHLER = [
  {
    titel: 'Eine präparierte Adresse konnte das Programm beenden',
    auswirkung:
      'Ein Aufruf mit Zeilenumbruch-Zeichen im Pfad (z. B. /kunden%0d%0a…/) löste beim Weiterleiten einen nicht ' +
      'abgefangenen Fehler aus. Das CRM wäre für alle stehen geblieben, bis es jemand neu startet. Derselbe Weg ' +
      'hätte außerdem eine Weiterleitung auf eine fremde Internetseite erlaubt.',
    gefunden: 'Integrationstest „Sicherheit“ mit ungewöhnlichen Adressen',
    behebung:
      'Weitergeleitet wird nur noch bei schlichten Pfaden, das Ziel wird geprüft. Zusätzlich fängt das Programm ' +
      'jeden Fehler einer einzelnen Anfrage ab und antwortet mit einer Fehlerseite.',
    nachtest: 'tests/integration/sicherheit.test.js, Browsertest I8',
  },
  {
    titel: 'Suche fand Namen mit Buchstaben wie ł oder ı nicht',
    auswirkung: '„malgorzata“ fand Małgorzata Nowak nicht, „yildiz“ fand Emre Yıldız nicht.',
    gefunden: 'Unit-Test der Suche mit den Namen der Beispielkunden',
    behebung: 'Die Suche setzt auch Buchstaben gleich, die sich nicht in Grundbuchstabe und Akzent zerlegen lassen (ł, ı, ø, đ, æ, œ …).',
    nachtest: 'tests/unit/text.test.js, Browsertest C1',
  },
  {
    titel: 'Telefonnummern wurden nur in der gespeicherten Schreibweise gefunden',
    auswirkung: 'Zu „0221 4710 660“ lieferten „02214710660“ und „+49 221 4710660“ keinen Treffer – so, wie Nummern vom Telefon-Display abgetippt werden.',
    gefunden: 'Vorbereitung der Suchfälle für den Browsertest',
    behebung: 'Sieht die Eingabe wie eine Telefonnummer aus, wird zusätzlich die reine Ziffernfolge verglichen; +49 und 0049 gelten als führende 0.',
    nachtest: 'tests/unit/text.test.js, tests/unit/kunden.test.js, Browsertest C1',
  },
  {
    titel: 'Kennzahl „Gewonnen im Jahr“ rechnete zum Jahreswechsel mit dem falschen Jahr',
    auswirkung:
      'Ein Auftrag, der am 1. Januar in der ersten Stunde nach Mitternacht als gewonnen abgeschlossen wird, wäre dem ' +
      'Vorjahr zugerechnet worden, weil intern mit Weltzeit statt mit der Ortszeit verglichen wurde.',
    gefunden: 'Unit-Test, der bewusst in mitteleuropäischer Zeit rechnet',
    behebung: 'Verglichen wird mit Beginn und Ende des Kalenderjahres in Ortszeit.',
    nachtest: 'tests/unit/zeitzone.test.js; alle automatischen Tests zusätzlich in vier Zeitzonen ausgeführt',
  },
  {
    titel: 'Nach dem Speichern war eine Weiterleitung auf eine fremde Seite möglich',
    auswirkung: 'Ein präparierter Link mit einem Rücksprungziel der Form „/.//fremde-seite“ hätte nach dem Speichern aus dem CRM herausgeführt.',
    gefunden: 'Unit-Test der Rücksprungziele mit bekannten Umgehungsmustern',
    behebung: 'Das Ziel wird erst vereinheitlicht und danach geprüft; alles, was nicht eindeutig im CRM bleibt, wird verworfen.',
    nachtest: 'tests/unit/antwort.test.js, tests/integration/sicherheit.test.js',
  },
  {
    titel: 'Seiten liefen auf dem Smartphone seitlich über',
    auswirkung: 'Unsichtbare Hilfstexte für Vorleseprogramme verbreiterten Seiten mit Tabellen; die ganze Seite ließ sich seitlich verschieben.',
    gefunden: 'Messung der Seitenbreite bei 390 Pixeln',
    behebung: 'Die Hilfstexte bleiben im Rahmen der Tabelle.',
    nachtest: 'Browsertest I6 (elf Seiten bei 390 Pixeln Breite)',
  },
  {
    titel: 'Der nächste reguläre Status war nicht als Hauptaktion erkennbar',
    auswirkung: 'Auf der Seite einer Verkaufschance sahen alle Schaltflächen zum Statuswechsel gleich aus; der Regelweg war nicht hervorgehoben.',
    gefunden: 'Durchsicht der Bildschirmfotos',
    behebung: 'Genau der Regelschritt ist die rote Hauptschaltfläche.',
    nachtest: 'Browsertest E12',
  },
  {
    titel: 'Fehlermeldung zum Betrag nannte das Feld nicht',
    auswirkung: 'In der Fehlerübersicht am Seitenanfang war nicht erkennbar, auf welches Feld sich „Bitte einen Betrag … eingeben“ bezieht.',
    gefunden: 'Integrationstest der Verkaufschancen',
    behebung: 'Die Meldung beginnt mit dem Feldnamen („Wert in Euro“).',
    nachtest: 'tests/unit/validierung.test.js, Browsertest E2',
  },
  {
    titel: 'Betreff und Notiz standen ohne Leerzeichen hintereinander',
    auswirkung: 'Ohne Gestaltung – etwa für Vorleseprogramme oder beim Kopieren – wurde aus Betreff und Notiz ein zusammenhängendes Wort.',
    gefunden: 'Integrationstest, der den sichtbaren Text der Seiten liest',
    behebung: 'Zwischen den Angaben steht ein Leerzeichen (Wiedervorlagen, Ansprechpartner, Kundenliste).',
    nachtest: 'tests/integration/wiedervorlagen.test.js',
  },
  {
    titel: 'Kleinere Mängel in Darstellung und Wortlaut',
    auswirkung:
      'Karten der Pipeline ohne Beschriftung von Wert und Termin; Telefonnummern, die mitten in der Nummer umbrachen; ' +
      'verschobene Spaltenköpfe und eine auf dem Smartphone unlesbare Tabelle der Wiedervorlagen; Einzahl und Mehrzahl ' +
      'in der Löschbestätigung.',
    gefunden: 'Durchsicht der Bildschirmfotos in Desktop- und Smartphone-Breite',
    behebung: 'Jeweils korrigiert; die Wiedervorlagen erscheinen auf schmalen Bildschirmen als Karten.',
    nachtest: 'Bildschirmfotos in diesem Bericht, Browsertest G1 und I6',
  },
  {
    titel: 'Ein Kunde konnte ohne Hauptkontakt dastehen',
    auswirkung:
      'Wurde beim Hauptkontakt das Häkchen entfernt oder der Hauptkontakt gelöscht, hatte der Kunde keinen Hauptkontakt mehr, ' +
      'obwohl weitere Ansprechpartner erfasst waren: In der Kundenliste blieb die Spalte „Hauptkontakt“ leer, und auch der nächste ' +
      'neu angelegte Ansprechpartner wurde nicht von selbst Hauptkontakt.',
    gefunden: DURCHSICHT,
    behebung:
      'Es gilt durchgehend: Hat ein Kunde Ansprechpartner, ist genau einer davon Hauptkontakt. Beim Hauptkontakt lässt sich das ' +
      'Häkchen nicht mehr entfernen (gewechselt wird, indem ein anderer Hauptkontakt wird); nach dem Löschen rückt der am längsten ' +
      'erfasste Ansprechpartner nach.',
    nachtest: 'tests/unit/ansprechpartner.test.js, tests/integration/ansprechpartner.test.js, Browsertest D5',
  },
  {
    titel: 'Kundennummer ohne Bindestrich wurde nicht überall gefunden',
    auswirkung:
      '„K10001“ (ohne Bindestrich) fand den Kunden K-10001 nur in der Kundenliste, nicht bei Ansprechpartnern und Verkaufschancen. ' +
      'Zugleich war ein Kunde, dessen Firmenname selbst so aussieht (z. B. „K12345 Logistik“), über diesen Namensteil nicht auffindbar.',
    gefunden: DURCHSICHT,
    behebung: 'Ein Suchbegriff dieser Form steht in allen drei Suchen sowohl für die Kundennummer als auch für den eingegebenen Text.',
    nachtest: 'tests/unit/text.test.js, tests/unit/kunden.test.js, tests/unit/ansprechpartner.test.js',
  },
  {
    titel: 'Wähl-Link bei Nummern der Form „+49 (0) 221 …“ war falsch',
    auswirkung:
      'Ein Klick auf eine so geschriebene Telefonnummer hätte die eingeklammerte Null mitgewählt, die bei Anrufen mit Ländervorwahl ' +
      'entfällt – der Anruf wäre nicht zustande gekommen.',
    gefunden: DURCHSICHT,
    behebung: 'Bei Nummern mit Ländervorwahl lässt der Link die eingeklammerte Null weg; angezeigt wird die Nummer weiter so, wie sie eingegeben wurde.',
    nachtest: 'tests/integration/kunden.test.js, tests/unit/text.test.js',
  },
  {
    titel: 'Website-Feld: Adresse mit Port abgelehnt, E-Mail-Adresse angenommen',
    auswirkung:
      'Eine Internetadresse mit Portangabe (z. B. „www.firma.example:8443“) wurde als ungültig gemeldet. Umgekehrt wurde eine ' +
      'versehentlich eingetragene E-Mail-Adresse ohne Rückfrage als Website gespeichert.',
    gefunden: DURCHSICHT,
    behebung: 'Die Prüfung erkennt Portangaben und verlangt einen Rechnernamen; E-Mail-Adressen und Links mit eingebetteten Zugangsdaten werden abgelehnt.',
    nachtest: 'tests/unit/validierung.test.js, tests/integration/kunden.test.js',
  },
  {
    titel: 'Unsichtbare Zeichen galten als Eingabe und störten die Suche',
    auswirkung:
      'Ein Pflichtfeld ließ sich mit einem unsichtbaren Zeichen „ausfüllen“ – so konnte ein Kunde entstehen, der in den Listen ohne ' +
      'Namen erschien. Unsichtbare Trennzeichen, wie sie beim Kopieren aus Webseiten und PDF-Dateien mitkommen, blieben außerdem im ' +
      'Namen stehen und verhinderten Suchtreffer.',
    gefunden: DURCHSICHT,
    behebung: 'Unsichtbare Zeichen werden beim Speichern entfernt und zählen nicht als Eingabe; die Suche übergeht sie auch in bereits gespeicherten Daten.',
    nachtest: 'tests/unit/text.test.js, tests/unit/validierung.test.js, tests/unit/kunden.test.js, tests/integration/kunden.test.js',
  },
  {
    titel: 'Mehrdeutige Beträge wurden stillschweigend umgedeutet',
    auswirkung:
      'Die Eingabe „0.500“ wurde als 500 Euro gespeichert, „1.2 34“ als 1.234 Euro. Ein Tippfehler im Wert einer Verkaufschance wäre ' +
      'so unbemerkt in Pipeline und Kennzahlen eingegangen.',
    gefunden: DURCHSICHT,
    behebung:
      'Angenommen werden nur eindeutige Schreibweisen: Tausenderpunkte oder Leerzeichen in vollständigen Dreiergruppen, Komma vor ' +
      'den Cent, das Eurozeichen am Anfang oder Ende. Alles andere kommt mit einem Hinweis zurück.',
    nachtest: 'tests/unit/format.test.js',
  },
  {
    titel: 'Datensicherung: vier Schwächen des Befehls',
    auswirkung:
      'Zwei Sicherungen in derselben Sekunde endeten für eine davon mit einer technischen Fehlermeldung. War das CRM für den ' +
      'Netzbetrieb eingerichtet, verweigerte der Befehl ohne das Passwort den Dienst. Er öffnete die Datenbank mit ' +
      'Schreibzugriff, obwohl er nur lesen soll. Und scheiterte die Sicherung an einer beschädigten Datenbank, blieb eine leere ' +
      'Datei zurück, die wie eine Sicherung aussah.',
    gefunden: DURCHSICHT,
    behebung:
      'Jede Sicherung erhält einen eigenen Dateinamen; der Befehl braucht nur den Ort der Datenbank und öffnet sie ausschließlich ' +
      'lesend. Die fertige Kopie wird geprüft, bevor der Befehl Erfolg meldet; nach einem Fehlschlag bleibt keine Datei zurück.',
    nachtest: 'tests/integration/skripte.test.js, Browsertest H2',
  },
  {
    titel: 'Formulare ohne Herkunftsangabe wurden angenommen',
    auswirkung:
      'Der Schutz gegen fremde Internetseiten verließ sich darauf, dass der Browser die Herkunft eines Formulars mitteilt. Fehlte ' +
      'die Angabe ganz – das kommt bei sehr alten Browsern vor –, wurde die Anfrage angenommen statt abgelehnt.',
    gefunden: DURCHSICHT,
    behebung:
      'Eine Anfrage, die Daten ändert, muss erkennbar aus dem CRM selbst stammen; ohne jede Herkunftsangabe wird sie abgelehnt. ' +
      'Hinter einem vorgeschalteten Webserver zählt dessen freigegebener Name.',
    nachtest: 'tests/integration/sicherheit.test.js, Browsertest I2',
  },
  {
    titel: 'Sehr große Summen führten zu einer Fehlerseite',
    auswirkung:
      'Überstieg die Summe der Verkaufschancen den Bereich, den das Programm als ganze Zahl exakt darstellen kann (rund ' +
      '90 Billionen Euro), zeigten Übersicht und Pipeline nur noch eine Fehlerseite. Erreichbar nur durch massenhafte Fehleingaben, ' +
      'dann aber für alle Nutzer.',
    gefunden: DURCHSICHT,
    behebung: 'Summen werden so gebildet, dass sie in jedem Fall eine Zahl ergeben.',
    nachtest: 'tests/unit/uebersicht.test.js',
  },
  {
    titel: 'Präparierter Link ließ Programmtext als Rückmeldung erscheinen',
    auswirkung:
      'Ein Link mit dem Zusatz „?ok=constructor“ zeigte in der Rückmeldung am Seitenanfang ein Stück internen Programmtext. ' +
      'Kein Schaden, aber die Liste der erlaubten Meldungen war nicht dicht.',
    gefunden: DURCHSICHT,
    behebung: 'Angezeigt werden ausschließlich die im Programm hinterlegten Meldungen.',
    nachtest: 'tests/integration/seiten.test.js',
  },
  {
    titel: 'Abgebrochene Übertragungen standen als Programmfehler im Protokoll',
    auswirkung:
      'Schloss jemand den Browser, während ein Formular gesendet wurde, schrieb das CRM einen „unerwarteten Fehler“ samt technischer ' +
      'Aufrufliste ins Protokoll. Echte Fehler wären darin schwerer zu erkennen gewesen.',
    gefunden: DURCHSICHT,
    behebung: 'Ein Abbruch durch den Browser gilt als gewöhnlicher Vorgang und erzeugt keinen Fehlereintrag.',
    nachtest: 'tests/integration/sicherheit.test.js',
  },
  {
    titel: 'Postleitzahl: Zifferntastatur auf dem Smartphone',
    auswirkung:
      'Das Feld „PLZ“ forderte auf dem Smartphone die reine Zifferntastatur an. Postleitzahlen mit Buchstaben, wie sie etwa in den ' +
      'Niederlanden oder in Großbritannien üblich sind, ließen sich dort nicht eingeben.',
    gefunden: DURCHSICHT,
    behebung: 'Das Feld nutzt die gewöhnliche Tastatur; die Prüfung auf fünf Ziffern gilt wie bisher nur für Deutschland.',
    nachtest: 'tests/integration/kunden.test.js',
  },
];

/** Was bewusst nicht gebaut oder nicht geprüft wurde. */
const GRENZEN = [
  {
    thema: 'Abnahme durch Menschen',
    text:
      'Programm und Tests wurden von einer KI entwickelt und automatisiert geprüft. Eine fachliche Abnahme durch den Vertrieb und ' +
      'eine Sicherheitsprüfung durch eine Fachperson stehen aus; beides empfiehlt sich, bevor echte Kundendaten erfasst werden.',
  },
  {
    thema: 'Benutzer und Rechte',
    text:
      'Es gibt keine einzelnen Benutzerkonten und keine Rollen. Ohne weitere Einstellung ist das CRM nur auf dem eigenen ' +
      'Rechner erreichbar. Für den Betrieb im Netz verlangt es ein gemeinsames Passwort; wer was geändert hat, wird nicht festgehalten.',
  },
  {
    thema: 'Verschlüsselung',
    text: 'Das Programm spricht kein HTTPS. Im Netz gehört es hinter einen vorgeschalteten Webserver, der die Verbindung verschlüsselt.',
  },
  {
    thema: 'Gleichzeitiges Bearbeiten',
    text:
      'Bearbeiten zwei Personen denselben Datensatz, gilt die zuletzt gespeicherte Fassung. Nur Statuswechsel sind ' +
      'geschützt: Ein Wechsel von einem inzwischen veralteten Stand wird abgelehnt.',
  },
  {
    thema: 'Browser',
    text: 'Der Browsertest läuft in Chromium (Grundlage von Chrome und Edge). Firefox und Safari wurden nicht geprüft.',
  },
  {
    thema: 'Datenmenge',
    text:
      'Die automatischen Tests arbeiten mit kleinen Datenmengen. Eine einmalige Messung mit 5.000 Kunden und 10.000 ' +
      'Ansprechpartnern ergab Suchzeiten von 0,05 bis 0,15 Sekunden; ein Lasttest mit vielen gleichzeitigen Nutzern fand nicht statt.',
  },
  {
    thema: 'Datensicherung',
    text: 'Die Sicherung wird von Hand gestartet (npm run sicherung). Eine automatische, regelmäßige Sicherung ist nicht eingerichtet.',
  },
  {
    thema: 'Datenbank-Anbindung',
    text:
      'Das CRM nutzt die in Node.js eingebaute SQLite-Anbindung, die Node.js 22 noch als „experimentell“ führt. ' +
      'Nach einem Wechsel der Node.js-Version sollten die Tests erneut laufen.',
  },
  {
    thema: 'Nicht enthalten',
    text:
      'Import und Export (z. B. CSV), E-Mail-Erinnerungen, Dateianhänge, Auswertungen über die Übersicht hinaus sowie eine ' +
      'Schnittstelle für andere Programme (API): Das CRM nimmt Änderungen nur aus seinen eigenen Formularen im Browser an.',
  },
];

module.exports = { ZIELE, ERGAENZEND, EINGABE_DER_ZEHN_KUNDEN, TESTDATEIEN, DURCHSICHT, BEHOBENE_FEHLER, GRENZEN };
