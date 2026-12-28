'use strict';

const { seite, umleitung, lokalesZiel, mitMeldung, seitenzahl, suchtext, kennung } = require('../antwort');
const { nichtGefunden } = require('../fehler');
const kunden = require('../domain/kunden');
const ansprechpartner = require('../domain/ansprechpartner');
const views = require('../views/ansprechpartner');
const { kundenwahlSeite } = require('../views/kundenwahl');

function holePerson(ctx) {
  const person = ansprechpartner.finde(ctx.db, ctx.parameter.id);
  if (!person) throw nichtGefunden('Der Ansprechpartner');
  return person;
}

/** Der Kunde, wie ihn das Formular braucht (Name und Nummer stehen schon am Ansprechpartner). */
function kundeVon(person) {
  return { id: person.kunde_id, firma: person.firma, kundennummer: person.kundennummer };
}

module.exports = function ansprechpartnerRouten(router) {
  router.get('/ansprechpartner', (ctx) => {
    const q = suchtext(ctx.query);
    const ergebnis = ansprechpartner.suche(ctx.db, { q, seite: seitenzahl(ctx.query) });
    return seite(views.listenSeite(ctx, { ergebnis, q }));
  });

  // Ohne Kunde: erst fragen, für welchen Kunden – dann weiter zum Formular beim Kunden.
  router.get('/ansprechpartner/neu', (ctx) => {
    const kundeId = kennung(ctx.query.get('kunde'));
    if (kundeId !== null) {
      if (!kunden.finde(ctx.db, kundeId)) throw nichtGefunden('Der Kunde');
      return umleitung(`/kunden/${kundeId}/ansprechpartner/neu`);
    }
    return seite(
      kundenwahlSeite(ctx, {
        titel: 'Ansprechpartner anlegen',
        bereich: 'ansprechpartner',
        pfad: [{ name: 'Ansprechpartner', pfad: '/ansprechpartner' }],
        aktion: '/ansprechpartner/neu',
        abbrechen: '/ansprechpartner',
        kundenliste: kunden.fuerAuswahl(ctx.db),
        fehler: ctx.query.has('kunde') ? { kunde: 'Bitte einen Kunden auswählen.' } : {},
      }),
    );
  });

  router.get('/ansprechpartner/:id', (ctx) => {
    const person = holePerson(ctx);
    return umleitung(`/kunden/${person.kunde_id}#ansprechpartner`);
  });

  router.get('/ansprechpartner/:id/bearbeiten', (ctx) => {
    const person = holePerson(ctx);
    return seite(
      views.formularSeite(ctx, {
        person,
        kunde: kundeVon(person),
        werte: person,
        zurueck: lokalesZiel(ctx.query.get('zurueck')),
      }),
    );
  });

  router.post('/ansprechpartner/:id', (ctx) => {
    const person = holePerson(ctx);
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'));
    const pruefung = ansprechpartner.pruefe(ctx.formular);
    if (!pruefung.ok) {
      return seite(
        views.formularSeite(ctx, { person, kunde: kundeVon(person), werte: pruefung.werte, fehler: pruefung.fehler, zurueck }),
        422,
      );
    }
    ansprechpartner.aktualisieren(ctx.db, person.id, pruefung.werte, ctx.jetzt);
    return umleitung(mitMeldung(zurueck || `/kunden/${person.kunde_id}#ansprechpartner`, 'ansprechpartner-gespeichert'));
  });

  router.get('/ansprechpartner/:id/loeschen', (ctx) => {
    const person = holePerson(ctx);
    return seite(views.loeschSeite(ctx, { person, zurueck: lokalesZiel(ctx.query.get('zurueck')) }));
  });

  router.post('/ansprechpartner/:id/loeschen', (ctx) => {
    const person = holePerson(ctx);
    ansprechpartner.loeschen(ctx.db, person.id);
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'));
    return umleitung(mitMeldung(zurueck || `/kunden/${person.kunde_id}#ansprechpartner`, 'ansprechpartner-geloescht'));
  });
};
