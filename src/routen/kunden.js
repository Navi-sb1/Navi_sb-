'use strict';

const { seite, umleitung, seitenzahl, suchtext } = require('../antwort');
const { nichtGefunden } = require('../fehler');
const kunden = require('../domain/kunden');
const ansprechpartner = require('../domain/ansprechpartner');
const verkaufschancen = require('../domain/verkaufschancen');
const wiedervorlagen = require('../domain/wiedervorlagen');
const views = require('../views/kunden');
const ansprechpartnerViews = require('../views/ansprechpartner');

function holeKunde(ctx) {
  const kunde = kunden.finde(ctx.db, ctx.parameter.id);
  if (!kunde) throw nichtGefunden('Der Kunde');
  return kunde;
}

module.exports = function kundenRouten(router) {
  router.get('/kunden', (ctx) => {
    const q = suchtext(ctx.query);
    const gewuenschterStatus = ctx.query.get('status') ?? '';
    const status = kunden.KUNDENSTATUS.some((eintrag) => eintrag.id === gewuenschterStatus) ? gewuenschterStatus : '';
    const gewuenschteSortierung = ctx.query.get('sortierung') ?? '';
    const sortierung = kunden.SORTIERUNGEN.some((eintrag) => eintrag.id === gewuenschteSortierung)
      ? gewuenschteSortierung
      : kunden.SORTIERUNGEN[0].id;
    const ergebnis = kunden.suche(ctx.db, { q, status, sortierung, seite: seitenzahl(ctx.query) });
    return seite(views.listenSeite(ctx, { ergebnis, q, status, sortierung }));
  });

  router.get('/kunden/neu', (ctx) =>
    seite(views.formularSeite(ctx, { werte: { status: 'interessent', land: 'Deutschland' } })),
  );

  router.post('/kunden', (ctx) => {
    const pruefung = kunden.pruefe(ctx.formular);
    if (!pruefung.ok) return seite(views.formularSeite(ctx, { werte: pruefung.werte, fehler: pruefung.fehler }), 422);
    // Gleicher Name im selben Ort: erst nachfragen, dann anlegen.
    if (ctx.formular.get('trotzdem') !== '1') {
      const dubletten = kunden.dubletten(ctx.db, pruefung.werte);
      if (dubletten.length > 0) return seite(views.formularSeite(ctx, { werte: pruefung.werte, dubletten }), 409);
    }
    const id = kunden.anlegen(ctx.db, pruefung.werte, ctx.jetzt);
    return umleitung(`/kunden/${id}?ok=kunde-angelegt`);
  });

  router.get('/kunden/:id', (ctx) => {
    const kunde = holeKunde(ctx);
    return seite(
      views.detailSeite(ctx, {
        kunde,
        ansprechpartner: ansprechpartner.fuerKunde(ctx.db, kunde.id),
        chancen: verkaufschancen.fuerKunde(ctx.db, kunde.id),
        wiedervorlagen: wiedervorlagen.fuerKunde(ctx.db, kunde.id),
      }),
    );
  });

  router.get('/kunden/:id/bearbeiten', (ctx) => {
    const kunde = holeKunde(ctx);
    return seite(views.formularSeite(ctx, { kunde, werte: kunde }));
  });

  router.post('/kunden/:id', (ctx) => {
    const kunde = holeKunde(ctx);
    const pruefung = kunden.pruefe(ctx.formular);
    if (!pruefung.ok) return seite(views.formularSeite(ctx, { kunde, werte: pruefung.werte, fehler: pruefung.fehler }), 422);
    kunden.aktualisieren(ctx.db, kunde.id, pruefung.werte, ctx.jetzt);
    return umleitung(`/kunden/${kunde.id}?ok=kunde-gespeichert`);
  });

  router.get('/kunden/:id/loeschen', (ctx) => {
    const kunde = holeKunde(ctx);
    return seite(views.loeschSeite(ctx, { kunde, abhaengige: kunden.abhaengige(ctx.db, kunde.id) }));
  });

  router.post('/kunden/:id/loeschen', (ctx) => {
    const kunde = holeKunde(ctx);
    kunden.loeschen(ctx.db, kunde.id);
    return umleitung('/kunden?ok=kunde-geloescht');
  });

  // Ansprechpartner werden immer beim Kunden angelegt.
  router.get('/kunden/:id/ansprechpartner/neu', (ctx) => {
    const kunde = holeKunde(ctx);
    const ersterKontakt = ansprechpartner.fuerKunde(ctx.db, kunde.id).length === 0;
    return seite(ansprechpartnerViews.formularSeite(ctx, { kunde, werte: {}, ersterKontakt }));
  });

  router.post('/kunden/:id/ansprechpartner', (ctx) => {
    const kunde = holeKunde(ctx);
    const pruefung = ansprechpartner.pruefe(ctx.formular);
    if (!pruefung.ok) {
      const ersterKontakt = ansprechpartner.fuerKunde(ctx.db, kunde.id).length === 0;
      return seite(
        ansprechpartnerViews.formularSeite(ctx, { kunde, werte: pruefung.werte, fehler: pruefung.fehler, ersterKontakt }),
        422,
      );
    }
    ansprechpartner.anlegen(ctx.db, kunde.id, pruefung.werte, ctx.jetzt);
    return umleitung(`/kunden/${kunde.id}?ok=ansprechpartner-angelegt#ansprechpartner`);
  });
};
