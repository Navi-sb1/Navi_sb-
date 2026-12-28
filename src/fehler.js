'use strict';

/** Fehler, der als HTTP-Antwort mit verständlicher Meldung beim Nutzer ankommen soll. */
class HttpFehler extends Error {
  /** `zurueck`: optionale lokale Adresse, zu der die Fehlerseite zurückführt. */
  constructor(status, meldung, zurueck = '') {
    super(meldung);
    this.name = 'HttpFehler';
    this.status = status;
    this.zurueck = zurueck;
  }
}

/** Eingabefehler: `fehler` ordnet Feldnamen eine Meldung zu. */
class Validierungsfehler extends Error {
  constructor(fehler) {
    super('Die Eingaben sind unvollständig oder fehlerhaft.');
    this.name = 'Validierungsfehler';
    this.fehler = fehler;
  }
}

const nichtGefunden = (was) => new HttpFehler(404, `${was} wurde nicht gefunden.`);

module.exports = { HttpFehler, Validierungsfehler, nichtGefunden };
