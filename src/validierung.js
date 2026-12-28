'use strict';

const { parseDatum, parseEuro } = require('./format');
const { ohneUnsichtbares } = require('./text');

/** Steuerzeichen außer Tabulator und Zeilenumbruch haben in Stammdaten nichts verloren. */
const STEUERZEICHEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function leseRoh(eingabe, name) {
  const wert = typeof eingabe?.get === 'function' ? eingabe.get(name) : eingabe?.[name];
  return wert === null || wert === undefined ? '' : String(wert);
}

/*
 * Unsichtbare Zeichen (weiche Trennstriche, Zeichen ohne Breite …) werden entfernt: Sie kommen
 * beim Kopieren aus Webseiten und PDFs mit, stören die Suche und könnten ein Pflichtfeld
 * „füllen“, ohne dass etwas zu sehen ist.
 */

function einzeilig(text) {
  return ohneUnsichtbares(text.replace(STEUERZEICHEN, '')).replace(/\s+/g, ' ').trim();
}

function mehrzeilig(text) {
  return ohneUnsichtbares(text.replace(/\r\n?/g, '\n').replace(STEUERZEICHEN, '')).trim();
}

/**
 * Sammelt bereinigte Werte und Fehlermeldungen für ein Formular.
 * `eingabe` ist ein URLSearchParams (Formular) oder ein einfaches Objekt (Skripte, Tests).
 * `bezeichnung` ist jeweils die Feldbeschriftung, wie sie im Formular steht.
 */
class Pruefung {
  constructor(eingabe) {
    this.eingabe = eingabe;
    this.werte = {};
    this.fehler = {};
  }

  get ok() {
    return Object.keys(this.fehler).length === 0;
  }

  text(name, bezeichnung, { pflicht = false, max = 200, zeilen = false } = {}) {
    const wert = (zeilen ? mehrzeilig : einzeilig)(leseRoh(this.eingabe, name));
    this.werte[name] = wert;
    if (pflicht && wert === '') {
      this.fehler[name] = `Bitte das Feld „${bezeichnung}“ ausfüllen.`;
    } else if (wert.length > max) {
      this.fehler[name] = `„${bezeichnung}“ darf höchstens ${max} Zeichen lang sein.`;
    }
    return wert;
  }

  /** Wert aus einer festen Liste; fehlt die Angabe ganz, gilt `standard`. */
  auswahl(name, bezeichnung, erlaubt, { standard = '' } = {}) {
    const roh = einzeilig(leseRoh(this.eingabe, name));
    const wert = roh === '' ? standard : roh;
    this.werte[name] = wert;
    if (!erlaubt.includes(wert)) this.fehler[name] = `Bitte bei „${bezeichnung}“ einen der angebotenen Werte wählen.`;
    return wert;
  }

  email(name, bezeichnung = 'E-Mail') {
    const wert = this.text(name, bezeichnung, { max: 200 });
    if (wert !== '' && !this.fehler[name] && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(wert)) {
      this.fehler[name] = `„${bezeichnung}“: Bitte eine gültige E-Mail-Adresse angeben, z. B. name@firma.de.`;
    }
    return wert;
  }

  telefon(name, bezeichnung = 'Telefon') {
    const wert = this.text(name, bezeichnung, { max: 40 });
    if (wert !== '' && !this.fehler[name]) {
      const ziffern = wert.replace(/\D/g, '').length;
      if (!/^[0-9+()/\-. ]+$/.test(wert) || ziffern < 3) {
        this.fehler[name] = `„${bezeichnung}“: Bitte nur Ziffern, Leerzeichen und die Zeichen + - / ( ) verwenden.`;
      }
    }
    return wert;
  }

  /** Ergänzt fehlendes https:// und lässt nur http- und https-Adressen zu. */
  website(name, bezeichnung = 'Website') {
    let wert = this.text(name, bezeichnung, { max: 300 });
    if (wert === '' || this.fehler[name]) return wert;
    // Ein Protokoll ist nur, was mit „://“ weitergeht – „www.firma.de:8080“ nennt einen Port.
    if (wert.startsWith('//')) wert = `https:${wert}`;
    else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(wert)) wert = `https://${wert}`;
    let url = null;
    try {
      url = new URL(wert);
    } catch {
      url = null;
    }
    const gueltig =
      url !== null &&
      ['http:', 'https:'].includes(url.protocol) &&
      /^[^.]+(\.[^.]+)+\.?$/.test(url.hostname) &&
      // „info@firma.de“ ist eine E-Mail-Adresse, keine Website – und Zugangsdaten gehören nicht in einen Link.
      url.username === '' &&
      url.password === '';
    if (!gueltig) {
      this.fehler[name] = `„${bezeichnung}“: Bitte eine gültige Internetadresse angeben, z. B. www.firma.de.`;
      return wert;
    }
    this.werte[name] = wert;
    return wert;
  }

  datum(name, bezeichnung, { pflicht = false } = {}) {
    const roh = einzeilig(leseRoh(this.eingabe, name));
    if (roh === '') {
      this.werte[name] = null;
      if (pflicht) this.fehler[name] = `Bitte das Feld „${bezeichnung}“ ausfüllen.`;
      return null;
    }
    const wert = parseDatum(roh);
    this.werte[name] = wert ?? roh;
    if (wert === null) this.fehler[name] = `„${bezeichnung}“: Bitte ein gültiges Datum angeben, z. B. 31.01.2027.`;
    return wert;
  }

  /**
   * Betrag in Euro. Das Ergebnis steht als Cent unter `<name>_cent`; die Eingabe
   * selbst bleibt unter `<name>` erhalten, damit das Formular sie wieder anzeigen kann.
   */
  betrag(name, bezeichnung) {
    const roh = einzeilig(leseRoh(this.eingabe, name));
    this.werte[name] = roh;
    const ergebnis = parseEuro(roh);
    if (ergebnis.fehler) {
      this.fehler[name] = `„${bezeichnung}“: ${ergebnis.fehler}`;
      return null;
    }
    this.werte[`${name}_cent`] = ergebnis.cent;
    return ergebnis.cent;
  }

  /** Verweis auf einen anderen Datensatz; leer ergibt null. */
  verweis(name, bezeichnung, { pflicht = false } = {}) {
    const roh = einzeilig(leseRoh(this.eingabe, name));
    this.werte[name] = null;
    if (roh === '') {
      if (pflicht) this.fehler[name] = `Bitte „${bezeichnung}“ auswählen.`;
      return null;
    }
    if (!/^\d{1,15}$/.test(roh)) {
      this.fehler[name] = `Bitte „${bezeichnung}“ auswählen.`;
      return null;
    }
    this.werte[name] = Number(roh);
    return this.werte[name];
  }

  haken(name) {
    const roh = leseRoh(this.eingabe, name);
    this.werte[name] = roh === '1' || roh === 'on' || roh === 'true' ? 1 : 0;
    return this.werte[name];
  }

  ergebnis() {
    return { werte: this.werte, fehler: this.fehler, ok: this.ok };
  }
}

module.exports = { Pruefung, leseRoh, einzeilig };
