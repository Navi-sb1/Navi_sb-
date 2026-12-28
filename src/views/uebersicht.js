'use strict';

const { html } = require('../html');
const fmt = require('../format');
const k = require('./komponenten');
const { layout } = require('./layout');
const wiedervorlagenViews = require('./wiedervorlagen');

/** So viele fällige Wiedervorlagen zeigt die Übersicht; der Rest steht unter „Wiedervorlagen“. */
const FAELLIGE_AUF_UEBERSICHT = 10;
const KOMMENDE_AUF_UEBERSICHT = 5;

function kennzahl({ bezeichnung, wert, zusatz, pfad, hervorgehoben = false }) {
  return html`
<a class="kennzahl${hervorgehoben ? ' kennzahl-hervorgehoben' : ''}" href="${pfad}">
  <span class="kennzahl-name">${bezeichnung}</span>
  <span class="kennzahl-wert">${wert}</span>
  <span class="kennzahl-zusatz">${zusatz}</span>
</a>`;
}

/**
 * Pipeline als Tabelle mit Balken je Status. Die Balken zeigen den Wert im
 * Verhältnis zum größten Status; die genauen Zahlen stehen daneben in der Zeile.
 */
function pipelineTabelle(summen) {
  const groesste = Math.max(1, ...summen.map((zeile) => zeile.summe_cent));
  const gesamt = summen.filter((zeile) => zeile.offen).reduce(
    (summe, zeile) => ({ anzahl: summe.anzahl + zeile.anzahl, summe_cent: summe.summe_cent + zeile.summe_cent }),
    { anzahl: 0, summe_cent: 0 },
  );
  return html`
<div class="tabellenrahmen">
<table class="tabelle tabelle-pipeline">
  <caption class="unsichtbar">Verkaufschancen je Status: Anzahl und Wert</caption>
  <thead>
    <tr>
      <th scope="col">Status</th>
      <th scope="col" class="zahl">Anzahl</th>
      <th scope="col" class="zahl">Wert</th>
      <th scope="col" class="spalte-balken"><span class="unsichtbar">Wert im Vergleich</span></th>
    </tr>
  </thead>
  <tbody>
    ${summen.map((zeile) => {
      // Mindestens ein Strich, sobald überhaupt ein Wert da ist – sonst sähe ein kleiner Betrag wie „nichts“ aus.
      const breite = zeile.summe_cent === 0 ? 0 : Math.max(0.6, Math.round((zeile.summe_cent / groesste) * 1000) / 10);
      return html`
    <tr${zeile.offen ? '' : html` class="zeile-abschluss"`}>
      <th scope="row"><a href="${k.adresse('/verkaufschancen', { ansicht: 'liste', status: zeile.status })}">${zeile.name}</a></th>
      <td class="zahl">${zeile.anzahl}</td>
      <td class="zahl">${fmt.euroGerundet(zeile.summe_cent)}</td>
      <td class="spalte-balken">
        <svg class="balken" viewBox="0 0 100 12" preserveAspectRatio="none" role="img" aria-label="${zeile.name}: ${fmt.euroGerundet(zeile.summe_cent)}">
          <title>${zeile.name}: ${k.anzahl(zeile.anzahl, 'Verkaufschance', 'Verkaufschancen')}, ${fmt.euroGerundet(zeile.summe_cent)}</title>
          <rect class="balken-wert" x="0" y="0" width="${breite}" height="12"></rect>
        </svg>
      </td>
    </tr>`;
    })}
  </tbody>
  <tfoot>
    <tr>
      <th scope="row">Offen gesamt</th>
      <td class="zahl">${gesamt.anzahl}</td>
      <td class="zahl">${fmt.euroGerundet(gesamt.summe_cent)}</td>
      <td class="spalte-balken"></td>
    </tr>
  </tfoot>
</table>
</div>`;
}

