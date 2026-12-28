# Testbericht – CRM MAG Metall GmbH

Stand 28.12.2026, 16:31 Uhr · erzeugt mit `npm run testbericht` · gestaltete Fassung: [Testbericht.html](Testbericht.html)

**Alle geforderten Abläufe funktionieren mit den zehn fiktiven Kunden.**

Geprüft wurde, ob sich mit dem CRM Kunden anlegen, bearbeiten und suchen, Verkaufschancen durch die definierten Status führen und fällige Wiedervorlagen sehen lassen. Dafür wurden zehn frei erfundene Kunden mit 15 Ansprechpartnern, 15 Verkaufschancen und 16 Wiedervorlagen in einem Browser über die Oberfläche eingegeben – in ein frisch gestartetes Programm mit leerer Datenbank.

Ergebnis: 55 von 55 Abnahmeprüfungen im Browser und 225 von 225 automatischen Tests sind bestanden. Beim Testen und bei der Durchsicht des Programmcodes wurden 22 Fehler gefunden und behoben (Abschnitt 7).

| Kennzahl | Wert |  |
| --- | --- | --- |
| Abnahme im Browser | **55 / 55** | alle Prüfungen bestanden |
| Automatische Tests | **225 / 225** | alle bestanden · 23 Testdateien |
| Fiktive Kunden | **10** | 15 Ansprechpartner · 15 Verkaufschancen · 16 Wiedervorlagen |
| Gefundene Fehler | **22** | alle behoben und durch Tests abgesichert |

## 1 Zielerreichung

| Ziel aus dem Auftrag | Nachweis | Ergebnis |
| --- | --- | --- |
| **Kunden anlegen** | Prüfungen A1–A7 im Browser | ✅ erfüllt (7 von 7) |
| **Kunden bearbeiten** | Prüfungen B1–B5 im Browser | ✅ erfüllt (5 von 5) |
| **Kunden suchen** | Prüfungen C1–C4 im Browser | ✅ erfüllt (4 von 4) |
| **Verkaufschancen durch definierte Status führen** | Prüfungen E1–E12 im Browser | ✅ erfüllt (12 von 12) |
| **Fällige Wiedervorlagen sehen** | Prüfungen F1–F9 im Browser | ✅ erfüllt (9 von 9) |
| **Verifikation mit zehn fiktiven Kunden** | Prüfungen A4, D1, E1, F1: alle Datensätze über die Oberfläche eingegeben | ✅ erfüllt |

Zusätzlich geprüft:

| Thema | Nachweis | Ergebnis |
| --- | --- | --- |
| Ansprechpartner pflegen | Prüfungen D1–D5 im Browser | ✅ erfüllt (5 von 5) |
| Löschen mit Rückfrage | Prüfung G1 im Browser | ✅ erfüllt (1 von 1) |
| Daten bleiben erhalten (Neustart, Datensicherung) | Prüfungen H1–H2 im Browser | ✅ erfüllt (2 von 2) |
| Sicherheit, Bedienbarkeit, Corporate Design | Prüfungen I1–I10 im Browser | ✅ erfüllt (10 von 10) |

## 2 Vorgehen

Das Repository war zu Beginn leer; es gab keinen vorhandenen Code, der hätte weiterverwendet werden können. Übernommen wurde das vorhandene Corporate Design (Farben, Schrift, Logo). Geprüft wurde auf drei Ebenen:

1. **Abnahmetest im Browser** (`tests/e2e/abnahme.js`): Das CRM wird als eigenes Programm mit leerer Datenbank gestartet. Ein ferngesteuerter Browser legt die zehn Kunden über die Formulare an und führt alle Abläufe so aus wie bei der täglichen Arbeit – einschließlich Fehleingaben, Neustart des Programms und Smartphone-Breite. Die erwarteten Ergebnisse (Trefferlisten, Summen, Reihenfolgen) stehen ausgeschrieben im Test und werden nicht aus dem Programm abgeleitet.
2. **Integrationstests** (`tests/integration/`): Anfragen an die laufende Anwendung mit festem Datum, vor allem für Sonderfälle und Sicherheit: fremde Formulare, manipulierte Adressen, Anmeldung, Tageswechsel.
3. **Unit-Tests** (`tests/unit/`): Die Regeln für sich: Statuswechsel, Fälligkeit, Suche, Beträge, Datum und Zeitzonen.

Zusätzlich wurde der Programmcode unabhängig von diesen Tests durchgesehen: Eine zweite, getrennt arbeitende KI-Instanz hat gezielt nach Schwachstellen gesucht; jeder Fund wurde mit einer Gegenprobe am Programm bestätigt, bevor er behoben wurde. Dabei fielen 12 weitere Fehler auf, die die Tests bis dahin nicht erfasst hatten (Abschnitt 7, Nr. 11–22) – einer von mittlerem Gewicht (Nr. 11), die übrigen gering. Jeder davon ist behoben und seither durch eigene Tests abgesichert. Eine Prüfung durch Menschen – fachlich oder als Sicherheitsgutachten – hat nicht stattgefunden.

| Umgebung des Testlaufs | Angabe |
| --- | --- |
| Datum des Testlaufs | Montag, 28. Dezember 2026 |
| Node.js | v22.24.0 |
| Browser | Chromium 159.0.8154.112, ferngesteuert mit Playwright 1.63.0 |
| Betriebssystem | Linux (x64) |
| Zeitzone | UTC |

## 3 Die zehn fiktiven Kunden

Alle Firmen, Personen, Anschriften und Vorgänge sind frei erfunden: E-Mail- und Internetadressen enden auf „.example“, die Rufnummern stammen aus Bereichen, die die Bundesnetzagentur für solche Zwecke freihält. Dieselben Daten lädt der Befehl „npm run demo“ zum Ausprobieren.

