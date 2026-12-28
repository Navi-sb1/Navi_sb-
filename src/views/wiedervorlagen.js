'use strict';

const { html } = require('../html');
const fmt = require('../format');
const k = require('./komponenten');
const { layout } = require('./layout');
const { FILTER } = require('../domain/wiedervorlagen');
const { statusName } = require('../domain/status');

const LEERTEXTE = {
  faellig: 'Keine fälligen Wiedervorlagen – alles erledigt.',
  bald: 'In den nächsten 7 Tagen wird nichts fällig.',
  offen: 'Es gibt keine offenen Wiedervorlagen.',
  erledigt: 'Noch keine erledigten Wiedervorlagen.',
};

function zeile(ctx, w, { zurueck, mitKunde, mitChance }) {
  const erledigt = w.erledigt_am !== null;
  const frist = erledigt ? null : fmt.faelligkeit(ctx.heute, w.faellig_am);
  const klasse = erledigt
    ? 'zeile-erledigt'
    : frist.art === 'ueberfaellig'
      ? 'zeile-ueberfaellig'
      : frist.art === 'heute'
        ? 'zeile-heute'
        : '';
  const aktionen = erledigt
    ? html`
      <form method="post" action="/wiedervorlagen/${w.id}/oeffnen">
        <input type="hidden" name="zurueck" value="${zurueck}">
        <button class="knopf knopf-klein" type="submit">Wieder öffnen<span class="unsichtbar">: ${w.betreff}</span></button>
      </form>`
    : html`
      <form method="post" action="/wiedervorlagen/${w.id}/erledigen">
        <input type="hidden" name="zurueck" value="${zurueck}">
        <button class="knopf knopf-klein knopf-dunkel" type="submit">Erledigt<span class="unsichtbar">: ${w.betreff}</span></button>
      </form>
      <form method="post" action="/wiedervorlagen/${w.id}/verschieben">
        <input type="hidden" name="zurueck" value="${zurueck}">
        <button class="knopf knopf-klein" type="submit" name="tage" value="1">+1 Tag<span class="unsichtbar"> verschieben: ${w.betreff}</span></button>
        <button class="knopf knopf-klein" type="submit" name="tage" value="7">+1 Woche<span class="unsichtbar"> verschieben: ${w.betreff}</span></button>
      </form>`;
  // Die role-Angaben erhalten die Tabellenstruktur für Vorleseprogramme, auch wenn die
  // Zeilen auf schmalen Bildschirmen per CSS untereinander als Karten stehen.
  return html`
<tr role="row"${klasse ? html` class="${klasse}"` : ''}>
  <td role="cell" class="spalte-termin">
    <span class="termin">${fmt.datum(w.faellig_am)}</span>
    <span class="frist">${erledigt ? `erledigt am ${fmt.zeitpunkt(w.erledigt_am)}` : frist.text}</span>
  </td>
  <td role="cell" class="spalte-betreff"><b>${w.betreff}</b>${w.notiz ? html` <span class="notiz">${w.notiz}</span>` : ''}</td>
  ${mitKunde ? html`<td role="cell" data-label="Kunde"><a href="/kunden/${w.kunde_id}">${w.firma}</a></td>` : ''}
  ${mitChance
    ? w.verkaufschance_id
      ? html`<td role="cell" data-label="Verkaufschance"><a href="/verkaufschancen/${w.verkaufschance_id}">${w.chance_titel}</a></td>`
      : html`<td role="cell" class="zelle-leer">${k.LEER}</td>`
    : ''}
  ${w.ansprechpartner_name
    ? html`<td role="cell" data-label="Ansprechpartner">${w.ansprechpartner_name}</td>`
    : html`<td role="cell" class="zelle-leer">${k.LEER}</td>`}
  <td role="cell" class="spalte-aktionen">
    <div class="zeilenaktionen">
      ${aktionen}
      <a class="knopf knopf-klein" href="${k.adresse(`/wiedervorlagen/${w.id}/bearbeiten`, { zurueck })}">Bearbeiten<span class="unsichtbar">: ${w.betreff}</span></a>
    </div>
  </td>
</tr>`;
}

/**
 * Tabelle mit Wiedervorlagen samt Aktionen (erledigen, verschieben, bearbeiten).
 * `zurueck` ist die Adresse, zu der nach einer Aktion zurückgeleitet wird.
 */
function tabelle(ctx, eintraege, { zurueck, mitKunde = true, mitChance = true, beschriftung = 'Wiedervorlagen' }) {
  return html`
<div class="tabellenrahmen">
<table class="tabelle tabelle-wiedervorlagen" role="table">
  <caption class="unsichtbar">${beschriftung}</caption>
  <thead role="rowgroup">
    <tr role="row">
      <th role="columnheader" scope="col">Fällig am</th>
      <th role="columnheader" scope="col">Betreff</th>
      ${mitKunde ? html`<th role="columnheader" scope="col">Kunde</th>` : ''}
      ${mitChance ? html`<th role="columnheader" scope="col">Verkaufschance</th>` : ''}
      <th role="columnheader" scope="col">Ansprechpartner</th>
      <th role="columnheader" scope="col"><span class="unsichtbar">Aktionen</span></th>
    </tr>
  </thead>
  <tbody role="rowgroup">
    ${eintraege.map((w) => zeile(ctx, w, { zurueck, mitKunde, mitChance }))}
  </tbody>
</table>
</div>`;
}

