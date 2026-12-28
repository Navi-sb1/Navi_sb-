'use strict';

/** Testbericht als eigenständige HTML-Seite im Corporate Design. */

const fs = require('node:fs');
const path = require('node:path');
const { html, SicheresHtml } = require('../../src/html');

const WURZEL = path.join(__dirname, '..', '..');
const STIL = new SicheresHtml(fs.readFileSync(path.join(__dirname, 'stil.css'), 'utf8'));
// Das Logo wird unverändert eingebettet, damit die Seite ohne weitere Dateien auskommt.
const LOGO = `data:image/svg+xml;base64,${fs.readFileSync(path.join(WURZEL, 'public', 'img', 'smx_logo_2018_srgb_black.svg')).toString('base64')}`;

const ERGEBNISKLASSE = { ok: 'ergebnis', fehler: 'ergebnis ergebnis-fehler', offen: 'ergebnis ergebnis-offen' };

const ergebnis = ({ art, text }) => html`<span class="${ERGEBNISKLASSE[art]}">${text}</span>`;
const bestanden = (ok) => ergebnis(ok ? { art: 'ok', text: 'bestanden' } : { art: 'fehler', text: 'fehlgeschlagen' });

/**
 * Tabelle. Auf schmalen Bildschirmen stehen die Zellen einer Zeile untereinander;
 * Spalten mit „label: true“ bekommen dort ihre Spaltenüberschrift vorangestellt.
 *
 * @param spalten  Überschriften: 'Name' oder { name, klasse, label }
 * @param zeilen   je Zeile eine Liste von Zellinhalten
 */
function tabelle(spalten, zeilen) {
  const koepfe = spalten.map((spalte) => (typeof spalte === 'string' ? { name: spalte } : spalte));
  return html`
<div class="tabellenrahmen">
<table class="tabelle">
  <thead><tr>${koepfe.map((kopf) => html`<th scope="col"${kopf.klasse === 'zahl' ? html` class="zahl"` : ''}>${kopf.name}</th>`)}</tr></thead>
  <tbody>
    ${zeilen.map(
      (zeile) => html`<tr>${zeile.map(
        (inhalt, i) =>
          html`<td${koepfe[i].klasse ? html` class="${koepfe[i].klasse}"` : ''}${koepfe[i].label ? html` data-label="${koepfe[i].name}"` : ''}>${inhalt}</td>`,
      )}</tr>
    `,
    )}
  </tbody>
</table>
</div>`;
}

function kennzahlen(modell) {
  return html`
<div class="kennzahlen">
  ${modell.kennzahlen.map(
    (zahl) => html`
  <div class="kennzahl${zahl.hervorgehoben ? ' kennzahl-hervorgehoben' : ''}">
    <span class="kennzahl-name">${zahl.name}</span>
    <span class="kennzahl-wert">${zahl.wert}</span>
    <span class="kennzahl-zusatz">${zahl.zusatz}</span>
  </div>`,
  )}
</div>`;
}

function zielerreichung(modell) {
  const zeile = (eintrag) => [html`<b>${eintrag.ziel}</b>`, eintrag.nachweis, ergebnis(eintrag.ergebnis)];
  return html`
<h2 id="ziele">1 Zielerreichung</h2>
${tabelle(['Ziel aus dem Auftrag', 'Nachweis', 'Ergebnis'], modell.ziele.map(zeile))}
<h3>Zusätzlich geprüft</h3>
${tabelle(['Thema', 'Nachweis', 'Ergebnis'], modell.ergaenzend.map(zeile))}`;
}

function vorgehen(modell) {
  return html`
<h2 id="vorgehen">2 Vorgehen</h2>
${modell.vorgehen.absaetze.map((absatz) => html`<p class="text">${absatz}</p>`)}
<ol class="liste">
  ${modell.vorgehen.ebenen.map((ebene) => html`<li><b>${ebene.name}</b> (<code>${ebene.ort}</code>): ${ebene.text}</li>`)}
</ol>
${modell.vorgehen.danach.map((absatz) => html`<p class="text">${absatz}</p>`)}
${tabelle(
  ['Umgebung des Testlaufs', { name: 'Angabe' }],
  modell.umgebung.map(([name, wert]) => [html`<b>${name}</b>`, wert]),
)}`;
}

