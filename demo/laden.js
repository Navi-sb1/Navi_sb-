'use strict';

const { KUNDEN } = require('./demodaten');
const fmt = require('../src/format');
const { transaktion } = require('../src/db');
const kunden = require('../src/domain/kunden');
const ansprechpartner = require('../src/domain/ansprechpartner');
const verkaufschancen = require('../src/domain/verkaufschancen');
const wiedervorlagen = require('../src/domain/wiedervorlagen');

const MS_PRO_TAG = 24 * 60 * 60 * 1000;

/** Demodaten laufen durch dieselbe Prüfung wie Eingaben in der Oberfläche. */
function geprueft(pruefung, was) {
  if (!pruefung.ok) throw new Error(`Demodaten fehlerhaft (${was}): ${JSON.stringify(pruefung.fehler)}`);
  return pruefung.werte;
}

/**
 * Legt die zehn Beispielkunden samt Ansprechpartnern, Verkaufschancen und
 * Wiedervorlagen an. Die Statuswechsel werden einzeln und in zeitlichem Abstand
 * gebucht, damit der Verlauf wie im echten Betrieb aussieht.
 */
function ladeDemodaten(db, { jetzt = new Date() } = {}) {
  const heute = fmt.heuteLokal(jetzt);
  const vorTagen = (tage) => new Date(jetzt.getTime() - tage * MS_PRO_TAG);
  const zaehler = { kunden: 0, ansprechpartner: 0, verkaufschancen: 0, wiedervorlagen: 0 };

  transaktion(db, () => {
    KUNDEN.forEach((vorlage, nummer) => {
      const angelegtAm = vorTagen(60 - nummer * 3);
      const kundeId = kunden.anlegen(db, geprueft(kunden.pruefe(vorlage), vorlage.firma), angelegtAm);
      zaehler.kunden += 1;

      const personen = vorlage.ansprechpartner.map((person) => {
        zaehler.ansprechpartner += 1;
        return ansprechpartner.anlegen(db, kundeId, geprueft(ansprechpartner.pruefe(person), person.nachname), angelegtAm);
      });

      const chancen = vorlage.verkaufschancen.map((chance) => {
        const schritte = chance.weg.length;
        const werte = geprueft(
          verkaufschancen.pruefe(db, {
            kunde_id: kundeId,
            ansprechpartner_id: chance.ansprechpartner === null ? '' : personen[chance.ansprechpartner],
            titel: chance.titel,
            wert: chance.wert,
            erwarteter_abschluss: fmt.addiereTage(heute, chance.abschlussInTagen),
            beschreibung: chance.beschreibung,
          }),
          chance.titel,
        );
        const id = verkaufschancen.anlegen(db, werte, vorTagen((schritte + 1) * 5));
        chance.weg.forEach((nach, i) => {
          verkaufschancen.statusAendern(
            db,
            id,
            { nach, kommentar: nach === 'verloren' ? chance.verlustgrund : '' },
            vorTagen((schritte - i) * 5 - 4),
          );
        });
        zaehler.verkaufschancen += 1;
        return id;
      });

      vorlage.wiedervorlagen.forEach((wiedervorlage) => {
        const werte = geprueft(
          wiedervorlagen.pruefe(db, {
            kunde_id: kundeId,
            verkaufschance_id: wiedervorlage.chance === null ? '' : chancen[wiedervorlage.chance],
            ansprechpartner_id: wiedervorlage.ansprechpartner === null ? '' : personen[wiedervorlage.ansprechpartner],
            betreff: wiedervorlage.betreff,
            faellig_am: fmt.addiereTage(heute, wiedervorlage.inTagen),
            notiz: wiedervorlage.notiz,
          }),
          wiedervorlage.betreff,
        );
        const id = wiedervorlagen.anlegen(db, werte, vorTagen(20));
        if (wiedervorlage.erledigt) wiedervorlagen.erledigen(db, id, vorTagen(1));
        zaehler.wiedervorlagen += 1;
      });
    });
  });
  return zaehler;
}

module.exports = { ladeDemodaten };
