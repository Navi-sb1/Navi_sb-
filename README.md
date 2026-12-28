# CRM MAG Metall GmbH

Kunden, Ansprechpartner, Verkaufschancen und Wiedervorlagen an einem Ort – eine kleine Web-Anwendung,
die auf dem eigenen Rechner oder auf einem Server im Firmennetz läuft.

## Startanleitung

**Voraussetzung:** [Node.js](https://nodejs.org) ab Version 22.13. Mehr ist nicht nötig – keine weiteren
Pakete, keine Datenbank-Installation, `npm install` entfällt.

```bash
npm start
```

Dann im Browser **http://localhost:3000** öffnen. Beenden mit `Strg+C`.

**Erst ausprobieren?** Zehn frei erfundene Kunden mit Ansprechpartnern, Verkaufschancen und Wiedervorlagen
laden – in eine eigene Datei, getrennt von den echten Daten:

```bash
npm run demo -- --db data/demo.sqlite
npm start -- --db data/demo.sqlite
```

### Die ersten Schritte

| Aufgabe | So geht es |
| --- | --- |
| Kunde anlegen | Übersicht oder Reiter „Kunden“ → **Kunde anlegen**. Pflicht ist nur die Firma. |
| Kunde bearbeiten | Kunde öffnen → **Bearbeiten**. |
| Kunde suchen | Suchfeld oben rechts: Firma, Ort, PLZ, Kundennummer, Ansprechpartner, Telefon oder E-Mail. Mehrere Begriffe grenzen ein; „ue“ findet „ü“, „ss“ findet „ß“. |
| Ansprechpartner, Verkaufschance, Wiedervorlage anlegen | Auf der Seite des Kunden über die Schaltfläche im jeweiligen Abschnitt. |
| Verkaufschance weiterführen | Verkaufschance öffnen → Abschnitt „Status ändern“ → **Weiter zu …** – oder im Reiter „Verkaufschancen“ direkt auf der Karte. |
| Fällige Wiedervorlagen sehen | Stehen auf der Übersicht ganz oben; die Zahl am Reiter „Wiedervorlagen“ zeigt auf jeder Seite, wie viele fällig sind. Dort erledigen oder um einen Tag bzw. eine Woche verschieben. |

Die Status einer Verkaufschance: **Neu → Qualifiziert → Angebot → Verhandlung → Gewonnen** oder **Verloren**.
Ein Angebot kann direkt gewonnen werden, „Verloren“ verlangt einen Verlustgrund, jeder Wechsel steht im Verlauf.

### Daten und Sicherung

Alle Daten liegen in einer einzigen Datei: `data/crm.sqlite`.

```bash
npm run sicherung
```

schreibt eine geprüfte Kopie nach `data/sicherungen/` – auch während das CRM läuft. Wiederherstellen: CRM
beenden und die Sicherung an die Stelle von `data/crm.sqlite` kopieren.

### Im Firmennetz nutzen

Ohne weitere Einstellung ist das CRM nur auf dem eigenen Rechner erreichbar. Für mehrere Arbeitsplätze
braucht es ein Passwort:

```bash
CRM_PASSWORT="ein-langes-passwort" npm start -- --host 0.0.0.0
```

```powershell
$env:CRM_PASSWORT = "ein-langes-passwort"; npm start -- --host 0.0.0.0     # Windows PowerShell
```

Beim Start nennt das CRM die Adresse, unter der es im Netz erreichbar ist. Angemeldet wird mit dem
Benutzer `crm` und diesem Passwort.

Das Programm verschlüsselt die Verbindung nicht selbst. Außerhalb eines vertrauenswürdigen Netzes gehört
es deshalb hinter einen Webserver, der HTTPS übernimmt. Läuft dieser auf demselben Rechner, bleibt es bei
der Vorgabe `127.0.0.1`; `CRM_HOSTNAMEN` nennt dann den Namen, unter dem das CRM aufgerufen wird, und
`CRM_PASSWORT` sorgt weiterhin für die Anmeldung.

### Einstellungen

| Option | Umgebungsvariable | Vorgabe | Bedeutung |
| --- | --- | --- | --- |
| `--port` | `PORT` | `3000` | Port |
| `--host` | `CRM_HOST` | `127.0.0.1` | Adresse, an der das CRM lauscht (`127.0.0.1` = nur dieser Rechner) |
| `--db` | `CRM_DB` | `data/crm.sqlite` | Datenbankdatei |
| | `CRM_FIRMA` | `MAG Metall GmbH` | Firmenname in der Kopfzeile |
| | `CRM_BENUTZER` | `crm` | Benutzername für die Anmeldung |
| | `CRM_PASSWORT` | – | Passwort; Pflicht, sobald das CRM nicht nur auf diesem Rechner erreichbar ist |
| | `CRM_HOSTNAMEN` | – | weitere Namen, unter denen das CRM angesprochen werden darf (hinter einem Webserver) |

`node server.js --hilfe` zeigt dieselbe Übersicht.

## Tests und Testbericht

Der aktuelle Testbericht liegt unter [docs/TESTBERICHT.md](docs/TESTBERICHT.md) (gestaltete Fassung zum
Öffnen im Browser: `docs/Testbericht.html`).

```bash
npm test               # Unit- und Integrationstests, ohne zusätzliche Pakete
npm run test:e2e       # Abnahmetest im Browser mit den zehn fiktiven Kunden
npm run testbericht    # alles ausführen und den Testbericht neu schreiben
```

Der Abnahmetest steuert einen Browser fern und braucht dafür einmalig Playwright:
`npm install --no-save playwright && npx playwright install chromium`.
Alle Tests arbeiten mit eigenen, vorübergehenden Datenbanken und berühren die echten Daten nicht.

## Aufbau

| Ort | Inhalt |
| --- | --- |
| `server.js` | Einstieg: Einstellungen lesen, Datenbank öffnen, Server starten |
| `src/app.js` | Anfragen annehmen, Sicherheit (Anmeldung, Schutz vor fremden Formularen, Kopfzeilen) |
| `src/routen/` | Was bei welcher Adresse geschieht |
| `src/domain/` | Regeln und Datenzugriff: Kunden, Ansprechpartner, Verkaufschancen (`status.js` = die definierten Status), Wiedervorlagen |
| `src/views/` | Die Seiten |
| `public/` | Gestaltung (`css/crm.css`), Logo, ein wenig JavaScript für Komfort – das CRM funktioniert auch ohne |
| `demo/` | Die zehn fiktiven Kunden |
| `scripts/` | Beispieldaten laden, Datensicherung, Testbericht |
| `tests/` | Unit-, Integrations- und Browsertests |

Die Anwendung nutzt nur, was Node.js mitbringt (Webserver und SQLite-Datenbank); es gibt keine
Abhängigkeiten und keinen Build-Schritt. Gestaltet ist sie nach dem Simplex Corporate Design.

## Ausgangslage und Grenzen

Das Repository war zu Beginn leer – es gab keinen vorhandenen Code, der hätte weiterverwendet werden
können. Übernommen wurde das vorhandene Corporate Design (Farben, Schrift, Logo).

Bewusst nicht enthalten sind einzelne Benutzerkonten und Rollen, Import und Export, E-Mail-Erinnerungen,
Dateianhänge und eine Schnittstelle für andere Programme. Programm und Tests wurden von einer KI entwickelt
und automatisiert geprüft; eine fachliche Abnahme und eine Sicherheitsprüfung durch Menschen stehen aus.
Die vollständige Liste der bekannten Grenzen steht im Testbericht, Abschnitt 8.
