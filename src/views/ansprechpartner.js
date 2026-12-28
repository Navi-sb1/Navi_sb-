'use strict';

const { html } = require('../html');
const k = require('./komponenten');
const { layout } = require('./layout');
const { ANREDEN, vollerName } = require('../domain/ansprechpartner');

function listenSeite(ctx, { ergebnis, q }) {
  const treffer =
    q === ''
      ? k.anzahl(ergebnis.gesamt, 'Ansprechpartner', 'Ansprechpartner')
      : ergebnis.gesamt === 0
        ? `Kein Ansprechpartner gefunden für „${q}“.`
        : `${k.anzahl(ergebnis.gesamt, 'Treffer', 'Treffer')} für „${q}“`;
  const inhalt = html`
${k.seitenkopf({
  titel: 'Ansprechpartner',
  aktionen: html`<a class="knopf knopf-primaer" href="/ansprechpartner/neu">Ansprechpartner anlegen</a>`,
})}
<form class="filterleiste" method="get" action="/ansprechpartner" role="search" aria-label="Ansprechpartner suchen">
  <div class="feld feld-breit">
    <label for="f-q">Suche</label>
    <input id="f-q" name="q" type="search" value="${q}" placeholder="Name, Funktion, Firma, Ort …" autocomplete="off">
  </div>
  <div class="knopfzeile">
    <button class="knopf knopf-dunkel" type="submit">Suchen</button>
    ${q !== '' ? html`<a class="knopf" href="/ansprechpartner">Zurücksetzen</a>` : ''}
  </div>
</form>
<p class="trefferzeile" role="status">${treffer}</p>
${ergebnis.gesamt === 0
  ? q !== ''
    ? k.leerzustand('Tipp: Es genügt ein Teil des Namens, der Firma oder des Ortes.')
    : k.leerzustand('Es sind noch keine Ansprechpartner erfasst. Ansprechpartner werden beim jeweiligen Kunden angelegt.')
  : html`
<div class="tabellenrahmen">
<table class="tabelle">
  <caption class="unsichtbar">Ansprechpartner</caption>
  <thead>
    <tr>
      <th scope="col">Name</th>
      <th scope="col">Funktion</th>
      <th scope="col">Kunde</th>
      <th scope="col">Telefon</th>
      <th scope="col">Mobil</th>
      <th scope="col">E-Mail</th>
      <th scope="col"><span class="unsichtbar">Aktionen</span></th>
    </tr>
  </thead>
  <tbody>
    ${ergebnis.eintraege.map(
      (person) => html`
    <tr>
      <td><b>${vollerName(person, { mitAnrede: true })}</b>${person.ist_hauptkontakt ? html` <span class="kennz kennz-haupt">Hauptkontakt</span>` : ''}</td>
      <td>${k.oderLeer(person.funktion)}</td>
      <td><a href="/kunden/${person.kunde_id}">${person.firma}</a>${person.ort ? html` <span class="notiz">${person.ort}</span>` : ''}</td>
      <td>${k.telefonLink(person.telefon)}</td>
      <td>${k.telefonLink(person.mobil)}</td>
      <td>${k.mailLink(person.email)}</td>
      <td class="spalte-aktionen">
        <div class="zeilenaktionen">
          <a class="knopf knopf-klein" href="${k.adresse(`/ansprechpartner/${person.id}/bearbeiten`, { zurueck: k.adresse('/ansprechpartner', { q, seite: ergebnis.seite > 1 ? ergebnis.seite : '' }) })}">Bearbeiten<span class="unsichtbar">: ${vollerName(person)}</span></a>
        </div>
      </td>
    </tr>`,
    )}
  </tbody>
</table>
</div>
${k.seitenleiste({ seite: ergebnis.seite, seiten: ergebnis.seiten, pfad: '/ansprechpartner', parameter: { q } })}`}`;
  return layout(ctx, { titel: 'Ansprechpartner', bereich: 'ansprechpartner', inhalt });
}