| Nr. | Kunde | Ansprechpartner | Verkaufschancen und erreichter Status | Wiedervorlagen |
| --- | --- | --- | --- | --- |
| K-10001 | **Österle Feinblech KG**<br>Köln · Aktiv | René Weiß<br>Aylin Öztürk | Rahmenvertrag Feinblech 2027, 48.500,00 € →&nbsp;**Angebot**<br>Edelstahl-Zuschnitte Sonderformat, 7.250,00 € →&nbsp;**Gewonnen** | 1 überfällig, 1 heute fällig |
| K-10002 | **Brückner & Söhne Stahlbau GmbH**<br>Hamburg · Aktiv | Jörg Brückner<br>Svenja Petersen | Träger und Profile Hallenneubau, 132.000,00 € →&nbsp;**Verhandlung** | 1 künftig |
| K-10003 | **Nordkante Maschinenbau AG**<br>Hamburg · Interessent | Dr. Katharina Lindqvist | Präzisionsstahlrohre Erstauftrag, 18.900,00 € →&nbsp;**Qualifiziert** | 1 überfällig |
| K-10004 | **Weißgerber Apparatebau GmbH**<br>München · Aktiv | Maximilian Weißgerber<br>Zoë Krämer | Edelstahlbleche 1.4404 für Behälterserie, 64.800,00 € →&nbsp;**Verhandlung**<br>Rohrbögen Nachbestellung, 3.480,00 € →&nbsp;**Verloren** | 1 heute fällig, 1 künftig |
| K-10005 | **Fördertechnik Grünwald GmbH**<br>Frankfurt am Main · Aktiv | Tobias Grünwald | Rollenbahn-Profile Quartalsbedarf, 22.400,00 € →&nbsp;**Angebot**<br>Verzinkte Konsolen Sonderanfertigung, 9.900,00 € →&nbsp;**Neu** | 1 künftig, 1 erledigt |
| K-10006 | **Kupferhof Elektrotechnik e. K.**<br>Berlin · Interessent | Małgorzata Nowak | Kupferschienen Probebestellung, 1.950,00 € →&nbsp;**Neu** | 1 künftig |
| K-10007 | **Alpenrand Fassadenbau GmbH**<br>München · Aktiv | Florian Huber<br>Lea Strauß | Aluminium-Verbundplatten Bürogebäude, 86.300,00 € →&nbsp;**Gewonnen**<br>Unterkonstruktion Edelstahl, 15.600,00 € →&nbsp;**Angebot** | 1 überfällig, 1 künftig |
| K-10008 | **Mainufer Aufzugskomponenten GmbH**<br>Frankfurt am Main · Interessent | Emre Yıldız | Kabinenbleche gebürstet, Serie A, 27.750,00 € →&nbsp;**Qualifiziert** | 1 künftig |
| K-10009 | **Spreewerk Metallwaren UG**<br>Berlin · Inaktiv | Kim Schäfer | Reaktivierung: Lochbleche Standardprogramm, 4.200,00 € →&nbsp;**Verloren** | 1 künftig |
| K-10010 | **Rheinbogen Kälte- und Klimatechnik GmbH**<br>Köln · Aktiv | Hannah Vogel<br>Stefan Müller | Kupferrohre und Fittings Jahresbedarf, 39.000,00 € →&nbsp;**Verhandlung**<br>Gehäusebleche verzinkt, 11.300,00 € →&nbsp;**Neu** | 1 überfällig, 1 künftig, 1 erledigt |

## 4 Abnahmetest im Browser

55 von 55 Prüfungen bestanden (Laufzeit 49,1 Sekunden, Chromium 159.0.8154.112). Die Prüfungen bauen aufeinander auf: Die Datensätze der zehn Kunden entstehen in den Gruppen A, D, E und F und werden in den übrigen weiterverwendet.

### A · Kunden anlegen (7 von 7 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **A1** | Leeres CRM: Übersicht führt zum Anlegen des ersten Kunden | ✅ bestanden |
| **A2** | Pflichtfeld: ohne Firma wird nichts angelegt, die Meldung nennt das Feld | ✅ bestanden |
| **A3** | Eingabeprüfung: PLZ, Telefon, E-Mail und Website werden einzeln beanstandet | ✅ bestanden |
| **A4** | Die zehn fiktiven Kunden über das Formular anlegen<br><sub>Kundennummern K-10001 bis K-10010 fortlaufend vergeben</sub> | ✅ bestanden |
| **A5** | Kundenliste zeigt alle zehn Kunden, alphabetisch (Ö bei O, nicht hinter Z) | ✅ bestanden |
| **A6** | Mögliche Dublette: gleicher Name im selben Ort wird erst nach Rückfrage angelegt | ✅ bestanden |
| **A7** | Nach dem Anlegen: „Neu laden“ und „Zurück“ legen keinen zweiten Kunden an | ✅ bestanden |

### B · Kunden bearbeiten (5 von 5 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **B1** | Bearbeiten-Formular ist mit den gespeicherten Angaben vorbelegt | ✅ bestanden |
| **B2** | Änderungen (Status, Telefon, Notiz) werden gespeichert und überall angezeigt | ✅ bestanden |
| **B3** | Ungültige Änderung wird abgelehnt, der gespeicherte Stand bleibt | ✅ bestanden |
| **B4** | Firmenname ändern: Liste und Suche kennen den neuen Namen, die Kundennummer bleibt | ✅ bestanden |
| **B5** | „Abbrechen“ im Formular verwirft die Eingaben | ✅ bestanden |

