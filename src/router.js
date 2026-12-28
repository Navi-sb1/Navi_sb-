'use strict';

/**
 * Kleiner Router: feste Pfade und Pfade mit Kennungen, z. B. '/kunden/:id/bearbeiten'.
 * Platzhalter stehen immer für eine Datensatznummer und passen nur auf Ziffern.
 */
class Router {
  constructor() {
    this.routen = [];
  }

  get(muster, behandler) {
    this.#neu('GET', muster, behandler);
  }

  post(muster, behandler) {
    this.#neu('POST', muster, behandler);
  }

  #neu(methode, muster, behandler) {
    const namen = [];
    const ausdruck = muster
      .split('/')
      .map((teil) => {
        if (!teil.startsWith(':')) return teil.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        namen.push(teil.slice(1));
        return '(\\d{1,15})';
      })
      .join('/');
    this.routen.push({ methode, ausdruck: new RegExp(`^${ausdruck}$`), namen, behandler });
  }

  /**
   * @returns {{behandler: Function, parameter: Object} | {erlaubt: string[]} | null}
   *   Treffer, oder die für diesen Pfad erlaubten Methoden, oder null (Pfad unbekannt).
   */
  finde(methode, pfad) {
    const erlaubt = new Set();
    for (const route of this.routen) {
      const treffer = route.ausdruck.exec(pfad);
      if (!treffer) continue;
      if (route.methode !== methode) {
        erlaubt.add(route.methode);
        continue;
      }
      const parameter = {};
      route.namen.forEach((name, i) => {
        parameter[name] = Number(treffer[i + 1]);
      });
      return { behandler: route.behandler, parameter };
    }
    return erlaubt.size > 0 ? { erlaubt: [...erlaubt] } : null;
  }
}

module.exports = { Router };
