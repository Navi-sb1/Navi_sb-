'use strict';

/**
 * Die definierten Status einer Verkaufschance und die erlaubten Wechsel.
 *
 * Eine Verkaufschance beginnt immer in „Neu“ und wird Schritt für Schritt
 * weitergeführt. Übersprungen werden darf nur die Verhandlung (ein Angebot kann
 * direkt angenommen werden). Verloren gehen kann eine Chance in jeder offenen Phase.
 */
const STATUS = [
  { id: 'neu', name: 'Neu', offen: true, beschreibung: 'Anfrage oder Bedarf ist erfasst.' },
  { id: 'qualifiziert', name: 'Qualifiziert', offen: true, beschreibung: 'Bedarf, Budget und Entscheider sind geklärt.' },
  { id: 'angebot', name: 'Angebot', offen: true, beschreibung: 'Das Angebot ist abgegeben.' },
  { id: 'verhandlung', name: 'Verhandlung', offen: true, beschreibung: 'Preise und Konditionen werden verhandelt.' },
  { id: 'gewonnen', name: 'Gewonnen', offen: false, beschreibung: 'Der Auftrag ist erteilt.' },
  { id: 'verloren', name: 'Verloren', offen: false, beschreibung: 'Es kommt kein Auftrag zustande.' },
];

const UEBERGAENGE = {
  neu: ['qualifiziert', 'verloren'],
  qualifiziert: ['angebot', 'neu', 'verloren'],
  angebot: ['verhandlung', 'gewonnen', 'qualifiziert', 'verloren'],
  verhandlung: ['gewonnen', 'angebot', 'verloren'],
  gewonnen: ['verhandlung'],
  verloren: ['neu'],
};

const STATUS_IDS = STATUS.map((status) => status.id);
const OFFENE_STATUS = STATUS.filter((status) => status.offen).map((status) => status.id);
const NACH_ID = new Map(STATUS.map((status) => [status.id, status]));

function statusName(id) {
  return NACH_ID.get(id)?.name ?? id;
}

function istOffen(id) {
  return NACH_ID.get(id)?.offen === true;
}

function uebergangErlaubt(von, nach) {
  return (UEBERGAENGE[von] ?? []).includes(nach);
}

/**
 * Die möglichen nächsten Schritte mit Beschriftung für die Oberfläche.
 * art: 'weiter' (Regelweg), 'gewonnen', 'verloren', 'zurueck' (Korrektur), 'oeffnen' (Abschluss zurücknehmen)
 */
function naechsteSchritte(von) {
  const position = STATUS_IDS.indexOf(von);
  return (UEBERGAENGE[von] ?? []).map((nach) => {
    const name = statusName(nach);
    if (!istOffen(von)) return { nach, art: 'oeffnen', text: `Wieder öffnen (zurück zu „${name}“)` };
    if (nach === 'gewonnen') return { nach, art: 'gewonnen', text: 'Als gewonnen abschließen' };
    if (nach === 'verloren') return { nach, art: 'verloren', text: 'Als verloren abschließen' };
    if (STATUS_IDS.indexOf(nach) > position) return { nach, art: 'weiter', text: `Weiter zu „${name}“` };
    return { nach, art: 'zurueck', text: `Zurück zu „${name}“` };
  });
}

/** Der Regelschritt für die Schnellaktion in der Pipeline-Ansicht. */
function regelschritt(von) {
  return naechsteSchritte(von).find((schritt) => schritt.art === 'weiter' || schritt.art === 'gewonnen') ?? null;
}

module.exports = {
  STATUS,
  STATUS_IDS,
  OFFENE_STATUS,
  UEBERGAENGE,
  statusName,
  istOffen,
  uebergangErlaubt,
  naechsteSchritte,
  regelschritt,
};
