'use strict';

const { html } = require('../html');
const fmt = require('../format');
const k = require('./komponenten');
const { layout } = require('./layout');
const { KUNDENSTATUS, SORTIERUNGEN, kundenstatusName } = require('../domain/kunden');
const { vollerName } = require('../domain/ansprechpartner');
const wiedervorlagenViews = require('./wiedervorlagen');

function trefferText({ gesamt, q, status }) {
  if (q === '' && status === '') return k.anzahl(gesamt, 'Kunde', 'Kunden');
  const filter = [q !== '' ? `„${q}“` : '', status !== '' ? `Status ${kundenstatusName(status)}` : ''].filter(Boolean).join(', ');
  if (gesamt === 0) return `Kein Kunde gefunden für ${filter}.`;
  return `${k.anzahl(gesamt, 'Treffer', 'Treffer')} für ${filter}`;
}

function listenSeite(ctx, { ergebnis, q, status, sortierung }) {
  const parameter = { q, status, sortierung: sortierung === SORTIERUNGEN[0].id ? '' : sortierung };
  const gefiltert = q !== '' || status !== '';
  const inhalt = html`
${k.seitenkopf({
  titel: 'Kunden',
  aktionen: html`<a class="knopf knopf-primaer" href="/kunden/neu">Kunde anlegen</a>`,
})}
<form class="filterleiste" method="get" action="/kunden" role="search" aria-label="Kunden suchen und filtern">
  <div class="feld feld-breit">
    <label for="f-q">Suche</label>
    <input id="f-q" name="q" type="search" value="${q}" placeholder="Firma, Kundennummer, Ort, Ansprechpartner …" autocomplete="off">
  </div>
  <div class="feld">
    <label for="f-status">Status</label>
    <select id="f-status" name="status">
      <option value="">Alle</option>
      ${KUNDENSTATUS.map((eintrag) => html`<option value="${eintrag.id}"${eintrag.id === status ? html` selected` : ''}>${eintrag.name}</option>`)}
    </select>
  </div>
  <div class="feld">
    <label for="f-sortierung">Sortierung</label>
    <select id="f-sortierung" name="sortierung">
      ${SORTIERUNGEN.map((eintrag) => html`<option value="${eintrag.id}"${eintrag.id === sortierung ? html` selected` : ''}>${eintrag.name}</option>`)}
    </select>
  </div>
  <div class="knopfzeile">
    <button class="knopf knopf-dunkel" type="submit">Suchen</button>
    ${gefiltert ? html`<a class="knopf" href="/kunden">Zurücksetzen</a>` : ''}
  </div>
</form>
<p class="trefferzeile" role="status">${trefferText({ gesamt: ergebnis.gesamt, q, status })}</p>
${ergebnis.gesamt === 0
  ? gefiltert
    ? k.leerzustand('Tipp: Es genügt ein Teil des Namens, des Ortes oder der Kundennummer. Auch nach Ansprechpartnern lässt sich suchen.')
    : k.leerzustand(
        'Es sind noch keine Kunden erfasst.',
        html`<a class="knopf knopf-primaer" href="/kunden/neu">Ersten Kunden anlegen</a>`,
      )
  : html`
<div class="tabellenrahmen">
<table class="tabelle">
  <caption class="unsichtbar">Kunden</caption>
  <thead>
    <tr>
      <th scope="col">Kundennr.</th>
      <th scope="col">Firma</th>
      <th scope="col">Ort</th>
      <th scope="col">Branche</th>
      <th scope="col">Hauptkontakt</th>
      <th scope="col">Telefon</th>
      <th scope="col">Status</th>
      <th scope="col" class="zahl">Offene Chancen</th>
    </tr>
  </thead>
  <tbody>
    ${ergebnis.eintraege.map(
      (kunde) => html`
    <tr>
      <td class="nummer">${kunde.kundennummer}</td>
      <td><a href="/kunden/${kunde.id}"><b>${kunde.firma}</b></a></td>
      <td>${k.oderLeer([kunde.plz, kunde.ort].filter(Boolean).join(' '))}</td>
      <td>${k.oderLeer(kunde.branche)}</td>
      <td>${k.oderLeer(kunde.hauptkontakt)}</td>
      <td>${k.telefonLink(kunde.telefon)}</td>
      <td>${k.kundenstatusKennzeichen(kunde.status)}</td>
      <td class="zahl">${kunde.offene_chancen}</td>
    </tr>`,
    )}
  </tbody>
</table>
</div>
${k.seitenleiste({ seite: ergebnis.seite, seiten: ergebnis.seiten, pfad: '/kunden', parameter })}`}`;
  return layout(ctx, { titel: 'Kunden', bereich: 'kunden', inhalt });
}

