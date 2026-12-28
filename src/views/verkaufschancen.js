'use strict';

const { html } = require('../html');
const fmt = require('../format');
const k = require('./komponenten');
const { layout } = require('./layout');
const { STATUS, statusName, istOffen, naechsteSchritte, regelschritt } = require('../domain/status');
const { KARTEN_JE_SPALTE } = require('../domain/verkaufschancen');
const wiedervorlagenViews = require('./wiedervorlagen');

const STATUSFILTER = [
  { wert: '', name: 'Alle' },
  { wert: 'offen', name: 'Alle offenen' },
  { wert: 'abgeschlossen', name: 'Alle abgeschlossenen' },
  ...STATUS.map((status) => ({ wert: status.id, name: status.name })),
];

function ansichtsreiter(aktiv) {
  const reiter = [
    { id: 'pipeline', name: 'Pipeline', pfad: '/verkaufschancen' },
    { id: 'liste', name: 'Liste', pfad: '/verkaufschancen?ansicht=liste' },
  ];
  return html`
<nav class="filterreiter" aria-label="Ansicht der Verkaufschancen">
  ${reiter.map((eintrag) => html`<a href="${eintrag.pfad}"${eintrag.id === aktiv ? html` aria-current="true"` : ''}>${eintrag.name}</a>`)}
</nav>`;
}

/**
 * Terminzeile einer Karte: bei offenen Chancen der erwartete Abschluss (mit Hinweis,
 * wenn er verstrichen ist), bei abgeschlossenen das Datum des Abschlusses.
 */
function abschlussTermin(ctx, chance) {
  if (!istOffen(chance.status)) {
    return chance.abgeschlossen_am
      ? html`<span class="karte-termin">Abgeschlossen am ${fmt.datum(fmt.heuteLokal(new Date(chance.abgeschlossen_am)))}</span>`
      : '';
  }
  if (!chance.erwarteter_abschluss) return '';
  const verstrichen = chance.erwarteter_abschluss < ctx.heute;
  return html`<span class="karte-termin${verstrichen ? ' termin-verstrichen' : ''}">Abschluss bis ${fmt.datum(chance.erwarteter_abschluss)}${
    verstrichen ? ' – Termin verstrichen' : ''
  }</span>`;
}

function karte(ctx, chance) {
  const schritt = regelschritt(chance.status);
  return html`
<li class="karte">
  <a class="karte-titel" href="/verkaufschancen/${chance.id}">${chance.titel}</a>
  <span class="karte-kunde">${chance.firma}</span>
  <span class="karte-wert">${fmt.euro(chance.wert_cent)}</span>
  ${abschlussTermin(ctx, chance)}
  ${schritt
    ? html`
  <form method="post" action="/verkaufschancen/${chance.id}/status">
    <input type="hidden" name="von" value="${chance.status}">
    <input type="hidden" name="nach" value="${schritt.nach}">
    <input type="hidden" name="zurueck" value="/verkaufschancen">
    <button class="knopf knopf-klein" type="submit"><span class="unsichtbar">${chance.titel}: weiter zu </span><span aria-hidden="true">→&nbsp;</span>${statusName(schritt.nach)}</button>
  </form>`
    : ''}
</li>`;
}

function pipelineSeite(ctx, { spalten }) {
  const gesamt = spalten.reduce((summe, spalte) => summe + spalte.anzahl, 0);
  const inhalt = html`
${k.seitenkopf({
  titel: 'Verkaufschancen',
  aktionen: html`<a class="knopf knopf-primaer" href="/verkaufschancen/neu">Verkaufschance anlegen</a>`,
})}
${ansichtsreiter('pipeline')}
${gesamt === 0
  ? k.leerzustand(
      'Es gibt noch keine Verkaufschancen. Jede Verkaufschance beginnt im Status „Neu“ und wird von dort Schritt für Schritt weitergeführt.',
      html`<a class="knopf knopf-primaer" href="/verkaufschancen/neu">Erste Verkaufschance anlegen</a>`,
    )
  : html`
<div class="pipeline">
  ${spalten.map(
    (spalte) => html`
  <section class="pipeline-spalte${spalte.offen ? '' : ' pipeline-abschluss'}" aria-labelledby="sp-${spalte.status}">
    <header class="pipeline-kopf">
      <h2 id="sp-${spalte.status}">${spalte.name} <span class="anzahl">${spalte.anzahl}</span></h2>
      <p class="pipeline-summe">${fmt.euroGerundet(spalte.summe_cent)}</p>
    </header>
    ${spalte.chancen.length === 0
      ? html`<p class="pipeline-leer">Keine Verkaufschancen</p>`
      : html`<ul class="karten">${spalte.chancen.map((chance) => karte(ctx, chance))}</ul>`}
    ${spalte.anzahl > spalte.chancen.length
      ? html`<p class="pipeline-rest"><a href="${k.adresse('/verkaufschancen', { ansicht: 'liste', status: spalte.status })}">Alle ${spalte.anzahl} anzeigen</a></p>`
      : ''}
  </section>`,
  )}
</div>
<p class="klein">Abgeschlossene Verkaufschancen: jeweils die letzten fünf. Offene Spalten zeigen bis zu ${KARTEN_JE_SPALTE} Karten; alles Weitere steht in der Liste.</p>`}`;
  return layout(ctx, { titel: 'Verkaufschancen', bereich: 'verkaufschancen', inhalt });
}

