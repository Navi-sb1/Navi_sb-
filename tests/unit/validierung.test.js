'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Pruefung } = require('../../src/validierung');

test('text: Pflichtfeld, Länge, Bereinigung', () => {
  const p = new Pruefung({ a: '  Müller   GmbH \n', b: '', c: 'x'.repeat(201), d: 'ab\u0000cd\u0007' });
  assert.equal(p.text('a', 'Firma', { pflicht: true }), 'Müller GmbH');
  p.text('b', 'Titel', { pflicht: true });
  p.text('c', 'Ort');
  assert.equal(p.text('d', 'Notiz'), 'abcd', 'Steuerzeichen werden entfernt');
  assert.equal(p.fehler.a, undefined);
  assert.equal(p.fehler.b, 'Bitte das Feld „Titel“ ausfüllen.');
  assert.equal(p.fehler.c, '„Ort“ darf höchstens 200 Zeichen lang sein.');
  assert.equal(p.ok, false);
});

test('text mit zeilen: Zeilenumbrüche bleiben, Windows-Umbrüche werden vereinheitlicht', () => {
  const p = new Pruefung({ n: 'Zeile 1\r\nZeile 2\r\n\r\n' });
  assert.equal(p.text('n', 'Notizen', { zeilen: true, max: 5000 }), 'Zeile 1\nZeile 2');
});

test('Eingaben aus Formularen (URLSearchParams) und aus Objekten werden gleich gelesen', () => {
  const formular = new Pruefung(new URLSearchParams('firma=Alpha+%26+Co&leer='));
  assert.equal(formular.text('firma', 'Firma'), 'Alpha & Co');
  assert.equal(formular.text('fehlt', 'Fehlt'), '');
  const objekt = new Pruefung({ zahl: 5, nichts: null });
  assert.equal(objekt.text('zahl', 'Zahl'), '5');
  assert.equal(objekt.text('nichts', 'Nichts'), '');
});

test('auswahl: nur angebotene Werte, sonst Standard oder Fehler', () => {
  const p = new Pruefung({ a: 'aktiv', b: 'geheim', c: '' });
  assert.equal(p.auswahl('a', 'Status', ['aktiv', 'inaktiv']), 'aktiv');
  p.auswahl('b', 'Status', ['aktiv', 'inaktiv']);
  assert.equal(p.auswahl('c', 'Status', ['aktiv', 'inaktiv'], { standard: 'aktiv' }), 'aktiv');
  assert.equal(p.fehler.a, undefined);
  assert.match(p.fehler.b, /einen der angebotenen Werte/);
  assert.equal(p.fehler.c, undefined);
});

test('email', () => {
  const gut = new Pruefung({ a: 'rene.weiss@oesterle-feinblech.example', b: '' });
  gut.email('a');
  gut.email('b');
  assert.equal(gut.ok, true);
  for (const wert of ['ohne-at.example', 'a@b', 'zwei @leer.example', 'a@@b.example', '@b.example']) {
    const p = new Pruefung({ e: wert });
    p.email('e', 'E-Mail');
    assert.match(p.fehler.e ?? '', /gültige E-Mail-Adresse/, `„${wert}“ muss abgelehnt werden`);
  }
});

test('telefon', () => {
  for (const wert of ['0221 4710 101', '+49 (0)221 4710-101', '040/66969-210', '110']) {
    const p = new Pruefung({ t: wert });
    p.telefon('t');
    assert.equal(p.ok, true, `„${wert}“ ist gültig`);
  }
  for (const wert of ['Anruf folgt', '12', '0221-ABC', '<script>']) {
    const p = new Pruefung({ t: wert });
    p.telefon('t', 'Telefon');
    assert.match(p.fehler.t ?? '', /Bitte nur Ziffern/, `„${wert}“ muss abgelehnt werden`);
  }
});

test('website: ergänzt https:// und lässt nur http(s) zu', () => {
  const p = new Pruefung({ a: 'www.firma.example', b: 'http://firma.example/pfad', c: '' });
  p.website('a');
  p.website('b');
  p.website('c');
  assert.equal(p.werte.a, 'https://www.firma.example');
  assert.equal(p.werte.b, 'http://firma.example/pfad');
  assert.equal(p.werte.c, '');
  assert.equal(p.ok, true);
  // Ein Port ist kein Protokoll.
  const mitPort = new Pruefung({ a: 'www.firma.example:8080', b: 'firma.example:8443/shop', c: '//firma.example' });
  mitPort.website('a');
  mitPort.website('b');
  mitPort.website('c');
  assert.deepEqual(mitPort.werte, { a: 'https://www.firma.example:8080', b: 'https://firma.example:8443/shop', c: 'https://firma.example' });
  assert.equal(mitPort.ok, true);
  const keineWebsite = [
    'info@firma.example', // eine E-Mail-Adresse
    'https://nutzer:geheim@firma.example', // Zugangsdaten im Link
    'mailto:info@firma.example',
    'http:firma.example',
    'javascript://firma.example/%0aalert(1)',
    'localhost:3000',
    'https://.example',
  ];
  for (const wert of ['javascript:alert(1)', 'data:text/html,x', 'ftp://firma.example', 'ohnepunkt', 'file:///etc/passwd', 'http://', ...keineWebsite]) {
    const q = new Pruefung({ w: wert });
    q.website('w', 'Website');
    assert.match(q.fehler.w ?? '', /gültige Internetadresse/, `„${wert}“ muss abgelehnt werden`);
  }
});

