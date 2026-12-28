'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STATUS, STATUS_IDS, OFFENE_STATUS, UEBERGAENGE, statusName, istOffen, uebergangErlaubt, naechsteSchritte, regelschritt,
} = require('../../src/domain/status');

test('es gibt genau die sechs definierten Status in fester Reihenfolge', () => {
  assert.deepEqual(STATUS_IDS, ['neu', 'qualifiziert', 'angebot', 'verhandlung', 'gewonnen', 'verloren']);
  assert.deepEqual(OFFENE_STATUS, ['neu', 'qualifiziert', 'angebot', 'verhandlung']);
  assert.deepEqual(STATUS.map((status) => status.name), ['Neu', 'Qualifiziert', 'Angebot', 'Verhandlung', 'Gewonnen', 'Verloren']);
});

test('erlaubt sind genau die definierten Übergänge – jedes Paar wird geprüft', () => {
  const erlaubt = new Set([
    'neu>qualifiziert', 'neu>verloren',
    'qualifiziert>angebot', 'qualifiziert>neu', 'qualifiziert>verloren',
    'angebot>verhandlung', 'angebot>gewonnen', 'angebot>qualifiziert', 'angebot>verloren',
    'verhandlung>gewonnen', 'verhandlung>angebot', 'verhandlung>verloren',
    'gewonnen>verhandlung',
    'verloren>neu',
  ]);
  for (const von of STATUS_IDS) {
    for (const nach of STATUS_IDS) {
      assert.equal(uebergangErlaubt(von, nach), erlaubt.has(`${von}>${nach}`), `${von} → ${nach}`);
    }
  }
  assert.equal(Object.values(UEBERGAENGE).flat().length, erlaubt.size);
});

test('kein Status führt zu sich selbst, unbekannte Status führen nirgendwohin', () => {
  for (const id of STATUS_IDS) assert.equal(uebergangErlaubt(id, id), false);
  assert.equal(uebergangErlaubt('unbekannt', 'neu'), false);
  assert.equal(uebergangErlaubt('neu', 'unbekannt'), false);
  assert.deepEqual(naechsteSchritte('unbekannt'), []);
});

test('von „Neu“ ist „Gewonnen“ nur über alle Zwischenstufen erreichbar; die Verhandlung darf entfallen', () => {
  const wege = [];
  const suche = (status, weg) => {
    if (status === 'gewonnen') {
      wege.push(weg.join('>'));
      return;
    }
    for (const nach of UEBERGAENGE[status]) {
      // nur vorwärts, sonst dreht sich die Suche im Kreis
      if (STATUS_IDS.indexOf(nach) > STATUS_IDS.indexOf(status) && nach !== 'verloren') suche(nach, [...weg, nach]);
    }
  };
  suche('neu', ['neu']);
  assert.deepEqual(wege.sort(), ['neu>qualifiziert>angebot>gewonnen', 'neu>qualifiziert>angebot>verhandlung>gewonnen']);
});

test('jede offene Phase kann als verloren abgeschlossen werden, Abschlüsse lassen sich zurücknehmen', () => {
  for (const id of OFFENE_STATUS) assert.equal(uebergangErlaubt(id, 'verloren'), true, id);
  assert.deepEqual(UEBERGAENGE.gewonnen, ['verhandlung']);
  assert.deepEqual(UEBERGAENGE.verloren, ['neu']);
});

test('Namen und Offenheit', () => {
  assert.equal(statusName('angebot'), 'Angebot');
  assert.equal(statusName('quatsch'), 'quatsch');
  assert.equal(istOffen('verhandlung'), true);
  assert.equal(istOffen('gewonnen'), false);
  assert.equal(istOffen('verloren'), false);
  assert.equal(istOffen('quatsch'), false);
});

test('naechsteSchritte beschriftet die Schaltflächen', () => {
  assert.deepEqual(naechsteSchritte('angebot'), [
    { nach: 'verhandlung', art: 'weiter', text: 'Weiter zu „Verhandlung“' },
    { nach: 'gewonnen', art: 'gewonnen', text: 'Als gewonnen abschließen' },
    { nach: 'qualifiziert', art: 'zurueck', text: 'Zurück zu „Qualifiziert“' },
    { nach: 'verloren', art: 'verloren', text: 'Als verloren abschließen' },
  ]);
  assert.deepEqual(naechsteSchritte('gewonnen'), [
    { nach: 'verhandlung', art: 'oeffnen', text: 'Wieder öffnen (zurück zu „Verhandlung“)' },
  ]);
  assert.deepEqual(naechsteSchritte('verloren'), [{ nach: 'neu', art: 'oeffnen', text: 'Wieder öffnen (zurück zu „Neu“)' }]);
});

test('regelschritt ist der nächste Schritt des Regelwegs', () => {
  assert.equal(regelschritt('neu').nach, 'qualifiziert');
  assert.equal(regelschritt('qualifiziert').nach, 'angebot');
  assert.equal(regelschritt('angebot').nach, 'verhandlung');
  assert.equal(regelschritt('verhandlung').nach, 'gewonnen');
  assert.equal(regelschritt('gewonnen'), null);
  assert.equal(regelschritt('verloren'), null);
});