function listenSeite(ctx, { ergebnis, q, status }) {
  const gefiltert = q !== '' || status !== '';
  const parameter = { ansicht: 'liste', q, status };
  const inhalt = html`
${k.seitenkopf({
  titel: 'Verkaufschancen',
  aktionen: html`<a class="knopf knopf-primaer" href="/verkaufschancen/neu">Verkaufschance anlegen</a>`,
})}
${ansichtsreiter('liste')}
<form class="filterleiste" method="get" action="/verkaufschancen" role="search" aria-label="Verkaufschancen suchen und filtern">
  <input type="hidden" name="ansicht" value="liste">
  <div class="feld feld-breit">
    <label for="f-q">Suche</label>
    <input id="f-q" name="q" type="search" value="${q}" placeholder="Titel, Kunde, Kundennummer …" autocomplete="off">
  </div>
  <div class="feld">
    <label for="f-status">Status</label>
    <select id="f-status" name="status">
      ${STATUSFILTER.map((eintrag) => html`<option value="${eintrag.wert}"${eintrag.wert === status ? html` selected` : ''}>${eintrag.name}</option>`)}
    </select>
  </div>
  <div class="knopfzeile">
    <button class="knopf knopf-dunkel" type="submit">Suchen</button>
    ${gefiltert ? html`<a class="knopf" href="/verkaufschancen?ansicht=liste">Zurücksetzen</a>` : ''}
  </div>
</form>
<p class="trefferzeile" role="status">${k.anzahl(ergebnis.gesamt, 'Verkaufschance', 'Verkaufschancen')}${
    ergebnis.gesamt > 0 ? ` · Gesamtwert ${fmt.euro(ergebnis.summe_cent)}` : ''
  }</p>
${ergebnis.gesamt === 0
  ? k.leerzustand(gefiltert ? 'Zu dieser Auswahl gibt es keine Verkaufschancen.' : 'Es gibt noch keine Verkaufschancen.')
  : html`
<div class="tabellenrahmen">
<table class="tabelle">
  <caption class="unsichtbar">Verkaufschancen</caption>
  <thead>
    <tr>
      <th scope="col">Titel</th>
      <th scope="col">Kunde</th>
      <th scope="col">Status</th>
      <th scope="col" class="zahl">Wert</th>
      <th scope="col">Erwarteter Abschluss</th>
      <th scope="col">Ansprechpartner</th>
    </tr>
  </thead>
  <tbody>
    ${ergebnis.eintraege.map(
      (chance) => html`
    <tr>
      <td><a href="/verkaufschancen/${chance.id}"><b>${chance.titel}</b></a></td>
      <td><a href="/kunden/${chance.kunde_id}">${chance.firma}</a></td>
      <td>${k.statusKennzeichen(chance.status)}</td>
      <td class="zahl">${fmt.euro(chance.wert_cent)}</td>
      <td>${k.oderLeer(fmt.datum(chance.erwarteter_abschluss))}</td>
      <td>${k.oderLeer(chance.ansprechpartner_name)}</td>
    </tr>`,
    )}
  </tbody>
</table>
</div>
${k.seitenleiste({ seite: ergebnis.seite, seiten: ergebnis.seiten, pfad: '/verkaufschancen', parameter })}`}`;
  return layout(ctx, { titel: 'Verkaufschancen', bereich: 'verkaufschancen', inhalt });
}

