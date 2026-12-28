'use strict';

const { html } = require('../html');
const k = require('./komponenten');
const { layout } = require('./layout');

/**
 * Erster Schritt beim Anlegen von Ansprechpartnern, Verkaufschancen und
 * Wiedervorlagen, wenn noch kein Kunde feststeht: „Für welchen Kunden?“
 * Das Formular ruft `aktion` mit ?kunde=<id> auf.
 */
function kundenwahlSeite(ctx, { titel, bereich, pfad, aktion, abbrechen, kundenliste, fehler = {} }) {
  const inhalt = html`
${k.seitenkopf({ pfad, titel })}
${kundenliste.length === 0
  ? k.leerzustand(
      'Dafür wird ein Kunde benötigt. Bitte zuerst einen Kunden anlegen.',
      html`<a class="knopf knopf-primaer" href="/kunden/neu">Kunde anlegen</a>`,
    )
  : html`
${k.fehlerUebersicht(fehler)}
<form method="get" action="${aktion}" class="formular" novalidate>
  ${k.auswahl({
    name: 'kunde',
    bezeichnung: 'Für welchen Kunden?',
    pflicht: true,
    fehler,
    optionenliste: [
      { wert: '', name: '– bitte wählen –' },
      ...kundenliste.map((kunde) => ({
        wert: kunde.id,
        name: `${kunde.firma} (${kunde.kundennummer}${kunde.ort ? `, ${kunde.ort}` : ''})`,
      })),
    ],
  })}
  <div class="knopfzeile">
    <button class="knopf knopf-primaer" type="submit">Weiter</button>
    <a class="knopf" href="${abbrechen}">Abbrechen</a>
  </div>
</form>`}`;
  return layout(ctx, { titel, bereich, inhalt });
}

module.exports = { kundenwahlSeite };