### C · Kunden suchen (4 von 4 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **C1** | Suche: 34 Anfragen liefern genau die erwarteten Kunden<br><sub>„österle“ → 1 · „OSTERLE“ → 1 · „oesterle“ → 1 · „feinbl“ → 1 · „Brückner & Söhne“ → 1 · „brueckner“ → 1 · „weissgerber“ → 1 · „K-10003“ → 1 · „k10003“ → 1 · „hamburg“ → 2 · „muenchen“ → 2 · „Frankfurt am Main“ → 2 · „60327“ → 1 · „gmbh köln“ → 1 · „öztürk“ → 1 · „ozturk“ → 1 · „malgorzata“ → 1 · „yildiz“ → 1 · „zoe kraemer“ → 1 · „mueller“ → 1 · „Einkaufsleitung“ → 1 · „fassaden“ → 1 · „0221 4710 660“ → 1 · „02214710660“ → 1 · „+49 221 4710660“ → 1 · „0171 3920046“ → 1 · „rheinbogen-klima.example“ → 1 · „stahlbau hamburg jörg“ → 1 · „stahlbau köln“ → 0 · „gibt-es-nicht“ → 0 · „%“ → 0 · „_“ → 0 · „'; DROP TABLE kunden; --“ → 0 · „&lt;script&gt;alert(1)&lt;/script&gt;“ → 0</sub> | ✅ bestanden |
| **C2** | Trefferzeile und leeres Ergebnis sind verständlich; „Zurücksetzen“ zeigt wieder alle | ✅ bestanden |
| **C3** | Filter nach Status und Sortierung, auch zusammen mit der Suche | ✅ bestanden |
| **C4** | Suchfeld im Seitenkopf funktioniert von jeder Seite aus | ✅ bestanden |

### D · Ansprechpartner pflegen (5 von 5 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **D1** | Alle 15 Ansprechpartner bei ihren Kunden anlegen; der erste wird Hauptkontakt | ✅ bestanden |
| **D2** | Kundenliste zeigt den Hauptkontakt; Liste aller Ansprechpartner zählt 15 | ✅ bestanden |
| **D3** | Hauptkontakt wechseln: es bleibt bei genau einem je Kunde | ✅ bestanden |
| **D4** | Ansprechpartner bearbeiten und löschen | ✅ bestanden |
| **D5** | Hauptkontakt lässt sich nicht abwählen; wird er gelöscht, rückt ein anderer nach | ✅ bestanden |

### E · Verkaufschancen durch die definierten Status führen (12 von 12 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **E1** | Alle 15 Verkaufschancen beim Kunden anlegen; jede beginnt im Status „Neu“ | ✅ bestanden |
| **E2** | Eingabeprüfung: Titel fehlt, Betrag „12.5“ ist mehrdeutig und wird nicht geraten | ✅ bestanden |
| **E3** | „Verloren“ verlangt einen Verlustgrund – ohne Grund bleibt der Status | ✅ bestanden |
| **E4** | Jede Verkaufschance Schritt für Schritt durch ihre Status führen; angeboten werden nur erlaubte Wechsel<br><sub>29 Statuswechsel über die Oberfläche</sub> | ✅ bestanden |
| **E5** | Regelweg Neu → Qualifiziert → Angebot → Verhandlung → Gewonnen ist vollständig nachvollziehbar | ✅ bestanden |
| **E6** | Nicht vorgesehene Wechsel werden auch bei direktem Aufruf abgelehnt (alle 22 Paare)<br><sub>22 abgelehnte Wechsel, 1 unbekannter Status</sub> | ✅ bestanden |
| **E7** | Pipeline zeigt je Status Anzahl und Summe wie erwartet | ✅ bestanden |
| **E8** | Weiter-Schaltfläche in der Pipeline verschiebt die Karte; zurück geht es über die Detailseite | ✅ bestanden |
| **E9** | Abschluss zurücknehmen: Gewonnen → Verhandlung → Gewonnen, Verloren → Neu → Verloren | ✅ bestanden |
| **E10** | Liste der Verkaufschancen: Filter „Alle offenen“, „Gewonnen“ und Suche | ✅ bestanden |
| **E11** | Verkaufschance bearbeiten: Wert ändern wirkt sich auf die Summen aus, der Status bleibt | ✅ bestanden |
| **E12** | Je Status ist genau der Regelschritt als Hauptaktion hervorgehoben; abgeschlossene Verkaufschancen haben keine | ✅ bestanden |

### F · Fällige Wiedervorlagen sehen (9 von 9 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **F1** | Alle 16 Wiedervorlagen beim Kunden anlegen (überfällig, heute, künftig) | ✅ bestanden |
| **F2** | Eingabeprüfung: Betreff und Fälligkeit sind Pflicht, der 30. Februar ist kein Datum | ✅ bestanden |
| **F3** | Übersicht: Kennzahl, Zähler in der Navigation und Liste der fälligen Wiedervorlagen stimmen | ✅ bestanden |
| **F4** | Wiedervorlagen: „Fällig“, „Nächste 7 Tage“, „Alle offenen“ und „Erledigt“ zeigen das Richtige | ✅ bestanden |
| **F5** | „Erledigt“ nimmt eine Wiedervorlage aus den fälligen, „Wieder öffnen“ holt sie zurück | ✅ bestanden |
| **F6** | „+1 Tag“ verschiebt eine überfällige Wiedervorlage auf morgen – sie ist dann nicht mehr fällig | ✅ bestanden |
| **F7** | Termin einer Wiedervorlage ändern: mit Datum von gestern ist sie wieder fällig | ✅ bestanden |
| **F8** | Wiedervorlage aus einer Verkaufschance heraus: Bezug vorbelegt, heute fällig, danach löschen | ✅ bestanden |
| **F9** | Kundenseite bündelt Ansprechpartner, Verkaufschancen und Wiedervorlagen des Kunden | ✅ bestanden |