function statusFormular(chance, { fehler = {}, kommentar = '' }) {
  const schritte = naechsteSchritte(chance.status);
  const regel = regelschritt(chance.status);
  const beschreibung = STATUS.find((status) => status.id === chance.status)?.beschreibung ?? '';
  const knopfklasse = (schritt) =>
    schritt.nach === regel?.nach ? 'knopf knopf-primaer' : schritt.art === 'gewonnen' ? 'knopf knopf-dunkel' : 'knopf';
  return html`
<p>Aktueller Status: <b>${statusName(chance.status)}</b> – ${beschreibung}</p>
${k.fehlerUebersicht(fehler)}
<form method="post" action="/verkaufschancen/${chance.id}/status" class="formular" novalidate>
  <input type="hidden" name="von" value="${chance.status}">
  ${k.textfeld({
    name: 'kommentar',
    bezeichnung: 'Kommentar zum Statuswechsel',
    wert: kommentar,
    max: 1000,
    zeilen: 2,
    fehler,
    hinweis: schritte.some((schritt) => schritt.nach === 'verloren')
      ? 'Freiwillig – außer beim Abschluss als verloren: Dann bitte hier den Verlustgrund angeben.'
      : 'Freiwillig. Der Kommentar erscheint im Verlauf.',
  })}
  <div class="knopfzeile">
    ${schritte.map(
      (schritt) => html`<button class="${knopfklasse(schritt)}" type="submit" name="nach" value="${schritt.nach}">${schritt.text}</button>`,
    )}
  </div>
</form>`;
}

function detailSeite(ctx, { chance, verlauf, wiedervorlagen, fehler = {}, kommentar = '' }) {
  const basis = `/verkaufschancen/${chance.id}`;
  const inhalt = html`
${k.seitenkopf({
  pfad: [
    { name: 'Verkaufschancen', pfad: '/verkaufschancen' },
    { name: chance.firma, pfad: `/kunden/${chance.kunde_id}` },
  ],
  titel: chance.titel,
  kennzeichen: k.statusKennzeichen(chance.status),
  aktionen: html`
    <a class="knopf knopf-primaer" href="${basis}/bearbeiten">Bearbeiten</a>
    <a class="knopf" href="${basis}/loeschen">Löschen</a>`,
})}
${k.statusLeiste(chance.status)}

${k.abschnitt({ id: 'status', titel: 'Status ändern', inhalt: statusFormular(chance, { fehler, kommentar }) })}

${k.abschnitt({
  id: 'angaben',
  titel: 'Angaben',
  inhalt: html`
  <div class="zweispaltig">
    <dl class="daten">
      <div><dt>Kunde</dt><dd><a href="/kunden/${chance.kunde_id}">${chance.firma}</a> (${chance.kundennummer})</dd></div>
      <div><dt>Ansprechpartner</dt><dd>${k.oderLeer(chance.ansprechpartner_name)}</dd></div>
      <div><dt>Wert</dt><dd>${fmt.euro(chance.wert_cent)}</dd></div>
      <div><dt>Erwarteter Abschluss</dt><dd>${k.oderLeer(fmt.datum(chance.erwarteter_abschluss))}</dd></div>
      ${chance.abgeschlossen_am ? html`<div><dt>Abgeschlossen am</dt><dd>${fmt.zeitpunkt(chance.abgeschlossen_am)}</dd></div>` : ''}
      ${chance.status === 'verloren' ? html`<div><dt>Verlustgrund</dt><dd>${k.oderLeer(chance.verlustgrund)}</dd></div>` : ''}
    </dl>
    <div>
      <h3>Beschreibung</h3>
      ${k.freitext(chance.beschreibung)}
      <p class="klein">Angelegt am ${fmt.zeitpunkt(chance.erstellt_am)} · zuletzt geändert am ${fmt.zeitpunkt(chance.geaendert_am)}</p>
    </div>
  </div>`,
})}

${k.abschnitt({
  id: 'wiedervorlagen',
  titel: `Wiedervorlagen (${wiedervorlagen.filter((w) => w.erledigt_am === null).length} offen)`,
  aktion: html`<a class="knopf knopf-klein" href="${k.adresse('/wiedervorlagen/neu', {
    kunde: chance.kunde_id,
    chance: chance.id,
    zurueck: `${basis}#wiedervorlagen`,
  })}">Wiedervorlage anlegen</a>`,
  inhalt:
    wiedervorlagen.length === 0
      ? k.leerzustand('Zu dieser Verkaufschance gibt es keine Wiedervorlage.')
      : wiedervorlagenViews.tabelle(ctx, wiedervorlagen, {
          zurueck: `${basis}#wiedervorlagen`,
          mitKunde: false,
          mitChance: false,
          beschriftung: `Wiedervorlagen zur Verkaufschance ${chance.titel}`,
        }),
})}

