'use strict';

const { seite, umleitung, lokalesZiel, mitMeldung, seitenzahl, kennung } = require('../antwort');
const { HttpFehler, nichtGefunden } = require('../fehler');
const fmt = require('../format');
const kunden = require('../domain/kunden');
const ansprechpartner = require('../domain/ansprechpartner');
const verkaufschancen = require('../domain/verkaufschancen');
const wiedervorlagen = require('../domain/wiedervorlagen');
const views = require('../views/wiedervorlagen');
const { kundenwahlSeite } = require('../views/kundenwahl');

/** Vorbelegung für „Fällig am“ bei neuen Wiedervorlagen: in einer Woche. */
const VORGABE_TAGE = 7;

function holeWiedervorlage(ctx) {
  const wiedervorlage = wiedervorlagen.finde(ctx.db, ctx.parameter.id);
  if (!wiedervorlage) throw nichtGefunden('Die Wiedervorlage');
  return wiedervorlage;
}

function kundeVon(wiedervorlage) {
  return { id: wiedervorlage.kunde_id, firma: wiedervorlage.firma, kundennummer: wiedervorlage.kundennummer };
}

function formular(ctx, kunde, zusatz) {
  return views.formularSeite(ctx, {
    kunde,
    chancen: verkaufschancen.fuerKunde(ctx.db, kunde.id),
    ansprechpartner: ansprechpartner.fuerKunde(ctx.db, kunde.id),
    ...zusatz,
  });
}

