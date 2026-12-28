'use strict';

const { html } = require('../html');
const { layout } = require('./layout');

const TITEL = {
  400: 'Ungültige Anfrage',
  401: 'Anmeldung erforderlich',
  403: 'Anfrage abgelehnt',
  404: 'Seite nicht gefunden',
  405: 'Aktion nicht möglich',
  409: 'Aktion nicht möglich',
  413: 'Eingabe zu groß',
  415: 'Format nicht unterstützt',
  421: 'Unbekannte Adresse',
  500: 'Interner Fehler',
};

function titelFuer(status) {
  return TITEL[status] ?? 'Fehler';
}

function inhaltFuer({ status, meldung, zurueck }) {
  return html`
<div class="seitenkopf">
  <div class="seitenkopf-titel">
    <p class="ueberzeile">Fehler ${status}</p>
    <h1>${titelFuer(status)}</h1>
  </div>
</div>
<div class="meldung meldung-fehler" role="alert">
  <p>${meldung}</p>
</div>
<div class="knopfzeile">
  ${zurueck ? html`<a class="knopf knopf-primaer" href="${zurueck}">Zurück</a>` : ''}
  <a class="knopf${zurueck ? '' : ' knopf-primaer'}" href="/">Zur Übersicht</a>
</div>`;
}

/**
 * Fehlerseite im normalen Seitenrahmen. Gelingt der Rahmen nicht (etwa weil die
 * Datenbank der Grund des Fehlers ist), gibt es eine schlichte Seite ohne Datenzugriff.
 */
function fehlerSeite(ctx, { status, meldung, zurueck = '' }) {
  const inhalt = inhaltFuer({ status, meldung, zurueck });
  try {
    return layout(ctx, { titel: titelFuer(status), inhalt });
  } catch {
    return html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titelFuer(status)} · CRM</title>
<link rel="stylesheet" href="/static/css/crm.css">
</head>
<body>
<div class="band" aria-hidden="true"></div>
<main class="breite">
${inhalt}
</main>
</body>
</html>
`;
  }
}

module.exports = { fehlerSeite, titelFuer };
