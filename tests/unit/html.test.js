'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { html, maskiere, SicheresHtml } = require('../../src/html');

test('eingesetzte Werte werden maskiert', () => {
  const eingabe = `<script>alert("x")</script> & 'y'`;
  assert.equal(String(html`<p>${eingabe}</p>`), '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;</p>');
});

test('Werte in Attributen können nicht ausbrechen', () => {
  const eingabe = '" onmouseover="alert(1)';
  const ergebnis = String(html`<input value="${eingabe}">`);
  assert.equal(ergebnis, '<input value="&quot; onmouseover=&quot;alert(1)">');
});

test('verschachteltes html`…` wird nicht doppelt maskiert, Listen werden verbunden', () => {
  const zeilen = ['a<b', 'c&d'].map((wert) => html`<li>${wert}</li>`);
  assert.equal(String(html`<ul>${zeilen}</ul>`), '<ul><li>a&lt;b</li><li>c&amp;d</li></ul>');
});

test('null, undefined und Wahrheitswerte ergeben nichts; Zahlen bleiben', () => {
  assert.equal(String(html`[${null}${undefined}${false}${true}${0}${12.5}]`), '[012.5]');
});

test('eine Zeichenkette, die wie Markup aussieht, ist kein SicheresHtml', () => {
  const ergebnis = html`${'<b>fett</b>'}`;
  assert.ok(ergebnis instanceof SicheresHtml);
  assert.equal(String(ergebnis), '&lt;b&gt;fett&lt;/b&gt;');
  assert.equal(maskiere('a&b'), 'a&amp;b');
});