function anschrift(kunde) {
  const zeilen = [kunde.strasse, [kunde.plz, kunde.ort].filter(Boolean).join(' '), kunde.land].filter(Boolean);
  if (zeilen.length === 0) return k.LEER;
  return zeilen.map((zeile, i) => html`${i > 0 ? html`<br>` : ''}${zeile}`);
}

function detailSeite(ctx, { kunde, ansprechpartner, chancen, wiedervorlagen }) {
  const basis = `/kunden/${kunde.id}`;
  const offeneWv = wiedervorlagen.filter((w) => w.erledigt_am === null);
  const erledigteWv = wiedervorlagen.filter((w) => w.erledigt_am !== null);
  const inhalt = html`
${k.seitenkopf({
  pfad: [{ name: 'Kunden', pfad: '/kunden' }, { name: kunde.kundennummer }],
  titel: kunde.firma,
  kennzeichen: k.kundenstatusKennzeichen(kunde.status),
  aktionen: html`
    <a class="knopf knopf-primaer" href="${basis}/bearbeiten">Bearbeiten</a>
    <a class="knopf" href="${basis}/loeschen">Löschen</a>`,
})}

${k.abschnitt({
  id: 'stammdaten',
  titel: 'Stammdaten',
  inhalt: html`
  <div class="zweispaltig">
    <dl class="daten">
      <div><dt>Kundennummer</dt><dd>${kunde.kundennummer}</dd></div>
      <div><dt>Anschrift</dt><dd>${anschrift(kunde)}</dd></div>
      <div><dt>Telefon</dt><dd>${k.telefonLink(kunde.telefon)}</dd></div>
      <div><dt>E-Mail</dt><dd>${k.mailLink(kunde.email)}</dd></div>
      <div><dt>Website</dt><dd>${k.webLink(kunde.website)}</dd></div>
      <div><dt>Branche</dt><dd>${k.oderLeer(kunde.branche)}</dd></div>
    </dl>
    <div>
      <h3>Notizen</h3>
      ${k.freitext(kunde.notizen)}
      <p class="klein">Angelegt am ${fmt.zeitpunkt(kunde.erstellt_am)} · zuletzt geändert am ${fmt.zeitpunkt(kunde.geaendert_am)}</p>
    </div>
  </div>`,
})}

${k.abschnitt({
  id: 'ansprechpartner',
  titel: `Ansprechpartner (${ansprechpartner.length})`,
  aktion: html`<a class="knopf knopf-klein" href="${basis}/ansprechpartner/neu">Ansprechpartner hinzufügen</a>`,
  inhalt:
    ansprechpartner.length === 0
      ? k.leerzustand('Zu diesem Kunden ist noch kein Ansprechpartner erfasst.')
      : html`
  <div class="tabellenrahmen">
  <table class="tabelle">
    <caption class="unsichtbar">Ansprechpartner von ${kunde.firma}</caption>
    <thead>
      <tr>
        <th scope="col">Name</th>
        <th scope="col">Funktion</th>
        <th scope="col">Telefon</th>
        <th scope="col">Mobil</th>
        <th scope="col">E-Mail</th>
        <th scope="col"><span class="unsichtbar">Aktionen</span></th>
      </tr>
    </thead>
    <tbody>
      ${ansprechpartner.map(
        (person) => html`
      <tr>
        <td><b>${vollerName(person, { mitAnrede: true })}</b>${person.ist_hauptkontakt ? html` <span class="kennz kennz-haupt">Hauptkontakt</span>` : ''}${
          person.notizen ? html` <span class="notiz">${person.notizen}</span>` : ''
        }</td>
        <td>${k.oderLeer(person.funktion)}</td>
        <td>${k.telefonLink(person.telefon)}</td>
        <td>${k.telefonLink(person.mobil)}</td>
        <td>${k.mailLink(person.email)}</td>
        <td class="spalte-aktionen">
          <div class="zeilenaktionen">
            <a class="knopf knopf-klein" href="/ansprechpartner/${person.id}/bearbeiten">Bearbeiten<span class="unsichtbar">: ${vollerName(person)}</span></a>
            <a class="knopf knopf-klein" href="/ansprechpartner/${person.id}/loeschen">Löschen<span class="unsichtbar">: ${vollerName(person)}</span></a>
          </div>
        </td>
      </tr>`,
      )}
    </tbody>
  </table>
  </div>`,
})}

${k.abschnitt({
  id: 'verkaufschancen',
  titel: `Verkaufschancen (${chancen.length})`,
  aktion: html`<a class="knopf knopf-klein" href="${k.adresse('/verkaufschancen/neu', { kunde: kunde.id })}">Verkaufschance anlegen</a>`,
  inhalt:
    chancen.length === 0
      ? k.leerzustand('Zu diesem Kunden gibt es noch keine Verkaufschance.')
      : html`
  <div class="tabellenrahmen">
  <table class="tabelle">
    <caption class="unsichtbar">Verkaufschancen von ${kunde.firma}</caption>
    <thead>
      <tr>
        <th scope="col">Titel</th>
        <th scope="col">Status</th>
        <th scope="col" class="zahl">Wert</th>
        <th scope="col">Erwarteter Abschluss</th>
        <th scope="col">Ansprechpartner</th>
      </tr>
    </thead>
    <tbody>
      ${chancen.map(
        (chance) => html`
      <tr>
        <td><a href="/verkaufschancen/${chance.id}"><b>${chance.titel}</b></a></td>
        <td>${k.statusKennzeichen(chance.status)}</td>
        <td class="zahl">${fmt.euro(chance.wert_cent)}</td>
        <td>${k.oderLeer(fmt.datum(chance.erwarteter_abschluss))}</td>
        <td>${k.oderLeer(chance.ansprechpartner_name)}</td>
      </tr>`,
      )}
    </tbody>
  </table>
  </div>`,
})}

${k.abschnitt({
  id: 'wiedervorlagen',
  titel: `Wiedervorlagen (${offeneWv.length} offen)`,
  aktion: html`<a class="knopf knopf-klein" href="${k.adresse('/wiedervorlagen/neu', { kunde: kunde.id, zurueck: `${basis}#wiedervorlagen` })}">Wiedervorlage anlegen</a>`,
  inhalt: html`
  ${offeneWv.length === 0
    ? k.leerzustand('Für diesen Kunden ist keine Wiedervorlage offen.')
    : wiedervorlagenViews.tabelle(ctx, offeneWv, {
        zurueck: `${basis}#wiedervorlagen`,
        mitKunde: false,
        beschriftung: `Offene Wiedervorlagen von ${kunde.firma}`,
      })}
  ${erledigteWv.length > 0
    ? html`
  <details class="aufklappbar">
    <summary>${k.anzahl(erledigteWv.length, 'erledigte Wiedervorlage', 'erledigte Wiedervorlagen')} anzeigen</summary>
    ${wiedervorlagenViews.tabelle(ctx, erledigteWv, {
      zurueck: `${basis}#wiedervorlagen`,
      mitKunde: false,
      beschriftung: `Erledigte Wiedervorlagen von ${kunde.firma}`,
    })}
  </details>`
    : ''}`,
})}`;
  return layout(ctx, { titel: kunde.firma, bereich: 'kunden', inhalt });
}

function formularSeite(ctx, { kunde = null, werte, fehler = {}, dubletten = [] }) {
  const neu = kunde === null;
  const titel = neu ? 'Kunde anlegen' : 'Kunde bearbeiten';
  const inhalt = html`