### G · Löschen (1 von 1 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **G1** | Elfter Kunde mit Ansprechpartner, Verkaufschance und Wiedervorlage; Löschen nimmt alles mit – und nur das<br><sub>Kundennummer K-10012: gelöschte Nummern werden nicht neu vergeben</sub> | ✅ bestanden |

### H · Neustart und Datensicherung (2 von 2 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **H1** | Programm beenden und neu starten: alle Daten sind unverändert da | ✅ bestanden |
| **H2** | Datensicherung (npm run sicherung) erzeugt eine vollständige, lesbare Kopie<br><sub>Sicherung: crm_2026-12-28_163232.sqlite</sub> | ✅ bestanden |

### I · Sicherheit, Bedienbarkeit und Gestaltung (10 von 10 bestanden)

| Nr. | Prüfung | Ergebnis |
| --- | --- | --- |
| **I1** | Eingaben mit Markup werden als Text angezeigt und nicht ausgeführt | ✅ bestanden |
| **I2** | Fremde Internetseite kann im Browser des Nutzers nichts ins CRM schreiben | ✅ bestanden |
| **I3** | Doppelklick auf „Speichern“ legt nur einen Datensatz an | ✅ bestanden |
| **I4** | Formulare sind beschriftet, jede Seite hat genau eine Hauptüberschrift, Tastaturbedienung beginnt beim Sprunglink<br><sub>13 Seiten geprüft</sub> | ✅ bestanden |
| **I5** | Corporate Design: Simplex-Logo unverändert, Hausfarben und Schrift wie vorgegeben | ✅ bestanden |
| **I6** | Schmale Bildschirme (390 px): keine Seite läuft seitlich über, alles bleibt erreichbar<br><sub>11 Seiten geprüft</sub> | ✅ bestanden |
| **I7** | Ohne JavaScript bleibt das CRM vollständig bedienbar | ✅ bestanden |
| **I8** | Ungewöhnliche Adressen bringen den Server nicht zum Absturz<br><sub>Antworten: 404, 404, 404, 400, 404, 404, 404</sub> | ✅ bestanden |
| **I9** | Unbekannte Adressen und gelöschte Datensätze ergeben eine verständliche Fehlerseite | ✅ bestanden |
| **I10** | Während des gesamten Laufs: keine Skriptfehler, keine verletzte Inhaltsrichtlinie, keine unerwarteten Fehlerantworten | ✅ bestanden |

## 5 Definierte Status der Verkaufschancen

Jede Verkaufschance beginnt in „Neu“ und wird Schritt für Schritt weitergeführt; nur die Verhandlung darf entfallen. Der Abschluss als „Verloren“ verlangt einen Verlustgrund, ein Abschluss lässt sich zurücknehmen. Jeder Wechsel steht mit Zeitpunkt im Verlauf. Von den 36 denkbaren Kombinationen sind 14 erlaubt; die übrigen 22 lehnt das Programm ab – auch dann, wenn die Anfrage an der Oberfläche vorbei gesendet wird (Prüfung E6).

| Status | Bedeutung | Erlaubte nächste Status |
| --- | --- | --- |
| **Neu** | Anfrage oder Bedarf ist erfasst. | Qualifiziert, Verloren |
| **Qualifiziert** | Bedarf, Budget und Entscheider sind geklärt. | Angebot, Neu, Verloren |
| **Angebot** | Das Angebot ist abgegeben. | Verhandlung, Gewonnen, Qualifiziert, Verloren |
| **Verhandlung** | Preise und Konditionen werden verhandelt. | Gewonnen, Angebot, Verloren |
| **Gewonnen** | Der Auftrag ist erteilt. | Verhandlung |
| **Verloren** | Es kommt kein Auftrag zustande. | Neu |

## 6 Automatische Tests

225 von 225 Tests in 23 Dateien bestanden (Laufzeit 3,3 Sekunden). Sie laufen mit „npm test“ ohne zusätzliche Pakete und arbeiten mit einem festen Datum, damit das Ergebnis nicht vom Tag der Ausführung abhängt.

### Unit-Tests (138 von 138 bestanden)

| Datei | Geprüft wird | Tests | bestanden | Ergebnis |
| --- | --- | ---: | ---: | --- |
| `tests/unit/ansprechpartner.test.js` | Ansprechpartner: Prüfung, genau ein Hauptkontakt je Kunde (auch nach Abwählen und Löschen), Suche | 10 | 10 | ✅ bestanden |
| `tests/unit/antwort.test.js` | Weiterleitungen: nur Ziele innerhalb des CRM | 5 | 5 | ✅ bestanden |
| `tests/unit/config.test.js` | Startoptionen; Netzbetrieb nur mit Passwort; Einstellungen für die Befehle neben dem Server | 6 | 6 | ✅ bestanden |
| `tests/unit/db.test.js` | Datenbank: Schema, Verknüpfungen, Löschen mit Abhängigkeiten | 8 | 8 | ✅ bestanden |
| `tests/unit/demodaten.test.js` | Die zehn Beispielkunden sind vollständig und in sich stimmig | 4 | 4 | ✅ bestanden |
| `tests/unit/format.test.js` | Beträge und Datumsangaben lesen und schreiben; mehrdeutige Beträge werden abgelehnt | 10 | 10 | ✅ bestanden |
| `tests/unit/html.test.js` | Ausgaben werden maskiert (Schutz vor eingeschleustem Markup) | 5 | 5 | ✅ bestanden |
| `tests/unit/kunden.test.js` | Kunden: Prüfung, Anlegen, Ändern, Suche, Dubletten, Blättern | 16 | 16 | ✅ bestanden |
| `tests/unit/router.test.js` | Zuordnung der Adressen zu den Seiten | 4 | 4 | ✅ bestanden |
| `tests/unit/status.test.js` | Die sechs Status und alle 36 Kombinationen von Wechseln | 8 | 8 | ✅ bestanden |
| `tests/unit/text.test.js` | Suche: Umlaute, ß, Sonderbuchstaben, Telefonnummern, Kundennummern, unsichtbare Zeichen | 12 | 12 | ✅ bestanden |
| `tests/unit/uebersicht.test.js` | Kennzahlen der Übersicht, auch bei sehr großen Summen | 3 | 3 | ✅ bestanden |
| `tests/unit/validierung.test.js` | Eingabeprüfung: Pflichtfelder, Längen, E-Mail, Telefon, Website, PLZ, Datum, Betrag | 12 | 12 | ✅ bestanden |
| `tests/unit/verkaufschancen.test.js` | Verkaufschancen: Statuswechsel, Verlustgrund, Verlauf, Summen | 15 | 15 | ✅ bestanden |
| `tests/unit/wiedervorlagen.test.js` | Wiedervorlagen: Fälligkeit, Filter, Erledigen, Verschieben | 14 | 14 | ✅ bestanden |
| `tests/unit/zeitzone.test.js` | Datum in Ortszeit: Mitternacht, Jahreswechsel, Zeitumstellung | 6 | 6 | ✅ bestanden |

