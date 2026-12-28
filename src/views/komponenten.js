'use strict';

const { html } = require('../html');
const { statusName, STATUS } = require('../domain/status');
const { kundenstatusName } = require('../domain/kunden');

/** Platzhalter für „keine Angabe“. */
const LEER = html`<span class="leer" aria-label="keine Angabe">–</span>`;

/** Baut eine Adresse mit Abfrageparametern; leere Werte entfallen. */
function adresse(pfad, parameter = {}) {
  const abfrage = new URLSearchParams();
  for (const [name, wert] of Object.entries(parameter)) {
    if (wert !== '' && wert !== null && wert !== undefined && wert !== false) abfrage.set(name, String(wert));
  }
  const text = abfrage.toString();
  return text === '' ? pfad : `${pfad}?${text}`;
}

/** 1 → „1 Kunde“, 3 → „3 Kunden“ */
function anzahl(zahl, einzahl, mehrzahl) {
  return `${zahl} ${zahl === 1 ? einzahl : mehrzahl}`;
}

// ── Seitenaufbau ────────────────────────────────────────────────────────────

/** pfad: [{ name, pfad }] – wo man sich befindet, über der Überschrift. */
function seitenkopf({ pfad = [], ueberzeile = '', titel, kennzeichen = '', aktionen = '' }) {
  const krumen =
    pfad.length > 0
      ? html`<nav class="ueberzeile" aria-label="Sie sind hier">${pfad.map(
          (schritt, i) => html`${i > 0 ? html`<span aria-hidden="true"> › </span>` : ''}${
            schritt.pfad ? html`<a href="${schritt.pfad}">${schritt.name}</a>` : html`<span>${schritt.name}</span>`
          }`,
        )}</nav>`
      : ueberzeile
        ? html`<p class="ueberzeile">${ueberzeile}</p>`
        : '';
  return html`
<div class="seitenkopf">
  <div class="seitenkopf-titel">
    ${krumen}
    <h1>${titel}${kennzeichen ? html` ${kennzeichen}` : ''}</h1>
  </div>
  ${aktionen ? html`<div class="aktionen">${aktionen}</div>` : ''}
</div>`;
}

function leerzustand(text, aktion = '') {
  return html`<div class="leerzustand"><p>${text}</p>${aktion}</div>`;
}

function seitenleiste({ seite, seiten, pfad, parameter = {} }) {
  if (seiten <= 1) return '';
  const zu = (nummer) => adresse(pfad, { ...parameter, seite: nummer > 1 ? nummer : '' });
  return html`
<nav class="seitenleiste" aria-label="Seiten">
  ${seite > 1 ? html`<a class="knopf knopf-klein" href="${zu(seite - 1)}" rel="prev">‹ Zurück</a>` : html`<span class="knopf knopf-klein knopf-aus" aria-hidden="true">‹ Zurück</span>`}
  <span class="seitenleiste-stand">Seite ${seite} von ${seiten}</span>
  ${seite < seiten ? html`<a class="knopf knopf-klein" href="${zu(seite + 1)}" rel="next">Weiter ›</a>` : html`<span class="knopf knopf-klein knopf-aus" aria-hidden="true">Weiter ›</span>`}
</nav>`;
}

// ── Kennzeichen ─────────────────────────────────────────────────────────────

function statusKennzeichen(status) {
  return html`<span class="kennz kennz-${status}">${statusName(status)}</span>`;
}

function kundenstatusKennzeichen(status) {
  return html`<span class="kennz kennz-kunde-${status}">${kundenstatusName(status)}</span>`;
}

/** Zeigt, wie weit eine Verkaufschance in der Pipeline ist. */
function statusLeiste(aktuell) {
  const offene = STATUS.filter((status) => status.offen);
  const position = offene.findIndex((status) => status.id === aktuell);
  const abgeschlossen = position === -1;
  return html`
<ol class="statusleiste" aria-label="Fortschritt der Verkaufschance">
  ${offene.map((status, i) => {
    const zustand = abgeschlossen || i < position ? 'erreicht' : i === position ? 'aktuell' : 'offen';
    return html`<li class="schritt schritt-${zustand}"${zustand === 'aktuell' ? html` aria-current="step"` : ''}>
      <span class="schritt-nr">${i + 1}</span> ${status.name}
      <span class="unsichtbar">${zustand === 'erreicht' ? '(durchlaufen)' : zustand === 'aktuell' ? '(aktueller Status)' : '(noch offen)'}</span>
    </li>`;
  })}
  <li class="schritt ${abgeschlossen ? `schritt-aktuell schritt-${aktuell}` : 'schritt-offen'}"${abgeschlossen ? html` aria-current="step"` : ''}>
    <span class="schritt-nr">${offene.length + 1}</span> ${abgeschlossen ? statusName(aktuell) : 'Abschluss'}
    ${abgeschlossen ? html`<span class="unsichtbar">(aktueller Status)</span>` : ''}
  </li>
</ol>`;
}

