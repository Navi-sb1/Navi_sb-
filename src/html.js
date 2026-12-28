'use strict';

/**
 * Kleines HTML-Templating ohne Abhängigkeiten.
 *
 * Alles, was über html`…` eingesetzt wird, wird maskiert – außer es ist selbst
 * schon ein Ergebnis von html`…`. So kann Nutzereingabe nicht versehentlich als
 * Markup im Dokument landen.
 */
class SicheresHtml {
  constructor(text) {
    this.text = text;
  }

  toString() {
    return this.text;
  }
}

const ERSETZUNGEN = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function maskiere(wert) {
  return String(wert).replace(/[&<>"']/g, (zeichen) => ERSETZUNGEN[zeichen]);
}

function alsHtml(wert) {
  if (wert === null || wert === undefined || wert === false || wert === true) return '';
  if (wert instanceof SicheresHtml) return wert.text;
  if (Array.isArray(wert)) return wert.map(alsHtml).join('');
  return maskiere(wert);
}

/** Tagged Template: html`<p>${nutzereingabe}</p>` */
function html(teile, ...werte) {
  let ergebnis = teile[0];
  for (let i = 0; i < werte.length; i++) ergebnis += alsHtml(werte[i]) + teile[i + 1];
  return new SicheresHtml(ergebnis);
}

module.exports = { html, maskiere, SicheresHtml };