function kunden(modell) {
  return html`
<h2 id="kunden">3 Die zehn fiktiven Kunden</h2>
<p class="text">${modell.kundenHinweis}</p>
${tabelle(
  [
    { name: 'Nr.', klasse: 'nummer' },
    'Kunde',
    { name: 'Ansprechpartner', label: true },
    { name: 'Verkaufschancen und erreichter Status', label: true },
    { name: 'Wiedervorlagen', label: true },
  ],
  modell.kunden.map((kunde) => [
    kunde.nummer,
    html`<b>${kunde.firma}</b><span class="notiz">${kunde.ort} · ${kunde.status}</span>`,
    kunde.ansprechpartner.map((name, i) => html`${i > 0 ? html`<br>` : ''}${name}`),
    kunde.verkaufschancen.map(
      (chance, i) => html`${i > 0 ? html`<br>` : ''}${chance.titel}, ${chance.wert} € <span class="schmal">→ <b>${chance.status}</b></span>`,
    ),
    kunde.wiedervorlagen,
  ]),
)}`;
}

function abnahme(modell) {
  if (!modell.abnahme) {
    return html`
<h2 id="abnahme">4 Abnahmetest im Browser</h2>
<p class="hinweis hinweis-fehler"><b>Nicht ausgeführt.</b> ${modell.abnahmeGrund}</p>`;
  }
  return html`
<h2 id="abnahme">4 Abnahmetest im Browser</h2>
<p class="text">${modell.abnahme.zusammenfassung}</p>
${modell.abnahme.gruppen.map(
  (gruppe) => html`
<h3>${gruppe.buchstabe} · ${gruppe.name} <span class="notiz">(${gruppe.bestanden} von ${gruppe.gesamt} bestanden)</span></h3>
${tabelle(
  [{ name: 'Nr.', klasse: 'nummer' }, 'Prüfung', 'Ergebnis'],
  gruppe.pruefungen.map((pruefung) => [
    pruefung.id,
    html`${pruefung.titel}${pruefung.hinweis ? html`<span class="notiz">${pruefung.hinweis}</span>` : ''}${
      pruefung.fehler ? html`<div class="fehlertext"><code>${pruefung.fehler}</code></div>` : ''
    }`,
    bestanden(pruefung.ok),
  ]),
)}`,
)}`;
}

function status(modell) {
  return html`
<h2 id="status">5 Definierte Status der Verkaufschancen</h2>
<p class="text">${modell.statusText}</p>
${tabelle(
  ['Status', 'Bedeutung', { name: 'Erlaubte nächste Status', label: true }],
  modell.status.map((eintrag) => [html`<b>${eintrag.name}</b>`, eintrag.beschreibung, eintrag.wechsel.join(', ')]),
)}`;
}

function automatisch(modell) {
  const a = modell.automatisch;
  return html`
<h2 id="automatisch">6 Automatische Tests</h2>
<p class="text">${a.zusammenfassung}</p>
${a.gruppen.map(
  (gruppe) => html`
<h3>${gruppe.name} <span class="notiz">(${gruppe.bestanden} von ${gruppe.tests} bestanden)</span></h3>
${tabelle(
  [{ name: 'Datei', klasse: 'schmal' }, 'Geprüft wird', { name: 'Tests', klasse: 'zahl', label: true }, { name: 'bestanden', klasse: 'zahl', label: true }, 'Ergebnis'],
  gruppe.dateien.map((datei) => [
    html`<code>${datei.name}</code>`,
    datei.inhalt,
    datei.tests,
    datei.bestanden,
    ergebnis(datei.fehlgeschlagen === 0 ? { art: 'ok', text: 'bestanden' } : { art: 'fehler', text: `${datei.fehlgeschlagen} fehlgeschlagen` }),
  ]),
)}`,
)}
${a.fehler.length > 0
  ? html`
<h3>Fehlgeschlagene Tests</h3>
${tabelle(
  [{ name: 'Datei', klasse: 'schmal' }, 'Test', 'Meldung'],
  a.fehler.map((fehler) => [html`<code>${fehler.datei}</code>`, fehler.name, html`<div class="fehlertext"><code>${fehler.meldung}</code></div>`]),
)}`
  : ''}
<h3>Beispieldaten</h3>
<p class="text">${bestanden(modell.demo.ok)} &nbsp;${modell.demo.text}</p>`;
}

