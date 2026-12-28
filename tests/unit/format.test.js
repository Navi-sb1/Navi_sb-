'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fmt = require('../../src/format');

test('parseEuro liest deutsche Schreibweise', () => {
  assert.deepEqual(fmt.parseEuro('12.500,00'), { cent: 1250000 });
  assert.deepEqual(fmt.parseEuro('12500'), { cent: 1250000 });
  assert.deepEqual(fmt.parseEuro('12500,5'), { cent: 1250050 });
  assert.deepEqual(fmt.parseEuro('1.234.567,89 €'), { cent: 123456789 });
  assert.deepEqual(fmt.parseEuro(' 0,99 '), { cent: 99 });
  assert.deepEqual(fmt.parseEuro('12.500'), { cent: 1250000 }, 'Punkt mit drei Ziffern ist Tausendertrennung');
  assert.deepEqual(fmt.parseEuro('12 500,50'), { cent: 1250050 }, 'Leerzeichen zwischen Tausendergruppen');
  assert.deepEqual(fmt.parseEuro('1\u00a0234\u202f567'), { cent: 123456700 }, 'auch geschützte und schmale Leerzeichen');
  assert.deepEqual(fmt.parseEuro('€ 48.500'), { cent: 4850000 });
  assert.deepEqual(fmt.parseEuro('48.500€'), { cent: 4850000 });
  assert.deepEqual(fmt.parseEuro('0,50'), { cent: 50 });
});

test('parseEuro: leere Eingabe bedeutet 0', () => {
  assert.deepEqual(fmt.parseEuro(''), { cent: 0 });
  assert.deepEqual(fmt.parseEuro(null), { cent: 0 });
  assert.deepEqual(fmt.parseEuro('   '), { cent: 0 });
});

test('parseEuro lehnt Mehrdeutiges und Unsinniges ab, statt zu raten', () => {
  const mehrdeutig = [
    '0.500', // 500 Euro oder 50 Cent?
    '1.2 34',
    '12 5',
    '1.234 567', // Punkt und Leerzeichen gemischt
    '1 2345',
    '01.234',
  ];
  for (const eingabe of ['12.5', '12500.50', '1,234.56', '12,345', 'abc', '-5', '1e5', '12..500', '1.2345', ',50', '5,', ...mehrdeutig]) {
    assert.ok(fmt.parseEuro(eingabe).fehler, `„${eingabe}“ muss abgelehnt werden`);
  }
  assert.ok(fmt.parseEuro('99999999999').fehler, 'elfstellige Beträge sind zu groß');
});

test('Geldbeträge werden deutsch formatiert', () => {
  // Intl setzt ein geschütztes Leerzeichen vor das Eurozeichen
  assert.equal(fmt.euro(1250000).replace(/\u00a0/g, ' '), '12.500,00 €');
  assert.equal(fmt.euro(99).replace(/\u00a0/g, ' '), '0,99 €');
  assert.equal(fmt.euroGerundet(1250049).replace(/\u00a0/g, ' '), '12.500 €');
  assert.equal(fmt.euroEingabe(1250000), '12.500,00');
  assert.deepEqual(fmt.parseEuro(fmt.euroEingabe(123456789)), { cent: 123456789 }, 'Vorbelegung lässt sich wieder einlesen');
});

test('istDatum erkennt nur existierende Kalendertage', () => {
  assert.equal(fmt.istDatum('2027-01-31'), true);
  assert.equal(fmt.istDatum('2028-02-29'), true, 'Schaltjahr');
  assert.equal(fmt.istDatum('2027-02-29'), false);
  assert.equal(fmt.istDatum('2027-02-31'), false);
  assert.equal(fmt.istDatum('2027-13-01'), false);
  assert.equal(fmt.istDatum('27-01-31'), false);
  assert.equal(fmt.istDatum('2027-1-5'), false);
  assert.equal(fmt.istDatum(''), false);
  assert.equal(fmt.istDatum(null), false);
  assert.equal(fmt.istDatum('1899-12-31'), false);
});

test('parseDatum nimmt ISO und deutsche Schreibweise', () => {
  assert.equal(fmt.parseDatum('2027-02-15'), '2027-02-15');
  assert.equal(fmt.parseDatum('15.02.2027'), '2027-02-15');
  assert.equal(fmt.parseDatum('5.2.2027'), '2027-02-05');
  assert.equal(fmt.parseDatum(' 15.02.2027 '), '2027-02-15');
  assert.equal(fmt.parseDatum('31.02.2027'), null);
  assert.equal(fmt.parseDatum('15/02/2027'), null);
  assert.equal(fmt.parseDatum('morgen'), null);
  assert.equal(fmt.parseDatum(''), null);
});

test('addiereTage und tageZwischen rechnen über Monats-, Jahres- und Schaltjahrgrenzen', () => {
  assert.equal(fmt.addiereTage('2026-12-28', 7), '2027-01-04');
  assert.equal(fmt.addiereTage('2028-02-28', 1), '2028-02-29');
  assert.equal(fmt.addiereTage('2027-02-28', 1), '2027-03-01');
  assert.equal(fmt.addiereTage('2027-03-01', -1), '2027-02-28');
  assert.equal(fmt.addiereTage('2027-03-27', 2), '2027-03-29', 'Zeitumstellung verschiebt kein Datum');
  assert.equal(fmt.tageZwischen('2026-12-28', '2027-01-04'), 7);
  assert.equal(fmt.tageZwischen('2027-01-04', '2026-12-28'), -7);
  assert.equal(fmt.tageZwischen('2027-03-27', '2027-03-29'), 2);
  assert.equal(fmt.tageZwischen('2027-01-15', '2027-01-15'), 0);
});

test('heuteLokal liefert das Datum der Ortszeit', () => {
  assert.equal(fmt.heuteLokal(new Date(2027, 0, 5, 0, 0, 1)), '2027-01-05');
  assert.equal(fmt.heuteLokal(new Date(2027, 11, 31, 23, 59, 59)), '2027-12-31');
});

test('Datumsausgabe', () => {
  assert.equal(fmt.datum('2026-12-28'), '28.12.2026');
  assert.equal(fmt.datum(null), '');
  assert.equal(fmt.datum(''), '');
  assert.equal(fmt.langesDatum('2026-12-28'), 'Montag, 28. Dezember 2026');
  assert.equal(fmt.zeitpunkt(null), '');
  assert.match(fmt.zeitpunkt(new Date(2027, 0, 15, 14, 5).toISOString()), /^15\.01\.2027, 14:05$/);
});

test('faelligkeit beschreibt den Abstand zu heute', () => {
  const heute = '2027-01-15';
  assert.deepEqual(fmt.faelligkeit(heute, '2027-01-12'), { art: 'ueberfaellig', text: 'überfällig seit 3 Tagen' });
  assert.deepEqual(fmt.faelligkeit(heute, '2027-01-14'), { art: 'ueberfaellig', text: 'überfällig seit gestern' });
  assert.deepEqual(fmt.faelligkeit(heute, '2027-01-15'), { art: 'heute', text: 'heute fällig' });
  assert.deepEqual(fmt.faelligkeit(heute, '2027-01-16'), { art: 'kommend', text: 'morgen fällig' });
  assert.deepEqual(fmt.faelligkeit(heute, '2027-01-22'), { art: 'kommend', text: 'in 7 Tagen fällig' });
});