### Integrationstests (87 von 87 bestanden)

| Datei | Geprüft wird | Tests | bestanden | Ergebnis |
| --- | --- | ---: | ---: | --- |
| `tests/integration/ansprechpartner.test.js` | Ansprechpartner über die Seiten des CRM | 7 | 7 | ✅ bestanden |
| `tests/integration/kunden.test.js` | Kunden anlegen, ändern, suchen, löschen über die Seiten des CRM | 16 | 16 | ✅ bestanden |
| `tests/integration/seiten.test.js` | Alle Seiten mit leerer und gefüllter Datenbank, Fehlerseiten, Dateien | 12 | 12 | ✅ bestanden |
| `tests/integration/sicherheit.test.js` | Fremde Formulare, manipulierte Adressen, Anmeldung, Eingabegrenzen, abgebrochene Übertragungen | 16 | 16 | ✅ bestanden |
| `tests/integration/skripte.test.js` | Befehle neben dem Server: Beispieldaten laden, Datensicherung | 6 | 6 | ✅ bestanden |
| `tests/integration/verkaufschancen.test.js` | Statuswechsel über die Seiten, alle unzulässigen Wechsel, Pipeline | 15 | 15 | ✅ bestanden |
| `tests/integration/wiedervorlagen.test.js` | Fällige Wiedervorlagen, Tageswechsel, Erledigen, Verschieben | 15 | 15 | ✅ bestanden |

**Beispieldaten:** ✅ bestanden – Der Befehl npm run demo lädt 10 Kunden, 15 Ansprechpartner, 15 Verkaufschancen und 16 Wiedervorlagen in eine leere Datenbank. In eine bereits gefüllte Datenbank lädt er nichts, damit sich Beispiel- und echte Daten nicht vermischen.

## 7 Gefundene und behobene Fehler

Beim Testen und bei der Durchsicht des Programmcodes sind die folgenden Fehler aufgefallen. Alle sind behoben; die letzte Spalte nennt die Prüfung, die den Fehler heute absichert.