function behobeneFehler(modell) {
  return html`
<h2 id="fehler">7 Gefundene und behobene Fehler</h2>
<p class="text">${modell.fehlerText}</p>
${tabelle(
  [
    { name: 'Nr.', klasse: 'nummer' },
    'Fehler und Auswirkung',
    { name: 'Gefunden durch', label: true },
    { name: 'Behebung', label: true },
    { name: 'Abgesichert durch', label: true },
  ],
  modell.fehler.map((eintrag, i) => [
    i + 1,
    html`<b>${eintrag.titel}</b><span class="notiz">${eintrag.auswirkung}</span>`,
    eintrag.gefunden,
    eintrag.behebung,
    eintrag.nachtest,
  ]),
)}`;
}

function grenzen(modell) {
  return html`
<h2 id="grenzen">8 Bekannte Grenzen</h2>
<p class="text">${modell.grenzenText}</p>
${tabelle(
  [{ name: 'Thema', klasse: 'schmal' }, 'Stand'],
  modell.grenzen.map((eintrag) => [html`<b>${eintrag.thema}</b>`, eintrag.text]),
)}`;
}

function bilder(modell, bildquelle) {
  if (modell.bilder.length === 0) return '';
  const figur = ({ bild, nummer }) => html`
  <figure class="bild">
    <img src="${bildquelle(bild.datei)}" alt="${bild.titel}" width="${bild.breite}" height="${bild.hoehe}" loading="lazy">
    <figcaption><b>Bild ${nummer}</b>${bild.titel}</figcaption>
  </figure>`;
  const nummeriert = modell.bilder.map((bild, i) => ({ bild, nummer: i + 1 }));
  const breit = nummeriert.filter(({ bild }) => !bild.schmal);
  const schmal = nummeriert.filter(({ bild }) => bild.schmal);
  return html`
<h2 id="bilder">9 Bildschirmfotos</h2>
<p class="text">${modell.bilderText}</p>
<div class="bilder">${breit.map(figur)}</div>
${schmal.length > 0 ? html`<div class="bilder bilder-schmal">${schmal.map(figur)}</div>` : ''}`;
}

function wiederholen(modell) {
  return html`
<h2 id="wiederholen">${modell.bilder.length > 0 ? '10' : '9'} Tests wiederholen</h2>
<p class="text">${modell.wiederholenText}</p>
<pre class="befehle">${modell.befehle.map(([befehl, zweck]) => `${befehl.padEnd(22)}# ${zweck}`).join('\n')}</pre>`;
}

/**
 * @param modell       aufbereitete Ergebnisse (siehe scripts/testbericht.js)
 * @param bildquelle   liefert zu einem Dateinamen die Quelle für <img src>
 */
function alsHtml(modell, bildquelle) {
  const abschnitte = [
    ['ziele', 'Zielerreichung'],
    ['vorgehen', 'Vorgehen'],
    ['kunden', 'Die zehn Kunden'],
    ['abnahme', 'Abnahmetest im Browser'],
    ['status', 'Definierte Status'],
    ['automatisch', 'Automatische Tests'],
    ['fehler', 'Behobene Fehler'],
    ['grenzen', 'Bekannte Grenzen'],
    ...(modell.bilder.length > 0 ? [['bilder', 'Bildschirmfotos']] : []),
    ['wiederholen', 'Tests wiederholen'],
  ];
  return html`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${modell.titel}</title>
<style>
${STIL}</style>
</head>
<body>
<div class="band" aria-hidden="true"></div>
<header class="kopf">
  <div class="breite kopf-zeile">
    <img class="kopf-logo" src="${LOGO}" alt="Simplex" width="128" height="20">
    <p class="kopf-titel"><b>Testbericht</b> CRM ${modell.firmenname}</p>
  </div>
</header>
<main class="breite">
<p class="dachzeile">Stand ${modell.zeitpunkt}</p>
<h1>${modell.ueberschrift}</h1>
${modell.einleitung.map((absatz) => html`<p class="einleitung">${absatz}</p>`)}
${kennzahlen(modell)}
<nav aria-label="Inhalt">
  <ol class="inhalt">${abschnitte.map(([anker, name], i) => html`<li><a href="#${anker}">${i + 1} ${name}</a></li>`)}</ol>
</nav>
${zielerreichung(modell)}
${vorgehen(modell)}
${kunden(modell)}
${abnahme(modell)}
${status(modell)}
${automatisch(modell)}
${behobeneFehler(modell)}
${grenzen(modell)}
${bilder(modell, bildquelle)}
${wiederholen(modell)}
</main>
<footer class="breite fuss">
  <span>CRM ${modell.firmenname} · Testbericht</span>
  <span>Erzeugt am ${modell.zeitpunkt} mit <code>npm run testbericht</code></span>
</footer>
</body>
</html>
`.toString();
}

module.exports = { alsHtml };