function listenSeite(ctx, { filter, ergebnis, zaehler }) {
  const parameter = { filter: filter === 'faellig' ? '' : filter };
  const zurueck = k.adresse('/wiedervorlagen', { ...parameter, seite: ergebnis.seite > 1 ? ergebnis.seite : '' });
  const inhalt = html`
${k.seitenkopf({
  titel: 'Wiedervorlagen',
  aktionen: html`<a class="knopf knopf-primaer" href="/wiedervorlagen/neu">Wiedervorlage anlegen</a>`,
})}
<nav class="filterreiter" aria-label="Wiedervorlagen filtern">
  ${FILTER.map(
    (eintrag) => html`<a href="${k.adresse('/wiedervorlagen', { filter: eintrag.id === 'faellig' ? '' : eintrag.id })}"${
      eintrag.id === filter ? html` aria-current="true"` : ''
    }>${eintrag.name} <span class="anzahl">${zaehler[eintrag.id]}</span></a>`,
  )}
</nav>
${filter === 'faellig' && zaehler.ueberfaellig > 0
  ? html`<p class="trefferzeile">${k.anzahl(zaehler.faellig, 'fällige Wiedervorlage', 'fällige Wiedervorlagen')}, davon ${zaehler.ueberfaellig} überfällig.</p>`
  : ''}
${ergebnis.gesamt === 0
  ? k.leerzustand(LEERTEXTE[filter])
  : html`${tabelle(ctx, ergebnis.eintraege, { zurueck })}
    ${k.seitenleiste({ seite: ergebnis.seite, seiten: ergebnis.seiten, pfad: '/wiedervorlagen', parameter })}`}`;
  return layout(ctx, { titel: 'Wiedervorlagen', bereich: 'wiedervorlagen', inhalt });
}

function formularSeite(ctx, { wiedervorlage = null, kunde, werte, fehler = {}, chancen, ansprechpartner, zurueck }) {
  const neu = wiedervorlage === null;
  const titel = neu ? 'Wiedervorlage anlegen' : 'Wiedervorlage bearbeiten';
  const abbrechen = zurueck || `/kunden/${kunde.id}#wiedervorlagen`;
  const inhalt = html`
${k.seitenkopf({
  pfad: [
    { name: 'Wiedervorlagen', pfad: '/wiedervorlagen' },
    { name: kunde.firma, pfad: `/kunden/${kunde.id}` },
  ],
  titel,
  aktionen: neu
    ? ''
    : html`<a class="knopf" href="${k.adresse(`/wiedervorlagen/${wiedervorlage.id}/loeschen`, { zurueck })}">Löschen</a>`,
})}
${k.formular({
  aktion: neu ? '/wiedervorlagen' : `/wiedervorlagen/${wiedervorlage.id}`,
  fehler,
  zurueck,
  abbrechen,
  inhalt: html`
  <input type="hidden" name="kunde_id" value="${kunde.id}">
  <div class="feld">
    <span class="feldname">Kunde</span>
    <p class="feldwert"><a href="/kunden/${kunde.id}">${kunde.firma}</a> (${kunde.kundennummer})</p>
  </div>
  ${k.feld({ name: 'betreff', bezeichnung: 'Betreff', wert: werte.betreff, pflicht: true, max: 200, fehler })}
  ${k.feld({ name: 'faellig_am', bezeichnung: 'Fällig am', typ: 'date', wert: werte.faellig_am, pflicht: true, breite: 'schmal', fehler })}
  ${k.auswahl({
    name: 'verkaufschance_id',
    bezeichnung: 'Verkaufschance',
    wert: werte.verkaufschance_id,
    fehler,
    optionenliste: [
      { wert: '', name: '– keine –' },
      ...chancen.map((chance) => ({ wert: chance.id, name: `${chance.titel} (${statusName(chance.status)})` })),
    ],
  })}
  ${k.auswahl({
    name: 'ansprechpartner_id',
    bezeichnung: 'Ansprechpartner',
    wert: werte.ansprechpartner_id,
    fehler,
    optionenliste: [
      { wert: '', name: '– keiner –' },
      ...ansprechpartner.map((person) => ({ wert: person.id, name: [person.vorname, person.nachname].filter(Boolean).join(' ') })),
    ],
  })}
  ${k.textfeld({ name: 'notiz', bezeichnung: 'Notiz', wert: werte.notiz, fehler })}`,
})}`;
  return layout(ctx, { titel, bereich: 'wiedervorlagen', inhalt });
}

function loeschSeite(ctx, { wiedervorlage, zurueck }) {
  const inhalt = html`
${k.seitenkopf({
  pfad: [
    { name: 'Wiedervorlagen', pfad: '/wiedervorlagen' },
    { name: wiedervorlage.firma, pfad: `/kunden/${wiedervorlage.kunde_id}` },
  ],
  titel: 'Wiedervorlage löschen',
})}
${k.loeschBestaetigung({
  frage: `Wiedervorlage „${wiedervorlage.betreff}“ (fällig am ${fmt.datum(wiedervorlage.faellig_am)}) wirklich löschen?`,
  aktion: `/wiedervorlagen/${wiedervorlage.id}/loeschen`,
  abbrechen: zurueck || `/kunden/${wiedervorlage.kunde_id}#wiedervorlagen`,
  zurueck,
})}`;
  return layout(ctx, { titel: 'Wiedervorlage löschen', bereich: 'wiedervorlagen', inhalt });
}

module.exports = { tabelle, listenSeite, formularSeite, loeschSeite };