| Nr. | Fehler und Auswirkung | Gefunden durch | Behebung | Abgesichert durch |
| --- | --- | --- | --- | --- |
| 1 | **Eine präparierte Adresse konnte das Programm beenden**<br>Ein Aufruf mit Zeilenumbruch-Zeichen im Pfad (z. B. /kunden%0d%0a…/) löste beim Weiterleiten einen nicht abgefangenen Fehler aus. Das CRM wäre für alle stehen geblieben, bis es jemand neu startet. Derselbe Weg hätte außerdem eine Weiterleitung auf eine fremde Internetseite erlaubt. | Integrationstest „Sicherheit“ mit ungewöhnlichen Adressen | Weitergeleitet wird nur noch bei schlichten Pfaden, das Ziel wird geprüft. Zusätzlich fängt das Programm jeden Fehler einer einzelnen Anfrage ab und antwortet mit einer Fehlerseite. | tests/integration/sicherheit.test.js, Browsertest I8 |
| 2 | **Suche fand Namen mit Buchstaben wie ł oder ı nicht**<br>„malgorzata“ fand Małgorzata Nowak nicht, „yildiz“ fand Emre Yıldız nicht. | Unit-Test der Suche mit den Namen der Beispielkunden | Die Suche setzt auch Buchstaben gleich, die sich nicht in Grundbuchstabe und Akzent zerlegen lassen (ł, ı, ø, đ, æ, œ …). | tests/unit/text.test.js, Browsertest C1 |
| 3 | **Telefonnummern wurden nur in der gespeicherten Schreibweise gefunden**<br>Zu „0221 4710 660“ lieferten „02214710660“ und „+49 221 4710660“ keinen Treffer – so, wie Nummern vom Telefon-Display abgetippt werden. | Vorbereitung der Suchfälle für den Browsertest | Sieht die Eingabe wie eine Telefonnummer aus, wird zusätzlich die reine Ziffernfolge verglichen; +49 und 0049 gelten als führende 0. | tests/unit/text.test.js, tests/unit/kunden.test.js, Browsertest C1 |
| 4 | **Kennzahl „Gewonnen im Jahr“ rechnete zum Jahreswechsel mit dem falschen Jahr**<br>Ein Auftrag, der am 1. Januar in der ersten Stunde nach Mitternacht als gewonnen abgeschlossen wird, wäre dem Vorjahr zugerechnet worden, weil intern mit Weltzeit statt mit der Ortszeit verglichen wurde. | Unit-Test, der bewusst in mitteleuropäischer Zeit rechnet | Verglichen wird mit Beginn und Ende des Kalenderjahres in Ortszeit. | tests/unit/zeitzone.test.js; alle automatischen Tests zusätzlich in vier Zeitzonen ausgeführt |
| 5 | **Nach dem Speichern war eine Weiterleitung auf eine fremde Seite möglich**<br>Ein präparierter Link mit einem Rücksprungziel der Form „/.//fremde-seite“ hätte nach dem Speichern aus dem CRM herausgeführt. | Unit-Test der Rücksprungziele mit bekannten Umgehungsmustern | Das Ziel wird erst vereinheitlicht und danach geprüft; alles, was nicht eindeutig im CRM bleibt, wird verworfen. | tests/unit/antwort.test.js, tests/integration/sicherheit.test.js |
| 6 | **Seiten liefen auf dem Smartphone seitlich über**<br>Unsichtbare Hilfstexte für Vorleseprogramme verbreiterten Seiten mit Tabellen; die ganze Seite ließ sich seitlich verschieben. | Messung der Seitenbreite bei 390 Pixeln | Die Hilfstexte bleiben im Rahmen der Tabelle. | Browsertest I6 (elf Seiten bei 390 Pixeln Breite) |
| 7 | **Der nächste reguläre Status war nicht als Hauptaktion erkennbar**<br>Auf der Seite einer Verkaufschance sahen alle Schaltflächen zum Statuswechsel gleich aus; der Regelweg war nicht hervorgehoben. | Durchsicht der Bildschirmfotos | Genau der Regelschritt ist die rote Hauptschaltfläche. | Browsertest E12 |
| 8 | **Fehlermeldung zum Betrag nannte das Feld nicht**<br>In der Fehlerübersicht am Seitenanfang war nicht erkennbar, auf welches Feld sich „Bitte einen Betrag … eingeben“ bezieht. | Integrationstest der Verkaufschancen | Die Meldung beginnt mit dem Feldnamen („Wert in Euro“). | tests/unit/validierung.test.js, Browsertest E2 |
| 9 | **Betreff und Notiz standen ohne Leerzeichen hintereinander**<br>Ohne Gestaltung – etwa für Vorleseprogramme oder beim Kopieren – wurde aus Betreff und Notiz ein zusammenhängendes Wort. | Integrationstest, der den sichtbaren Text der Seiten liest | Zwischen den Angaben steht ein Leerzeichen (Wiedervorlagen, Ansprechpartner, Kundenliste). | tests/integration/wiedervorlagen.test.js |
| 10 | **Kleinere Mängel in Darstellung und Wortlaut**<br>Karten der Pipeline ohne Beschriftung von Wert und Termin; Telefonnummern, die mitten in der Nummer umbrachen; verschobene Spaltenköpfe und eine auf dem Smartphone unlesbare Tabelle der Wiedervorlagen; Einzahl und Mehrzahl in der Löschbestätigung. | Durchsicht der Bildschirmfotos in Desktop- und Smartphone-Breite | Jeweils korrigiert; die Wiedervorlagen erscheinen auf schmalen Bildschirmen als Karten. | Bildschirmfotos in diesem Bericht, Browsertest G1 und I6 |
| 11 | **Ein Kunde konnte ohne Hauptkontakt dastehen**<br>Wurde beim Hauptkontakt das Häkchen entfernt oder der Hauptkontakt gelöscht, hatte der Kunde keinen Hauptkontakt mehr, obwohl weitere Ansprechpartner erfasst waren: In der Kundenliste blieb die Spalte „Hauptkontakt“ leer, und auch der nächste neu angelegte Ansprechpartner wurde nicht von selbst Hauptkontakt. | Durchsicht des Programmcodes mit Gegenprobe | Es gilt durchgehend: Hat ein Kunde Ansprechpartner, ist genau einer davon Hauptkontakt. Beim Hauptkontakt lässt sich das Häkchen nicht mehr entfernen (gewechselt wird, indem ein anderer Hauptkontakt wird); nach dem Löschen rückt der am längsten erfasste Ansprechpartner nach. | tests/unit/ansprechpartner.test.js, tests/integration/ansprechpartner.test.js, Browsertest D5 |
| 12 | **Kundennummer ohne Bindestrich wurde nicht überall gefunden**<br>„K10001“ (ohne Bindestrich) fand den Kunden K-10001 nur in der Kundenliste, nicht bei Ansprechpartnern und Verkaufschancen. Zugleich war ein Kunde, dessen Firmenname selbst so aussieht (z. B. „K12345 Logistik“), über diesen Namensteil nicht auffindbar. | Durchsicht des Programmcodes mit Gegenprobe | Ein Suchbegriff dieser Form steht in allen drei Suchen sowohl für die Kundennummer als auch für den eingegebenen Text. | tests/unit/text.test.js, tests/unit/kunden.test.js, tests/unit/ansprechpartner.test.js |
| 13 | **Wähl-Link bei Nummern der Form „+49 (0) 221 …“ war falsch**<br>Ein Klick auf eine so geschriebene Telefonnummer hätte die eingeklammerte Null mitgewählt, die bei Anrufen mit Ländervorwahl entfällt – der Anruf wäre nicht zustande gekommen. | Durchsicht des Programmcodes mit Gegenprobe | Bei Nummern mit Ländervorwahl lässt der Link die eingeklammerte Null weg; angezeigt wird die Nummer weiter so, wie sie eingegeben wurde. | tests/integration/kunden.test.js, tests/unit/text.test.js |
| 14 | **Website-Feld: Adresse mit Port abgelehnt, E-Mail-Adresse angenommen**<br>Eine Internetadresse mit Portangabe (z. B. „www.firma.example:8443“) wurde als ungültig gemeldet. Umgekehrt wurde eine versehentlich eingetragene E-Mail-Adresse ohne Rückfrage als Website gespeichert. | Durchsicht des Programmcodes mit Gegenprobe | Die Prüfung erkennt Portangaben und verlangt einen Rechnernamen; E-Mail-Adressen und Links mit eingebetteten Zugangsdaten werden abgelehnt. | tests/unit/validierung.test.js, tests/integration/kunden.test.js |
| 15 | **Unsichtbare Zeichen galten als Eingabe und störten die Suche**<br>Ein Pflichtfeld ließ sich mit einem unsichtbaren Zeichen „ausfüllen“ – so konnte ein Kunde entstehen, der in den Listen ohne Namen erschien. Unsichtbare Trennzeichen, wie sie beim Kopieren aus Webseiten und PDF-Dateien mitkommen, blieben außerdem im Namen stehen und verhinderten Suchtreffer. | Durchsicht des Programmcodes mit Gegenprobe | Unsichtbare Zeichen werden beim Speichern entfernt und zählen nicht als Eingabe; die Suche übergeht sie auch in bereits gespeicherten Daten. | tests/unit/text.test.js, tests/unit/validierung.test.js, tests/unit/kunden.test.js, tests/integration/kunden.test.js |
| 16 | **Mehrdeutige Beträge wurden stillschweigend umgedeutet**<br>Die Eingabe „0.500“ wurde als 500 Euro gespeichert, „1.2 34“ als 1.234 Euro. Ein Tippfehler im Wert einer Verkaufschance wäre so unbemerkt in Pipeline und Kennzahlen eingegangen. | Durchsicht des Programmcodes mit Gegenprobe | Angenommen werden nur eindeutige Schreibweisen: Tausenderpunkte oder Leerzeichen in vollständigen Dreiergruppen, Komma vor den Cent, das Eurozeichen am Anfang oder Ende. Alles andere kommt mit einem Hinweis zurück. | tests/unit/format.test.js |
| 17 | **Datensicherung: vier Schwächen des Befehls**<br>Zwei Sicherungen in derselben Sekunde endeten für eine davon mit einer technischen Fehlermeldung. War das CRM für den Netzbetrieb eingerichtet, verweigerte der Befehl ohne das Passwort den Dienst. Er öffnete die Datenbank mit Schreibzugriff, obwohl er nur lesen soll. Und scheiterte die Sicherung an einer beschädigten Datenbank, blieb eine leere Datei zurück, die wie eine Sicherung aussah. | Durchsicht des Programmcodes mit Gegenprobe | Jede Sicherung erhält einen eigenen Dateinamen; der Befehl braucht nur den Ort der Datenbank und öffnet sie ausschließlich lesend. Die fertige Kopie wird geprüft, bevor der Befehl Erfolg meldet; nach einem Fehlschlag bleibt keine Datei zurück. | tests/integration/skripte.test.js, Browsertest H2 |
| 18 | **Formulare ohne Herkunftsangabe wurden angenommen**<br>Der Schutz gegen fremde Internetseiten verließ sich darauf, dass der Browser die Herkunft eines Formulars mitteilt. Fehlte die Angabe ganz – das kommt bei sehr alten Browsern vor –, wurde die Anfrage angenommen statt abgelehnt. | Durchsicht des Programmcodes mit Gegenprobe | Eine Anfrage, die Daten ändert, muss erkennbar aus dem CRM selbst stammen; ohne jede Herkunftsangabe wird sie abgelehnt. Hinter einem vorgeschalteten Webserver zählt dessen freigegebener Name. | tests/integration/sicherheit.test.js, Browsertest I2 |
| 19 | **Sehr große Summen führten zu einer Fehlerseite**<br>Überstieg die Summe der Verkaufschancen den Bereich, den das Programm als ganze Zahl exakt darstellen kann (rund 90 Billionen Euro), zeigten Übersicht und Pipeline nur noch eine Fehlerseite. Erreichbar nur durch massenhafte Fehleingaben, dann aber für alle Nutzer. | Durchsicht des Programmcodes mit Gegenprobe | Summen werden so gebildet, dass sie in jedem Fall eine Zahl ergeben. | tests/unit/uebersicht.test.js |
| 20 | **Präparierter Link ließ Programmtext als Rückmeldung erscheinen**<br>Ein Link mit dem Zusatz „?ok=constructor“ zeigte in der Rückmeldung am Seitenanfang ein Stück internen Programmtext. Kein Schaden, aber die Liste der erlaubten Meldungen war nicht dicht. | Durchsicht des Programmcodes mit Gegenprobe | Angezeigt werden ausschließlich die im Programm hinterlegten Meldungen. | tests/integration/seiten.test.js |
| 21 | **Abgebrochene Übertragungen standen als Programmfehler im Protokoll**<br>Schloss jemand den Browser, während ein Formular gesendet wurde, schrieb das CRM einen „unerwarteten Fehler“ samt technischer Aufrufliste ins Protokoll. Echte Fehler wären darin schwerer zu erkennen gewesen. | Durchsicht des Programmcodes mit Gegenprobe | Ein Abbruch durch den Browser gilt als gewöhnlicher Vorgang und erzeugt keinen Fehlereintrag. | tests/integration/sicherheit.test.js |
| 22 | **Postleitzahl: Zifferntastatur auf dem Smartphone**<br>Das Feld „PLZ“ forderte auf dem Smartphone die reine Zifferntastatur an. Postleitzahlen mit Buchstaben, wie sie etwa in den Niederlanden oder in Großbritannien üblich sind, ließen sich dort nicht eingeben. | Durchsicht des Programmcodes mit Gegenprobe | Das Feld nutzt die gewöhnliche Tastatur; die Prüfung auf fünf Ziffern gilt wie bisher nur für Deutschland. | tests/integration/kunden.test.js |

