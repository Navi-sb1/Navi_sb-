'use strict';

/**
 * Berichter für node:test: schreibt je Test eine JSON-Zeile. Daraus baut
 * scripts/testbericht.js den Testbericht.
 *
 *   node --test --test-reporter=./tests/berichter.js --test-reporter-destination=stdout …
 */
module.exports = async function* berichter(quelle) {
  for await (const ereignis of quelle) {
    if (ereignis.type !== 'test:pass' && ereignis.type !== 'test:fail') continue;
    const daten = ereignis.data;
    const fehler = daten.details?.error;
    yield `${JSON.stringify({
      ok: ereignis.type === 'test:pass',
      name: daten.name,
      datei: daten.file ?? '',
      ebene: daten.nesting,
      art: daten.details?.type ?? 'test',
      dauer_ms: daten.details?.duration_ms ?? 0,
      uebersprungen: daten.skip !== undefined,
      offen: daten.todo !== undefined,
      fehler: fehler ? String(fehler.cause?.message ?? fehler.message ?? fehler) : '',
    })}\n`;
  }
};