${k.seitenkopf({
  pfad: neu
    ? [{ name: 'Kunden', pfad: '/kunden' }]
    : [{ name: 'Kunden', pfad: '/kunden' }, { name: kunde.firma, pfad: `/kunden/${kunde.id}` }],
  titel,
})}
${dubletten.length > 0
  ? html`
<div class="meldung meldung-warnung" role="alert">
  <h2>Diesen Kunden gibt es möglicherweise schon</h2>
  <ul>
    ${dubletten.map(
      (vorhanden) => html`<li><a href="/kunden/${vorhanden.id}">${vorhanden.firma}</a> (${vorhanden.kundennummer}${vorhanden.ort ? `, ${vorhanden.ort}` : ''})</li>`,
    )}
  </ul>
  <p>Der Kunde wurde noch nicht angelegt. Ist es ein anderer Kunde gleichen Namens, bitte unten auf „Trotzdem anlegen“ klicken.</p>
</div>`
  : ''}
${k.formular({
  aktion: neu ? '/kunden' : `/kunden/${kunde.id}`,
  fehler,
  abbrechen: neu ? '/kunden' : `/kunden/${kunde.id}`,
  knopf: dubletten.length > 0 ? 'Trotzdem anlegen' : 'Speichern',
  inhalt: html`
  ${dubletten.length > 0 ? html`<input type="hidden" name="trotzdem" value="1">` : ''}
  ${k.feld({ name: 'firma', bezeichnung: 'Firma', wert: werte.firma, pflicht: true, max: 200, autocomplete: 'organization', fehler })}
  ${k.feldzeile(
    k.auswahl({
      name: 'status',
      bezeichnung: 'Status',
      wert: werte.status,
      fehler,
      optionenliste: KUNDENSTATUS.map((eintrag) => ({ wert: eintrag.id, name: eintrag.name })),
    }),
    k.feld({ name: 'branche', bezeichnung: 'Branche', wert: werte.branche, max: 100, breite: 'breit', fehler }),
  )}
  ${k.feld({ name: 'strasse', bezeichnung: 'Straße und Hausnummer', wert: werte.strasse, max: 200, fehler })}
  ${k.feldzeile(
    k.feld({ name: 'plz', bezeichnung: 'PLZ', wert: werte.plz, max: 10, breite: 'schmal', fehler }),
    k.feld({ name: 'ort', bezeichnung: 'Ort', wert: werte.ort, max: 100, breite: 'breit', fehler }),
  )}
  ${k.feld({ name: 'land', bezeichnung: 'Land', wert: werte.land, max: 100, fehler })}
  ${k.feldzeile(
    k.feld({ name: 'telefon', bezeichnung: 'Telefon', typ: 'tel', wert: werte.telefon, max: 40, fehler }),
    k.feld({ name: 'email', bezeichnung: 'E-Mail', typ: 'email', wert: werte.email, max: 200, fehler }),
  )}
  ${k.feld({ name: 'website', bezeichnung: 'Website', wert: werte.website, max: 300, inputmode: 'url', platzhalter: 'www.firma.de', fehler })}
  ${k.textfeld({ name: 'notizen', bezeichnung: 'Notizen', wert: werte.notizen, fehler })}`,
})}`;
  return layout(ctx, { titel, bereich: 'kunden', inhalt });
}

function loeschSeite(ctx, { kunde, abhaengige }) {
  const mit = [
    abhaengige.ansprechpartner > 0 ? k.anzahl(abhaengige.ansprechpartner, 'Ansprechpartner', 'Ansprechpartner') : '',
    abhaengige.verkaufschancen > 0 ? k.anzahl(abhaengige.verkaufschancen, 'Verkaufschance', 'Verkaufschancen') : '',
    abhaengige.wiedervorlagen > 0 ? k.anzahl(abhaengige.wiedervorlagen, 'Wiedervorlage', 'Wiedervorlagen') : '',
  ].filter(Boolean);
  const inhalt = html`
${k.seitenkopf({
  pfad: [{ name: 'Kunden', pfad: '/kunden' }, { name: kunde.firma, pfad: `/kunden/${kunde.id}` }],
  titel: 'Kunde löschen',
})}
${k.loeschBestaetigung({
  frage: `Kunde „${kunde.firma}“ (${kunde.kundennummer}) wirklich löschen?`,
  folgen:
    mit.length > 0
      ? html`<p>Mit dem Kunden werden auch gelöscht: <b>${mit.join(', ')}</b>.</p>`
      : html`<p>Zu diesem Kunden gibt es keine Ansprechpartner, Verkaufschancen oder Wiedervorlagen.</p>`,
  aktion: `/kunden/${kunde.id}/loeschen`,
  abbrechen: `/kunden/${kunde.id}`,
})}`;
  return layout(ctx, { titel: 'Kunde löschen', bereich: 'kunden', inhalt });
}

module.exports = { listenSeite, detailSeite, formularSeite, loeschSeite };
