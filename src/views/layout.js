'use strict';

const { html } = require('../html');
const fmt = require('../format');
const wiedervorlagen = require('../domain/wiedervorlagen');

const BEREICHE = [
  { id: 'uebersicht', name: 'Übersicht', pfad: '/' },
  { id: 'kunden', name: 'Kunden', pfad: '/kunden' },
  { id: 'ansprechpartner', name: 'Ansprechpartner', pfad: '/ansprechpartner' },
  { id: 'verkaufschancen', name: 'Verkaufschancen', pfad: '/verkaufschancen' },
  { id: 'wiedervorlagen', name: 'Wiedervorlagen', pfad: '/wiedervorlagen' },
];

/** Rückmeldungen nach einer Aktion. In der Adresse steht nur der Schlüssel (?ok=…), nie der Text. */
const MELDUNGEN = {
  'kunde-angelegt': 'Der Kunde wurde angelegt.',
  'kunde-gespeichert': 'Die Änderungen am Kunden wurden gespeichert.',
  'kunde-geloescht': 'Der Kunde wurde gelöscht.',
  'ansprechpartner-angelegt': 'Der Ansprechpartner wurde angelegt.',
  'ansprechpartner-gespeichert': 'Die Änderungen am Ansprechpartner wurden gespeichert.',
  'ansprechpartner-geloescht': 'Der Ansprechpartner wurde gelöscht.',
  'chance-angelegt': 'Die Verkaufschance wurde angelegt. Sie beginnt im Status „Neu“.',
  'chance-gespeichert': 'Die Änderungen an der Verkaufschance wurden gespeichert.',
  'chance-geloescht': 'Die Verkaufschance wurde gelöscht.',
  'status-geaendert': 'Der Status der Verkaufschance wurde geändert.',
  'wv-angelegt': 'Die Wiedervorlage wurde angelegt.',
  'wv-gespeichert': 'Die Änderungen an der Wiedervorlage wurden gespeichert.',
  'wv-erledigt': 'Die Wiedervorlage wurde als erledigt markiert.',
  'wv-geoeffnet': 'Die Wiedervorlage ist wieder offen.',
  'wv-verschoben': 'Die Wiedervorlage wurde verschoben.',
  'wv-geloescht': 'Die Wiedervorlage wurde gelöscht.',
};

/**
 * Seitenrahmen im Simplex Corporate Design: rotes Band, Logo, Bereichsreiter.
 * ctx: Anfragekontext (db, heute, query, konfiguration, statisch)
 */
function layout(ctx, { titel, bereich = '', inhalt }) {
  const faellig = wiedervorlagen.zaehler(ctx.db, ctx.heute).faellig;
  const schluessel = ctx.query.get('ok') ?? '';
  const meldung = Object.hasOwn(MELDUNGEN, schluessel) ? MELDUNGEN[schluessel] : undefined;
  const firma = ctx.konfiguration.firmenname;
  return html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${titel} · CRM ${firma}</title>
<link rel="stylesheet" href="${ctx.statisch('/css/crm.css')}">
<link rel="icon" type="image/svg+xml" href="${ctx.statisch('/img/favicon.svg')}">
</head>
<body>
<a class="sprunglink" href="#inhalt">Zum Inhalt springen</a>
<div class="band" aria-hidden="true"></div>
<header class="kopf">
  <div class="breite kopf-zeile">
    <a class="kopf-logo" href="/"><img src="${ctx.statisch('/img/smx_logo_2018_srgb_black.svg')}" alt="Simplex – zur Übersicht" width="128" height="20"></a>
    <p class="kopf-titel"><b>CRM</b> ${firma}</p>
    <form class="kopf-suche" action="/kunden" method="get" role="search">
      <label class="unsichtbar" for="kopf-q">Kunden suchen</label>
      <input id="kopf-q" name="q" type="search" placeholder="Kunde, Ort, Ansprechpartner …" autocomplete="off">
      <button class="knopf knopf-dunkel" type="submit">Suchen</button>
    </form>
  </div>
  <nav class="breite reiter" aria-label="Bereiche">
    ${BEREICHE.map(
      (eintrag) => html`<a href="${eintrag.pfad}"${eintrag.id === bereich ? html` aria-current="page"` : ''}>${eintrag.name}${
        eintrag.id === 'wiedervorlagen' && faellig > 0
          ? html` <span class="zaehler">${faellig}<span class="unsichtbar"> fällig</span></span>`
          : ''
      }</a>`,
    )}
  </nav>
</header>
<main id="inhalt" class="breite" tabindex="-1">
${meldung ? html`<p class="meldung meldung-ok" role="status">${meldung}</p>` : ''}
${inhalt}
</main>
<footer class="breite fuss">
  <span>CRM ${firma}</span>
  <span>Stand: ${fmt.datum(ctx.heute)}</span>
</footer>
<script src="${ctx.statisch('/js/crm.js')}" defer></script>
</body>
</html>
`;
}

module.exports = { layout, MELDUNGEN };