// ── Kontaktdaten als Verweise ───────────────────────────────────────────────

function telefonLink(nummer) {
  if (!nummer) return LEER;
  // „+49 (0) 221 …“: Die eingeklammerte 0 wird nur im Inland mitgewählt und gehört nicht in die Wählfolge.
  const international = /^\s*(?:\+|00)/.test(nummer);
  const ziel = (international ? nummer.replace(/\(0\)/g, '') : nummer).replace(/[^0-9+]/g, '').replace(/(?!^)\+/g, '');
  return html`<a href="tel:${ziel}">${nummer}</a>`;
}

function mailLink(anschrift) {
  if (!anschrift) return LEER;
  return html`<a href="mailto:${anschrift}">${anschrift}</a>`;
}

function webLink(url) {
  if (!url) return LEER;
  // Gespeichert werden nur http(s)-Adressen; die Prüfung hier ist die zweite Sicherung.
  if (!/^https?:\/\//i.test(url)) return html`${url}`;
  return html`<a href="${url}" target="_blank" rel="noopener noreferrer">${url.replace(/^https?:\/\//i, '').replace(/\/$/, '')}</a>`;
}

function oderLeer(wert) {
  return wert === '' || wert === null || wert === undefined ? LEER : wert;
}

/** Mehrzeiligen Freitext mit erhaltenen Zeilenumbrüchen ausgeben. */
function freitext(text) {
  if (!text) return LEER;
  return html`<p class="freitext">${text}</p>`;
}

// ── Formularbausteine ───────────────────────────────────────────────────────

function feldRahmen({ name, bezeichnung, pflicht, hinweis, fehler, breite }, eingabeelement) {
  const id = `f-${name}`;
  const fehlertext = fehler?.[name];
  return html`
<div class="feld${breite ? ` feld-${breite}` : ''}${fehlertext ? ' feld-fehlerhaft' : ''}">
  <label for="${id}">${bezeichnung}${pflicht ? html` <span class="pflicht" aria-hidden="true">*</span>` : ''}</label>
  ${eingabeelement}
  ${hinweis ? html`<p class="hinweis" id="${id}-hinweis">${hinweis}</p>` : ''}
  ${fehlertext ? html`<p class="fehlertext" id="${id}-fehler">${fehlertext}</p>` : ''}
</div>`;
}

function beschreibtDurch({ name, hinweis, fehler }) {
  const ids = [hinweis && `f-${name}-hinweis`, fehler?.[name] && `f-${name}-fehler`].filter(Boolean);
  return html`${ids.length > 0 ? html` aria-describedby="${ids.join(' ')}"` : ''}${fehler?.[name] ? html` aria-invalid="true"` : ''}`;
}

function feld(optionen) {
  const { name, wert = '', typ = 'text', pflicht = false, max, autocomplete = 'off', inputmode, platzhalter } = optionen;
  return feldRahmen(
    optionen,
    html`<input id="f-${name}" name="${name}" type="${typ}" value="${wert ?? ''}" autocomplete="${autocomplete}"${
      pflicht ? html` required` : ''
    }${max ? html` maxlength="${max}"` : ''}${inputmode ? html` inputmode="${inputmode}"` : ''}${
      platzhalter ? html` placeholder="${platzhalter}"` : ''
    }${beschreibtDurch(optionen)}>`,
  );
}

function textfeld(optionen) {
  const { name, wert = '', max = 5000, zeilen = 4 } = optionen;
  return feldRahmen(
    optionen,
    html`<textarea id="f-${name}" name="${name}" rows="${zeilen}" maxlength="${max}"${beschreibtDurch(optionen)}>${wert ?? ''}</textarea>`,
  );
}

/** optionenliste: [{ wert, name }] */
function auswahl(optionen) {
  const { name, wert = '', optionenliste, pflicht = false } = optionen;
  return feldRahmen(
    optionen,
    html`<select id="f-${name}" name="${name}"${pflicht ? html` required` : ''}${beschreibtDurch(optionen)}>
      ${optionenliste.map(
        (option) =>
          html`<option value="${option.wert}"${String(option.wert) === String(wert ?? '') ? html` selected` : ''}>${option.name}</option>`,
      )}
    </select>`,
  );
}

/** `gesperrt`: Das Häkchen steht fest; der Hinweis sagt, warum. */
function haken({ name, bezeichnung, wert, hinweis, gesperrt = false }) {
  return html`
<div class="feld feld-haken">
  <input id="f-${name}" name="${name}" type="checkbox" value="1"${wert ? html` checked` : ''}${gesperrt ? html` disabled` : ''}${
    hinweis ? html` aria-describedby="f-${name}-hinweis"` : ''
  }>
  <label for="f-${name}">${bezeichnung}</label>
  ${hinweis ? html`<p class="hinweis" id="f-${name}-hinweis">${hinweis}</p>` : ''}
</div>`;
}

/** Fehlerübersicht über dem Formular; die Einträge springen zum jeweiligen Feld. */
function fehlerUebersicht(fehler) {
  const eintraege = Object.entries(fehler ?? {});
  if (eintraege.length === 0) return '';
  return html`
<div class="meldung meldung-fehler" role="alert">
  <h2>Bitte die Eingaben prüfen</h2>
  <ul>
    ${eintraege.map(([name, text]) => html`<li><a href="#f-${name}">${text}</a></li>`)}
  </ul>
</div>`;
}

const PFLICHTHINWEIS = html`<p class="hinweis pflichthinweis">Mit <span aria-hidden="true">*</span><span class="unsichtbar">Stern</span> markierte Felder sind Pflichtfelder.</p>`;

/** Mehrere Felder nebeneinander (z. B. PLZ und Ort). */
function feldzeile(...felder) {
  return html`<div class="feldzeile">${felder}</div>`;
}

/**
 * Formularrahmen. Geprüft wird auf dem Server (novalidate), damit alle Meldungen
 * einheitlich deutsch sind und gesammelt über dem Formular stehen.
 */
function formular({ aktion, fehler, inhalt, abbrechen, zurueck = '', knopf = 'Speichern' }) {
  return html`
${fehlerUebersicht(fehler)}
<form method="post" action="${aktion}" class="formular" novalidate>
  ${zurueck ? html`<input type="hidden" name="zurueck" value="${zurueck}">` : ''}
  ${PFLICHTHINWEIS}
  ${inhalt}
  <div class="knopfzeile">
    <button class="knopf knopf-primaer" type="submit">${knopf}</button>
    <a class="knopf" href="${abbrechen}">Abbrechen</a>
  </div>
</form>`;
}

/** Abschnitt mit Überschrift und optionaler Aktion rechts daneben. */
function abschnitt({ id, titel, aktion = '', inhalt }) {
  return html`
<section class="abschnitt" id="${id}" aria-labelledby="h-${id}">
  <div class="abschnittskopf">
    <h2 id="h-${id}">${titel}</h2>
    ${aktion}
  </div>
  ${inhalt}
</section>`;
}

/** Bestätigungsseite vor dem Löschen – ohne JavaScript, mit klarer Aussage, was verschwindet. */
function loeschBestaetigung({ frage, folgen = '', aktion, abbrechen, zurueck = '' }) {
  return html`
<div class="meldung meldung-warnung">
  <h2>${frage}</h2>
  ${folgen}
  <p>Das Löschen lässt sich nicht rückgängig machen.</p>
</div>
<form method="post" action="${aktion}" class="knopfzeile">
  ${zurueck ? html`<input type="hidden" name="zurueck" value="${zurueck}">` : ''}
  <button class="knopf knopf-primaer" type="submit">Endgültig löschen</button>
  <a class="knopf" href="${abbrechen}">Abbrechen</a>
</form>`;
}

module.exports = {
  LEER,
  adresse,
  anzahl,
  feldzeile,
  formular,
  abschnitt,
  seitenkopf,
  leerzustand,
  seitenleiste,
  statusKennzeichen,
  kundenstatusKennzeichen,
  statusLeiste,
  telefonLink,
  mailLink,
  webLink,
  oderLeer,
  freitext,
  feld,
  textfeld,
  auswahl,
  haken,
  fehlerUebersicht,
  PFLICHTHINWEIS,
  loeschBestaetigung,
};
