'use strict';

const EINTRAEGE_PRO_SEITE = 25;

/** Rechnet eine gewünschte Seite in LIMIT/OFFSET um und hält sie im gültigen Bereich. */
function seitenweise(gesamt, gewuenschteSeite, proSeite = EINTRAEGE_PRO_SEITE) {
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const zahl = Number.isInteger(gewuenschteSeite) ? gewuenschteSeite : 1;
  const seite = Math.min(Math.max(1, zahl), seiten);
  return { seite, seiten, proSeite, versatz: (seite - 1) * proSeite };
}

module.exports = { seitenweise, EINTRAEGE_PRO_SEITE };