function formularSeite(ctx, { person = null, kunde, werte, fehler = {}, zurueck = '', ersterKontakt = false }) {
  const neu = person === null;
  const istHauptkontakt = Boolean(person?.ist_hauptkontakt);
  const titel = neu ? 'Ansprechpartner anlegen' : 'Ansprechpartner bearbeiten';
  const abbrechen = zurueck || `/kunden/${kunde.id}#ansprechpartner`;
  const inhalt = html`
${k.seitenkopf({
  pfad: [{ name: 'Kunden', pfad: '/kunden' }, { name: kunde.firma, pfad: `/kunden/${kunde.id}` }],
  titel,
  aktionen: neu
    ? ''
    : html`<a class="knopf" href="${k.adresse(`/ansprechpartner/${person.id}/loeschen`, { zurueck })}">Löschen</a>`,
})}
${k.formular({
  aktion: neu ? `/kunden/${kunde.id}/ansprechpartner` : `/ansprechpartner/${person.id}`,
  fehler,
  zurueck,
  abbrechen,
  inhalt: html`
  <div class="feld">
    <span class="feldname">Kunde</span>
    <p class="feldwert"><a href="/kunden/${kunde.id}">${kunde.firma}</a> (${kunde.kundennummer})</p>
  </div>
  ${k.auswahl({
    name: 'anrede',
    bezeichnung: 'Anrede',
    wert: werte.anrede,
    breite: 'schmal',
    fehler,
    optionenliste: ANREDEN.map((anrede) => ({ wert: anrede, name: anrede === '' ? '– keine –' : anrede })),
  })}
  ${k.feldzeile(
    k.feld({ name: 'vorname', bezeichnung: 'Vorname', wert: werte.vorname, max: 100, autocomplete: 'off', fehler }),
    k.feld({ name: 'nachname', bezeichnung: 'Nachname', wert: werte.nachname, pflicht: true, max: 100, autocomplete: 'off', fehler }),
  )}
  ${k.feld({ name: 'funktion', bezeichnung: 'Funktion', wert: werte.funktion, max: 100, platzhalter: 'z. B. Einkaufsleitung', fehler })}
  ${k.feldzeile(
    k.feld({ name: 'telefon', bezeichnung: 'Telefon', typ: 'tel', wert: werte.telefon, max: 40, fehler }),
    k.feld({ name: 'mobil', bezeichnung: 'Mobil', typ: 'tel', wert: werte.mobil, max: 40, fehler }),
  )}
  ${k.feld({ name: 'email', bezeichnung: 'E-Mail', typ: 'email', wert: werte.email, max: 200, fehler })}
  ${k.haken({
    name: 'ist_hauptkontakt',
    bezeichnung: 'Hauptkontakt dieses Kunden',
    wert: werte.ist_hauptkontakt || ersterKontakt || istHauptkontakt,
    // Jeder Kunde mit Ansprechpartnern hat genau einen Hauptkontakt: Er lässt sich wechseln, aber nicht abwählen.
    gesperrt: ersterKontakt || istHauptkontakt,
    hinweis: ersterKontakt
      ? 'Der erste Ansprechpartner eines Kunden wird automatisch Hauptkontakt.'
      : istHauptkontakt
        ? 'Zum Wechseln bei einem anderen Ansprechpartner dieses Kunden „Hauptkontakt“ ankreuzen.'
        : 'Je Kunde gibt es genau einen Hauptkontakt; er erscheint in der Kundenliste.',
  })}
  ${k.textfeld({ name: 'notizen', bezeichnung: 'Notizen', wert: werte.notizen, fehler })}`,
})}`;
  return layout(ctx, { titel, bereich: 'kunden', inhalt });
}

function loeschSeite(ctx, { person, zurueck = '' }) {
  const inhalt = html`
${k.seitenkopf({
  pfad: [{ name: 'Kunden', pfad: '/kunden' }, { name: person.firma, pfad: `/kunden/${person.kunde_id}` }],
  titel: 'Ansprechpartner löschen',
})}
${k.loeschBestaetigung({
  frage: `Ansprechpartner „${vollerName(person)}“ bei ${person.firma} wirklich löschen?`,
  folgen: html`<p>Verkaufschancen und Wiedervorlagen, bei denen diese Person eingetragen ist, bleiben erhalten – nur der Bezug zur Person entfällt.</p>`,
  aktion: `/ansprechpartner/${person.id}/loeschen`,
  abbrechen: zurueck || `/kunden/${person.kunde_id}#ansprechpartner`,
  zurueck,
})}`;
  return layout(ctx, { titel: 'Ansprechpartner löschen', bereich: 'kunden', inhalt });
}

module.exports = { listenSeite, formularSeite, loeschSeite };