${k.abschnitt({
  id: 'verlauf',
  titel: 'Verlauf',
  inhalt: html`
  <div class="tabellenrahmen">
  <table class="tabelle">
    <caption class="unsichtbar">Statusverlauf, neueste Einträge zuerst</caption>
    <thead>
      <tr>
        <th scope="col">Zeitpunkt</th>
        <th scope="col">Statuswechsel</th>
        <th scope="col">Kommentar</th>
      </tr>
    </thead>
    <tbody>
      ${verlauf.map(
        (eintrag) => html`
      <tr>
        <td class="nummer">${fmt.zeitpunkt(eintrag.zeitpunkt)}</td>
        <td>${eintrag.von_status ? html`${statusName(eintrag.von_status)} <span aria-hidden="true">→</span><span class="unsichtbar">nach</span> ` : ''}<b>${statusName(eintrag.nach_status)}</b></td>
        <td>${k.oderLeer(eintrag.kommentar)}</td>
      </tr>`,
      )}
    </tbody>
  </table>
  </div>`,
})}`;
  return layout(ctx, { titel: chance.titel, bereich: 'verkaufschancen', inhalt });
}

function formularSeite(ctx, { chance = null, kunde, werte, fehler = {}, ansprechpartner }) {
  const neu = chance === null;
  const titel = neu ? 'Verkaufschance anlegen' : 'Verkaufschance bearbeiten';
  const inhalt = html`
${k.seitenkopf({
  pfad: neu
    ? [{ name: 'Verkaufschancen', pfad: '/verkaufschancen' }, { name: kunde.firma, pfad: `/kunden/${kunde.id}` }]
    : [
        { name: 'Verkaufschancen', pfad: '/verkaufschancen' },
        { name: kunde.firma, pfad: `/kunden/${kunde.id}` },
        { name: chance.titel, pfad: `/verkaufschancen/${chance.id}` },
      ],
  titel,
})}
${k.formular({
  aktion: neu ? '/verkaufschancen' : `/verkaufschancen/${chance.id}`,
  fehler,
  abbrechen: neu ? `/kunden/${kunde.id}#verkaufschancen` : `/verkaufschancen/${chance.id}`,
  inhalt: html`
  <input type="hidden" name="kunde_id" value="${kunde.id}">
  <div class="feld">
    <span class="feldname">Kunde</span>
    <p class="feldwert"><a href="/kunden/${kunde.id}">${kunde.firma}</a> (${kunde.kundennummer})</p>
  </div>
  ${k.feld({ name: 'titel', bezeichnung: 'Titel', wert: werte.titel, pflicht: true, max: 200, platzhalter: 'z. B. Rahmenvertrag Stahlblech 2027', fehler })}
  ${k.feldzeile(
    k.feld({
      name: 'wert',
      bezeichnung: 'Wert in Euro',
      wert: werte.wert,
      max: 20,
      inputmode: 'decimal',
      platzhalter: '12.500,00',
      hinweis: 'Punkt für Tausender, Komma für Cent.',
      fehler,
    }),
    k.feld({ name: 'erwarteter_abschluss', bezeichnung: 'Erwarteter Abschluss', typ: 'date', wert: werte.erwarteter_abschluss, fehler }),
  )}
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
  ${k.textfeld({ name: 'beschreibung', bezeichnung: 'Beschreibung', wert: werte.beschreibung, fehler })}
  ${neu ? html`<p class="hinweis">Die Verkaufschance beginnt im Status „Neu“. Der Status wird anschließend auf der Detailseite weitergeführt.</p>` : ''}`,
})}`;
  return layout(ctx, { titel, bereich: 'verkaufschancen', inhalt });
}

function loeschSeite(ctx, { chance, anzahlWiedervorlagen }) {
  const inhalt = html`
${k.seitenkopf({
  pfad: [
    { name: 'Verkaufschancen', pfad: '/verkaufschancen' },
    { name: chance.firma, pfad: `/kunden/${chance.kunde_id}` },
    { name: chance.titel, pfad: `/verkaufschancen/${chance.id}` },
  ],
  titel: 'Verkaufschance löschen',
})}
${k.loeschBestaetigung({
  frage: `Verkaufschance „${chance.titel}“ (${chance.firma}, ${fmt.euro(chance.wert_cent)}) wirklich löschen?`,
  folgen: html`<p>Der Statusverlauf wird mit gelöscht.${
    anzahlWiedervorlagen === 1
      ? ' 1 Wiedervorlage bleibt beim Kunden erhalten, verliert aber den Bezug zu dieser Verkaufschance.'
      : anzahlWiedervorlagen > 1
        ? ` ${anzahlWiedervorlagen} Wiedervorlagen bleiben beim Kunden erhalten, verlieren aber den Bezug zu dieser Verkaufschance.`
        : ''
  }</p>`,
  aktion: `/verkaufschancen/${chance.id}/loeschen`,
  abbrechen: `/verkaufschancen/${chance.id}`,
})}`;
  return layout(ctx, { titel: 'Verkaufschance löschen', bereich: 'verkaufschancen', inhalt });
}

module.exports = { pipelineSeite, listenSeite, detailSeite, formularSeite, loeschSeite };