function seite(ctx, { kennzahlen, faellige, kommende, summen, zuletzt }) {
  const wv = kennzahlen.wiedervorlagen;
  if (kennzahlen.kunden.gesamt === 0) {
    const inhalt = html`
${k.seitenkopf({ ueberzeile: fmt.langesDatum(ctx.heute), titel: 'Übersicht' })}
<div class="leerzustand leerzustand-gross">
  <h2>Willkommen im CRM</h2>
  <p>Noch sind keine Kunden erfasst. Mit dem ersten Kunden geht es los – Ansprechpartner, Verkaufschancen und Wiedervorlagen werden anschließend beim Kunden angelegt.</p>
  <a class="knopf knopf-primaer" href="/kunden/neu">Ersten Kunden anlegen</a>
  <p class="klein">Zum Ausprobieren lassen sich Beispieldaten laden: Programm beenden, <code>npm run demo</code> ausführen und neu starten.</p>
</div>`;
    return layout(ctx, { titel: 'Übersicht', bereich: 'uebersicht', inhalt });
  }

  const inhalt = html`
${k.seitenkopf({
  ueberzeile: fmt.langesDatum(ctx.heute),
  titel: 'Übersicht',
  aktionen: html`
    <a class="knopf knopf-primaer" href="/kunden/neu">Kunde anlegen</a>
    <a class="knopf" href="/wiedervorlagen/neu">Wiedervorlage anlegen</a>`,
})}

<div class="kennzahlen">
  ${kennzahl({
    bezeichnung: 'Fällige Wiedervorlagen',
    wert: wv.faellig,
    zusatz: wv.faellig === 0 ? 'nichts offen für heute' : `${wv.ueberfaellig} überfällig · ${wv.heute} heute`,
    pfad: '/wiedervorlagen',
    hervorgehoben: wv.faellig > 0,
  })}
  ${kennzahl({
    bezeichnung: 'Offene Verkaufschancen',
    wert: kennzahlen.offen.anzahl,
    zusatz: `Wert ${fmt.euroGerundet(kennzahlen.offen.summe_cent)}`,
    pfad: '/verkaufschancen',
  })}
  ${kennzahl({
    bezeichnung: `Gewonnen ${kennzahlen.jahr}`,
    wert: fmt.euroGerundet(kennzahlen.gewonnen.summe_cent),
    zusatz: k.anzahl(kennzahlen.gewonnen.anzahl, 'Auftrag', 'Aufträge'),
    pfad: '/verkaufschancen?ansicht=liste&status=gewonnen',
  })}
  ${kennzahl({
    bezeichnung: 'Kunden',
    wert: kennzahlen.kunden.gesamt,
    zusatz: `${kennzahlen.kunden.aktiv} aktiv · ${k.anzahl(kennzahlen.kunden.interessenten, 'Interessent', 'Interessenten')}`,
    pfad: '/kunden',
  })}
</div>

${k.abschnitt({
  id: 'faellig',
  titel: `Fällige Wiedervorlagen (${wv.faellig})`,
  aktion: wv.faellig > faellige.length ? html`<a class="knopf knopf-klein" href="/wiedervorlagen">Alle ${wv.faellig} anzeigen</a>` : '',
  inhalt:
    faellige.length === 0
      ? k.leerzustand('Heute ist nichts fällig und nichts überfällig.')
      : wiedervorlagenViews.tabelle(ctx, faellige, { zurueck: '/#faellig', beschriftung: 'Fällige Wiedervorlagen' }),
})}

<div class="zweispaltig zweispaltig-abschnitte">
${k.abschnitt({
  id: 'pipeline',
  titel: 'Verkaufschancen je Status',
  aktion: html`<a class="knopf knopf-klein" href="/verkaufschancen">Zur Pipeline</a>`,
  inhalt: pipelineTabelle(summen),
})}

${k.abschnitt({
  id: 'kommend',
  titel: `Nächste 7 Tage (${wv.bald})`,
  aktion: wv.bald > kommende.length ? html`<a class="knopf knopf-klein" href="/wiedervorlagen?filter=bald">Alle ${wv.bald} anzeigen</a>` : '',
  inhalt:
    kommende.length === 0
      ? k.leerzustand('In den nächsten 7 Tagen wird nichts fällig.')
      : html`
  <ul class="terminliste">
    ${kommende.map(
      (w) => html`
    <li>
      <span class="termin">${fmt.datum(w.faellig_am)}</span>
      <span class="terminliste-text"><a href="${k.adresse(`/wiedervorlagen/${w.id}/bearbeiten`, { zurueck: '/#kommend' })}"><b>${w.betreff}</b></a>
      <span class="notiz">${w.firma} · ${fmt.faelligkeit(ctx.heute, w.faellig_am).text}</span></span>
    </li>`,
    )}
  </ul>`,
})}
</div>

${k.abschnitt({
  id: 'zuletzt',
  titel: 'Zuletzt geänderte Kunden',
  aktion: html`<a class="knopf knopf-klein" href="/kunden?sortierung=geaendert">Alle Kunden</a>`,
  inhalt: html`
  <div class="tabellenrahmen">
  <table class="tabelle">
    <caption class="unsichtbar">Zuletzt geänderte Kunden</caption>
    <thead>
      <tr>
        <th scope="col">Kundennr.</th>
        <th scope="col">Firma</th>
        <th scope="col">Ort</th>
        <th scope="col">Status</th>
        <th scope="col">Geändert am</th>
      </tr>
    </thead>
    <tbody>
      ${zuletzt.map(
        (kunde) => html`
      <tr>
        <td class="nummer">${kunde.kundennummer}</td>
        <td><a href="/kunden/${kunde.id}"><b>${kunde.firma}</b></a></td>
        <td>${k.oderLeer(kunde.ort)}</td>
        <td>${k.kundenstatusKennzeichen(kunde.status)}</td>
        <td class="nummer">${fmt.zeitpunkt(kunde.geaendert_am)}</td>
      </tr>`,
      )}
    </tbody>
  </table>
  </div>`,
})}`;
  return layout(ctx, { titel: 'Übersicht', bereich: 'uebersicht', inhalt });
}

module.exports = { seite, FAELLIGE_AUF_UEBERSICHT, KOMMENDE_AUF_UEBERSICHT };
