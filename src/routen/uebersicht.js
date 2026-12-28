'use strict';

const { seite } = require('../antwort');
const uebersicht = require('../domain/uebersicht');
const wiedervorlagen = require('../domain/wiedervorlagen');
const verkaufschancen = require('../domain/verkaufschancen');
const kunden = require('../domain/kunden');
const views = require('../views/uebersicht');

module.exports = function uebersichtRouten(router) {
  router.get('/', (ctx) =>
    seite(
      views.seite(ctx, {
        kennzahlen: uebersicht.kennzahlen(ctx.db, ctx.heute),
        faellige: wiedervorlagen.auszug(ctx.db, 'faellig', ctx.heute, views.FAELLIGE_AUF_UEBERSICHT),
        kommende: wiedervorlagen.auszug(ctx.db, 'bald', ctx.heute, views.KOMMENDE_AUF_UEBERSICHT),
        summen: verkaufschancen.summenJeStatus(ctx.db),
        zuletzt: kunden.zuletztGeaendert(ctx.db, 5),
      }),
    ),
  );
};
