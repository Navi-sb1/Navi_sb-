'use strict';

const { seite, umleitung, lokalesZiel, mitMeldung, seitenzahl, suchtext, kennung } = require('../antwort');
const { HttpFehler, Validierungsfehler, nichtGefunden } = require('../fehler');
const { Pruefung } = require('../validierung');
const fmt = require('../format');
const kunden = require('../domain/kunden');
const ansprechpartner = require('../domain/ansprechpartner');
const verkaufschancen = require('../domain/verkaufschancen');
const wiedervorlagen = require('../domain/wiedervorlagen');
const { STATUS_IDS } = require('../domain/status');
const views = require('../views/verkaufschancen');
const { kundenwahlSeite } = require('../views/kundenwahl');

function holeChance(ctx) {
  const chance = verkaufschancen.finde(ctx.db, ctx.parameter.id);
  if (!chance) throw nichtGefunden('Die Verkaufschance');
  return chance;
}

function kundeVon(chance) {
  return { id: chance.kunde_id, firma: chance.firma, kundennummer: chance.kundennummer };
}

function detail(ctx, chance, zusatz = {}) {
  return views.detailSeite(ctx, {
    chance,
    verlauf: verkaufschancen.verlauf(ctx.db, chance.id),
    wiedervorlagen: wiedervorlagen.fuerVerkaufschance(ctx.db, chance.id),
    ...zusatz,
  });
}

module.exports = function verkaufschancenRouten(router) {
  router.get('/verkaufschancen', (ctx) => {
    if (ctx.query.get('ansicht') !== 'liste') {
      return seite(views.pipelineSeite(ctx, { spalten: verkaufschancen.pipeline(ctx.db) }));
    }
    const q = suchtext(ctx.query);
    const gewuenscht = ctx.query.get('status') ?? '';
    const status = ['offen', 'abgeschlossen', ...STATUS_IDS].includes(gewuenscht) ? gewuenscht : '';
    const ergebnis = verkaufschancen.suche(ctx.db, { q, status, seite: seitenzahl(ctx.query) });
    return seite(views.listenSeite(ctx, { ergebnis, q, status }));
  });

  router.get('/verkaufschancen/neu', (ctx) => {
    const kundeId = kennung(ctx.query.get('kunde'));
    if (kundeId === null) {
      return seite(
        kundenwahlSeite(ctx, {
          titel: 'Verkaufschance anlegen',
          bereich: 'verkaufschancen',
          pfad: [{ name: 'Verkaufschancen', pfad: '/verkaufschancen' }],
          aktion: '/verkaufschancen/neu',
          abbrechen: '/verkaufschancen',
          kundenliste: kunden.fuerAuswahl(ctx.db),
          fehler: ctx.query.has('kunde') ? { kunde: 'Bitte einen Kunden auswählen.' } : {},
        }),
      );
    }
    const kunde = kunden.finde(ctx.db, kundeId);
    if (!kunde) throw nichtGefunden('Der Kunde');
    return seite(
      views.formularSeite(ctx, { kunde, werte: {}, ansprechpartner: ansprechpartner.fuerKunde(ctx.db, kunde.id) }),
    );
  });

  router.post('/verkaufschancen', (ctx) => {
    const pruefung = verkaufschancen.pruefe(ctx.db, ctx.formular);
    const kunde = pruefung.werte.kunde_id === null ? null : kunden.finde(ctx.db, pruefung.werte.kunde_id);
    if (!kunde) throw new HttpFehler(400, 'Der Kunde für diese Verkaufschance fehlt oder existiert nicht mehr.', '/verkaufschancen/neu');
    if (!pruefung.ok) {
      return seite(
        views.formularSeite(ctx, {
          kunde,
          werte: pruefung.werte,
          fehler: pruefung.fehler,
          ansprechpartner: ansprechpartner.fuerKunde(ctx.db, kunde.id),
        }),
        422,
      );
    }
    const id = verkaufschancen.anlegen(ctx.db, pruefung.werte, ctx.jetzt);
    return umleitung(`/verkaufschancen/${id}?ok=chance-angelegt`);
  });

  router.get('/verkaufschancen/:id', (ctx) => seite(detail(ctx, holeChance(ctx))));

  router.get('/verkaufschancen/:id/bearbeiten', (ctx) => {
    const chance = holeChance(ctx);
    return seite(
      views.formularSeite(ctx, {
        chance,
        kunde: kundeVon(chance),
        werte: { ...chance, wert: chance.wert_cent === 0 ? '' : fmt.euroEingabe(chance.wert_cent) },
        ansprechpartner: ansprechpartner.fuerKunde(ctx.db, chance.kunde_id),
      }),
    );
  });

  router.post('/verkaufschancen/:id', (ctx) => {
    const chance = holeChance(ctx);
    // Der Kunde einer Verkaufschance steht fest – was auch immer das Formular mitschickt.
    const eingabe = new URLSearchParams(ctx.formular);
    eingabe.set('kunde_id', String(chance.kunde_id));
    const pruefung = verkaufschancen.pruefe(ctx.db, eingabe);
    if (!pruefung.ok) {
      return seite(
        views.formularSeite(ctx, {
          chance,
          kunde: kundeVon(chance),
          werte: pruefung.werte,
          fehler: pruefung.fehler,
          ansprechpartner: ansprechpartner.fuerKunde(ctx.db, chance.kunde_id),
        }),
        422,
      );
    }
    verkaufschancen.aktualisieren(ctx.db, chance.id, pruefung.werte, ctx.jetzt);
    return umleitung(`/verkaufschancen/${chance.id}?ok=chance-gespeichert`);
  });

  // Statuswechsel: nur entlang der definierten Übergänge (siehe domain/status.js).
  router.post('/verkaufschancen/:id/status', (ctx) => {
    const chance = holeChance(ctx);
    const basis = `/verkaufschancen/${chance.id}`;
    const p = new Pruefung(ctx.formular);
    const nach = p.text('nach', 'Neuer Status', { max: 20 });
    const von = p.text('von', 'Bisheriger Status', { max: 20 });
    const kommentar = p.text('kommentar', 'Kommentar zum Statuswechsel', { max: 1000 });
    if (p.fehler.kommentar) return seite(detail(ctx, chance, { fehler: { kommentar: p.fehler.kommentar }, kommentar }), 422);
    try {
      verkaufschancen.statusAendern(ctx.db, chance.id, { nach, von: von === '' ? null : von, kommentar }, ctx.jetzt);
    } catch (fehler) {
      if (fehler instanceof Validierungsfehler) return seite(detail(ctx, chance, { fehler: fehler.fehler, kommentar }), 422);
      if (fehler instanceof HttpFehler) fehler.zurueck = basis;
      throw fehler;
    }
    return umleitung(mitMeldung(lokalesZiel(ctx.formular.get('zurueck'), basis), 'status-geaendert'));
  });

  router.get('/verkaufschancen/:id/loeschen', (ctx) => {
    const chance = holeChance(ctx);
    return seite(
      views.loeschSeite(ctx, {
        chance,
        anzahlWiedervorlagen: wiedervorlagen.fuerVerkaufschance(ctx.db, chance.id).length,
      }),
    );
  });

  router.post('/verkaufschancen/:id/loeschen', (ctx) => {
    const chance = holeChance(ctx);
    verkaufschancen.loeschen(ctx.db, chance.id);
    return umleitung('/verkaufschancen?ok=chance-geloescht');
  });
};