## 8 Bekannte Grenzen

Was bewusst nicht gebaut oder nicht geprüft wurde – als Grundlage für die Entscheidung, wie das CRM eingesetzt wird.

| Thema | Stand |
| --- | --- |
| **Abnahme durch Menschen** | Programm und Tests wurden von einer KI entwickelt und automatisiert geprüft. Eine fachliche Abnahme durch den Vertrieb und eine Sicherheitsprüfung durch eine Fachperson stehen aus; beides empfiehlt sich, bevor echte Kundendaten erfasst werden. |
| **Benutzer und Rechte** | Es gibt keine einzelnen Benutzerkonten und keine Rollen. Ohne weitere Einstellung ist das CRM nur auf dem eigenen Rechner erreichbar. Für den Betrieb im Netz verlangt es ein gemeinsames Passwort; wer was geändert hat, wird nicht festgehalten. |
| **Verschlüsselung** | Das Programm spricht kein HTTPS. Im Netz gehört es hinter einen vorgeschalteten Webserver, der die Verbindung verschlüsselt. |
| **Gleichzeitiges Bearbeiten** | Bearbeiten zwei Personen denselben Datensatz, gilt die zuletzt gespeicherte Fassung. Nur Statuswechsel sind geschützt: Ein Wechsel von einem inzwischen veralteten Stand wird abgelehnt. |
| **Browser** | Der Browsertest läuft in Chromium (Grundlage von Chrome und Edge). Firefox und Safari wurden nicht geprüft. |
| **Datenmenge** | Die automatischen Tests arbeiten mit kleinen Datenmengen. Eine einmalige Messung mit 5.000 Kunden und 10.000 Ansprechpartnern ergab Suchzeiten von 0,05 bis 0,15 Sekunden; ein Lasttest mit vielen gleichzeitigen Nutzern fand nicht statt. |
| **Datensicherung** | Die Sicherung wird von Hand gestartet (npm run sicherung). Eine automatische, regelmäßige Sicherung ist nicht eingerichtet. |
| **Datenbank-Anbindung** | Das CRM nutzt die in Node.js eingebaute SQLite-Anbindung, die Node.js 22 noch als „experimentell“ führt. Nach einem Wechsel der Node.js-Version sollten die Tests erneut laufen. |
| **Nicht enthalten** | Import und Export (z. B. CSV), E-Mail-Erinnerungen, Dateianhänge, Auswertungen über die Übersicht hinaus sowie eine Schnittstelle für andere Programme (API): Das CRM nimmt Änderungen nur aus seinen eigenen Formularen im Browser an. |