module.exports = function wiedervorlagenRouten(router) {
  router.get('/wiedervorlagen', (ctx) => {
    const gewuenscht = ctx.query.get('filter') ?? '';
    const filter = wiedervorlagen.FILTER.some((eintrag) => eintrag.id === gewuenscht) ? gewuenscht : 'faellig';
    const ergebnis = wiedervorlagen.liste(ctx.db, { filter, heute: ctx.heute, seite: seitenzahl(ctx.query) });
    return seite(views.listenSeite(ctx, { filter, ergebnis, zaehler: wiedervorlagen.zaehler(ctx.db, ctx.heute) }));
  });

  router.get('/wiedervorlagen/neu', (ctx) => {
    const kundeId = kennung(ctx.query.get('kunde'));
    if (kundeId === null) {
      return seite(
        kundenwahlSeite(ctx, {
          titel: 'Wiedervorlage anlegen',
          bereich: 'wiedervorlagen',
          pfad: [{ name: 'Wiedervorlagen', pfad: '/wiedervorlagen' }],
          aktion: '/wiedervorlagen/neu',
          abbrechen: '/wiedervorlagen',
          kundenliste: kunden.fuerAuswahl(ctx.db),
          fehler: ctx.query.has('kunde') ? { kunde: 'Bitte einen Kunden auswählen.' } : {},
        }),
      );
    }
    const kunde = kunden.finde(ctx.db, kundeId);
    if (!kunde) throw nichtGefunden('Der Kunde');
    // Aufruf aus einer Verkaufschance heraus: Bezug und Ansprechpartner gleich vorbelegen.
    const chanceId = kennung(ctx.query.get('chance'));
    const chance = chanceId === null ? null : verkaufschancen.finde(ctx.db, chanceId);
    const passend = chance && chance.kunde_id === kunde.id ? chance : null;
    return seite(
      formular(ctx, kunde, {
        werte: {
          faellig_am: fmt.addiereTage(ctx.heute, VORGABE_TAGE),
          verkaufschance_id: passend?.id ?? '',
          ansprechpartner_id: passend?.ansprechpartner_id ?? '',
        },
        zurueck: lokalesZiel(ctx.query.get('zurueck')),
      }),
    );
  });

  router.post('/wiedervorlagen', (ctx) => {
    const pruefung = wiedervorlagen.pruefe(ctx.db, ctx.formular);
    const kunde = pruefung.werte.kunde_id === null ? null : kunden.finde(ctx.db, pruefung.werte.kunde_id);
    if (!kunde) throw new HttpFehler(400, 'Der Kunde für diese Wiedervorlage fehlt oder existiert nicht mehr.', '/wiedervorlagen/neu');
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'));
    if (!pruefung.ok) return seite(formular(ctx, kunde, { werte: pruefung.werte, fehler: pruefung.fehler, zurueck }), 422);
    wiedervorlagen.anlegen(ctx.db, pruefung.werte, ctx.jetzt);
    return umleitung(mitMeldung(zurueck || `/kunden/${kunde.id}#wiedervorlagen`, 'wv-angelegt'));
  });

  router.get('/wiedervorlagen/:id', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    return umleitung(`/wiedervorlagen/${wiedervorlage.id}/bearbeiten`);
  });

  router.get('/wiedervorlagen/:id/bearbeiten', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    return seite(
      formular(ctx, kundeVon(wiedervorlage), {
        wiedervorlage,
        werte: wiedervorlage,
        zurueck: lokalesZiel(ctx.query.get('zurueck')),
      }),
    );
  });

  router.post('/wiedervorlagen/:id', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    // Der Kunde einer Wiedervorlage steht fest – was auch immer das Formular mitschickt.
    const eingabe = new URLSearchParams(ctx.formular);
    eingabe.set('kunde_id', String(wiedervorlage.kunde_id));
    const pruefung = wiedervorlagen.pruefe(ctx.db, eingabe);
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'));
    if (!pruefung.ok) {
      return seite(
        formular(ctx, kundeVon(wiedervorlage), { wiedervorlage, werte: pruefung.werte, fehler: pruefung.fehler, zurueck }),
        422,
      );
    }
    wiedervorlagen.aktualisieren(ctx.db, wiedervorlage.id, pruefung.werte, ctx.jetzt);
    return umleitung(mitMeldung(zurueck || `/kunden/${wiedervorlage.kunde_id}#wiedervorlagen`, 'wv-gespeichert'));
  });

  router.post('/wiedervorlagen/:id/erledigen', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    wiedervorlagen.erledigen(ctx.db, wiedervorlage.id, ctx.jetzt);
    return umleitung(mitMeldung(lokalesZiel(ctx.formular.get('zurueck'), '/wiedervorlagen'), 'wv-erledigt'));
  });

  router.post('/wiedervorlagen/:id/oeffnen', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    wiedervorlagen.wiederOeffnen(ctx.db, wiedervorlage.id, ctx.jetzt);
    return umleitung(mitMeldung(lokalesZiel(ctx.formular.get('zurueck'), '/wiedervorlagen'), 'wv-geoeffnet'));
  });

  router.post('/wiedervorlagen/:id/verschieben', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'), '/wiedervorlagen');
    const tage = kennung(ctx.formular.get('tage'));
    if (tage === null || tage < 1 || tage > 365) {
      throw new HttpFehler(400, 'Verschoben werden kann um 1 bis 365 Tage.', zurueck);
    }
    if (wiedervorlagen.verschieben(ctx.db, wiedervorlage.id, tage, ctx.heute, ctx.jetzt) === null) {
      throw new HttpFehler(409, 'Diese Wiedervorlage ist bereits erledigt und kann nicht mehr verschoben werden.', zurueck);
    }
    return umleitung(mitMeldung(zurueck, 'wv-verschoben'));
  });

  router.get('/wiedervorlagen/:id/loeschen', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    return seite(views.loeschSeite(ctx, { wiedervorlage, zurueck: lokalesZiel(ctx.query.get('zurueck')) }));
  });

  router.post('/wiedervorlagen/:id/loeschen', (ctx) => {
    const wiedervorlage = holeWiedervorlage(ctx);
    wiedervorlagen.loeschen(ctx.db, wiedervorlage.id);
    const zurueck = lokalesZiel(ctx.formular.get('zurueck'));
    return umleitung(mitMeldung(zurueck || `/kunden/${wiedervorlage.kunde_id}#wiedervorlagen`, 'wv-geloescht'));
  });
};