test('datum: Pflicht, Formate, ungültige Tage', () => {
  const p = new Pruefung({ a: '2027-02-15', b: '15.02.2027', c: '31.02.2027', d: '' });
  assert.equal(p.datum('a', 'Fällig am'), '2027-02-15');
  assert.equal(p.datum('b', 'Fällig am'), '2027-02-15');
  assert.equal(p.datum('c', 'Fällig am'), null);
  assert.equal(p.datum('d', 'Erwarteter Abschluss'), null);
  assert.equal(p.fehler.c, '„Fällig am“: Bitte ein gültiges Datum angeben, z. B. 31.01.2027.');
  assert.equal(p.fehler.d, undefined, 'freiwilliges Datum darf leer sein');
  assert.equal(p.werte.c, '31.02.2027', 'die Eingabe bleibt für das Formular erhalten');
  const q = new Pruefung({ d: '' });
  q.datum('d', 'Fällig am', { pflicht: true });
  assert.equal(q.fehler.d, 'Bitte das Feld „Fällig am“ ausfüllen.');
});

test('betrag: Cent unter <name>_cent, Eingabe bleibt erhalten', () => {
  const p = new Pruefung({ wert: '48.500,00' });
  assert.equal(p.betrag('wert', 'Wert in Euro'), 4850000);
  assert.equal(p.werte.wert_cent, 4850000);
  assert.equal(p.werte.wert, '48.500,00');
  const q = new Pruefung({ wert: '12.5' });
  assert.equal(q.betrag('wert', 'Wert in Euro'), null);
  assert.equal(q.fehler.wert, '„Wert in Euro“: Bitte einen Betrag wie 12.500,00 eingeben (Komma als Dezimaltrennzeichen).');
  assert.equal(q.werte.wert, '12.5');
  const r = new Pruefung({ wert: '99999999999' });
  r.betrag('wert', 'Wert in Euro');
  assert.equal(r.fehler.wert, '„Wert in Euro“: Der Betrag ist zu groß.');
});

test('verweis: Zahl oder null, Pflicht optional', () => {
  const p = new Pruefung({ a: '12', b: '', c: 'abc', d: '1 OR 1=1', e: '-3' });
  assert.equal(p.verweis('a', 'Kunde', { pflicht: true }), 12);
  assert.equal(p.verweis('b', 'Ansprechpartner'), null);
  assert.equal(p.verweis('c', 'Kunde'), null);
  assert.equal(p.verweis('d', 'Kunde'), null);
  assert.equal(p.verweis('e', 'Kunde'), null);
  assert.equal(p.fehler.a, undefined);
  assert.equal(p.fehler.b, undefined);
  assert.equal(p.fehler.c, 'Bitte „Kunde“ auswählen.');
  assert.ok(p.fehler.d);
  assert.ok(p.fehler.e);
  const q = new Pruefung({});
  q.verweis('k', 'Kunde', { pflicht: true });
  assert.equal(q.fehler.k, 'Bitte „Kunde“ auswählen.');
});

test('haken', () => {
  const p = new Pruefung({ a: '1', b: 'on', c: '', d: '0' });
  assert.equal(p.haken('a'), 1);
  assert.equal(p.haken('b'), 1);
  assert.equal(p.haken('c'), 0);
  assert.equal(p.haken('d'), 0);
  assert.equal(p.haken('fehlt'), 0);
});

test('text: unsichtbare Zeichen werden entfernt und füllen kein Pflichtfeld', () => {
  const p = new Pruefung({ a: 'Stahl\u00adbau\u200b  GmbH', b: '\u200b\u2060', c: '\u3164', notiz: 'Zeile 1\n\u200bZeile\u00ad 2', d: 'A\u200dB' });
  assert.equal(p.text('a', 'Firma', { pflicht: true }), 'Stahlbau GmbH');
  assert.equal(p.text('b', 'Nachname', { pflicht: true }), '');
  assert.equal(p.text('c', 'Betreff', { pflicht: true }), '');
  assert.equal(p.text('notiz', 'Notiz', { zeilen: true }), 'Zeile 1\nZeile 2');
  assert.equal(p.text('d', 'Titel'), 'A\u200dB', 'Verbindungszeichen zwischen sichtbaren Zeichen bleiben');
  assert.deepEqual(Object.keys(p.fehler), ['b', 'c']);
});