## 9 Bildschirmfotos

Aufgenommen während des Abnahmetests, mit den Daten der zehn fiktiven Kunden.

**Bild 1** Übersicht: sechs fällige Wiedervorlagen, davon vier überfällig

<img src="bilder/01-uebersicht.png" alt="Übersicht: sechs fällige Wiedervorlagen, davon vier überfällig" width="960">

**Bild 2** Kundenliste mit den zehn fiktiven Kunden

<img src="bilder/02-kundenliste.png" alt="Kundenliste mit den zehn fiktiven Kunden" width="960">

**Bild 3** Kunde anlegen: fehlerhafte Eingaben werden je Feld gemeldet

<img src="bilder/03-kunde-anlegen-pruefung.png" alt="Kunde anlegen: fehlerhafte Eingaben werden je Feld gemeldet" width="960">

**Bild 4** Kundensuche nach „hamburg“: zwei Treffer

<img src="bilder/04-kundensuche.png" alt="Kundensuche nach „hamburg“: zwei Treffer" width="960">

**Bild 5** Kundenseite: Stammdaten, Ansprechpartner, Verkaufschancen und Wiedervorlagen

<img src="bilder/05-kunde.png" alt="Kundenseite: Stammdaten, Ansprechpartner, Verkaufschancen und Wiedervorlagen" width="960">

**Bild 6** Pipeline: 15 Verkaufschancen in den sechs definierten Status

<img src="bilder/06-pipeline.png" alt="Pipeline: 15 Verkaufschancen in den sechs definierten Status" width="960">

**Bild 7** Verkaufschance im Status „Gewonnen“ mit Fortschrittsleiste und Verlauf

<img src="bilder/07-verkaufschance.png" alt="Verkaufschance im Status „Gewonnen“ mit Fortschrittsleiste und Verlauf" width="960">

**Bild 8** Abschluss als „Verloren“ verlangt einen Verlustgrund

<img src="bilder/08-verlustgrund.png" alt="Abschluss als „Verloren“ verlangt einen Verlustgrund" width="960">

**Bild 9** Fällige Wiedervorlagen: überfällige zuerst, mit Aktionen

<img src="bilder/09-wiedervorlagen.png" alt="Fällige Wiedervorlagen: überfällige zuerst, mit Aktionen" width="960">

**Bild 10** Übersicht auf dem Smartphone (390 px)

<img src="bilder/10-mobil-uebersicht.png" alt="Übersicht auf dem Smartphone (390 px)" width="390">

**Bild 11** Fällige Wiedervorlagen auf dem Smartphone

<img src="bilder/11-mobil-wiedervorlagen.png" alt="Fällige Wiedervorlagen auf dem Smartphone" width="390">

## 10 Tests wiederholen

Alle Tests lassen sich jederzeit erneut ausführen. Sie arbeiten mit eigenen, vorübergehenden Datenbanken und berühren die echten Daten nicht.

```
npm test              # Unit- und Integrationstests, ohne zusätzliche Pakete
npm run test:e2e      # Abnahmetest im Browser (benötigt Playwright mit Chromium)
npm run testbericht   # alles ausführen und diesen Bericht neu schreiben
```
